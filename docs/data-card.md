# Veri Seti Kartı (Data Card) — `dataset_v1` ve Çoklu Döngü `dataset_v2`

> **Aşama 2 / Hafta 7 (`v1`) ve Aşama 3 / Hafta 9 Çoklu Döngü Genişlemesi (`v2`).**

## 1. Veri Kaynağı ve Döngü Uyumlulaştırması

- **Kaynak:** CDC — National Health and Nutrition Examination Survey (**NHANES**).
- **`dataset_v1` (tek döngü):** `2017–Mart 2020 Pre-Pandemic (P_*)` (`N = 4.429`).
- **`dataset_v2` (4 çakışmayan döngü):**
  - `2013–2014 (*_H)`: 10.175 ham katılımcı → 3.241 uygun yetişkin
  - `2015–2016 (*_I)`: 9.971 ham katılımcı → 3.152 uygun yetişkin
  - `2017–Mart 2020 (P_*)`: 15.560 ham katılımcı → 4.429 uygun yetişkin
  - `2021–2023 (*_L)`: 11.933 ham katılımcı → 2.921 uygun yetişkin
  - **Çakışma önlemi:** `P_*` dosyaları `2017–2018 (*_J)` katılımcılarını içerdiğinden `*_J` hariç tutulmuştur (`assert index.is_unique` doğrulandı).
  - **Değişken uyumu:** `2013–2014` ve `2015–2016` döngülerinde `MCQ160P` yerine yer alan `MCQ160G` (amfizem), `MCQ160K` (kronik bronşit) ve `MCQ160O` (KOAH) CDC uyumlu `OR` kuralıyla birleştirilmiştir. `2021–2023 (*_L)` dahil tüm 4 döngüde 46 laboratuvar değişkeninin tamamı ve tüm zorunlu etiket sütunları eksiksiz bulunmuştur.
- **Döngü kayması kontrolü (medyan değerler):** `hgb` (14,1–14,2 g/dL), `crea` (0,82–0,85 mg/dL), `hba1c` (5,4–5,5 %), `tchol` (182–187 mg/dL), `alt` (18–21 U/L) medyanları döngüler arası tutarlıdır.

## 2. Dışlama Akışı (`dataset_v2`, CONSORT Özeti)

Kaynak özet dosyası: [`docs/results/dataset_v2_summary.json`](results/dataset_v2_summary.json) (ayrıca `v1`: [`dataset_v1_summary.json`](results/dataset_v1_summary.json))

| Adım | Kriter | Çıkarılan | Kalan |
| --- | --- | ---: | ---: |
| 0 | NHANES tüm katılımcılar (4 döngü: H + I + P + L) | 0 | 47.639 |
| 1 | Yaş < 20 | 19.110 | 28.529 |
| 2 | Gebe (`RIDEXPRG = 1`) | 263 | 28.266 |
| 3 | Tahlil verisi yok (`hgb` ve `crea` ikisi de eksik) | 3.973 | 24.293 |
| 4 | Etiket sorularında belirsiz cevap (`7`, `9`, eksik) | 460 | 23.833 |
| 5 | Tabloda sınıfı olmayan beyan (`MCQ220` kanser, `MCQ160F` inme, `MCQ160A` artrit, `MCQ160M` tiroid) | 9.788 | 14.045 |
| 6 | Prediyabet / sınırda diyabet (`DIQ010 = 3`) | 302 | 13.743 |
| 7 | Çoklu tanılılar (`n = 696`) — **Genel Kural 3 öncelik sırasıyla tutuldu** | 0 | **13.743** |

## 3. Sınıf Dağılımı (`v1` vs `v2`)

| Sınıf kodu | Uzmanlık adı | `v1` (`2017–2020`) | `v2` Tek-tanı | `v2` Öncelik kuralı | `v2` Pay (%) |
| --- | --- | ---: | ---: | ---: | ---: |
| `HEMATOLOGY` | Hematoloji | 151 | 245 | **390** | 2,84 |
| `ENDOCRINOLOGY` | Endokrinoloji | 304 | 820 | **905** | 6,59 |
| `NEPHROLOGY` | Nefroloji | 74 | 85 | **219** | 1,59 |
| `GASTROENTEROLOGY` | Gastroenteroloji / Hepatoloji | 133 | 260 | **371** | 2,70 |
| `CARDIOLOGY` | Kardiyoloji | 146 | 232 | **453** | 3,30 |
| `PULMONOLOGY` | Göğüs Hastalıkları | 320 | 970 | **970** | 7,06 |
| `NO_REFERRAL` | Sevk gerekmiyor | 3.301 | 10.435 | **10.435** | 75,93 |
| **Toplam** | | **4.429** | **13.047** | **13.743** | **100,00** |

## 4. Hasta Bazlı ve `v1`-Kilitli Bölme (`split_v2.csv`)

- Adil elma-elma karşılaştırması için `split_v1.csv` içindeki tüm 4.429 `SEQN` `split_v2.csv`'de **aynı bölmede (`train`/`val`/`test`) kilitli** tutulmuştur; yeni döngülerden gelen katılımcılar stratified `%70 / %15 / %15` (`random_state = 42`) bölünerek eklenmiştir.
- `v2` bölme toplamları: **`9.619 train / 2.061 val / 2.063 test`** (`NEPHROLOGY`: `153 train / 33 val / 33 test`; `CARDIOLOGY`: `317 train / 68 val / 68 test`; `HEMATOLOGY`: `273 train / 59 val / 58 test`).

## 5. Özellikler, Birimler ve Sınırlılıklar

- Ortak tanım: [`model/src/features.py`](../model/src/features.py) ve [`model/src/featurize.py`](../model/src/featurize.py).
- **54 model özelliği:** 2 demografik (`age`, `sex_female`), 46 ham + 1 türetilmiş (`egfr` CKD-EPI 2021) = 47 konvansiyonel birimli tahlil, 4 panel bayrağı (`*_measured`) ve `n_abnormal`.
- Açlık alt örneği tahlili `ldl` (`%52,43` eksik) `v1`'de elendiği ve ablasyonda fayda sağlamadığı için `v2` dışında tutulmuştur.
- **Sınırlılıklar:** Etiketler hekim ICD tanısı değil kişi beyanıdır; veri genel nüfus taramasıdır; NHANES örneklem ağırlıkları sınıflandırma eğitiminde kullanılmamıştır.
