"""Build a catchment-level CAMELS-IND training candidate.

The binary label is an explicit CAMELS observed-streamflow percentile rule,
not an IFI/Main-Cause label and not a flooded-area threshold.

The archive does not provide an observed river water height. To keep the
required model schema complete, river_level_m is an explicit CAMELS gauge-
elevation proxy; it must not be described as an observed CWC gauge level.
"""

from __future__ import annotations

import io
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[1]
ARCHIVE_PATH = REPO_ROOT / "data" / "raw" / "Flood data set" / "CAMELS_IND_All_Catchments.zip"
OUTPUT_PATH = REPO_ROOT / "data" / "processed" / "training.csv"
METADATA_PATH = REPO_ROOT / "data" / "processed" / "training_metadata.csv"
REPORT_PATH = REPO_ROOT / "data" / "camels_training_report.md"
MODEL_FIELDS = [
    "rain_1d",
    "rain_3d",
    "rain_7d",
    "river_level_m",
    "soil_saturation",
    "elevation_m",
    "flood",
]
MIN_OBSERVED_DAYS = 365
MIN_CALIBRATION_DAYS = 365
FLOOD_PERCENTILE = 95.0
CALIBRATION_END = pd.Timestamp("2004-12-31")


def read_archive_csv(archive: zipfile.ZipFile, name: str) -> pd.DataFrame:
    return pd.read_csv(io.BytesIO(archive.read(name)))


def normalize_soil(soil: pd.Series, dates: pd.Series) -> pd.Series:
    calibration_max = soil.loc[dates <= CALIBRATION_END].max()
    if pd.isna(calibration_max) or calibration_max <= 0:
        return pd.Series(np.nan, index=soil.index, dtype=float)
    return soil.div(calibration_max)


def label_streamflow(streamflow: pd.Series, dates: pd.Series) -> tuple[pd.Series, float]:
    calibration_flow = streamflow.loc[dates <= CALIBRATION_END].dropna()
    if len(calibration_flow) < MIN_CALIBRATION_DAYS:
        raise ValueError("Insufficient observed streamflow in the calibration period")
    threshold = float(calibration_flow.quantile(FLOOD_PERCENTILE / 100.0))
    return (streamflow >= threshold).astype("int8"), threshold


def build_training_table() -> tuple[pd.DataFrame, pd.DataFrame, dict[str, object]]:
    if not ARCHIVE_PATH.is_file():
        raise FileNotFoundError(f"CAMELS-IND archive is missing: {ARCHIVE_PATH}")

    with zipfile.ZipFile(ARCHIVE_PATH) as archive:
        observed = read_archive_csv(archive, "streamflow_timeseries/streamflow_observed.csv")
        topo = read_archive_csv(archive, "attributes_csv/camels_ind_topo.csv")

    observed_dates = pd.to_datetime(
        dict(year=observed["year"], month=observed["month"], day=observed["day"]),
        errors="coerce",
    )
    elevation = topo.set_index("gauge_id")["elev_mean"].astype(float)
    gauge_elevation = topo.set_index("gauge_id")["gauge_elevation"].astype(float)
    frames: list[pd.DataFrame] = []
    used_catchments = 0
    skipped_catchments = 0

    catchment_ids = [column for column in observed.columns if str(column).isdigit()]
    for gauge_id in catchment_ids:
        gauge_id_int = int(gauge_id)
        series = pd.to_numeric(observed[gauge_id], errors="coerce")
        available = observed_dates.notna() & series.notna()
        if int(available.sum()) < MIN_OBSERVED_DAYS:
            skipped_catchments += 1
            continue

        with zipfile.ZipFile(ARCHIVE_PATH) as archive:
            forcing = read_archive_csv(archive, f"catchment_mean_forcings/{gauge_id_int:05d}.csv")
        forcing["date"] = pd.to_datetime(
            dict(year=forcing["year"], month=forcing["month"], day=forcing["day"]),
            errors="coerce",
        )
        forcing = forcing.sort_values("date").copy()
        forcing["rain_1d"] = pd.to_numeric(forcing["prcp(mm/day)"], errors="coerce").rolling(1, min_periods=1).sum()
        forcing["rain_3d"] = pd.to_numeric(forcing["prcp(mm/day)"], errors="coerce").rolling(3, min_periods=3).sum()
        forcing["rain_7d"] = pd.to_numeric(forcing["prcp(mm/day)"], errors="coerce").rolling(7, min_periods=7).sum()

        soil = pd.to_numeric(forcing["sm_lvl1(kg/m2)"], errors="coerce")
        forcing["soil_saturation"] = normalize_soil(soil, forcing["date"])

        streamflow = pd.DataFrame({"date": observed_dates, "observed_streamflow": series})
        frame = forcing.merge(streamflow, on="date", how="left", validate="one_to_one")
        frame = frame[frame["observed_streamflow"].notna()].copy()
        if len(frame) < MIN_OBSERVED_DAYS:
            skipped_catchments += 1
            continue

        if int((frame["date"] <= CALIBRATION_END).sum()) < MIN_CALIBRATION_DAYS:
            skipped_catchments += 1
            continue

        frame["flood"], _ = label_streamflow(frame["observed_streamflow"], frame["date"])
        frame["river_level_m"] = (
            float(gauge_elevation.loc[gauge_id_int])
            if gauge_id_int in gauge_elevation.index
            else np.nan
        )
        frame["elevation_m"] = float(elevation.loc[gauge_id_int]) if gauge_id_int in elevation.index else np.nan

        frame["catchment_id"] = gauge_id_int
        frame = frame[["date", "catchment_id", *MODEL_FIELDS]].copy()
        frame = frame.dropna(subset=["rain_1d", "rain_3d", "rain_7d", "soil_saturation", "elevation_m"])
        if frame.empty:
            skipped_catchments += 1
            continue

        frames.append(frame)
        used_catchments += 1

    if not frames:
        raise RuntimeError("No CAMELS-IND catchments met the observed-streamflow coverage requirement")

    combined = pd.concat(frames, ignore_index=True).sort_values("date", kind="stable")
    metadata = combined[["date", "catchment_id"]].reset_index(drop=True)
    training = combined[MODEL_FIELDS].reset_index(drop=True)
    stats: dict[str, object] = {
        "used_catchments": used_catchments,
        "skipped_catchments": skipped_catchments,
        "rows": len(training),
        "positives": int(training["flood"].sum()),
        "negatives": int((training["flood"] == 0).sum()),
        "positive_percent": float(training["flood"].mean() * 100.0),
        "threshold_percentile": FLOOD_PERCENTILE,
        "calibration_start": "1980-01-01",
        "calibration_end": CALIBRATION_END.date().isoformat(),
        "training_start": "1980-01-01",
        "training_end": "2004-12-31",
        "validation_start": "2005-01-01",
        "validation_end": "2012-12-31",
        "test_start": "2013-01-01",
        "test_end": "2020-12-31",
    }
    stats["date_start"] = metadata["date"].min().date().isoformat()
    stats["date_end"] = metadata["date"].max().date().isoformat()
    stats["metadata_rows"] = len(metadata)
    return training, metadata, stats


