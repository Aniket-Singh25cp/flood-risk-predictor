from pathlib import Path

import pandas as pd

from data.build_camels_training import MODEL_FIELDS, label_streamflow, normalize_soil


def test_training_output_schema():
    assert MODEL_FIELDS == [
        "rain_1d",
        "rain_3d",
        "rain_7d",
        "river_level_m",
        "soil_saturation",
        "elevation_m",
        "flood",
    ]


def test_flood_threshold_uses_calibration_period_only():
    dates = pd.Series(list(pd.date_range("1980-01-01", periods=365)) + list(pd.date_range("2005-01-01", periods=2)))
    streamflow = pd.Series(list(range(1, 366)) + [10000.0, 20000.0])
    labels, threshold = label_streamflow(streamflow, dates)

    assert threshold == streamflow.iloc[:365].quantile(0.95)
    assert labels.iloc[-2:].tolist() == [1, 1]


def test_soil_normalization_uses_calibration_maximum():
    dates = pd.Series(pd.to_datetime(["1980-01-01", "2004-12-31", "2005-01-01"]))
    soil = pd.Series([10.0, 20.0, 50.0])
    normalized = normalize_soil(soil, dates)

    assert normalized.tolist() == [0.5, 1.0, 2.5]


def test_camels_report_documents_catchment_scope_and_proxy():
    report_path = Path(__file__).resolve().parents[2] / "data" / "camels_training_report.md"
    report = report_path.read_text(encoding="utf-8")

    assert "catchment-level" in report
    assert "not district-level" in report
    assert "gauge elevation proxy" in report
    assert "not observed river water height" in report
