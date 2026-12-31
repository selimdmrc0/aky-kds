"""Model servisi tahmin ve kural kontrolü katmanı."""
from __future__ import annotations

import json
import os
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from src.explain import ShapExplainer
from src.features import DERIVED, FEATURE_BY_CODE
from src.featurize import KEPT_LAB_CODES, build_feature_row
from src.metrics import apply_prior_adjustment, critical_lift_alerts
from src.reasoning import DISCLAIMER, build_explanations
from src.reference import REQUIRED_CORE, check as rule_check, get_range

from .schemas import (
    AbnormalItem,
    CriticalAlertItem,
    ExplanationItem,
    PredictRequest,
    PredictResponse,
    RuleCheckResponse,
    Top3Item,
)


class InputValidationError(ValueError):
    """Bilinmeyen tahlil kodu veya birim uyuşmazlığı (HTTP 422)."""


def expected_units() -> dict[str, str]:
    units: dict[str, str] = {}
    for code in KEPT_LAB_CODES:
        if code in FEATURE_BY_CODE:
            units[code] = FEATURE_BY_CODE[code].unit
        elif code in DERIVED:
            units[code] = DERIVED[code][1]
    return units


EXPECTED_UNITS = expected_units()


# metadata.json → library_versions anahtarı : pip paket adı.
# Bu kütüphanelerin sürümü modelin kaydedildiği sürümle birebir aynı olmalıdır;
# aksi halde joblib ile yüklenen kalibre model sessizce hatalı olasılık üretebilir.
PINNED_LIBRARIES = {"scikit_learn": "scikit-learn", "xgboost": "xgboost", "shap": "shap"}
SKIP_VERSION_CHECK_ENV = "AKY_SKIP_VERSION_CHECK"


class LibraryVersionMismatchError(RuntimeError):
    """Kurulu ML kütüphanesi sürümü modelin eğitildiği sürümden farklı."""


def check_library_versions(meta: dict) -> list[str]:
    """Kurulu sürümleri metadata ile karşılaştırır; uyuşmazlıkların listesini döndürür."""
    expected: dict = meta.get("library_versions", {}) or {}
    problems: list[str] = []
    for meta_key, dist_name in PINNED_LIBRARIES.items():
        want = expected.get(meta_key)
        if not want:
            continue
        try:
            have = version(dist_name)
        except PackageNotFoundError:
            have = "kurulu değil"
        if have != want:
            problems.append(f"{dist_name}: model {want} ile eğitildi, kurulu sürüm {have}")
    return problems


