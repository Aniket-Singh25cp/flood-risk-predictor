# Data notes

Raw datasets are **not committed** (see `.gitignore`). This file records where data comes from so anyone can reproduce it.

| Dataset | Source / link | Licence / terms | Downloaded by | Date | Notes |
|---|---|---|---|---|---|
| `India_Flood_Inventory_v3.csv` | **TODO: verify source and link** | **TODO: verify licence/terms** | **TODO: record downloader** | **TODO: record download date** | 6,876 rows x 23 columns; flood-event inventory. No confirmed binary `flood` label. |
| `District_FloodImpact.csv` | **TODO: verify source and link** | **TODO: verify licence/terms** | **TODO: record downloader** | **TODO: record download date** | 732 rows x 5 columns; district-level human impact summary. |
| `District_FloodedArea.csv` | **TODO: verify source and link** | **TODO: verify licence/terms** | **TODO: record downloader** | **TODO: record download date** | 732 rows x 4 columns; district-level flooded-area percentages. |
| `DFSI.csv` | **TODO: verify source and link** | **TODO: verify licence/terms** | **TODO: record downloader** | **TODO: record download date** | 744 rows x 3 columns; district/state DFSI values. |

## District-level historical-flood label status

No district-level historical-flood label source is approved for this project. The India Flood
Inventory extract is an unapproved candidate event inventory: source and licence still need
verification, and it has no source-provided binary `flood` column. CAMELS-IND is catchment-level
and cannot serve as district flood history.

Do not invent a flood/non-flood label from `Main Cause`, flooded-area values, human impact,
duration, DFSI, or catchment streamflow percentiles. Written approval must define the district/date
key, the positive-label rule, negative-label coverage, source link and licence before historical
events are loaded or used in training.

## Expected model features

The raw CSVs should contain or support derivation of:

| Model field | Meaning | Unit | Raw-column mapping |
|---|---|---|---|
| `rain_1d` | Rainfall over 1 day | **TODO: verify unit** | **TODO: no verified source column identified** |
| `rain_3d` | Rainfall over 3 days | **TODO: verify unit** | **TODO: no verified source column identified** |
| `rain_7d` | Rainfall over 7 days | **TODO: verify unit** | **TODO: no verified source column identified** |
| `river_level_m` | River water level | **TODO: verify unit** | **TODO: no verified source column identified** |
| `soil_saturation` | Soil saturation or moisture level | **TODO: verify unit and meaning** | **TODO: no verified source column identified** |
| `elevation_m` | Terrain elevation | **TODO: verify unit** | **TODO: no verified source column identified** |
| `flood` | Binary flood occurrence label | **TODO: verify encoding** | **TODO: no confirmed binary source column or label mapping identified** |

## Current raw-data profile

- `DFSI.csv`: 744 rows, 3 columns. Dtypes are `Unnamed: 0: str`, `State_Name: str`, and `DFSI: float64`. One of 744 `DFSI` values is missing. No date-named column was identified.
- `District_FloodedArea.csv`: 732 rows, 4 columns. All values are present. Dtypes are `Dist_Name: str`, `Percent_Flooded_Area: float64`, `Parmanent_Water: float64`, and `Corrected_Percent_Flooded_Area: float64`. No date-named column was identified. These flooded-area columns are not confirmed binary labels.
- `District_FloodImpact.csv`: 732 rows, 5 columns. Dtypes are `Dist_Name: str`, `Human_fatality: int64`, `Human_injured: int64`, `Population: int64`, and `Mean_Flood_Duration: float64`. `Mean_Flood_Duration` has 11 missing values. No date-named column was identified.
- `India_Flood_Inventory_v3.csv`: 6,876 rows, 23 columns. `Start Date` and `End Date` parse to 1967-07-02 through 2023-09-12 for 6,856 rows each; 20 values in each date column are missing or unparseable. No confirmed binary `flood` column was identified. `Severity` is 100% missing. No duplicate full rows were found in this file.
- No duplicate full rows were found in any of the four CSVs.
- **TODO: verify whether any raw column can support derivation of `rain_1d`, `rain_3d`, `rain_7d`, `river_level_m`, `soil_saturation`, or `elevation_m`.**
- **TODO: verify source, licence, downloader, and download date for every dataset.**

The flood inventory should not be treated as a binary ML sample until label construction is approved. A diagnostic text heuristic found 2,416 inventory rows whose non-null `Main Cause` contains "flood" and 4,460 rows that do not; this is not a source-provided flood/non-flood label and does not establish class balance.

Run `python data/eda_raw.py` to refresh the generated, factual raw-data profile in `data/eda_raw_report.md`.

