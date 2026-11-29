# API contract (v0.1)

Single source of truth for what the backend returns and what the frontend may rely on.
The live version is always at `http://localhost:8000/docs` (Swagger) and `/openapi.json` when the backend runs.
**Change this file in the same PR as any endpoint or field change, and tag the other owner for review.**

Base URL (dev): `http://localhost:8000`. All bodies are JSON. Every risk response carries a `disclaimer`.

| Endpoint | Method | Status | Purpose |
|---|---|---|---|
| `/health` | GET | live | Liveness and model version |
| `/predict` | POST | live (uses the model artifact when available; heuristic fallback otherwise) | Probability, threshold classification and risk level |
| `/risk-map` | GET | live, **sample inputs** until BW4 | One model risk per sample district for the map |
| `/districts` | GET | live | District list with centre points and elevation for the map |
| `/trend` | GET | live, **sample forecast inputs** | Multi-day mock risk trend |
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
  "probability": 0.4281,
  "is_flood": false,
  "level": "Medium",
  "inputs_used": ["rain_1d", "rain_3d", "rain_7d"],
  "model_version": "heuristic-0.1",
  "disclaimer": "Decision-support estimate. Not an official flood warning."
}
```
`probability` remains the model's flood probability. `is_flood` is true when the probability is greater than
or equal to the loaded artifact's `threshold`; without an artifact, the fallback threshold is 0.5.
`level` remains one of `Low`, `Medium`, `High`, `Severe` and is a separate severity band. Invalid input
returns 422 with FastAPI's error list.

## GET /risk-map
```json
{
  "districts": [
    {"district_id": 1, "name": "Patna", "state": "Bihar", "latitude": 25.59, "longitude": 85.14,
     "probability": 0.428, "is_flood": false, "level": "Medium", "mock": true}
  ],
  "disclaimer": "Decision-support estimate. Not an official flood warning."
}
```
`mock: true` indicates that the map still uses sample district inputs; the loaded model and its artifact
threshold are used for each probability and `is_flood` classification when the artifact is available.

## GET /districts
Returns a JSON array ordered by district id:
```json
[
  {"id": 1, "name": "Patna", "state": "Bihar", "latitude": 25.59, "longitude": 85.14, "elevation_m": 53}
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
`mock: true` indicates sample rainfall inputs, not a live forecast. Unknown districts return 422.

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
