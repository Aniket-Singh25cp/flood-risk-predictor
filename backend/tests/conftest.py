import pytest


@pytest.fixture
def valid_predict_payload():
    return {
        "district_id": 1,
        "rain_1d": 50,
        "rain_3d": 120,
        "rain_7d": 250,
    }


@pytest.fixture
def invalid_predict_payloads(valid_predict_payload):
    return [
        {**valid_predict_payload, "rain_1d": -5},
        {**valid_predict_payload, "soil_saturation": 1.5},
        {**valid_predict_payload, "rain_3d": "lots"},
        {"rain_1d": 1, "rain_3d": 2, "rain_7d": 3},
    ]
