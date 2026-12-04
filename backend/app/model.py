from __future__ import annotations

import math
from numbers import Real
from pathlib import Path
from typing import Any

import joblib
import pandas as pd

MODEL_PATH = Path(__file__).resolve().parents[2] / "ml" / "models" / "model.joblib"
DEMO_MODEL_PATH = Path(__file__).resolve().parents[2] / "ml" / "models" / "synthetic_demo_model.joblib"
DEFAULT_THRESHOLD = 0.5


class ModelPredictor:
    """Load and run the optional ML artifact."""

    def __init__(self, path: Path = MODEL_PATH) -> None:
        self.path = path
        self._model: Any = None
        self.features: list[str] = []
        self.name = "heuristic"
        self.threshold = DEFAULT_THRESHOLD
        self.provenance: str | None = None
        self.feature_defaults: dict[str, float] = {}

    def load(self) -> None:
        if not self.path.is_file():
            self._model = None
            self.features = []
            self.name = "heuristic"
            self.threshold = DEFAULT_THRESHOLD
            self.provenance = None
            self.feature_defaults = {}
            return

        artifact = joblib.load(self.path)
        if not isinstance(artifact, dict):
            raise ValueError("model artifact must be a dictionary")
        missing = {"model", "features", "threshold", "name"} - artifact.keys()
        if missing:
            raise ValueError(f"model artifact missing keys: {sorted(missing)}")

        threshold = artifact["threshold"]
        if isinstance(threshold, bool) or not isinstance(threshold, Real):
            raise ValueError("model artifact threshold must be a number between 0 and 1")
        threshold = float(threshold)
        if not math.isfinite(threshold) or not 0.0 <= threshold <= 1.0:
            raise ValueError("model artifact threshold must be a number between 0 and 1")

        self._model = artifact["model"]
        self.features = list(artifact["features"])
        self.name = str(artifact["name"])
        self.threshold = threshold
        provenance = artifact.get("provenance")
        if provenance is not None and not isinstance(provenance, str):
            raise ValueError("model artifact provenance must be a string")
        self.provenance = provenance

        defaults = artifact.get("feature_defaults", {})
        if not isinstance(defaults, dict):
            raise ValueError("model artifact feature_defaults must be a dictionary")
        self.feature_defaults = {}
        for feature, value in defaults.items():
            if isinstance(value, bool) or not isinstance(value, Real) or not math.isfinite(float(value)):
                raise ValueError("model artifact feature defaults must be finite numbers")
            self.feature_defaults[str(feature)] = float(value)

    @property
    def model_version(self) -> str:
        return self.name if self._model is not None else "heuristic-0.1"

    def is_flood(self, probability: float) -> bool:
        return probability >= self.threshold

    def predict(self, values: dict[str, float | None]) -> float | None:
        if self._model is None:
            return None

        row = {}
        for feature in self.features:
            value = values.get(feature)
            if value is None:
                if feature not in self.feature_defaults:
                    raise ValueError(f"model input {feature!r} is missing and has no default")
                value = self.feature_defaults[feature]
            row[feature] = float(value)
        frame = pd.DataFrame([row], columns=self.features)
        probabilities = self._model.predict_proba(frame)[:, 1]
        probability = float(probabilities[0])
        return min(1.0, max(0.0, probability))
