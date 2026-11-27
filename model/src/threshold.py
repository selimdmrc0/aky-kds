"""Manuel inceleme eşiği analizi (v1 / v2 — Rapor §6.5).

Kullanım (model/ klasöründen):
    python -m src.threshold --version v2
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile

os.environ.setdefault("MPLCONFIGDIR", tempfile.gettempdir())

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from .config import DATA_PROCESSED, DATASET_VERSION, FIGURES, RESULTS, artifact_dir
from .metrics import apply_prior_adjustment, coverage_error_curve, critical_lift_alerts
from .reference import summarize_flags
from .split import load_split

THRESHOLDS = [round(0.30 + 0.05 * i, 2) for i in range(14)]
TARGET_MAX_ERROR = 0.20
MIN_AUTO_CASES = 10
REPORT_INITIAL_THRESHOLD = 0.75


def pick_threshold(curve: list[dict], max_error: float = TARGET_MAX_ERROR, min_cases: int = MIN_AUTO_CASES) -> tuple[float, bool]:
    eligible = [r for r in curve if r["n_auto"] >= min_cases and r["top1_error_auto"] is not None]
    meeting = [r for r in eligible if r["top1_error_auto"] <= max_error]
    if meeting:
        chosen = min(meeting, key=lambda r: r["threshold"])
        return float(chosen["threshold"]), True
    if eligible:
        chosen = min(eligible, key=lambda r: (r["top1_error_auto"], -r["n_auto"]))
        return float(chosen["threshold"]), False
    return REPORT_INITIAL_THRESHOLD, False


def plot_curves(curve_conf: list[dict], curve_strict: list[dict], selected_t: float, version: str, out_path) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(13, 4.8), sharey=True)
    panels = [
        (axes[0], curve_conf, "Yalnızca güven eşiği (top1_prob ≥ t)"),
        (axes[1], curve_strict, "Tam servis kuralı (eşik + normal + kritik/lift yok)"),
    ]
    for ax, curve, title in panels:
        ts = [r["threshold"] for r in curve]
        cov = [r["coverage"] * 100 for r in curve]
        err1 = [r["top1_error_auto"] * 100 if r["top1_error_auto"] is not None else np.nan for r in curve]
        err3 = [r["top3_error_auto"] * 100 if r["top3_error_auto"] is not None else np.nan for r in curve]

        ax.plot(ts, cov, marker="o", lw=2, label="Otomatik öneri oranı (%)")
        ax.plot(ts, err1, marker="s", lw=2, label="Otomatiklerde Top-1 hata (%)")
        ax.plot(ts, err3, marker="^", lw=1.6, ls="--", label="Otomatiklerde Top-3 hata (%)")
        ax.axhline(TARGET_MAX_ERROR * 100, color="#d62728", ls=":", lw=1.2, label="Hedef Top-1 hata ≤ %20")
        ax.axvline(REPORT_INITIAL_THRESHOLD, color="gray", ls="--", lw=1.2, label=f"Rapor başlangıç ({REPORT_INITIAL_THRESHOLD:.2f})")
        ax.axvline(selected_t, color="#2ca02c", ls="-.", lw=1.5, label=f"Seçilen eşik ({selected_t:.2f})")
        ax.set_title(title)
        ax.set_xlabel("Güven eşiği (t)")
        ax.set_ylim(-3, 103)
        ax.grid(alpha=0.25)
        ax.legend(fontsize=8, loc="best")

    axes[0].set_ylabel("Oran (%)")
    fig.suptitle(f"Doğrulama Kümesi ({version}) — Manuel İnceleme Eşiği: Kapsama ve Hata")
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Manuel inceleme eşiği analizi")
    parser.add_argument("--version", default=DATASET_VERSION, choices=["v1", "v2"])
    args = parser.parse_args(argv)
    version = args.version
    art_dir = artifact_dir(version)

    bundle = joblib.load(art_dir / "model.joblib")
    meta_path = art_dir / "metadata.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    model = bundle["model"]
    feats: list[str] = bundle["features"]
    classes: list[str] = bundle["classes"]

    beta = float(meta.get("decision_beta", 0.0))
    lift_t = meta.get("critical_lift_threshold")
    min_prob = float(meta.get("critical_min_prob", 0.08))
    priors = np.array([meta["class_priors"][c] for c in classes], dtype=float) if "class_priors" in meta else np.ones(len(classes)) / len(classes)

    df = load_split(version)
    va = df[df["split"] == "val"].copy()
    flags = pd.read_parquet(DATA_PROCESSED / f"flags_{version}.parquet").set_index("SEQN").loc[va["SEQN"]]
    summ = summarize_flags(flags)

    to_idx = {c: i for i, c in enumerate(classes)}
    X_va = va[feats].to_numpy(float)
    y_va = va["label"].map(to_idx).to_numpy(int)
    proba = model.predict_proba(X_va)
    dec_proba = apply_prior_adjustment(proba, priors, beta)

    top1_cls = np.array([classes[i] for i in dec_proba.argmax(axis=1)])
    not_no_ref = top1_cls != "NO_REFERRAL"
    no_crit = ~summ["any_critical"].to_numpy(bool)
    if lift_t is not None:
        no_alert = np.array([len(critical_lift_alerts(proba[i], classes, priors, float(lift_t), min_prob)) == 0 for i in range(len(va))])
    else:
        no_alert = np.ones(len(va), dtype=bool)

    elig_strict = (not_no_ref | summ["all_normal_strict"].to_numpy(bool)) & no_crit & no_alert
    elig_core = (not_no_ref | summ["all_normal_core"].to_numpy(bool)) & no_crit & no_alert

    curve_conf = coverage_error_curve(y_va, proba, THRESHOLDS, eligible_mask=None, decision_proba=dec_proba)
    curve_strict = coverage_error_curve(y_va, proba, THRESHOLDS, eligible_mask=elig_strict, decision_proba=dec_proba)
    curve_core = coverage_error_curve(y_va, proba, THRESHOLDS, eligible_mask=elig_core, decision_proba=dec_proba)

    selected_t, met_target = pick_threshold(curve_conf)

    def at_t(curve: list[dict], t: float) -> dict | None:
        return next((r for r in curve if abs(r["threshold"] - t) < 1e-6), None)

    FIGURES.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    plot_curves(curve_conf, curve_strict, selected_t, version, FIGURES / f"threshold_coverage_error_{version}.png")

    out = {
        "dataset": version,
        "n_val": int(len(va)),
        "decision_beta": beta,
        "critical_lift_threshold": lift_t,
        "target_max_top1_error": TARGET_MAX_ERROR,
        "min_auto_cases": MIN_AUTO_CASES,
        "selected_threshold": selected_t,
        "met_target": met_target,
        "report_initial_threshold": REPORT_INITIAL_THRESHOLD,
        "summary_at_selected": {
            "confidence_only": at_t(curve_conf, selected_t),
            "service_rule_strict": at_t(curve_strict, selected_t),
            "service_rule_core": at_t(curve_core, selected_t),
        },
        "summary_at_0_75": {
            "confidence_only": at_t(curve_conf, REPORT_INITIAL_THRESHOLD),
            "service_rule_strict": at_t(curve_strict, REPORT_INITIAL_THRESHOLD),
            "service_rule_core": at_t(curve_core, REPORT_INITIAL_THRESHOLD),
        },
        "curves": {
            "confidence_only": curve_conf,
            "service_rule_strict": curve_strict,
            "service_rule_core": curve_core,
        },
    }
    (RESULTS / f"threshold_{version}.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")

    meta["threshold"] = selected_t
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"[{version}] Seçilen eşik: {selected_t:.2f} (β={beta:.2f}, hedef ≤ {TARGET_MAX_ERROR:.0%} sağlandı mı: {met_target})")
    print("Seçilen eşikte özet:", json.dumps(out["summary_at_selected"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
