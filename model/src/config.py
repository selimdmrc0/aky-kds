"""Proje genelinde ortak yollar ve sabitler."""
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
