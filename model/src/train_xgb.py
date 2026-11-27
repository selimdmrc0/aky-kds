"""XGBoost çok sınıflı model eğitimi ve 5-katlı CV hiperparametre araması (v1 / v2).

Kullanım (model/ klasöründen):
    python -m src.train_xgb --version v2

Hiperparametre ve sınıf ağırlığı üssü (alpha) seçimi YALNIZCA eğitim kümesinde
(5-katlı stratified CV) yapılır; test ve doğrulama kümelerine dokunulmaz.
"""
from __future__ import annotations

import argparse
import json
import platform
import sys
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
import shap
import sklearn
import xgboost as xgb
from sklearn.model_selection import StratifiedKFold

from .config import DATASET_VERSION, RANDOM_STATE, RESULTS, artifact_dir, model_version_for
from .labels import CLASSES
from .metrics import evaluate
from .models import WeightedXGBClassifier
from .split import load_split

NON_FEATURES = {"SEQN", "label", "split"}
ALPHAS = [0.0, 0.25, 0.5, 0.75, 1.0]
CONFIGS_PER_ALPHA = 8  # toplam 40 konfigürasyon
N_SPLITS = 5


def compute_cv_score(macro_recall: float, top3: float, top1: float) -> float:
    """Genel başarıyı dengeleyen birleşik seçim ölçütü."""
    return 0.45 * macro_recall + 0.35 * top3 + 0.20 * top1


def sample_search_space(seed: int = RANDOM_STATE) -> list[dict]:
    rng = np.random.default_rng(seed)
    configs: list[dict] = []
    for alpha in ALPHAS:
        for _ in range(CONFIGS_PER_ALPHA):
            configs.append({
                "alpha": float(alpha),
                "max_depth": int(rng.choice([2, 3, 4, 5, 6])),
                "learning_rate": round(float(np.exp(rng.uniform(np.log(0.02), np.log(0.20)))), 4),
                "min_child_weight": int(rng.choice([1, 2, 3, 5, 7, 10])),
                "subsample": round(float(rng.uniform(0.60, 1.00)), 3),
                "colsample_bytree": round(float(rng.uniform(0.60, 1.00)), 3),
                "reg_lambda": round(float(np.exp(rng.uniform(np.log(0.5), np.log(10.0)))), 3),
                "reg_alpha": float(rng.choice([0.0, 0.1, 0.5, 1.0])),
                "gamma": float(rng.choice([0.0, 0.0, 0.1, 0.5])),
            })
    return configs


