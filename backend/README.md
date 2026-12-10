# Backend (NestJS + Prisma)

> Aşama 4 (Hafta 11) kapsamında uygulanmıştır.

## Modüller ve Uç Noktalar (`/api`)

| Modül | Görev | Öne Çıkan Uçlar |
| --- | --- | --- |
| `auth` | JWT kimlik doğrulama, rol guard'ı (`PHYSICIAN`, `ADMIN`) | `POST /api/auth/login`, `GET /api/auth/me` |
| `catalog` | Aktif poliklinik uzmanlıkları ve 47 laboratuvar testi + referans aralıkları | `GET /api/catalog/specialties`, `GET /api/catalog/lab-tests` |
| `cases` | Sentetik vaka oluşturma, listeleme, referans bayrağı (`flag`) ve eGFR hesaplama | `GET /api/cases`, `GET /api/cases/:id`, `POST /api/cases` |
| `predictions` | FastAPI (`POST /v1/predict`) istemcisi, `critical_alerts`, `lift`, SHAP açıklamaları | `POST /api/cases/:id/predict` |
| `decisions` | `APPROVE` / `OVERRIDE` / `REJECT`, `MANUAL_REVIEW` ve `OVERRIDE`/`REJECT` gerekçe zorunluluğu | `POST /api/cases/:id/decision` |
| `notifications` | Tanı/değer içermeyen nötr SMS simülasyonu | Karar sonrası otomatik üretilir |
| `audit` | Kanonik JSON + SHA-256 hash zinciri, PostgreSQL `BEFORE UPDATE OR DELETE` tetikleyicisi | `AuditService.verifyChain()` |
| `admin` | Vaka/karar metrikleri, otomasyon yanlılığı uyarısı (`>=5` karar ve `>%90` onay veya `<3 sn`) | `GET /api/admin/stats`, `GET /api/admin/audit-logs`, `GET /api/admin/audit-logs/verify` |
| `public` | Halka açık tahlil yükleme API'si — **veritabanına yazmaz** | ⬜ Aşama 5 (Hafta 13) |

## Kurulum ve Çalıştırma

```bash
cp .env.example .env          # Yerel PostgreSQL 5433 için DATABASE_URL portunu 5433 olarak ayarlayın
npm install
npx prisma migrate dev        # init + trg_audit_logs_immutable migration'larını uygular
npx prisma db seed            # 7 uzmanlık, 47 tahlil, 3 kullanıcı, 9 sentetik vaka ekler
npm run build
npm start                     # Üretim derlemesi: node dist/src/main (veya npm run start:dev)
```

## Doğrulama ve Testler

```bash
npm run build
npm test                      # Birim testler + PostgreSQL ve E2E akış testleri (9/9)
```

Demo hesaplar (`prisma/seed.ts`):
- `hekim@akykds.local` / `Hekim123!` (`PHYSICIAN`)
- `hekim2@akykds.local` / `Hekim123!` (`PHYSICIAN`)
- `yonetici@akykds.local` / `Admin123!` (`ADMIN`)
