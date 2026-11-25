# Aşama 2 İlerleme Raporu — Hafta 7

**Odak:** Veri hazırlama, keşifsel analiz, referans aralığı kontrolü ve lojistik regresyon baseline modeli

## 1. Tamamlanan İşler ve Teslim Çıktıları

| İş | Durum | Çıktı / Dosya |
| --- | --- | --- |
| NHANES 2017–Mart 2020 ham veri indirme (10 dosya) | ✅ | [`model/src/download.py`](../../model/src/download.py), `model/data/raw/*.xpt` |
| Özellik sözlüğü ve konvansiyonel birim standardizasyonu | ✅ | [`model/src/features.py`](../../model/src/features.py) |
| Etiketleme kuralları ve birim testleri | ✅ | [`model/src/labels.py`](../../model/src/labels.py), [`model/tests/test_labels.py`](../../model/tests/test_labels.py) |
| Geniş tablo üretimi, eGFR (CKD-EPI 2021), dışlama akışı | ✅ | [`model/src/build_dataset.py`](../../model/src/build_dataset.py), [`docs/results/dataset_v1_summary.json`](../results/dataset_v1_summary.json) |
| Referans aralığı kontrolü ve birim testleri (19/19 geçti) | ✅ | [`model/src/reference.py`](../../model/src/reference.py), [`model/src/reference_ranges.csv`](../../model/src/reference_ranges.csv), [`model/tests/test_reference.py`](../../model/tests/test_reference.py) |
| Hasta bazlı (`SEQN`) stratified %70/%15/%15 bölme | ✅ | [`model/src/split.py`](../../model/src/split.py), `model/data/processed/split_v1.csv` |
| Keşifsel veri analizi (EDA) ve grafikler | ✅ | [`model/src/eda.py`](../../model/src/eda.py), [`model/notebooks/01_eda.ipynb`](../../model/notebooks/01_eda.ipynb), `docs/figures/eda_*.png` |
| Lojistik regresyon baseline modeli ve ablasyon deneyleri | ✅ | [`model/src/train_baseline.py`](../../model/src/train_baseline.py), [`docs/results/baseline_v1.json`](../results/baseline_v1.json), [`docs/figures/baseline_confusion_v1.png`](../figures/baseline_confusion_v1.png) |
| Veri seti kartı (Data Card) | ✅ | [`docs/data-card.md`](../data-card.md) |

## 2. Alınan Kararlar (Hafta 7 Karar Noktası)

1. **Çoklu tanılı katılımcılar (Genel Kural 3):**
   - Çoklu tanılılar (`n = 250`) çıkarıldığında 4 sınıf 150 kişi eşiğinin altında kalmıştır (`NEPHROLOGY = 34`, `CARDIOLOGY = 77`, `HEMATOLOGY = 87`, `GASTROENTEROLOGY = 91`; doğrulama kümesinde Nefroloji yalnızca 5 kişi).
   - Eşleme tablosu Genel Kural 3 uyarınca **öncelik sırası kuralına** (`NEPHROLOGY > HEMATOLOGY > CARDIOLOGY > GASTROENTEROLOGY > ENDOCRINOLOGY > PULMONOLOGY`) geçilmiştir (`N = 4.429`).
   - Ablasyon karşılaştırmasında öncelik sırası kuralı, tek-tanı politikasına kıyasla doğrulama kümesinde makro duyarlılığı **%44,32'den %48,35'e**, kritik bölümlerin (Kardiyoloji, Nefroloji, Hematoloji) ortalama duyarlılığını ise **%39,29'dan %53,69'a** yükseltmiştir.
2. **Açlık örneği tahlili (`ldl`):**
   - Glukoz (`LBXSGL`) ve trigliserit (`LBXSTR`) biyokimya panelinde tüm katılımcılarda (%97,2 doluluk) yer aldığından korunmuştur.
   - Yalnızca sabah açlık alt örnekleminde bulunan `ldl` (`LBDLDL`, %52,43 eksik) >%50 eksiklik kuralıyla elenmiştir. Ablasyon deneyinde `ldl`'yi eksiklik göstergesiyle tutmanın makro duyarlılığı düşürdüğü (%48,35 → %47,99) doğrulanmıştır.
