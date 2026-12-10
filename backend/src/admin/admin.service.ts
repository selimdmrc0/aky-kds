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
    const [totalCases, pendingCases, awaitingCases, decidedCases, manualReviewCount, decisions, physicians] =
      await Promise.all([
        this.prisma.labCase.count(),
        this.prisma.labCase.count({ where: { status: CaseStatus.PENDING_PREDICTION } }),
        this.prisma.labCase.count({ where: { status: CaseStatus.AWAITING_DECISION } }),
        this.prisma.labCase.count({ where: { status: CaseStatus.DECIDED } }),
        this.prisma.prediction.count({ where: { status: PredictionStatus.MANUAL_REVIEW } }),
        this.prisma.physicianDecision.findMany({ include: { selectedSpecialty: true } }),
        this.prisma.user.findMany({
          where: { role: Role.PHYSICIAN },
          select: { id: true, fullName: true, email: true },
        }),
      ]);

    const byType = { APPROVE: 0, OVERRIDE: 0, REJECT: 0 };
    const reasonCounts: Record<string, number> = {};
    for (const d of decisions) {
      byType[d.type] += 1;
      if (d.reason) {
        reasonCounts[d.reason] = (reasonCounts[d.reason] ?? 0) + 1;
      }
    }

    const physicianStats = physicians.map((p) => {
      const pDecs = decisions.filter((d) => d.physicianId === p.id);
      const total = pDecs.length;
      const approveCount = pDecs.filter((d) => d.type === DecisionType.APPROVE).length;
      const overrideCount = pDecs.filter((d) => d.type === DecisionType.OVERRIDE).length;
      const rejectCount = pDecs.filter((d) => d.type === DecisionType.REJECT).length;
      const approvalRate = total > 0 ? Number((approveCount / total).toFixed(4)) : null;

      const timed = pDecs.map((d) => d.timeToDecisionMs).filter((t): t is number => t != null);
      const avgTimeToDecisionMs =
        timed.length > 0 ? Math.round(timed.reduce((a, b) => a + b, 0) / timed.length) : null;

      const automationBiasWarning =
        total >= 5 &&
        ((approvalRate !== null && approvalRate > 0.9) ||
          (avgTimeToDecisionMs !== null && avgTimeToDecisionMs < 3000));

      return {
        physicianId: p.id,
        fullName: p.fullName,
        email: p.email,
        totalDecisions: total,
        approveCount,
        overrideCount,
        rejectCount,
        approvalRate,
        avgTimeToDecisionMs,
        automationBiasWarning,
      };
    });

    const totalDec = decisions.length;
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
