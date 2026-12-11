import { NotificationTemplate } from '@prisma/client';
import { NotificationsService } from '../src/notifications/notifications.service';

describe('NotificationsService.buildNeutralSmsMessage', () => {
  const forbiddenTerms = ['anemi', 'diyabet', 'böbrek yetmezliği', 'kanser', 'hemoglobin', 'kreatinin', 'hba1c', 'mg/dl', 'g/dl'];

  const expectNeutral = (message: string) => {
    expect(message).not.toMatch(/\d/);
    for (const term of forbiddenTerms) {
      expect(message.toLowerCase()).not.toContain(term);
    }
  };

  it('produces neutral message for NO_REFERRAL when all labs are normal', () => {
    const res = NotificationsService.buildNeutralSmsMessage({ isReferral: false, nameTr: 'Sevk gerekmiyor' }, false);
    expect(res.template).toBe(NotificationTemplate.NORMAL_RESULT);
    expect(res.message).toContain('referans aralığı dışında değer saptanmamıştır');
    expectNeutral(res.message);
  });

  it('does not claim normal results for NO_REFERRAL when an abnormal lab exists', () => {
    const res = NotificationsService.buildNeutralSmsMessage({ isReferral: false, nameTr: 'Sevk gerekmiyor' }, true);
    expect(res.template).toBe(NotificationTemplate.NO_REFERRAL_REVIEWED);
    expect(res.message).toBe(
      'Tahlil sonuçlarınız hekiminiz tarafından değerlendirilmiştir. Şu an için bir bölüme yönlendirme gerekmemektedir. Şikayetleriniz sürerse hekiminize başvurunuz.',
    );
    expect(res.message.toLowerCase()).not.toContain('saptanmamıştır');
    expect(res.message.toLowerCase()).not.toContain('normal');
    expectNeutral(res.message);
  });

  it.each([false, true])('produces neutral referral message mentioning only specialty name (abnormal=%s)', (abnormal) => {
    const res = NotificationsService.buildNeutralSmsMessage({ isReferral: true, nameTr: 'Hematoloji' }, abnormal);
    expect(res.template).toBe(NotificationTemplate.REFERRAL);
    expect(res.message).toBe('Hekiminizin önerisiyle Hematoloji için randevu almanız önerilir.');
    expectNeutral(res.message);
  });

  it.each([false, true])('produces neutral review message for REJECT without specialty (abnormal=%s)', (abnormal) => {
    const res = NotificationsService.buildNeutralSmsMessage(null, abnormal);
    expect(res.template).toBe(NotificationTemplate.REVIEW_REQUIRED);
    expect(res.message).toBe(
      'Tahlil sonuçlarınız hekiminiz tarafından değerlendirilmiştir. Değerlendirmenin tamamlanması için hekiminize başvurunuz.',
    );
    expect(res.message.toLowerCase()).not.toContain('normal');
    expectNeutral(res.message);
  });
});
