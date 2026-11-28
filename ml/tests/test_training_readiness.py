from data.prepare_training import MODEL_FIELDS, analyze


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


def test_collected_sources_fail_source_overlap_checks():
    stats = analyze()
    assert stats["cwc_inventory_overlap_events"] == 0
    assert stats["bihar_2018_ifi_events"] == 0
