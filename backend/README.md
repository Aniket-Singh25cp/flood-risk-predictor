# Backend (FastAPI)

Owner: Kshitij. Run from the **repository root** with the virtual environment active:
```
uvicorn backend.app.main:app --reload     # http://localhost:8000  (docs at /docs)
pytest backend/tests
```
- `app/main.py` endpoints, `app/schemas.py` request/response models, `app/risk.py` risk levels and the stand-in scoring
  function, `app/sample_districts.py` GeoNames points and synthetic rainfall inputs for the demo map.
- `app/db.py` SQLAlchemy SQLite setup, `app/models.py` database tables and `app/seed.py` district seed data.
  Tables are created and all 763 demo points are seeded automatically at API startup.
- `/predict`, `/risk-map`, and `/trend` currently use the heuristic; map and trend rainfall values are synthetic.
  The CAMELS-IND artifact is experimental and is intentionally not loaded by the district-facing endpoints.
  Keep `inputs_used` and the decision-support disclaimer in every prediction response.
