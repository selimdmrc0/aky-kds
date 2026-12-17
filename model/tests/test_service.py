import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from service.main import ARTIFACT_DIR, app
from src.config import DATA_PROCESSED
from src.featurize import KEPT_LAB_CODES
from src.metrics import apply_prior_adjustment
from src.split import load_split

# Model dosyaları git'e girmez (bkz. .gitignore); yoksa servis testleri atlanır.
pytestmark = pytest.mark.skipif(
    not (ARTIFACT_DIR / "model.joblib").exists(),
    reason=f"Eğitilmiş model yok: {ARTIFACT_DIR}/model.joblib",
)


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _normal_labs_payload():
    vals = {
        "hgb": (14.0, "g/dL"),
        "hct": (42.0, "%"),
        "wbc": (6.5, "10^3/uL"),
        "plt": (250.0, "10^3/uL"),
        "mcv": (90.0, "fL"),
        "crea": (0.9, "mg/dL"),
        "bun": (14.0, "mg/dL"),
        "glu": (95.0, "mg/dL"),
        "alt": (20.0, "U/L"),
        "ast": (22.0, "U/L"),
        "na": (140.0, "mmol/L"),
        "k": (4.2, "mmol/L"),
        "ca": (9.4, "mg/dL"),
        "alb": (4.3, "g/dL"),
        "tbil": (0.6, "mg/dL"),
    }
    return [{"code": k, "value": v, "unit": u} for k, (v, u) in vals.items()]


