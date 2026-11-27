# Model Değerlendirme Tablosu (Doğrulama Kümesi, `n = 664`)

> Bu sonuçlar doğrulama kümesine aittir; test kümesine Aşama 6'ya kadar dokunulmamıştır.
> Parantez içi değerler 1.000 tekrarlı bootstrap %95 güven aralıklarıdır.

## 1. Ana Karşılaştırma

| Model | Top-1 Doğruluk | Top-3 Doğruluk | Makro Recall | Kritik Recall Ort. | Log-Loss | ECE |
| --- | --- | --- | --- | --- | ---: | ---: |
| LR Baseline | %34.5 (31.3–38.4) | %83.9 (81.2–86.8) | %48.4 (40.7–55.6) | %53.7 (40.2–67.1) | 1.5614 | 0.0994 |
| XGBoost (Kalibrasyonsuz) | %73.8 (70.3–77.3) | %94.9 (93.2–96.4) | %38.2 (32.2–45.3) | %29.9 (17.5–44.3) | 0.8733 | 0.1148 |
| XGBoost + Kalibrasyon | %77.3 (74.1–80.3) | %95.2 (93.5–96.7) | %28.6 (24.2–33.8) | %13.6 (4.5–24.8) | 0.7667 | 0.0410 |

## 2. Sınıf Bazında Duyarlılık (Recall)

| Sınıf | LR Baseline | XGBoost (Kalibrasyonsuz) | XGBoost + Kalibrasyon |
| --- | ---: | ---: | ---: |
| Hematoloji (`HEMATOLOGY`) | %56.5 | %26.1 | %4.3 |
| Endokrinoloji (`ENDOCRINOLOGY`) | %55.6 | %68.9 | %62.2 |
| Nefroloji (`NEPHROLOGY`) | %63.6 | %45.5 | %36.4 |
| Gastroenteroloji / Hepatoloji (`GASTROENTEROLOGY`) | %45.0 | %10.0 | %0.0 |
| Kardiyoloji (`CARDIOLOGY`) | %40.9 | %18.2 | %0.0 |
| Göğüs Hastalıkları (`PULMONOLOGY`) | %47.9 | %10.4 | %0.0 |
| Sevk gerekmiyor (`NO_REFERRAL`) | %28.9 | %88.3 | %97.0 |

## 3. Alt Grup Adaleti (Kalibre XGBoost)

| Boyut | Grup | n | Top-1 | Top-3 | Makro Recall | ECE |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Cinsiyet | Kadın | 291 | %75.3 | %94.8 | %23.4 | 0.0261 |
| Cinsiyet | Erkek | 373 | %78.8 | %95.4 | %32.4 | 0.0633 |
| Yaş | 20–39 | 297 | %80.1 | %97.6 | %21.4 | 0.0421 |
| Yaş | 40–59 | 236 | %78.4 | %94.1 | %28.6 | 0.1007 |
| Yaş | 60+ | 131 | %68.7 | %91.6 | %28.4 | 0.0746 |

## 4. Hematoloji Kan Sayımı Ablasyonu (Sızıntı / Bağımlılık Analizi)

- Çıkarılan özellikler: `hgb, hct, rbc, mcv, mch, mchc`
- Kalibrasyonsuz XGBoost Hematoloji recall: **%26.1** → kan sayımı olmadan **%21.7**
- Genel Top-3: **%94.6**, Makro Recall: **%34.7**
