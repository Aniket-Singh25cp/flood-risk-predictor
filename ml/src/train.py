"""Train the flood-indicator model.

Run `python -m ml.src.train --synthetic` to generate an explicitly labeled
offline benchmark and smoke-test the pipeline. Synthetic data is never saved
to the production model path. The separate demo artifact is created only with
`--demo-model`. For the CAMELS candidate, pass
`--csv data/processed/training.csv`; its aligned `training_metadata.csv`
provides dates for forward-in-time evaluation.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from .evaluate import metrics_at_threshold, pick_threshold_for_recall

FEATURES = ["rain_1d", "rain_3d", "rain_7d", "river_level_m", "soil_saturation", "elevation_m"]
SYNTHETIC_PROVENANCE = "synthetic-benchmark-v1"
REPO_ROOT = Path(__file__).resolve().parents[2]
MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "model.joblib"
DEMO_MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "synthetic_demo_model.joblib"
SYNTHETIC_OUTPUT_PATH = REPO_ROOT / "data" / "sample" / "synthetic_training_benchmark.csv"
TRAIN_END = pd.Timestamp("2004-12-31")
VALIDATION_START = pd.Timestamp("2005-01-01")
VALIDATION_END = pd.Timestamp("2012-12-31")
TEST_START = pd.Timestamp("2013-01-01")
TEST_END = pd.Timestamp("2020-12-31")
TRAIN_START = pd.Timestamp("1980-01-01")


def make_synthetic(n: int = 4000, flood_rate: float = 0.05, seed: int = 42) -> pd.DataFrame:
    """Make fully synthetic rows ONLY for pipeline testing; never report their metrics."""
    rng = np.random.default_rng(seed)
    rain_1d = rng.gamma(2.0, 15.0, n)
    rain_3d = rain_1d + rng.gamma(2.0, 25.0, n)
    rain_7d = rain_3d + rng.gamma(2.0, 40.0, n)
    river = rng.gamma(3.0, 1.0, n)
    soil = rng.uniform(0, 1, n)
    elev = rng.uniform(0, 400, n)
    score = 0.02 * rain_1d + 0.012 * rain_3d + 0.006 * rain_7d + 0.4 * river + 1.5 * soil - 0.01 * elev
    cutoff = np.quantile(score, 1 - flood_rate)
    y = (score + rng.normal(0, 0.8, n) > cutoff).astype(int)
    return pd.DataFrame(
        {
            "rain_1d": rain_1d,
            "rain_3d": rain_3d,
            "rain_7d": rain_7d,
            "river_level_m": river,
            "soil_saturation": soil,
            "elevation_m": elev,
            "flood": y,
            "data_provenance": [SYNTHETIC_PROVENANCE] * n,
        }
    )


def build_models(seed: int = 42, training_rows: int = 100_000, include_xgboost: bool = True) -> dict:
    forest_sample_size = min(100_000, training_rows)
    models = {
        "logreg_weighted": Pipeline(
            [
                ("scale", StandardScaler()),
                ("clf", LogisticRegression(class_weight="balanced", max_iter=1000)),
            ]
        ),
        "rf_weighted": RandomForestClassifier(
            n_estimators=100,
            max_depth=16,
            min_samples_leaf=5,
            max_samples=forest_sample_size,
            class_weight="balanced_subsample",
            n_jobs=-1,
            random_state=seed,
        ),
    }
    if include_xgboost:
        try:
            from xgboost import XGBClassifier

            models["xgb_weighted"] = XGBClassifier(
                n_estimators=200,
                max_depth=4,
                learning_rate=0.1,
                eval_metric="logloss",
                tree_method="hist",
                n_jobs=-1,
                random_state=seed,
            )
        except ImportError:  # xgboost optional locally
            pass
    return models


def select_best_model(validation_results: dict[str, dict]) -> str:
    """Choose the artifact from validation metrics, never test metrics."""
    return max(validation_results, key=lambda name: validation_results[name]["pr_auc"])


def split_data(
    X: pd.DataFrame,
    y: pd.Series,
    metadata: pd.DataFrame | None = None,
    seed: int = 42,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, pd.Series, pd.Series, pd.Series]:
    if metadata is None:
        X_tr, X_tmp, y_tr, y_tmp = train_test_split(X, y, test_size=0.4, stratify=y, random_state=seed)
        X_val, X_te, y_val, y_te = train_test_split(X_tmp, y_tmp, test_size=0.5, stratify=y_tmp, random_state=seed)
        return X_tr, X_val, X_te, y_tr, y_val, y_te

    if len(metadata) != len(X) or "date" not in metadata:
        raise ValueError("Training metadata must align row-for-row and contain a 'date' column")

    dates = pd.to_datetime(metadata["date"], errors="coerce")
    if dates.isna().any():
        raise ValueError("Training metadata contains missing or invalid dates")

    train_mask = dates.between(TRAIN_START, TRAIN_END)
    validation_mask = dates.between(VALIDATION_START, VALIDATION_END)
    test_mask = dates.between(TEST_START, TEST_END)
    if not (train_mask | validation_mask | test_mask).all():
        raise ValueError("Training metadata dates must fall within 1980-01-01 through 2020-12-31")

    X_train, X_validation, X_test = (
        X.loc[train_mask.to_numpy()],
        X.loc[validation_mask.to_numpy()],
        X.loc[test_mask.to_numpy()],
    )
    y_train, y_validation, y_test = (
        y.loc[train_mask.to_numpy()],
        y.loc[validation_mask.to_numpy()],
        y.loc[test_mask.to_numpy()],
    )
    for split_name, labels in (
        ("training", y_train),
        ("validation", y_validation),
        ("test", y_test),
    ):
        if labels.empty or labels.nunique() != 2:
            raise ValueError(f"Chronological {split_name} split must contain both flood classes")

    return X_train, X_validation, X_test, y_train, y_validation, y_test


def run(
    df: pd.DataFrame,
    target: str = "flood",
    min_recall: float = 0.85,
    seed: int = 42,
    save: bool = True,
    metadata: pd.DataFrame | None = None,
    demo_model: bool = False,
) -> dict:
    synthetic = False
    if "data_provenance" in df.columns:
        provenance = df["data_provenance"]
        if provenance.isna().any() or not provenance.eq(SYNTHETIC_PROVENANCE).all():
            raise ValueError("Training data provenance must be uniformly synthetic-benchmark-v1")
        synthetic = True
        if save and not demo_model:
            raise ValueError("Synthetic benchmark data cannot be saved to the production model artifact")
    elif demo_model:
        raise ValueError("The synthetic demo model requires synthetic-benchmark-v1 training data")

    if demo_model and not save:
        raise ValueError("Saving the synthetic demo model requires save=True")

    missing_columns = [column for column in [*FEATURES, target] if column not in df.columns]
    if missing_columns:
        raise ValueError(f"Prepared training data is missing columns: {missing_columns}")

    missing_values = df[[*FEATURES, target]].isna().sum()
    missing_values = missing_values[missing_values > 0]
    if not missing_values.empty:
        details = ", ".join(f"{column}={count}" for column, count in missing_values.items())
        raise ValueError(f"Prepared training data contains missing values: {details}")

    if df[target].nunique(dropna=False) != 2:
        raise ValueError("Prepared training data must contain both flood classes")

    if not set(df[target].unique()).issubset({0, 1}):
        raise ValueError("The flood target must contain only binary values 0 and 1")

    X, y = df[FEATURES], df[target]
    X_tr, X_val, X_te, y_tr, y_val, y_te = split_data(X, y, metadata, seed)

    results, validation_results, fitted = {}, {}, {}
    models = build_models(seed, len(X_tr), include_xgboost=not demo_model)
    for name, model in models.items():
        if name == "xgb_weighted":
            model.set_params(scale_pos_weight=(y_tr == 0).sum() / (y_tr == 1).sum())
        model.fit(X_tr, y_tr)
        thr = pick_threshold_for_recall(y_val, model.predict_proba(X_val)[:, 1], min_recall)
        validation_results[name] = metrics_at_threshold(y_val, model.predict_proba(X_val)[:, 1], thr)
        results[name] = metrics_at_threshold(y_te, model.predict_proba(X_te)[:, 1], thr)
        fitted[name] = model

    best = select_best_model(validation_results)
    if save:
        artifact_path = DEMO_MODEL_PATH if demo_model else MODEL_PATH
        artifact_path.parent.mkdir(parents=True, exist_ok=True)
        joblib.dump(
            {
                "model": fitted[best],
                "features": FEATURES,
                "threshold": results[best]["threshold"],
                "name": "synthetic-benchmark-demo-v1" if demo_model else best,
                "provenance": SYNTHETIC_PROVENANCE if synthetic else None,
                "feature_defaults": X_tr.median().to_dict(),
            },
            artifact_path,
        )
    return {"results": results, "best": best}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--synthetic", action="store_true", help="use fake data to smoke-test the pipeline")
    ap.add_argument(
        "--csv",
        type=str,
        help="path to a prepared CSV with the FEATURES columns and a 'flood' label",
    )
    ap.add_argument(
        "--random-split",
        action="store_true",
        help="use a stratified random split instead of requiring dated sidecar metadata",
    )
    ap.add_argument(
        "--demo-model",
        action="store_true",
        help="save a clearly synthetic sklearn demo model to a separate artifact path",
    )
    args = ap.parse_args()
    if args.synthetic:
        if args.demo_model:
            ap.error("--demo-model requires the committed synthetic benchmark CSV via --csv")
        df = make_synthetic()
        SYNTHETIC_OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(SYNTHETIC_OUTPUT_PATH, index=False)
        print(f"Wrote explicitly synthetic benchmark data to {SYNTHETIC_OUTPUT_PATH.relative_to(REPO_ROOT)}")
        print("WARNING: synthetic data. Metrics below are pipeline diagnostics, not project results.")
        metadata = None
        synthetic = True
    elif args.csv:
        df = pd.read_csv(args.csv)
        metadata_path = Path(args.csv).with_name(f"{Path(args.csv).stem}_metadata.csv")
        synthetic = "data_provenance" in df.columns
        if args.random_split:
            metadata = None
        else:
            if not metadata_path.is_file():
                ap.error(f"missing {metadata_path}; provide aligned date metadata or pass --random-split")
            metadata = pd.read_csv(metadata_path)
    else:
        ap.error("pass --synthetic or --csv PATH")
    if args.demo_model and not synthetic:
        ap.error("--demo-model only accepts synthetic-benchmark-v1 data")
    if synthetic and not args.synthetic:
        print("WARNING: synthetic benchmark data. Metrics are pipeline diagnostics, not project results.")
    out = run(df, metadata=metadata, save=not synthetic or args.demo_model, demo_model=args.demo_model)
    if args.demo_model:
        print(f"Wrote synthetic demo model to {DEMO_MODEL_PATH.relative_to(REPO_ROOT)}")
    print(
        pd.DataFrame(out["results"])
        .T[["threshold", "recall", "precision", "f1", "roc_auc", "pr_auc", "tp", "fp", "fn", "tn"]]
        .round(3)
        .to_string()
    )
    print("selected on validation PR-AUC:", out["best"])


if __name__ == "__main__":
    main()
