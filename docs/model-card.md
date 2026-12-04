# Model card: CAMELS-IND streamflow indicator

## Summary

- **Model version:** `xgb_weighted`
- **Purpose:** Experimental catchment-level classification of days whose observed streamflow is unusually high relative to a catchment-specific historical baseline.
- **Status:** Research prototype; not a district-level model and not an official flood-warning system.
- **Decision threshold:** `0.5097780823707581`, selected on validation data to target at least 0.85 recall.
- **Artifact:** `ml/models/model.joblib` (350,373 bytes; intentionally ignored by Git). SHA-256: `FC6397F55E2C74AB2B62BD1CEF258BB53ECD733025E3DBA1701990BC21C75C69`.

## Intended use and limitations

This model is an academic experiment for evaluating a catchment-level streamflow indicator. It must not be used to issue operational warnings, make safety decisions, or represent observed district flood risk. The application must retain the disclaimer: **Decision-support estimate. Not an official flood warning.**

CAMELS-IND catchments are in Peninsular India. The samples and target are catchment-level; performance for other catchments, Indian districts, or official flood events has not been established. The chronological evaluation contains the same catchments across periods, so it evaluates later dates for these catchments, not transfer to unseen catchments.

The target is not an official flood-event label. It is an indicator derived from observed streamflow using a catchment-specific 95th-percentile threshold calculated over 1980–2004. A positive means streamflow met or exceeded that threshold, not that an official flood was recorded.

## Data

- **Source:** CAMELS-IND, DOI [10.5281/zenodo.14999580](https://doi.org/10.5281/zenodo.14999580), reported as CC-BY-4.0 in the project source notes.
- **Reference:** Mangukiya et al., *Earth System Science Data* (2025), DOI [10.5194/essd-17-461-2025](https://doi.org/10.5194/essd-17-461-2025).
- **Original downloader and download date:** Not recorded in supplied project files.
- **Dataset:** 2,771,259 daily rows from 253 of 472 catchments; 144,638 positive indicators (5.22%) and 2,626,621 negative indicators (94.78%).
- **Features:** 1-day, 3-day and 7-day rolling precipitation sums; soil moisture normalized by each catchment's 1980–2004 maximum; catchment mean elevation; static gauge elevation used as a proxy for river level.
- **Known proxy:** `river_level_m` is gauge elevation above a datum, not observed water height. Soil-moisture values after the calibration period may exceed 1.

## Training and evaluation

The data is split chronologically before model fitting:

| Split | Dates | Rows |
|---|---|---:|
| Train | 1980-01-01 to 2004-12-31 | 1,749,728 |
| Validation | 2005-01-01 to 2012-12-31 | 626,116 |
| Test | 2013-01-01 to 2020-12-31 | 395,415 |

Models use class weighting to address imbalance. The probability threshold is selected on validation data using the recall target; the test set is held out for reporting. Model selection is by validation PR-AUC. No resampling is applied before the split.

Training command:

```powershell
python -m ml.src.train --csv data/processed/training.csv
```

The command requires the aligned `data/processed/training_metadata.csv` sidecar. The model was trained with Python 3.12.10, scikit-learn 1.9.1, XGBoost 3.4.1, pandas 3.1.1 and joblib 1.6.0.

## Held-out test results

Test support: 395,415 rows, including 20,200 positive streamflow indicators.

| Candidate | Threshold | Recall | Precision | F1 | ROC-AUC | PR-AUC | False negatives | False positives |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Weighted Logistic Regression | 0.409 | 0.851 | 0.165 | 0.277 | 0.893 | 0.369 | 3,005 | 86,711 |
| Weighted Random Forest | 0.210 | 0.840 | 0.187 | 0.306 | 0.904 | 0.435 | 3,230 | 73,716 |
| Weighted XGBoost (selected) | 0.510 | 0.833 | 0.204 | 0.327 | 0.911 | 0.450 | 3,369 | 65,830 |

The selected model's metrics were independently recomputed from the saved artifact and held-out test rows at the stored threshold (`0.5097780823707581`):

- Recall: **0.833218**
- Precision: **0.203615**
- F1: **0.327257**
- ROC-AUC: **0.910750**
- PR-AUC: **0.449894**
- Confusion matrix, rows = actual `[negative, positive]`, columns = predicted `[negative, positive]`:

  ```text
  [[309385, 65830],
   [  3369, 16831]]
  ```

The validation recall target of 0.85 was not reached on the held-out test period (test recall is 0.833218). Precision is low, so this operating point produces many false positives. These results describe only this proxy task and dataset split; they do not establish real-world flood-warning performance.

## Backend integration and artifact handling

This artifact is an experimental catchment-level result and is not loaded by the district-facing API. `/predict` and `/risk-map` use the separately stored `ml/models/synthetic_demo_model.joblib` when it is available; that classifier was trained on generated benchmark labels and is explicitly disclosed as synthetic in the API and frontend. It is not a validated district flood model. `/trend` remains a heuristic over synthetic rainfall inputs. Do not describe either artifact or its metrics as validated district flood predictions.

The CAMELS binary artifact is excluded from Git. Recreate it using the command above and share it through an approved release or private artifact store; do not commit it or raw datasets.

## Synthetic benchmark demo artifact

The API's separate `ml/models/synthetic_demo_model.joblib` is trained from the committed
`data/sample/synthetic_training_benchmark.csv` using:

```powershell
python -m ml.src.train --csv data/sample/synthetic_training_benchmark.csv --random-split --demo-model
```

The latest run selected weighted Logistic Regression by validation PR-AUC, with a threshold of
`0.7478792154171069` selected on validation. The benchmark is split stratified-randomly into train,
validation and test subsets.
On the synthetic held-out test subset, diagnostic metrics were recall **0.800**, precision **0.587**,
F1 **0.677**, ROC-AUC **0.979**, and PR-AUC **0.819**. Confusion matrix, rows = actual
`[negative, positive]`, columns = predicted `[negative, positive]`:

```text
[[714, 31],
 [ 11, 44]]
```

These are only checks that the pipeline learns patterns generated by the benchmark's synthetic label
rule. They are not evidence of performance on observed floods, districts, or future conditions.
The artifact is intentionally named and marked as synthetic, stored separately from
`ml/models/model.joblib`, and must retain that provenance wherever its predictions are shown.

## Known compatibility and monitoring concerns

- The backend request schema currently restricts `soil_saturation` to 0–1, while the training report says later CAMELS normalized values may exceed 1. This input-range mismatch should be resolved before treating the trained artifact as a reliable deployed model.
- The static gauge-elevation proxy differs semantically from observed river water level. Do not label it as measured water level in user-facing content.
- No independent geographic holdout, external validation dataset, calibration analysis, or fairness assessment has been completed.
- Reassess the threshold and model if the target definition, data source, feature transformations, or intended geography changes.