def run_cv_config(
    X: np.ndarray,
    y: np.ndarray,
    classes: list[str],
    cfg: dict,
    skf: StratifiedKFold,
) -> dict:
    n_classes = len(classes)
    oof = np.zeros((len(y), n_classes), dtype=float)
    best_iters: list[int] = []

    for fold_idx, (tr_idx, va_idx) in enumerate(skf.split(X, y)):
        X_tr, y_tr = X[tr_idx], y[tr_idx]
        X_va, y_va = X[va_idx], y[va_idx]
        counts = np.bincount(y_tr, minlength=n_classes).clip(min=1)
        sw = ((len(y_tr) / (n_classes * counts)) ** cfg["alpha"])[y_tr] if cfg["alpha"] > 0 else None

        clf = xgb.XGBClassifier(
            objective="multi:softprob",
            num_class=n_classes,
            tree_method="hist",
            eval_metric="mlogloss",
            n_estimators=1000,
            early_stopping_rounds=50,
            max_depth=cfg["max_depth"],
            learning_rate=cfg["learning_rate"],
            min_child_weight=cfg["min_child_weight"],
            subsample=cfg["subsample"],
            colsample_bytree=cfg["colsample_bytree"],
            reg_lambda=cfg["reg_lambda"],
            reg_alpha=cfg["reg_alpha"],
            gamma=cfg["gamma"],
            random_state=RANDOM_STATE + fold_idx,
            n_jobs=-1,
        )
        clf.fit(X_tr, y_tr, sample_weight=sw, eval_set=[(X_va, y_va)], verbose=False)
        best_iters.append(int(clf.best_iteration) + 1)
        oof[va_idx] = clf.predict_proba(X_va)

    res = evaluate(y, oof, classes)
    score = compute_cv_score(res["macro_recall"], res["top3_accuracy"], res["top1_accuracy"])
    return {
        **cfg,
        "best_n_estimators": max(20, int(round(float(np.median(best_iters))))),
        "cv_top1": res["top1_accuracy"],
        "cv_top3": res["top3_accuracy"],
        "cv_macro_recall": res["macro_recall"],
        "cv_crit_recall": res["recall_critical_mean"],
        "cv_macro_auroc": res["macro_auroc"],
        "cv_log_loss": res["log_loss"],
        "cv_ece": res["ece"],
        "cv_score": round(score, 4),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="XGBoost CV eğitimi")
    parser.add_argument("--version", default=DATASET_VERSION, choices=["v1", "v2"])
    args = parser.parse_args(argv)
    version = args.version
    art_dir = artifact_dir(version)
    model_ver = model_version_for(version)

    df = load_split(version)
    classes = [c for c in CLASSES if c in set(df["label"])]
    feats = [c for c in df.columns if c not in NON_FEATURES]
    tr = df[df["split"] == "train"]
    to_idx = {c: i for i, c in enumerate(classes)}
    X_tr = tr[feats].to_numpy(float)
    y_tr = tr["label"].map(to_idx).to_numpy(int)

    priors = np.bincount(y_tr, minlength=len(classes)) / len(y_tr)

    skf = StratifiedKFold(n_splits=N_SPLITS, shuffle=True, random_state=RANDOM_STATE)
    configs = sample_search_space(RANDOM_STATE)
    rows = []
    for i, cfg in enumerate(configs, 1):
        row = run_cv_config(X_tr, y_tr, classes, cfg, skf)
        rows.append(row)
        print(
            f"[{i:02d}/{len(configs)}] alpha={row['alpha']:<4} d={row['max_depth']} lr={row['learning_rate']:<6} "
            f"n={row['best_n_estimators']:<3} -> top1={row['cv_top1']:.3f} top3={row['cv_top3']:.3f} "
            f"mRec={row['cv_macro_recall']:.3f} auc={row['cv_macro_auroc']:.3f} score={row['cv_score']:.4f}",
            flush=True,
        )

    search_df = pd.DataFrame(rows).sort_values(
        by=["cv_score", "cv_top3", "cv_macro_recall"], ascending=[False, False, False]
    ).reset_index(drop=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    search_df.to_csv(RESULTS / f"xgb_search_{version}.csv", index=False)

    best = search_df.iloc[0].to_dict()
    best_params = {
        "n_estimators": int(best["best_n_estimators"]),
        "max_depth": int(best["max_depth"]),
        "learning_rate": float(best["learning_rate"]),
        "min_child_weight": float(best["min_child_weight"]),
        "subsample": float(best["subsample"]),
        "colsample_bytree": float(best["colsample_bytree"]),
        "reg_lambda": float(best["reg_lambda"]),
        "reg_alpha": float(best["reg_alpha"]),
        "gamma": float(best["gamma"]),
        "alpha": float(best["alpha"]),
        "n_classes": len(classes),
        "random_state": RANDOM_STATE,
    }

    raw_model = WeightedXGBClassifier(**best_params).fit(X_tr, y_tr)

    art_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {"model": raw_model, "features": feats, "classes": classes, "params": best_params},
        art_dir / "raw_model.joblib",
    )
    raw_model.get_booster().save_model(art_dir / "booster.json")

    metadata = {
        "model_version": model_ver,
        "dataset_version": version,
        "n_train": int(len(tr)),
        "features": feats,
        "classes": classes,
        "class_priors": {c: round(float(p), 6) for c, p in zip(classes, priors)},
        "selection_metric": "0.45 * macro_recall + 0.35 * top3_accuracy + 0.20 * top1_accuracy (5-fold CV on train)",
        "best_params": best_params,
        "cv_metrics": {
            "top1_accuracy": float(best["cv_top1"]),
            "top3_accuracy": float(best["cv_top3"]),
            "macro_recall": float(best["cv_macro_recall"]),
            "recall_critical_mean": float(best["cv_crit_recall"]),
            "macro_auroc": float(best["cv_macro_auroc"]),
            "log_loss": float(best["cv_log_loss"]),
            "ece": float(best["cv_ece"]),
            "cv_score": float(best["cv_score"]),
        },
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "library_versions": {
            "python": platform.python_version(),
            "xgboost": xgb.__version__,
            "shap": shap.__version__,
            "scikit_learn": sklearn.__version__,
        },
    }
    (art_dir / "metadata.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\nEn iyi CV konfigürasyonu ({version}):")
    print(json.dumps(metadata["cv_metrics"], ensure_ascii=False, indent=2))
    print("Parametreler:", json.dumps(best_params, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
