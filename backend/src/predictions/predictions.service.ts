import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CaseStatus, PredictionStatus, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/current-user.decorator';
import { assertCaseAccess } from '../common/case-access.util';
import { modelServiceHeaders } from '../common/model-client.util';
import { PrismaService } from '../prisma/prisma.service';

interface FastApiPredictResponse {
  model_version: string;
  status: 'AUTO_SUGGESTION' | 'MANUAL_REVIEW';
  threshold: number;
  top3: Array<{ specialty: string; probability: number; lift?: number }>;
  critical_alerts?: Array<{ specialty: string; probability: number; prior: number; lift: number }>;
  rule_check: {
    all_normal: boolean;
    missing_required: string[];
    abnormal: unknown[];
    critical: unknown[];
  };
  explanations: Array<{
    rank: number;
    feature: string;
    value: number | null;
    shap: number;
    text: string;
  }>;
  disclaimer?: string;
  warnings?: string[];
}

@Injectable()
export class PredictionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async predictForCase(caseId: string, actorId?: string | null, ipAddress?: string | null, user?: AuthUser) {
    const labCase = await this.prisma.labCase.findUnique({
      where: { id: caseId },
      include: {
        patient: true,
        results: { include: { labTest: true } },
      },
    });
    if (!labCase) {
      throw new NotFoundException('Vaka bulunamadı.');
    }
    if (user) {
      assertCaseAccess(user, labCase.assignedPhysicianId);
    }
    if (labCase.status === CaseStatus.DECIDED) {
      // Hekimin karar verirken gördüğü tahmin değişmemeli (izlenebilirlik).
      throw new ConflictException('Karar verilmiş vakada yeniden tahmin üretilemez.');
    }

    const baseUrl = this.config.get<string>('MODEL_SERVICE_URL', 'http://localhost:8000').replace(/\/$/, '');
    const payload = {
      age: labCase.ageAtCase,
      sex: labCase.patient.sex,
      labs: labCase.results.map((r) => ({
        code: r.labTest.code,
        value: r.value, // her zaman standart birimde saklanır
        unit: r.labTest.unit,
      })),
    };

    const started = Date.now();
    let data: FastApiPredictResponse;
    try {
      const res = await fetch(`${baseUrl}/v1/predict`, {
        method: 'POST',
        headers: modelServiceHeaders(this.config),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new ServiceUnavailableException(`Model servisi hata döndü (${res.status}): ${errText}`);
      }
      data = (await res.json()) as FastApiPredictResponse;
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      throw new ServiceUnavailableException(
        `Model servisine (${baseUrl}) ulaşılamadı: ${(err as Error).message}`,
      );
    }
    const latencyMs = Date.now() - started;

    const specialties = await this.prisma.specialty.findMany();
    const specIdByCode = new Map(specialties.map((s) => [s.code, s.id]));

    return this.prisma.$transaction(async (tx) => {
      await tx.prediction.deleteMany({ where: { caseId } });

      const topConfidence = data.top3[0]?.probability ?? 0;
      const prediction = await tx.prediction.create({
        data: {
          caseId,
          modelVersion: data.model_version,
          status: data.status === 'AUTO_SUGGESTION' ? PredictionStatus.AUTO_SUGGESTION : PredictionStatus.MANUAL_REVIEW,
          topConfidence,
          threshold: data.threshold,
          allNormalByRule: Boolean(data.rule_check?.all_normal),
          criticalAlerts: (data.critical_alerts ?? []) as unknown as Prisma.InputJsonValue,
          warnings: data.warnings ?? [],
          disclaimer: data.disclaimer ?? 'SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.',
          rawResponse: data as unknown as Prisma.InputJsonValue,
          latencyMs,
          items: {
            create: data.top3
              .filter((item) => specIdByCode.has(item.specialty))
              .map((item, index) => ({
                rank: index + 1,
                specialtyId: specIdByCode.get(item.specialty)!,
                probability: item.probability,
                lift: item.lift ?? null,
              })),
          },
          explanations: {
            create: (data.explanations ?? []).map((ex) => ({
              rank: ex.rank,
              featureCode: ex.feature,
              featureValue: ex.value,
              shapValue: ex.shap,
              text: ex.text,
            })),
          },
        },
        include: {
          items: { orderBy: { rank: 'asc' }, include: { specialty: true } },
          explanations: { orderBy: { rank: 'asc' } },
        },
      });

      if (labCase.status === CaseStatus.PENDING_PREDICTION) {
        await tx.labCase.update({ where: { id: caseId }, data: { status: CaseStatus.AWAITING_DECISION } });
      }

      await this.audit.append(
        {
          actorId: actorId ?? null,
          action: 'PREDICTION_CREATED',
          entityType: 'Prediction',
          entityId: prediction.id,
          payload: {
            caseId,
            modelVersion: prediction.modelVersion,
            status: prediction.status,
            topSpecialty: prediction.items[0]?.specialty.code ?? null,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      return prediction;
    });
  }
}
