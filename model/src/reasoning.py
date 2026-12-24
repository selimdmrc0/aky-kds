"""SHAP değerleri + referans aralığını birleştiren Türkçe gerekçe şablon katmanı (Rapor §7)."""
from __future__ import annotations

import numpy as np

from .features import DERIVED, FEATURE_BY_CODE
from .labels import CLASS_NAMES_TR
from .reference import CRITICAL_HIGH, CRITICAL_LOW, HIGH, LOW, flag_value, get_range

DISCLAIMER = "SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz."

RANK_PHRASES = {
    1: "en çok destekleyen etkendir",
    2: "en çok destekleyen ikinci etkendir",
    3: "en çok destekleyen üçüncü etkendir",
}


def fmt_tr(val: float, decimals: int = 2) -> str:
    """Sayıyı Türkçe ondalık virgülüyle biçimlendirir (gereksiz sondaki sıfırları atar)."""
    s = f"{round(float(val), decimals):.{decimals}f}"
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s.replace(".", ",")


def format_range(rng: dict | None) -> str | None:
    if rng is None:
        return None
    lo, hi = rng.get("low"), rng.get("high")
    if lo is not None and hi is not None:
        return f"{fmt_tr(lo)}–{fmt_tr(hi)}"
    if lo is not None:
        return f"≥{fmt_tr(lo)}"
    if hi is not None:
        return f"≤{fmt_tr(hi)}"
    return None


def _lab_meta(code: str) -> tuple[str, str] | None:
    if code in FEATURE_BY_CODE:
        f = FEATURE_BY_CODE[code]
        return f.name_tr, f.unit
    if code in DERIVED:
        return DERIVED[code]
    return None


def _rank_phrase(rank: int) -> str:
    return RANK_PHRASES.get(rank, f"en çok destekleyen {rank}. etkendir")


def _target_phrase(specialty_code: str) -> str:
    """Cümlenin nesnesi: bölüm için "X önerisini", sevk yoksa "“sevk gerekmiyor” sonucunu"."""
    if specialty_code == "NO_REFERRAL":
        return "“sevk gerekmiyor” sonucunu"
    dept = CLASS_NAMES_TR.get(specialty_code, specialty_code)
    return f"{dept} önerisini"


def format_feature_reason(
    feat: str,
    val: float,
    specialty_code: str,
    sex: str,
    rank: int,
    age: float | None = None,
) -> str:
    target = _target_phrase(specialty_code)
    tail = f"{target} {_rank_phrase(rank)}."

    if feat == "age":
        return f"Hasta yaşı ({int(round(val))}), {tail}"
    if feat == "sex_female":
        sex_tr = "kadın" if round(val) == 1 else "erkek"
        return f"Hastanın {sex_tr} olması, {tail}"
    if feat == "n_abnormal":
        return f"Referans aralığı dışındaki tahlil sayısı ({int(round(val))}), {tail}"

    meta = _lab_meta(feat)
    if meta is None:
        return f"{feat} ({fmt_tr(val)}), {tail}"

    name_tr, unit = meta
    val_str = f"{fmt_tr(val)} {unit}".strip()
    flag = flag_value(feat, val, sex, age)
    rng_str = format_range(get_range(feat, sex, age))
    ref_part = f"; referans {rng_str}" if rng_str else ""

    status = {
        CRITICAL_LOW: "referans aralığının kritik düzeyde altında",
        LOW: "referans aralığının altında",
        CRITICAL_HIGH: "referans aralığının kritik düzeyde üzerinde",
        HIGH: "referans aralığının üzerinde",
    }.get(flag, "referans aralığında")
    return f"{name_tr} {status} ({val_str}{ref_part}). Bu değer {tail}"


def build_explanations(
    feature_names: list[str],
    feature_values: dict[str, float | None],
    shap_values_for_class: np.ndarray,
    specialty_code: str,
    sex: str,
    top_k: int = 3,
    age: float | None = None,
) -> list[dict]:
    """Önerilen (Top-1) sınıf için SHAP > 0 olan ilk `top_k` özelliği gerekçelendirir."""
    candidates: list[tuple[str, float, float]] = []
    for i, feat in enumerate(feature_names):
        if feat.endswith("_measured"):
            continue
        sv = float(shap_values_for_class[i])
        if sv <= 0.0:
            continue
        val = feature_values.get(feat)
        if val is None or (isinstance(val, float) and np.isnan(val)):
            continue
        candidates.append((feat, float(val), sv))

    candidates.sort(key=lambda item: item[2], reverse=True)
    out = []
    for rank, (feat, val, sv) in enumerate(candidates[:top_k], start=1):
        out.append({
            "rank": rank,
            "feature": feat,
            "value": round(val, 4),
            "shap": round(sv, 4),
            "text": format_feature_reason(feat, val, specialty_code, sex, rank, age),
        })
    return out
