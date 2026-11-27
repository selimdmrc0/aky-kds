# Örnek SHAP Gerekçeleri (Doğrulama Kümesi — Aşama 3 / Hafta 9)

> SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz.
> Not: SHAP değerleri ham XGBoost log-odds çıktısı üzerinden hesaplanır; olasılık ve sıralama kalibre edilmiş modelden alınır.

## Hematoloji (`HEMATOLOGY`)

### Vaka `SEQN=112016` — Gerçek: Hematoloji · Top-1 Öneri: **Hematoloji** (güven %40.7)
- **#1** (`hct`, SHAP `+0.766`): Hematokrit referans aralığının altında (35,6 %; referans 36–46) ve bu değer Hematoloji önerisini en çok artıran özelliktir.
- **#2** (`rdw`, SHAP `+0.379`): RDW referans aralığının üzerinde (17,5 %; referans 11,5–14,5) ve bu değer Hematoloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`hco3`, SHAP `+0.350`): Bikarbonat referans aralığında (23 mmol/L; referans 22–29), ancak değeri Hematoloji önerisine katkı sağlamaktadır.

### Vaka `SEQN=115801` — Gerçek: Hematoloji · Top-1 Öneri: **Sevk gerekmiyor** (güven %67.4)
- **#1** (`hba1c`, SHAP `+0.161`): HbA1c referans aralığının üzerinde (5,7 %; referans 4–5,6) ve bu değer Sevk gerekmiyor önerisini en çok artıran özelliktir.
- **#2** (`mono_pct`, SHAP `+0.117`): Monosit % referans aralığında (5 %; referans 2–10), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`iron`, SHAP `+0.092`): Demir referans aralığının altında (24 ug/dL; referans 50–170) ve bu değer Sevk gerekmiyor önerisini en çok artıran üçüncü özelliktir.

## Endokrinoloji (`ENDOCRINOLOGY`)

### Vaka `SEQN=114998` — Gerçek: Endokrinoloji · Top-1 Öneri: **Endokrinoloji** (güven %82.3)
- **#1** (`hba1c`, SHAP `+1.790`): HbA1c referans aralığının üzerinde (7,8 %; referans 4–5,6) ve bu değer Endokrinoloji önerisini en çok artıran özelliktir.
- **#2** (`tchol`, SHAP `+0.275`): Total kolesterol referans aralığında (140 mg/dL; referans 0–200), ancak değeri Endokrinoloji önerisine katkı sağlamaktadır.
- **#3** (`glu`, SHAP `+0.228`): Glukoz (açlık şartsız) referans aralığında (79 mg/dL; referans 70–140), ancak değeri Endokrinoloji önerisine katkı sağlamaktadır.

### Vaka `SEQN=114519` — Gerçek: Endokrinoloji · Top-1 Öneri: **Endokrinoloji** (güven %82.2)
- **#1** (`hba1c`, SHAP `+1.558`): HbA1c referans aralığının üzerinde (9,1 %; referans 4–5,6) ve bu değer Endokrinoloji önerisini en çok artıran özelliktir.
- **#2** (`tchol`, SHAP `+0.540`): Total kolesterol referans aralığında (98 mg/dL; referans 0–200), ancak değeri Endokrinoloji önerisine katkı sağlamaktadır.
- **#3** (`glu`, SHAP `+0.515`): Glukoz (açlık şartsız) referans aralığının üzerinde (158 mg/dL; referans 70–140) ve bu değer Endokrinoloji önerisini en çok artıran üçüncü özelliktir.

## Nefroloji (`NEPHROLOGY`)

### Vaka `SEQN=122600` — Gerçek: Nefroloji · Top-1 Öneri: **Nefroloji** (güven %88.8)
- **#1** (`crea`, SHAP `+1.769`): Kreatinin referans aralığının üzerinde (4,28 mg/dL; referans 0,74–1,35) ve bu değer Nefroloji önerisini en çok artıran özelliktir.
- **#2** (`egfr`, SHAP `+1.117`): eGFR (CKD-EPI 2021) referans aralığının altında (15,34 mL/dk/1.73m2; referans ≥60) ve bu değer Nefroloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`lym_pct`, SHAP `+0.454`): Lenfosit % referans aralığının altında (14,8 %; referans 20–40) ve bu değer Nefroloji önerisini en çok artıran üçüncü özelliktir.

### Vaka `SEQN=110814` — Gerçek: Nefroloji · Top-1 Öneri: **Nefroloji** (güven %51.7)
- **#1** (`crea`, SHAP `+1.145`): Kreatinin referans aralığının üzerinde (1,66 mg/dL; referans 0,74–1,35) ve bu değer Nefroloji önerisini en çok artıran özelliktir.
- **#2** (`mpv`, SHAP `+0.527`): MPV referans aralığında (9,5 fL; referans 7,5–11,5), ancak değeri Nefroloji önerisine katkı sağlamaktadır.
- **#3** (`egfr`, SHAP `+0.518`): eGFR (CKD-EPI 2021) referans aralığının altında (59,78 mL/dk/1.73m2; referans ≥60) ve bu değer Nefroloji önerisini en çok artıran üçüncü özelliktir.

## Gastroenteroloji / Hepatoloji (`GASTROENTEROLOGY`)

