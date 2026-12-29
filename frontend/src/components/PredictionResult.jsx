/**
 * PredictionResult.jsx
 * Presents a concise scenario score and the inputs used to produce it.
 */

import RiskBadge from './RiskBadge.jsx';
import { formatProbability, riskClass } from '../utils/riskUtils.js';
import { FIELD_CONFIG } from '../utils/validation.js';

const RESULT_FIELDS = [
  ['rain_1d', '24-hour rainfall'],
  ['rain_3d', '3-day rainfall'],
  ['rain_7d', '7-day rainfall'],
  ['river_level_m', 'River level'],
  ['soil_saturation', 'Soil saturation'],
  ['elevation_m', 'Elevation'],
];

function formatInputValue(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  const unit = FIELD_CONFIG[field]?.unit;
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(number);
  return unit === '(0 – 1)' ? formatted : `${formatted} ${unit}`;
}

export default function PredictionResult({ result, inputs = {}, location }) {
  if (!result) return null;

  const pct = formatProbability(result.probability);
  const cls = riskClass(result.level);
  const assumed = new Set(result.inputs_assumed ?? []);

  return (
    <div className="prediction-result" role="region" aria-label="Scenario estimate result">
      {location && <p className="result-location">{location}</p>}
      <div className="result-score-panel">
        <div className={`result-score-orb risk-${cls}`}>
          <strong>{pct}</strong>
          <span>scenario score</span>
        </div>
        <div className="result-level">
          <span className="result-overline">Estimated category</span>
          <RiskBadge
            level={result.level}
            probability={result.probability}
            size="lg"
            scoreLabel="scenario score"
            levelLabel="scenario level"
          />
        </div>
      </div>

      <div className="result-details">
        <div className="result-section-heading">
          <div>
            <h3>Inputs considered</h3>
            <p>These are the values sent to the model for this estimate.</p>
          </div>
        </div>

        <div className="result-input-grid">
          {RESULT_FIELDS.map(([field, label]) => {
            const value = formatInputValue(inputs[field], field);
            const usedDefault = !value && assumed.has(field);
            return (
              <div className="result-input" key={field}>
                <span>{label}</span>
                <strong>{value ?? (usedDefault ? 'Model default' : 'Not entered')}</strong>
              </div>
            );
          })}
        </div>

        {result.model_provenance === 'synthetic-benchmark-v1' && (
          <p className="result-provenance">
            Synthetic benchmark model; not validated against observed district flood outcomes.
          </p>
        )}

        <p className="result-disclaimer">
          {result.disclaimer ?? 'Decision-support estimate. Not an official flood warning.'}
        </p>
      </div>
    </div>
  );
}
