# Sistem Mimarisi (v2)

> Aşama 1 / Hafta 5'te taslak olarak yazıldı; Aşama 5 / Hafta 13'te güncellendi (servis anahtarı, oturum çerezi, API belgesi, halka açık modül).

![AKY-KDS mimari şeması](img/mimari.png)

## Bileşenler

```mermaid
flowchart TD
    subgraph FE["Önyüz (React + Bootstrap) — frontend/"]
        HP["Hekim paneli<br/>/hekim — 3 modül"]
        TY["Tahlil yükleme sayfası<br/>/tahlil-yukle — ayrı rota"]
    end

    subgraph BE["Arka yüz (NestJS) — backend/"]
        KA["Klinik API<br/>JWT, rol, karar, SMS simülasyonu"]
        BA["Bilgilendirme API<br/>ayrı uç, veritabanına yazmaz"]
    end

    DB[("PostgreSQL<br/>Prisma, denetim logu")]
    MS["Model servisi (FastAPI) — model/service/<br/>Top-3, güven skoru, SHAP"]

    HP -->|"HTTPS + httpOnly oturum çerezi (JWT)"| KA
    TY -->|"HTTPS, IP başına hız sınırı"| BA
    KA --> DB
    KA -->|"POST /v1/predict + X-Service-Key"| MS
    BA -->|"POST /v1/predict + X-Service-Key"| MS
```

| Bileşen | Klasör | Teknoloji | Sorumluluk |
| --- | --- | --- | --- |
| Hekim paneli | `frontend/` | React, Bootstrap | Objektif veri paneli, yapay zeka karar ve gerekçe paneli, onay ve aksiyon paneli |
| Tahlil yükleme sayfası | `frontend/` | React | Uyarı + onay kutusu, form / CSV-PDF yükleme, değerlerin kullanıcıya onaylatılması |
| Klinik API | `backend/` | NestJS, TypeScript, Prisma | Kimlik doğrulama, rol, vaka/tahlil, birim dönüşümü, model çağrısı, karar kaydı, SMS simülasyonu, denetim logu, yönetici raporu ve CSV dışa aktarma. Belgesi: `/api/docs` |
| Bilgilendirme API | `backend/src/public/` | NestJS (ayrı modül) | CSV / e-Nabız PDF okuma, birim dönüşümü, girdi doğrulama, dosya tür/boyut kontrolü, istek sınırlama; **veritabanına, denetim kaydına ve loglara tahlil değeri yazmaz** |
| Veritabanı | `backend/prisma/` | PostgreSQL | Bkz. [er-diyagrami.md](er-diyagrami.md) |
| Model servisi | `model/service/` | Python, FastAPI, XGBoost, SHAP | Tahmin, kalibrasyon, SHAP gerekçesi. Sözleşme: [model-servisi-sozlesmesi.md](model-servisi-sozlesmesi.md) |

## Akışlar

### Klinik akış (hekim onaylı)

```mermaid
sequenceDiagram
    autonumber
    actor H as Hekim
    participant FE as Hekim paneli
    participant API as Klinik API (NestJS)
    participant MS as Model servisi (FastAPI)
    participant DB as PostgreSQL

    Note over API,DB: Tahliller sisteme düşer (prototipte sentetik seed)
    API->>DB: LabCase + LabResult (flag hesaplanır)
    API->>MS: POST /v1/predict (yaş, cinsiyet, tahliller)
    MS-->>API: Top-3, kalibre güven, SHAP gerekçesi, status
    API->>DB: Prediction + Items + Explanations, AuditLog
    H->>FE: Vakayı açar
    FE->>API: GET /cases/:id (JWT)
    API-->>FE: Anormal değerler + öneri + gerekçe
    H->>FE: Onay / farklı bölüm / red (+ gerekçe kodu)
    FE->>API: POST /cases/:id/decision
    API->>DB: PhysicianDecision, AuditLog
    API->>DB: Notification (SMS_SIMULATED, nötr metin)
```

### Bilgilendirme akışı (onaysız)

```mermaid
sequenceDiagram
    autonumber
    actor K as Kullanıcı
    participant FE as Tahlil yükleme sayfası
    participant BA as Bilgilendirme API
    participant MS as Model servisi

    FE->>K: Yapay zeka uyarısı + onay kutusu
    K->>FE: Değer girişi veya CSV/PDF
    FE->>BA: (dosya ise) POST /public/parse
    BA-->>FE: Okunan değerler + birimler
    K->>FE: Değerleri onaylar
    FE->>BA: POST /public/evaluate
    BA->>MS: POST /v1/predict
    MS-->>BA: Top-3, güven, gerekçe
    BA-->>FE: "Başvurabileceğiniz bölümler" (veri saklanmaz)
```

## Temel İlkeler

