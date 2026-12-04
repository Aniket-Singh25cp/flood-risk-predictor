# API contract (v0.1)

Single source of truth for what the backend returns and what the frontend may rely on.
The live version is always at `http://localhost:8000/docs` (Swagger) and `/openapi.json` when the backend runs.
**Change this file in the same PR as any endpoint or field change, and tag the other owner for review.**

Base URL (dev): `http://localhost:8000`. All bodies are JSON. Every risk response carries a `disclaimer`.

| Endpoint | Method | Status | Purpose |
|---|---|---|---|
| `/health` | GET | live | Liveness and heuristic scoring version |
| `/predict` | POST | live (heuristic scoring only) | Illustrative score, fixed-threshold classification and risk level |
| `/risk-map` | GET | live, **synthetic demo inputs** | Illustrative heuristic score for each GeoNames ADM2 point |
| `/districts` | GET | live | GeoNames ADM2 points and elevation values |
| `/trend` | GET | live, **synthetic demo inputs** | Multi-day illustrative heuristic trend |
| `/history` | GET | live, **no verified events loaded** | Past flood events for a district |
| `/alerts/simulate` | POST | planned (BW5) | Create a mock alert and log it |
| `/admin/logs` | GET | planned (BW5), `Authorization: Bearer <ADMIN_TOKEN>` | Predictions versus actual outcomes |

## POST /predict
Request (either `district_id` or both `latitude` and `longitude` is required):
```json
{
  "district_id": 1,
  "latitude": null, "longitude": null,
  "rain_1d": 50, "rain_3d": 120, "rain_7d": 250,
  "river_level_m": 4.2, "soil_saturation": 0.8, "elevation_m": 53
}
```
`river_level_m`, `soil_saturation`, `elevation_m` are optional. Ranges: rain >= 0, soil_saturation 0 to 1.

Response 200:
```json
{
  "probability": 0.8868,
  "is_flood": true,
  "level": "Severe",
  "inputs_used": ["rain_1d", "rain_3d", "rain_7d", "river_level_m", "soil_saturation", "elevation_m"],
  "model_version": "heuristic-0.1",
  "disclaimer": "Decision-support estimate. Not an official flood warning."
}
```
`probability` is the output of the project's illustrative heuristic, not a calibrated or trained district
flood probability. `is_flood` is true when the score is greater than or equal to the heuristic's fixed
0.5 cutoff on the returned probability (rounded to four decimal places). `level` is one of `Low`,
`Medium`, `High`, `Severe` and is a separate severity band.
The CAMELS-IND artifact is experimental and is not loaded by these endpoints. Invalid input returns 422
with FastAPI's error list.

## GET /risk-map
```json
{
  "districts": [
    {"district_id": 1, "name": "Patna", "state": "Bihar", "latitude": 25.41667, "longitude": 85.16667,
     "rainfall_scenario": "synthetic-light", "rain_1d": 6.7, "rain_3d": 40.9, "rain_7d": 65.0,
     "probability": 0.0423, "is_flood": false, "level": "Low", "mock": true}
  ],
  "disclaimer": "Decision-support estimate. Not an official flood warning."
}
```
`rainfall_scenario` names a synthetic hypothetical pattern (`synthetic-dry`, `synthetic-light`,
`synthetic-moderate`, `synthetic-heavy`, or `synthetic-intense`); `rain_1d`, `rain_3d`, and `rain_7d`
contain varied cumulative rainfall inputs in mm. `mock: true` indicates that rainfall inputs and
resulting heuristic scores are synthetic scenario values.
Locations are GeoNames ADM2 points; they are not district boundaries or verified official centroids.
These scores are not observations, forecasts, or outputs from the separate experimental CAMELS-IND model.

## GET /districts
Returns a JSON array ordered by district id. The fixture contains 763 GeoNames ADM2 points:
```json
[
  {"id": 1, "name": "Patna", "state": "Bihar", "latitude": 25.41667, "longitude": 85.16667, "elevation_m": 53}
]
```

## Colour and text mapping (frontend)
| Level | Colour (suggested) | Text label |
|---|---|---|
| Low | green | Low |
| Medium | yellow | Medium |
| High | orange | High |
| Severe | red | Severe |

Always show the text label next to the colour (accessibility).

## GET /trend
Request: `district_id` is required and `days` defaults to 3, from 1 to 14.
Response 200:
```json
{
  "series": [
    {"date": "2026-12-01", "probability": 0.31, "level": "Medium", "is_flood": false}
  ],
  "mock": true,
  "disclaimer": "Decision-support estimate. Not an official flood warning."
}
```
`mock: true` indicates synthetic rainfall inputs, not a live forecast. Trend scores are generated with the
same heuristic, not a trained district model. Unknown districts return 422.

## GET /history
Request: `district_id` is required.
Response 200:
```json
{"events": []}
```
An empty list indicates that no approved historical district-flood label source is loaded. Unknown districts
return 422.

## Planned shapes (draft, confirm before building)
- `POST /alerts/simulate` `{"district_id": 1, "channel": "sms"}` -> `201 {"alert_id": 7, "status": "simulated"}`
- `GET /admin/logs?from=&to=&page=` -> `{"rows": [...], "total": 0}`
