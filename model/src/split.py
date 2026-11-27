"""Hasta bazlı, stratified eğitim/doğrulama/test bölmesi (v1 veya v1-kilitli v2).

NHANES'te her SEQN = bir kişi = bir satır olduğundan, satır bazlı bölme aynı
zamanda hasta bazlı bölmedir (aynı kişi iki kümede yer alamaz).

Kullanım:
    python -m src.split --version v1
    python -m src.split --version v2

v2 oluşturulduğunda split_v1.csv içindeki tüm SEQN'ler birebir eski bölmelerine
kilitlenir; yalnızca yeni döngülerden gelen kişiler stratified %70/%15/%15 bölünür.
"""
from __future__ import annotations

import argparse
import sys

import pandas as pd
from sklearn.model_selection import train_test_split

from .config import DATA_PROCESSED, DATASET_VERSION, RANDOM_STATE

TRAIN, VAL, TEST = 0.70, 0.15, 0.15


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Hasta bazlı veri bölme")
    parser.add_argument("--version", default=DATASET_VERSION, choices=["v1", "v2"])
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)

    version = args.version
    out = DATA_PROCESSED / f"split_{version}.csv"
    if out.exists() and not args.force:
        print(f"{out.name} zaten var (dondurulmuş). Yeniden üretmek için --force.")
        return 0

    df = pd.read_parquet(DATA_PROCESSED / f"dataset_{version}.parquet", columns=["SEQN", "label"])
    assert df["SEQN"].is_unique

    if version == "v1":
        tr, rest = train_test_split(df, test_size=VAL + TEST, stratify=df["label"], random_state=RANDOM_STATE)
        va, te = train_test_split(rest, test_size=TEST / (VAL + TEST), stratify=rest["label"], random_state=RANDOM_STATE)
        split = pd.concat([tr.assign(split="train"), va.assign(split="val"), te.assign(split="test")])
    else:
        sp_v1 = pd.read_csv(DATA_PROCESSED / "split_v1.csv")
        v1_map = dict(zip(sp_v1["SEQN"].astype(int), sp_v1["split"]))
        in_v1 = df["SEQN"].isin(v1_map)

        locked = df[in_v1].copy()
        locked["split"] = locked["SEQN"].map(v1_map)
        assert len(locked) == len(sp_v1), f"v1 SEQN sayısı uyuşmuyor: {len(locked)} vs {len(sp_v1)}"

        new_rows = df[~in_v1].copy()
        tr, rest = train_test_split(new_rows, test_size=VAL + TEST, stratify=new_rows["label"], random_state=RANDOM_STATE)
        va, te = train_test_split(rest, test_size=TEST / (VAL + TEST), stratify=rest["label"], random_state=RANDOM_STATE)
        split = pd.concat([locked, tr.assign(split="train"), va.assign(split="val"), te.assign(split="test")])

        # Doğrulama: v1 bölmeleri birebir korunmuş olmalı
        merged_check = split[split["SEQN"].isin(v1_map)].merge(sp_v1, on="SEQN", suffixes=("_v2", "_v1"))
        assert (merged_check["split_v2"] == merged_check["split_v1"]).all(), "v1 bölme kilidi bozuldu!"

    split[["SEQN", "split"]].sort_values("SEQN").to_csv(out, index=False)
    print(pd.crosstab(split["label"], split["split"], margins=True))
    return 0


def load_split(version: str = DATASET_VERSION) -> pd.DataFrame:
    """Veri setini bölme bilgisiyle birlikte döndürür."""
    df = pd.read_parquet(DATA_PROCESSED / f"dataset_{version}.parquet")
    sp = pd.read_csv(DATA_PROCESSED / f"split_{version}.csv")
    return df.merge(sp, on="SEQN", how="inner", validate="one_to_one")


if __name__ == "__main__":
    sys.exit(main())
