"""Model servisi anahtarı: model dosyası olmadan da çalışan testler."""
from fastapi.testclient import TestClient

from service.main import app

PAYLOAD = {"age": 40, "sex": "MALE", "labs": [{"code": "hgb", "value": 14.0, "unit": "g/dL"}]}


def test_predict_requires_key_when_configured(monkeypatch):
    monkeypatch.setenv("MODEL_SERVICE_KEY", "gizli-anahtar")
    with TestClient(app) as c:
        assert c.post("/v1/predict", json=PAYLOAD).status_code == 401
        assert c.post("/v1/predict", json=PAYLOAD, headers={"X-Service-Key": "yanlis"}).status_code == 401
        ok = c.post("/v1/predict", json=PAYLOAD, headers={"X-Service-Key": "gizli-anahtar"})
        # Anahtar doğruysa istek modele ulaşır (model dosyası yoksa 503, varsa 200)
        assert ok.status_code in (200, 503)


def test_no_key_configured_keeps_local_dev_open(monkeypatch):
    monkeypatch.delenv("MODEL_SERVICE_KEY", raising=False)
    with TestClient(app) as c:
        assert c.post("/v1/predict", json=PAYLOAD).status_code in (200, 503)
