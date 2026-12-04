import pytest
from fastapi.testclient import TestClient

import backend.app.main as main
from backend.app.main import app
from backend.app.risk import LEVELS, level_from_probability

client = TestClient(app)


class SyntheticModelStub:
    features = ["rain_1d", "rain_3d", "rain_7d", "river_level_m", "soil_saturation", "elevation_m"]
    model_version = "synthetic-benchmark-demo-v1"
    provenance = "synthetic-benchmark-v1"
    threshold = 0.7

    def __init__(self):
        self.inputs = []

    def predict(self, values):
        self.inputs.append(values)
        return 0.82


def test_root_redirects_to_api_docs():
    r = client.get("/", follow_redirects=False)
    assert r.status_code in (307, 308)
    assert r.headers["location"] == "/docs"


def test_health():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
    assert r.json()["model_version"] == main.model_predictor.model_version


@pytest.mark.parametrize(
    "origin",
    ["http://localhost:5173", "http://127.0.0.1:5173"],
)
def test_health_allows_frontend_origins(origin):
    r = client.get("/health", headers={"Origin": origin})
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == origin


def test_predict_returns_probability_level_and_disclaimer(valid_predict_payload):
    r = client.post("/predict", json=valid_predict_payload)
    assert r.status_code == 200
    body = r.json()
    assert 0 <= body["probability"] <= 1
    assert isinstance(body["is_flood"], bool)
    assert body["level"] in LEVELS
    assert "Not an official flood warning" in body["disclaimer"]
    assert body["inputs_used"] == ["rain_1d", "rain_3d", "rain_7d"]


def test_predict_uses_loaded_synthetic_model_and_exposes_provenance(monkeypatch, valid_predict_payload):
    model = SyntheticModelStub()
    monkeypatch.setattr(main, "model_predictor", model)
    payload = {
        **valid_predict_payload,
        "river_level_m": 4.2,
        "soil_saturation": 0.8,
        "elevation_m": 53,
    }

    body = client.post("/predict", json=payload).json()

    assert body["probability"] == 0.82
    assert body["threshold"] == 0.7
    assert body["is_flood"] is True
    assert body["model_version"] == "synthetic-benchmark-demo-v1"
    assert body["model_provenance"] == "synthetic-benchmark-v1"
    assert model.inputs[0]["rain_1d"] == valid_predict_payload["rain_1d"]


def test_predict_reports_optional_inputs_used(valid_predict_payload):
    r = client.post("/predict", json={**valid_predict_payload, "river_level_m": 4.2, "soil_saturation": 0.8})
    assert r.json()["inputs_used"] == [
        "rain_1d",
        "rain_3d",
        "rain_7d",
        "river_level_m",
        "soil_saturation",
    ]


def test_predict_reports_optional_inputs_filled_from_training_medians(monkeypatch, valid_predict_payload):
    monkeypatch.setattr(main, "model_predictor", SyntheticModelStub())
    body = client.post("/predict", json=valid_predict_payload).json()

    assert body["inputs_assumed"] == ["river_level_m", "soil_saturation", "elevation_m"]
    assert body["model_provenance"] == "synthetic-benchmark-v1"


@pytest.mark.parametrize(("probability", "expected"), [(0.49, False), (0.5, True)])
def test_predict_uses_heuristic_threshold(monkeypatch, probability, expected, valid_predict_payload):
    monkeypatch.setattr(main.model_predictor, "predict", lambda values: None)
    monkeypatch.setattr(main, "heuristic_probability", lambda *args, **kwargs: probability)

    body = client.post("/predict", json=valid_predict_payload).json()

    assert body["probability"] == probability
    assert body["is_flood"] is expected
    assert body["model_version"] == "heuristic-0.1"


def test_predict_classification_matches_rounded_probability(monkeypatch, valid_predict_payload):
    monkeypatch.setattr(main.model_predictor, "predict", lambda values: None)
    monkeypatch.setattr(main, "heuristic_probability", lambda *args, **kwargs: 0.49996)

    body = client.post("/predict", json=valid_predict_payload).json()

    assert body["probability"] == 0.5
    assert body["is_flood"] is True


def test_more_rain_never_lowers_probability(monkeypatch, valid_predict_payload):
    monkeypatch.setattr(main.model_predictor, "predict", lambda values: None)
    low = client.post("/predict", json={**valid_predict_payload, "rain_1d": 10}).json()["probability"]
    high = client.post("/predict", json={**valid_predict_payload, "rain_1d": 200}).json()["probability"]
    assert high >= low


def test_predict_rejects_invalid_values(invalid_predict_payloads):
    for bad in invalid_predict_payloads:
        r = client.post("/predict", json=bad)
        assert r.status_code == 422


