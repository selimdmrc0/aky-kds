import { NotificationTemplate } from '@prisma/client';
import { NotificationsService } from '../src/notifications/notifications.service';

describe('NotificationsService.buildNeutralSmsMessage', () => {
  const forbiddenTerms = ['anemi', 'diyabet', 'böbrek yetmezliği', 'kanser', 'hemoglobin', 'kreatinin', 'hba1c', 'mg/dl', 'g/dl'];

  it('produces neutral message for NO_REFERRAL without diagnosis or lab values', () => {
    const res = NotificationsService.buildNeutralSmsMessage({ isReferral: false, nameTr: 'Sevk gerekmiyor' });
    expect(res.template).toBe(NotificationTemplate.NORMAL_RESULT);
    expect(res.message).toContain('referans aralığı dışında değer saptanmamıştır');
    expect(res.message).not.toMatch(/\d/);
    for (const term of forbiddenTerms) {
      expect(res.message.toLowerCase()).not.toContain(term);
    }
  });

  it('produces neutral referral message mentioning only specialty name', () => {
    const res = NotificationsService.buildNeutralSmsMessage({ isReferral: true, nameTr: 'Hematoloji' });
    expect(res.template).toBe(NotificationTemplate.REFERRAL);
    expect(res.message).toBe('Hekiminizin önerisiyle Hematoloji için randevu almanız önerilir.');
    expect(res.message).not.toMatch(/\d/);
    for (const term of forbiddenTerms) {
      expect(res.message.toLowerCase()).not.toContain(term);
    }
  });
});
