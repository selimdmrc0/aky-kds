# Aşama 5 İlerleme Raporu — Hafta 13

**Odak:** Halka açık tahlil yükleme modülü (`/tahlil-yukle`), 47 tahlil için birim dönüşümü, güvenlik ve raporlama ekleri, tarayıcıda uçtan uca testler.

Plan: [Aşama 5 planı](https://claude.ai/artifact/NGVNtNarGFbH7p1K7txCHB) (17.12.2026). Teslim: 25.12.2026.

## 1. Tamamlanan İşler

| Faz | İş | Durum | Çıktı / Dosya |
| --- | --- | --- | --- |
| A | Tek kaynak birim tablosu (47 tahlil, standart + alternatif birimler) | ✅ | [`model/src/unit_conversions.csv`](../../model/src/unit_conversions.csv) |
| A | Backend birim dönüşümü; `LabResult.unit` girilen birim, `originalValue` girilen değer | ✅ | [`backend/src/common/units.util.ts`](../../backend/src/common/units.util.ts) |
| A | Hekim formunda tahlil başına birim seçimi | ✅ | [`frontend/src/components/NewCaseModal.tsx`](../../frontend/src/components/NewCaseModal.tsx) |
| B | Ayrı `public` modülü: giriş gerektirmez, veritabanına / denetim kaydına / loglara tahlil değeri yazmaz, IP başına hız sınırı, dosya boyutu sınırı | ✅ | [`backend/src/public/`](../../backend/src/public) |
| B | CSV okuyucu (Türkçe/İngilizce tahlil adları, `;` veya `,`, virgüllü ondalık) | ✅ | [`lab-report.parser.ts`](../../backend/src/public/lab-report.parser.ts), [`lab-names.ts`](../../backend/src/public/lab-names.ts) |
| B | e-Nabız tahlil PDF okuyucu (metinli; yaş/cinsiyet başlıktan; ad soyad ve tesis okunmaz; taranmış PDF anlaşılır mesajla reddedilir) | ✅ | aynı dosya; sahte örnek: [`backend/test/fixtures/`](../../backend/test/fixtures) |
| B | `POST /public/evaluate`: Top-3 bölüm + yüzde, yalnızca referans dışı değerler için gerekçe, kritik değer uyarısı | ✅ | [`public.service.ts`](../../backend/src/public/public.service.ts) |
| C | `/tahlil-yukle` sayfası: uyarı + onay kutusu, Değerler / CSV / PDF sekmeleri, okunan değerlerin onayı, sonuç ekranı | ✅ | [`frontend/src/pages/PublicUploadPage.tsx`](../../frontend/src/pages/PublicUploadPage.tsx) |
| D1 | Model servisi anahtarı: `MODEL_SERVICE_KEY` tanımlıysa `X-Service-Key` olmayan `/v1/predict` isteği 401 | ✅ | [`model/service/main.py`](../../model/service/main.py), [`docker-compose.yml`](../../docker-compose.yml) |
| D2 | Oturum belirteci httpOnly + SameSite=Strict çerezde (localStorage kullanılmaz), `POST /api/auth/logout`, `GET /api/auth/session` | ✅ | [`backend/src/auth/`](../../backend/src/auth) |
| E1 | Swagger API belgesi: `/api/docs` (JSON: `/api/docs-json`) | ✅ | [`backend/src/swagger.ts`](../../backend/src/swagger.ts) |
| E2 | Yönetici paneli tarih filtresi (istatistikler, karar listesi, denetim kayıtları) | ✅ | [`AdminDashboardPage.tsx`](../../frontend/src/pages/AdminDashboardPage.tsx) |
| E3 | Kararların CSV dışa aktarımı (hasta protokol no, doğum yılı, telefon ve hekim notu yok; dışa aktarma denetim kaydına yazılır) | ✅ | `GET /api/admin/decisions/export` |
| E4 | Yaşa göre referans aralığı (`age_min/age_max`; en özel uyan aralık, yoksa genel aralık). Örnek: BUN 60 yaş ve üstü 8–23 mg/dL | ✅ | [`model/src/reference_ranges.csv`](../../model/src/reference_ranges.csv), [`reference.py`](../../model/src/reference.py), [`reference.util.ts`](../../backend/src/common/reference.util.ts) |
| F1 | Tarayıcıda 5 uçtan uca senaryo (Playwright, sahte model servisiyle) | ✅ | [`e2e/`](../../e2e) |
| F2 | Senaryolar GitHub Actions'ta her PR'da çalışır | ✅ | [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) |

## 2. Doğrulama

- **Backend (`npm test`):** 6 suite, 79/79 test geçti. Kapsam: birim dönüşümü (47 tahlil gidiş-dönüş), CSV ve e-Nabız PDF okuyucu (sahte PDF), halka açık uçlar (onay zorunlu, veritabanına yazmama, hız sınırı, model anahtarı gönderimi), httpOnly çerez + çıkış, tarih filtresi, CSV dışa aktarma (hasta kimliği yok), Swagger belgesi, yaşa özel referans seçimi.
- **Model servisi (`pytest`):** 38 geçti, 9 atlandı (atlananlar eğitilmiş model dosyası isteyen testler; dosyalar repoda değil). Yeni: servis anahtarı, yaşa özel aralık.
- **Uçtan uca (`cd e2e && npm test`):** 5/5 senaryo geçti:
  1. Hekim: giriş → yeni vaka → model önerisi → gerekçeli onay → nötr SMS (değer/tanı içermez) → çıkış; belirteç `document.cookie` ve localStorage'da görünmez.
  2. Halka açık form: g/L ile girilen hemoglobin → sonuç, "Bu yüzdeler tanı değildir" notu; tarayıcı depolamasına yazılmaz.
  3. CSV: yaş/cinsiyet ve değerler okunur, tanınmayan satır ayrı listelenir, onay işaretlenmeden değerlendirme yapılmaz.
  4. e-Nabız PDF: taranmış PDF reddedilir; sahte örnekten 10+ tahlil, yaş ve cinsiyet okunur; ad soyad gösterilmez.
  5. Hız sınırı: sınır aşılınca "Çok sık istek gönderildi" mesajı.
- **Gerçek PDF denemesi:** 6 gerçek e-Nabız PDF'iyle yerelde denendi (28–43 tahlil, yaş ve cinsiyet okundu). Kişisel veri içerdikleri için repoya, testlere veya belgelere konmadı.

## 3. Geçiş Notları

- **Yeniden giriş:** Oturum artık çerezde tutulduğundan güncellemeden sonra herkes bir kez yeniden giriş yapar.
- **Model servisi anahtarı:** `docker compose` iki servise aynı varsayılan anahtarı verir. Gerçek kurulumda `MODEL_SERVICE_KEY` ortam değişkeniyle değiştirilmelidir.
- **HTTPS:** HTTPS arkasında `COOKIE_SECURE=1` verilmelidir (yerel http'de kapalı).
- **Referans aralıkları:** Seed artık referans aralıklarını her çalıştırmada CSV ile eşitler; yaşa özel yeni satırlar mevcut veritabanına da gelir.

## 4. Bilinen Sınırlar

- Yaşa özel aralık şu an yalnızca BUN için tanımlı (mekanizma hazır; yeni satır CSV'ye eklenerek genişletilir). Model girdileri (eğitimdeki referans bayrakları) değişmedi; yaş yalnızca kural katmanında ve gerekçe metinlerinde kullanılır.
- Uçtan uca testler sahte model servisiyle çalışır; gerçek model sonucu (`xgb-nhanes-v2.0`) yerel makinede `docker compose up --build` ile denenmelidir.
- Taranmış PDF ve fotoğraf (OCR) kapsam dışıdır.

## 5. Sonraki Aşama (Aşama 6 — Hafta 14)

- Final değerlendirme ve gösterim.
