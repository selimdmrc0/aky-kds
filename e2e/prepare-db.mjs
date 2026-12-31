// Uçtan uca testlerin kendi veritabanını (adı _e2e ile biter) temiz başlangıca getirir:
// migration'lar + seed. backend/test/global-setup.ts ile aynı yöntem. Geliştirme
// veritabanına dokunmamak için adı _e2e ile bitmeyen veritabanında çalışmaz.
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.DATABASE_URL;
if (!url || !new URL(url).pathname.replace(/^\//, '').endsWith('_e2e')) {
  console.error('prepare-db: DATABASE_URL tanımlı olmalı ve veritabanı adı _e2e ile bitmeli.');
  process.exit(1);
}
const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../backend');
const run = (cmd, input) =>
  execSync(cmd, { cwd: backendDir, env: process.env, stdio: input ? ['pipe', 'inherit', 'inherit'] : 'inherit', input });

run('npx prisma migrate deploy'); // veritabanı yoksa oluşturur
run('npx prisma db execute --stdin --schema prisma/schema.prisma', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
run('npx prisma migrate deploy');
run('npx prisma db seed');
