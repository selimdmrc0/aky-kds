"""Değerlendirme metrikleri — baseline ve XGBoost için ortak (Rapor §6.4)."""
from __future__ import annotations

import numpy as np
from sklearn.metrics import confusion_matrix, recall_score

CRITICAL_CLASSES = ["CARDIOLOGY", "NEPHROLOGY", "HEMATOLOGY"]


def top_k_accuracy(y_true: np.ndarray, proba: np.ndarray, k: int) -> float:
    """y_true: sınıf indeksleri, proba: (n, n_classes)."""
    topk = np.argsort(-proba, axis=1)[:, :k]
    return float((topk == y_true[:, None]).any(axis=1).mean())


def evaluate(y_true: np.ndarray, proba: np.ndarray, classes: list[str]) -> dict:
    y_pred = proba.argmax(axis=1)
    labels = list(range(len(classes)))
    per_class = recall_score(y_true, y_pred, labels=labels, average=None, zero_division=0)
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    return {
        "n": int(len(y_true)),
        "top1_accuracy": round(top_k_accuracy(y_true, proba, 1), 4),
        "top3_accuracy": round(top_k_accuracy(y_true, proba, 3), 4),
        "macro_recall": round(float(per_class.mean()), 4),
        "recall_by_class": {c: round(float(r), 4) for c, r in zip(classes, per_class)},
        "recall_critical_mean": round(float(np.mean([per_class[classes.index(c)] for c in CRITICAL_CLASSES if c in classes])), 4),
        "confusion_matrix": cm.tolist(),
    }


def reference_baselines(y_train: np.ndarray, y_eval: np.ndarray, n_classes: int, seed: int = 42) -> dict:
    """Karşılaştırma için alt sınırlar: hep en sık sınıf (eğitim önceliğine göre sıralı) ve rastgele."""
    prior = np.bincount(y_train, minlength=n_classes) / len(y_train)
    prior_proba = np.tile(prior, (len(y_eval), 1))
    rng = np.random.default_rng(seed)
    rand_proba = rng.random((len(y_eval), n_classes))
    return {
        "majority_prior": {
            "top1_accuracy": round(top_k_accuracy(y_eval, prior_proba, 1), 4),
            "top3_accuracy": round(top_k_accuracy(y_eval, prior_proba, 3), 4),
            "macro_recall": round(1 / n_classes, 4),
        },
        "random": {
            "top1_accuracy": round(top_k_accuracy(y_eval, rand_proba, 1), 4),
            "top3_accuracy": round(top_k_accuracy(y_eval, rand_proba, 3), 4),
            "macro_recall_expected": round(1 / n_classes, 4),
        },
    }
