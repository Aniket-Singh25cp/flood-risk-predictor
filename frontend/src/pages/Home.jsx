/**
 * Home.jsx — Scenario overview and entry point for the predictor.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import RiskBadge from '../components/RiskBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { useHealth } from '../hooks/useHealth.js';
import { getRiskMapData } from '../services/riskMapService.js';
import { buildPredictHref } from '../utils/predictionRoute.js';
import { formatProbability, riskClass, RISK_LEVELS } from '../utils/riskUtils.js';

const WORKFLOWS = [
  {
    number: '01',
    title: 'Explore districts',
    description: 'Browse locations and inspect the inputs behind each scenario.',
    to: '/explorer',
    action: 'Open explorer',
  },
  {
    number: '02',
    title: 'Build a scenario',
    description: 'Adjust rainfall and terrain, then review the model estimate.',
    to: '/predict',
    action: 'Open predictor',
  },
  {
    number: '03',
    title: 'Review trends',
    description: 'Compare illustrative multi-day conditions across locations.',
    to: '/trends',
    action: 'View trends',
  },
];

export default function Home() {
  const { status, modelVersion } = useHealth();
  const { data, loading, error } = useApi(getRiskMapData);
  const districts = useMemo(() => data?.districts ?? [], [data]);
  const [selectedId, setSelectedId] = useState(1);
  const [activeTier, setActiveTier] = useState('Severe');

  useEffect(() => {
    if (districts.length > 0 && !districts.some(district => district.district_id === selectedId)) {
      setSelectedId(districts[0].district_id);
    }
  }, [districts, selectedId]);

  const selectedDistrict = useMemo(
    () => districts.find(district => district.district_id === Number(selectedId)) ?? districts[0] ?? null,
    [districts, selectedId]
  );

  const counts = useMemo(() => {
    const distribution = { Low: 0, Medium: 0, High: 0, Severe: 0 };
    for (const district of districts) {
      if (distribution[district.level] !== undefined) distribution[district.level] += 1;
    }
    return distribution;
  }, [districts]);

  const tierSamples = useMemo(
    () => districts
      .filter(district => district.level === activeTier)
      .sort((first, second) => second.probability - first.probability)
      .slice(0, 4),
    [districts, activeTier]
  );

  return (
    <main className="home-page" aria-label="Flood Risk Predictor home">
      <div className="home-content">
        <section className="home-hero">
          <span className="home-eyebrow">India · Flood scenario workspace</span>
          <h1>Explore the conditions behind flood risk.</h1>
          <p>Inspect district reference points, adjust rainfall inputs, and compare scenario estimates in one focused workspace.</p>
          <div className="home-actions">
            <Link to="/explorer" className="btn btn-primary btn-lg">Explore districts</Link>
            <Link to="/predict" className="btn home-secondary-btn btn-lg">Build a scenario</Link>
          </div>
        </section>

        <section className="home-overview" aria-label="Scenario overview">
          <article className="home-overview-card">
            <div className="home-overview-heading">
              <div>
                <span className="home-card-kicker">Location preview</span>
                <h2>Quick scenario check</h2>
              </div>
              <span className="home-service-status">
                <span className={`status-dot ${status}`} aria-hidden="true" />
                {status === 'online' ? modelVersion ?? 'API online' : `API ${status}`}
              </span>
            </div>

            <label className="form-label" htmlFor="home-district-select">
              Choose a reference location
            </label>
            <select
              id="home-district-select"
              className="form-select predict-input"
              value={selectedDistrict?.district_id ?? ''}
              onChange={event => setSelectedId(Number(event.target.value))}
              disabled={loading || districts.length === 0}
            >
              {districts.map(district => (
                <option key={district.district_id} value={district.district_id}>
                  {district.name} ({district.state})
                </option>
              ))}
            </select>

            {error && <p className="home-status-message" role="status">Location scenarios could not be loaded.</p>}
            {loading && <p className="home-status-message" role="status">Loading location scenarios…</p>}
            {selectedDistrict && !loading && (
              <>
                <div className="home-location-summary">
                  <div className="home-location-heading">
                    <div>
                      <strong>{selectedDistrict.name}</strong>
                      <span>{selectedDistrict.state}</span>
                    </div>
                    <RiskBadge
                      level={selectedDistrict.level}
                      probability={selectedDistrict.probability}
                      size="lg"
                      scoreLabel="scenario score"
                      levelLabel="scenario level"
                    />
                  </div>
                  <div className="prob-bar" aria-label={`Scenario score ${formatProbability(selectedDistrict.probability)}`}>
                    <div
                      className={`prob-bar-fill risk-${riskClass(selectedDistrict.level)}`}
                      style={{ width: `${Math.round(selectedDistrict.probability * 100)}%` }}
                    />
                  </div>
                  <div className="home-rainfall-inputs">
                    <span>1 day <strong>{selectedDistrict.rain_1d} mm</strong></span>
                    <span>3 days <strong>{selectedDistrict.rain_3d} mm</strong></span>
                    <span>7 days <strong>{selectedDistrict.rain_7d} mm</strong></span>
                  </div>
                </div>
                <div className="home-card-actions">
                  <Link to={buildPredictHref(selectedDistrict)} className="btn btn-primary btn-sm">Review in predictor</Link>
                  <Link to="/risk-map" className="btn btn-secondary btn-sm">Open map</Link>
                </div>
              </>
            )}
            <p className="home-data-note">Generated scenario inputs, not local measurements or forecasts.</p>
          </article>

          <article className="home-overview-card">
            <div className="home-overview-heading">
              <div>
                <span className="home-card-kicker">Reference locations</span>
                <h2>Scenario distribution</h2>
              </div>
              <span className="home-point-count">{loading ? '…' : districts.length} points</span>
            </div>
            <div className="home-risk-tiers" role="group" aria-label="Filter locations by scenario level">
              {RISK_LEVELS.map(level => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setActiveTier(level)}
                  aria-pressed={activeTier === level}
                  className={activeTier === level ? 'is-selected' : ''}
                >
                  <strong>{loading ? '—' : counts[level]}</strong>
                  <span>{level}</span>
                </button>
              ))}
            </div>
            <div className="home-scenario-list" aria-live="polite">
              {loading ? (
                <p className="home-status-message">Loading scenarios…</p>
              ) : tierSamples.length === 0 ? (
                <p className="home-status-message">No locations in this scenario level.</p>
              ) : tierSamples.map(district => (
                <button
                  key={district.district_id}
                  type="button"
                  className={`home-scenario-row${selectedDistrict?.district_id === district.district_id ? ' is-selected' : ''}`}
                  onClick={() => setSelectedId(district.district_id)}
                >
                  <span><strong>{district.name}</strong><small>{district.state}</small></span>
                  <span className="home-scenario-row-score">
                    {formatProbability(district.probability)}
                    <RiskBadge level={district.level} scoreLabel="scenario score" levelLabel="scenario level" />
                  </span>
                </button>
              ))}
            </div>
            <p className="home-data-note">Scenario levels describe generated inputs, not observed district risk.</p>
          </article>
        </section>

        <section className="home-workflow-cards" aria-label="Project tools">
          {WORKFLOWS.map(item => (
            <Link className="home-tool-card" key={item.number} to={item.to}>
              <span>{item.number}</span>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
              <strong>{item.action} <span aria-hidden="true">→</span></strong>
            </Link>
          ))}
        </section>

        <p className="home-disclaimer">{data?.disclaimer ?? 'Decision-support estimate. Not an official flood warning.'}</p>
      </div>
    </main>
  );
}
