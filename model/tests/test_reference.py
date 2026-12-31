import pandas as pd
import pytest

from src.reference import (CRITICAL_HIGH, CRITICAL_LOW, HIGH, LOW, NORMAL, REQUIRED_CORE, check,
                           flag_frame, flag_value, get_range)


def test_sex_specific_range():
    assert get_range("hgb", "F")["low"] == 12.0
    assert get_range("hgb", "M")["low"] == 13.5
    # cinsiyete özel satırı olmayan tahlil ortak satıra düşer
    assert get_range("plt", "F") == get_range("plt", "M")


@pytest.mark.parametrize("value,sex,expected", [
    (14.0, "F", NORMAL),
    (12.5, "M", LOW),     # erkek için düşük, kadın için normal
    (12.5, "F", NORMAL),
    (18.0, "M", HIGH),
    (6.5, "F", CRITICAL_LOW),
    (21.0, "M", CRITICAL_HIGH),
])
def test_flag_hgb(value, sex, expected):
    assert flag_value("hgb", value, sex) == expected


def test_lower_bound_only():
    assert flag_value("hdl", 200, "M") == NORMAL
    assert flag_value("hdl", 45, "F") == LOW
    assert flag_value("egfr", 10, "M") == CRITICAL_LOW


def test_unknown_or_missing():
    assert flag_value("bilinmeyen", 1.0, "M") is None
    assert flag_value("hgb", None, "M") is None
    assert flag_value("hgb", float("nan"), "M") is None


def _normal_values():
    return {"hgb": 14, "hct": 42, "wbc": 6, "plt": 250, "mcv": 90, "crea": 0.9, "bun": 14, "glu": 95,
            "alt": 20, "ast": 22, "na": 140, "k": 4.2, "ca": 9.4, "alb": 4.3, "tbil": 0.6}


def test_check_all_normal():
    r = check(_normal_values(), "M")
    assert set(_normal_values()) == set(REQUIRED_CORE)
    assert r["all_normal"] and not r["abnormal"] and not r["missing_required"]


def test_check_missing_required_is_not_normal():
    v = _normal_values()
    del v["crea"]
    r = check(v, "M")
    assert not r["all_normal"] and r["missing_required"] == ["crea"]


def test_check_abnormal_and_critical():
    v = _normal_values() | {"hgb": 6.0, "ldl": 180}
    r = check(v, "F")
    assert not r["all_normal"]
    assert set(r["abnormal"]) == {"hgb", "ldl"}
    assert r["critical"] == ["hgb"]


def test_flag_frame_matches_scalar():
    df = pd.DataFrame({"sex_female": [0, 1, 1], "hgb": [12.5, 12.5, None]})
    f = flag_frame(df, ["hgb"])
    assert f["hgb"].iloc[0] == LOW
    assert f["hgb"].iloc[1] == NORMAL
    assert pd.isna(f["hgb"].iloc[2])



def test_age_specific_range_is_preferred_when_age_known():
    # BUN: genel 7-20, 60 yaş ve üstü 8-23 mg/dL
    assert get_range("bun", "M")["high"] == 20.0
    assert get_range("bun", "M", 45)["high"] == 20.0
    assert get_range("bun", "F", 60)["high"] == 23.0
    assert get_range("bun", "F", 75)["low"] == 8.0
    assert flag_value("bun", 22.0, "M", 45) == HIGH
    assert flag_value("bun", 22.0, "M", 70) == NORMAL
    # Yaş verilmezse (eğitim verisi) yalnızca genel aralık kullanılır
    assert flag_value("bun", 22.0, "M") == HIGH


def test_age_specific_rows_do_not_change_sex_specific_selection():
    assert get_range("hgb", "F", 70)["low"] == 12.0
    assert get_range("hgb", "M", 70)["low"] == 13.5
    assert check({"bun": 22.0}, "M", age=70)["flags"]["bun"] == NORMAL
