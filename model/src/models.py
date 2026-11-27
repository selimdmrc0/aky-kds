"""Paylaşılan model sınıfları (pickle kararlılığı için tek modülde tutulur)."""
from __future__ import annotations

import numpy as np
import xgboost as xgb
from sklearn.base import BaseEstimator, ClassifierMixin

from .config import RANDOM_STATE


class WeightedXGBClassifier(BaseEstimator, ClassifierMixin):
    """Yumuşatılmış ters-frekans sınıf ağırlıklı XGBoost sarmalayıcısı.

    CalibratedClassifierCV ile kullanıldığında `sample_weight` yalnızca içteki
    XGBoost eğitimine uygulanır; kalibratör gerçek sınıf frekanslarıyla öğrenir.
    """

    def __init__(
        self,
        n_estimators: int = 200,
        max_depth: int = 3,
        learning_rate: float = 0.05,
        min_child_weight: float = 3.0,
        subsample: float = 0.8,
        colsample_bytree: float = 0.8,
        reg_lambda: float = 2.0,
        reg_alpha: float = 0.0,
        gamma: float = 0.0,
        alpha: float = 0.5,
        n_classes: int = 7,
        random_state: int = RANDOM_STATE,
    ) -> None:
        self.n_estimators = n_estimators
        self.max_depth = max_depth
        self.learning_rate = learning_rate
        self.min_child_weight = min_child_weight
        self.subsample = subsample
        self.colsample_bytree = colsample_bytree
        self.reg_lambda = reg_lambda
        self.reg_alpha = reg_alpha
        self.gamma = gamma
        self.alpha = alpha
        self.n_classes = n_classes
        self.random_state = random_state

    def _class_weights(self, y: np.ndarray) -> np.ndarray:
        counts = np.bincount(y, minlength=self.n_classes).clip(min=1)
        w = (len(y) / (self.n_classes * counts)) ** self.alpha
        return w[y]

    def fit(self, X: np.ndarray, y: np.ndarray):
        y_arr = np.asarray(y, dtype=int)
        self.classes_ = np.arange(self.n_classes)
        sw = self._class_weights(y_arr) if self.alpha > 0 else None
        self.model_ = xgb.XGBClassifier(
            objective="multi:softprob",
            num_class=self.n_classes,
            tree_method="hist",
            eval_metric="mlogloss",
            n_estimators=self.n_estimators,
            max_depth=self.max_depth,
            learning_rate=self.learning_rate,
            min_child_weight=self.min_child_weight,
            subsample=self.subsample,
            colsample_bytree=self.colsample_bytree,
            reg_lambda=self.reg_lambda,
            reg_alpha=self.reg_alpha,
            gamma=self.gamma,
            random_state=self.random_state,
            n_jobs=-1,
        )
        self.model_.fit(X, y_arr, sample_weight=sw, verbose=False)
        return self

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        return self.model_.predict_proba(X)

    def predict(self, X: np.ndarray) -> np.ndarray:
        return self.classes_[np.argmax(self.predict_proba(X), axis=1)]

    def get_booster(self) -> xgb.Booster:
        return self.model_.get_booster()
