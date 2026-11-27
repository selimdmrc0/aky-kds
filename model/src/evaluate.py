"""Karşılaştırmalı model değerlendirmesi (v1 / v2 — Rapor §6.4, §9).

Kullanım (model/ klasöründen):
    python -m src.evaluate --version v2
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
from sklearn.calibration import calibration_curve
from sklearn.metrics import recall_score

from .config import ARTIFACTS, DATASET_VERSION, FIGURES, RANDOM_STATE, RESULTS, artifact_dir
from .labels import CLASS_NAMES_TR
from .metrics import (
    CRITICAL_CLASSES,
    apply_prior_adjustment,
    bootstrap_ci,
    evaluate,
    expected_calibration_error,
    top_k_accuracy,
)
from .models import WeightedXGBClassifier
from .split import load_split
from .train_baseline import _log_transform

# Eski v1 pickle uyumluluğu
setattr(sys.modules["__main__"], "_log_transform", _log_transform)
setattr(sys.modules["__main__"], "WeightedXGBClassifier", WeightedXGBClassifier)

HEMATOLOGY_CBC_COLS = ["hgb", "hct", "rbc", "mcv", "mch", "mchc"]


def _macro_recall_fn(n_classes: int):
    labels = list(range(n_classes))
    return lambda yt, pr: float(recall_score(yt, pr.argmax(axis=1), labels=labels, average=None, zero_division=0).mean())


def _crit_recall_fn(classes: list[str]):
    labels = list(range(len(classes)))
    c_idx = [classes.index(c) for c in CRITICAL_CLASSES if c in classes]
    return lambda yt, pr: float(recall_score(yt, pr.argmax(axis=1), labels=labels, average=None, zero_division=0)[c_idx].mean())


def eval_with_ci(y_true: np.ndarray, proba: np.ndarray, classes: list[str], decision_proba: np.ndarray | None = None) -> dict:
    dec = proba if decision_proba is None else decision_proba
    res = evaluate(y_true, proba, classes, decision_proba=dec)
    res["ci95"] = {
        "top1_accuracy": list(bootstrap_ci(y_true, dec, lambda yt, pr: top_k_accuracy(yt, pr, 1), seed=RANDOM_STATE)),
        "top3_accuracy": list(bootstrap_ci(y_true, dec, lambda yt, pr: top_k_accuracy(yt, pr, 3), seed=RANDOM_STATE)),
        "macro_recall": list(bootstrap_ci(y_true, dec, _macro_recall_fn(len(classes)), seed=RANDOM_STATE)),
        "recall_critical_mean": list(bootstrap_ci(y_true, dec, _crit_recall_fn(classes), seed=RANDOM_STATE)),
    }
    return res


def plot_calibration(y_val: np.ndarray, probas: dict[str, np.ndarray], classes: list[str], version: str, out_path) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(13, 5.2))

    ax = axes[0]
    ax.plot([0, 1], [0, 1], "k--", lw=1, label="Mükemmel kalibrasyon")
    bins = np.linspace(0.0, 1.0, 11)
    for name, pr in probas.items():
        conf = pr.max(axis=1)
        acc = (pr.argmax(axis=1) == y_val).astype(float)
        xs, ys = [], []
        for i in range(10):
            m = (conf >= bins[i]) & (conf <= bins[i + 1] if i == 9 else conf < bins[i + 1])
            if m.sum() >= 3:
                xs.append(float(conf[m].mean()))
                ys.append(float(acc[m].mean()))
        ece = expected_calibration_error(y_val, pr)
        ax.plot(xs, ys, marker="o", lw=1.8, label=f"{name} (ECE={ece:.3f})")
    ax.set_title("Top-1 Güvenilirlik Diyagramı")
    ax.set_xlabel("Ortalama tahmin güveni")
    ax.set_ylabel("Gerçekleşen doğruluk")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.grid(alpha=0.25)
    ax.legend(fontsize=8)

    ax2 = axes[1]
    ax2.plot([0, 1], [0, 1], "k--", lw=1, label="Mükemmel kalibrasyon")
    cal_pr = probas["XGBoost + Kalibrasyon"]
    for cls in ["HEMATOLOGY", "NEPHROLOGY", "CARDIOLOGY", "NO_REFERRAL"]:
        if cls not in classes:
            continue
        idx = classes.index(cls)
        y_bin = (y_val == idx).astype(int)
        prob_true, prob_pred = calibration_curve(y_bin, cal_pr[:, idx], n_bins=8, strategy="quantile")
        ax2.plot(prob_pred, prob_true, marker="s", lw=1.6, label=CLASS_NAMES_TR[cls])
    ax2.set_title("Sınıf Bazlı Kalibrasyon (One-vs-Rest, Kalibre XGB)")
    ax2.set_xlabel("Tahmin olasılığı")
    ax2.set_ylabel("Gözlenen pozitif oranı")
    ax2.set_xlim(0, 1)
    ax2.set_ylim(0, 1)
    ax2.grid(alpha=0.25)
    ax2.legend(fontsize=8)

    fig.suptitle(f"Olasılık Kalibrasyonu Analizi (Doğrulama Kümesi {version}, n={len(y_val)})")
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def plot_confusions(panels: list[tuple[np.ndarray, str]], classes: list[str], out_path) -> None:
    fig, axes = plt.subplots(1, len(panels), figsize=(7.5 * len(panels), 6.2))
    if len(panels) == 1:
        axes = [axes]
    names = [CLASS_NAMES_TR[c] for c in classes]
    for ax, (cm, title) in zip(axes, panels):
        cmn = cm / cm.sum(axis=1, keepdims=True).clip(min=1)
        im = ax.imshow(cmn, cmap="Blues", vmin=0, vmax=1)
        ax.set_xticks(range(len(names)), names, rotation=40, ha="right", fontsize=8)
        ax.set_yticks(range(len(names)), names, fontsize=8)
        for i in range(len(names)):
            for j in range(len(names)):
                ax.text(
                    j, i, f"{cmn[i, j]:.2f}\n({cm[i, j]})",
                    ha="center", va="center", fontsize=6.5,
                    color="white" if cmn[i, j] > 0.5 else "black",
                )
        ax.set_xlabel("Tahmin")
        ax.set_ylabel("Gerçek")
        ax.set_title(title)
        fig.colorbar(im, ax=ax, fraction=0.046)
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def subgroup_analysis(va: pd.DataFrame, y_val: np.ndarray, proba: np.ndarray, dec_proba: np.ndarray, classes: list[str]) -> pd.DataFrame:
    groups = [
        ("Cinsiyet", "Kadın", va["sex_female"].to_numpy() == 1),
        ("Cinsiyet", "Erkek", va["sex_female"].to_numpy() == 0),
        ("Yaş", "20–39", (va["age"] >= 20) & (va["age"] < 40)),
        ("Yaş", "40–59", (va["age"] >= 40) & (va["age"] < 60)),
        ("Yaş", "60+", va["age"] >= 60),
    ]
    rows = []
    for axis, gname, mask in groups:
        m = np.asarray(mask, dtype=bool)
        yt, pr, dp = y_val[m], proba[m], dec_proba[m]
        present = sorted(set(yt.tolist()))
        recalls = recall_score(yt, dp.argmax(axis=1), labels=present, average=None, zero_division=0)
        rows.append({
            "boyut": axis,
            "grup": gname,
            "n": int(m.sum()),
            "top1_accuracy": round(top_k_accuracy(yt, dp, 1), 4),
            "top3_accuracy": round(top_k_accuracy(yt, dp, 3), 4),
            "macro_recall_present": round(float(recalls.mean()), 4),
            "ece": round(expected_calibration_error(yt, pr), 4),
        })
    return pd.DataFrame(rows)


def hematology_ablation(tr: pd.DataFrame, va: pd.DataFrame, feats: list[str], classes: list[str], best_params: dict) -> dict:
    feats_no_cbc = [f for f in feats if f not in HEMATOLOGY_CBC_COLS]
    to_idx = {c: i for i, c in enumerate(classes)}
    X_tr, y_tr = tr[feats_no_cbc].to_numpy(float), tr["label"].map(to_idx).to_numpy(int)
    X_va, y_va = va[feats_no_cbc].to_numpy(float), va["label"].map(to_idx).to_numpy(int)
    m = WeightedXGBClassifier(**best_params).fit(X_tr, y_tr)
    res = evaluate(y_va, m.predict_proba(X_va), classes)
    return {
        "dropped_features": HEMATOLOGY_CBC_COLS,
        "top1_accuracy": res["top1_accuracy"],
        "top3_accuracy": res["top3_accuracy"],
        "macro_recall": res["macro_recall"],
        "hematology_recall": res["recall_by_class"].get("HEMATOLOGY"),
    }


def _fmt_ci(val: float, ci: list[float]) -> str:
    return f"%{val * 100:.1f} ({ci[0] * 100:.1f}–{ci[1] * 100:.1f})"


def write_markdown_report(models_eval: dict, sub_df: pd.DataFrame, hema_abl: dict, classes: list[str], version: str, n_val: int, path) -> None:
    lines = [
        f"# Model Değerlendirme Tablosu (Doğrulama Kümesi `{version}`, `n = {n_val}`)",
        "",
        "> Bu sonuçlar doğrulama kümesine aittir; test kümesine Aşama 6'ya kadar dokunulmamıştır.",
        "> Parantez içi değerler 1.000 tekrarlı bootstrap %95 güven aralıklarıdır.",
        "",
        "## 1. Ana Karşılaştırma",
        "",
        "| Model | Top-1 Doğruluk | Top-3 Doğruluk | Makro Recall | Kritik Recall Ort. | Kritik Top-3 Recall | Makro AUROC | Log-Loss | ECE |",
        "| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: |",
    ]
    for name, res in models_eval.items():
        ci = res["ci95"]
        lines.append(
            f"| {name} | {_fmt_ci(res['top1_accuracy'], ci['top1_accuracy'])} | "
            f"{_fmt_ci(res['top3_accuracy'], ci['top3_accuracy'])} | "
            f"{_fmt_ci(res['macro_recall'], ci['macro_recall'])} | "
            f"{_fmt_ci(res['recall_critical_mean'], ci['recall_critical_mean'])} | "
            f"%{res['top3_recall_critical_mean'] * 100:.1f} | "
            f"{res['macro_auroc']:.3f} | "
            f"{res['log_loss']:.4f} | {res['ece']:.4f} |"
        )

    lines.extend([
        "",
        "## 2. Sınıf Bazında Duyarlılık (Top-1 Recall), Top-3 Recall ve AUROC",
        "",
        "| Sınıf | " + " | ".join(f"{m} (Top1)" for m in models_eval) + " | Kalibre XGB Top-3 | Kalibre XGB AUROC |",
        "| --- | " + " | ".join(["---:" for _ in models_eval]) + " | ---: | ---: |",
    ])
    cal_ref = models_eval.get("XGBoost + Kalibrasyon (β*)", models_eval["XGBoost + Kalibrasyon"])
    for cls in classes:
        vals = " | ".join(f"%{models_eval[m]['recall_by_class'][cls] * 100:.1f}" for m in models_eval)
        lines.append(
            f"| {CLASS_NAMES_TR[cls]} (`{cls}`) | {vals} | "
            f"%{cal_ref['top3_recall_by_class'][cls] * 100:.1f} | {cal_ref['auroc_by_class'][cls]:.3f} |"
        )

    lines.extend([
        "",
        "## 3. Alt Grup Adaleti (Son Karar Modeli)",
        "",
        "| Boyut | Grup | n | Top-1 | Top-3 | Makro Recall | ECE |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for _, r in sub_df.iterrows():
        lines.append(
            f"| {r['boyut']} | {r['grup']} | {r['n']} | %{r['top1_accuracy'] * 100:.1f} | "
            f"%{r['top3_accuracy'] * 100:.1f} | %{r['macro_recall_present'] * 100:.1f} | {r['ece']:.4f} |"
        )

    raw_hema = models_eval["XGBoost (Kalibrasyonsuz)"]["recall_by_class"]["HEMATOLOGY"]
    lines.extend([
        "",
        "## 4. Hematoloji Kan Sayımı Ablasyonu (Sızıntı / Bağımlılık Analizi)",
        "",
        f"- Çıkarılan özellikler: `{', '.join(hema_abl['dropped_features'])}`",
        f"- Kalibrasyonsuz XGBoost Hematoloji recall: **%{raw_hema * 100:.1f}** → kan sayımı olmadan **%{hema_abl['hematology_recall'] * 100:.1f}**",
        f"- Genel Top-3: **%{hema_abl['top3_accuracy'] * 100:.1f}**, Makro Recall: **%{hema_abl['macro_recall'] * 100:.1f}**",
    ])
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Model değerlendirme")
    parser.add_argument("--version", default=DATASET_VERSION, choices=["v1", "v2"])
    args = parser.parse_args(argv)
    version = args.version
    art_dir = artifact_dir(version)

    lr_bundle = joblib.load(ARTIFACTS / f"baseline_lr_{version}.joblib")
    raw_bundle = joblib.load(art_dir / "raw_model.joblib")
    cal_bundle = joblib.load(art_dir / "model.joblib")
    meta_path = art_dir / "metadata.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    feats: list[str] = cal_bundle["features"]
    classes: list[str] = cal_bundle["classes"]
    to_idx = {c: i for i, c in enumerate(classes)}

    df = load_split(version)
    tr, va = df[df["split"] == "train"].copy(), df[df["split"] == "val"].copy()
    X_va = va[feats].to_numpy(float)
    y_va = va["label"].map(to_idx).to_numpy(int)

    p_lr = lr_bundle["model"].predict_proba(va[lr_bundle["features"]].to_numpy(float))
    p_raw = raw_bundle["model"].predict_proba(X_va)
    p_cal = cal_bundle["model"].predict_proba(X_va)

    probas_for_cal_plot = {
        "LR Baseline": p_lr,
        "XGBoost (Kalibrasyonsuz)": p_raw,
        "XGBoost + Kalibrasyon": p_cal,
    }
    models_eval = {
        "LR Baseline": eval_with_ci(y_va, p_lr, classes),
        "XGBoost (Kalibrasyonsuz)": eval_with_ci(y_va, p_raw, classes),
        "XGBoost + Kalibrasyon": eval_with_ci(y_va, p_cal, classes),
    }

    beta = float(meta.get("decision_beta", 0.0))
    dec_cal = p_cal
    if beta > 0.0 and "class_priors" in meta:
        priors = np.array([meta["class_priors"][c] for c in classes], dtype=float)
        dec_cal = apply_prior_adjustment(p_cal, priors, beta)
        models_eval["XGBoost + Kalibrasyon (β*)"] = eval_with_ci(y_va, p_cal, classes, decision_proba=dec_cal)

    sub_df = subgroup_analysis(va, y_va, p_cal, dec_cal, classes)
    hema_abl = hematology_ablation(tr, va, feats, classes, raw_bundle["params"])

    FIGURES.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    plot_calibration(y_va, probas_for_cal_plot, classes, version, FIGURES / f"calibration_{version}.png")
    conf_panels = [
        (np.array(models_eval["XGBoost (Kalibrasyonsuz)"]["confusion_matrix"]), "XGBoost (Kalibrasyonsuz)"),
        (np.array(models_eval["XGBoost + Kalibrasyon"]["confusion_matrix"]), "XGBoost + Kalibrasyon (β=0)"),
    ]
    if "XGBoost + Kalibrasyon (β*)" in models_eval:
        conf_panels.append((np.array(models_eval["XGBoost + Kalibrasyon (β*)"]["confusion_matrix"]), f"XGBoost + Kalibrasyon (β={beta:.2f})"))
    plot_confusions(conf_panels, classes, FIGURES / f"xgb_confusion_{version}.png")
    sub_df.to_csv(RESULTS / f"subgroup_{version}.csv", index=False)

    eval_out = {
        "dataset": version,
        "split": "val",
        "n_val": int(len(va)),
        "calibration_method": cal_bundle["calibration_method"],
        "decision_beta": beta,
        "models": models_eval,
        "subgroup_fairness": sub_df.to_dict(orient="records"),
        "hematology_cbc_ablation": hema_abl,
    }
    (RESULTS / f"evaluation_{version}.json").write_text(json.dumps(eval_out, ensure_ascii=False, indent=2), encoding="utf-8")
    write_markdown_report(models_eval, sub_df, hema_abl, classes, version, len(va), RESULTS / f"evaluation_table_{version}.md")

    meta["validation_metrics"] = {
        name: {k: v for k, v in res.items() if k != "confusion_matrix"}
        for name, res in models_eval.items()
    }
    meta["hematology_cbc_ablation"] = hema_abl
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    print((RESULTS / f"evaluation_table_{version}.md").read_text(encoding="utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
