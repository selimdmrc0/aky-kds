import path from 'node:path';
import { expect, test } from '@playwright/test';
import { expectSafetyNotes, openPublicPage } from './helpers';

// Sahte kişiyle üretilmiş, e-Nabız düzeninde örnek PDF (gerçek kişisel veri içermez)
const SAMPLE_PDF = path.resolve(__dirname, '../../backend/test/fixtures/enabiz-ornek.pdf');
const SCANNED_PDF = path.resolve(__dirname, '../../backend/test/fixtures/taranmis-ornek.pdf');

test('halka açık sayfa: e-Nabız PDF → yaş/cinsiyet ve değerler okunur → sonuç', async ({ page }) => {
  await openPublicPage(page);
  await page.getByRole('button', { name: 'e-Nabız PDF yükle' }).click();

  // Metni olmayan (taranmış) PDF anlaşılır bir mesajla reddedilir
  await page.locator('input[type=file]').setInputFiles(SCANNED_PDF);
  await expect(page.getByText(/okunabilir metin yok/)).toBeVisible();

  await page.locator('input[type=file]').setInputFiles(SAMPLE_PDF);
  await expect(page.getByLabel('Yaş')).not.toHaveValue('');
  await expect(page.getByLabel('Cinsiyet')).not.toHaveValue('');
  expect(await page.locator('tbody tr').count()).toBeGreaterThan(10);
  // Ad soyad okunmaz / gösterilmez
  await expect(page.getByText('ÖRNEK HASTA')).toHaveCount(0);

  await page.getByLabel('Dosyadan okunan değerleri raporumla karşılaştırdım.').check();
  // Birimi seçilmesi gereken satır varsa sil
  const needsUnit = page.locator('tr.table-warning');
  while ((await needsUnit.count()) > 0) {
    await needsUnit.first().getByRole('button', { name: 'Satırı sil' }).click();
  }
  await page.getByRole('button', { name: 'Değerlendir' }).click();
  await expectSafetyNotes(page);
});
