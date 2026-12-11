import numpy as np

from src.reasoning import DISCLAIMER, build_explanations


def test_low_and_critical_hemoglobin():
    feats = ["hgb", "mcv", "age"]
    vals = {"hgb": 9.8, "mcv": 71.0, "age": 54.0}
    shap = np.array([1.42, 0.55, 0.12])
    out = build_explanations(feats, vals, shap, "HEMATOLOGY", "F")
    assert len(out) == 3
    assert out[0]["feature"] == "hgb" and out[0]["rank"] == 1
    assert "referans aralığının altında" in out[0]["text"]
    assert "9,8 g/dL" in out[0]["text"]
    assert "12–16" in out[0]["text"]
    assert out[0]["text"].endswith("Bu değer Hematoloji önerisini en çok destekleyen etkendir.")
    assert "en çok destekleyen ikinci etkendir" in out[1]["text"]

    crit = build_explanations(["hgb"], {"hgb": 6.0}, np.array([2.0]), "HEMATOLOGY", "F")
    assert "kritik düzeyde altında" in crit[0]["text"]


def test_normal_hba1c_and_non_lab_templates():
    feats = ["hba1c", "age", "sex_female", "n_abnormal"]
    vals = {"hba1c": 5.4, "age": 64.0, "sex_female": 1.0, "n_abnormal": 5.0}
    shap = np.array([0.8, 0.5, 0.3, 0.2])
    out = build_explanations(feats, vals, shap, "ENDOCRINOLOGY", "F", top_k=4)
    assert "referans aralığında" in out[0]["text"] and "5,4 %" in out[0]["text"]
    assert out[1]["text"] == "Hasta yaşı (64), Endokrinoloji önerisini en çok destekleyen ikinci etkendir."
    assert out[2]["text"].startswith("Hastanın kadın olması,")
    assert "Referans aralığı dışındaki tahlil sayısı (5)" in out[3]["text"]


def test_measured_flags_and_non_positive_shap_excluded():
    feats = ["cbc_measured", "hgb", "crea", "glu"]
    vals = {"cbc_measured": 1.0, "hgb": 10.5, "crea": 0.9, "glu": None}
    # cbc_measured en yüksek SHAP'a sahip olsa da dışlanmalı; crea <= 0 dışlanmalı; glu NaN/None dışlanmalı
    shap = np.array([3.5, 0.9, -0.4, 1.2])
    out = build_explanations(feats, vals, shap, "HEMATOLOGY", "F")
    assert [x["feature"] for x in out] == ["hgb"]
    assert "nedensellik kanıtlamaz" in DISCLAIMER


def test_no_referral_phrasing():
    feats = ["glu", "age"]
    vals = {"glu": 90.0, "age": 33.0}
    out = build_explanations(feats, vals, np.array([0.056, 0.039]), "NO_REFERRAL", "M")
    assert out[0]["text"] == (
        "Glukoz (açlık şartsız) referans aralığında (90 mg/dL; referans 70–140). "
        "Bu değer “sevk gerekmiyor” sonucunu en çok destekleyen etkendir."
    )
    assert out[1]["text"] == "Hasta yaşı (33), “sevk gerekmiyor” sonucunu en çok destekleyen ikinci etkendir."
    for item in out:
        assert "ancak" not in item["text"] and "Sevk gerekmiyor önerisi" not in item["text"]
