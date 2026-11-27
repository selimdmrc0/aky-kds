"""FastAPI model servisi Pydantic şemaları (docs/model-servisi-sozlesmesi.md)."""
from __future__ import annotations

import math
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class LabInput(BaseModel):
    code: str = Field(min_length=1)
    value: float
    unit: str = Field(min_length=1)

    @field_validator("value")
    @classmethod
    def check_finite(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("Tahlil değeri sonlu bir sayı olmalıdır.")
        return float(v)


class PredictRequest(BaseModel):
    age: int = Field(ge=0, le=120)
    sex: Literal["MALE", "FEMALE"]
    labs: list[LabInput] = Field(min_length=1)

    @model_validator(mode="after")
    def check_unique_codes(self) -> "PredictRequest":
        codes = [item.code for item in self.labs]
        if len(codes) != len(set(codes)):
            raise ValueError("Aynı tahlil kodu bir istekte birden fazla kez gönderilemez.")
        return self


class Top3Item(BaseModel):
    specialty: str
    probability: float
    lift: float


class CriticalAlertItem(BaseModel):
    specialty: str
    probability: float
    prior: float
    lift: float


class AbnormalItem(BaseModel):
    code: str
    value: float
    low: float | None
    high: float | None
    flag: str


class RuleCheckResponse(BaseModel):
    all_normal: bool
    missing_required: list[str]
    abnormal: list[AbnormalItem]
    critical: list[AbnormalItem]


class ExplanationItem(BaseModel):
    rank: int
    feature: str
    value: float | None
    shap: float
    text: str


class PredictResponse(BaseModel):
    model_version: str
    status: Literal["AUTO_SUGGESTION", "MANUAL_REVIEW"]
    threshold: float
    top3: list[Top3Item]
    critical_alerts: list[CriticalAlertItem] = Field(default_factory=list)
    rule_check: RuleCheckResponse
    explanations: list[ExplanationItem]
    disclaimer: str
    warnings: list[str]


class RangeBounds(BaseModel):
    low: float | None
    high: float | None
    critical_low: float | None
    critical_high: float | None


class FeatureInfo(BaseModel):
    code: str
    name_tr: str
    unit: str
    required_core: bool
    ranges: dict[str, RangeBounds | None]


class SpecialtyInfo(BaseModel):
    code: str
    name_tr: str
    is_referral: bool
    is_critical: bool


class HealthResponse(BaseModel):
    status: str
    model_version: str
