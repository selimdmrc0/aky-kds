"""Birim dönüşüm tablosu (backend'in kullandığı tek kaynak) model özellikleriyle uyumlu olmalı."""
import csv
from pathlib import Path

from service.predictor import EXPECTED_UNITS

CSV_PATH = Path(__file__).resolve().parents[1] / "src" / "unit_conversions.csv"


def _rows():
    with CSV_PATH.open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def test_standard_units_match_model():
    std = {r["code"]: r["unit"] for r in _rows() if r["note"].startswith("standart")}
    assert std == EXPECTED_UNITS


def test_one_standard_per_code_and_valid_factors():
    rows = _rows()
    codes = {r["code"] for r in rows}
    for code in codes:
        assert sum(1 for r in rows if r["code"] == code and r["note"].startswith("standart")) == 1
    for r in rows:
        assert float(r["factor"]) > 0
        float(r["offset"] or 0)
