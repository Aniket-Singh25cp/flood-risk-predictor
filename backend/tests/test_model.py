from __future__ import annotations

import joblib
import pandas as pd
import pytest
from sklearn.linear_model import LogisticRegression

from backend.app.model import MODEL_PATH, ModelPredictor


def test_missing_artifact_uses_heuristic_identity():
    predictor = ModelPredictor(MODEL_PATH.parent / "missing.joblib")
    predictor.load()

    assert predictor.predict({"rain_1d": 50}) is None
    assert predictor.model_version == "heuristic-0.1"
    assert predictor.threshold == 0.5


def test_real_artifact_is_loaded_and_uses_its_threshold(tmp_path):
    artifact_path = tmp_path / "model.joblib"
    model = LogisticRegression().fit(pd.DataFrame({"rain_1d": [0, 1, 2, 3]}), [0, 0, 1, 1])
    joblib.dump(
        {
            "model": model,
            "features": ["rain_1d"],
            "threshold": 0.8,
            "name": "test-model",
        },
        artifact_path,
    )

    predictor = ModelPredictor(artifact_path)
    predictor.load()

    low_probability = predictor.predict({"rain_1d": 0})
    high_probability = predictor.predict({"rain_1d": 3})

    assert low_probability is not None and low_probability < 0.8
    assert high_probability is not None and high_probability >= 0.8
    assert predictor.is_flood(low_probability) is False
    assert predictor.is_flood(high_probability) is True
    assert predictor.threshold == 0.8
    assert predictor.model_version == "test-model"


def test_missing_features_use_only_explicit_artifact_defaults(tmp_path):
    artifact_path = tmp_path / "model.joblib"
    model = LogisticRegression().fit(
        pd.DataFrame({"rain_1d": [0, 1, 2, 3], "river_level_m": [2, 2, 4, 4]}),
        [0, 0, 1, 1],
    )
    joblib.dump(
        {
            "model": model,
            "features": ["rain_1d", "river_level_m"],
            "threshold": 0.5,
            "name": "test-model",
            "feature_defaults": {"river_level_m": 3.0},
            "provenance": "synthetic-benchmark-v1",
        },
        artifact_path,
    )
    predictor = ModelPredictor(artifact_path)
    predictor.load()

    estimate = predictor.predict({"rain_1d": 1.5, "river_level_m": None})
    expected = model.predict_proba(pd.DataFrame({"rain_1d": [1.5], "river_level_m": [3.0]}))[0, 1]

    assert estimate == expected
    assert predictor.provenance == "synthetic-benchmark-v1"


def test_missing_model_feature_without_default_is_an_error(tmp_path):
    artifact_path = tmp_path / "model.joblib"
    model = LogisticRegression().fit(
        pd.DataFrame({"rain_1d": [0, 1, 2, 3], "river_level_m": [2, 2, 4, 4]}),
        [0, 0, 1, 1],
    )
    joblib.dump(
        {"model": model, "features": ["rain_1d", "river_level_m"], "threshold": 0.5, "name": "test-model"},
        artifact_path,
    )
    predictor = ModelPredictor(artifact_path)
    predictor.load()

    with pytest.raises(ValueError, match="has no default"):
        predictor.predict({"rain_1d": 1.5})