def test_predict_needs_a_location():
    r = client.post("/predict", json={"rain_1d": 1, "rain_3d": 2, "rain_7d": 3})
    assert r.status_code == 422


@pytest.mark.parametrize(
    "p,expected",
    [
        (0.0, "Low"),
        (0.249, "Low"),
        (0.25, "Medium"),
        (0.5, "High"),
        (0.75, "Severe"),
        (1.0, "Severe"),
    ],
)
def test_level_boundaries(p, expected):
    assert level_from_probability(p) == expected


def test_level_rejects_out_of_range():
    with pytest.raises(ValueError):
        level_from_probability(1.2)


def test_risk_map_shape_and_mock_flag():
    r = client.get("/risk-map")
    assert r.status_code == 200
    districts = r.json()["districts"]
    assert len(districts) == 763
    assert {"rainfall_scenario", "rain_1d", "rain_3d", "rain_7d"} <= set(districts[0])
    assert all(d["mock"] is True and d["level"] in LEVELS and isinstance(d["is_flood"], bool) for d in districts)
    assert {district["district_id"] for district in districts} == {
        district["id"] for district in client.get("/districts").json()
    }
    assert all(d["rain_1d"] <= d["rain_3d"] <= d["rain_7d"] for d in districts)


def test_risk_map_has_diverse_explicit_rainfall_scenarios():
    districts = client.get("/risk-map").json()["districts"]

    assert {district["rainfall_scenario"] for district in districts} == {
        "synthetic-dry",
        "synthetic-light",
        "synthetic-moderate",
        "synthetic-heavy",
        "synthetic-intense",
    }
    assert len({(d["rain_1d"], d["rain_3d"], d["rain_7d"]) for d in districts}) >= 700


def test_risk_map_uses_loaded_model_and_exposes_provenance(monkeypatch):
    model = SyntheticModelStub()
    monkeypatch.setattr(main, "model_predictor", model)

    response = client.get("/risk-map")

    assert response.status_code == 200
    body = response.json()
    assert body["model_provenance"] == "synthetic-benchmark-v1"
    assert body["threshold"] == 0.7
    assert len(model.inputs) == len(body["districts"]) == 763
    assert all(
        district["probability"] == 0.82
        and district["is_flood"] is True
        and district["model_version"] == "synthetic-benchmark-demo-v1"
        for district in body["districts"]
    )


@pytest.mark.parametrize(("probability", "expected"), [(0.49, False), (0.5, True)])
def test_risk_map_uses_heuristic_threshold(monkeypatch, probability, expected):
    monkeypatch.setattr(main.model_predictor, "predict", lambda values: None)
    monkeypatch.setattr(main, "heuristic_probability", lambda *args, **kwargs: probability)

    districts = client.get("/risk-map").json()["districts"]

    assert all(d["probability"] == probability and d["is_flood"] is expected for d in districts)


def test_risk_map_classification_matches_rounded_probability(monkeypatch):
    monkeypatch.setattr(main.model_predictor, "predict", lambda values: None)
    monkeypatch.setattr(main, "heuristic_probability", lambda *args, **kwargs: 0.49996)

    districts = client.get("/risk-map").json()["districts"]

    assert all(d["probability"] == 0.5 and d["is_flood"] is True for d in districts)


def test_synthetic_map_shows_every_risk_level():
    levels = {d["level"] for d in client.get("/risk-map").json()["districts"]}
    assert levels == set(LEVELS)


def test_districts_returns_seeded_district_locations():
    r = client.get("/districts")
    assert r.status_code == 200
    districts = r.json()
    assert len(districts) == 763
    assert {"id", "name", "state", "latitude", "longitude", "elevation_m"} <= set(districts[0])


def test_trend_returns_requested_mock_series():
    r = client.get("/trend", params={"district_id": 1, "days": 3})

    assert r.status_code == 200
    body = r.json()
    assert body["mock"] is True
    assert len(body["series"]) == 3
    assert "Not an official flood warning" in body["disclaimer"]
    assert all(
        point["level"] in LEVELS and isinstance(point["is_flood"], bool) and 0 <= point["probability"] <= 1
        for point in body["series"]
    )


@pytest.mark.parametrize("params", [{"district_id": 1, "days": 0}, {"district_id": 1, "days": 15}])
def test_trend_rejects_invalid_days(params):
    assert client.get("/trend", params=params).status_code == 422


def test_trend_rejects_unknown_district():
    assert client.get("/trend", params={"district_id": 999, "days": 3}).status_code == 422


def test_history_returns_empty_until_verified_events_exist():
    r = client.get("/history", params={"district_id": 1})

    assert r.status_code == 200
    assert r.json() == {"events": []}


def test_history_rejects_unknown_district():
    assert client.get("/history", params={"district_id": 999}).status_code == 422
