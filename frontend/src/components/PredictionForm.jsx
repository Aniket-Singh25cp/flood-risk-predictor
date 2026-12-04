/**
 * PredictionForm.jsx
 * Full-width multi-column form for POST /predict.
 * Fields and ranges match docs/api-contract.md and backend/app/schemas.py.
 */

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FIELD_CONFIG, validateForm, buildPayload } from '../utils/validation.js';
import { readPredictionPrefill } from '../utils/predictionRoute.js';
import { submitPrediction } from '../services/predictionService.js';
import { fetchDistricts } from '../services/api.js';
import { useApi } from '../hooks/useApi.js';
import LoadingState from './LoadingState.jsx';

const INITIAL_VALUES = {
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

function FormField({ name, value, error, onChange }) {
  const cfg = FIELD_CONFIG[name];
  if (!cfg) return null;
  return (
    <div className="form-group">
      <label className="form-label" htmlFor={`field-${name}`}>
        {cfg.label}
        <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400, marginLeft: 5, fontSize: '0.8125rem' }}>
          ({cfg.unit})
        </span>
        {cfg.required
          ? <span className="required" aria-label="required"> *</span>
          : <span className="optional"> optional</span>}
      </label>
      <input
        id={`field-${name}`}
        name={name}
        type="number"
        className={`form-input predict-input${error ? ' error' : ''}`}
        value={value}
        onChange={e => onChange(name, e.target.value)}
        min={cfg.min}
        max={cfg.max}
        step={cfg.step}
        placeholder={cfg.hint}
        aria-describedby={error ? `err-${name}` : `hint-${name}`}
        aria-required={cfg.required}
        aria-invalid={!!error}
      />
      {error
        ? <span id={`err-${name}`} className="form-error" role="alert">{error}</span>
        : <span id={`hint-${name}`} className="form-hint">{cfg.hint}</span>
      }
    </div>
  );
}