3. **Veri setinin dondurulması:** `dataset_v1.parquet` (`N = 4.429`, 7 sınıf, 54 özellik) ve `split_v1.csv` (`3.100 train / 664 val / 665 test`) dondurulmuştur.

## 3. Baseline Sonuçları (Doğrulama Kümesi, `n = 664`)

Model: `LogisticRegression` (multinomial, `class_weight="balanced"`, sağa çarpık tahlillerde `log1p`, medyan tamamlama + eksiklik göstergesi, `StandardScaler`, en iyi `C = 0.03`).

| Model / Varyant | Top-1 Doğruluk | Top-3 Doğruluk | Makro Recall | Kritik Bölüm Recall Ort. |
| --- | ---: | ---: | ---: | ---: |
| Rastgele tahmin (alt sınır) | %10,39 | %42,77 | %14,29 | %14,29 |
| En sık sınıf (`NO_REFERRAL` önceliği) | %74,55 | %88,55 | %14,29 | %0,00 |
| **Lojistik Regresyon Baseline (Ana — Öncelik kuralı, LDL hariç)** | **%34,49** | **%83,89** | **%48,35** | **%53,69** |
| Ablasyon 1: LDL + eksiklik göstergesi dahil (`C = 0.03`) | %34,34 | %84,04 | %47,99 | %52,24 |
| Ablasyon 2: Yalnızca tek-tanılılar (`n_val = 627`, `C = 1.0`) | %28,71 | %85,96 | %44,32 | %39,29 |

### Sınıf Bazında Duyarlılık (Recall — Ana Baseline Model)

| Sınıf | Doğrulama (`n`) | Recall | Yorum |
| --- | ---: | ---: | --- |
| `NEPHROLOGY` (kritik) | 11 | **%63,64** | Kreatinin, BUN ve eGFR sinyali güçlü |
| `HEMATOLOGY` (kritik) | 23 | **%56,52** | Hemoglobin ve MCV sinyali belirgin |
| `ENDOCRINOLOGY` | 45 | **%55,56** | HbA1c ve glukoz ile ayrışıyor |
| `PULMONOLOGY` | 48 | **%47,92** | Eozinofil ve demografi kısmi sinyal sağlıyor |
| `GASTROENTEROLOGY` | 20 | **%45,00** | ALT, AST, GGT sinyali mevcut |
| `CARDIOLOGY` (kritik) | 22 | **%40,91** | Tahlil sinyali dolaylı; beklendiği gibi daha düşük |
| `NO_REFERRAL` | 495 | **%28,89** | `class_weight="balanced"` azınlık sınıflarını korurken çoğunluk sınıfında yanlış pozitif üretiyor |

> **Gözlem:** Doğrusal modelde `class_weight="balanced"` kullanıldığında, tahlil sinyali zayıf olan sınıflar (Kardiyoloji, Göğüs Hastalıkları) yüzünden `NO_REFERRAL` katılımcılarının önemli bir kısmı hastalık sınıflarına atanmakta ve Top-1 doğruluk %34,5'te kalmaktadır (Top-3 doğruluk %83,9). Aşama 3'te XGBoost ile doğrusal olmayan eşiklerin öğrenilmesi, sınıf ağırlıklarının ayarlanması ve olasılık kalibrasyonu ile hem Top-1/Top-3 başarısının hem de `NO_REFERRAL` ayrımının iyileştirilmesi hedeflenmektedir.

## 4. Sonraki Aşama (Aşama 3 — Hafta 9)

- XGBoost çok sınıflı model eğitimi ve hiperparametre araması, baseline ile karşılaştırma.
- Olasılık kalibrasyonu (isotonic / Platt), kalibrasyon eğrisi ve ECE hesabı.
- Doğrulama kümesinde "Manuel İnceleme Gerektirir" eşik analizi.
- SHAP değerleri ve referans aralığı + SHAP birleşik Türkçe gerekçe şablonu.
- FastAPI tahmin servisinin (`POST /v1/predict`, `GET /v1/features`, `GET /v1/specialties`, `GET /health`) kurulması.
