import { defineConfig, devices } from '@playwright/test';

/**
 * Uçtan uca senaryolar: sahte model servisi + gerçek backend + gerçek arayüz (Vite).
 * Backend ayrı bir veritabanında (akykds_e2e) çalışır; her çalıştırmada sıfırlanıp seed'lenir.
 *
 * Yerelde: PostgreSQL açıkken `cd backend && npm run build`, sonra `cd e2e && npm test`.
 */
const BACKEND_PORT = 3100;
const FRONTEND_PORT = 5180;
const MODEL_PORT = 8001;
const SERVICE_KEY = 'e2e-servis-anahtari';
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? 'postgresql://akykds:akykds_dev@localhost:5432/akykds_e2e?schema=public';

export const PUBLIC_RATE_LIMIT = 12;

export default defineConfig({
  testDir: './tests',
  // Senaryolar aynı veritabanını ve IP başına hız sınırını paylaşır: sırayla çalışır.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node fake-model.mjs',
      url: `http://localhost:${MODEL_PORT}/health`,
      env: { FAKE_MODEL_PORT: String(MODEL_PORT), MODEL_SERVICE_KEY: SERVICE_KEY },
      reuseExistingServer: false,
    },
    {
      // Test veritabanını temizle + migration + seed, sonra derlenmiş backend'i başlat
      command: 'node ../e2e/prepare-db.mjs && node dist/src/main',
      cwd: '../backend',
      url: `http://localhost:${BACKEND_PORT}/api/health`,
      timeout: 120_000,
      env: {
        DATABASE_URL,
        PORT: String(BACKEND_PORT),
        JWT_SECRET: 'e2e-test-anahtari-uretimde-kullanmayin',
        MODEL_SERVICE_URL: `http://localhost:${MODEL_PORT}`,
        MODEL_SERVICE_KEY: SERVICE_KEY,
        PUBLIC_RATE_LIMIT_PER_MIN: String(PUBLIC_RATE_LIMIT),
        CORS_ORIGIN: `http://localhost:${FRONTEND_PORT}`,
      },
      reuseExistingServer: false,
    },
    {
      command: `npx vite --port ${FRONTEND_PORT} --strictPort`,
      cwd: '../frontend',
      url: `http://localhost:${FRONTEND_PORT}`,
      env: { API_PROXY_TARGET: `http://localhost:${BACKEND_PORT}` },
      reuseExistingServer: false,
    },
  ],
});
