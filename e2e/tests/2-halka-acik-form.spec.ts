import { expect, test } from '@playwright/test';
import { expectSafetyNotes, openPublicPage } from './helpers';

test('halka açık sayfa: formla değer gir → birim çevir → sonuç; tarayıcıda veri kalmaz', async ({ page }) => {
  const evaluateBodies: unknown[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/public/evaluate')) evaluateBodies.push(r.postDataJSON());
  });

  await openPublicPage(page);
  await page.getByLabel('Yaş').fill('45');
  await page.getByLabel('Cinsiyet').selectOption('FEMALE');

  const row = page.locator('tbody tr').first();
  await row.getByLabel('Tahlil').selectOption({ label: 'Hemoglobin' });
  await row.getByLabel('Değer').fill('91');
  await row.getByLabel('Birim').selectOption('g/L'); // 91 g/L = 9,1 g/dL
  // Boş kalan satırları sil
  while ((await page.locator('tbody tr').count()) > 1) {
    await page.locator('tbody tr').last().getByRole('button', { name: 'Satırı sil' }).click();
  }
  await page.getByRole('button', { name: 'Değerlendir' }).click();

  await expectSafetyNotes(page);
  await expect(page.getByText('Hematoloji').first()).toBeVisible();
  // Yüzdeler gösterildiğinde yanında "tanı değildir" notu olur
  await expect(page.getByText(/Bu yüzdeler tanı değildir/)).toBeVisible();
  await expect(page.getByText(/Referans aralığı dışındaki değerleriniz/)).toBeVisible();

  // Sunucuya kullanıcı birimiyle gider; çeviriyi backend yapar
  expect(evaluateBodies).toHaveLength(1);
  expect(JSON.stringify(evaluateBodies[0])).toContain('g/L');

  // Tarayıcı depolamasına hiçbir şey yazılmaz
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});
