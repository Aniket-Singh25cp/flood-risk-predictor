# ML pipeline

Owner: Aniket (Anmol supports data and EDA).
```
python -m ml.src.train --synthetic          # smoke test with FAKE data (numbers are meaningless)
python -m ml.src.train --csv data/processed/training.csv # CAMELS data + aligned date metadata
pytest ml/tests
```
The CAMELS dataset uses chronological train/validation/test periods, supplied by its aligned
`training_metadata.csv` sidecar. Other CSVs require `--random-split` unless they have an aligned
`<filename>_metadata.csv` sidecar with dates. Models use class weights rather than expanding the
large CAMELS dataset with synthetic rows. Choose the threshold on the validation set and report
on the untouched test set with recall, precision, F1, ROC-AUC, PR-AUC and the confusion matrix.
The saved artifact `ml/models/model.joblib` is git-ignored; share it through the release page or a drive link, and record
the model version in `backend/app/risk.py`.
