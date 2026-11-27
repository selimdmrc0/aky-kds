"""Değerlendirme metrikleri ve karar kuralları — baseline ve XGBoost için ortak (Rapor §6.4)."""
from __future__ import annotations

from typing import Callable, Iterable

import numpy as np
from sklearn.metrics import average_precision_score, confusion_matrix, log_loss, recall_score, roc_auc_score

CRITICAL_CLASSES = ["CARDIOLOGY", "NEPHROLOGY", "HEMATOLOGY"]


def top_k_accuracy(y_true: np.ndarray, proba: np.ndarray, k: int) -> float:
    """y_true: sınıf indeksleri, proba: (n, n_classes)."""
    topk = np.argsort(-proba, axis=1)[:, :k]
    return float((topk == y_true[:, None]).any(axis=1).mean())


def expected_calibration_error(y_true: np.ndarray, proba: np.ndarray, n_bins: int = 10) -> float:
    """Top-label ECE: güven aralıklarına göre |doğruluk - ortalama güven| ağırlıklı ortalaması."""
    if len(y_true) == 0:
        return 0.0
    conf = proba.max(axis=1)
    acc = (proba.argmax(axis=1) == y_true).astype(float)
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true)
    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        mask = (conf >= lo) & (conf <= hi if i == n_bins - 1 else conf < hi)
        cnt = int(mask.sum())
        if cnt > 0:
            ece += abs(float(acc[mask].mean()) - float(conf[mask].mean())) * (cnt / n)
    return float(ece)


def multiclass_log_loss(y_true: np.ndarray, proba: np.ndarray, n_classes: int | None = None) -> float:
    """Çok sınıflı log-loss (olasılık kalitesi)."""
    k = n_classes or proba.shape[1]
    p = np.clip(proba, 1e-15, 1.0)
    p = p / p.sum(axis=1, keepdims=True)
    return float(log_loss(y_true, p, labels=list(range(k))))


def apply_prior_adjustment(proba: np.ndarray, priors: np.ndarray, beta: float) -> np.ndarray:
    """Adım 1: kalibre olasılıkları sınıf taban oranına (prior**beta) göre ölçekler ve normalize eder.

    Not: Yalnızca sıralama/argmax karar kuralı için kullanılır; kullanıcıya
    gösterilen olasılıklar ham kalibre `proba` olarak kalır.
    """
    p = np.asarray(proba, dtype=float)
    if beta == 0.0:
        return p
    pr = np.clip(np.asarray(priors, dtype=float), 1e-12, 1.0)
    adj = p / (pr ** beta)
    s = adj.sum(axis=1, keepdims=True)
    return np.divide(adj, np.where(s > 0, s, 1.0))


def critical_lift_alerts(
    proba_row: np.ndarray,
    classes: list[str],
    priors: np.ndarray,
    lift_threshold: float = 3.0,
    min_prob: float = 0.08,
) -> list[dict]:
    """Adım 2: Kritik sınıflarda taban orana göre belirgin artış (lift) uyarıları."""
    alerts: list[dict] = []
    p = np.asarray(proba_row, dtype=float)
    pr = np.asarray(priors, dtype=float)
    for idx, cls in enumerate(classes):
        if cls not in CRITICAL_CLASSES:
            continue
        prob = float(p[idx])
        prior = max(float(pr[idx]), 1e-12)
        lift = prob / prior
        if prob >= min_prob and lift >= lift_threshold:
            alerts.append({
                "specialty": cls,
                "probability": prob,
                "prior": round(prior, 6),
                "lift": round(lift, 2),
            })
    alerts.sort(key=lambda item: item["lift"], reverse=True)
    return alerts


def bootstrap_ci(
    y_true: np.ndarray,
    proba: np.ndarray,
    metric_fn: Callable[[np.ndarray, np.ndarray], float],
    n_boot: int = 1000,
    alpha: float = 0.05,
    seed: int = 42,
) -> tuple[float, float]:
    """%95 (veya 1-alpha) bootstrap güven aralığı."""
    rng = np.random.default_rng(seed)
    n = len(y_true)
    vals = np.empty(n_boot, dtype=float)
    for b in range(n_boot):
        idx = rng.integers(0, n, size=n)
        vals[b] = metric_fn(y_true[idx], proba[idx])
    lo = float(np.quantile(vals, alpha / 2))
    hi = float(np.quantile(vals, 1 - alpha / 2))
    return round(lo, 4), round(hi, 4)


