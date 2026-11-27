# Veri

> `raw/` ve `processed/` klasörlerinin içeriği **git'e girmez** (bkz. `.gitignore`).

## Ana veri seti: Çoklu NHANES (`2013–2023`, 4 çakışmayan döngü)

Kaynak: https://wwwn.cdc.gov/nchs/nhanes/continuousnhanes/default.aspx

- `v1`: `2017–Mart 2020 (P_*)` (`N = 4.429`)
- `v2`: `2013–2014 (*_H)` + `2015–2016 (*_I)` + `2017–Mart 2020 (P_*)` + `2021–2023 (*_L)` (`N = 13.743`)
- `2017–2018 (*_J)` **hariç tutulur** (`P_*` dosyaları 2017–2018'i zaten içerdiği için çakışmayı önlemek amacıyla).

`raw/` klasörüne `python -m src.download` ile indirilen dosyalar (her döngü için 9 dosya):

| Temel Ad | İçerik | Kullanım |
| --- | --- | --- |
| `DEMO` | Demografi (yaş, cinsiyet, gebelik) | özellik + ≥20 yaş filtresi |
| `MCQ` | Tıbbi durumlar | etiket (anemi, karaciğer, kalp, tiroid, astım/KOAH, dışlama) |
| `DIQ` | Diyabet | etiket |
| `KIQ_U` | Böbrek | etiket |
| `CBC` | Tam kan sayımı | özellik |
| `BIOPRO` | Biyokimya profili | özellik |
| `GHB` | HbA1c | özellik |
| `TCHOL`, `HDL` | Lipid paneli | özellik |

Etiket kuralları: [docs/etiket-esleme.md](../../docs/etiket-esleme.md) · Veri kartı: [docs/data-card.md](../../docs/data-card.md)

## Geliştirme verisi: MIMIC-IV Demo

Yalnızca şema/pipeline testi içindir; başarı ölçümü için kullanılmaz.

## ⚠️ MIMIC-IV (erişim gelirse)

PhysioNet veri kullanım sözleşmesi gereği MIMIC-IV verisi ve türevleri **bu repoya commit edilmez ve harici yapay zeka servislerine (ChatGPT, Claude, Gemini vb.) yüklenmez.** Yalnızca yerel ortamda işlenir.
