"""GeoNames district points with synthetic weather inputs for the demo map."""

from __future__ import annotations

import csv
from pathlib import Path

DEMO_DATA_PATH = Path(__file__).resolve().parents[2] / "data" / "sample" / "indian_admin2_demo.csv"


def load_demo_districts() -> list[dict[str, int | float | str | None]]:
    if not DEMO_DATA_PATH.is_file():
        raise FileNotFoundError(f"Demo district data is missing: {DEMO_DATA_PATH}")

    districts = []
    with DEMO_DATA_PATH.open(encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        required = {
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
        }
        if not required.issubset(reader.fieldnames or []):
            missing = sorted(required - set(reader.fieldnames or []))
            raise ValueError(f"Demo district data is missing columns: {missing}")

        for row in reader:
            if row["synthetic_inputs"].lower() != "true":
                raise ValueError("Demo map inputs must be explicitly marked synthetic")
            districts.append(
                {
                    "district_id": int(row["district_id"]),
                    "geonames_id": int(row["geonames_id"]),
                    "name": row["name"],
                    "state": row["state"],
                    "latitude": float(row["latitude"]),
                    "longitude": float(row["longitude"]),
                    "elevation_m": float(row["elevation_m"]) if row["elevation_m"] else None,
                    "rainfall_scenario": row["rainfall_scenario"],
                    "rain_1d": float(row["rain_1d"]),
                    "rain_3d": float(row["rain_3d"]),
                    "rain_7d": float(row["rain_7d"]),
                }
            )

    if not districts:
        raise ValueError("Demo district data is empty")
    if len({district["district_id"] for district in districts}) != len(districts):
        raise ValueError("Demo district IDs must be unique")
    return districts


SAMPLE_DISTRICTS = load_demo_districts()
MOCK_RAIN = {
    district["district_id"]: (
        float(district["rain_1d"]),
        float(district["rain_3d"]),
        float(district["rain_7d"]),
    )
    for district in SAMPLE_DISTRICTS
}