class ModelPredictor:
    def __init__(self, artifact_dir: Path) -> None:
        meta_path = artifact_dir / "metadata.json"
        model_path = artifact_dir / "model.joblib"
        booster_path = artifact_dir / "booster.json"
        if not (meta_path.exists() and model_path.exists() and booster_path.exists()):
            raise FileNotFoundError(f"Model dosyaları eksik: {artifact_dir}")

        self.meta: dict = json.loads(meta_path.read_text(encoding="utf-8"))
        mismatches = check_library_versions(self.meta)
        if mismatches and os.environ.get(SKIP_VERSION_CHECK_ENV) != "1":
            raise LibraryVersionMismatchError(
                "Kütüphane sürümü uyuşmazlığı, model yüklenmedi: "
                + "; ".join(mismatches)
                + ". `pip install -r requirements-service.txt` ile doğru sürümleri kurun "
                + f"(bilerek geçmek için {SKIP_VERSION_CHECK_ENV}=1)."
            )
        bundle: dict = joblib.load(model_path)
        self.model = bundle["model"]
        self.features: list[str] = bundle["features"]
        self.classes: list[str] = bundle["classes"]
        self.model_version: str = self.meta.get("model_version", "xgb-nhanes-v2.0")
        self.threshold: float = float(self.meta.get("threshold", 0.75))

        if "class_priors" in self.meta:
            self.priors = np.array([self.meta["class_priors"][c] for c in self.classes], dtype=float)
        else:
            self.priors = np.ones(len(self.classes), dtype=float) / len(self.classes)
        self.beta: float = float(self.meta.get("decision_beta", 0.0))
        self.critical_lift_threshold: float = float(self.meta.get("critical_lift_threshold", 3.0))
        self.critical_min_prob: float = float(self.meta.get("critical_min_prob", 0.08))

        self.explainer = ShapExplainer(booster_path, self.features, self.classes)

    def predict(self, req: PredictRequest) -> PredictResponse:
        labs_map: dict[str, float] = {}
        for item in req.labs:
            if item.code not in EXPECTED_UNITS:
                raise InputValidationError(f"Bilinmeyen veya desteklenmeyen tahlil kodu: {item.code}")
            exp_unit = EXPECTED_UNITS[item.code]
            if item.unit != exp_unit:
                raise InputValidationError(
                    f"'{item.code}' için birim uyuşmazlığı: beklenen '{exp_unit}', gelen '{item.unit}'."
                )
            labs_map[item.code] = item.value

        X_row, resolved = build_feature_row(req.age, req.sex, labs_map, self.features)
        proba = self.model.predict_proba(X_row)[0]

        # Seçenek A: sıralama öncül-düzeltmeli skorla, görüntülenen olasılık gerçek kalibre proba
        scores = apply_prior_adjustment(proba[None, :], self.priors, self.beta)[0]
        order = np.argsort(-scores)[:3]
        top3 = [
            Top3Item(
                specialty=self.classes[int(idx)],
                probability=float(proba[int(idx)]),
                lift=round(float(proba[int(idx)] / max(self.priors[int(idx)], 1e-12)), 2),
            )
            for idx in order
        ]

        raw_alerts = critical_lift_alerts(
            proba, self.classes, self.priors, self.critical_lift_threshold, self.critical_min_prob
        )
        critical_alerts = [CriticalAlertItem(**a) for a in raw_alerts]

        sex_short = "F" if req.sex == "FEMALE" else "M"
        # Kural katmanı yaşa özel referans aralıklarını kullanır (modelin girdi özellikleri değişmez).
        rc = rule_check(resolved, sex_short, age=req.age)

        def _build_item(code: str) -> AbnormalItem:
            rng = get_range(code, sex_short, req.age) or {}
            return AbnormalItem(
                code=code,
                value=float(resolved[code]),
                low=rng.get("low"),
                high=rng.get("high"),
                flag=rc["flags"][code],
            )

        abnormal_items = [_build_item(c) for c in rc["abnormal"]]
        critical_items = [_build_item(c) for c in rc["critical"]]

        warnings: list[str] = []
        if req.age < 20:
            warnings.append("out_of_scope_age")
        core_present = sum(1 for c in REQUIRED_CORE if c in resolved)
        if core_present < (len(REQUIRED_CORE) / 2):
            warnings.append("few_labs")
        if critical_items:
            warnings.append("critical_value")
        if critical_alerts:
            warnings.append("critical_specialty_alert")

        top1 = top3[0]
        needs_manual = (
            top1.probability < self.threshold
            or (top1.specialty == "NO_REFERRAL" and not rc["all_normal"])
            or bool(critical_items)
            or bool(critical_alerts)
        )
        status = "MANUAL_REVIEW" if needs_manual else "AUTO_SUGGESTION"

        top1_idx = int(order[0])
        shap_vec = self.explainer.explain_row(X_row, top1_idx)
        row_vals = {
            f: (None if pd.isna(X_row.iloc[0][f]) else float(X_row.iloc[0][f]))
            for f in self.features
        }
        raw_reasons = build_explanations(
            self.features, row_vals, shap_vec, top1.specialty, sex_short, top_k=3, age=req.age
        )
        explanations = [ExplanationItem(**r) for r in raw_reasons]

        return PredictResponse(
            model_version=self.model_version,
            status=status,
            threshold=self.threshold,
            top3=top3,
            critical_alerts=critical_alerts,
            rule_check=RuleCheckResponse(
                all_normal=rc["all_normal"],
                missing_required=rc["missing_required"],
                abnormal=abnormal_items,
                critical=critical_items,
            ),
            explanations=explanations,
            disclaimer=DISCLAIMER,
            warnings=warnings,
        )
