const PREFILL_FIELDS = [
  'rain_1d',
  'rain_3d',
  'rain_7d',
  'river_level_m',
  'soil_saturation',
  'elevation_m',
];

const EMPTY_VALUES = {
  district_id: '',
  latitude: '',
  longitude: '',
  rain_1d: '',
  rain_3d: '',
  rain_7d: '',
  river_level_m: '',
  soil_saturation: '',
  elevation_m: '',
};

export function buildPredictHref(district) {
  const districtId = district?.district_id;
  if (
    districtId === null
    || districtId === undefined
    || String(districtId).trim() === ''
    || !Number.isInteger(Number(districtId))
    || Number(districtId) < 1
  ) {
    throw new TypeError('A valid district_id is required to build a predictor link.');
  }

  const params = new URLSearchParams({ district_id: String(districtId) });
  for (const field of PREFILL_FIELDS) {
    const value = district[field];
    if (value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))) {
      params.set(field, String(value));
    }
  }

  return `/predict?${params.toString()}`;
}

export function readPredictionPrefill(searchParams) {
  const values = { ...EMPTY_VALUES };
  const districtId = searchParams.get('district_id');
  if (districtId && /^\d+$/.test(districtId)) values.district_id = districtId;

  for (const field of PREFILL_FIELDS) {
    const value = searchParams.get(field);
    if (value !== null && value.trim() !== '' && Number.isFinite(Number(value))) {
      values[field] = value;
    }
  }

  return values;
}
