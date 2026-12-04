"""Build a GeoNames-based district-point fixture with synthetic demo rainfall."""

from __future__ import annotations

import csv
import random
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SOURCE_PATH = REPO_ROOT / "data" / "raw" / "geonames_IN.zip"
OUTPUT_PATH = REPO_ROOT / "data" / "sample" / "indian_admin2_demo.csv"
PREFERRED_IDS = {
    "Patna": 1,
    "Kamrup Metropolitan": 2,
    "Lucknow District": 3,
    "Ernakulam": 4,
}
SCENARIO_PROFILES = {
    "dry": ((0.0, 5.0), (0.0, 15.0), (0.0, 30.0)),
    "light": ((0.0, 20.0), (5.0, 50.0), (10.0, 100.0)),
    "moderate": ((10.0, 50.0), (10.0, 100.0), (20.0, 200.0)),
    "heavy": ((25.0, 100.0), (50.0, 200.0), (75.0, 300.0)),
    "intense": ((60.0, 180.0), (100.0, 350.0), (150.0, 500.0)),
}
FIELDS = [
    "district_id",
    "geonames_id",
    "name",
    "state",
    "latitude",
    "longitude",
    "elevation_m",
    "rainfall_scenario",
    "rain_1d",
    "rain_3d",
    "rain_7d",
    "synthetic_inputs",
]


def make_rainfall_scenario(geonames_id: int) -> tuple[str, float, float, float]:
    scenarios = list(SCENARIO_PROFILES)
    scenario = scenarios[geonames_id % len(scenarios)]
    rng = random.Random(geonames_id)
    rain_1d_range, extra_two_days_range, extra_four_days_range = SCENARIO_PROFILES[scenario]

    rain_1d = round(rng.uniform(*rain_1d_range), 1)
    rain_3d = round(rain_1d + rng.uniform(*extra_two_days_range), 1)
    rain_7d = round(rain_3d + rng.uniform(*extra_four_days_range), 1)
    return scenario, rain_1d, rain_3d, rain_7d


def build_rows() -> list[dict[str, str | int | float | bool]]:
    if not SOURCE_PATH.is_file():
        raise FileNotFoundError(f"Download GeoNames India data first: {SOURCE_PATH}")

    with zipfile.ZipFile(SOURCE_PATH) as archive:
        member = next(name for name in archive.namelist() if name.endswith("IN.txt"))
        with archive.open(member) as source:
            rows = list(csv.reader((line.decode("utf-8") for line in source), delimiter="\t"))

    states = {
        row[10]: row[2] for row in rows if len(row) > 10 and row[6] == "A" and row[7] == "ADM1" and row[8] == "IN"
    }
    districts = [row for row in rows if len(row) > 16 and row[6] == "A" and row[7] == "ADM2" and row[8] == "IN"]
    if len(districts) != 763:
        raise ValueError(f"Expected 763 GeoNames ADM2 points; found {len(districts)}")

    district_by_name = {row[2]: row for row in districts}
    missing_preferred = set(PREFERRED_IDS) - district_by_name.keys()
    if missing_preferred:
        raise ValueError(f"GeoNames source is missing preferred demo districts: {sorted(missing_preferred)}")

    preferred_rows = [district_by_name[name] for name in PREFERRED_IDS]
    preferred_geonames_ids = {row[0] for row in preferred_rows}
    remaining = sorted(
        (row for row in districts if row[0] not in preferred_geonames_ids),
        key=lambda row: (states.get(row[10], ""), row[2].casefold(), int(row[0])),
    )
    ordered = preferred_rows + remaining

    result: list[dict[str, str | int | float | bool]] = []
    for row in ordered:
        state = states.get(row[10])
        if not state:
            raise ValueError(f"Missing GeoNames state for district {row[2]!r}")
        state = state.removeprefix("State of ")
        source_id = int(row[0])
        district_id = PREFERRED_IDS[row[2]] if row[2] in PREFERRED_IDS else source_id
        scenario, rain_1d, rain_3d, rain_7d = make_rainfall_scenario(source_id)
        result.append(
            {
                "district_id": district_id,
                "geonames_id": source_id,
                "name": row[2],
                "state": state,
                "latitude": float(row[4]),
                "longitude": float(row[5]),
                "elevation_m": float(row[16]) if row[16] else "",
                "rainfall_scenario": scenario,
                "rain_1d": rain_1d,
                "rain_3d": rain_3d,
                "rain_7d": rain_7d,
                "synthetic_inputs": True,
            }
        )

    if len({row["district_id"] for row in result}) != len(result):
        raise ValueError("Generated demo district IDs are not unique")
    return result


def main() -> None:
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    rows = build_rows()
    with OUTPUT_PATH.open("w", newline="", encoding="utf-8") as output:
        writer = csv.DictWriter(output, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(rows)
    print(f"Wrote {len(rows):,} GeoNames ADM2 scenario points to {OUTPUT_PATH.relative_to(REPO_ROOT)}")
    print("Rainfall inputs are synthetic and intended only for the illustrative map.")


if __name__ == "__main__":
    main()
