"""SHAP açıklanabilirlik modülü (v1 / v2 — Rapor §7).

Kullanım (model/ klasöründen):
    python -m src.explain --version v2
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd
import shap
import xgboost as xgb

from .config import DATASET_VERSION, FIGURES, RESULTS, artifact_dir
from .features import FEATURE_BY_CODE
from .labels import CLASS_NAMES_TR
from .metrics import apply_prior_adjustment
from .reasoning import DISCLAIMER, build_explanations
from .split import load_split


class ShapExplainer:
    """Booster tabanlı TreeExplainer sarmalayıcısı (3B ndarray ve liste uyumlu)."""

    def __init__(self, booster_path: Path, feature_names: list[str], classes: list[str]) -> None:
        self.booster = xgb.Booster()
        self.booster.load_model(booster_path)
        self.explainer = shap.TreeExplainer(self.booster)
        self.feature_names = feature_names
        self.classes = classes

    def _to_3d(self, sv, n_rows: int) -> np.ndarray:
        if isinstance(sv, list):
            return np.stack([np.asarray(a, dtype=float) for a in sv], axis=-1)
        arr = np.asarray(sv, dtype=float)
        if arr.ndim == 2:
            arr = arr[:, :, np.newaxis]
        assert arr.shape[0] == n_rows
        return arr

    def explain_matrix(self, X: pd.DataFrame | np.ndarray) -> np.ndarray:
        arr = X[self.feature_names].to_numpy(float) if isinstance(X, pd.DataFrame) else np.asarray(X, dtype=float)
        sv = self.explainer.shap_values(arr)
        return self._to_3d(sv, len(arr))

    def explain_row(self, X_row: pd.DataFrame | np.ndarray, class_idx: int) -> np.ndarray:
        mat = self.explain_matrix(X_row)
        return mat[0, :, class_idx]


def _feat_label(code: str) -> str:
    if code in FEATURE_BY_CODE:
        return f"{FEATURE_BY_CODE[code].name_tr} ({code})"
    labels = {"age": "Yaş", "sex_female": "Cinsiyet (K)", "egfr": "eGFR", "n_abnormal": "Anormal sayısı"}
    return labels.get(code, code)


def plot_global_shap(shap_3d: np.ndarray, feats: list[str], classes: list[str], version: str, out_path: Path) -> None:
    # matplotlib yalnızca grafik üretirken yüklenir; model servisi bu modülden
    # yalnızca ShapExplainer'ı kullandığı için matplotlib'e ihtiyaç duymaz.
    os.environ.setdefault("MPLCONFIGDIR", tempfile.gettempdir())
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    n_cls = len(classes)
    fig, axes = plt.subplots(2, 4, figsize=(16, 7.5))
    mean_abs = np.abs(shap_3d).mean(axis=0)

    for c_idx, cls in enumerate(classes):
        ax = axes.flat[c_idx]
        vals = mean_abs[:, c_idx]
        top_idx = np.argsort(vals)[-10:]
        ax.barh([_feat_label(feats[i]) for i in top_idx], vals[top_idx], color="#4C72B0")
        ax.set_title(CLASS_NAMES_TR.get(cls, cls), fontsize=10)
        ax.tick_params(axis="y", labelsize=8)
        ax.set_xlabel("Ort. |SHAP| (log-odds)", fontsize=8)

    for ax in list(axes.flat)[n_cls:]:
        ax.axis("off")

    fig.suptitle(f"Sınıflara Göre En Etkili 10 Özellik (Doğrulama Kümesi {version}, Ort. |SHAP|)")
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def main(argv: list[str] | None = None) -> int:
    import joblib

    parser = argparse.ArgumentParser(description="SHAP küresel grafik ve örnek gerekçeler")
    parser.add_argument("--version", default=DATASET_VERSION, choices=["v1", "v2"])
    args = parser.parse_args(argv)
    version = args.version
    art_dir = artifact_dir(version)

    bundle = joblib.load(art_dir / "model.joblib")
    meta = json.loads((art_dir / "metadata.json").read_text(encoding="utf-8"))
    feats: list[str] = bundle["features"]
    classes: list[str] = bundle["classes"]
    model = bundle["model"]

    explainer = ShapExplainer(art_dir / "booster.json", feats, classes)
    df = load_split(version)
    va = df[df["split"] == "val"].reset_index(drop=True)
    X_va = va[feats].to_numpy(float)

    proba = model.predict_proba(X_va)
    beta = float(meta.get("decision_beta", 0.0))
    if beta > 0.0 and "class_priors" in meta:
        priors = np.array([meta["class_priors"][c] for c in classes], dtype=float)
        dec_proba = apply_prior_adjustment(proba, priors, beta)
    else:
        dec_proba = proba
    pred_idx = dec_proba.argmax(axis=1)
    shap_3d = explainer.explain_matrix(X_va)

    FIGURES.mkdir(parents=True, exist_ok=True)
    RESULTS.mkdir(parents=True, exist_ok=True)
    plot_global_shap(shap_3d, feats, classes, version, FIGURES / f"shap_global_{version}.png")

    lines = [
        f"# Örnek SHAP Gerekçeleri (Doğrulama Kümesi `{version}` — Aşama 3 / Hafta 9)",
        "",
        f"> {DISCLAIMER}",
        "> Not: SHAP değerleri ham XGBoost log-odds çıktısı üzerinden hesaplanır; olasılık ve sıralama kalibre edilmiş modelden alınır.",
        "",
    ]

    for c_idx, cls in enumerate(classes):
        lines.append(f"## {CLASS_NAMES_TR.get(cls, cls)} (`{cls}`)")
        lines.append("")
        cls_rows = np.where(va["label"].to_numpy() == cls)[0]
        correct = [int(i) for i in cls_rows if pred_idx[i] == c_idx]
        correct.sort(key=lambda i: proba[i, c_idx], reverse=True)
        chosen = correct[:2]
        if len(chosen) < 2:
            rest = [int(i) for i in cls_rows if int(i) not in chosen]
            rest.sort(key=lambda i: proba[i, c_idx], reverse=True)
            chosen.extend(rest[: 2 - len(chosen)])

        for idx in chosen:
            row = va.iloc[idx]
            top_idx = int(pred_idx[idx])
            top_cls = classes[top_idx]
            sex_str = "F" if int(row["sex_female"]) == 1 else "M"
            fvals = {f: (None if pd.isna(row[f]) else float(row[f])) for f in feats}
            reasons = build_explanations(feats, fvals, shap_3d[idx, :, top_idx], top_cls, sex_str, top_k=3)

            lines.append(
                f"### Vaka `SEQN={int(row['SEQN'])}` — Gerçek: {CLASS_NAMES_TR[cls]} · "
                f"Top-1 Öneri: **{CLASS_NAMES_TR[top_cls]}** (kalibre olasılık %{proba[idx, top_idx] * 100:.1f})"
            )
            if not reasons:
                lines.append("- Pozitif SHAP katkısı olan özellik bulunamadı.")
            else:
                for r in reasons:
                    lines.append(f"- **#{r['rank']}** (`{r['feature']}`, SHAP `+{r['shap']:.3f}`): {r['text']}")
            lines.append("")

    (RESULTS / f"shap_examples_{version}.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"SHAP grafiği ve örnek gerekçeler ({version}) oluşturuldu.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
