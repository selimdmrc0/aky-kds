"""FastAPI tahmin servisi (Aşama 3 / Hafta 9).

Çalıştırma (model/ klasöründen):
    uvicorn service.main:app --reload --port 8000
"""
from __future__ import annotations

import hmac
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Request

from src.config import ARTIFACTS
from src.features import DERIVED, FEATURE_BY_CODE
from src.featurize import KEPT_LAB_CODES
from src.labels import CLASS_NAMES_TR, CLASSES
from src.metrics import CRITICAL_CLASSES
from src.reference import REQUIRED_CORE, get_range

from .predictor import InputValidationError, ModelPredictor
from .schemas import FeatureInfo, HealthResponse, PredictRequest, PredictResponse, RangeBounds, SpecialtyInfo

# Varsayılan model v2'dir. v2 yoksa servis eski modele sessizce geçmez, 503 döner;
# başka bir modeli kullanmak için AKY_MODEL_DIR açıkça verilmelidir.
DEFAULT_ARTIFACT_DIR = ARTIFACTS / "xgb_v2"
ARTIFACT_DIR = Path(os.environ.get("AKY_MODEL_DIR", str(DEFAULT_ARTIFACT_DIR)))


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        app.state.predictor = ModelPredictor(ARTIFACT_DIR)
    except FileNotFoundError:
        app.state.predictor = None
    yield


app = FastAPI(
    title="AKY-KDS Model Servisi",
    description="Laboratuvar sonuçlarından Top-3 uzmanlık yönlendirme önerisi, kalibre güven skoru, kritik sınıf uyarısı ve SHAP gerekçesi üreten tahmin servisi.",
    version="2.0.0",
    lifespan=lifespan,
)


def _get_predictor(request: Request) -> ModelPredictor:
    pred = getattr(request.app.state, "predictor", None)
    if pred is None:
        raise HTTPException(status_code=503, detail="Model yüklenmedi.")
    return pred


@app.get("/health", response_model=HealthResponse)
def health(request: Request):
    pred = _get_predictor(request)
    return HealthResponse(status="ok", model_version=pred.model_version)


def require_service_key(x_service_key: str | None = Header(default=None)) -> None:
    """MODEL_SERVICE_KEY tanımlıysa tahmin ucu yalnızca bu anahtarı gönderen backend'e açıktır.

    Tanımlı değilse (yerel geliştirme) kontrol yapılmaz. Sağlık ve katalog uçları açıktır;
    tahlil değeri yalnızca /v1/predict'e gider.
    """
    expected = os.environ.get("MODEL_SERVICE_KEY", "")
    if not expected:
        return
    if not x_service_key or not hmac.compare_digest(x_service_key.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Geçersiz veya eksik servis anahtarı.")


@app.post("/v1/predict", response_model=PredictResponse, dependencies=[Depends(require_service_key)])
def predict(req: PredictRequest, request: Request):
    pred = _get_predictor(request)
    try:
        return pred.predict(req)
    except InputValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/v1/features", response_model=list[FeatureInfo])
def list_features():
    items: list[FeatureInfo] = []
    for code in KEPT_LAB_CODES:
        if code in FEATURE_BY_CODE:
            f = FEATURE_BY_CODE[code]
            name_tr, unit = f.name_tr, f.unit
        else:
            name_tr, unit = DERIVED[code]
        r_m = get_range(code, "M")
        r_f = get_range(code, "F")
        items.append(
            FeatureInfo(
                code=code,
                name_tr=name_tr,
                unit=unit,
                required_core=code in REQUIRED_CORE,
                ranges={
                    "M": RangeBounds(**r_m) if r_m else None,
                    "F": RangeBounds(**r_f) if r_f else None,
                },
            )
        )
    return items


@app.get("/v1/specialties", response_model=list[SpecialtyInfo])
def list_specialties():
    return [
        SpecialtyInfo(
            code=code,
            name_tr=CLASS_NAMES_TR[code],
            is_referral=code != "NO_REFERRAL",
            is_critical=code in CRITICAL_CLASSES,
        )
        for code in CLASSES
    ]
