"""Olasılık kalibrasyonu (sigmoid / isotonic) — v1 veya v2 destekli.

Kullanım (model/ klasöründen):
    python -m src.calibrate --version v2

Kalibratör eğitim kümesinde (5-katlı out-of-fold) sample_weight OLMADAN eğitilir
(gerçek popülasyon frekanslarını korur). `ensemble=False` ile tek bir nihai
booster korunur; bu booster `artifacts/xgb_{version}/booster.json` olarak kaydedilir.
"""
from __future__ import annotations

import argparse
import json
import sys

import joblib
from sklearn.calibration import CalibratedClassifierCV
from sklearn.model_selection import StratifiedKFold

from .config import DATASET_VERSION, RANDOM_STATE, artifact_dir
from .metrics import evaluate
from .models import WeightedXGBClassifier
from .split import load_split


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Olasılık kalibrasyonu")
    parser.add_argument("--version", default=DATASET_VERSION, choices=["v1", "v2"])
    args = parser.parse_args(argv)
    version = args.version
    art_dir = artifact_dir(version)

    raw_bundle = joblib.load(art_dir / "raw_model.joblib")
    meta_path = art_dir / "metadata.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    raw_model: WeightedXGBClassifier = raw_bundle["model"]
    feats: list[str] = raw_bundle["features"]
    classes: list[str] = raw_bundle["classes"]
    best_params: dict = raw_bundle["params"]

    df = load_split(version)
    tr, va = df[df["split"] == "train"], df[df["split"] == "val"]
    to_idx = {c: i for i, c in enumerate(classes)}
    X_tr, y_tr = tr[feats].to_numpy(float), tr["label"].map(to_idx).to_numpy(int)
    X_va, y_va = va[feats].to_numpy(float), va["label"].map(to_idx).to_numpy(int)

    raw_val = evaluate(y_va, raw_model.predict_proba(X_va), classes)
    comparison = {
        "uncalibrated": {
            "log_loss": raw_val["log_loss"],
            "ece": raw_val["ece"],
            "top1_accuracy": raw_val["top1_accuracy"],
            "top3_accuracy": raw_val["top3_accuracy"],
            "macro_recall": raw_val["macro_recall"],
            "macro_auroc": raw_val["macro_auroc"],
        }
    }

    candidates: dict[str, tuple[CalibratedClassifierCV, dict]] = {}
    for method in ("sigmoid", "isotonic"):
        skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
        cal = CalibratedClassifierCV(
            estimator=WeightedXGBClassifier(**best_params),
            method=method,
            cv=skf,
            ensemble=False,
        )
        # ÖNEMLİ: sample_weight VERİLMEZ; kalibratör gerçek sınıf frekanslarını öğrenir
        cal.fit(X_tr, y_tr)
        val_res = evaluate(y_va, cal.predict_proba(X_va), classes)
        candidates[method] = (cal, val_res)
        comparison[method] = {
            "log_loss": val_res["log_loss"],
            "ece": val_res["ece"],
            "top1_accuracy": val_res["top1_accuracy"],
            "top3_accuracy": val_res["top3_accuracy"],
            "macro_recall": val_res["macro_recall"],
            "macro_auroc": val_res["macro_auroc"],
        }
        print(
            f"[{method:<8}] val log_loss={val_res['log_loss']:.4f} ece={val_res['ece']:.4f} "
            f"top1={val_res['top1_accuracy']:.4f} top3={val_res['top3_accuracy']:.4f} "
            f"mRec={val_res['macro_recall']:.4f} auc={val_res['macro_auroc']:.4f}"
        )

    best_method = min(
        candidates.keys(),
        key=lambda m: (candidates[m][1]["log_loss"], candidates[m][1]["ece"]),
    )
    best_cal, best_val = candidates[best_method]

    final_est: WeightedXGBClassifier = best_cal.calibrated_classifiers_[0].estimator
    final_est.get_booster().save_model(art_dir / "booster.json")

    joblib.dump(
        {
            "model": best_cal,
            "features": feats,
            "classes": classes,
            "calibration_method": best_method,
        },
        art_dir / "model.joblib",
    )

    meta["calibration_method"] = best_method
    meta["calibration_comparison_val"] = comparison
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\nSeçilen kalibrasyon yöntemi ({version}): {best_method} (log_loss={best_val['log_loss']:.4f}, ece={best_val['ece']:.4f})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
