import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CaseStatus, DecisionType, Prisma, PredictionStatus, ResultFlag } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDecisionDto } from './dto/create-decision.dto';

@Injectable()
export class DecisionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async submitDecision(
    caseId: string,
    physicianId: string,
    dto: CreateDecisionDto,
    ipAddress?: string | null,
  ) {
    const labCase = await this.prisma.labCase.findUnique({
      where: { id: caseId },
      include: {
        patient: true,
        results: { select: { flag: true } },
        prediction: { include: { items: true } },
        decision: true,
      },
    });
    if (!labCase) {
      throw new NotFoundException('Vaka bulunamadı.');
    }
    if (labCase.assignedPhysicianId !== physicianId) {
      throw new ForbiddenException('Bu vaka size atanmamış; yalnızca atanan hekim karar verebilir.');
    }
    if (labCase.decision) {
      throw new ConflictException('Bu vaka için hekim kararı zaten verilmiş.');
    }
    if (!labCase.prediction) {
      throw new BadRequestException('Model tahmini üretilmeden karar verilemez.');
    }

    let selectedSpecialtyId: number | null = null;
    let selectedRank: number | null = null;
    let selectedSpecialty: { id: number; code: string; nameTr: string; isReferral: boolean } | null = null;

    if (dto.type === DecisionType.APPROVE) {
      if (dto.selectedSpecialtyId == null) {
        throw new BadRequestException('Onay (APPROVE) için Top-3 önerilerden bir bölüm seçilmelidir.');
      }
      const matched = labCase.prediction.items.find((it) => it.specialtyId === dto.selectedSpecialtyId);
      if (!matched) {
        throw new BadRequestException('Seçilen bölüm modelin ilk 3 önerisi içinde değil; "Değiştir" kararını kullanın.');
      }
      if (labCase.prediction.status === PredictionStatus.MANUAL_REVIEW && !dto.reason) {
        throw new BadRequestException('Manuel inceleme gerektiren vakada onay için gerekçe seçilmelidir.');
      }
      selectedSpecialtyId = matched.specialtyId;
      selectedRank = matched.rank;
    } else if (dto.type === DecisionType.OVERRIDE) {
      if (dto.selectedSpecialtyId == null) {
        throw new BadRequestException('"Değiştir" kararında yönlendirilecek bölüm seçilmelidir.');
      }
      if (!dto.reason) {
        throw new BadRequestException('"Değiştir" kararında gerekçe seçilmelidir.');
      }
      if (labCase.prediction.items.some((it) => it.specialtyId === dto.selectedSpecialtyId)) {
        throw new BadRequestException(
          'Seçilen bölüm modelin ilk 3 önerisi içinde; "Değiştir" yerine "Onayla" kararını kullanın.',
        );
      }
      selectedSpecialtyId = dto.selectedSpecialtyId;
    } else if (dto.type === DecisionType.REJECT) {
      if (dto.selectedSpecialtyId != null) {
        throw new BadRequestException('"Reddet / Ek Veri İste" kararında bölüm seçilemez.');
      }
      if (!dto.reason) {
        throw new BadRequestException('"Reddet / Ek Veri İste" kararında gerekçe seçilmelidir.');
      }
    }

    if (selectedSpecialtyId != null) {
      const spec = await this.prisma.specialty.findUnique({ where: { id: selectedSpecialtyId } });
      if (!spec || !spec.isActive) {
        throw new BadRequestException('Geçersiz veya pasif uzmanlık bölümü.');
      }
      selectedSpecialty = spec;
    }

    try {
      return await this.persistDecision(
        caseId,
        physicianId,
        dto,
        labCase,
        selectedSpecialty,
        selectedSpecialtyId,
        selectedRank,
        ipAddress,
      );
    } catch (err) {
      // Aynı vakaya eşzamanlı ikinci karar (case_id unique) -> 409
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Bu vaka için hekim kararı zaten verilmiş.');
      }
      throw err;
    }
  }

  private persistDecision(
    caseId: string,
    physicianId: string,
    dto: CreateDecisionDto,
    labCase: { patientId: string; results: { flag: ResultFlag }[] },
    selectedSpecialty: { id: number; code: string; nameTr: string; isReferral: boolean } | null,
    selectedSpecialtyId: number | null,
    selectedRank: number | null,
    ipAddress?: string | null,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const decision = await tx.physicianDecision.create({
        data: {
          caseId,
          physicianId,
          type: dto.type,
          selectedSpecialtyId,
          selectedRank,
          reason: dto.reason ?? null,
          note: dto.note?.trim() || null,
          timeToDecisionMs: dto.timeToDecisionMs ?? null,
        },
        include: {
          selectedSpecialty: true,
          physician: { select: { id: true, fullName: true, email: true } },
        },
      });

      await tx.labCase.update({
        where: { id: caseId },
        data: { status: CaseStatus.DECIDED },
      });

      await this.audit.append(
        {
          actorId: physicianId,
          action: `DECISION_${dto.type}`,
          entityType: 'PhysicianDecision',
          entityId: decision.id,
          payload: {
            caseId,
            type: dto.type,
            selectedSpecialtyCode: selectedSpecialty?.code ?? null,
            selectedRank,
            reason: dto.reason ?? null,
            timeToDecisionMs: dto.timeToDecisionMs ?? null,
          },
          ipAddress: ipAddress ?? null,
        },
        tx,
      );

      let notification: unknown = null;
      // Her karar türünde hastaya nötr bir SMS gider; REJECT'te bölüm yoktur ve
      // hasta yalnızca hekimine yönlendirilir.
      const smsSpecialty = dto.type === DecisionType.REJECT ? null : selectedSpecialty;
      if (dto.type === DecisionType.REJECT || selectedSpecialty) {
        notification = await this.notifications.createSimulatedNotification(tx, {
          decisionId: decision.id,
          patientId: labCase.patientId,
          specialty: smsSpecialty,
          hasAbnormalResult: labCase.results.some((r) => r.flag !== ResultFlag.NORMAL),
          actorId: physicianId,
          ipAddress,
        });
      }

      return { decision, notification };
    });
  }
}
