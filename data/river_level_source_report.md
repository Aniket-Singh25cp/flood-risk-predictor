# River-Level Source Report

Generated 2026-11-29.

## Available CWC data

- File: `data/raw/Flood data set/rwl_manual_hr_cwc_998_2021_2025.csv`
- Column: `River Water Level Manual Hourly (meter)`
- Observed range: 2024-01-01 to 2025-12-31
- Stations: 2
- Districts: 2
- Unit: metres

## CAMELS-IND period

- Observed streamflow and forcing period: 1980-01-01 to 2020-12-31
- Catchments: 472
- Observed streamflow unit: m3/s

## Result

No compatible river-level join could be completed:

1. CWC has no 1980–2020 date overlap with CAMELS-IND.
2. CWC has 2 district/station rows, not 472 CAMELS catchments.
3. CAMELS observed streamflow is discharge, not gauge height.
4. CAMELS has gauge elevation, but gauge elevation cannot reconstruct `river_level_m`.
5. No matching historical meter-level public dataset was found during the source checks.
6. CWC station-name and coordinate checks found no match with CAMELS-IND gauge records.
7. The nearest CAMELS coordinates to the CWC stations were more than 1 degree away and were not valid gauge matches.

The CAMELS builder completes the exact CSV schema using `gauge_elevation` as a static proxy for
`river_level_m`. It must not be described as observed river-height data or official flood data.
