import pandas as pd

from data import prepare_training
from data.prepare_training import MODEL_FIELDS


def test_training_schema_contains_only_model_fields():
    assert MODEL_FIELDS == [
        "rain_1d",
        "rain_3d",
        "rain_7d",
        "river_level_m",
        "soil_saturation",
        "elevation_m",
        "flood",
    ]


def test_collected_sources_fail_source_overlap_checks(tmp_path, monkeypatch):
    monkeypatch.setattr(prepare_training, "SOURCE_DIR", tmp_path)

    pd.DataFrame({"Data Acquisition Time": ["01-01-2024 00:00", "31-12-2025 00:00"]}).to_csv(
        tmp_path / "rwl_manual_hr_cwc_998_2021_2025.csv", index=False
    )
    pd.DataFrame(
        {
            "Start Date": ["01/01/2023", "01/01/2017"],
            "End Date": ["02/01/2023", "03/01/2017"],
            "State": ["Assam", "Bihar"],
        }
    ).to_csv(tmp_path / "India_Flood_Inventory_v3 (1).csv", index=False)
    pd.DataFrame({"Date": ["2018/06/01", "2018/06/02"], "DistrictName": ["A", "B"]}).to_csv(
        tmp_path / "sm_Bihar_2018.csv", index=False
    )
    (tmp_path / "CAMELS_IND_All_Catchments.zip").touch()

    stats = prepare_training.analyze()
    assert stats["cwc_inventory_overlap_events"] == 0
    assert stats["bihar_2018_ifi_events"] == 0
