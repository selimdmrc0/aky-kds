import { expect, test } from '@playwright/test';
import { PUBLIC_RATE_LIMIT } from '../playwright.config';
import { openPublicPage } from './helpers';

test('halka açık uçlar IP başına hız sınırına takılınca anlaşılır mesaj gösterilir', async ({ page }) => {
  await openPublicPage(page);
  await page.getByLabel('Yaş').fill('30');
  await page.getByLabel('Cinsiyet').selectOption('MALE');
  const row = page.locator('tbody tr').first();
  await row.getByLabel('Tahlil').selectOption({ label: 'Hemoglobin' });
  await row.getByLabel('Değer').fill('15');
  while ((await page.locator('tbody tr').count()) > 1) {
    await page.locator('tbody tr').last().getByRole('button', { name: 'Satırı sil' }).click();
  }

  // Dakikalık sınırı doldur (önceki senaryoların istekleri de sayılır)
  const body = { age: 30, sex: 'MALE', consent: true, labs: [{ code: 'hgb', value: 15 }] };
  let got429 = false;
  for (let i = 0; i < PUBLIC_RATE_LIMIT + 2; i += 1) {
    const res = await page.request.post('/api/public/evaluate', { data: body });
    if (res.status() === 429) {
      got429 = true;
      break;
    }
    expect(res.status()).toBe(200);
  }
  expect(got429).toBe(true);

  await page.getByRole('button', { name: 'Değerlendir' }).click();
  await expect(page.getByText(/Çok sık istek gönderildi/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ön değerlendirme sonucu' })).toHaveCount(0);
});
