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
- `/predict` and `/risk-map` load the separately named `ml/models/synthetic_demo_model.joblib` artifact when
  present; it is trained on generated benchmark labels and is not validated against observed district flood
  outcomes. The API exposes model provenance and assumed optional inputs. A missing demo artifact falls back
  to the heuristic. Do not overwrite `ml/models/model.joblib` with synthetic training.
- Generate the ignored demo artifact before the service starts:
  `python -m ml.src.train --csv data/sample/synthetic_training_benchmark.csv --random-split --demo-model`.
  For Railway, run this as a build command after dependencies are installed. Do not commit the generated file.
- `/trend` remains a heuristic trajectory over synthetic rainfall inputs. Keep the decision-support disclaimer
  and synthetic-data notice visible on all risk screens.
