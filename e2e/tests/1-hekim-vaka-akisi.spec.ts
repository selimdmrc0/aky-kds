import { expect, test } from '@playwright/test';

test('hekim: giriş → yeni vaka → model önerisi → karar → nötr hasta SMS’i → çıkış', async ({ page, context }) => {
  await page.goto('/hekim');
  await expect(page).toHaveURL(/\/giris/);

  await page.getByLabel(/E-posta/i).fill('hekim@akykds.local');
  await page.getByLabel(/Parola/i).fill('Hekim123!');
  await page.getByRole('button', { name: /Giriş/ }).click();
  await expect(page).toHaveURL(/\/hekim/);

  // Oturum httpOnly çerezde; sayfa kodu belirteci göremez
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === 'akykds_session')?.httpOnly).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain('akykds_session');
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);

  // Yeni vaka: tek satır, düşük hemoglobin (sahte model → Hematoloji)
  await page.getByRole('button', { name: /Yeni Sentetik Vaka Ekle/ }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Doğum Yılı').fill('1980');
  await modal.getByLabel('Cinsiyet').selectOption('FEMALE');
  const firstRow = modal.locator('tbody tr').first();
  await firstRow.locator('select').first().selectOption('hgb');
  await firstRow.locator('input[type=number]').fill('9.1');
  // Fazla satırları sil (şablon dışı varsayılan satırlar)
  while ((await modal.locator('tbody tr').count()) > 1) {
    await modal.locator('tbody tr').last().getByRole('button', { name: '×' }).click();
  }
  await modal.getByRole('button', { name: /Vakayı Oluştur/ }).click();

  await expect(page).toHaveURL(/\/hekim\/vaka\//);
  await expect(page.getByText('Hematoloji').first()).toBeVisible();
  await expect(page.getByText('Karar Türü')).toBeVisible();

  // Manuel inceleme vakasında onay gerekçe ister
  const form = page.locator('form').filter({ hasText: 'Karar Türü' });
  // Varsayılan seçim: Top-3'ün ilk bölümü
  await form.locator('select').filter({ hasText: 'Seçiniz...' }).selectOption('CLINICAL_JUDGEMENT');
  await form.getByRole('button', { name: /Kararı Onayla ve Kaydet/ }).click();

  const sms = page.locator('.card.bg-light').filter({ hasText: 'Simüle Edilmiş Hasta SMS' });
  await expect(sms).toBeVisible();
  const message = await sms.locator('p').first().innerText();
  // Nötr bilgilendirme kuralı: tahlil değeri veya tanı yok
  expect(message).not.toMatch(/\d+[.,]\d/);
  expect(message).not.toMatch(/hemoglobin|anemi/i);

  await page.getByRole('button', { name: /Çıkış/ }).click();
  await expect(page).toHaveURL(/\/giris/);
  expect((await context.cookies()).find((c) => c.name === 'akykds_session')).toBeUndefined();
});
