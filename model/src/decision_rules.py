"""Kademeli karar kuralı optimizasyonu ve ablasyon deneyi (Adım 5, 1 ve 2).

Kullanım (model/ klasöründen):
    python -m src.decision_rules --version v2

Aşamalar:
  0) v1 Baz (2017–2020, argmax β=0)
  1) v1 + Adım 5 (sınıf bazlı AUROC ve Top-3 Recall)
  2) v2 Çoklu NHANES (2013–2023 yeniden eğitim, argmax β=0)
  3) v2 + Adım 1 (kalibrasyonu bozmadan prior**β öncül-düzeltmesi)
  4) v2 + Adım 1 + Adım 2 (kritik sınıf lift uyarı kuralı)

Tüm aşamalar hem kilitli val_v1 (n=664, elma-elma) hem val_v2 üzerinde ölçülür.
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

from .config import DATASET_VERSION, FIGURES, RESULTS, artifact_dir
from .labels import CLASS_NAMES_TR
from .metrics import CRITICAL_CLASSES, apply_prior_adjustment, critical_lift_alerts, evaluate
from .split import load_split

BETAS = [0.0, 0.25, 0.40, 0.50, 0.60, 0.70, 0.75, 0.85, 1.0]
LIFT_THRESHOLDS = [2.0, 3.0, 4.0, 5.0]
MIN_PROB = 0.08


def measure_critical_capture(
    y_true: np.ndarray,
    proba: np.ndarray,
    dec_proba: np.ndarray,
    classes: list[str],
    priors: np.ndarray,
    lift_threshold: float | None,
    min_prob: float = MIN_PROB,
) -> dict:
    crit_set = set(CRITICAL_CLASSES)
    no_ref_idx = classes.index("NO_REFERRAL")
    top1_idx = dec_proba.argmax(axis=1)

    n_crit = 0
    caught_top1 = 0
    caught_any = 0
    missed_as_no_ref = 0
    n_no_ref = 0
    no_ref_alerted = 0
    total_alerted = 0

    for i in range(len(y_true)):
        true_cls = classes[int(y_true[i])]
        pred_cls = classes[int(top1_idx[i])]
        alerts = (
            critical_lift_alerts(proba[i], classes, priors, lift_threshold, min_prob)
            if lift_threshold is not None
            else []
        )
        has_alert = len(alerts) > 0
        if has_alert:
            total_alerted += 1

        if true_cls in crit_set:
            n_crit += 1
            if pred_cls in crit_set:
                caught_top1 += 1
            if pred_cls in crit_set or has_alert:
                caught_any += 1
            if int(top1_idx[i]) == no_ref_idx and not has_alert:
                missed_as_no_ref += 1

        if int(y_true[i]) == no_ref_idx:
            n_no_ref += 1
            if has_alert:
                no_ref_alerted += 1

    return {
        "lift_threshold": lift_threshold,
        "n_critical_cases": n_crit,
        "caught_by_top1_only": caught_top1,
        "caught_by_top1_or_alert": caught_any,
        "critical_capture_rate": round(caught_any / n_crit, 4) if n_crit else 0.0,
        "critical_missed_as_no_referral": missed_as_no_ref,
        "no_referral_alert_rate": round(no_ref_alerted / n_no_ref, 4) if n_no_ref else 0.0,
        "overall_alert_rate": round(total_alerted / len(y_true), 4) if len(y_true) else 0.0,
    }


def select_best_beta(beta_rows: list[dict]) -> float:
    eligible = [r for r in beta_rows if r["no_referral_recall"] >= 0.65 and r["top3_accuracy"] >= 0.90]
    if not eligible:
        eligible = [r for r in beta_rows if r["no_referral_recall"] >= 0.50]
    if not eligible:
        eligible = beta_rows
    best = max(eligible, key=lambda r: (0.5 * r["recall_critical_mean"] + 0.5 * r["macro_recall"], r["top3_accuracy"]))
    return float(best["beta"])


def select_best_lift(lift_rows: list[dict]) -> float:
    eligible = [r for r in lift_rows if r["no_referral_alert_rate"] <= 0.25]
    if not eligible:
        eligible = lift_rows
    best = max(eligible, key=lambda r: (r["critical_capture_rate"], -r["no_referral_alert_rate"], r["lift_threshold"]))
    return float(best["lift_threshold"])


def plot_beta_tradeoff(beta_rows: list[dict], best_beta: float, out_path) -> None:
    bs = [r["beta"] for r in beta_rows]
    fig, ax = plt.subplots(figsize=(9, 5))
    ax.plot(bs, [r["top1_accuracy"] * 100 for r in beta_rows], marker="o", lw=2, label="Top-1 Doğruluk (%)")
    ax.plot(bs, [r["top3_accuracy"] * 100 for r in beta_rows], marker="^", lw=2, label="Top-3 Doğruluk (%)")
    ax.plot(bs, [r["macro_recall"] * 100 for r in beta_rows], marker="s", lw=2, label="Makro Recall (%)")
    ax.plot(bs, [r["recall_critical_mean"] * 100 for r in beta_rows], marker="D", lw=2.2, label="Kritik Recall Ort. (%)")
    ax.plot(bs, [r["no_referral_recall"] * 100 for r in beta_rows], marker="x", lw=1.6, ls="--", label="Sevk Gerekmiyor Recall (%)")
    ax.axvline(best_beta, color="#2ca02c", ls="-.", lw=1.6, label=f"Seçilen β = {best_beta:.2f}")
    ax.set_xlabel("Öncül düzeltme üssü (β) — skor = P_cal / prior^β")
    ax.set_ylabel("Oran (%)")
    ax.set_title("Adım 1: Öncül-Düzeltmeli Karar Kuralı Dengesi (val_v2)")
    ax.set_ylim(0, 103)
    ax.grid(alpha=0.25)
    ax.legend(fontsize=8, loc="best")
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def _stage_row(name: str, eval_res: dict, crit_info: dict) -> dict:
    return {
        "stage": name,
        "n": eval_res["n"],
        "top1_accuracy": eval_res["top1_accuracy"],
        "top3_accuracy": eval_res["top3_accuracy"],
        "macro_recall": eval_res["macro_recall"],
        "recall_critical_mean": eval_res["recall_critical_mean"],
        "top3_recall_critical_mean": eval_res["top3_recall_critical_mean"],
        "macro_auroc": eval_res["macro_auroc"],
        "log_loss": eval_res["log_loss"],
        "ece": eval_res["ece"],
        "recall_by_class": eval_res["recall_by_class"],
        "top3_recall_by_class": eval_res["top3_recall_by_class"],
        "auroc_by_class": eval_res["auroc_by_class"],
        **crit_info,
    }


def _fmt_pct(v: float | None) -> str:
    return "—" if v is None else f"%{v * 100:.1f}"


def write_progression_md(
    val_v1_stages: list[dict],
    val_v2_stages: list[dict],
    beta_rows: list[dict],
    lift_rows: list[dict],
    best_beta: float,
    best_lift: float,
    classes: list[str],
    out_path,
) -> None:
    lines = [
        "# Çoklu NHANES (`v2`) ve Kademeli İyileştirme Deneyi",
        "",
        "> Her adımın katkısı tek tek ölçülmüştür. Elma-elma karşılaştırması için **birebir aynı `val_v1` (n=664)**",
        "> kümesi ve genişletilmiş **`val_v2`** kümesi ayrı ayrı raporlanır. Test kümelerine (`test_v1`, `test_v2`) dokunulmamıştır.",
        "",
        "## 1. Elma-Elma Kademeli İlerleme (`val_v1`, `n = 664` — aynı kişiler)",
        "",
        "| Aşama | Top-1 | Top-3 | Makro Recall | Kritik Recall Ort. | Kritik Top-3 Recall | Makro AUROC | Kritik Yakalama (Top1/Alert) | Kritik→NO_REF Kaçan | ECE |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in val_v1_stages:
        lines.append(
            f"| {r['stage']} | {_fmt_pct(r['top1_accuracy'])} | {_fmt_pct(r['top3_accuracy'])} | "
            f"{_fmt_pct(r['macro_recall'])} | {_fmt_pct(r['recall_critical_mean'])} | "
            f"{_fmt_pct(r['top3_recall_critical_mean'])} | {r['macro_auroc']:.3f} | "
            f"{_fmt_pct(r['critical_capture_rate'])} | {r['critical_missed_as_no_referral']}/{r['n_critical_cases']} | {r['ece']:.4f} |"
        )

    lines.extend([
        "",
        f"## 2. Genişletilmiş Doğrulama Kümesi (`val_v2`, `n = {val_v2_stages[0]['n']}`)",
        "",
        "| Aşama | Top-1 | Top-3 | Makro Recall | Kritik Recall Ort. | Kritik Top-3 Recall | Makro AUROC | Kritik Yakalama (Top1/Alert) | Kritik→NO_REF Kaçan | NO_REF Yanlış Uyarı | ECE |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ])
    for r in val_v2_stages:
        lines.append(
            f"| {r['stage']} | {_fmt_pct(r['top1_accuracy'])} | {_fmt_pct(r['top3_accuracy'])} | "
            f"{_fmt_pct(r['macro_recall'])} | {_fmt_pct(r['recall_critical_mean'])} | "
            f"{_fmt_pct(r['top3_recall_critical_mean'])} | {r['macro_auroc']:.3f} | "
            f"{_fmt_pct(r['critical_capture_rate'])} | {r['critical_missed_as_no_referral']}/{r['n_critical_cases']} | "
            f"{_fmt_pct(r['no_referral_alert_rate'])} | {r['ece']:.4f} |"
        )

    # Sınıf bazında özet (v2 baz vs v2 + Adım 1)
    s_v2_base, s_v2_beta = val_v2_stages[0], val_v2_stages[1]
    lines.extend([
        "",
        "## 3. Sınıf Bazında Etki (`val_v2` — Adım 5 AUROC & Top-3 + Adım 1 `β`)",
        "",
        "| Sınıf | AUROC | Top-3 Recall (β=0) | Top-3 Recall (β*) | Top-1 Recall (β=0) | Top-1 Recall (β*) |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for c in classes:
        lines.append(
            f"| {CLASS_NAMES_TR[c]} (`{c}`) | {s_v2_base['auroc_by_class'][c]:.3f} | "
            f"{_fmt_pct(s_v2_base['top3_recall_by_class'][c])} | {_fmt_pct(s_v2_beta['top3_recall_by_class'][c])} | "
            f"{_fmt_pct(s_v2_base['recall_by_class'][c])} | {_fmt_pct(s_v2_beta['recall_by_class'][c])} |"
        )

    lines.extend([
        "",
        f"## 4. Adım 1 — `β` Taraması (`val_v2`, seçilen `β* = {best_beta:.2f}`)",
        "",
        "| β | Top-1 | Top-3 | Makro Recall | Kritik Recall | NO_REFERRAL Recall |",
        "| ---: | ---: | ---: | ---: | ---: | ---: |",
    ])
    for r in beta_rows:
        mark = " **★**" if abs(r["beta"] - best_beta) < 1e-6 else ""
        lines.append(
            f"| {r['beta']:.2f}{mark} | {_fmt_pct(r['top1_accuracy'])} | {_fmt_pct(r['top3_accuracy'])} | "
            f"{_fmt_pct(r['macro_recall'])} | {_fmt_pct(r['recall_critical_mean'])} | {_fmt_pct(r['no_referral_recall'])} |"
        )

    lines.extend([
        "",
        f"## 5. Adım 2 — Kritik Lift Eşiği Taraması (`val_v2`, `β* = {best_beta:.2f}`, `min_prob = {MIN_PROB}`, seçilen `L* = {best_lift:.1f}`)",
        "",
        "| Lift (L) | Kritik Yakalama | Top-1 ile | Top-1 veya Alert ile | Kritik→NO_REF Kaçan | NO_REF Yanlış Uyarı | Toplam Alert Oranı |",
        "| ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ])
    for r in lift_rows:
        mark = " **★**" if abs(r["lift_threshold"] - best_lift) < 1e-6 else ""
        lines.append(
            f"| {r['lift_threshold']:.1f}{mark} | {_fmt_pct(r['critical_capture_rate'])} | "
            f"{r['caught_by_top1_only']}/{r['n_critical_cases']} | {r['caught_by_top1_or_alert']}/{r['n_critical_cases']} | "
            f"{r['critical_missed_as_no_referral']} | {_fmt_pct(r['no_referral_alert_rate'])} | {_fmt_pct(r['overall_alert_rate'])} |"
        )

    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Adım 5, 1 ve 2 kademeli karar kuralı analizi")
    parser.add_argument("--version", default="v2", choices=["v2"])
    args = parser.parse_args(argv)

    b1 = joblib.load(artifact_dir("v1") / "model.joblib")
    b2 = joblib.load(artifact_dir("v2") / "model.joblib")
    meta2_path = artifact_dir("v2") / "metadata.json"
    meta2 = json.loads(meta2_path.read_text(encoding="utf-8"))

    classes: list[str] = b2["classes"]
    to_idx = {c: i for i, c in enumerate(classes)}
    priors2 = np.array([meta2["class_priors"][c] for c in classes], dtype=float)

    df_v1 = load_split("v1")
    va_v1 = df_v1[df_v1["split"] == "val"].copy()
    y_va_v1 = va_v1["label"].map(to_idx).to_numpy(int)

    df_v2 = load_split("v2")
    tr_v1_like = df_v1[df_v1["split"] == "train"]
    priors1 = np.bincount(tr_v1_like["label"].map(to_idx).to_numpy(int), minlength=len(classes)) / len(tr_v1_like)
    va_v2 = df_v2[df_v2["split"] == "val"].copy()
    y_va_v2 = va_v2["label"].map(to_idx).to_numpy(int)

    p_v1_on_v1 = b1["model"].predict_proba(va_v1[b1["features"]].to_numpy(float))
    p_v2_on_v1 = b2["model"].predict_proba(va_v1[b2["features"]].to_numpy(float))
    p_v2_on_v2 = b2["model"].predict_proba(va_v2[b2["features"]].to_numpy(float))

    # ── Adım 1: val_v2 üzerinde β taraması ──
    beta_rows = []
    for beta in BETAS:
        dec = apply_prior_adjustment(p_v2_on_v2, priors2, beta)
        res = evaluate(y_va_v2, p_v2_on_v2, classes, decision_proba=dec)
        beta_rows.append({
            "beta": beta,
            "top1_accuracy": res["top1_accuracy"],
            "top3_accuracy": res["top3_accuracy"],
            "macro_recall": res["macro_recall"],
            "recall_critical_mean": res["recall_critical_mean"],
            "no_referral_recall": res["recall_by_class"]["NO_REFERRAL"],
            "recall_by_class": res["recall_by_class"],
        })
    best_beta = select_best_beta(beta_rows)

    # ── Adım 2: val_v2 üzerinde β* sabitken lift eşiği taraması ──
    dec_v2_beta = apply_prior_adjustment(p_v2_on_v2, priors2, best_beta)
    lift_rows = [
        measure_critical_capture(y_va_v2, p_v2_on_v2, dec_v2_beta, classes, priors2, lift_t, MIN_PROB)
        for lift_t in LIFT_THRESHOLDS
    ]
    best_lift = select_best_lift(lift_rows)

    # ── Kademeli değerlendirme: val_v1 (elma-elma) ──
    dec_v1_beta = apply_prior_adjustment(p_v2_on_v1, priors2, best_beta)
    e_v1_base = evaluate(y_va_v1, p_v1_on_v1, classes)
    e_v2_on_v1_raw = evaluate(y_va_v1, p_v2_on_v1, classes)
    e_v2_on_v1_beta = evaluate(y_va_v1, p_v2_on_v1, classes, decision_proba=dec_v1_beta)

    val_v1_stages = [
        _stage_row("0. v1 Baz (2017–2020, β=0)", e_v1_base,
                   measure_critical_capture(y_va_v1, p_v1_on_v1, p_v1_on_v1, classes, priors1, None)),
        _stage_row("1. v1 + Adım 5 (AUROC & Top-3)", e_v1_base,
                   measure_critical_capture(y_va_v1, p_v1_on_v1, p_v1_on_v1, classes, priors1, None)),
        _stage_row("2. + Çoklu NHANES v2 (β=0)", e_v2_on_v1_raw,
                   measure_critical_capture(y_va_v1, p_v2_on_v1, p_v2_on_v1, classes, priors2, None)),
        _stage_row(f"3. + Adım 1 (β={best_beta:.2f})", e_v2_on_v1_beta,
                   measure_critical_capture(y_va_v1, p_v2_on_v1, dec_v1_beta, classes, priors2, None)),
        _stage_row(f"4. + Adım 2 (Lift ≥{best_lift:.1f}x)", e_v2_on_v1_beta,
                   measure_critical_capture(y_va_v1, p_v2_on_v1, dec_v1_beta, classes, priors2, best_lift, MIN_PROB)),
    ]

    # ── Kademeli değerlendirme: val_v2 ──
    e_v2_base = evaluate(y_va_v2, p_v2_on_v2, classes)
    e_v2_beta = evaluate(y_va_v2, p_v2_on_v2, classes, decision_proba=dec_v2_beta)
    val_v2_stages = [
        _stage_row("2. v2 Çoklu NHANES (β=0)", e_v2_base,
                   measure_critical_capture(y_va_v2, p_v2_on_v2, p_v2_on_v2, classes, priors2, None)),
        _stage_row(f"3. + Adım 1 (β={best_beta:.2f})", e_v2_beta,
                   measure_critical_capture(y_va_v2, p_v2_on_v2, dec_v2_beta, classes, priors2, None)),
        _stage_row(f"4. + Adım 2 (Lift ≥{best_lift:.1f}x)", e_v2_beta,
                   measure_critical_capture(y_va_v2, p_v2_on_v2, dec_v2_beta, classes, priors2, best_lift, MIN_PROB)),
    ]

    FIGURES.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    plot_beta_tradeoff(beta_rows, best_beta, FIGURES / "beta_tradeoff_v2.png")

    out = {
        "selected_beta": best_beta,
        "selected_lift_threshold": best_lift,
        "critical_min_prob": MIN_PROB,
        "val_v1_progression": val_v1_stages,
        "val_v2_progression": val_v2_stages,
        "beta_sweep_val_v2": beta_rows,
        "lift_sweep_val_v2": lift_rows,
    }
    (RESULTS / "ablation_progression_v2.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    write_progression_md(
        val_v1_stages, val_v2_stages, beta_rows, lift_rows, best_beta, best_lift, classes,
        RESULTS / "ablation_progression_v2.md",
    )

    meta2["decision_beta"] = best_beta
    meta2["critical_lift_threshold"] = best_lift
    meta2["critical_min_prob"] = MIN_PROB
    meta2_path.write_text(json.dumps(meta2, ensure_ascii=False, indent=2), encoding="utf-8")

    print((RESULTS / "ablation_progression_v2.md").read_text(encoding="utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
