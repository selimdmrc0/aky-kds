/**
 * e2e testleri geliştirme veritabanına DEĞİL, ayrı bir test veritabanına yazar.
 *
 * - TEST_DATABASE_URL tanımlıysa o kullanılır.
 * - Değilse DATABASE_URL'deki veritabanı adına `_test` eklenir (akykds -> akykds_test).
 *
 * Her çalıştırmada şema sıfırlanır, migration'lar uygulanır ve seed yüklenir;
 * böylece testler her seferinde aynı temiz başlangıçtan çalışır.
 */
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

function readDotEnvDatabaseUrl(): string | undefined {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) return undefined;
  const line = fs
    .readFileSync(envPath, 'utf-8')
    .split(/\r?\n/)
    .find((l) => l.trim().startsWith('DATABASE_URL='));
  return line?.split('=').slice(1).join('=').trim().replace(/^"|"$/g, '');
}

export function resolveTestDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL ?? readDotEnvDatabaseUrl();
  if (!base) {
    throw new Error('Test veritabanı için TEST_DATABASE_URL veya DATABASE_URL tanımlanmalı.');
  }
  const url = new URL(base);
  const dbName = url.pathname.replace(/^\//, '');
  url.pathname = `/${dbName.endsWith('_test') ? dbName : `${dbName}_test`}`;
  return url.toString();
}

export default async function globalSetup(): Promise<void> {
  const testUrl = resolveTestDatabaseUrl();
  process.env.DATABASE_URL = testUrl;
  const env = { ...process.env, DATABASE_URL: testUrl };
  const run = (cmd: string, input?: string) =>
    execSync(cmd, { cwd: path.resolve(__dirname, '..'), env, stdio: input ? ['pipe', 'ignore', 'inherit'] : 'ignore', input });

  // Veritabanı yoksa migrate deploy oluşturur; varsa şemayı tamamen temizle.
  run('npx prisma migrate deploy');
  run('npx prisma db execute --stdin --schema prisma/schema.prisma', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  run('npx prisma migrate deploy');
  run('npx prisma db seed');
}
