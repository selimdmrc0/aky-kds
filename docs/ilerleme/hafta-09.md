# Aşama 3 İlerleme Raporu — Hafta 9 (Çoklu NHANES `v2` Güncellemesi Dahil)

**Odak:** XGBoost çok sınıflı model, kalibrasyon, SHAP, FastAPI tahmin servisi; kritik sınıf duyarlılığı için çoklu NHANES döngüsü (`v2`) ve kademeli karar kuralı iyileştirmeleri

## 1. Tamamlanan İşler ve Teslim Çıktıları

| İş | Durum | Çıktı / Dosya |
| --- | --- | --- |
| Ortak özellik mühendisliği (`featurize.py`) | ✅ | [`model/src/featurize.py`](../../model/src/featurize.py) |
| Çoklu NHANES döngüsü (`2013–2023`, 4 döngü, `N=13.743`) + KOAH uyumlulaştırması | ✅ | [`model/src/download.py`](../../model/src/download.py), [`model/src/labels.py`](../../model/src/labels.py), [`model/src/build_dataset.py`](../../model/src/build_dataset.py), [`docs/results/dataset_v2_summary.json`](../results/dataset_v2_summary.json) |
| `v1`-kilitli hasta bazlı bölme (`split_v2.csv`) | ✅ | [`model/src/split.py`](../../model/src/split.py) |
| LR Baseline + XGBoost 5-katlı CV + Kalibrasyon (`v1` & `v2`) | ✅ | [`model/src/train_baseline.py`](../../model/src/train_baseline.py), [`model/src/train_xgb.py`](../../model/src/train_xgb.py), [`model/src/calibrate.py`](../../model/src/calibrate.py), [`model/artifacts/xgb_v2/metadata.json`](../../model/artifacts/xgb_v2/metadata.json) |
| Kademeli iyileştirme deneyi (Adım 5 AUROC/Top-3, Adım 1 `β`, Adım 2 Lift) | ✅ | [`model/src/decision_rules.py`](../../model/src/decision_rules.py), [`docs/results/ablation_progression_v2.md`](../results/ablation_progression_v2.md), [`docs/figures/beta_tradeoff_v2.png`](../figures/beta_tradeoff_v2.png) |
| Manuel inceleme eşiği, değerlendirme, kalibrasyon, SHAP ve alt grup adaleti | ✅ | [`model/src/threshold.py`](../../model/src/threshold.py), [`model/src/evaluate.py`](../../model/src/evaluate.py), [`model/src/explain.py`](../../model/src/explain.py), [`docs/results/evaluation_table_v2.md`](../results/evaluation_table_v2.md), [`docs/results/shap_examples_v2.md`](../results/shap_examples_v2.md) |
| FastAPI tahmin servisi (`xgb-nhanes-v2.0`, Seçenek A + kritik lift uyarısı) | ✅ | [`model/service/main.py`](../../model/service/main.py), [`model/service/predictor.py`](../../model/service/predictor.py), [`model/service/schemas.py`](../../model/service/schemas.py), [`model/tests/test_service.py`](../../model/tests/test_service.py) |
| Veri kartı, model kartı ve servis sözleşmesi | ✅ | [`docs/data-card.md`](../data-card.md), [`docs/model-card.md`](../model-card.md), [`docs/model-servisi-sozlesmesi.md`](../model-servisi-sozlesmesi.md) |

## 2. Kademeli İyileştirme Sonuçları (Elma-Elma `val_v1`, `n = 664`)

Test kümelerine (`test_v1`, `test_v2`) Aşama 6'ya kadar dokunulmamıştır.

| Aşama | Top-1 | Top-3 | Makro Recall | Kritik Recall Ort. | Makro AUROC | Kritik→NO_REF Kaçan | ECE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0. `v1` Baz (tek döngü, `β=0`) | %77,3 | %95,2 | %28,6 | %13,6 | 0,789 | 44/56 | 0,0410 |
| 1. `v1` + Adım 5 (AUROC & Top-3 görünümü) | %77,3 | %95,2 | %28,6 | %13,6 | 0,789 | 44/56 | 0,0410 |
| 2. + Çoklu NHANES `v2` (4 döngü, `β=0`) | %76,5 | %94,3 | %29,1 | %15,2 | **0,802** | 43/56 | 0,0462 |
| 3. + Adım 1 (`β = 0,85` öncül-düzeltmesi) | %61,0 | %92,5 | **%47,6** | **%47,7** | 0,802 | **12/56** | 0,0462 |
| 4. + Adım 2 (`Lift ≥ 2,0x` kritik uyarı) | %61,0 | %92,5 | %47,6 | %47,7 | 0,802 | 12/56 | 0,0462 |

- **Genişletilmiş doğrulama kümesinde (`val_v2`, `n = 2.061`):** `Makro AUROC = 0,785`, `ECE = 0,0310`, `Top-3 = %91,8`, `Makro Recall = %43,6`, `Kritik Recall Ort. = %41,8` (`HEMATOLOGY %50,8`, `CARDIOLOGY %38,2`, `NEPHROLOGY %36,4`, `NO_REFERRAL %66,8`). Adım 2 Lift ≥ 2,0x kritik yakalamayı `%52,5 → %53,8` (`84/160 → 86/160`) seviyesine çıkarırken `NO_REFERRAL` yanlış uyarısı `%8,9`'da kalmıştır.

## 3. Sonraki Aşama (Aşama 4 — Hafta 11)

- PostgreSQL Prisma şemasının migration'ı, `lab_tests`, `reference_ranges` ve `specialties` seed'i (`/v1/features` ve `/v1/specialties` ile doğrulama).
- NestJS Klinik API, JWT + rol bazlı yetkilendirme (`PHYSICIAN`, `ADMIN`), model servisi istemcisi (`POST /v1/predict` — `critical_alerts` ve `lift` alanları dahil), karar/override loglama ve SMS simülasyonu.
- React hekim panelinin 3 modülünün geliştirilmesi.
