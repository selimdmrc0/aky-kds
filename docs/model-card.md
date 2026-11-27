# Model Kartı — `xgb-nhanes-v2.0` (ve `v1.0` Karşılaştırması)

> **Araştırma Prototipi Uyarısı:** Bu model klinik kullanıma hazır değildir, gerçek hastalarda kullanılamaz ve tanı koyma veya tedavi önerme amacı taşımaz. Yalnızca tanımlanan proxy etiket üzerinde Top-3 uzmanlık yönlendirme önerisi üreten bir karar destek prototipidir.

## 1. Model Özeti

- **Aktif model sürümü:** `xgb-nhanes-v2.0` ([`model/artifacts/xgb_v2/metadata.json`](../model/artifacts/xgb_v2/metadata.json))
- **Algoritma:** Yumuşatılmış sınıf ağırlıklı XGBoost (`multi:softprob`) + 5-katlı out-of-fold Sigmoid kalibrasyon (`ensemble=False`) + Öncül-düzeltmeli karar kuralı (`β = 0,85`) + Kritik sınıf lift uyarısı (`L = 2,0`, `min_prob = 0,08`)
- **Amaç:** Yetişkin (≥20 yaş) laboratuvar sonuçlarından en olası 3 uzmanlık sınıfını önermek, kalibre olasılık + taban oran katı (`lift`) sunmak ve SHAP + referans aralığı şablonuyla gerekçelendirmek.
- **Kapsam dışı:** <20 yaş (pediatri), gebelik, klinik şikayet/muayene gerektiren durumlar, acil triyaj, kanser/inme/artrit/tiroid takibi.

## 2. Veri ve Eğitim (`dataset_v2`)

- **Veri:** 4 NHANES döngüsü (`2013–2014`, `2015–2016`, `2017–2020`, `2021–2023`; `N = 13.743`, `9.619 train / 2.061 val / 2.063 test`). `test` kümesine bu aşamada **hiç dokunulmamıştır**.
- **Hiperparametre araması:** Yalnızca `train` kümesinde 5-katlı stratified CV ile 40 konfigürasyon ([`xgb_search_v2.csv`](results/xgb_search_v2.csv)).
- **Seçilen parametreler (`cv_score = 0,6393`):** `alpha = 0,5`, `max_depth = 2`, `learning_rate = 0,0279`, `n_estimators = 790`, `min_child_weight = 2`, `subsample = 0,641`, `colsample_bytree = 0,835`, `reg_lambda = 0,834`, `reg_alpha = 0,1`, `gamma = 0,5`.
- **Kalibrasyon:** `sigmoid` (`log_loss = 0,7615`, `ECE = 0,0310`) vs `isotonic` (`log_loss = 0,7663`, `ECE = 0,0273`) — log-loss ölçütüyle **`sigmoid`** seçildi.

## 3. Kademeli İyileştirme Deneyi (Adım 5 → Çoklu NHANES `v2` → Adım 1 → Adım 2)

Kaynak: [`ablation_progression_v2.md`](results/ablation_progression_v2.md) · [`beta_tradeoff_v2.png`](figures/beta_tradeoff_v2.png)

### Elma-Elma Karşılaştırma (`val_v1`, `n = 664` — birebir aynı kişiler)

| Aşama | Top-1 | Top-3 | Makro Recall | Kritik Recall Ort. | Kritik Top-3 Recall | Makro AUROC | Kritik→NO_REF Kaçan | ECE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0. `v1` Baz (2017–2020, β=0) | %77,3 | %95,2 | %28,6 | %13,6 | %71,5 | 0,789 | 44/56 | 0,0410 |
| 1. `v1` + Adım 5 (AUROC & Top-3) | %77,3 | %95,2 | %28,6 | %13,6 | %71,5 | 0,789 | 44/56 | 0,0410 |
| 2. + Çoklu NHANES `v2` (β=0) | %76,5 | %94,3 | %29,1 | %15,2 | %62,5 | **0,802** | 43/56 | 0,0462 |
| 3. + Adım 1 (`β = 0,85`) | %61,0 | %92,5 | **%47,6** | **%47,7** | **%73,1** | 0,802 | **12/56** | 0,0462 |
| 4. + Adım 2 (Lift ≥ 2,0x) | %61,0 | %92,5 | %47,6 | %47,7 | %73,1 | 0,802 | 12/56 | 0,0462 |

> **Ana çıkarım:** Tek başına veri sayısını ~3 katına çıkarmak (`v1 → v2`) sınıf ayırt etme gücünü (`Makro AUROC: 0,789 → 0,802`) artırmış, ancak %75,9 çoğunluk sınıfı (`NO_REFERRAL`) nedeniyle saf `argmax` (`β=0`) altındaki kritik recall sorununu çözmemiştir (`%13,6 → %15,2`). Kalibrasyonu bozmadan uygulanan **öncül-düzeltmeli karar kuralı (`β = 0,85`)** kritik sınıf ortalama recall'unu **`%15,2 → %47,7`**'ye (+32,5 puan), makro recall'u **`%29,1 → %47,6`**'ya (+18,5 puan) çıkarmış ve "Sevk gerekmiyor" denerek kaçırılan kritik vakaları **`43/56 → 12/56`**'ya düşürmüştür.

