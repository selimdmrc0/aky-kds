"""Lojistik regresyon baseline (Rapor §6.2).

Kullanım: python -m src.train_baseline
Sonuçlar YALNIZCA doğrulama kümesinde raporlanır; test kümesine dokunulmaz.

Ayrıca Hafta 7 planındaki iki karar noktası için ablasyon karşılaştırmalarını
hesaplar ve `docs/results/baseline_v1.json` içine kaydeder:
  1) Açlık örneği tahlili: LDL hariç (varsayılan, eksiklik >%50) vs LDL + eksiklik göstergesi dahil
  2) Çoklu tanı kuralı: Kural 3 öncelik sırası (varsayılan) vs yalnızca tek-tanılılar (n_pos == 1)

Çıktılar:
    artifacts/baseline_lr_v1.joblib
    docs/results/baseline_v1.json
    docs/figures/baseline_confusion_v1.png
"""
from __future__ import annotations

import json
import sys

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import FunctionTransformer, StandardScaler

from .config import ARTIFACTS, DATA_PROCESSED, DATA_RAW, DATASET_VERSION, FIGURES, RANDOM_STATE, RESULTS
from .labels import CLASS_NAMES_TR, CLASSES
from .metrics import evaluate, reference_baselines
from .split import load_split

C_GRID = [0.01, 0.03, 0.1, 0.3, 1.0, 3.0]
# Sağa çarpık tahliller log dönüşümüyle doğrusal modele daha uygun hale getirilir
LOG_FEATURES = ["alt", "ast", "alp", "ggt", "ldh", "ck", "tbil", "crea", "bun", "glu", "tg", "wbc",
                "neu_abs", "lym_abs", "mono_abs", "eos_abs", "baso_abs", "eos_pct", "baso_pct", "iron"]
NON_FEATURES = {"SEQN", "label", "split"}


def _log_transform(X: np.ndarray, log_idx: list[int] | None = None) -> np.ndarray:
    X = X.copy()
    if log_idx:
        X[:, log_idx] = np.log1p(np.clip(X[:, log_idx], 0, None))
    return X


def make_model(feature_names: list[str], C: float):
    log_idx = [i for i, f in enumerate(feature_names) if f in LOG_FEATURES]
    return make_pipeline(
        FunctionTransformer(_log_transform, kw_args={"log_idx": log_idx}),
        SimpleImputer(strategy="median", add_indicator=True),
        StandardScaler(),
        LogisticRegression(C=C, class_weight="balanced", max_iter=5000, random_state=RANDOM_STATE),
    )


def plot_confusion(cm: np.ndarray, classes: list[str], path, title: str) -> None:
    cmn = cm / cm.sum(axis=1, keepdims=True).clip(min=1)
    names = [CLASS_NAMES_TR[c] for c in classes]
    fig, ax = plt.subplots(figsize=(8, 6.5))
    im = ax.imshow(cmn, cmap="Blues", vmin=0, vmax=1)
    ax.set_xticks(range(len(names)), names, rotation=40, ha="right")
    ax.set_yticks(range(len(names)), names)
    for i in range(len(names)):
        for j in range(len(names)):
            ax.text(j, i, f"{cmn[i, j]:.2f}\n({cm[i, j]})", ha="center", va="center", fontsize=7,
                    color="white" if cmn[i, j] > 0.5 else "black")
    ax.set_xlabel("Tahmin")
    ax.set_ylabel("Gerçek")
    ax.set_title(title)
    fig.colorbar(im, ax=ax, fraction=0.046)
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)


def _best_over_grid(tr: pd.DataFrame, va: pd.DataFrame, feats: list[str], classes: list[str]) -> tuple[float, list[dict], dict, object]:
    to_idx = {c: i for i, c in enumerate(classes)}
    Xtr, ytr = tr[feats].to_numpy(float), tr["label"].map(to_idx).to_numpy()
    Xva, yva = va[feats].to_numpy(float), va["label"].map(to_idx).to_numpy()
    grid = []
    for C in C_GRID:
        m = make_model(feats, C).fit(Xtr, ytr)
        res = evaluate(yva, m.predict_proba(Xva), classes)
        grid.append({"C": C, "top1": res["top1_accuracy"], "top3": res["top3_accuracy"], "macro_recall": res["macro_recall"]})
    best_C = max(grid, key=lambda g: (g["macro_recall"], g["top3"]))["C"]
    model = make_model(feats, best_C).fit(Xtr, ytr)
    val_res = evaluate(yva, model.predict_proba(Xva), classes)
    return best_C, grid, val_res, model


