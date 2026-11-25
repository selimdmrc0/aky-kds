"""Tahlil özellikleri — TEK KAYNAK.

Kod (`code`) model servisi sözleşmesindeki (docs/model-servisi-sozlesmesi.md) ve
backend `lab_tests.code` alanındaki adla aynıdır. Birimler konvansiyoneldir
(g/dL, mg/dL) — Türkiye laboratuvar raporlarıyla uyumlu olması için SI sütunları
kullanılmaz.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Feature:
    code: str
    nhanes_var: str
    file: str
    name_tr: str
    unit: str


FEATURES: list[Feature] = [
    # ── Tam kan sayımı (P_CBC) ──
    Feature("wbc", "LBXWBCSI", "P_CBC", "Lökosit (WBC)", "10^3/uL"),
    Feature("lym_pct", "LBXLYPCT", "P_CBC", "Lenfosit %", "%"),
    Feature("mono_pct", "LBXMOPCT", "P_CBC", "Monosit %", "%"),
    Feature("neu_pct", "LBXNEPCT", "P_CBC", "Nötrofil %", "%"),
    Feature("eos_pct", "LBXEOPCT", "P_CBC", "Eozinofil %", "%"),
    Feature("baso_pct", "LBXBAPCT", "P_CBC", "Bazofil %", "%"),
    Feature("lym_abs", "LBDLYMNO", "P_CBC", "Lenfosit #", "10^3/uL"),
    Feature("mono_abs", "LBDMONO", "P_CBC", "Monosit #", "10^3/uL"),
    Feature("neu_abs", "LBDNENO", "P_CBC", "Nötrofil #", "10^3/uL"),
    Feature("eos_abs", "LBDEONO", "P_CBC", "Eozinofil #", "10^3/uL"),
    Feature("baso_abs", "LBDBANO", "P_CBC", "Bazofil #", "10^3/uL"),
    Feature("rbc", "LBXRBCSI", "P_CBC", "Eritrosit (RBC)", "10^6/uL"),
    Feature("hgb", "LBXHGB", "P_CBC", "Hemoglobin", "g/dL"),
    Feature("hct", "LBXHCT", "P_CBC", "Hematokrit", "%"),
    Feature("mcv", "LBXMCVSI", "P_CBC", "MCV", "fL"),
    Feature("mch", "LBXMCHSI", "P_CBC", "MCH", "pg"),
    Feature("mchc", "LBXMC", "P_CBC", "MCHC", "g/dL"),
    Feature("rdw", "LBXRDW", "P_CBC", "RDW", "%"),
    Feature("plt", "LBXPLTSI", "P_CBC", "Trombosit", "10^3/uL"),
    Feature("mpv", "LBXMPSI", "P_CBC", "MPV", "fL"),
    # ── Biyokimya (P_BIOPRO) ──
    Feature("alt", "LBXSATSI", "P_BIOPRO", "ALT", "U/L"),
    Feature("ast", "LBXSASSI", "P_BIOPRO", "AST", "U/L"),
    Feature("alp", "LBXSAPSI", "P_BIOPRO", "ALP", "U/L"),
    Feature("ggt", "LBXSGTSI", "P_BIOPRO", "GGT", "U/L"),
    Feature("ldh", "LBXSLDSI", "P_BIOPRO", "LDH", "U/L"),
    Feature("ck", "LBXSCK", "P_BIOPRO", "Kreatin kinaz (CK)", "U/L"),
    Feature("tbil", "LBXSTB", "P_BIOPRO", "Total bilirubin", "mg/dL"),
    Feature("alb", "LBXSAL", "P_BIOPRO", "Albümin", "g/dL"),
    Feature("glob", "LBXSGB", "P_BIOPRO", "Globulin", "g/dL"),
    Feature("tp", "LBXSTP", "P_BIOPRO", "Total protein", "g/dL"),
    Feature("bun", "LBXSBU", "P_BIOPRO", "Kan üre azotu (BUN)", "mg/dL"),
    Feature("crea", "LBXSCR", "P_BIOPRO", "Kreatinin", "mg/dL"),
    Feature("ua", "LBXSUA", "P_BIOPRO", "Ürik asit", "mg/dL"),
    Feature("glu", "LBXSGL", "P_BIOPRO", "Glukoz (açlık şartsız)", "mg/dL"),
    Feature("tg", "LBXSTR", "P_BIOPRO", "Trigliserit (açlık şartsız)", "mg/dL"),
    Feature("na", "LBXSNASI", "P_BIOPRO", "Sodyum", "mmol/L"),
    Feature("k", "LBXSKSI", "P_BIOPRO", "Potasyum", "mmol/L"),
    Feature("cl", "LBXSCLSI", "P_BIOPRO", "Klorür", "mmol/L"),
    Feature("hco3", "LBXSC3SI", "P_BIOPRO", "Bikarbonat", "mmol/L"),
    Feature("ca", "LBXSCA", "P_BIOPRO", "Kalsiyum", "mg/dL"),
    Feature("phos", "LBXSPH", "P_BIOPRO", "Fosfor", "mg/dL"),
    Feature("iron", "LBXSIR", "P_BIOPRO", "Demir", "ug/dL"),
    Feature("osm", "LBXSOSSI", "P_BIOPRO", "Osmolalite", "mOsm/kg"),
    # ── Diğer paneller ──
    Feature("hba1c", "LBXGH", "P_GHB", "HbA1c", "%"),
    Feature("tchol", "LBXTC", "P_TCHOL", "Total kolesterol", "mg/dL"),
    Feature("hdl", "LBDHDD", "P_HDL", "HDL kolesterol", "mg/dL"),
    # Yalnızca açlık alt örneği → yüksek eksiklik; build_dataset eksiklik kuralı ile elenebilir
    Feature("ldl", "LBDLDL", "P_TRIGLY", "LDL kolesterol (Friedewald)", "mg/dL"),
]

# Türetilmiş özellikler (build_dataset.py içinde hesaplanır)
DERIVED = {
    "egfr": ("eGFR (CKD-EPI 2021)", "mL/dk/1.73m2"),
}

DEMOGRAPHIC = ["age", "sex_female"]

LAB_FILES = sorted({f.file for f in FEATURES})
LABEL_FILES = ["P_DEMO", "P_MCQ", "P_DIQ", "P_KIQ_U"]
ALL_FILES = LABEL_FILES + LAB_FILES

FEATURE_BY_CODE = {f.code: f for f in FEATURES}