## 4. `val_v2` Değerlendirme Özeti (`n = 2.061`)

Kaynak: [`evaluation_table_v2.md`](results/evaluation_table_v2.md) · [`calibration_v2.png`](figures/calibration_v2.png) · [`xgb_confusion_v2.png`](figures/xgb_confusion_v2.png)

| Model | Top-1 (%95 GA) | Top-3 (%95 GA) | Makro Recall (%95 GA) | Kritik Recall Ort. | Makro AUROC | Log-Loss | ECE |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| LR Baseline `v2` (`C=0.01`) | %34,2 (32,2–36,3) | %83,4 (81,7–84,9) | %42,9 (38,5–47,0) | %48,0 | 0,767 | 1,5821 | 0,0974 |
| XGBoost `v2` (Kalibrasyonsuz) | %74,9 (73,0–76,7) | %93,9 (92,9–94,9) | %36,2 (32,8–39,8) | %27,4 | 0,779 | 0,8936 | 0,1600 |
| XGBoost `v2` + Kalibrasyon (`β=0`) | %78,5 (76,7–80,3) | %93,9 (92,8–94,9) | %27,5 (25,0–30,3) | %11,6 | **0,785** | **0,7615** | **0,0310** |
| **XGBoost `v2` + Kalibrasyon (`β = 0,85`)** | **%60,7 (58,4–62,8)** | **%91,8 (90,6–93,0)** | **%43,6 (39,6–47,6)** | **%41,8** | **0,785** | **0,7615** | **0,0310** |

### Sınıf Bazında Performans (`val_v2`)

| Sınıf | `val_v2` n | AUROC | Top-3 Recall (`β=0,85`) | Top-1 Recall (`β=0` → `β=0,85`) |
| --- | ---: | ---: | ---: | ---: |
| `HEMATOLOGY` *(kritik)* | 59 | 0,826 | %79,7 | %1,7 → **%50,8** |
| `ENDOCRINOLOGY` | 135 | 0,924 | %77,0 | %60,0 → **%65,9** |
| `NEPHROLOGY` *(kritik)* | 33 | 0,834 | %51,5 | %27,3 → **%36,4** |
| `GASTROENTEROLOGY` | 56 | 0,671 | %69,6 | %0,0 → **%23,2** |
| `CARDIOLOGY` *(kritik)* | 68 | 0,824 | %66,2 | %5,9 → **%38,2** |
| `PULMONOLOGY` | 145 | 0,654 | %86,2 | %0,0 → **%24,1** |
| `NO_REFERRAL` | 1.565 | 0,760 | %96,9 | %97,4 → **%66,8** |

- **Adım 2 (Lift ≥ 2,0x, `min_prob = 0,08`):** `val_v2` üzerinde `β=0,85` sonrasında ek kritik yakalama `84/160 → 86/160` (`%52,5 → %53,8`), `NO_REFERRAL` yanlış alarm oranı `%8,9`.
- **Eşik (`threshold = 0,30`):** Seçilen Top-1 sınıfının kalibre olasılığı `< 0,30` ise vaka `MANUAL_REVIEW`'a düşer (yalnızca güven eşiğinde kapsama `%69,14`, Top-1 hata `%18,88 ≤ %20`, Top-3 doğruluk `%93,68`; 15 çekirdek tahlilli servis kuralında kapsama `%37,89`, Top-1 hata `%19,72`).
- **Alt grup adaleti ([`subgroup_v2.csv`](results/subgroup_v2.csv)):** 60+ yaş grubunda (`n=390`) çoklu komorbidite nedeniyle Top-3 (`%83,6`) ve Top-1 (`%48,2`) genç gruba (`20–39`: Top-3 `%96,6`, Top-1 `%66,0`) göre düşüktür.
- **Hematoloji CBC ablasyonu:** `hgb, hct, rbc, mcv, mch, mchc` çıkarıldığında kalibrasyonsuz XGBoost'ta Hematoloji recall `%25,4 → %25,4` kalmıştır (demir, yaş, cinsiyet, biyokimya örüntüleri ile kompanse etmektedir).

## 5. Sınırlılıklar

1. Başarı oranları "poliklinik yönlendirme doğruluğu" değil, **NHANES beyan etiketleri üzerinde performanstır**.
2. Klinik şikayet ve fizik muayene bulgusu olmadığından `GASTROENTEROLOGY (AUROC 0,671)` ve `PULMONOLOGY (0,654)` laboratuvar sinyali zayıftır.
3. `SHAP` ham XGBoost log-odds çıktısını açıklar; `sigmoid` kalibrasyon ve `β` ölçeklemesi sonrası karar sırası öncül-düzeltmeli skora dayanır.