def main() -> int:
    df = load_split()
    classes = [c for c in CLASSES if c in set(df["label"])]
    feats = [c for c in df.columns if c not in NON_FEATURES]
    tr, va = df[df["split"] == "train"], df[df["split"] == "val"]
    to_idx = {c: i for i, c in enumerate(classes)}
    ytr = tr["label"].map(to_idx).to_numpy()
    yva = va["label"].map(to_idx).to_numpy()

    best_C, grid, val_res, model = _best_over_grid(tr, va, feats, classes)
    for g in grid:
        print(f"C={g['C']:<5} top1={g['top1']:.3f} top3={g['top3']:.3f} macroRecall={g['macro_recall']:.3f}")

    # ── Ablasyon 1: Açlık örneği tahlili (LDL + eksiklik göstergesi dahil) ──
    trig = pd.read_sas(DATA_RAW / "P_TRIGLY.xpt", format="xport")[["SEQN", "LBDLDL"]].rename(columns={"LBDLDL": "ldl"})
    trig["SEQN"] = trig["SEQN"].astype(int)
    df_ldl = df.merge(trig, on="SEQN", how="left")
    feats_ldl = feats + ["ldl"]
    c_ldl, _, res_ldl, _ = _best_over_grid(df_ldl[df_ldl["split"] == "train"], df_ldl[df_ldl["split"] == "val"], feats_ldl, classes)

    # ── Ablasyon 2: Yalnızca tek-tanılılar (n_pos <= 1, Kural 3 öncelik sırası olmadan) ──
    cond = pd.read_parquet(DATA_PROCESSED / f"conditions_{DATASET_VERSION}.parquet")[["SEQN", "n_pos"]]
    df_single = df.merge(cond, on="SEQN", how="inner")
    df_single = df_single[df_single["n_pos"] <= 1]
    c_single, _, res_single, _ = _best_over_grid(
        df_single[df_single["split"] == "train"], df_single[df_single["split"] == "val"], feats, classes
    )

    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    FIGURES.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, "features": feats, "classes": classes}, ARTIFACTS / f"baseline_lr_{DATASET_VERSION}.joblib")
    plot_confusion(np.array(val_res["confusion_matrix"]), classes, FIGURES / f"baseline_confusion_{DATASET_VERSION}.png",
                   f"Lojistik regresyon — doğrulama (C={best_C})")

    out = {
        "model": "LogisticRegression (multinomial, class_weight=balanced, median imputation + eksiklik göstergesi, log1p, standardizasyon)",
        "dataset": DATASET_VERSION,
        "n_train": int(len(tr)),
        "n_val": int(len(va)),
        "n_features": len(feats),
        "features": feats,
        "classes": classes,
        "selection_metric": "macro_recall (doğrulama)",
        "grid": grid,
        "best_C": best_C,
        "validation": val_res,
        "reference_baselines_validation": reference_baselines(ytr, yva, len(classes)),
        "ablations": {
            "with_fasting_ldl": {
                "description": "LDL (P_TRIGLY, %52.4 eksik) + SimpleImputer(add_indicator=True) ile tutulduğunda",
                "best_C": c_ldl,
                "top1_accuracy": res_ldl["top1_accuracy"],
                "top3_accuracy": res_ldl["top3_accuracy"],
                "macro_recall": res_ldl["macro_recall"],
                "recall_critical_mean": res_ldl["recall_critical_mean"],
                "recall_by_class": res_ldl["recall_by_class"],
            },
            "single_diagnosis_only": {
                "description": "Çoklu tanılılar (n_pos > 1) çıkarıldığında (N=4179, doğrulamada Nefroloji n=5)",
                "n_train": int((df_single["split"] == "train").sum()),
                "n_val": int((df_single["split"] == "val").sum()),
                "best_C": c_single,
                "top1_accuracy": res_single["top1_accuracy"],
                "top3_accuracy": res_single["top3_accuracy"],
                "macro_recall": res_single["macro_recall"],
                "recall_critical_mean": res_single["recall_critical_mean"],
                "recall_by_class": res_single["recall_by_class"],
            },
        },
    }
    (RESULTS / f"baseline_{DATASET_VERSION}.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\nEn iyi C={best_C} (Ana model: öncelik sırası + LDL hariç)")
    print(json.dumps({k: val_res[k] for k in ["top1_accuracy", "top3_accuracy", "macro_recall", "recall_critical_mean", "recall_by_class"]},
                     ensure_ascii=False, indent=2))
    print("\nAblasyon — LDL dahil:", {k: out["ablations"]["with_fasting_ldl"][k] for k in ["top1_accuracy", "top3_accuracy", "macro_recall", "recall_critical_mean"]})
    print("Ablasyon — Yalnızca tek-tanı:", {k: out["ablations"]["single_diagnosis_only"][k] for k in ["top1_accuracy", "top3_accuracy", "macro_recall", "recall_critical_mean"]})
    return 0


if __name__ == "__main__":
    sys.exit(main())
