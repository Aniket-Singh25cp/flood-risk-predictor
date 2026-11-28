import pandas as pd

from data.prepare_data import normalize_district


def test_normalize_district_name_for_merge():
    assert normalize_district("  North  24 Parganas ") == "north 24 parganas"
    assert normalize_district("S.P.S. Nellore") == "s p s nellore"
    assert normalize_district(pd.NA) == ""