def write_report(stats: dict[str, object]) -> None:
    positives = int(stats["positives"])
    negatives = int(stats["negatives"])
    total = int(stats["rows"])
    report = [
        "# CAMELS-IND Catchment Training Candidate",
        "",
        "Generated by `data/build_camels_training.py`; raw files were not modified.",
        "",
        "## Source",
        "",
        "- CAMELS-IND archive: https://doi.org/10.5281/zenodo.14999580",
        "- Licence: CC-BY-4.0",
        "- Original downloader and download date: not recorded in the supplied project files.",
        "- Coverage: daily catchment forcings and observed streamflow, 1980-01-01 to 2020-12-31",
        "- Reference: Mangukiya et al., ESSD, https://doi.org/10.5194/essd-17-461-2025",
        f"- Generated output columns: {', '.join(MODEL_FIELDS)}",
        "- Aligned non-feature metadata is written separately as `training_metadata.csv` (`date`, `catchment_id`).",
        "",
        "## Label rule",
        "",
        f"- For each catchment, compute the {stats['threshold_percentile']:.0f}th percentile of available",
        f"  observed streamflow during {stats['calibration_start']} through {stats['calibration_end']}.",
        "- `flood = 1` on dates at or above that catchment-specific threshold.",
        "- `flood = 0` below the threshold.",
        "- This is a hydrological data-derived indicator, NOT an IFI event label or an official flood record.",
        "- Main Cause text and flooded-area percentages were not used.",
        "",
        "## Feature derivation",
        "",
        "- `rain_1d`, `rain_3d`, `rain_7d`: rolling sums of CAMELS `prcp(mm/day)`.",
        (
            "- `soil_saturation`: CAMELS `sm_lvl1(kg/m2)` divided by its catchment maximum "
            "during the 1980-2004 calibration window; later values may exceed 1."
        ),
        "- `elevation_m`: CAMELS catchment `elev_mean`.",
        "- `river_level_m`: CAMELS static `gauge_elevation` used as an explicit proxy.",
        "- This proxy is in metres but is gauge elevation above a datum, not observed river water height.",
        "",
        "## Class balance",
        "",
        f"- Used catchments: {stats['used_catchments']}",
        f"- Skipped catchments: {stats['skipped_catchments']}",
        f"- Rows: {total}",
        f"- Positive flood indicator: {positives} ({stats['positive_percent']:.2f}%)",
        f"- Negative flood indicator: {negatives} ({100.0 - float(stats['positive_percent']):.2f}%)",
        "",
        "## Limitation",
        "",
        "- This candidate is catchment-level, not district-level.",
        "- `river_level_m` is a proxy and is not a verified CWC/India-WRIS gauge observation.",
        "- Streamflow percentile labels must not be described as official flood observations.",
        "- Soil normalization and class thresholds use only the 1980-2004 calibration window.",
        "- Rows are in ascending date order for forward-in-time training/validation/test splits.",
        "- Suggested date splits: train 1980-2004, validation 2005-2012, test 2013-2020.",
        (
            "- `training.csv` contains only the seven model fields; `training_metadata.csv` "
            "aligns each row with date and catchment ID for exact temporal splits."
        ),
        f"- Generated row-date range: {stats['date_start']} through {stats['date_end']}.",
    ]
    REPORT_PATH.write_text("\n".join(report) + "\n", encoding="utf-8")


def main() -> None:
    training, metadata, stats = build_training_table()
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    training.to_csv(OUTPUT_PATH, index=False)
    metadata.to_csv(METADATA_PATH, index=False)
    write_report(stats)
    print(f"Wrote {len(training):,} rows to {OUTPUT_PATH.relative_to(REPO_ROOT)}")
    print(f"Wrote aligned date/catchment metadata to {METADATA_PATH.relative_to(REPO_ROOT)}")
    print(f"See {REPORT_PATH.relative_to(REPO_ROOT)}")


if __name__ == "__main__":
    main()
