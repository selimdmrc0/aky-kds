import numpy as np
import pytest

from src.metrics import (
    apply_prior_adjustment,
    bootstrap_ci,
    coverage_error_curve,
    critical_lift_alerts,
    evaluate,
    expected_calibration_error,
    multiclass_log_loss,
    top_k_accuracy,
)


def test_ece_perfect_and_overconfident():
    y = np.array([0, 0, 1, 1])
    # Güven = 0.5, doğruluk = 0.5 -> ECE = 0
    proba_cal = np.array([[0.5, 0.5], [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]])
    assert expected_calibration_error(y, proba_cal) == pytest.approx(0.0, abs=1e-9)

    # Tümü yanlış ama %99 güvenli -> ECE = 0.99
    proba_bad = np.array([[0.01, 0.99], [0.01, 0.99], [0.99, 0.01], [0.99, 0.01]])
    assert expected_calibration_error(y, proba_bad) == pytest.approx(0.99, abs=1e-9)


def test_topk_and_log_loss():
    y = np.array([0, 2, 1])
    proba = np.array([
        [0.7, 0.2, 0.1],
        [0.6, 0.3, 0.1],  # sınıf 2, 3. sırada -> top1 yanlış, top3 doğru
        [0.1, 0.8, 0.1],
    ])
    assert top_k_accuracy(y, proba, 1) == pytest.approx(2 / 3)
    assert top_k_accuracy(y, proba, 3) == pytest.approx(1.0)
    ll = multiclass_log_loss(y, proba)
    assert ll > 0.0


def test_coverage_error_curve_and_mask():
    y = np.array([0, 1, 0, 2])
    proba = np.array([
        [0.90, 0.05, 0.05],  # doğru, conf=0.90
        [0.80, 0.15, 0.05],  # yanlış, conf=0.80 (top3 doğru)
        [0.60, 0.30, 0.10],  # doğru, conf=0.60
        [0.40, 0.35, 0.25],  # yanlış, conf=0.40
    ])
    curve = coverage_error_curve(y, proba, [0.50, 0.85, 0.95])
    assert curve[0]["n_auto"] == 3 and curve[0]["coverage"] == pytest.approx(0.75)
    assert curve[0]["top1_error_auto"] == pytest.approx(1 / 3, abs=1e-4)
    assert curve[1]["n_auto"] == 1 and curve[1]["top1_error_auto"] == pytest.approx(0.0)
    assert curve[2]["n_auto"] == 0 and curve[2]["top1_error_auto"] is None

    # eligible_mask ilk satırı dışlarsa t=0.85'te n_auto=0 olur
    mask = np.array([False, True, True, True])
    curve_m = coverage_error_curve(y, proba, [0.85], eligible_mask=mask)
    assert curve_m[0]["n_auto"] == 0


def test_bootstrap_ci_bounds():
    y = np.array([0, 1, 0, 1, 0, 1, 0, 1])
    proba = np.tile([0.9, 0.1], (8, 1))  # yalnızca yarısı doğru
    lo, hi = bootstrap_ci(y, proba, lambda yt, pr: top_k_accuracy(yt, pr, 1), n_boot=200, seed=42)
    assert 0.0 <= lo <= 0.5 <= hi <= 1.0


def test_prior_adjustment_critical_alerts_and_step5_metrics():
    classes = ["CARDIOLOGY", "NEPHROLOGY", "HEMATOLOGY", "NO_REFERRAL"]
    priors = np.array([0.05, 0.03, 0.05, 0.87])
    # CARDIOLOGY olasılığı %30 (6x prior) ama NO_REFERRAL %55
    proba = np.array([
        [0.30, 0.05, 0.10, 0.55],
        [0.02, 0.01, 0.02, 0.95],
        [0.05, 0.40, 0.05, 0.50],
        [0.05, 0.05, 0.50, 0.40],
    ])
    y = np.array([0, 3, 1, 2])
    adj = apply_prior_adjustment(proba, priors, beta=0.75)
    assert adj.argmax(axis=1)[0] == 0  # CARDIOLOGY öne geçer
    assert adj.sum(axis=1)[0] == pytest.approx(1.0)

    alerts = critical_lift_alerts(proba[0], classes, priors, lift_threshold=3.0, min_prob=0.08)
    assert [a["specialty"] for a in alerts] == ["CARDIOLOGY"]
    assert alerts[0]["lift"] == pytest.approx(6.0)
    assert critical_lift_alerts(proba[1], classes, priors, lift_threshold=3.0, min_prob=0.08) == []

    res = evaluate(y, proba, classes, decision_proba=adj)
    assert res["macro_auroc"] is not None
    assert res["top3_recall_by_class"]["CARDIOLOGY"] == 1.0
    assert res["recall_by_class"]["CARDIOLOGY"] == 1.0  # decision_proba üzerinden