export default function PredictionForm({ onResult }) {
  const [searchParams] = useSearchParams();
  const { data, loading: districtsLoading, error: districtsError } = useApi(fetchDistricts);
  const districts = useMemo(() => data ?? [], [data]);
  const [values, setValues] = useState(() => readPredictionPrefill(searchParams));
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [locationMode, setLocationMode] = useState('district');
  const hasScenarioPrefill = ['rain_1d', 'rain_3d', 'rain_7d'].some(field => searchParams.has(field));

  useEffect(() => {
    setValues(readPredictionPrefill(searchParams));
    setLocationMode('district');
  }, [searchParams]);

  useEffect(() => {
    if (!values.district_id || !districts.length) return;
    const district = districts.find(item => String(item.id) === values.district_id);
    if (district?.elevation_m === null || district?.elevation_m === undefined) return;
    setValues(current => (
      current.elevation_m === ''
        ? { ...current, elevation_m: String(district.elevation_m) }
        : current
    ));
  }, [districts, values.district_id]);

  function handleChange(name, value) {
    setValues(v => ({ ...v, [name]: value }));
    if (errors[name]) setErrors(e => { const n = { ...e }; delete n[name]; return n; });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);

    const formValues = {
      ...values,
      ...(locationMode === 'district'
        ? { latitude: '', longitude: '' }
        : { district_id: '' }),
    };

    const { errors: errs, valid } = validateForm(formValues);
    setErrors(errs);
    if (!valid) return;

    setLoading(true);
    try {
      const payload = buildPayload(formValues);
      const result  = await submitPrediction(payload);
      const selectedDistrict = locationMode === 'district'
        ? districts.find(district => String(district.id) === String(formValues.district_id))
        : null;
      const locationLabel = selectedDistrict
        ? `${selectedDistrict.name}, ${selectedDistrict.state}`
        : locationMode === 'latlon'
          ? `Coordinates ${Number(formValues.latitude).toFixed(3)}°, ${Number(formValues.longitude).toFixed(3)}°`
          : null;
      onResult(result, payload, locationLabel);
    } catch (err) {
      setSubmitError(err);
      onResult(null, null);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setValues(INITIAL_VALUES);
    setErrors({});
    setSubmitError(null);
    onResult(null, null);
  }

  return (
    <form onSubmit={handleSubmit} onReset={handleReset} noValidate aria-label="Flood risk prediction form">
      {hasScenarioPrefill && (
        <p className="predict-prefill-note" role="status">
          Map scenario loaded. Review or edit its rainfall values before running the estimate.
        </p>
      )}

      {/* Location section */}
      <fieldset className="predict-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <legend className="predict-section-title">
            Domain / Location <span style={{ color: 'var(--color-error)' }}>*</span>
          </legend>
          <div style={{ display: 'flex', gap: 8 }}>
            {['district', 'latlon'].map(mode => (
              <button
                key={mode}
                type="button"
                className={`btn btn-sm ${locationMode === mode ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setLocationMode(mode); setErrors(e => { const n = {...e}; delete n.location; return n; }); }}
                aria-pressed={locationMode === mode}
              >
                {mode === 'district' ? 'Select district' : 'Enter coordinates'}
              </button>
            ))}
          </div>
        </div>

        {errors.location && (
          <span className="form-error" role="alert">{errors.location}</span>
        )}

        {locationMode === 'district' ? (
          <div className="form-group">
            <label className="form-label" htmlFor="field-district_id">District</label>
            <select
              id="field-district_id"
              name="district_id"
              className="form-select predict-input"
              value={values.district_id}
              onChange={e => handleChange('district_id', e.target.value)}
              disabled={districtsLoading || Boolean(districtsError)}
              aria-required="true"
            >
              <option value="">{districtsLoading ? 'Loading district points…' : '— select a district —'}</option>
              {districts.map(d => (
                <option key={d.id} value={d.id}>{d.name} ({d.state})</option>
              ))}
            </select>
            {districtsError
              ? <span className="form-error" role="alert">Could not load district points. Enter coordinates instead.</span>
              : <span className="form-hint">Choose a district or use coordinates for this scenario.</span>}
          </div>
        ) : (
          <div className="predict-grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor="field-latitude">
                Latitude <span className="required" aria-label="required"> *</span>
              </label>
              <input
                id="field-latitude"
                name="latitude"
                type="number"
                className={`form-input predict-input${errors.latitude ? ' error' : ''}`}
                value={values.latitude}
                onChange={e => handleChange('latitude', e.target.value)}
                min={6.0} max={38.0} step={0.0001}
                placeholder="6.0 – 38.0"
                aria-describedby={errors.latitude ? 'err-latitude' : 'hint-latitude'}
                aria-invalid={!!errors.latitude}
              />
              {errors.latitude
                ? <span id="err-latitude" className="form-error" role="alert">{errors.latitude}</span>
                : <span id="hint-latitude" className="form-hint">India: 6.0°N – 38.0°N</span>}
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="field-longitude">
                Longitude <span className="required" aria-label="required"> *</span>
              </label>
              <input
                id="field-longitude"
                name="longitude"
                type="number"
                className={`form-input predict-input${errors.longitude ? ' error' : ''}`}
                value={values.longitude}
                onChange={e => handleChange('longitude', e.target.value)}
                min={68.0} max={98.0} step={0.0001}
                placeholder="68.0 – 98.0"
                aria-describedby={errors.longitude ? 'err-longitude' : 'hint-longitude'}
                aria-invalid={!!errors.longitude}
              />
              {errors.longitude
                ? <span id="err-longitude" className="form-error" role="alert">{errors.longitude}</span>
                : <span id="hint-longitude" className="form-hint">India: 68.0°E – 98.0°E</span>}
            </div>
          </div>
        )}
      </fieldset>

      {/* Rainfall section — 3-column grid filling the page */}
      <fieldset className="predict-section">
        <legend className="predict-section-title">
          Rainfall Forcing <span style={{ color: 'var(--color-error)' }}>*</span>
        </legend>
        <div className="predict-grid-3">
          {['rain_1d', 'rain_3d', 'rain_7d'].map(name => (
            <FormField key={name} name={name} value={values[name]} error={errors[name]} onChange={handleChange} />
          ))}
        </div>
      </fieldset>

      {/* Optional fields — 3-column grid filling the page */}
      <fieldset className="predict-section">
        <legend className="predict-section-title">
          Hydrological &amp; Terrain <span style={{ color: 'var(--color-text-secondary)', fontWeight: 400, fontSize: '0.8125rem' }}>(optional)</span>
        </legend>
        <div className="predict-grid-3">
          {['river_level_m', 'soil_saturation', 'elevation_m'].map(name => (
            <FormField key={name} name={name} value={values[name]} error={errors[name]} onChange={handleChange} />
          ))}
        </div>
        <p className="form-hint">
          Leave unknown optional values blank to use the model defaults.
        </p>
      </fieldset>

      {/* Submit error */}
      {submitError && (
        <div className="alert-banner error" role="alert" style={{ marginBottom: 16 }}>
          <span aria-hidden="true">⚠</span>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{submitError.message}</div>
            {submitError.status === 422 && Array.isArray(submitError.detail) && (
              <ul style={{ paddingLeft: 16, fontSize: '0.8125rem', margin: '4px 0 0' }}>
                {submitError.detail.map((e, i) => (
                  <li key={i}><strong>{e.loc?.slice(1).join(' → ')}:</strong> {e.msg}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="predict-actions">
        <button
          type="submit"
          className="btn btn-primary btn-lg"
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? <LoadingState inline message="Calculating estimate…" /> : 'Generate estimate'}
        </button>
        <button type="reset" className="btn btn-secondary btn-lg" disabled={loading}>
          Clear
        </button>
      </div>
    </form>
  );
}
