"""Referans aralığı kontrolü (kural tabanlı).

Aralıklar `reference_ranges.csv` dosyasındadır (yetişkin, konvansiyonel birim,
genel klinik laboratuvar değerleri). Laboratuvardan laboratuvara değişir; gerçek
kullanımda kurumun kendi aralıkları kullanılmalıdır.

Bu modül Aşama 3'te FastAPI servisinde, Aşama 4'te backend seed'inde aynen
kullanılır (tek kaynak).
"""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

RANGES_CSV = Path(__file__).with_name("reference_ranges.csv")

NORMAL, LOW, HIGH, CRITICAL_LOW, CRITICAL_HIGH = "NORMAL", "LOW", "HIGH", "CRITICAL_LOW", "CRITICAL_HIGH"
ABNORMAL_FLAGS = {LOW, HIGH, CRITICAL_LOW, CRITICAL_HIGH}
CRITICAL_FLAGS = {CRITICAL_LOW, CRITICAL_HIGH}

# "Normal sonuç" kuralı için eksiksiz olması gereken çekirdek panel
REQUIRED_CORE = ["hgb", "hct", "wbc", "plt", "mcv", "crea", "bun", "glu", "alt", "ast", "na", "k", "ca", "alb", "tbil"]


@lru_cache(maxsize=1)
def load_ranges() -> pd.DataFrame:
    df = pd.read_csv(RANGES_CSV, dtype={"sex": "string"})
    df["sex"] = df["sex"].fillna("")
    return df


def get_range(code: str, sex: str) -> dict | None:
    """sex: 'M' veya 'F'. Cinsiyete özel satır yoksa ortak satır döner."""
    r = load_ranges()
    rows = r[r["code"] == code]
    if rows.empty:
        return None
    specific = rows[rows["sex"] == sex]
    row = (specific if not specific.empty else rows[rows["sex"] == ""]).iloc[0]
    return {k: (None if pd.isna(row[k]) else float(row[k])) for k in ["low", "high", "critical_low", "critical_high"]}


def flag_value(code: str, value: float | None, sex: str) -> str | None:
    """Tek değer için bayrak. Değer yoksa veya aralık tanımsızsa None."""
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return None
    rng = get_range(code, sex)
    if rng is None:
        return None
    if rng["critical_low"] is not None and value < rng["critical_low"]:
        return CRITICAL_LOW
    if rng["critical_high"] is not None and value > rng["critical_high"]:
        return CRITICAL_HIGH
    if rng["low"] is not None and value < rng["low"]:
        return LOW
    if rng["high"] is not None and value > rng["high"]:
        return HIGH
    return NORMAL


def check(values: dict[str, float], sex: str, required: list[str] = REQUIRED_CORE) -> dict:
    """Bir kişinin tahlilleri için kural tabanlı kontrol (servis sözleşmesindeki `rule_check`)."""
    flags = {c: flag_value(c, v, sex) for c, v in values.items()}
    flags = {c: f for c, f in flags.items() if f is not None}
    missing = [c for c in required if c not in flags]
    abnormal = [c for c, f in flags.items() if f in ABNORMAL_FLAGS]
    critical = [c for c, f in flags.items() if f in CRITICAL_FLAGS]
    return {
        "flags": flags,
        "missing_required": missing,
        "abnormal": abnormal,
        "critical": critical,
        "all_normal": not missing and not abnormal,
    }


def flag_frame(df: pd.DataFrame, codes: list[str], sex_col: str = "sex_female") -> pd.DataFrame:
    """Vektörel sürüm (veri seti için). Dönen tablo: her kod için bayrak (NaN = ölçülmemiş)."""
    sex = np.where(df[sex_col] == 1, "F", "M")
    out = pd.DataFrame(index=df.index)
    for code in codes:
        if code not in df.columns:
            continue
        v = df[code].to_numpy(dtype=float)
        res = np.full(len(df), None, dtype=object)
        for s in ("M", "F"):
            rng = get_range(code, s)
            if rng is None:
                continue
            m = (sex == s) & ~np.isnan(v)
            f = np.full(m.sum(), NORMAL, dtype=object)
            vv = v[m]
            if rng["low"] is not None:
                f[vv < rng["low"]] = LOW
            if rng["high"] is not None:
                f[vv > rng["high"]] = HIGH
            if rng["critical_low"] is not None:
                f[vv < rng["critical_low"]] = CRITICAL_LOW
            if rng["critical_high"] is not None:
                f[vv > rng["critical_high"]] = CRITICAL_HIGH
            res[m] = f
        out[code] = res
    return out


def summarize_flags(flags: pd.DataFrame, required: list[str] = REQUIRED_CORE) -> pd.DataFrame:
    """Kişi bazında: anormal sayısı, kritik var mı, çekirdek panel eksiksiz mi,
    tüm değerler normal mi (strict: tüm tahliller; core: yalnızca çekirdek panel)."""
    abn = flags.isin(list(ABNORMAL_FLAGS))
    req = [c for c in required if c in flags.columns]
    core_complete = flags[req].notna().all(axis=1)
    return pd.DataFrame({
        "n_abnormal": abn.sum(axis=1),
        "any_critical": flags.isin(list(CRITICAL_FLAGS)).any(axis=1),
        "core_complete": core_complete,
        "all_normal_strict": core_complete & ~abn.any(axis=1),
        "all_normal_core": core_complete & ~abn[req].any(axis=1),
    })
