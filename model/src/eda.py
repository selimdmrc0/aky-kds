"""Keşifsel analiz grafikleri (Hafta 7).

Kullanım: python -m src.eda  →  docs/figures/eda_*.png
Etkileşimli inceleme için: notebooks/01_eda.ipynb (aynı fonksiyonları çağırır).
Grafikler eğitim + doğrulama kümesinden üretilir; test kümesi dışarıda tutulur.
"""
from __future__ import annotations

import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from .config import DATA_PROCESSED, DATASET_VERSION, FIGURES
from .features import FEATURE_BY_CODE
from .labels import CLASS_NAMES_TR, CLASSES
from .reference import ABNORMAL_FLAGS
from .split import load_split

KEY_LABS = ["hgb", "mcv", "hba1c", "glu", "egfr", "crea", "alt", "ggt", "tchol", "hdl", "eos_abs", "alb"]


def _names(classes):
    return [CLASS_NAMES_TR[c] for c in classes]


def class_distribution(df: pd.DataFrame, ax=None):
    counts = df["label"].value_counts().reindex(CLASSES).dropna()
    ax = ax or plt.subplots(figsize=(8, 4))[1]
    bars = ax.barh(_names(counts.index), counts.values, color="#4C72B0")
    for b, v in zip(bars, counts.values):
        ax.text(b.get_width(), b.get_y() + b.get_height() / 2, f" {int(v)} ({v / counts.sum():.1%})", va="center", fontsize=8)
    ax.invert_yaxis()
    ax.set_title("Sınıf dağılımı (eğitim + doğrulama)")
    ax.set_xlabel("Kişi sayısı")
    return ax


def demographics(df: pd.DataFrame):
    fig, axes = plt.subplots(1, 2, figsize=(12, 4))
    classes = [c for c in CLASSES if c in set(df["label"])]
    data = [df.loc[df["label"] == c, "age"] for c in classes]
    axes[0].boxplot(data, tick_labels=_names(classes), orientation="horizontal")
    axes[0].set_title("Yaş dağılımı")
    fem = df.groupby("label")["sex_female"].mean().reindex(classes) * 100
    axes[1].barh(_names(classes), fem.values, color="#DD8452")
    axes[1].axvline(50, color="gray", ls="--", lw=0.8)
    axes[1].set_title("Kadın oranı (%)")
    for ax in axes:
        ax.invert_yaxis()
    fig.tight_layout()
    return fig


def missingness(df: pd.DataFrame, lab_codes: list[str]):
    miss = df[lab_codes].isna().mean().sort_values(ascending=False) * 100
    fig, ax = plt.subplots(figsize=(12, 4))
    ax.bar(miss.index, miss.values, color="#55A868")
    ax.set_ylabel("Eksik (%)")
    ax.set_title("Tahlil bazında eksik veri oranı")
    ax.tick_params(axis="x", rotation=90, labelsize=7)
    fig.tight_layout()
    return fig


def key_lab_boxplots(df: pd.DataFrame):
    classes = [c for c in CLASSES if c in set(df["label"])]
    labs = [c for c in KEY_LABS if c in df.columns]
    ncol = 4
    fig, axes = plt.subplots(int(np.ceil(len(labs) / ncol)), ncol, figsize=(16, 3.2 * np.ceil(len(labs) / ncol)))
    for ax, code in zip(axes.flat, labs):
        data = [df.loc[df["label"] == c, code].dropna() for c in classes]
        ax.boxplot(data, tick_labels=[c[:5] for c in classes], showfliers=False)
        name = FEATURE_BY_CODE[code].name_tr if code in FEATURE_BY_CODE else "eGFR"
        unit = FEATURE_BY_CODE[code].unit if code in FEATURE_BY_CODE else "mL/dk/1.73m2"
        ax.set_title(f"{name} ({unit})", fontsize=9)
        ax.tick_params(axis="x", rotation=45, labelsize=7)
    for ax in list(axes.flat)[len(labs):]:
        ax.axis("off")
    fig.suptitle("Sınıflara göre anahtar tahliller (aykırı değerler gizli)")
    fig.tight_layout()
    return fig


def correlation(df: pd.DataFrame, lab_codes: list[str]):
    corr = df[lab_codes].corr(method="spearman")
    fig, ax = plt.subplots(figsize=(13, 11))
    im = ax.imshow(corr, cmap="RdBu_r", vmin=-1, vmax=1)
    ax.set_xticks(range(len(lab_codes)), lab_codes, rotation=90, fontsize=7)
    ax.set_yticks(range(len(lab_codes)), lab_codes, fontsize=7)
    fig.colorbar(im, ax=ax, fraction=0.046)
    ax.set_title("Tahliller arası Spearman korelasyonu")
    fig.tight_layout()
    return fig


def abnormal_rate_table(df: pd.DataFrame, flags: pd.DataFrame) -> pd.DataFrame:
    """Sınıf × tahlil: referans aralığı dışı oranı (%)."""
    f = flags.set_index("SEQN").loc[df["SEQN"]]
    abn = f.isin(list(ABNORMAL_FLAGS)).astype(float).where(f.notna())
    abn["label"] = df["label"].to_numpy()
    return (abn.groupby("label").mean() * 100).reindex([c for c in CLASSES if c in set(df["label"])]).round(1)


def abnormal_heatmap(table: pd.DataFrame):
    cols = [c for c in KEY_LABS if c in table.columns]
    t = table[cols].astype(float)
    fig, ax = plt.subplots(figsize=(11, 4.5))
    im = ax.imshow(t.values, cmap="OrRd", vmin=0, vmax=max(50, float(np.nanmax(t.values))))
    ax.set_xticks(range(len(cols)), cols)
    ax.set_yticks(range(len(t)), _names(t.index))
    for i in range(t.shape[0]):
        for j in range(t.shape[1]):
            ax.text(j, i, f"{t.values[i, j]:.0f}", ha="center", va="center", fontsize=8)
    fig.colorbar(im, ax=ax, fraction=0.03, label="% referans dışı")
    ax.set_title("Sınıflara göre referans aralığı dışı değer oranı (%)")
    fig.tight_layout()
    return fig


def main() -> int:
    FIGURES.mkdir(parents=True, exist_ok=True)
    df = load_split()
    df = df[df["split"] != "test"]
    flags = pd.read_parquet(DATA_PROCESSED / f"flags_{DATASET_VERSION}.parquet")
    lab_codes = [c for c in flags.columns if c != "SEQN"]

    fig, ax = plt.subplots(figsize=(8, 4))
    class_distribution(df, ax)
    fig.tight_layout()
    fig.savefig(FIGURES / "eda_class_distribution.png", dpi=150)
    demographics(df).savefig(FIGURES / "eda_demographics.png", dpi=150)
    missingness(df, lab_codes).savefig(FIGURES / "eda_missingness.png", dpi=150)
    key_lab_boxplots(df).savefig(FIGURES / "eda_key_labs.png", dpi=150)
    correlation(df, lab_codes).savefig(FIGURES / "eda_correlation.png", dpi=150)
    table = abnormal_rate_table(df, flags)
    table.to_csv(FIGURES.parent / "results" / "abnormal_rate_by_class_v1.csv")
    abnormal_heatmap(table).savefig(FIGURES / "eda_abnormal_rate.png", dpi=150)
    plt.close("all")
    print("Grafikler:", sorted(p.name for p in FIGURES.glob("eda_*.png")))
    print(table[[c for c in KEY_LABS if c in table.columns]].to_string())
    return 0


if __name__ == "__main__":
    sys.exit(main())
