import { Injectable } from '@nestjs/common';
import { CaseStatus, DecisionReason, DecisionType, Prisma, PredictionStatus, Role, Sex } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { DateWindow } from './date-range';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Tarih aralığı verilirse vakalar oluşturulma, tahminler oluşturulma, kararlar karar
   * tarihine göre süzülür.
   */
  async getStats(window?: DateWindow) {
    const caseWhere: Prisma.LabCaseWhereInput = window ? { createdAt: window } : {};
    const decisionWhere: Prisma.PhysicianDecisionWhereInput = window ? { decidedAt: window } : {};
    // Tüm kararları belleğe almak yerine veritabanında gruplanır.
    const [
      totalCases,
      pendingCases,
      awaitingCases,
      decidedCases,
      manualReviewCount,
      byTypeRows,
      byReasonRows,
      byPhysicianTypeRows,
      byPhysicianTimeRows,
      physicians,
    ] = await Promise.all([
      this.prisma.labCase.count({ where: caseWhere }),
      this.prisma.labCase.count({ where: { ...caseWhere, status: CaseStatus.PENDING_PREDICTION } }),
      this.prisma.labCase.count({ where: { ...caseWhere, status: CaseStatus.AWAITING_DECISION } }),
      this.prisma.labCase.count({ where: { ...caseWhere, status: CaseStatus.DECIDED } }),
      this.prisma.prediction.count({
        where: { status: PredictionStatus.MANUAL_REVIEW, ...(window ? { createdAt: window } : {}) },
      }),
      this.prisma.physicianDecision.groupBy({ by: ['type'], where: decisionWhere, _count: { _all: true } }),
      this.prisma.physicianDecision.groupBy({
        by: ['reason'],
        where: { ...decisionWhere, reason: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.physicianDecision.groupBy({
        by: ['physicianId', 'type'],
        where: decisionWhere,
        _count: { _all: true },
      }),
      this.prisma.physicianDecision.groupBy({
        by: ['physicianId'],
        where: { ...decisionWhere, timeToDecisionMs: { not: null } },
        _avg: { timeToDecisionMs: true },
      }),
      this.prisma.user.findMany({
        where: { role: Role.PHYSICIAN },
        select: { id: true, fullName: true, email: true },
      }),
    ]);

    const byType: Record<DecisionType, number> = { APPROVE: 0, OVERRIDE: 0, REJECT: 0 };
    for (const row of byTypeRows) byType[row.type] = row._count._all;

    const reasonCounts: Record<string, number> = {};
    for (const row of byReasonRows) if (row.reason) reasonCounts[row.reason] = row._count._all;

    const avgTimeByPhysician = new Map(byPhysicianTimeRows.map((r) => [r.physicianId, r._avg.timeToDecisionMs]));

    const physicianStats = physicians.map((p) => {
      const counts: Record<DecisionType, number> = { APPROVE: 0, OVERRIDE: 0, REJECT: 0 };
      for (const row of byPhysicianTypeRows) {
        if (row.physicianId === p.id) counts[row.type] = row._count._all;
      }
      const total = counts.APPROVE + counts.OVERRIDE + counts.REJECT;
      const approvalRate = total > 0 ? Number((counts.APPROVE / total).toFixed(4)) : null;
      const avgRaw = avgTimeByPhysician.get(p.id);
      const avgTimeToDecisionMs = avgRaw != null ? Math.round(avgRaw) : null;

      const automationBiasWarning =
        total >= 5 &&
        ((approvalRate !== null && approvalRate > 0.9) ||
          (avgTimeToDecisionMs !== null && avgTimeToDecisionMs < 3000));

      return {
        physicianId: p.id,
        fullName: p.fullName,
        email: p.email,
        totalDecisions: total,
        approveCount: counts.APPROVE,
        overrideCount: counts.OVERRIDE,
        rejectCount: counts.REJECT,
        approvalRate,
        avgTimeToDecisionMs,
        automationBiasWarning,
      };
    });

    const totalDec = byType.APPROVE + byType.OVERRIDE + byType.REJECT;
    return {
      cases: {
        total: totalCases,
        pendingPrediction: pendingCases,
        awaitingDecision: awaitingCases,
        decided: decidedCases,
        manualReviewPredictions: manualReviewCount,
      },
      decisions: {
        total: totalDec,
        byType,
        approvalRate: totalDec > 0 ? Number((byType.APPROVE / totalDec).toFixed(4)) : null,
        overrideRate: totalDec > 0 ? Number((byType.OVERRIDE / totalDec).toFixed(4)) : null,
        rejectRate: totalDec > 0 ? Number((byType.REJECT / totalDec).toFixed(4)) : null,
        reasonCounts,
      },
      physicians: physicianStats,
    };
  }

  listActivePhysicians() {
    return this.prisma.user.findMany({
      where: { role: Role.PHYSICIAN, isActive: true },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, email: true },
    });
  }

  listAuditLogs(limit?: number, action?: string, window?: DateWindow) {
    return this.audit.listLogs(limit, action, window);
  }

  /**
   * Karar listesi (rapor ve CSV için). Hastayı tanıtan bilgiler (protokol no, doğum yılı,
   * telefon) ve serbest metin not alanı bilerek dışarıda bırakılır.
   */
  async listDecisions(window?: DateWindow, limit?: number) {
    const rows = await this.prisma.physicianDecision.findMany({
      where: window ? { decidedAt: window } : undefined,
      orderBy: { decidedAt: 'desc' },
      ...(limit ? { take: limit } : {}),
      select: {
        id: true,
        caseId: true,
        type: true,
        selectedRank: true,
        reason: true,
        timeToDecisionMs: true,
        decidedAt: true,
        selectedSpecialty: { select: { code: true, nameTr: true } },
        physician: { select: { id: true, fullName: true } },
        labCase: {
          select: {
            ageAtCase: true,
            patient: { select: { sex: true } },
            prediction: {
              select: {
                status: true,
                modelVersion: true,
                items: {
                  where: { rank: 1 },
                  select: { probability: true, specialty: { select: { code: true, nameTr: true } } },
                },
              },
            },
          },
        },
      },
    });
    return rows.map((d) => {
      const top1 = d.labCase.prediction?.items[0];
      return {
        id: d.id,
        caseId: d.caseId,
        decidedAt: d.decidedAt,
        ageAtCase: d.labCase.ageAtCase,
        sex: d.labCase.patient.sex,
        type: d.type,
        selectedSpecialty: d.selectedSpecialty,
        selectedRank: d.selectedRank,
        reason: d.reason,
        timeToDecisionMs: d.timeToDecisionMs,
        physician: d.physician,
        predictionStatus: d.labCase.prediction?.status ?? null,
        modelVersion: d.labCase.prediction?.modelVersion ?? null,
        modelTop1: top1 ? { ...top1.specialty, probability: top1.probability } : null,
      };
    });
  }

  async exportDecisionsCsv(window: DateWindow | undefined, actorId: string, ip?: string) {
    const rows = await this.listDecisions(window);
    const header = [
      'karar_id',
      'karar_tarihi_tr',
      'vaka_id',
      'hasta_yasi',
      'hasta_cinsiyeti',
      'karar_turu',
      'secilen_bolum',
      'secilen_sira',
      'model_onerisi_1',
      'model_olasiligi_1',
      'tahmin_durumu',
      'model_surumu',
      'gerekce',
      'karar_suresi_sn',
      'hekim',
    ];
    const lines = rows.map((r) =>
      [
        r.id,
        formatTrDateTime(r.decidedAt),
        r.caseId,
        r.ageAtCase,
        SEX_TR[r.sex],
        DECISION_TYPE_TR[r.type],
        r.selectedSpecialty?.nameTr ?? '',
        r.selectedRank ?? '',
        r.modelTop1?.nameTr ?? '',
        r.modelTop1 ? r.modelTop1.probability.toFixed(4) : '',
        r.predictionStatus ? PREDICTION_STATUS_TR[r.predictionStatus] : '',
        r.modelVersion ?? '',
        r.reason ? DECISION_REASON_TR[r.reason] : '',
        r.timeToDecisionMs != null ? (r.timeToDecisionMs / 1000).toFixed(1) : '',
        r.physician.fullName,
      ]
        .map(csvCell)
        .join(';'),
    );
    await this.audit.append({
      actorId,
      action: 'DECISIONS_EXPORTED',
      entityType: 'PhysicianDecision',
      entityId: 'export',
      payload: { from: window?.gte?.toISOString() ?? null, to: window?.lte?.toISOString() ?? null, rows: rows.length },
      ipAddress: ip ?? null,
    });
    // BOM: Excel'in Türkçe karakterleri doğru açması için
    return '\uFEFF' + [header.join(';'), ...lines].join('\r\n') + '\r\n';
  }

  verifyAuditChain() {
    return this.audit.verifyChain();
  }
}

/** CSV hücresi: ayraç/tırnak/satır sonu varsa tırnakla; Excel formül enjeksiyonunu engelle. */
function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const SEX_TR: Record<Sex, string> = { MALE: 'Erkek', FEMALE: 'Kadın' };
const DECISION_TYPE_TR: Record<DecisionType, string> = { APPROVE: 'Onay', OVERRIDE: 'Değiştirme', REJECT: 'Red / ek veri' };
const PREDICTION_STATUS_TR: Record<PredictionStatus, string> = {
  AUTO_SUGGESTION: 'Otomatik öneri',
  MANUAL_REVIEW: 'Manuel inceleme',
};
const DECISION_REASON_TR: Record<DecisionReason, string> = {
  CLINICAL_JUDGEMENT: 'Klinik değerlendirme',
  PATIENT_HISTORY: 'Hasta öyküsü',
  DEPARTMENT_AVAILABILITY: 'Bölüm uygunluğu',
  SUSPECTED_MODEL_ERROR: 'Model hatası şüphesi',
  INSUFFICIENT_DATA: 'Yetersiz veri',
  OTHER: 'Diğer',
};

/** Türkiye saatiyle "YYYY-AA-GG SS:DD" */
function formatTrDateTime(d: Date): string {
  return new Date(d.getTime() + 3 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
}
