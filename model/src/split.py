"""Hasta bazlı, stratified eğitim/doğrulama/test bölmesi.

NHANES'te her SEQN = bir kişi = bir satır olduğundan, satır bazlı bölme aynı
zamanda hasta bazlı bölmedir (aynı kişi iki kümede yer alamaz).

Kullanım: python -m src.split   →  data/processed/split_v1.csv (SEQN, split)
Bölme bir kez üretilir ve dondurulur; dosya varsa üzerine yazmaz (--force hariç).
"""
from __future__ import annotations

import sys

import pandas as pd
from sklearn.model_selection import train_test_split

from .config import DATA_PROCESSED, DATASET_VERSION, RANDOM_STATE

TRAIN, VAL, TEST = 0.70, 0.15, 0.15


def main() -> int:
    out = DATA_PROCESSED / f"split_{DATASET_VERSION}.csv"
    if out.exists() and "--force" not in sys.argv:
        print(f"{out.name} zaten var (dondurulmuş). Yeniden üretmek için --force.")
        return 0
    df = pd.read_parquet(DATA_PROCESSED / f"dataset_{DATASET_VERSION}.parquet", columns=["SEQN", "label"])
    assert df["SEQN"].is_unique
    tr, rest = train_test_split(df, test_size=VAL + TEST, stratify=df["label"], random_state=RANDOM_STATE)
    va, te = train_test_split(rest, test_size=TEST / (VAL + TEST), stratify=rest["label"], random_state=RANDOM_STATE)
    split = pd.concat([tr.assign(split="train"), va.assign(split="val"), te.assign(split="test")])
    split[["SEQN", "split"]].sort_values("SEQN").to_csv(out, index=False)
    print(pd.crosstab(split["label"], split["split"], margins=True))
    return 0


def load_split() -> pd.DataFrame:
    """Veri setini bölme bilgisiyle birlikte döndürür."""
    df = pd.read_parquet(DATA_PROCESSED / f"dataset_{DATASET_VERSION}.parquet")
    sp = pd.read_csv(DATA_PROCESSED / f"split_{DATASET_VERSION}.csv")
    return df.merge(sp, on="SEQN", how="inner", validate="one_to_one")


if __name__ == "__main__":
    sys.exit(main())
