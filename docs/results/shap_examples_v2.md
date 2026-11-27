# Örnek SHAP Gerekçeleri (Doğrulama Kümesi `v2` — Aşama 3 / Hafta 9)

> SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.
> Not: SHAP değerleri ham XGBoost log-odds çıktısı üzerinden hesaplanır; olasılık ve sıralama kalibre edilmiş modelden alınır.

## Hematoloji (`HEMATOLOGY`)

### Vaka `SEQN=138435` — Gerçek: Hematoloji · Top-1 Öneri: **Hematoloji** (kalibre olasılık %49.0)
- **#1** (`rdw`, SHAP `+1.391`): RDW referans aralığının üzerinde (23 %; referans 11,5–14,5) ve bu değer Hematoloji önerisini en çok artıran özelliktir.
- **#2** (`hgb`, SHAP `+0.681`): Hemoglobin referans aralığının altında (8,3 g/dL; referans 12–16) ve bu değer Hematoloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`ua`, SHAP `+0.462`): Ürik asit referans aralığının altında (1,9 mg/dL; referans 2,4–6) ve bu değer Hematoloji önerisini en çok artıran üçüncü özelliktir.

### Vaka `SEQN=111963` — Gerçek: Hematoloji · Top-1 Öneri: **Hematoloji** (kalibre olasılık %44.0)
- **#1** (`rdw`, SHAP `+0.812`): RDW referans aralığının üzerinde (20,9 %; referans 11,5–14,5) ve bu değer Hematoloji önerisini en çok artıran özelliktir.
- **#2** (`hgb`, SHAP `+0.669`): Hemoglobin referans aralığının altında (11,6 g/dL; referans 12–16) ve bu değer Hematoloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`hct`, SHAP `+0.319`): Hematokrit referans aralığında (36,7 %; referans 36–46), ancak değeri Hematoloji önerisine katkı sağlamaktadır.

## Endokrinoloji (`ENDOCRINOLOGY`)

### Vaka `SEQN=114519` — Gerçek: Endokrinoloji · Top-1 Öneri: **Endokrinoloji** (kalibre olasılık %72.9)
- **#1** (`hba1c`, SHAP `+1.848`): HbA1c referans aralığının üzerinde (9,1 %; referans 4–5,6) ve bu değer Endokrinoloji önerisini en çok artıran özelliktir.
- **#2** (`tchol`, SHAP `+0.556`): Total kolesterol referans aralığında (98 mg/dL; referans 0–200), ancak değeri Endokrinoloji önerisine katkı sağlamaktadır.
- **#3** (`glu`, SHAP `+0.229`): Glukoz (açlık şartsız) referans aralığının üzerinde (158 mg/dL; referans 70–140) ve bu değer Endokrinoloji önerisini en çok artıran üçüncü özelliktir.

### Vaka `SEQN=114391` — Gerçek: Endokrinoloji · Top-1 Öneri: **Endokrinoloji** (kalibre olasılık %72.9)
- **#1** (`hba1c`, SHAP `+1.809`): HbA1c referans aralığının üzerinde (8,2 %; referans 4–5,6) ve bu değer Endokrinoloji önerisini en çok artıran özelliktir.
- **#2** (`tchol`, SHAP `+0.506`): Total kolesterol referans aralığında (103 mg/dL; referans 0–200), ancak değeri Endokrinoloji önerisine katkı sağlamaktadır.
- **#3** (`glu`, SHAP `+0.217`): Glukoz (açlık şartsız) referans aralığının üzerinde (166 mg/dL; referans 70–140) ve bu değer Endokrinoloji önerisini en çok artıran üçüncü özelliktir.

## Nefroloji (`NEPHROLOGY`)

### Vaka `SEQN=122600` — Gerçek: Nefroloji · Top-1 Öneri: **Nefroloji** (kalibre olasılık %74.4)
- **#1** (`crea`, SHAP `+2.276`): Kreatinin referans aralığının üzerinde (4,28 mg/dL; referans 0,74–1,35) ve bu değer Nefroloji önerisini en çok artıran özelliktir.
- **#2** (`egfr`, SHAP `+1.479`): eGFR (CKD-EPI 2021) referans aralığının altında (15,34 mL/dk/1.73m2; referans ≥60) ve bu değer Nefroloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`ua`, SHAP `+0.286`): Ürik asit referans aralığının altında (2,2 mg/dL; referans 3,4–7) ve bu değer Nefroloji önerisini en çok artıran üçüncü özelliktir.

### Vaka `SEQN=115187` — Gerçek: Nefroloji · Top-1 Öneri: **Nefroloji** (kalibre olasılık %73.4)
- **#1** (`crea`, SHAP `+2.429`): Kreatinin referans aralığının üzerinde (8,74 mg/dL; referans 0,74–1,35) ve bu değer Nefroloji önerisini en çok artıran özelliktir.
- **#2** (`egfr`, SHAP `+1.486`): eGFR (CKD-EPI 2021) referans aralığının kritik düzeyde altında (6,27 mL/dk/1.73m2; referans ≥60) ve bu değer Nefroloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`bun`, SHAP `+0.199`): Kan üre azotu (BUN) referans aralığının üzerinde (39 mg/dL; referans 7–20) ve bu değer Nefroloji önerisini en çok artıran üçüncü özelliktir.

## Gastroenteroloji / Hepatoloji (`GASTROENTEROLOGY`)