def test_health_features_and_specialties(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["model_version"] == "xgb-nhanes-v2.0"

    feats = client.get("/v1/features")
    assert feats.status_code == 200
    assert len(feats.json()) == 47

    specs = client.get("/v1/specialties")
    assert specs.status_code == 200
    data = specs.json()
    assert len(data) == 7
    no_ref = [s for s in data if s["code"] == "NO_REFERRAL"][0]
    assert no_ref["is_referral"] is False


def test_predict_anemia_case_and_option_a_ordering(client):
    pred = app.state.predictor
    payload = {
        "age": 38,
        "sex": "FEMALE",
        "labs": [
            {"code": "hgb", "value": 9.2, "unit": "g/dL"},
            {"code": "hct", "value": 29.0, "unit": "%"},
            {"code": "mcv", "value": 70.0, "unit": "fL"},
            {"code": "crea", "value": 0.8, "unit": "mg/dL"},
            {"code": "glu", "value": 92.0, "unit": "mg/dL"},
        ],
    }
    r = client.post("/v1/predict", json=payload)
    assert r.status_code == 200
    body = r.json()
    assert len(body["top3"]) == 3
    # Seçenek A: sıralama probability / (prior ** beta) azalan olmalı; lift = probability / prior
    pri_map = dict(zip(pred.classes, pred.priors))
    scores = [x["probability"] / (pri_map[x["specialty"]] ** pred.beta) for x in body["top3"]]
    assert scores == sorted(scores, reverse=True)
    for item in body["top3"]:
        assert item["lift"] == pytest.approx(item["probability"] / pri_map[item["specialty"]], abs=0.02)
    assert any(x["code"] == "hgb" for x in body["rule_check"]["abnormal"])
    assert len(body["explanations"]) >= 1
    assert "nedensellik kanıtlamaz" in body["disclaimer"]
    assert "few_labs" in body["warnings"]


def test_critical_specialty_alert_triggers_manual_review(client):
    # Yüksek kreatinin (2.8 mg/dL) -> Nefroloji için yüksek olasılık ve lift uyarısı
    labs = _normal_labs_payload()
    for item in labs:
        if item["code"] == "crea":
            item["value"] = 2.8
    r = client.post("/v1/predict", json={"age": 58, "sex": "MALE", "labs": labs})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "MANUAL_REVIEW"
    assert len(body["critical_alerts"]) >= 1
    assert any(a["specialty"] == "NEPHROLOGY" for a in body["critical_alerts"])
    assert "critical_specialty_alert" in body["warnings"]


def test_validation_errors_return_422(client):
    r1 = client.post("/v1/predict", json={"age": 40, "sex": "MALE", "labs": [{"code": "unknown_x", "value": 1.0, "unit": "mg/dL"}]})
    assert r1.status_code == 422
    r2 = client.post("/v1/predict", json={"age": 40, "sex": "MALE", "labs": [{"code": "hgb", "value": 14.0, "unit": "mmol/L"}]})
    assert r2.status_code == 422
    r3 = client.post("/v1/predict", json={"age": 40, "sex": "MALE", "labs": [
        {"code": "hgb", "value": 14.0, "unit": "g/dL"},
        {"code": "hgb", "value": 13.0, "unit": "g/dL"},
    ]})
    assert r3.status_code == 422
    r4 = client.post("/v1/predict", json={"age": 40, "sex": "MALE", "labs": []})
    assert r4.status_code == 422


def test_normal_core_critical_and_age_warnings(client):
    r = client.post("/v1/predict", json={"age": 30, "sex": "MALE", "labs": _normal_labs_payload()})
    assert r.status_code == 200
    assert r.json()["rule_check"]["all_normal"] is True

    labs_crit = _normal_labs_payload()
    for item in labs_crit:
        if item["code"] == "hgb":
            item["value"] = 6.0
    r_crit = client.post("/v1/predict", json={"age": 30, "sex": "FEMALE", "labs": labs_crit})
    assert r_crit.status_code == 200
    bc = r_crit.json()
    assert bc["status"] == "MANUAL_REVIEW"
    assert "critical_value" in bc["warnings"]
    assert any(x["code"] == "hgb" for x in bc["rule_check"]["critical"])

    r_age = client.post("/v1/predict", json={"age": 15, "sex": "MALE", "labs": _normal_labs_payload()})
    assert r_age.status_code == 200
    assert "out_of_scope_age" in r_age.json()["warnings"]


def test_no_referral_with_abnormal_lab_forces_manual_review(client):
    labs = _normal_labs_payload() + [{"code": "tchol", "value": 260.0, "unit": "mg/dL"}]
    r = client.post("/v1/predict", json={"age": 28, "sex": "MALE", "labs": labs})
    assert r.status_code == 200
    body = r.json()
    assert body["rule_check"]["all_normal"] is False
    if body["top3"][0]["specialty"] == "NO_REFERRAL":
        assert body["status"] == "MANUAL_REVIEW"


def test_model_not_loaded_returns_503(client):
    saved = app.state.predictor
    try:
        app.state.predictor = None
        assert client.get("/health").status_code == 503
        assert client.post("/v1/predict", json={"age": 40, "sex": "MALE", "labs": _normal_labs_payload()}).status_code == 503
    finally:
        app.state.predictor = saved


def test_known_case_probability_regression(client):
    """Sürüm uyuşmazlığı kalibrasyonu bozarsa olasılıklar ~%99.9'a sıçrar; bunu yakalar.

    Beklenen değer scikit-learn 1.9.1 / xgboost 3.4.1 / shap 0.54.1 ile ölçüldü.
    Model yeniden eğitilirse bu değer güncellenmelidir.
    """
    if client.get("/health").json().get("model_version") != "xgb-nhanes-v2.0":
        pytest.skip("Regresyon değeri yalnızca xgb-nhanes-v2.0 için geçerli.")
    body = client.post(
        "/v1/predict",
        json={
            "age": 66,
            "sex": "MALE",
            "labs": [
                {"code": "hgb", "value": 7.5, "unit": "g/dL"},
                {"code": "crea", "value": 3.4, "unit": "mg/dL"},
            ],
        },
    ).json()
    top1 = body["top3"][0]
    assert top1["specialty"] == "NEPHROLOGY"
    assert top1["probability"] == pytest.approx(0.4092, abs=0.01)


@pytest.mark.skipif(
    not any(DATA_PROCESSED.glob("dataset_*.parquet")),
    reason="İşlenmiş veri seti yok (data/processed/dataset_*.parquet)",
)
def test_training_and_service_probability_consistency(client):
    pred = app.state.predictor
    units = {item["code"]: item["unit"] for item in client.get("/v1/features").json()}
    df = load_split("v2")
    va50 = df[df["split"] == "val"].head(50).reset_index(drop=True)
    direct_proba = pred.model.predict_proba(va50[pred.features].to_numpy(float))
    direct_scores = apply_prior_adjustment(direct_proba, pred.priors, pred.beta)

    for idx, row in va50.iterrows():
        labs = [
            {"code": code, "value": float(row[code]), "unit": units[code]}
            for code in KEPT_LAB_CODES
            if pd.notna(row[code])
        ]
        payload = {
            "age": int(row["age"]),
            "sex": "FEMALE" if int(row["sex_female"]) == 1 else "MALE",
            "labs": labs,
        }
        r = client.post("/v1/predict", json=payload)
        assert r.status_code == 200
        top3 = r.json()["top3"]
        expected_top3_idx = np.argsort(-direct_scores[idx])[:3]
        for item, cls_i in zip(top3, expected_top3_idx):
            assert item["specialty"] == pred.classes[int(cls_i)]
            assert item["probability"] == pytest.approx(float(direct_proba[idx, int(cls_i)]), abs=1e-9)
