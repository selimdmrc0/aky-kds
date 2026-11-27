"""SHAP değerleri + referans aralığını birleştiren Türkçe gerekçe şablon katmanı (Rapor §7)."""
from __future__ import annotations

import numpy as np

from .features import DERIVED, FEATURE_BY_CODE
from .labels import CLASS_NAMES_TR
from .reference import CRITICAL_HIGH, CRITICAL_LOW, HIGH, LOW, flag_value, get_range

DISCLAIMER = "SHAP modelin neyi kullandığını gösterir; nedensellik kanıtlamaz."

RANK_PHRASES = {
    1: "en çok artıran",
    2: "en çok artıran ikinci",
    3: "en çok artıran üçüncü",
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
    return RANK_PHRASES.get(rank, f"en çok artıran {rank}.")


def format_feature_reason(
    feat: str,
    val: float,
    specialty_code: str,
    sex: str,
    rank: int,
) -> str:
    dept = CLASS_NAMES_TR.get(specialty_code, specialty_code)
    phrase = _rank_phrase(rank)

    if feat == "age":
        return f"Yaş ({int(round(val))}) {dept} önerisine katkı sağlamaktadır."
    if feat == "sex_female":
        sex_tr = "Kadın" if round(val) == 1 else "Erkek"
        return f"Cinsiyet ({sex_tr}) {dept} önerisine katkı sağlamaktadır."
    if feat == "n_abnormal":
        return f"Referans aralığı dışındaki tahlil sayısı ({int(round(val))}) {dept} önerisine katkı sağlamaktadır."

    meta = _lab_meta(feat)
    if meta is None:
        return f"{feat} ({fmt_tr(val)}) {dept} önerisine katkı sağlamaktadır."

    name_tr, unit = meta
    val_str = f"{fmt_tr(val)} {unit}".strip()
    flag = flag_value(feat, val, sex)
    rng_str = format_range(get_range(feat, sex))
    ref_part = f"; referans {rng_str}" if rng_str else ""

    if flag == CRITICAL_LOW:
        return f"{name_tr} referans aralığının kritik düzeyde altında ({val_str}{ref_part}) ve bu değer {dept} önerisini {phrase} özelliktir."
    if flag == LOW:
        return f"{name_tr} referans aralığının altında ({val_str}{ref_part}) ve bu değer {dept} önerisini {phrase} özelliktir."
    if flag == CRITICAL_HIGH:
        return f"{name_tr} referans aralığının kritik düzeyde üzerinde ({val_str}{ref_part}) ve bu değer {dept} önerisini {phrase} özelliktir."
    if flag == HIGH:
        return f"{name_tr} referans aralığının üzerinde ({val_str}{ref_part}) ve bu değer {dept} önerisini {phrase} özelliktir."
    return f"{name_tr} referans aralığında ({val_str}{ref_part}), ancak değeri {dept} önerisine katkı sağlamaktadır."


def build_explanations(
    feature_names: list[str],
    feature_values: dict[str, float | None],
    shap_values_for_class: np.ndarray,
    specialty_code: str,
    sex: str,
    top_k: int = 3,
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
            "text": format_feature_reason(feat, val, specialty_code, sex, rank),
        })
    return out
