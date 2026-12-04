from __future__ import annotations

import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from .db import Base, SessionLocal, engine, get_db
from .model import DEMO_MODEL_PATH, ModelPredictor
from .models import District
from .risk import DISCLAIMER, MODEL_VERSION, heuristic_probability, level_from_probability
from .sample_districts import MOCK_RAIN, SAMPLE_DISTRICTS
from .schemas import (
    DistrictResponse,
    DistrictRisk,
    HistoryResponse,
    PredictRequest,
    PredictResponse,
    RiskMapResponse,
    TrendPoint,
    TrendResponse,
)
from .seed import seed_districts

load_dotenv()

DistrictDB = Depends(get_db)
HEURISTIC_FLOOD_THRESHOLD = 0.5
model_predictor = ModelPredictor(DEMO_MODEL_PATH)
model_predictor.load()

default_origins = {"http://localhost:5173", "http://127.0.0.1:5173"}
origins = default_origins | {
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if o.strip()
}


def initialize_database() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_districts(db)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    initialize_database()
    yield


app = FastAPI(title="Flood Risk Predictor API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])
initialize_database()


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse(url="/docs")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model_version": model_predictor.model_version}


def score_inputs(
    values: dict[str, float | None],
) -> tuple[float, float, list[str], str, str | None]:
    model_probability = model_predictor.predict(values)
    if model_probability is not None:
        assumed = [feature for feature in model_predictor.features if values.get(feature) is None]
        return (
            model_probability,
            model_predictor.threshold,
            assumed,
            model_predictor.model_version,
            model_predictor.provenance,
        )

    optional = {
        "river_level_m": values.get("river_level_m"),
        "soil_saturation": values.get("soil_saturation"),
        "elevation_m": values.get("elevation_m"),
    }
    probability = heuristic_probability(
        float(values["rain_1d"]),
        float(values["rain_3d"]),
        float(values["rain_7d"]),
        **optional,
    )
    return probability, HEURISTIC_FLOOD_THRESHOLD, [], MODEL_VERSION, None


@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest) -> PredictResponse:
    optional = {
        "river_level_m": req.river_level_m,
        "soil_saturation": req.soil_saturation,
        "elevation_m": req.elevation_m,
    }
    used = ["rain_1d", "rain_3d", "rain_7d"] + [k for k, v in optional.items() if v is not None]
    values = {
        "rain_1d": req.rain_1d,
        "rain_3d": req.rain_3d,
        "rain_7d": req.rain_7d,
        **optional,
    }
    p, threshold, assumed, version, provenance = score_inputs(values)
    probability = round(p, 4)
    return PredictResponse(
        probability=probability,
        threshold=threshold,
        is_flood=probability >= threshold,
        level=level_from_probability(probability),
        inputs_used=used,
        inputs_assumed=assumed,
        model_version=version,
        model_provenance=provenance,
        disclaimer=DISCLAIMER,
    )


@app.get("/risk-map", response_model=RiskMapResponse)
def risk_map() -> RiskMapResponse:
    """Return synthetic-model estimates for GeoNames points using scenario rainfall."""
    rows = []
    model_provenance = None
    map_threshold = HEURISTIC_FLOOD_THRESHOLD
    for d in SAMPLE_DISTRICTS:
        r1, r3, r7 = MOCK_RAIN[d["district_id"]]
        values = {
            "rain_1d": r1,
            "rain_3d": r3,
            "rain_7d": r7,
            "river_level_m": None,
            "soil_saturation": None,
            "elevation_m": d["elevation_m"],
        }
        p, threshold, assumed, version, provenance = score_inputs(values)
        map_threshold = threshold
        model_provenance = provenance or model_provenance
        probability = round(p, 4)
        rows.append(
            DistrictRisk(
                district_id=d["district_id"],
                name=d["name"],
                state=d["state"],
                latitude=d["latitude"],
                longitude=d["longitude"],
                rainfall_scenario=f"synthetic-{d['rainfall_scenario']}",
                rain_1d=r1,
                rain_3d=r3,
                rain_7d=r7,
                probability=probability,
                is_flood=probability >= threshold,
                level=level_from_probability(probability),
                inputs_assumed=assumed,
                model_version=version,
                mock=True,
            )
        )
    return RiskMapResponse(
        districts=rows,
        threshold=map_threshold,
        model_version=rows[0].model_version,
        model_provenance=model_provenance,
        disclaimer=DISCLAIMER,
    )


@app.get("/districts", response_model=list[DistrictResponse])
def districts(db: Session = DistrictDB) -> list[DistrictResponse]:
    demo_ids = [district["district_id"] for district in SAMPLE_DISTRICTS]
    rows = db.query(District).filter(District.id.in_(demo_ids)).order_by(District.id).all()
    return [
        DistrictResponse(
            id=row.id,
            name=row.name,
            state=row.state,
            latitude=row.latitude,
            longitude=row.longitude,
            elevation_m=row.elevation_m,
        )
        for row in rows
    ]


@app.get("/trend", response_model=TrendResponse)
def trend(district_id: int, days: int = Query(default=3, ge=1, le=14)) -> TrendResponse:
    district = next((d for d in SAMPLE_DISTRICTS if d["district_id"] == district_id), None)
    if district is None:
        raise HTTPException(status_code=422, detail="district_id must identify a seeded district")

    base_rain = MOCK_RAIN[district_id]
    series = []
    for offset in range(days):
        factor = 0.75 + (0.1 * offset)
        r1 = round(base_rain[0] * factor, 2)
        r3 = round(base_rain[1] * factor, 2)
        r7 = round(base_rain[2] * factor, 2)
        probability = heuristic_probability(r1, r3, r7)
        probability = round(min(1.0, max(0.0, probability)), 4)
        date = (datetime.now(UTC).date() + timedelta(days=offset + 1)).isoformat()
        series.append(
            TrendPoint(
                date=date,
                probability=probability,
                level=level_from_probability(probability),
                is_flood=probability >= HEURISTIC_FLOOD_THRESHOLD,
            )
        )
    return TrendResponse(series=series, mock=True, disclaimer=DISCLAIMER)


@app.get("/history", response_model=HistoryResponse)
def history(district_id: int) -> HistoryResponse:
    district = next((d for d in SAMPLE_DISTRICTS if d["district_id"] == district_id), None)
    if district is None:
        raise HTTPException(status_code=422, detail="district_id must identify a seeded district")
    return HistoryResponse(events=[])