def coverage_error_curve(
    y_true: np.ndarray,
    proba: np.ndarray,
    thresholds: Iterable[float],
    eligible_mask: np.ndarray | None = None,
    decision_proba: np.ndarray | None = None,
) -> list[dict]:
    """Her eşik için otomatik öneri kapsaması ve otomatiklerde Top-1/Top-3 hata oranı.

    `decision_proba` verilmişse sıralama ve güven kontrolü (Top-1 seçimi) buna göre
    yapılır; `conf` seçilen Top-1 sınıfının kalibre `proba` değeridir.
    """
    n = len(y_true)
    dec = proba if decision_proba is None else decision_proba
    top1_idx = dec.argmax(axis=1)
    conf = proba[np.arange(n), top1_idx] if n > 0 else np.array([], dtype=float)
    top1_ok = top1_idx == y_true
    top3 = np.argsort(-dec, axis=1)[:, :3]
    top3_ok = (top3 == y_true[:, None]).any(axis=1)
    base_elig = np.ones(n, dtype=bool) if eligible_mask is None else np.asarray(eligible_mask, dtype=bool)

    rows = []
    for t in thresholds:
        auto = (conf >= t) & base_elig
        n_auto = int(auto.sum())
        cov = round(n_auto / n, 4) if n > 0 else 0.0
        if n_auto == 0:
            rows.append({
                "threshold": round(float(t), 2),
                "n_auto": 0,
                "coverage": cov,
                "top1_accuracy_auto": None,
                "top1_error_auto": None,
                "top3_accuracy_auto": None,
                "top3_error_auto": None,
            })
        else:
            acc1 = float(top1_ok[auto].mean())
            acc3 = float(top3_ok[auto].mean())
            rows.append({
                "threshold": round(float(t), 2),
                "n_auto": n_auto,
                "coverage": cov,
                "top1_accuracy_auto": round(acc1, 4),
                "top1_error_auto": round(1.0 - acc1, 4),
                "top3_accuracy_auto": round(acc3, 4),
                "top3_error_auto": round(1.0 - acc3, 4),
            })
    return rows


def evaluate(
    y_true: np.ndarray,
    proba: np.ndarray,
    classes: list[str],
    decision_proba: np.ndarray | None = None,
) -> dict:
    """Model değerlendirmesi.

    `decision_proba` verilirse Top-1/Top-3 sıralama ve recall'lar bundan;
    olasılık kalitesi (`log_loss`, `ece`, `auroc`, `ap`) her zaman gerçek
    kalibre `proba` üzerinden hesaplanır.
    """
    dec = proba if decision_proba is None else decision_proba
    y_pred = dec.argmax(axis=1)
    labels = list(range(len(classes)))
    per_class = recall_score(y_true, y_pred, labels=labels, average=None, zero_division=0)
    cm = confusion_matrix(y_true, y_pred, labels=labels)

    top3 = np.argsort(-dec, axis=1)[:, :3]
    top3_recalls: dict[str, float] = {}
    auroc_by_class: dict[str, float | None] = {}
    ap_by_class: dict[str, float | None] = {}
    for i, c in enumerate(classes):
        m = y_true == i
        top3_recalls[c] = round(float((top3[m] == i).any(axis=1).mean()), 4) if m.any() else 0.0
        yb = m.astype(int)
        if yb.min() < yb.max():
            auroc_by_class[c] = round(float(roc_auc_score(yb, proba[:, i])), 4)
            ap_by_class[c] = round(float(average_precision_score(yb, proba[:, i])), 4)
        else:
            auroc_by_class[c] = None
            ap_by_class[c] = None

    valid_auc = [v for v in auroc_by_class.values() if v is not None]
    crit_present = [c for c in CRITICAL_CLASSES if c in classes]
    return {
        "n": int(len(y_true)),
        "top1_accuracy": round(top_k_accuracy(y_true, dec, 1), 4),
        "top3_accuracy": round(top_k_accuracy(y_true, dec, 3), 4),
        "macro_recall": round(float(per_class.mean()), 4),
        "recall_by_class": {c: round(float(r), 4) for c, r in zip(classes, per_class)},
        "recall_critical_mean": round(float(np.mean([per_class[classes.index(c)] for c in crit_present])), 4),
        "top3_recall_by_class": top3_recalls,
        "top3_recall_critical_mean": round(float(np.mean([top3_recalls[c] for c in crit_present])), 4),
        "auroc_by_class": auroc_by_class,
        "macro_auroc": round(float(np.mean(valid_auc)), 4) if valid_auc else None,
        "ap_by_class": ap_by_class,
        "log_loss": round(multiclass_log_loss(y_true, proba, len(classes)), 4),
        "ece": round(expected_calibration_error(y_true, proba), 4),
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
