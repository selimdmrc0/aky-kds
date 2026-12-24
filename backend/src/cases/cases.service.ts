import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CaseStatus, PredictionStatus, Prisma, ResultFlag, Role } from '@prisma/client';
import { AuthUser } from '../auth/current-user.decorator';
import { assertCaseAccess } from '../common/case-access.util';
import { AuditService } from '../audit/audit.service';
import { computeEgfrCkdEpi2021, evaluateLabFlag, pickReferenceRange, RangeEntry } from '../common/reference.util';
import { toStandard } from '../common/units.util';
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

  async listCases(
    filters: {
      status?: CaseStatus;
      predictionStatus?: PredictionStatus;
      search?: string;
      page?: number;
      pageSize?: number;
    },
    user: AuthUser,
  ) {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 25;
    const where: Prisma.LabCaseWhereInput = {
      // Hekim yalnızca kendisine atanan vakaları görür; yönetici hepsini.
      assignedPhysicianId: user.role === Role.ADMIN ? undefined : user.id,
      status: filters.status || undefined,
      prediction: filters.predictionStatus ? { status: filters.predictionStatus } : undefined,
      patient: filters.search ? { protocolNo: { contains: filters.search.trim(), mode: 'insensitive' } } : undefined,
    };
    const [total, cases] = await this.prisma.$transaction([
      this.prisma.labCase.count({ where }),
      this.prisma.labCase.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          patient: true,
          assignedPhysician: { select: { id: true, fullName: true } },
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
      }),
    ]);

    const items = cases.map((c) => {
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
        assignedPhysician: c.assignedPhysician,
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
    return { items, total, page, pageSize };
  }

  async getCaseDetail(id: string, user?: AuthUser) {
    const labCase = await this.prisma.labCase.findUnique({
      where: { id },
      include: {
        patient: true,
        assignedPhysician: { select: { id: true, fullName: true, email: true } },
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
    if (user) {
      assertCaseAccess(user, labCase.assignedPhysicianId);
    }

    const enrichedResults = labCase.results.map((r) => {
      const range = pickReferenceRange(r.labTest.referenceRanges, labCase.patient.sex, labCase.ageAtCase);
      return {
        id: r.id,
        value: r.value,
        unit: r.unit,
        originalValue: r.originalValue,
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

  /**
   * Vakayı açan hekime atar. Yönetici açarsa, bekleyen (karar verilmemiş)
   * vakası en az olan aktif hekime atanır.
   */
  private async pickAssignee(actor: AuthUser): Promise<string | null> {
    if (actor.role === Role.PHYSICIAN) return actor.id;
    const physicians = await this.prisma.user.findMany({
      where: { role: Role.PHYSICIAN, isActive: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        _count: { select: { assignedCases: { where: { status: { not: CaseStatus.DECIDED } } } } },
      },
    });
    if (physicians.length === 0) return null;
    physicians.sort((a, b) => a._count.assignedCases - b._count.assignedCases);
    return physicians[0].id;
  }

  async reassignCase(caseId: string, physicianId: string, actorId: string, ipAddress?: string | null) {
    const labCase = await this.prisma.labCase.findUnique({ where: { id: caseId } });
    if (!labCase) {
      throw new NotFoundException('Vaka bulunamadı.');
    }
    if (labCase.status === CaseStatus.DECIDED) {
      throw new ConflictException('Karar verilmiş vaka başka hekime aktarılamaz.');
    }
    const physician = await this.prisma.user.findUnique({ where: { id: physicianId } });
    if (!physician || physician.role !== Role.PHYSICIAN || !physician.isActive) {
      throw new BadRequestException('Vaka yalnızca aktif bir hekime atanabilir.');
    }
    if (labCase.assignedPhysicianId === physicianId) {
      return this.getCaseDetail(caseId);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.labCase.update({ where: { id: caseId }, data: { assignedPhysicianId: physicianId } });
      await this.audit.append(
        {
          actorId,
          action: 'CASE_REASSIGNED',
          entityType: 'LabCase',
          entityId: caseId,
          payload: { fromPhysicianId: labCase.assignedPhysicianId, toPhysicianId: physicianId },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );
    });
    return this.getCaseDetail(caseId);
  }

  async createSyntheticCase(dto: CreateCaseDto, actor: AuthUser, ipAddress?: string | null) {
    const actorId = actor.id;
    const allTests = await this.prisma.labTest.findMany({ include: { referenceRanges: true } });
    const testByCode = new Map(allTests.map((t) => [t.code, t]));

    const seen = new Set<string>();
    const labValues: Record<string, number> = {}; // standart birimde
    const labInputs: Record<string, { unit: string; originalValue: number | null }> = {};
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
      const conv = toStandard(code, item.value, item.unit);
      if (!conv) {
        throw new BadRequestException(`'${code}' için tanımsız birim: ${item.unit}`);
      }
      seen.add(code);
      labValues[code] = conv.value;
      labInputs[code] = { unit: conv.unit, originalValue: conv.converted ? item.value : null };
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

    if (dto.protocolNo?.trim()) {
      const existing = await this.prisma.patient.findUnique({ where: { protocolNo } });
      if (existing) {
        throw new ConflictException(`Bu protokol numarası zaten kayıtlı: ${protocolNo}`);
      }
    }

    const assignedPhysicianId = await this.pickAssignee(actor);

    let createdCase: { id: string };
    try {
      createdCase = await this.createCaseRecords(
        dto,
        protocolNo,
        labValues,
        labInputs,
        testByCode,
        ageAtCase,
        assignedPhysicianId,
        actorId,
        ipAddress,
      );
    } catch (err) {
      // Eşzamanlı aynı protokol no (patients.protocol_no unique) -> 409
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException(`Bu protokol numarası zaten kayıtlı: ${protocolNo}`);
      }
      throw err;
    }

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

  private createCaseRecords(
    dto: CreateCaseDto,
    protocolNo: string,
    labValues: Record<string, number>,
    labInputs: Record<string, { unit: string; originalValue: number | null }>,
    testByCode: Map<string, { id: number; unit: string; referenceRanges: RangeEntry[] }>,
    ageAtCase: number,
    assignedPhysicianId: string | null,
    actorId: string,
    ipAddress?: string | null,
  ) {
    return this.prisma.$transaction(async (tx) => {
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
        const rng = pickReferenceRange(lt.referenceRanges, dto.sex, ageAtCase);
        return {
          labTestId: lt.id,
          value,
          unit: labInputs[code]?.unit ?? lt.unit,
          originalValue: labInputs[code]?.originalValue ?? null,
          flag: evaluateLabFlag(value, rng),
        };
      });

      const labCase = await tx.labCase.create({
        data: {
          patientId: patient.id,
          collectedAt: new Date(),
          ageAtCase,
          status: CaseStatus.PENDING_PREDICTION,
          assignedPhysicianId,
          results: { create: resultsData },
        },
      });

      await this.audit.append(
        {
          actorId,
          action: 'CASE_CREATED',
          entityType: 'LabCase',
          entityId: labCase.id,
          payload: { protocolNo, labCount: resultsData.length, assignedPhysicianId },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return labCase;
    });
  }
}
