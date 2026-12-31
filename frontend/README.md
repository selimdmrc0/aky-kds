# Frontend (React + Bootstrap)

> Aşama 4 (Hafta 11) hekim ve yönetici panelleri, Aşama 5 (Hafta 13) `/tahlil-yukle` modülü, yönetici tarih filtresi ve CSV dışa aktarma. Oturum belirteci tarayıcıda saklanmaz (httpOnly çerez).

## Rotalar

| Rota | Erişim | İçerik |
| --- | --- | --- |
| `/giris` | Herkes | Hekim / yönetici JWT girişi ve hızlı sentetik demo hesapları |
| `/hekim` | PHYSICIAN, ADMIN | Vaka kuyruğu, filtreler, "+ Yeni Sentetik Vaka Ekle" modalı ve tek tıkla tahmin |
| `/hekim/vaka/:id` | PHYSICIAN, ADMIN | 3 modül: 1) Nesnel Veri Paneli · 2) Yapay Zeka & SHAP Paneli · 3) Hekim Onay & Nötr SMS Paneli |
| `/yonetici` | ADMIN | Tarih aralığı seçimi, KPI kartları, otomasyon yanlılığı izleme tablosu, gerekçe dağılımı, karar listesi ve CSV indirme, SHA-256 hash zinciri doğrulama ve denetim kayıtları |
| `/tahlil-yukle` | Herkes | Uyarı + onay, değer formu / CSV / e-Nabız PDF yükleme, okunan değerlerin onayı, ön değerlendirme sonucu (değerler kaydedilmez) |

## Tasarım Kuralları

- Tüm sayfalarda üst şeritte **Araştırma Prototipi (AKY-KDS)** uyarısı görünür.
- Gerekçe kodu ve aksiyon formu onay butonuyla aynı ekrandadır; `OVERRIDE`, `REJECT` ve `MANUAL_REVIEW` vakada `APPROVE` için gerekçe kodu zorunludur.
- Vaka detay ekranı açılışından karar gönderimine kadar geçen süre `timeToDecisionMs` olarak ölçülüp kaydedilir.

## Kurulum ve Çalıştırma

```bash
npm install
npm run dev                   # Vite geliştirme sunucusu (http://localhost:5173, /api -> localhost:3000 proxy)
npm run build                 # TypeScript + Vite üretim derlemesi
```