- **ML kodu NestJS içinde çalışmaz.** Model ayrı FastAPI servisidir; NestJS HTTP ile çağırır. Giriş-çıkış sözleşmesi sabittir, veri seti/model değişse de diğer katmanlar etkilenmez.
- **Hekim onayı olmadan hiçbir işlem yapılmaz**; SMS yalnızca karar sonrası ve yalnızca simüle edilir, tanı/tahlil bilgisi içermez.
- **Bilgilendirme modülü klinik akıştan ayrıdır**: ayrı rota, ayrı API ucu, denetim loguna ve hasta kayıtlarına yazmaz, veriyi varsayılan olarak saklamaz.
- **Güvenlik**: JWT + rol (PHYSICIAN, ADMIN), TLS, append-only denetim kaydı, istek sınırlama, dosya tür/boyut kontrolü.

## Güvenlik ayrıntıları (Aşama 5)

| Konu | Uygulama |
| --- | --- |
| Oturum | Giriş, JWT'yi `akykds_session` çerezine koyar: httpOnly (sayfa kodu okuyamaz), SameSite=Strict (başka siteden gelen isteklerde gönderilmez), Path=/api, HTTPS'te `COOKIE_SECURE=1` ile Secure. Arayüz belirteci saklamaz; açılışta `GET /api/auth/session` ile oturumu sorar. `POST /api/auth/logout` çerezi siler. API istemcileri `Authorization: Bearer` da kullanabilir. |
| Model servisi | `MODEL_SERVICE_KEY` tanımlıysa model servisi `X-Service-Key` başlığı olmayan veya yanlış olan `/v1/predict` isteklerini 401 ile reddeder (sabit zamanlı karşılaştırma). Backend anahtarı her çağrıda gönderir. `/health` açıktır. |
| Halka açık uçlar | IP başına dakikada `PUBLIC_RATE_LIMIT_PER_MIN` istek; dosya en fazla `UPLOAD_MAX_BYTES`; dosya türü uzantıya değil içeriğe bakılarak belirlenir; dosya diske yazılmaz. Açık onay (`consent=true`) olmadan değerlendirme yapılmaz. |
| Yönetici raporu | CSV dışa aktarma hasta protokol no, doğum yılı, telefon ve hekim notunu içermez; formül enjeksiyonuna karşı hücreler temizlenir; her dışa aktarma denetim kaydına yazılır. |

## Referans aralıkları ve birimler

- Tek kaynak: `model/src/reference_ranges.csv` ve `model/src/unit_conversions.csv`. Model servisi doğrudan, backend seed ve dönüşüm kodu aynı dosyalardan okur.
- Referans seçimi: yaşa özel satır (`age_min/age_max`) > cinsiyete özel satır > ortak satır. Yaş bilinmiyorsa veya aralık dışındaysa genel aralık kullanılır. Model eğitiminde kullanılan bayraklar yalnızca genel aralıklarla hesaplanır (model girdileri değişmez).
- Birim: kullanıcı birimi seçer; backend standart birime çevirir. Vaka kaydında girilen birim ve değer de saklanır.

## Referans dışı değerlerin olası etkileri

- Halka açık sonuç ekranı, modelin ilk 3 nedeni arasında olmasa da **tüm** referans dışı değerleri olası etkileriyle listeler (`POST /api/public/evaluate` → `outOfRange`). Kritik değerler önce gelir.
- Metinler sabittir: `backend/src/public/lab-effects.ts`. Yapay zekâ üretimi değildir; çalışma anında dışarıya istek gönderilmez. Düşük/yüksek/kritik ayrımı model servisinin `rule_check` sonucundan alınır.
- Hafif ve kritik sapmanın metni ayrıdır; genelde belirti vermeyen sapmada bu açıkça yazılır. İlişkili tahliller (ör. hemoglobin, hematokrit) tek açıklamada toplanır.
- Kaynak: MedlinePlus (her açıklamanın altında bağlantısı vardır). **Sınır:** Türkçe metinler hekim tarafından doğrulanmamıştır; genel bilgidir, tanı değildir.
- `reference_ranges.csv` dosyasına yeni bir sınır eklenirse metni de yazılmalıdır; eksikse `backend/test/lab-effects.spec.ts` testi düşer.

## Testler

| Katman | Komut | İçerik |
| --- | --- | --- |
| Backend | `cd backend && npm test` | Birim + PostgreSQL üzerinde API testleri (ayrı `_test` veritabanı) |
| Model servisi | `cd model && python -m pytest -q` | Kural katmanı, etiketler, metrikler, servis anahtarı |
| Uçtan uca | `cd e2e && npm test` | Tarayıcıda 5 senaryo; sahte model servisi ve ayrı `_e2e` veritabanı |

Hepsi her PR'da GitHub Actions'ta çalışır.

## Geliştirme Ortamı Portları (öneri)

| Servis | Port |
| --- | --- |
| React (Vite) | 5173 |
| NestJS | 3000 |
| FastAPI | 8000 |
| PostgreSQL (docker compose) | 5432 |
| API belgesi (Swagger) | 3000 → `/api/docs` |
| Uçtan uca testler (geçici) | 3100 backend, 5180 önyüz, 8001 sahte model |