## How to add a dataset
1. Download it to `data/raw/` (git-ignored).
2. Add a row above: link, licence, what each column means, what the label means, class balance (count of flood vs non-flood).
3. Put cleaning code in `ml/src/` or a notebook in `ml/notebooks/`, never edit raw files by hand.
4. Anything small enough to share (under about 1 MB, licence permitting) may go in `data/sample/` for tests and demos.

Suggested starting points are listed in the synopsis references: Kaggle flood datasets, India-WRIS, CWC, IMD, NRSC/Bhuvan.
Check each licence and terms of use before using or redistributing data.

## Synthetic India rainfall scenarios

`data/sample/indian_admin2_demo.csv` contains 763 GeoNames India ADM2 gazetteer points. The names,
state labels and coordinates come from the [GeoNames India export](https://www.geonames.org/export/);
its public data is provided under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with
attribution to GeoNames. GeoNames describes the data as provided "as is", without a warranty of
accuracy or completeness. These points are not district boundaries or verified official centroids.

Rebuild the fixture after downloading the GeoNames India archive to the ignored path
`data/raw/geonames_IN.zip`:

```text
python data/build_demo_districts.py
```

The fixture's `rainfall_scenario` column cycles through five explicitly synthetic hypothetical
patterns. `rain_1d`, `rain_3d`, and `rain_7d` are varied, cumulative inputs in millimetres, generated
deterministically from each GeoNames ID. They are not observed or forecast rainfall, and the scenario
assignment is not geographically calibrated. The backend applies the clearly labeled synthetic demo
model to these inputs to illustrate scenario changes. This fixture must not be used to train, validate,
or report model performance. It is separate from the CAMELS-IND catchment-level experiment.

## Offline synthetic training benchmark

Run `python -m ml.src.train --synthetic` to recreate
`data/sample/synthetic_training_benchmark.csv` and smoke-test the training pipeline. The rows contain
the model's six numeric inputs, a generated binary `flood` target, and
`data_provenance=synthetic-benchmark-v1`. Rainfall windows are cumulative; labels are generated from
a synthetic score rule with noise and a chosen class rate, not from observed flood records.

This benchmark has no real district, state, river-location, or event-history labels. Its generated
labels are derived from a synthetic score rule with noise; a classifier trained on it learns that
generator, not observed flood outcomes. It does not fill missing values in real datasets, validate
geographic risk patterns, or support operational predictions. Its separate
`ml/models/synthetic_demo_model.joblib` artifact is used only for clearly disclosed demonstrations;
never present its scores or metrics as real or validated district flood predictions. The trainer
continues to refuse saving benchmark-derived models to `ml/models/model.joblib`.

## Preparation status

Run `python data/prepare_data.py` to clean the available district, event, and state data into `data/processed/`.
The script:

- normalizes district names and outer-merges impact and flooded-area district tables;
- median-imputes missing `Mean_Flood_Duration`;
- parses inventory dates and removes impossible negative durations;
- validates that numeric columns used by preparation are not negative;
- writes human-reviewable `district_flood_data.csv`, `flood_inventory_clean.csv`, and `dfsi_clean.csv`.

These outputs are **not yet training-ready**. The raw files do not provide the project feature schema
(`rain_1d`, `rain_3d`, `rain_7d`, `river_level_m`, `soil_saturation`, `elevation_m`) or an approved binary `flood`
target. Do not derive a target from a heuristic or turn a continuous flooded-area percentage into a label without
written approval.

## Collected-source status

The new source bundle is stored in `data/raw/Flood data set/`. It contains:

| File | Source | Coverage observed in file | Provenance |
|---|---|---|---|
| `CAMELS_IND_All_Catchments.zip` | CAMELS-IND / Zenodo | CC-BY-4.0; 472 peninsular catchments; daily meteorological forcings and observed streamflow for 1980-01-01 to 2020-12-31 | Downloader and download date not recorded; https://doi.org/10.5281/zenodo.14999580 |
| `rwl_manual_hr_cwc_998_2021_2025.csv` | Central Water Commission | 2024-01-01 to 2025-12-31 in the supplied extract; 2 stations and 2 districts | TODO: record official CWC page, licence and download date |
| `sm_Bihar_2018.csv` | NWIC-style Bihar soil-moisture extract | Bihar; 2018-06-01 to 2018-12-31; 38 districts | TODO: verify NWIC source URL, licence, downloader and download date |
| `India_Flood_Inventory_v3 (1).csv` | India Flood Inventory / IFI-Impacts | 1967-07-02 to 2023-09-12; 6,856 parseable starts and ends | TODO: verify source URL and licence |
| `DFSI (1).csv`, `District_FloodedArea (1).csv` | Existing district summaries | 732-744 district/state rows; no date dimension | Supplementary only; licence and source TODO |

CAMELS-IND licence metadata reports `CC-BY-4.0`. Cite Mangukiya et al. ESSD
(https://doi.org/10.5194/essd-17-461-2025) when using this source.

### Training-readiness findings

- The supplied CWC extract and IFI inventory do not overlap in time: CWC starts in 2024 and IFI ends in 2023.
- The Bihar soil extract has no matching Bihar flood events in IFI during 2018.
- No separate IMD rainfall extract or SRTM 30 m raster was found in the supplied folder.
- CAMELS-IND supplies catchment precipitation and soil moisture, but it covers Peninsular India and cannot be joined to the Bihar district rows as an observed district-time match.
- CAMELS-IND supplies catchment elevation attributes, not a district-level SRTM 30 m raster. It is therefore not a safe elevation substitute for every training row.
- `river_level_m` remains unavailable for the 2018 Bihar candidate because the CWC extract does not cover 2018.

Do not fill these gaps with zero, a mean, a heuristic flood threshold, `Main Cause` text, or flooded-area percentages.
That would create false positive or negative labels and leak source assumptions into the model.

Run `python data/prepare_training.py` to re-check the overlap and print the blocking report. The script deliberately stops
unless it finds verified rainfall, river-level, soil-moisture, elevation, and binary-label coverage for the same
district/time records.

## CAMELS-IND catchment candidate

If catchment-level training is acceptable, run:

```text
python data/build_camels_training.py
```

This creates `data/processed/training.csv` with exactly:

```text
rain_1d,rain_3d,rain_7d,river_level_m,soil_saturation,elevation_m,flood
```

The source is CAMELS-IND from Zenodo (DOI `10.5281/zenodo.14999580`, CC-BY-4.0); cite
Mangukiya et al. (https://doi.org/10.5194/essd-17-461-2025). The original downloader and
download date were not recorded. The output columns are the seven model fields above.

CAMELS-IND is a catchment-level hydrometeorological and attributes dataset for 472 catchments
in Peninsular India. It is **not** a district flood-history dataset and must not be joined or
reported as district-level flood observations. Its 95th-percentile observed-streamflow indicator
is a catchment-level proxy, not an official flood event or district label.

Verified provenance fields:

| Field | CAMELS-IND status |
|---|---|
| Publisher/archive | Zenodo, record `14999580` |
| DOI | `10.5281/zenodo.14999580` |
| Licence | CC-BY-4.0 |
| Geographic scope | 472 Peninsular India catchments |
| Period | 1980-01-01 to 2020-12-31 |
| Scientific reference | Mangukiya et al., ESSD 17, 461-491 (2025), https://doi.org/10.5194/essd-17-461-2025 |
| Original downloader | Not recorded in the supplied project files |
| Original download date | Not recorded in the supplied project files |

Missing provenance fields must remain explicitly unknown until the person who downloaded the
archive records the downloader and download date. Do not infer or backfill those fields.

The label encoding is `flood=1` when observed streamflow is at or above that catchment's
95th-percentile streamflow during the 1980-2004 calibration period, and `flood=0` below it.
This is an exploratory hydrological indicator, not an official IFI or CWC flood label. The
rule uses observed CAMELS streamflow discharge, not `Main Cause` text or flooded-area values.
The resulting class counts are recorded in `data/camels_training_report.md`.
The generated dataset currently has 2,771,259 rows from 253 catchments: 144,638 positive
labels (5.22%) and 2,626,621 negative labels (94.78%).

The builder also writes `data/processed/training_metadata.csv`, aligned row-for-row with the
model CSV and containing `date` and `catchment_id`. It is used only for chronological splitting,
not as model input. Soil moisture is divided by each catchment's maximum in 1980-2004; later
values can exceed 1. `river_level_m` is populated with static CAMELS gauge elevation as an
explicit proxy; it is not observed river water height. Do not interpret this candidate as
district-level data or use it as an operational flood model.
Both processed files are tracked with Git LFS. Install Git LFS before cloning, or run `git lfs pull`
after cloning to download their contents.

For model evaluation, train on 1980-2004, validate on 2005-2012, and test on 2013-2020.
The trainer automatically reads the aligned metadata sidecar when given this `training.csv`:

```text
python -m ml.src.train --csv data/processed/training.csv
```

The sidecar is required for chronological evaluation. `--random-split` is available only when
you intentionally choose a random split for another prepared dataset.

## River-level availability

The supplied CWC file covers 2024-01-01 to 2025-12-31 and does not overlap the CAMELS-IND period of
1980-01-01 to 2020-12-31. It also contains only 2 stations/districts, while CAMELS-IND uses 472 catchment gauges.
No discharge-to-gauge-height conversion or CWC-to-CAMELS interpolation was used.

For a complete available-data model schema, the CAMELS builder uses static `gauge_elevation` as `river_level_m`.
This is explicitly a proxy for the missing river-height time series, not an observed river water-level value.