### Vaka `SEQN=122915` — Gerçek: Gastroenteroloji / Hepatoloji · Top-1 Öneri: **Gastroenteroloji / Hepatoloji** (kalibre olasılık %26.1)
- **#1** (`ast`, SHAP `+0.724`): AST referans aralığının üzerinde (65 U/L; referans 8–40) ve bu değer Gastroenteroloji / Hepatoloji önerisini en çok artıran özelliktir.
- **#2** (`alt`, SHAP `+0.501`): ALT referans aralığının üzerinde (54 U/L; referans 7–40) ve bu değer Gastroenteroloji / Hepatoloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`age`, SHAP `+0.320`): Yaş (60) Gastroenteroloji / Hepatoloji önerisine katkı sağlamaktadır.

### Vaka `SEQN=92895` — Gerçek: Gastroenteroloji / Hepatoloji · Top-1 Öneri: **Gastroenteroloji / Hepatoloji** (kalibre olasılık %23.0)
- **#1** (`ast`, SHAP `+0.557`): AST referans aralığının üzerinde (45 U/L; referans 8–40) ve bu değer Gastroenteroloji / Hepatoloji önerisini en çok artıran özelliktir.
- **#2** (`alt`, SHAP `+0.494`): ALT referans aralığının üzerinde (59 U/L; referans 7–40) ve bu değer Gastroenteroloji / Hepatoloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`ggt`, SHAP `+0.456`): GGT referans aralığının üzerinde (121 U/L; referans 8–61) ve bu değer Gastroenteroloji / Hepatoloji önerisini en çok artıran üçüncü özelliktir.

## Kardiyoloji (`CARDIOLOGY`)

### Vaka `SEQN=133139` — Gerçek: Kardiyoloji · Top-1 Öneri: **Kardiyoloji** (kalibre olasılık %61.5)
- **#1** (`age`, SHAP `+1.257`): Yaş (80) Kardiyoloji önerisine katkı sağlamaktadır.
- **#2** (`tchol`, SHAP `+0.681`): Total kolesterol referans aralığında (123 mg/dL; referans 0–200), ancak değeri Kardiyoloji önerisine katkı sağlamaktadır.
- **#3** (`ua`, SHAP `+0.376`): Ürik asit referans aralığının üzerinde (8,7 mg/dL; referans 3,4–7) ve bu değer Kardiyoloji önerisini en çok artıran üçüncü özelliktir.

### Vaka `SEQN=82918` — Gerçek: Kardiyoloji · Top-1 Öneri: **Kardiyoloji** (kalibre olasılık %56.9)
- **#1** (`age`, SHAP `+1.186`): Yaş (80) Kardiyoloji önerisine katkı sağlamaktadır.
- **#2** (`tchol`, SHAP `+0.692`): Total kolesterol referans aralığında (142 mg/dL; referans 0–200), ancak değeri Kardiyoloji önerisine katkı sağlamaktadır.
- **#3** (`plt`, SHAP `+0.301`): Trombosit referans aralığının altında (138 10^3/uL; referans 150–400) ve bu değer Kardiyoloji önerisini en çok artıran üçüncü özelliktir.

## Göğüs Hastalıkları (`PULMONOLOGY`)

### Vaka `SEQN=119589` — Gerçek: Göğüs Hastalıkları · Top-1 Öneri: **Göğüs Hastalıkları** (kalibre olasılık %38.0)
- **#1** (`eos_pct`, SHAP `+0.407`): Eozinofil % referans aralığının üzerinde (8,3 %; referans 0–6) ve bu değer Göğüs Hastalıkları önerisini en çok artıran özelliktir.
- **#2** (`eos_abs`, SHAP `+0.288`): Eozinofil # referans aralığının üzerinde (0,6 10^3/uL; referans 0–0,5) ve bu değer Göğüs Hastalıkları önerisini en çok artıran ikinci özelliktir.
- **#3** (`age`, SHAP `+0.266`): Yaş (24) Göğüs Hastalıkları önerisine katkı sağlamaktadır.

### Vaka `SEQN=120068` — Gerçek: Göğüs Hastalıkları · Top-1 Öneri: **Göğüs Hastalıkları** (kalibre olasılık %36.9)
- **#1** (`eos_pct`, SHAP `+0.406`): Eozinofil % referans aralığının üzerinde (8,2 %; referans 0–6) ve bu değer Göğüs Hastalıkları önerisini en çok artıran özelliktir.
- **#2** (`eos_abs`, SHAP `+0.304`): Eozinofil # referans aralığında (0,5 10^3/uL; referans 0–0,5), ancak değeri Göğüs Hastalıkları önerisine katkı sağlamaktadır.
- **#3** (`age`, SHAP `+0.254`): Yaş (21) Göğüs Hastalıkları önerisine katkı sağlamaktadır.

## Sevk gerekmiyor (`NO_REFERRAL`)

### Vaka `SEQN=85943` — Gerçek: Sevk gerekmiyor · Top-1 Öneri: **Sevk gerekmiyor** (kalibre olasılık %89.0)
- **#1** (`hba1c`, SHAP `+0.212`): HbA1c referans aralığında (5,1 %; referans 4–5,6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#2** (`egfr`, SHAP `+0.168`): eGFR (CKD-EPI 2021) referans aralığında (130,72 mL/dk/1.73m2; referans ≥60), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`neu_abs`, SHAP `+0.138`): Nötrofil # referans aralığında (2 10^3/uL; referans 1,8–7,7), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.

### Vaka `SEQN=111366` — Gerçek: Sevk gerekmiyor · Top-1 Öneri: **Sevk gerekmiyor** (kalibre olasılık %88.9)
- **#1** (`hba1c`, SHAP `+0.220`): HbA1c referans aralığında (5,2 %; referans 4–5,6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#2** (`neu_abs`, SHAP `+0.130`): Nötrofil # referans aralığında (2,2 10^3/uL; referans 1,8–7,7), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`egfr`, SHAP `+0.110`): eGFR (CKD-EPI 2021) referans aralığında (122,21 mL/dk/1.73m2; referans ≥60), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
