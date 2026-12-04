/**
 * Trends.jsx — Hydrological scenario trends & national distribution insights.
 * Uses live GET /districts, GET /trend?district_id=&days=, and GET /risk-map.
 */

import { useMemo, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { fetchDistricts, fetchTrend } from '../services/api.js';
import { getRiskMapData } from '../services/riskMapService.js';
import { ProbabilityChart, ScenarioBreakdownChart, StateRiskBarChart } from '../components/TrendChart.jsx';
import RiskBadge from '../components/RiskBadge.jsx';
import LoadingState from '../components/LoadingState.jsx';
import ErrorState from '../components/ErrorState.jsx';
import { formatProbability, RISK_LEVELS } from '../utils/riskUtils.js';

const HORIZON_OPTIONS = [3, 7, 14];

export default function Trends() {
  const [districtId, setDistrictId] = useState(1);
  const [days, setDays] = useState(7);

  const { data: districtData, loading: districtsLoading, error: districtsError } = useApi(fetchDistricts);
  const { data: trendData, loading: trendLoading, error: trendError, refetch } = useApi(
    () => fetchTrend(districtId, days),
    [districtId, days]
  );
  const { data: riskMapData, loading: mapLoading } = useApi(getRiskMapData);

  const districts = useMemo(() => districtData ?? [], [districtData]);
  const mapDistricts = useMemo(() => riskMapData?.districts ?? [], [riskMapData]);
  const series = useMemo(() => trendData?.series ?? [], [trendData]);

  const activeDistrict = useMemo(
    () => districts.find(d => d.id === districtId),
    [districts, districtId]
  );
  const activeScenario = useMemo(
    () => mapDistricts.find(d => d.district_id === districtId),
    [mapDistricts, districtId]
  );

  // Real metrics computed from GET /trend series
  const trendStats = useMemo(() => {
    if (series.length === 0) return null;
    const peakPoint = series.reduce((best, cur) => (cur.probability > best.probability ? cur : best), series[0]);
    const minProb = Math.min(...series.map(s => s.probability));
    const maxProb = Math.max(...series.map(s => s.probability));
    const cutoffDays = series.filter(s => s.is_flood).length;
    return {
      peakPoint,
      minProb,
      maxProb,
      delta: maxProb - minProb,
      cutoffDays,
    };
  }, [series]);

  // Real breakdown across all /risk-map points
  const levelDistribution = useMemo(() => {
    const counts = { Low: 0, Medium: 0, High: 0, Severe: 0 };
    for (const d of mapDistricts) {
      if (counts[d.level] !== undefined) counts[d.level] += 1;
    }
    return RISK_LEVELS.map(level => ({ level, count: counts[level] }));
  }, [mapDistricts]);

  // Top 6 states by High + Severe counts from /risk-map
  const topStates = useMemo(() => {
    const byState = {};
    for (const d of mapDistricts) {
      if (d.level !== 'High' && d.level !== 'Severe') continue;
      if (!byState[d.state]) byState[d.state] = { state: d.state, Severe: 0, High: 0 };
      byState[d.state][d.level] += 1;
    }
    return Object.values(byState)
      .sort((a, b) => (b.Severe + b.High) - (a.Severe + a.High))
      .slice(0, 6);
  }, [mapDistricts]);

  return (
    <main className="page-content">
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1>Scenario Risk Trends &amp; Insights</h1>
            <p>Multi-day heuristic trajectory and national scenario distribution across {districts.length || '…'} GeoNames points.</p>
          </div>
          <span className="mock-notice">Synthetic scenarios (not live forecasts)</span>
        </div>
      </header>

      {/* Controls */}
      <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="card-body" style={{ padding: 'var(--space-3) var(--space-4)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 240 }}>
            <label className="form-label" htmlFor="district-select" style={{ margin: 0, whiteSpace: 'nowrap' }}>
              Location
            </label>
            <select
              id="district-select"
              className="form-select"
              style={{ maxWidth: 340 }}
              value={districtId}
              onChange={e => setDistrictId(Number(e.target.value))}
              disabled={districtsLoading || Boolean(districtsError)}
            >
              {districts.map(d => (
                <option key={d.id} value={d.id}>{d.name} ({d.state})</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="text-xs font-semibold text-muted" style={{ textTransform: 'uppercase' }}>Horizon</span>
            <div className="filter-chips" role="group" aria-label="Trend horizon">
              {HORIZON_OPTIONS.map(opt => (
                <button
                  key={opt}
                  type="button"
                  className={`filter-chip${days === opt ? ' active' : ''}`}
                  onClick={() => setDays(opt)}
                  aria-pressed={days === opt}
                >
                  {opt} days
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="stats-grid">
        <div className="stat-card accent-navy">
          <div className="stat-card-label">Peak score ({days}d)</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
            <span className="stat-card-value">
              {trendStats ? formatProbability(trendStats.peakPoint.probability) : '—'}
            </span>
            {trendStats && <RiskBadge level={trendStats.peakPoint.level} />}
          </div>
          <div className="stat-card-sub">
            {trendStats ? `On ${new Date(trendStats.peakPoint.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : 'Loading…'}
          </div>
        </div>

        <div className="stat-card accent-high">
          <div className="stat-card-label">Horizon range</div>
          <div className="stat-card-value">
            {trendStats ? `${formatProbability(trendStats.minProb)} → ${formatProbability(trendStats.maxProb)}` : '—'}
          </div>
          <div className="stat-card-sub">
            {trendStats ? `+${Math.round(trendStats.delta * 100)} pts across ${days}d scaling` : 'Scenario spread'}
          </div>
        </div>

        <div className="stat-card accent-severe">
          <div className="stat-card-label">Days ≥ 0.50 cutoff</div>
          <div className="stat-card-value">
            {trendStats ? `${trendStats.cutoffDays} / ${series.length}` : '—'}
          </div>
          <div className="stat-card-sub">Fixed heuristic threshold</div>
        </div>

        <div className="stat-card accent-low">
          <div className="stat-card-label">Location terrain &amp; rain</div>
          <div className="stat-card-value" style={{ fontSize: '1.25rem' }}>
            {activeDistrict?.elevation_m != null ? `${activeDistrict.elevation_m} m` : '—'}
          </div>
          <div className="stat-card-sub">
            {activeScenario
              ? `1d ${activeScenario.rain_1d} mm · 7d ${activeScenario.rain_7d} mm`
              : 'Elevation above sea level'}
          </div>
        </div>
      </div>

      {districtsError && <ErrorState error={districtsError} />}

      {!districtsError && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 'var(--space-4)', alignItems: 'start' }}>
          {/* Left: Trajectory Chart + Daily Table */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">
                {activeDistrict ? `${activeDistrict.name} — ${days}-Day Trajectory` : `${days}-Day Trajectory`}
              </span>
              {trendData?.mock && <span className="mock-notice">Synthetic</span>}
            </div>
            <div className="card-body">
              {trendLoading && <LoadingState message="Loading heuristic trajectory…" />}
              {trendError && <ErrorState error={trendError} onRetry={refetch} />}
              {!trendLoading && !trendError && trendData && (
                <>
                  <ProbabilityChart data={series} />
                  <div className="data-table-wrap" style={{ marginTop: 14, borderTop: '1px solid var(--color-border-light)', paddingTop: 10, maxHeight: 210, overflowY: 'auto' }}>
                    <table className="data-table" aria-label="Daily heuristic trend values">
                      <thead>
                        <tr>
                          <th scope="col">Date</th>
                          <th scope="col">Score</th>
                          <th scope="col">Level</th>
                          <th scope="col">Cutoff (≥0.50)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {series.map(pt => (
                          <tr key={pt.date}>
                            <td className="text-sm">{new Date(pt.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                            <td style={{ fontWeight: 600 }}>{(pt.probability * 100).toFixed(1)}%</td>
                            <td><RiskBadge level={pt.level} /></td>
                            <td className="text-xs text-muted">{pt.is_flood ? 'Above cutoff' : 'Below cutoff'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right: National Scenario Insights from /risk-map */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">Scenario Distribution ({mapDistricts.length} Points)</span>
                <span className="mock-notice">Synthetic</span>
              </div>
              <div className="card-body">
                {mapLoading ? <LoadingState message="Loading distribution…" /> : <ScenarioBreakdownChart data={levelDistribution} />}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">Top States by High / Severe Scenarios</span>
                <span className="mock-notice">Synthetic</span>
              </div>
              <div className="card-body">
                {mapLoading ? <LoadingState message="Loading state breakdown…" /> : <StateRiskBarChart data={topStates} />}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="disclaimer" role="note" style={{ marginTop: 'var(--space-4)' }}>
        <span className="disclaimer-icon" aria-hidden="true">⚠</span>
        <span>Decision-support estimate. Not an official flood warning. Trend and scenario charts use synthetic rainfall inputs, not live forecasts.</span>
      </div>
    </main>
  );
}
