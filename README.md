# Akıllı Klinik Yönlendirme ve Karar Destek Sistemi (AKY-KDS)

> ⚠️ Bu çalışma bir **araştırma prototipidir**. Klinik kullanıma hazır değildir ve gerçek hastalarda kullanılamaz.

Laboratuvar sonuçlarındaki anormal değerleri vurgulayan, en olası üç uzmanlık bölümünü (Top-3) kalibre güven skoru ve SHAP gerekçesiyle öneren ve nihai kararı **hekim onayına** sunan klinik karar destek sistemi (CDSS) prototipi.

## Repo Yapısı

```
aky-kds/
├── docs/                     # Rapor ekleri ve tasarım belgeleri
│   ├── mimari.md             # Sistem mimarisi ve akışlar
│   ├── er-diyagrami.md       # ER diyagramı + tablo açıklamaları
│   ├── model-servisi-sozlesmesi.md  # NestJS ↔ FastAPI sözleşmesi
│   ├── etiket-esleme.md      # Tanı → uzmanlık eşleme tablosu (okunabilir kopya)
│   ├── etiket-esleme-v1.xlsx # Eşleme tablosu + hekim doğrulama sayfası
│   ├── ilerleme/             # Aşama sonu ilerleme raporları
│   └── img/
├── model/                    # Python: veri hazırlama, eğitim, model servisi
│   ├── data/                 # raw/ ve processed/ git'e girmez
│   ├── notebooks/            # Keşifsel analiz
│   ├── src/                  # Veri hazırlama, eğitim, değerlendirme kodu
│   └── service/              # FastAPI tahmin servisi (Aşama 3)
├── backend/                  # NestJS + Prisma (Aşama 4)
│   └── prisma/schema.prisma  # Veritabanı şeması
├── frontend/                 # React: hekim paneli + tahlil yükleme sayfası (Aşama 4–5)
├── e2e/                      # Tarayıcıda uçtan uca testler (Playwright, Aşama 5)
└── docker-compose.yml        # Tüm sistem: PostgreSQL, model servisi, API, önyüz
```

## Teknolojiler

| Katman | Teknoloji |
| --- | --- |
| Önyüz | React, Bootstrap |
| Arka yüz | NestJS, TypeScript, Prisma |
| Veritabanı | PostgreSQL |
| Model servisi | Python, FastAPI |
| ML | XGBoost, scikit-learn, SHAP |

## Takvim

| Aşama | Hafta | Odak | Durum |
| --- | --- | --- | --- |
| 1 | 5 | Proje tanımı, veri erişimi, etiket stratejisi, mimari, ER | ✅ Tamamlandı |
| 2 | 7 | Veri hazırlama, baseline (lojistik regresyon) | ✅ Tamamlandı |
| 3 | 9 | XGBoost, kalibrasyon, SHAP, FastAPI servisi | ✅ Tamamlandı |
| 4 | 11 | Backend, veritabanı, hekim paneli | ✅ Tamamlandı |
| 5 | 13 | Tahlil yükleme modülü, entegrasyon, test | ✅ Tamamlandı ([rapor](docs/ilerleme/hafta-13.md)) |
| 6 | 14 | Final değerlendirme ve gösterim | 🟡 Sıradaki |

## Veri

Ana veri seti: **NHANES 2013–2023 (4 çakışmayan döngü: `2013–2014`, `2015–2016`, `2017–Mart 2020`, `2021–2023`)** (açık erişim). MIMIC-IV erişimi sağlanırsa değerlendirilir; MIMIC-IV verisi ve türevleri **hiçbir koşulda** bu repoya veya harici yapay zeka servislerine yüklenmez (PhysioNet DUA). Ayrıntılar: [model/data/README.md](model/data/README.md).

## Tek komutla çalıştırma (Docker)

Docker Desktop kuruluysa tüm sistem (PostgreSQL, model servisi, klinik API, önyüz) tek komutla açılır:

```bash
docker compose up --build
```

- Önyüz: http://localhost:5173 · API: http://localhost:3000/api · API belgesi: http://localhost:3000/api/docs · Model servisi: http://localhost:8000
- Halka açık tahlil yükleme sayfası: http://localhost:5173/tahlil-yukle (giriş gerekmez; değerler kaydedilmez).
- Eğitilmiş model dosyaları git'te yoktur; `model/artifacts/xgb_v2/` klasöründeki yerel dosyalar konteynere salt okunur bağlanır.
- Veritabanı açılışta otomatik migrate edilir ve demo verisi yüklenir. Sıfırlamak için: `docker compose down -v`.
- Yerelde 5432 portu doluysa: `DB_PORT=5434 docker compose up --build`.
- Backend ile model servisi paylaşılan bir anahtarla konuşur (`MODEL_SERVICE_KEY`). Varsayılan değer yalnızca yerel deneme içindir; başka bir değer için: `MODEL_SERVICE_KEY=uzun-gizli-deger docker compose up --build`.
- Aşama 5 güncellemesinden sonra oturum çerezde tutulduğu için bir kez yeniden giriş yapmanız gerekir.

## Geliştirme (hızlı başlangıç)

### 1. Veritabanı (PostgreSQL)

Docker ile veya yerel PostgreSQL 15+ ile çalıştırılabilir. Yerel PostgreSQL (port `5433`) kullanılıyorsa:

```bash
# Docker alternatifi (varsayılan port 5432):
# docker compose up -d db

# Yerel PostgreSQL 15 örneği (Windows PowerShell, port 5433):
& "C:\Program Files\PostgreSQL\15\bin\pg_ctl.exe" -D "backend\.pgdata" -l "backend\.pgdata.log" -o "-p 5433" start
```

### 2. Model Servisi (Python / FastAPI — Port 8000)

```bash
cd model
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt   # yalnızca servis için: requirements-service.txt
# Not: scikit-learn / xgboost / shap sürümleri modelle birebir aynı olmalı
# (requirements-service.txt'de sabitli). Farklıysa servis başlamaz.

# Model (`v2`) hazır değilse yeniden üretme:
# python -m src.download && python -m src.build_dataset --version v2 && python -m src.split --version v2
# python -m src.train_xgb --version v2 && python -m src.calibrate --version v2
uvicorn service.main:app --port 8000
```

### 3. Klinik API (NestJS + Prisma — Port 3000) ve Önyüz (React + Vite — Port 5173)

```bash
# Backend
cd backend
cp .env.example .env          # Yerel PG 5433 için DATABASE_URL portunu 5433 yapın; JWT_SECRET zorunludur
npm install
npx prisma migrate dev
npx prisma db seed
npm run build && npm start    # veya geliştirme için: npm run start:dev

# Frontend (yeni terminal)
cd frontend
npm install
npm run dev
```

Demo giriş hesapları (`backend/prisma/seed.ts`):
- Hekim 1: `hekim@akykds.local` / `Hekim123!`
- Hekim 2: `hekim2@akykds.local` / `Hekim123!`
- Yönetici: `yonetici@akykds.local` / `Admin123!`

### 4. Testler

```bash
cd backend && npm test                 # API testleri (PostgreSQL açık olmalı)
cd model && python -m pytest -q        # model servisi testleri
cd e2e && npm install && npm test      # tarayıcıda 5 senaryo (önce: cd backend && npm run build)
```

Uçtan uca testler sahte model servisiyle ve ayrı bir veritabanında (`akykds_e2e`) çalışır; gerçek model dosyası gerekmez. Hepsi her PR'da GitHub'da otomatik çalışır.

Ayrıntılar için [backend/README.md](backend/README.md) ve [frontend/README.md](frontend/README.md) dosyalarına bakın.
