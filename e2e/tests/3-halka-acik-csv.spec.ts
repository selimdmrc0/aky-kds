import { expect, test } from '@playwright/test';
import { expectSafetyNotes, openPublicPage } from './helpers';

test('halka açık sayfa: CSV yükle → okunan değerleri onayla → sonuç', async ({ page }) => {
  await openPublicPage(page);
  await page.getByRole('button', { name: 'CSV yükle' }).click();

  const csv = ['tahlil;deger;birim', 'Yaş;52', 'Cinsiyet;Erkek', 'Hemoglobin;14,8;g/dL', 'Glukoz;5,2;mmol/L', 'Bilinmeyen test;3;x'].join('\n');
  await page.locator('input[type=file]').setInputFiles({ name: 'tahliller.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf-8') });

  // Okunan değerler düzenlenebilir tabloda; tanınmayan satır ayrıca listelenir
  await expect(page.getByLabel('Yaş')).toHaveValue('52');
  await expect(page.getByLabel('Cinsiyet')).toHaveValue('MALE');
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(page.getByText('Kullanılmayan 1 satır')).toBeVisible();

  // Kullanıcı onaylamadan değerlendirme yapılmaz
  await page.getByRole('button', { name: 'Değerlendir' }).click();
  await expect(page.getByText(/karşılaştır/i).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ön değerlendirme sonucu' })).toHaveCount(0);

  await page.getByLabel('Dosyadan okunan değerleri raporumla karşılaştırdım.').check();
  await page.getByRole('button', { name: 'Değerlendir' }).click();

  await expectSafetyNotes(page);
  // Değerler normal ve en olası sonuç "Sevk gerekmiyor" → yüzdeler yerine sade özet
  await expect(page.getByText(/referans aralığında görünüyor ve model belirli bir bölüme yönlendirme önermiyor/)).toBeVisible();
});
