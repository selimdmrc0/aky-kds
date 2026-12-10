import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CaseStatus, PredictionStatus, ResultFlag } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { computeEgfrCkdEpi2021, evaluateLabFlag, pickReferenceRange } from '../common/reference.util';
import { PredictionsService } from '../predictions/predictions.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCaseDto } from './dto/create-case.dto';

@Injectable()
export class CasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly predictions: PredictionsService,
    private readonly audit: AuditService,
  ) {}

  async listCases(filters: { status?: CaseStatus; predictionStatus?: PredictionStatus; search?: string }) {
    const cases = await this.prisma.labCase.findMany({
      where: {
        status: filters.status || undefined,
        prediction: filters.predictionStatus ? { status: filters.predictionStatus } : undefined,
        patient: filters.search
          ? { protocolNo: { contains: filters.search.trim(), mode: 'insensitive' } }
          : undefined,
      },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        patient: true,
        results: { select: { flag: true } },
        prediction: {
          include: {
            items: { orderBy: { rank: 'asc' }, include: { specialty: true } },
          },
        },
        decision: {
          include: {
            selectedSpecialty: true,
            physician: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    return cases.map((c) => {
      const abnormalCount = c.results.filter((r) => r.flag !== ResultFlag.NORMAL).length;
      const criticalCount = c.results.filter(
        (r) => r.flag === ResultFlag.CRITICAL_LOW || r.flag === ResultFlag.CRITICAL_HIGH,
      ).length;
      return {
        id: c.id,
        collectedAt: c.collectedAt,
        ageAtCase: c.ageAtCase,
        status: c.status,
        createdAt: c.createdAt,
        patient: c.patient,
        labCount: c.results.length,
        abnormalCount,
        criticalCount,
        prediction: c.prediction
          ? {
              id: c.prediction.id,
              modelVersion: c.prediction.modelVersion,
              status: c.prediction.status,
              topConfidence: c.prediction.topConfidence,
              threshold: c.prediction.threshold,
              allNormalByRule: c.prediction.allNormalByRule,
              criticalAlerts: c.prediction.criticalAlerts,
              warnings: c.prediction.warnings,
              top1: c.prediction.items[0] ?? null,
            }
          : null,
        decision: c.decision,
      };
    });
  }

  async getCaseDetail(id: string) {
    const labCase = await this.prisma.labCase.findUnique({
      where: { id },
      include: {
        patient: true,
        results: {
          include: {
            labTest: { include: { referenceRanges: true } },
          },
          orderBy: [{ labTest: { requiredCore: 'desc' } }, { labTestId: 'asc' }],
        },
        prediction: {
          include: {
            items: { orderBy: { rank: 'asc' }, include: { specialty: true } },
            explanations: { orderBy: { rank: 'asc' } },
          },
        },
        decision: {
          include: {
            selectedSpecialty: true,
            physician: { select: { id: true, fullName: true, email: true } },
            notification: true,
          },
        },
      },
    });
    if (!labCase) {
      throw new NotFoundException('Vaka bulunamadı.');
    }

    const enrichedResults = labCase.results.map((r) => {
      const range = pickReferenceRange(r.labTest.referenceRanges, labCase.patient.sex);
      return {
        id: r.id,
        value: r.value,
        unit: r.unit,
        flag: r.flag,
        labTest: {
          id: r.labTest.id,
          code: r.labTest.code,
          nameTr: r.labTest.nameTr,
          unit: r.labTest.unit,
          requiredCore: r.labTest.requiredCore,
        },
        referenceRange: range
          ? {
              low: range.low,
              high: range.high,
              criticalLow: range.criticalLow,
              criticalHigh: range.criticalHigh,
            }
          : null,
      };
    });

    return {
      ...labCase,
      results: enrichedResults,
    };
  }

  async createSyntheticCase(dto: CreateCaseDto, actorId: string, ipAddress?: string | null) {
    const allTests = await this.prisma.labTest.findMany({ include: { referenceRanges: true } });
    const testByCode = new Map(allTests.map((t) => [t.code, t]));

    const seen = new Set<string>();
    const labValues: Record<string, number> = {};
    for (const item of dto.labs) {
      const code = item.code.trim();
      if (!testByCode.has(code)) {
        throw new BadRequestException(`Bilinmeyen tahlil kodu: ${code}`);
      }
      if (seen.has(code)) {
        throw new BadRequestException(`Aynı tahlil birden fazla kez girilemez: ${code}`);
      }
      if (!Number.isFinite(item.value)) {
        throw new BadRequestException(`Geçersiz sayısal değer: ${code}`);
      }
      seen.add(code);
      labValues[code] = item.value;
    }

    const ageAtCase = new Date().getFullYear() - dto.birthYear;
    if (ageAtCase < 0 || ageAtCase > 120) {
      throw new BadRequestException('Doğum yılı geçerli bir yaş üretmiyor.');
    }

    if (labValues.egfr == null && labValues.crea != null && testByCode.has('egfr')) {
      labValues.egfr = computeEgfrCkdEpi2021(labValues.crea, ageAtCase, dto.sex);
    }

    const protocolNo =
      dto.protocolNo?.trim() ||
      `AKY-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`;

    const createdCase = await this.prisma.$transaction(async (tx) => {
      const patient = await tx.patient.create({
        data: {
          protocolNo,
          birthYear: dto.birthYear,
          sex: dto.sex,
          phoneMasked: dto.phoneMasked?.trim() || '05** *** 00 00',
          isSynthetic: true,
        },
      });

      const resultsData = Object.entries(labValues).map(([code, value]) => {
        const lt = testByCode.get(code)!;
        const rng = pickReferenceRange(lt.referenceRanges, dto.sex);
        return {
          labTestId: lt.id,
          value,
          unit: lt.unit,
          flag: evaluateLabFlag(value, rng),
        };
      });

      const labCase = await tx.labCase.create({
        data: {
          patientId: patient.id,
          collectedAt: new Date(),
          ageAtCase,
          status: CaseStatus.PENDING_PREDICTION,
          results: { create: resultsData },
        },
      });

      await this.audit.append(
        {
          actorId,
          action: 'CASE_CREATED',
          entityType: 'LabCase',
          entityId: labCase.id,
          payload: { protocolNo, labCount: resultsData.length },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return labCase;
    });

    let predictionError: string | null = null;
    if (dto.autoPredict !== false) {
      try {
        await this.predictions.predictForCase(createdCase.id, actorId, ipAddress);
      } catch (err) {
        predictionError = (err as Error).message;
      }
    }

    const detail = await this.getCaseDetail(createdCase.id);
    return { ...detail, predictionError };
  }
}
