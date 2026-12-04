import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPredictHref, readPredictionPrefill } from '../src/utils/predictionRoute.js';

test('buildPredictHref carries selected district scenario inputs into the predictor', () => {
  const href = buildPredictHref({
    district_id: 3,
    rain_1d: 117.8,
    rain_3d: 345.7,
    rain_7d: 521.4,
    elevation_m: 121,
  });

  assert.equal(
    href,
    '/predict?district_id=3&rain_1d=117.8&rain_3d=345.7&rain_7d=521.4&elevation_m=121'
  );
});

test('readPredictionPrefill preserves zero and ignores invalid optional values', () => {
  const values = readPredictionPrefill(new URLSearchParams(
    'district_id=3&rain_1d=0&rain_3d=42.5&rain_7d=90&elevation_m=121&soil_saturation=unknown'
  ));

  assert.deepEqual(values, {
    district_id: '3',
    latitude: '',
    longitude: '',
    rain_1d: '0',
    rain_3d: '42.5',
    rain_7d: '90',
    river_level_m: '',
    soil_saturation: '',
    elevation_m: '121',
  });
});

test('buildPredictHref rejects a missing district identifier', () => {
  assert.throws(() => buildPredictHref({ rain_1d: 10 }), {
    name: 'TypeError',
    message: 'A valid district_id is required to build a predictor link.',
  });
});
