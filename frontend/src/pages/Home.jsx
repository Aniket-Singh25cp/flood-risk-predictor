/**
 * Home.jsx — Interactive landing page over a clear hydrological background cover.
 * Uses live GET /health and GET /risk-map data; keeps Risk Map & Predict CTAs prominent.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useHealth } from '../hooks/useHealth.js';
import { useApi } from '../hooks/useApi.js';
import { getRiskMapData } from '../services/riskMapService.js';
import RiskBadge from '../components/RiskBadge.jsx';
import { formatProbability, riskClass, RISK_LEVELS } from '../utils/riskUtils.js';

export default function Home() {
  const { status, modelVersion } = useHealth();
  const { data, loading } = useApi(getRiskMapData);
  const [selectedId, setSelectedId] = useState(1);
  const [activeTier, setActiveTier] = useState('Severe');

  const districts = useMemo(() => data?.districts ?? [], [data]);

  useEffect(() => {
    if (districts.length > 0 && !districts.some(d => d.district_id === selectedId)) {
      setSelectedId(districts[0].district_id);
    }
  }, [districts, selectedId]);

  const selectedDistrict = useMemo(
    () => districts.find(d => d.district_id === Number(selectedId)) ?? districts[0] ?? null,
    [districts, selectedId]
  );

  const counts = useMemo(() => {
    const map = { Low: 0, Medium: 0, High: 0, Severe: 0 };
    for (const d of districts) {
      if (map[d.level] !== undefined) map[d.level] += 1;
    }
    return map;
  }, [districts]);

  const tierSamples = useMemo(() => {
    return districts
      .filter(d => d.level === activeTier)
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 4);
  }, [districts, activeTier]);

  return (
    <main
      aria-label="Flood Risk Predictor home"
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 'calc(100vh - var(--navbar-height))',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 'var(--space-8) var(--space-5) var(--space-5)',
        backgroundImage: "linear-gradient(to bottom, rgba(10, 15, 24, 0.30), rgba(10, 15, 24, 0.44)), url('/hero-bg.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
        backgroundRepeat: 'no-repeat',
      }}
    >
      <div style={{ maxWidth: 1120, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
        {/* Hero: Title, Subtitle, and 2 Main CTA Buttons */}
        <section style={{ textAlign: 'center', paddingTop: 'var(--space-4)', color: '#ffffff' }}>
          <h1 style={{
            fontSize: 'clamp(2.1rem, 4.5vw, 3.1rem)',
            fontWeight: 700,
            lineHeight: 1.12,
            letterSpacing: '-0.02em',
            color: '#ffffff',
            textShadow: '0 2px 10px rgba(0,0,0,0.45)',
            marginBottom: 'var(--space-3)',
          }}>
            Flood Risk Predictor
          </h1>

          <p style={{
            fontSize: 'clamp(0.95rem, 1.8vw, 1.125rem)',
            color: 'rgba(255, 255, 255, 0.94)',
            textShadow: '0 1px 6px rgba(0,0,0,0.45)',
            maxWidth: 640,
            margin: '0 auto var(--space-6)',
            lineHeight: 1.6,
          }}>
            District-level flood scenario monitoring and heuristic risk estimation across India.
          </p>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Link
              to="/risk-map"
              className="btn btn-primary btn-lg"
              style={{ background: '#233b8b', borderColor: '#3b5bdb', minWidth: 165, boxShadow: '0 4px 14px rgba(0,0,0,0.28)' }}
            >
              Risk Map
            </Link>
            <Link
              to="/predict"
              className="btn btn-secondary btn-lg"
              style={{ background: 'rgba(255, 255, 255, 0.94)', color: '#141c24', borderColor: 'transparent', minWidth: 165, boxShadow: '0 4px 14px rgba(0,0,0,0.22)' }}
            >
              Predict
            </Link>
          </div>
        </section>

        {/* Interactive Translucent Workbench Strip */}
        <section
          aria-label="Interactive scenario overview"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 'var(--space-4)',
            alignItems: 'stretch',
          }}
        >
          {/* Left Interactive Card: Instant District Lookup */}
          <div className="predict-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <div className="predict-card-header">
                <span className="card-title">Quick District Scenario Check</span>
                <span className="mock-notice">Synthetic</span>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="home-district-select">
                    Select a GeoNames ADM2 location ({districts.length || '…'})
                  </label>
                  <select
                    id="home-district-select"
                    className="form-select predict-input"
                    value={selectedDistrict?.district_id ?? ''}
                    onChange={e => setSelectedId(Number(e.target.value))}
                    disabled={loading || districts.length === 0}
                  >
                    {districts.map(d => (
                      <option key={d.district_id} value={d.district_id}>
                        {d.name} ({d.state})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedDistrict && (
                  <div style={{
                    background: 'rgba(255, 255, 255, 0.72)',
                    border: '1px solid var(--color-border-light)',
                    borderRadius: 6,
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--color-navy)' }}>{selectedDistrict.name}</div>
                        <div className="text-xs text-muted">{selectedDistrict.state}</div>
                      </div>
                      <RiskBadge level={selectedDistrict.level} probability={selectedDistrict.probability} size="lg" />
                    </div>

                    <div className="prob-bar">
                      <div
                        className={`prob-bar-fill risk-${riskClass(selectedDistrict.level)}`}
                        style={{ width: `${Math.round(selectedDistrict.probability * 100)}%` }}
                        role="presentation"
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: '0.78125rem', color: 'var(--color-text-secondary)' }}>
                      <div>1-day: <strong style={{ color: 'var(--color-text-primary)' }}>{selectedDistrict.rain_1d} mm</strong></div>
                      <div>3-day: <strong style={{ color: 'var(--color-text-primary)' }}>{selectedDistrict.rain_3d} mm</strong></div>
                      <div>7-day: <strong style={{ color: 'var(--color-text-primary)' }}>{selectedDistrict.rain_7d} mm</strong></div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {selectedDistrict && (
              <div style={{ padding: '0 var(--space-4) var(--space-4)', display: 'flex', gap: 8 }}>
                <Link
                  to={`/predict?district_id=${selectedDistrict.district_id}`}
                  className="btn btn-primary btn-sm"
                  style={{ flex: 1, justifyContent: 'center' }}
                >
                  Simulate in Predictor →
                </Link>
                <Link to="/risk-map" className="btn btn-secondary btn-sm">
                  View Map
                </Link>
              </div>
            )}
          </div>

          {/* Right Interactive Card: Clickable Risk Tier Explorer */}
          <div className="predict-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <div className="predict-card-header">
                <span className="card-title">Scenario Distribution ({districts.length || '…'} Points)</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                  <span className={`status-dot ${status}`} aria-hidden="true" />
                  {status === 'online' ? modelVersion ?? 'API online' : 'API offline'}
                </span>
              </div>

              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Interactive Risk Tier Selector */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }} role="group" aria-label="Select risk tier to preview">
                  {RISK_LEVELS.map(level => {
                    const isSelected = activeTier === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setActiveTier(level)}
                        aria-pressed={isSelected}
                        style={{
                          padding: '8px 6px',
                          borderRadius: 6,
                          border: isSelected ? '2px solid #233b8b' : '1px solid var(--color-border-light)',
                          background: isSelected ? 'rgba(255, 255, 255, 0.96)' : 'rgba(255, 255, 255, 0.65)',
                          textAlign: 'center',
                        }}
                      >
                        <div style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--color-navy)', lineHeight: 1.1 }}>
                          {loading ? '—' : counts[level]}
                        </div>
                        <div style={{ fontSize: '0.71875rem', fontWeight: 600, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                          {level}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Live Sample Locations for Active Tier */}
                <div style={{
                  background: 'rgba(255, 255, 255, 0.72)',
                  border: '1px solid var(--color-border-light)',
                  borderRadius: 6,
                  overflow: 'hidden',
                }}>
                  <div style={{ padding: '6px 10px', fontSize: '0.71875rem', fontWeight: 700, color: 'var(--color-text-secondary)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border-light)' }}>
                    Top {activeTier} Scenario Locations
                  </div>
                  {loading ? (
                    <div style={{ padding: 14, fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>Loading scenarios…</div>
                  ) : tierSamples.length === 0 ? (
                    <div style={{ padding: 14, fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>No locations in this tier.</div>
                  ) : (
                    tierSamples.map(d => (
                      <button
                        key={d.district_id}
                        type="button"
                        onClick={() => setSelectedId(d.district_id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          width: '100%',
                          padding: '7px 10px',
                          border: 'none',
                          borderBottom: '1px solid var(--color-border-light)',
                          background: selectedDistrict?.district_id === d.district_id ? 'rgba(230, 242, 250, 0.9)' : 'transparent',
                          textAlign: 'left',
                          fontSize: '0.8125rem',
                        }}
                      >
                        <span>
                          <strong>{d.name}</strong> <span className="text-muted">({d.state})</span>
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="text-xs font-semibold">{formatProbability(d.probability)}</span>
                          <RiskBadge level={d.level} />
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div style={{ padding: '0 var(--space-4) var(--space-4)', display: 'flex', gap: 8 }}>
              <Link to="/trends" className="btn btn-secondary btn-sm" style={{ flex: 1, justifyContent: 'center' }}>
                Explore Trends
              </Link>
              <Link to="/alerts" className="btn btn-secondary btn-sm" style={{ flex: 1, justifyContent: 'center' }}>
                View Alerts
              </Link>
            </div>
          </div>
        </section>
      </div>

      <p style={{
        textAlign: 'center',
        marginTop: 'var(--space-5)',
        fontSize: '0.75rem',
        color: 'rgba(255, 255, 255, 0.88)',
        textShadow: '0 1px 4px rgba(0,0,0,0.55)',
      }}>
        {data?.disclaimer ?? 'Decision-support estimate. Not an official flood warning.'}
      </p>
    </main>
  );
}
