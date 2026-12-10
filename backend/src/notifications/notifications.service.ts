import { Injectable } from '@nestjs/common';
import { NotificationChannel, NotificationTemplate, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly audit: AuditService) {}

  /**
   * Rapor §3: SMS içeriğinde tanı veya tahlil bilgisi YER ALMAZ.
   * Sevk gerekmeyen vakada "değer saptanmamıştır" ifadesi yalnızca tüm
   * tahliller referans aralığındaysa kullanılır; aksi halde hastaya yanlış
   * güvence vermeyen nötr bir mesaj gönderilir.
   */
  static buildNeutralSmsMessage(
    specialty: { isReferral: boolean; nameTr: string },
    hasAbnormalResult: boolean,
  ): {
    template: NotificationTemplate;
    message: string;
  } {
    if (!specialty.isReferral && hasAbnormalResult) {
      return {
        template: NotificationTemplate.NO_REFERRAL_REVIEWED,
        message:
          'Tahlil sonuçlarınız hekiminiz tarafından değerlendirilmiştir. Şu an için bir bölüme yönlendirme gerekmemektedir. Şikayetleriniz sürerse hekiminize başvurunuz.',
      };
    }
    if (!specialty.isReferral) {
      return {
        template: NotificationTemplate.NORMAL_RESULT,
        message:
          'Tahlil sonuçlarınızda referans aralığı dışında değer saptanmamıştır. Şikayetleriniz sürerse hekiminize başvurunuz.',
      };
    }
    return {
      template: NotificationTemplate.REFERRAL,
      message: `Hekiminizin önerisiyle ${specialty.nameTr} için randevu almanız önerilir.`,
    };
  }

  async createSimulatedNotification(
    tx: Prisma.TransactionClient,
    params: {
      decisionId: string;
      patientId: string;
      specialty: { isReferral: boolean; nameTr: string };
      hasAbnormalResult: boolean;
      actorId: string;
      ipAddress?: string | null;
    },
  ) {
    const { template, message } = NotificationsService.buildNeutralSmsMessage(
      params.specialty,
      params.hasAbnormalResult,
    );
    const notification = await tx.notification.create({
      data: {
        decisionId: params.decisionId,
        patientId: params.patientId,
        channel: NotificationChannel.SMS_SIMULATED,
        template,
        message,
      },
    });
    await this.audit.append(
      {
        actorId: params.actorId,
        action: 'SMS_SIMULATED',
        entityType: 'Notification',
        entityId: notification.id,
        payload: { decisionId: params.decisionId, template },
        ipAddress: params.ipAddress ?? null,
      },
      tx,
    );
    return notification;
  }
}
