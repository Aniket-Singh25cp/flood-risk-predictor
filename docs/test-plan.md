# Test Plan v1

Issue scope: **Test plan v1 and pytest fixtures for API and data checks** (BW2).

## Test types and owners

| Type | Owner | Scope | Main command / location |
|---|---|---|---|
| API smoke and contract | Kshitij | `/health`, `/predict`, `/districts`, `/risk-map`, `/trend`, `/history` | `pytest backend/tests` |
| Input validation | Kshitij + Anmol | Valid and invalid `/predict` payloads, required location, ranges | `backend/tests/test_api.py` |
| Data provenance | Anmol | CAMELS provenance, source scope, labels and missing provenance fields | `ml/tests/test_camels_training.py`, `ml/tests/test_training_readiness.py` |
| Training readiness | Anmol + Aniket | Source overlap, feature schema, no missing-value filling or heuristic labels | `ml/tests/test_training_readiness.py`, `data/prepare_training.py` |
| Training split and leakage | Aniket | Calibration-only thresholds, chronological splitting, feature alignment | `ml/tests/test_camels_training.py`, `ml/tests/test_ml.py` |
| Frontend | Aviral | API status, form validation, disclaimer and district map | `cd frontend && npm run lint && npm run build` |
| End-to-end | Anmol | Running app smoke checks and edge cases | Record in `docs/test-report.md` at BW5 |

## Fixtures

`backend/tests/conftest.py` provides:

- `valid_predict_payload`: a minimal payload accepted by `/predict`;
- `invalid_predict_payloads`: negative rainfall, out-of-range soil saturation, non-numeric
  rainfall, missing location, and invalid optional latitude/longitude cases.

The fixtures use only model-request examples. They do not assert or create missing rainfall,
river-level, elevation or soil observations.

## Exit criteria

- `pytest backend/tests ml/tests` passes in the project environment.
- `ruff check .` and `ruff format --check .` pass, or every new failure is recorded and assigned.
- No test invents source values or treats a heuristic, proxy or CAMELS catchment result as an
  official district flood record.
- The API contract test suite covers the successful and invalid `/predict` cases in this plan.
- Data checks confirm that required source coverage is missing or overlap fails before a training
  table is generated.
- Each Must feature has a passing automated check or a documented manual result at exit.

## District-level historical-flood label source

No district-level historical-flood label source is currently approved by the project. The supplied
India Flood Inventory (IFI) extract is a candidate event inventory, not an approved binary label:
its source and licence are unverified in the repository, 20 start/end dates are missing or
unparseable, no explicit binary flood column exists, and `Severity` is entirely missing.

Do not use `Main Cause` text or flooded-area percentages as a binary label. Do not use CAMELS-IND
as district flood history.

The project should obtain written approval for a district/date/source-specific label definition
and a traceable source record before loading historical flood labels. A suitable source must
publish district or LGD-code coverage, event dates, a source/record identifier, licence or terms,
and a binary or explicitly mapped label rule. Until that approval exists, `/history` must remain
empty and state that no approved source is loaded.
