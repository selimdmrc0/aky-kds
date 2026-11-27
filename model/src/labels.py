"""Etiket kuralları — docs/etiket-esleme.md (Taslak v1) birebir kodlanmıştır.

NHANES cevap kodları: 1 = Evet, 2 = Hayır, 7 = Reddetti, 9 = Bilmiyor,
NaN = sorulmadı / eksik. 7, 9 ve (sorulması gereken yerde) NaN "belirsiz" sayılır.

Genel Kural 3: Tek-tanılılarda (n_pos == 1) sınıf başına kalan kişi sayısı
yetersiz olduğunda (<150), çoklu tanılılar (n_pos > 1) klinik kritiklik ve
spesifiklik sırasına (PRIORITY_ORDER) göre etiketlenir.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

# Sınıf kodları — model servisi sözleşmesi ve backend `specialties.code` ile aynı
CLASSES = [
    "HEMATOLOGY",
    "ENDOCRINOLOGY",
    "NEPHROLOGY",
    "GASTROENTEROLOGY",
    "CARDIOLOGY",
    "PULMONOLOGY",
    "NO_REFERRAL",
]
DISEASE_CLASSES = CLASSES[:-1]

# Kural 3 öncelik sırası (en spesifik / kritik bölümden daha genel/yaygın olana)
PRIORITY_ORDER = [
    "NEPHROLOGY",
    "HEMATOLOGY",
    "CARDIOLOGY",
    "GASTROENTEROLOGY",
    "ENDOCRINOLOGY",
    "PULMONOLOGY",
]

CLASS_NAMES_TR = {
    "HEMATOLOGY": "Hematoloji",
    "ENDOCRINOLOGY": "Endokrinoloji",
    "NEPHROLOGY": "Nefroloji",
    "GASTROENTEROLOGY": "Gastroenteroloji / Hepatoloji",
    "CARDIOLOGY": "Kardiyoloji",
    "PULMONOLOGY": "Göğüs Hastalıkları",
    "NO_REFERRAL": "Sevk gerekmiyor",
}

YES, NO = 1.0, 2.0


def _yes(s: pd.Series) -> pd.Series:
    return s == YES


def _uncertain(s: pd.Series) -> pd.Series:
    """Evet/Hayır dışındaki her şey (7, 9, NaN) belirsizdir."""
    return ~s.isin([YES, NO])


def _col(df: pd.DataFrame, name: str) -> pd.Series:
    if name not in df.columns:
        raise KeyError(f"Beklenen NHANES değişkeni bulunamadı: {name}")
    return df[name]


def derive_conditions(q: pd.DataFrame) -> pd.DataFrame:
    """Birleştirilmiş anket tablosundan (P_MCQ + P_DIQ + P_KIQ_U) sınıf ve
    dışlama bayraklarını üretir. İndeks: SEQN."""
    out = pd.DataFrame(index=q.index)
    unc = pd.DataFrame(index=q.index)

    # 1) Hematoloji — son 3 ayda anemi tedavisi
    out["HEMATOLOGY"] = _yes(_col(q, "MCQ053"))
    unc["HEMATOLOGY"] = _uncertain(q["MCQ053"])

    # 2) Endokrinoloji — diyabet (3 = borderline/prediyabet, ayrı tutulur)
    diq = _col(q, "DIQ010")
    out["ENDOCRINOLOGY"] = diq == YES
    out["prediabetes"] = diq == 3.0
    unc["ENDOCRINOLOGY"] = ~diq.isin([YES, NO, 3.0])

    # 4) Nefroloji — zayıf/yetersiz böbrek
    out["NEPHROLOGY"] = _yes(_col(q, "KIQ022"))
    unc["NEPHROLOGY"] = _uncertain(q["KIQ022"])

    # 5) Gastroenteroloji / Hepatoloji — herhangi bir karaciğer hastalığı
    out["GASTROENTEROLOGY"] = _yes(_col(q, "MCQ160L"))
    unc["GASTROENTEROLOGY"] = _uncertain(q["MCQ160L"])

    # 6) Kardiyoloji — KY / KAH / anjina / MI (herhangi biri)
    cardio_vars = ["MCQ160B", "MCQ160C", "MCQ160D", "MCQ160E"]
    cv = q[[_col(q, v).name for v in cardio_vars]]
    out["CARDIOLOGY"] = (cv == YES).any(axis=1)
    unc["CARDIOLOGY"] = ~out["CARDIOLOGY"] & cv.apply(_uncertain).any(axis=1)

    # 7) Göğüs — (astım VE hâlâ astım) VEYA KOAH/amfizem/kronik bronşit
    asthma_ever, asthma_now = _col(q, "MCQ010"), _col(q, "MCQ035")
    asthma = (asthma_ever == YES) & (asthma_now == YES)
    asthma_unc = _uncertain(asthma_ever) | ((asthma_ever == YES) & _uncertain(asthma_now))
    if "MCQ160P" in q.columns:
        copd = q["MCQ160P"]
        copd_yes = copd == YES
        copd_unc = _uncertain(copd)
    else:
        # Eski döngülerde (2013-2014 H, 2015-2016 I) amfizem/kronik bronşit/KOAH ayrı sorulur
        copd_cols = [c for c in ("MCQ160G", "MCQ160K", "MCQ160O") if c in q.columns]
        if not copd_cols:
            raise KeyError("KOAH değişkeni bulunamadı: MCQ160P veya MCQ160G/K/O gerekli")
        cv_p = q[copd_cols]
        copd_yes = (cv_p == YES).any(axis=1)
        copd_unc = ~copd_yes & cv_p.apply(_uncertain).any(axis=1)
    out["PULMONOLOGY"] = asthma | copd_yes
    unc["PULMONOLOGY"] = ~out["PULMONOLOGY"] & (asthma_unc | copd_unc)

    # Dışlama koşulları (tabloda sınıfı olmayan beyanlar)
    # Kural 4: kanser, inme, artrit. Ek karar: tiroid (v1'de sınıf değil) de dışlanır.
    excl_vars = {"cancer": "MCQ220", "stroke": "MCQ160F", "arthritis": "MCQ160A", "thyroid": "MCQ160M"}
    for name, var in excl_vars.items():
        out[name] = _yes(_col(q, var))
        unc[name] = _uncertain(q[var])

    out["n_pos"] = out[DISEASE_CLASSES].sum(axis=1)
    out["any_uncertain"] = unc.any(axis=1)
    out["other_condition"] = out[list(excl_vars)].any(axis=1)
    return out


def assign_label(cond: pd.DataFrame, multi_policy: str = "exclude") -> pd.Series:
    """Tek etiketli hedef.

    multi_policy:
        "exclude"  -> n_pos > 1 olanlar NaN döner (varsayılan v1 tek-tanı kuralı)
        "priority" -> n_pos >= 1 olanlar PRIORITY_ORDER sırasına göre atanır (Kural 3 yedek planı)
    """
    if multi_policy not in {"exclude", "priority"}:
        raise ValueError(f"Geçersiz multi_policy: {multi_policy}")
    label = pd.Series(np.nan, index=cond.index, dtype=object)
    label[cond["n_pos"] == 0] = "NO_REFERRAL"
    if multi_policy == "exclude":
        single = cond["n_pos"] == 1
        label[single] = cond.loc[single, DISEASE_CLASSES].idxmax(axis=1)
    else:
        pos = cond["n_pos"] >= 1
        for cls in reversed(PRIORITY_ORDER):
            mask = pos & cond[cls]
            label[mask] = cls
    return label
