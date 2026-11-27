"""Eğitim ve model servisi için ortak özellik mühendisliği modülü (tek kaynak)."""
from __future__ import annotations

import numpy as np
import pandas as pd

from .features import FEATURES
from .reference import flag_frame, summarize_flags

KEPT_LAB_CODES: list[str] = [f.code for f in FEATURES if f.code != "ldl"] + ["egfr"]
PANELS: dict[str, str] = {"cbc": "hgb", "biopro": "crea", "ghb": "hba1c", "lipid": "tchol"}
PANEL_FLAGS: list[str] = [f"{p}_measured" for p in PANELS]
MODEL_FEATURES: list[str] = ["age", "sex_female"] + KEPT_LAB_CODES + PANEL_FLAGS + ["n_abnormal"]


def egfr_ckd_epi_2021(crea: pd.Series, age: pd.Series, female: pd.Series) -> pd.Series:
    """CKD-EPI 2021 (ırk katsayısız). crea: mg/dL."""
    k = np.where(female == 1, 0.7, 0.9)
    a = np.where(female == 1, -0.241, -0.302)
    r = crea / k
    egfr = 142 * np.minimum(r, 1) ** a * np.maximum(r, 1) ** -1.200 * 0.9938 ** age
    return pd.Series(np.where(female == 1, egfr * 1.012, egfr), index=crea.index)


def add_panel_flags(df: pd.DataFrame) -> pd.DataFrame:
    """Her panel için anahtar tahlilin ölçülüp ölçülmediğini ekler."""
    for p, marker in PANELS.items():
        df[f"{p}_measured"] = df[marker].notna().astype(int)
    return df


def add_derived_features(
    df: pd.DataFrame,
    kept_labs: list[str] | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Referans aralığı bayrakları ve `n_abnormal` özetini ekler."""
    labs = kept_labs if kept_labs is not None else [c for c in KEPT_LAB_CODES if c in df.columns]
    flags = flag_frame(df, labs)
    summ = summarize_flags(flags)
    df["n_abnormal"] = summ["n_abnormal"]
    return df, flags, summ


def build_feature_row(
    age: int | float,
    sex: str,
    labs: dict[str, float],
    feature_order: list[str] | None = None,
) -> tuple[pd.DataFrame, dict[str, float]]:
    """Tek bir vaka için model girdi satırı ve çözümlenmiş tahlil sözlüğü üretir."""
    order = feature_order or MODEL_FEATURES
    sex_female = 1 if sex == "FEMALE" else 0
    resolved = {k: float(v) for k, v in labs.items() if v is not None}

    row: dict[str, float | int] = {"age": float(age), "sex_female": sex_female}
    for code in KEPT_LAB_CODES:
        row[code] = resolved.get(code, np.nan)

    df = pd.DataFrame([row])
    if pd.isna(df.loc[0, "egfr"]) and pd.notna(df.loc[0, "crea"]):
        egfr_val = float(egfr_ckd_epi_2021(df["crea"], df["age"], df["sex_female"]).iloc[0])
        df.loc[0, "egfr"] = egfr_val
        resolved["egfr"] = egfr_val

    df = add_panel_flags(df)
    df, _, _ = add_derived_features(df, [c for c in KEPT_LAB_CODES if c in df.columns])

    for col in order:
        if col not in df.columns:
            df[col] = np.nan

    return df[order], resolved
