# Veri Seti Kartı (Data Card) — `dataset_v1`

> **Aşama 2 / Hafta 7 teslimi.**
> Bu belge, AKY-KDS model eğitiminde kullanılan `dataset_v1.parquet` ve dondurulmuş bölmesi `split_v1.csv` dosyalarının kaynağını, dışlama akışını, etiketleme kurallarını, özelliklerini ve sınırlılıklarını açıklar.

## 1. Veri Kaynağı ve Kapsam

- **Kaynak:** CDC — National Health and Nutrition Examination Survey (**NHANES 2017–Mart 2020 Pre-Pandemic** birleşik dosyaları).
- **Erişim:** Kamuya açık, kimliksizleştirilmiş.
- **Popülasyon:** ABD genel sivil, kurumsal olmayan nüfus örneklemi; yalnızca **yetişkinler (yaş ≥ 20)** ve gebe olmayan katılımcılar.
- **Birleştirilen ham dosyalar (`SEQN` anahtarı ile):**
  - Demografi: `P_DEMO`
  - Anket / Beyan edilen tanılar: `P_MCQ`, `P_DIQ`, `P_KIQ_U`
  - Laboratuvar panelleri: `P_CBC`, `P_BIOPRO`, `P_GHB`, `P_TCHOL`, `P_HDL`, `P_TRIGLY`

## 2. Dışlama Akışı (CONSORT Özeti)

Kaynak özet dosyası: [`docs/results/dataset_v1_summary.json`](results/dataset_v1_summary.json)

| Adım | Kriter | Çıkarılan | Kalan |
| --- | --- | ---: | ---: |
| 0 | NHANES 2017–Mart 2020 tüm katılımcılar (`P_DEMO`) | 0 | 15.560 |
| 1 | Yaş < 20 | 6.328 | 9.232 |
| 2 | Gebe (`RIDEXPRG = 1`) | 87 | 9.145 |
| 3 | Tahlil verisi yok (`hgb` ve `crea` ikisi de eksik) | 1.091 | 8.054 |
| 4 | Etiket sorularında belirsiz cevap (`7 = Refused`, `9 = Don't know`, eksik) | 178 | 7.876 |
| 5 | Tabloda sınıfı olmayan beyan (`MCQ220` kanser, `MCQ160F` inme, `MCQ160A` artrit, `MCQ160M` tiroid) | 3.344 | 4.532 |
| 6 | Prediyabet / sınırda diyabet (`DIQ010 = 3`) | 103 | 4.429 |
| 7 | Çoklu tanılılar (`n = 250`) — **Genel Kural 3 öncelik sırasıyla tutuldu** | 0 | **4.429** |

### Genel Kural 3 Kararı (Çoklu Tanılı Katılımcılar)

[Eşleme tablosu](etiket-esleme.md) Genel Kural 3 uyarınca önce çoklu tanılıların (`n = 250`) çıkarıldığı tek-tanı (`n_pos <= 1`) dağılımı incelenmiştir. Tek-tanı politikasında 6 hastalık sınıfından 4'ü (`NEPHROLOGY = 34`, `CARDIOLOGY = 77`, `HEMATOLOGY = 87`, `GASTROENTEROLOGY = 91`) 150 kişi eşiğinin altında kalmıştır. Özellikle Nefroloji sınıfında doğrulama ve test kümelerine yalnızca 5'er kişi düşmesi kalibrasyon ve eşik analizini istatistiksel olarak güvenilmez kıldığından, Kural 3'teki yedek plan devreye alınmış ve klinik kritiklik/spesifiklik öncelik sırası uygulanmıştır:

`NEPHROLOGY > HEMATOLOGY > CARDIOLOGY > GASTROENTEROLOGY > ENDOCRINOLOGY > PULMONOLOGY`

## 3. Sınıf Dağılımı ve Demografi

| Sınıf kodu | Uzmanlık adı | Tek-tanı (`n_pos=1`) | `dataset_v1` (Öncelik kuralı) | Pay (%) | Yaş ort. | Kadın (%) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `HEMATOLOGY` | Hematoloji | 87 | **151** | 3,41 | 41,9 | 86,8 |
| `ENDOCRINOLOGY` | Endokrinoloji | 269 | **304** | 6,86 | 56,2 | 39,1 |
| `NEPHROLOGY` | Nefroloji | 34 | **74** | 1,67 | 52,7 | 41,9 |
| `GASTROENTEROLOGY` | Gastroenteroloji / Hepatoloji | 91 | **133** | 3,00 | 50,2 | 36,8 |
| `CARDIOLOGY` | Kardiyoloji | 77 | **146** | 3,30 | 62,1 | 26,7 |
| `PULMONOLOGY` | Göğüs Hastalıkları | 320 | **320** | 7,23 | 39,5 | 53,1 |
| `NO_REFERRAL` | Sevk gerekmiyor | 3.301 | **3.301** | 74,53 | 41,6 | 46,1 |
| **Toplam** | | **4.179** | **4.429** | **100,00** | | |

## 4. Hasta Bazlı Bölme (`split_v1.csv`)

- NHANES'te her `SEQN` tekil bir katılımcıya karşılık geldiğinden satır bazlı bölme **doğrudan hasta bazlı bölmedir**; aynı kişi birden fazla kümede yer almaz.
- Oran: **%70 eğitim (`n = 3.100`) / %15 doğrulama (`n = 664`) / %15 test (`n = 665`)**, sınıf oranları korunarak (`stratified`, `random_state = 42`).
- Test kümesi dondurulmuştur; hiperparametre seçimi, keşifsel analiz ve eşik belirleme yalnızca eğitim/doğrulama kümelerinde yapılır.

