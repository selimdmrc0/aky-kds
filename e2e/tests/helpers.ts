import { expect, Page } from '@playwright/test';

/** Halka açık sayfayı açar, uyarıyı onaylar ve giriş adımına geçer. */
export async function openPublicPage(page: Page) {
  await page.goto('/tahlil-yukle');
  const next = page.getByRole('button', { name: 'Devam et' });
  await expect(next).toBeDisabled();
  await page.getByLabel(/sonucun tanı olmadığını anlıyorum/).check();
  await next.click();
}

/** Sonuç ekranında her zaman görünmesi gereken uyarı. */
export async function expectSafetyNotes(page: Page) {
  await expect(page.getByRole('heading', { name: 'Ön değerlendirme sonucu' })).toBeVisible();
  await expect(page.getByText(/hekiminize danışın/i).first()).toBeVisible();
}
