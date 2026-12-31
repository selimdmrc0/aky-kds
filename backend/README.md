# Backend (NestJS + Prisma)

> Aşama 4 (Hafta 11) kapsamında uygulandı, Aşama 5 (Hafta 13) ile genişletildi. Tüm uçların belgesi çalışan sunucuda: `/api/docs`.

## Modüller ve Uç Noktalar (`/api`)

| Modül | Görev | Öne Çıkan Uçlar |
| --- | --- | --- |
| `auth` | JWT kimlik doğrulama (httpOnly `akykds_session` çerezi veya Bearer), rol guard'ı (`PHYSICIAN`, `ADMIN`) | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`, `GET /api/auth/me` |
| `catalog` | Aktif poliklinik uzmanlıkları ve 47 laboratuvar testi + referans aralıkları | `GET /api/catalog/specialties`, `GET /api/catalog/lab-tests` |
| `cases` | Sentetik vaka oluşturma, listeleme, birim dönüşümü, yaşa/cinsiyete göre referans bayrağı (`flag`) ve eGFR hesaplama | `GET /api/cases`, `GET /api/cases/:id`, `POST /api/cases` |
| `predictions` | FastAPI (`POST /v1/predict`, `X-Service-Key` ile) istemcisi, `critical_alerts`, `lift`, SHAP açıklamaları | `POST /api/cases/:id/predict` |
| `decisions` | `APPROVE` / `OVERRIDE` / `REJECT`, `MANUAL_REVIEW` ve `OVERRIDE`/`REJECT` gerekçe zorunluluğu | `POST /api/cases/:id/decision` |
| `notifications` | Tanı/değer içermeyen nötr SMS simülasyonu | Karar sonrası otomatik üretilir |
| `audit` | Kanonik JSON + SHA-256 hash zinciri, PostgreSQL `BEFORE UPDATE OR DELETE` tetikleyicisi | `AuditService.verifyChain()` |
| `admin` | Vaka/karar metrikleri, otomasyon yanlılığı uyarısı (`>=5` karar ve `>%90` onay veya `<3 sn`) | `GET /api/admin/stats`, `GET /api/admin/decisions`, `GET /api/admin/decisions/export` (CSV), `GET /api/admin/audit-logs`, `GET /api/admin/audit-logs/verify` — hepsi `?from=YYYY-AA-GG&to=YYYY-AA-GG` alır |
| `public` | Halka açık tahlil yükleme API'si (CSV / e-Nabız PDF okuma, ön değerlendirme, referans dışı değerlerin olası etkileri) — **veritabanına yazmaz**, IP başına hız sınırı | `GET /api/public/lab-tests`, `POST /api/public/parse`, `POST /api/public/evaluate` |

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
npm test                      # Birim testler + PostgreSQL üzerinde API testleri (ayrı _test veritabanı)
```

Demo hesaplar (`prisma/seed.ts`):
- `hekim@akykds.local` / `Hekim123!` (`PHYSICIAN`)
- `hekim2@akykds.local` / `Hekim123!` (`PHYSICIAN`)
- `yonetici@akykds.local` / `Admin123!` (`ADMIN`)
