import { Injectable } from '@nestjs/common';
import { CaseStatus, DecisionType, PredictionStatus, Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getStats() {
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
      this.prisma.labCase.count(),
      this.prisma.labCase.count({ where: { status: CaseStatus.PENDING_PREDICTION } }),
      this.prisma.labCase.count({ where: { status: CaseStatus.AWAITING_DECISION } }),
      this.prisma.labCase.count({ where: { status: CaseStatus.DECIDED } }),
      this.prisma.prediction.count({ where: { status: PredictionStatus.MANUAL_REVIEW } }),
      this.prisma.physicianDecision.groupBy({ by: ['type'], _count: { _all: true } }),
      this.prisma.physicianDecision.groupBy({
        by: ['reason'],
        where: { reason: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.physicianDecision.groupBy({ by: ['physicianId', 'type'], _count: { _all: true } }),
      this.prisma.physicianDecision.groupBy({
        by: ['physicianId'],
        where: { timeToDecisionMs: { not: null } },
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

  listAuditLogs(limit?: number, action?: string) {
    return this.audit.listLogs(limit, action);
  }

  verifyAuditChain() {
    return this.audit.verifyChain();
  }
}
