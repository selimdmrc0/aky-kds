# Çoklu NHANES (`v2`) ve Kademeli İyileştirme Deneyi

> Her adımın katkısı tek tek ölçülmüştür. Elma-elma karşılaştırması için **birebir aynı `val_v1` (n=664)**
> kümesi ve genişletilmiş **`val_v2`** kümesi ayrı ayrı raporlanır. Test kümelerine (`test_v1`, `test_v2`) dokunulmamıştır.

## 1. Elma-Elma Kademeli İlerleme (`val_v1`, `n = 664` — aynı kişiler)

| Aşama | Top-1 | Top-3 | Makro Recall | Kritik Recall Ort. | Kritik Top-3 Recall | Makro AUROC | Kritik Yakalama (Top1/Alert) | Kritik→NO_REF Kaçan | ECE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0. v1 Baz (2017–2020, β=0) | %77.3 | %95.2 | %28.6 | %13.6 | %71.5 | 0.789 | %10.7 | 44/56 | 0.0410 |
| 1. v1 + Adım 5 (AUROC & Top-3) | %77.3 | %95.2 | %28.6 | %13.6 | %71.5 | 0.789 | %10.7 | 44/56 | 0.0410 |
| 2. + Çoklu NHANES v2 (β=0) | %76.5 | %94.3 | %29.1 | %15.2 | %62.5 | 0.802 | %12.5 | 43/56 | 0.0462 |
| 3. + Adım 1 (β=0.85) | %61.0 | %92.5 | %47.6 | %47.7 | %73.1 | 0.802 | %55.4 | 12/56 | 0.0462 |
| 4. + Adım 2 (Lift ≥2.0x) | %61.0 | %92.5 | %47.6 | %47.7 | %73.1 | 0.802 | %55.4 | 12/56 | 0.0462 |

## 2. Genişletilmiş Doğrulama Kümesi (`val_v2`, `n = 2061`)

| Aşama | Top-1 | Top-3 | Makro Recall | Kritik Recall Ort. | Kritik Top-3 Recall | Makro AUROC | Kritik Yakalama (Top1/Alert) | Kritik→NO_REF Kaçan | NO_REF Yanlış Uyarı | ECE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2. v2 Çoklu NHANES (β=0) | %78.5 | %93.9 | %27.5 | %11.6 | %54.5 | 0.785 | %11.2 | 119/160 | %0.0 | 0.0310 |
| 3. + Adım 1 (β=0.85) | %60.7 | %91.8 | %43.6 | %41.8 | %65.8 | 0.785 | %52.5 | 36/160 | %0.0 | 0.0310 |
| 4. + Adım 2 (Lift ≥2.0x) | %60.7 | %91.8 | %43.6 | %41.8 | %65.8 | 0.785 | %53.8 | 36/160 | %8.9 | 0.0310 |

## 3. Sınıf Bazında Etki (`val_v2` — Adım 5 AUROC & Top-3 + Adım 1 `β`)

| Sınıf | AUROC | Top-3 Recall (β=0) | Top-3 Recall (β*) | Top-1 Recall (β=0) | Top-1 Recall (β*) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hematoloji (`HEMATOLOGY`) | 0.826 | %72.9 | %79.7 | %1.7 | %50.8 |
| Endokrinoloji (`ENDOCRINOLOGY`) | 0.924 | %80.0 | %77.0 | %60.0 | %65.9 |
| Nefroloji (`NEPHROLOGY`) | 0.834 | %36.4 | %51.5 | %27.3 | %36.4 |
| Gastroenteroloji / Hepatoloji (`GASTROENTEROLOGY`) | 0.671 | %53.6 | %69.6 | %0.0 | %23.2 |
| Kardiyoloji (`CARDIOLOGY`) | 0.824 | %54.4 | %66.2 | %5.9 | %38.2 |
| Göğüs Hastalıkları (`PULMONOLOGY`) | 0.654 | %96.5 | %86.2 | %0.0 | %24.1 |
| Sevk gerekmiyor (`NO_REFERRAL`) | 0.760 | %100.0 | %96.9 | %97.4 | %66.8 |

## 4. Adım 1 — `β` Taraması (`val_v2`, seçilen `β* = 0.85`)

| β | Top-1 | Top-3 | Makro Recall | Kritik Recall | NO_REFERRAL Recall |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0.00 | %78.5 | %93.9 | %27.5 | %11.6 | %97.4 |
| 0.25 | %78.1 | %94.2 | %33.2 | %22.4 | %95.0 |
| 0.40 | %76.9 | %94.0 | %36.5 | %28.9 | %92.2 |
| 0.50 | %75.2 | %94.1 | %37.5 | %30.5 | %89.6 |
| 0.60 | %73.1 | %93.9 | %39.1 | %33.8 | %86.1 |
| 0.70 | %69.8 | %93.8 | %40.7 | %37.5 | %80.8 |
| 0.75 | %67.0 | %93.6 | %41.1 | %38.0 | %76.5 |
| 0.85 **★** | %60.7 | %91.8 | %43.6 | %41.8 | %66.8 |
| 1.00 | %39.5 | %86.5 | %44.9 | %47.7 | %36.7 |

## 5. Adım 2 — Kritik Lift Eşiği Taraması (`val_v2`, `β* = 0.85`, `min_prob = 0.08`, seçilen `L* = 2.0`)

| Lift (L) | Kritik Yakalama | Top-1 ile | Top-1 veya Alert ile | Kritik→NO_REF Kaçan | NO_REF Yanlış Uyarı | Toplam Alert Oranı |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2.0 **★** | %53.8 | 84/160 | 86/160 | 36 | %8.9 | %12.6 |
| 3.0 | %53.1 | 84/160 | 85/160 | 36 | %8.0 | %11.3 |
| 4.0 | %52.5 | 84/160 | 84/160 | 36 | %6.2 | %9.2 |
| 5.0 | %52.5 | 84/160 | 84/160 | 36 | %5.0 | %7.5 |
