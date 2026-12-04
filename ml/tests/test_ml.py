import joblib
import pandas as pd
import pytest

from ml.src.evaluate import metrics_at_threshold, pick_threshold_for_recall
from ml.src.features import add_rain_windows


def test_rain_windows_are_per_district_and_use_past_only():
    df = pd.DataFrame(
        {
            "district_id": [1, 1, 1, 2, 2],
            "date": pd.to_datetime(["2026-07-01", "2026-07-02", "2026-07-03"] + ["2026-07-01", "2026-07-02"]),
            "rain_mm": [10, 20, 30, 100, 200],
        }
    )
    out = add_rain_windows(df)
    d1 = out[out.district_id == 1].reset_index(drop=True)
    assert list(d1["rain_1d"]) == [10, 20, 30]
    assert list(d1["rain_3d"]) == [10, 30, 60]
    d2 = out[out.district_id == 2].reset_index(drop=True)
    assert list(d2["rain_3d"]) == [100, 300]  # district 2 does not see district 1 rain


def test_metrics_counts_false_negatives():
    y = [1, 1, 0, 0]
    p = [0.9, 0.2, 0.1, 0.6]
    m = metrics_at_threshold(y, p, 0.5)
    assert (m["tp"], m["fn"], m["fp"], m["tn"]) == (1, 1, 1, 1)
    assert m["recall"] == 0.5


def test_threshold_meets_min_recall():
    y = [1, 1, 1, 1, 0, 0, 0, 0]
    p = [0.9, 0.8, 0.7, 0.3, 0.6, 0.2, 0.1, 0.05]
    t = pick_threshold_for_recall(y, p, min_recall=0.75)
    assert metrics_at_threshold(y, p, t)["recall"] >= 0.75


def test_pipeline_runs_on_synthetic_data_without_saving():
    from ml.src.train import (  # needs imbalanced-learn; imported here so other tests run without it
        make_synthetic,
        run,
    )

    df = make_synthetic(n=1500)
    assert 0.02 < df["flood"].mean() < 0.12  # imbalanced on purpose
    out = run(df, save=False)
    assert out["best"] in out["results"]
    assert all(0 <= m["recall"] <= 1 for m in out["results"].values())


def test_synthetic_benchmark_has_complete_features_and_explicit_provenance():
    from ml.src.train import FEATURES, SYNTHETIC_PROVENANCE, make_synthetic

    df = make_synthetic(n=500)

    assert set([*FEATURES, "flood", "data_provenance"]).issubset(df.columns)
    assert df["data_provenance"].eq(SYNTHETIC_PROVENANCE).all()
    assert (df["rain_1d"] <= df["rain_3d"]).all()
    assert (df["rain_3d"] <= df["rain_7d"]).all()
    assert df[FEATURES].notna().all().all()


def test_committed_synthetic_benchmark_trains_without_writing_production_artifact():
    from ml.src.train import SYNTHETIC_OUTPUT_PATH, SYNTHETIC_PROVENANCE, run

    df = pd.read_csv(SYNTHETIC_OUTPUT_PATH)
    assert df["data_provenance"].eq(SYNTHETIC_PROVENANCE).all()

    result = run(df, save=False)

    assert result["best"] in result["results"]
    for metrics in result["results"].values():
        assert {"recall", "precision", "f1", "roc_auc", "pr_auc", "tp", "fp", "fn", "tn"} <= set(metrics)


def test_synthetic_benchmark_cannot_be_saved_as_production_model(tmp_path, monkeypatch):
    from ml.src import train

    model_path = tmp_path / "model.joblib"
    monkeypatch.setattr(train, "MODEL_PATH", model_path)

    with pytest.raises(ValueError, match="cannot be saved to the production model artifact"):
        train.run(train.make_synthetic(n=500), save=True)

    assert not model_path.exists()


def test_committed_benchmark_saves_separate_synthetic_demo_artifact(tmp_path, monkeypatch):
    from ml.src import train

    demo_path = tmp_path / "synthetic_demo_model.joblib"
    production_path = tmp_path / "model.joblib"
    monkeypatch.setattr(train, "DEMO_MODEL_PATH", demo_path)
    monkeypatch.setattr(train, "MODEL_PATH", production_path)
    df = pd.read_csv(train.SYNTHETIC_OUTPUT_PATH)

    result = train.run(df, save=True, demo_model=True)

    artifact = joblib.load(demo_path)
    assert result["best"] in result["results"]
    assert artifact["name"] == "synthetic-benchmark-demo-v1"
    assert artifact["provenance"] == train.SYNTHETIC_PROVENANCE
    assert set(artifact["features"]) == set(train.FEATURES)
    assert set(artifact["feature_defaults"]) == set(train.FEATURES)
    assert not production_path.exists()


def test_training_split_uses_metadata_dates():
    from ml.src.train import split_data

    X = pd.DataFrame({"feature": range(8)})
    y = pd.Series([0, 1] * 4)
    metadata = pd.DataFrame(
        {
            "date": [
                "2000-01-01",
                "2000-01-02",
                "2005-01-01",
                "2005-01-02",
                "2010-01-01",
                "2010-01-02",
                "2013-01-01",
                "2013-01-02",
            ]
        }
    )

    X_train, X_validation, X_test, _, _, _ = split_data(X, y, metadata)

    assert X_train["feature"].tolist() == [0, 1]
    assert X_validation["feature"].tolist() == [2, 3, 4, 5]
    assert X_test["feature"].tolist() == [6, 7]


def test_training_split_rejects_dates_before_supported_period():
    from ml.src.train import split_data

    X = pd.DataFrame({"feature": [0]})
    y = pd.Series([0])
    metadata = pd.DataFrame({"date": ["1979-12-31"]})

    with pytest.raises(ValueError, match="within 1980-01-01 through 2020-12-31"):
        split_data(X, y, metadata)


def test_model_selection_uses_validation_metrics():
    from ml.src.train import select_best_model

    validation_results = {
        "model_a": {"pr_auc": 0.80},
        "model_b": {"pr_auc": 0.60},
    }
    test_results = {
        "model_a": {"pr_auc": 0.40},
        "model_b": {"pr_auc": 0.90},
    }

    best = select_best_model(validation_results)
    assert best == "model_a"
    assert best != max(test_results, key=lambda name: test_results[name]["pr_auc"])


def test_real_training_rejects_missing_model_features():
    from ml.src.train import make_synthetic, run

    df = make_synthetic(n=200)
    df["river_level_m"] = float("nan")
    try:
        run(df, save=False)
    except ValueError as exc:
        assert "missing values" in str(exc)
    else:
        raise AssertionError("run() accepted missing model features")
