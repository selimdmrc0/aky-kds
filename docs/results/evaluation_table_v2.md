# Model Değerlendirme Tablosu (Doğrulama Kümesi `v2`, `n = 2061`)

> Bu sonuçlar doğrulama kümesine aittir; test kümesine Aşama 6'ya kadar dokunulmamıştır.
> Parantez içi değerler 1.000 tekrarlı bootstrap %95 güven aralıklarıdır.

## 1. Ana Karşılaştırma

| Model | Top-1 Doğruluk | Top-3 Doğruluk | Makro Recall | Kritik Recall Ort. | Kritik Top-3 Recall | Makro AUROC | Log-Loss | ECE |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| LR Baseline | %34.2 (32.2–36.3) | %83.4 (81.7–84.9) | %42.9 (38.5–47.0) | %48.0 (39.5–56.4) | %74.5 | 0.767 | 1.5821 | 0.0974 |
| XGBoost (Kalibrasyonsuz) | %74.9 (73.0–76.7) | %93.9 (92.9–94.9) | %36.2 (32.8–39.8) | %27.4 (21.0–34.8) | %64.9 | 0.779 | 0.8936 | 0.1600 |
| XGBoost + Kalibrasyon | %78.5 (76.7–80.3) | %93.9 (92.8–94.9) | %27.5 (25.0–30.3) | %11.6 (6.6–17.4) | %54.5 | 0.785 | 0.7615 | 0.0310 |
| XGBoost + Kalibrasyon (β*) | %60.7 (58.4–62.8) | %91.8 (90.6–93.0) | %43.6 (39.6–47.6) | %41.8 (34.2–49.4) | %65.8 | 0.785 | 0.7615 | 0.0310 |

## 2. Sınıf Bazında Duyarlılık (Top-1 Recall), Top-3 Recall ve AUROC

| Sınıf | LR Baseline (Top1) | XGBoost (Kalibrasyonsuz) (Top1) | XGBoost + Kalibrasyon (Top1) | XGBoost + Kalibrasyon (β*) (Top1) | Kalibre XGB Top-3 | Kalibre XGB AUROC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hematoloji (`HEMATOLOGY`) | %55.9 | %25.4 | %1.7 | %50.8 | %79.7 | 0.826 |
| Endokrinoloji (`ENDOCRINOLOGY`) | %54.8 | %66.7 | %60.0 | %65.9 | %77.0 | 0.924 |
| Nefroloji (`NEPHROLOGY`) | %42.4 | %33.3 | %27.3 | %36.4 | %51.5 | 0.834 |
| Gastroenteroloji / Hepatoloji (`GASTROENTEROLOGY`) | %30.4 | %10.7 | %0.0 | %23.2 | %69.6 | 0.671 |
| Kardiyoloji (`CARDIOLOGY`) | %45.6 | %23.5 | %5.9 | %38.2 | %66.2 | 0.824 |
| Göğüs Hastalıkları (`PULMONOLOGY`) | %40.7 | %4.1 | %0.0 | %24.1 | %86.2 | 0.654 |
| Sevk gerekmiyor (`NO_REFERRAL`) | %30.5 | %89.4 | %97.4 | %66.8 | %96.9 | 0.760 |

## 3. Alt Grup Adaleti (Son Karar Modeli)

| Boyut | Grup | n | Top-1 | Top-3 | Makro Recall | ECE |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Cinsiyet | Kadın | 978 | %57.4 | %92.0 | %36.2 | 0.0242 |
| Cinsiyet | Erkek | 1083 | %63.6 | %91.7 | %43.8 | 0.0433 |
| Yaş | 20–39 | 950 | %66.0 | %96.6 | %34.5 | 0.0281 |
| Yaş | 40–59 | 721 | %60.3 | %90.0 | %41.9 | 0.0467 |
| Yaş | 60+ | 390 | %48.2 | %83.6 | %37.6 | 0.0515 |

## 4. Hematoloji Kan Sayımı Ablasyonu (Sızıntı / Bağımlılık Analizi)

- Çıkarılan özellikler: `hgb, hct, rbc, mcv, mch, mchc`
- Kalibrasyonsuz XGBoost Hematoloji recall: **%25.4** → kan sayımı olmadan **%25.4**
- Genel Top-3: **%93.5**, Makro Recall: **%36.4**