### Vaka `SEQN=109593` — Gerçek: Gastroenteroloji / Hepatoloji · Top-1 Öneri: **Sevk gerekmiyor** (güven %64.2)
- **#1** (`hba1c`, SHAP `+0.165`): HbA1c referans aralığının üzerinde (5,8 %; referans 4–5,6) ve bu değer Sevk gerekmiyor önerisini en çok artıran özelliktir.
- **#2** (`ast`, SHAP `+0.041`): AST referans aralığında (26 U/L; referans 8–40), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`eos_pct`, SHAP `+0.037`): Eozinofil % referans aralığında (2,4 %; referans 0–6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.

### Vaka `SEQN=118712` — Gerçek: Gastroenteroloji / Hepatoloji · Top-1 Öneri: **Sevk gerekmiyor** (güven %74.5)
- **#1** (`hba1c`, SHAP `+0.197`): HbA1c referans aralığında (5,6 %; referans 4–5,6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#2** (`ast`, SHAP `+0.193`): AST referans aralığının üzerinde (77 U/L; referans 8–40) ve bu değer Sevk gerekmiyor önerisini en çok artıran ikinci özelliktir.
- **#3** (`age`, SHAP `+0.140`): Yaş (23) Sevk gerekmiyor önerisine katkı sağlamaktadır.

## Kardiyoloji (`CARDIOLOGY`)

### Vaka `SEQN=123518` — Gerçek: Kardiyoloji · Top-1 Öneri: **Endokrinoloji** (güven %52.6)
- **#1** (`hba1c`, SHAP `+1.108`): HbA1c referans aralığının üzerinde (7,1 %; referans 4–5,6) ve bu değer Endokrinoloji önerisini en çok artıran özelliktir.
- **#2** (`k`, SHAP `+0.459`): Potasyum referans aralığının altında (3,4 mmol/L; referans 3,5–5,1) ve bu değer Endokrinoloji önerisini en çok artıran ikinci özelliktir.
- **#3** (`glu`, SHAP `+0.444`): Glukoz (açlık şartsız) referans aralığının üzerinde (148 mg/dL; referans 70–140) ve bu değer Endokrinoloji önerisini en çok artıran üçüncü özelliktir.

### Vaka `SEQN=120917` — Gerçek: Kardiyoloji · Top-1 Öneri: **Sevk gerekmiyor** (güven %61.3)
- **#1** (`hba1c`, SHAP `+0.162`): HbA1c referans aralığının üzerinde (5,8 %; referans 4–5,6) ve bu değer Sevk gerekmiyor önerisini en çok artıran özelliktir.
- **#2** (`alb`, SHAP `+0.058`): Albümin referans aralığında (4,4 g/dL; referans 3,5–5), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`ast`, SHAP `+0.047`): AST referans aralığında (28 U/L; referans 8–40), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.

## Göğüs Hastalıkları (`PULMONOLOGY`)

### Vaka `SEQN=120991` — Gerçek: Göğüs Hastalıkları · Top-1 Öneri: **Sevk gerekmiyor** (güven %68.0)
- **#1** (`hba1c`, SHAP `+0.214`): HbA1c referans aralığında (5,4 %; referans 4–5,6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#2** (`age`, SHAP `+0.105`): Yaş (27) Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`egfr`, SHAP `+0.042`): eGFR (CKD-EPI 2021) referans aralığında (121,29 mL/dk/1.73m2; referans ≥60), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.

### Vaka `SEQN=113630` — Gerçek: Göğüs Hastalıkları · Top-1 Öneri: **Sevk gerekmiyor** (güven %73.2)
- **#1** (`hba1c`, SHAP `+0.229`): HbA1c referans aralığında (5,4 %; referans 4–5,6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#2** (`phos`, SHAP `+0.102`): Fosfor referans aralığında (4,5 mg/dL; referans 2,5–4,5), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`age`, SHAP `+0.093`): Yaş (39) Sevk gerekmiyor önerisine katkı sağlamaktadır.

## Sevk gerekmiyor (`NO_REFERRAL`)

### Vaka `SEQN=109855` — Gerçek: Sevk gerekmiyor · Top-1 Öneri: **Sevk gerekmiyor** (güven %93.6)
- **#1** (`alb`, SHAP `+0.296`): Albümin referans aralığında (4,8 g/dL; referans 3,5–5), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#2** (`hba1c`, SHAP `+0.261`): HbA1c referans aralığında (5,2 %; referans 4–5,6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`iron`, SHAP `+0.166`): Demir referans aralığında (125 ug/dL; referans 65–175), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.

### Vaka `SEQN=116557` — Gerçek: Sevk gerekmiyor · Top-1 Öneri: **Sevk gerekmiyor** (güven %91.6)
- **#1** (`lym_pct`, SHAP `+0.400`): Lenfosit % referans aralığının üzerinde (54,5 %; referans 20–40) ve bu değer Sevk gerekmiyor önerisini en çok artıran özelliktir.
- **#2** (`hba1c`, SHAP `+0.250`): HbA1c referans aralığında (5 %; referans 4–5,6), ancak değeri Sevk gerekmiyor önerisine katkı sağlamaktadır.
- **#3** (`neu_pct`, SHAP `+0.210`): Nötrofil % referans aralığının altında (34,9 %; referans 40–75) ve bu değer Sevk gerekmiyor önerisini en çok artıran üçüncü özelliktir.