| Sınıf | Eğitim (`train`) | Doğrulama (`val`) | Test (`test`) | Toplam |
| --- | ---: | ---: | ---: | ---: |
| `CARDIOLOGY` | 102 | 22 | 22 | 146 |
| `ENDOCRINOLOGY` | 213 | 45 | 46 | 304 |
| `GASTROENTEROLOGY` | 93 | 20 | 20 | 133 |
| `HEMATOLOGY` | 106 | 23 | 22 | 151 |
| `NEPHROLOGY` | 52 | 11 | 11 | 74 |
| `PULMONOLOGY` | 224 | 48 | 48 | 320 |
| `NO_REFERRAL` | 2.310 | 495 | 496 | 3.301 |
| **Toplam** | **3.100** | **664** | **665** | **4.429** |

## 5. Özellikler ve Birim Standardizasyonu

Kaynak tanım dosyası: [`model/src/features.py`](../model/src/features.py)

- **Birimler:** Türkiye'deki hastane laboratuvarlarıyla uyumlu olması için tüm tahlillerde **konvansiyonel birimler** (`g/dL`, `mg/dL`, `U/L`, `mmol/L`, `fL`, `pg`, `%`) seçilmiş; SI dönüşüm sütunları (`LBD...SI`) dışarıda bırakılmıştır.
- **Tahlil sayısı:** Ham listedeki 47 laboratuvar tahlili + 1 türetilmiş tahlil (`egfr`, CKD-EPI 2021 ırksız formül) = 48 aday tahlil.
- **Eksiklik kuralı (`> %50`):** Yalnızca sabah açlık alt örnekleminde ölçülen `ldl` (`LBDLDL`, `P_TRIGLY`) **%52,43** eksiklik oranına sahip olduğu için elenmiştir. Geriye kalan **47 tahlilde** eksiklik oranı **%0,0 ile %5,37** (en yüksek `ldh`: %5,37; biyokimya paneli genelinde ~%2,84; tam kan sayımında ~%0,05) arasındadır.
- **Modele giren toplam özellik sayısı (54):**
  - Demografik (2): `age`, `sex_female`
  - Laboratuvar ve türetilmiş (47): `wbc`, `lym_pct`, `mono_pct`, `neu_pct`, `eos_pct`, `baso_pct`, `lym_abs`, `mono_abs`, `neu_abs`, `eos_abs`, `baso_abs`, `rbc`, `hgb`, `hct`, `mcv`, `mch`, `mchc`, `rdw`, `plt`, `mpv`, `alt`, `ast`, `alp`, `ggt`, `ldh`, `ck`, `tbil`, `alb`, `glob`, `tp`, `bun`, `crea`, `ua`, `glu`, `tg`, `na`, `k`, `cl`, `hco3`, `ca`, `phos`, `iron`, `osm`, `hba1c`, `tchol`, `hdl`, `egfr`
  - Panel ölçüm ve özet bayrakları (5): `cbc_measured`, `biopro_measured`, `ghb_measured`, `lipid_measured`, `n_abnormal`

## 6. Referans Aralığı Kontrolü Analizi

Kaynak: [`model/src/reference.py`](../model/src/reference.py) ve [`model/src/reference_ranges.csv`](../model/src/reference_ranges.csv)

- **Çekirdek panel (`REQUIRED_CORE`, 15 tahlil):** `hgb`, `hct`, `wbc`, `plt`, `mcv`, `crea`, `bun`, `glu`, `alt`, `ast`, `na`, `k`, `ca`, `alb`, `tbil`.
- Katılımcıların **~%96,8'inde** çekirdek panel eksiksizdir (`core_complete`).
- Çekirdek paneldeki tüm tahlillerin referans aralığında olma oranı (`all_normal_core`):
  - `NO_REFERRAL`: **%46,9**
  - `ENDOCRINOLOGY`: **%15,5**
  - `NEPHROLOGY`: **%18,9**
  - `HEMATOLOGY`: **%24,5**
  - `GASTROENTEROLOGY`: **%33,8**
  - `CARDIOLOGY`: **%34,3**
  - `PULMONOLOGY`: **%46,3**
- **Sonuç:** Kural tabanlı kontrol tek başına hastalık sınıflarının büyük çoğunluğunu (%65–%85) yakalamakta, ancak Göğüs Hastalıkları ve Kardiyoloji gibi kan tahliline dolaylı yansıyan sınıflarda normal çekirdek tahlil oranı yüksek kalmaktadır. Bu bulgu, rapordaki **"normal sonuç kararı = kural tabanlı kontrol VE model güveni"** tasarımını doğrudan doğrulamaktadır.

## 7. Veri Sızıntısı Önlemleri ve Sınırlılıklar

1. **Kesitsel yapı:** NHANES'te tüm tahliller tek bir mobil muayene (MEC) ziyaretinde alındığından zaman penceresi sızıntısı ("tanı sonrası izlem tahlili") yoktur.
2. **İlaç/tedavi değişkenlerinin dışlanması:** Anket dosyalarındaki ilaç kullanım değişkenleri (ör. insülin/oral antidiyabetik `DIQ050`, `DIQ070`) özellik olarak **kullanılmamıştır**.
3. **Hematoloji etiketi (`MCQ053`):** Soru doğrudan "son 3 ayda anemi tedavisi" beyanıdır; tedavi gören bazı katılımcılarda hemoglobin normale dönmüş olabileceği gibi, aktif anemisi olanlarda kan sayımı etiketi doğrudan yansıtır (%40,3 düşük Hb).
4. **Beyan gürültüsü ve genel nüfus:** Etiketler ICD hekim tanısı değil katılımcı beyanıdır; veri poliklinik başvurusu değil genel nüfus taramasıdır. NHANES örneklem ağırlıkları (`WTMECPRP`) sınıflandırma modelinde kullanılmamıştır.
