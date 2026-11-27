"""Proje genelinde ortak yollar, NHANES döngüleri ve sabitler."""
from __future__ import annotations

from pathlib import Path

MODEL_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = MODEL_DIR.parent
DATA_RAW = MODEL_DIR / "data" / "raw"
DATA_PROCESSED = MODEL_DIR / "data" / "processed"
ARTIFACTS = MODEL_DIR / "artifacts"
DOCS = REPO_DIR / "docs"
FIGURES = DOCS / "figures"
RESULTS = DOCS / "results"

RANDOM_STATE = 42
DATASET_VERSION = "v1"

# Çakışmayan NHANES döngüleri (2017–2018 *_J hariç: P_* zaten 2017–2018'i içerir)
NHANES_CYCLES: dict[str, dict[str, str]] = {
    "2013-2014": {"year": "2013", "prefix": "", "suffix": "_H", "alt_dir": "2013-2014"},
    "2015-2016": {"year": "2015", "prefix": "", "suffix": "_I", "alt_dir": "2015-2016"},
    "2017-2020": {"year": "2017", "prefix": "P_", "suffix": "", "alt_dir": "2017-2018"},
    "2021-2023": {"year": "2021", "prefix": "", "suffix": "_L", "alt_dir": "2021-2022"},
}
DEFAULT_CYCLES_V1 = ["2017-2020"]
DEFAULT_CYCLES_V2 = ["2013-2014", "2015-2016", "2017-2020", "2021-2023"]
CYCLE_BASES = ["DEMO", "MCQ", "DIQ", "KIQ_U", "CBC", "BIOPRO", "GHB", "TCHOL", "HDL"]


def cycle_filename(cycle: str, base: str) -> str:
    """Döngü ve temel dosya adından CDC XPT dosya adını üretir."""
    spec = NHANES_CYCLES[cycle]
    return f"{spec['prefix']}{base}{spec['suffix']}"


def artifact_dir(version: str = DATASET_VERSION) -> Path:
    return ARTIFACTS / f"xgb_{version}"


def model_version_for(version: str = DATASET_VERSION) -> str:
    return f"xgb-nhanes-{version}.0"
