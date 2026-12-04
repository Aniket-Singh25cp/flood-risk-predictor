/**
 * Trends.jsx — Multi-day risk trends, state rankings, and hydrological insights.
 * Computed directly from GET /districts, GET /trend, and GET /risk-map.
 */

import { useMemo, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { fetchDistricts, fetchTrend } from '../services/api.js';
import { getRiskMapData } from '../services/riskMapService.js';
import {
  ProbabilityChart,
  ScenarioBreakdownChart,
  StateRiskBarChart,
  StateAvgScoreChart,
} from '../components/TrendChart.jsx';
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

  // Metrics from GET /trend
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

  // Risk tier counts from /risk-map
  const levelDistribution = useMemo(() => {
    const counts = { Low: 0, Medium: 0, High: 0, Severe: 0 };
    for (const d of mapDistricts) {
      if (counts[d.level] !== undefined) counts[d.level] += 1;
    }
    return RISK_LEVELS.map(level => ({ level, count: counts[level] }));
  }, [mapDistricts]);

  // Top 6 states by High + Severe counts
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

  // Top 8 states by average score (min 3 points to avoid 1-point outliers)
  const topAvgStates = useMemo(() => {
    const byState = {};
    for (const d of mapDistricts) {
      if (!byState[d.state]) byState[d.state] = { state: d.state, sum: 0, count: 0 };
      byState[d.state].sum += d.probability;
      byState[d.state].count += 1;
    }
    return Object.values(byState)
      .filter(s => s.count >= 3)
      .map(s => ({ state: s.state, avgScore: Number((s.sum / s.count).toFixed(4)), count: s.count }))
      .sort((a, b) => b.avgScore - a.avgScore)
      .slice(0, 8);
  }, [mapDistricts]);

  // Analytical insights computed from /risk-map + /districts
  const insights = useMemo(() => {
    if (mapDistricts.length === 0) return null;

    const nationalMean = mapDistricts.reduce((acc, d) => acc + d.probability, 0) / mapDistricts.length;

    // State average for active location
    let stateAvg = null;
    if (activeScenario) {
      const sameState = mapDistricts.filter(d => d.state === activeScenario.state);
      if (sameState.length > 0) {
        stateAvg = sameState.reduce((acc, d) => acc + d.probability, 0) / sameState.length;
      }
    }

    // Elevation comparison: Severe/High vs Low
    const elevById = new Map(districts.map(d => [d.id, d.elevation_m]));
    const highElevs = [];
    const lowElevs = [];
    const aboveRain7d = [];
    const belowRain7d = [];

    for (const d of mapDistricts) {
      const elev = elevById.get(d.district_id);
      if (elev != null) {
        if (d.level === 'Severe' || d.level === 'High') highElevs.push(elev);
        else if (d.level === 'Low') lowElevs.push(elev);
      }
      if (d.is_flood) aboveRain7d.push(d.rain_7d);
      else belowRain7d.push(d.rain_7d);
    }

    const avg = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    const highestState = topAvgStates[0] ?? null;

    return {
      nationalMean,
      stateAvg,
      highAvgElev: avg(highElevs),
      lowAvgElev: avg(lowElevs),
      aboveAvgRain7d: avg(aboveRain7d),
      belowAvgRain7d: avg(belowRain7d),
      highestState,
    };
  }, [mapDistricts, districts, activeScenario, topAvgStates]);

  return (
    <main className="page-content">
      <header className="page-header">
        <div>
          <h1>Risk Trends &amp; Insights</h1>
          <p>Multi-day risk trajectory, state-level comparisons, and elevation/rainfall analytics across {districts.length || '…'} locations.</p>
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
          <div className="stat-card-label">Horizon spread</div>
          <div className="stat-card-value">
            {trendStats ? `${formatProbability(trendStats.minProb)} → ${formatProbability(trendStats.maxProb)}` : '—'}
          </div>
          <div className="stat-card-sub">
            {trendStats ? `+${Math.round(trendStats.delta * 100)} pts across ${days}d` : 'Score range'}
          </div>
        </div>

        <div className="stat-card accent-severe">
          <div className="stat-card-label">National mean score</div>
          <div className="stat-card-value">
            {insights ? formatProbability(insights.nationalMean) : '—'}
          </div>
          <div className="stat-card-sub">
            {insights && activeScenario
              ? `${activeScenario.probability >= insights.nationalMean ? 'Above' : 'Below'} India mean (${formatProbability(activeScenario.probability)} here)`
              : `Across ${mapDistricts.length || '…'} locations`}
          </div>
        </div>

        <div className="stat-card accent-low">
          <div className="stat-card-label">Terrain &amp; rainfall</div>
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

      {/* Key Analytical Insights Strip */}
      {insights && (
        <section
          aria-label="Key insights"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 'var(--space-3)',
            marginBottom: 'var(--space-4)',
          }}
        >
          <div className="card">
            <div className="card-body" style={{ padding: '12px 16px' }}>
              <div className="text-xs font-semibold text-muted" style={{ textTransform: 'uppercase', marginBottom: 4 }}>
                Regional Benchmark
              </div>
              <div style={{ fontSize: '0.875rem', color: 'var(--color-text-primary)', lineHeight: 1.5 }}>
                {activeScenario && insights.stateAvg != null ? (
                  <>
                    <strong>{activeScenario.name}</strong> ({formatProbability(activeScenario.probability)}) sits{' '}
                    <strong>{activeScenario.probability >= insights.stateAvg ? 'above' : 'below'}</strong> the{' '}
                    {activeScenario.state} mean ({formatProbability(insights.stateAvg)}).
                  </>
                ) : (
                  'Select a location to compare against its state mean.'
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-body" style={{ padding: '12px 16px' }}>
              <div className="text-xs font-semibold text-muted" style={{ textTransform: 'uppercase', marginBottom: 4 }}>
                7-Day Rainfall Separation
              </div>
              <div style={{ fontSize: '0.875rem', color: 'var(--color-text-primary)', lineHeight: 1.5 }}>
                Locations ≥ 0.50 cutoff average <strong>{Math.round(insights.aboveAvgRain7d ?? 0)} mm</strong> 7d rain vs.{' '}
                <strong>{Math.round(insights.belowAvgRain7d ?? 0)} mm</strong> below cutoff.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-body" style={{ padding: '12px 16px' }}>
              <div className="text-xs font-semibold text-muted" style={{ textTransform: 'uppercase', marginBottom: 4 }}>
                Highest-Risk State Mean
              </div>
              <div style={{ fontSize: '0.875rem', color: 'var(--color-text-primary)', lineHeight: 1.5 }}>
                {insights.highestState ? (
                  <>
                    <strong>{insights.highestState.state}</strong> leads states (≥3 pts) at{' '}
                    <strong>{formatProbability(insights.highestState.avgScore)}</strong> avg score; Severe/High avg elevation is{' '}
                    <strong>{Math.round(insights.highAvgElev ?? 0)} m</strong>.
                  </>
                ) : (
                  'Computing regional elevation averages…'
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {districtsError && <ErrorState error={districtsError} />}

      {!districtsError && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 'var(--space-4)', alignItems: 'start' }}>
          {/* Left: Trajectory Chart + Daily Table */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">
                {activeDistrict ? `${activeDistrict.name} — ${days}-Day Trajectory` : `${days}-Day Trajectory`}
              </span>
              {trendStats && (
                <span className="text-xs text-muted">
                  {trendStats.cutoffDays}/{series.length} days ≥ 0.50
                </span>
              )}
            </div>
            <div className="card-body">
              {trendLoading && <LoadingState message="Loading trajectory…" />}
              {trendError && <ErrorState error={trendError} onRetry={refetch} />}
              {!trendLoading && !trendError && trendData && (
                <>
                  <ProbabilityChart data={series} />
                  <div className="data-table-wrap" style={{ marginTop: 14, borderTop: '1px solid var(--color-border-light)', paddingTop: 10, maxHeight: 230, overflowY: 'auto' }}>
                    <table className="data-table" aria-label="Daily trend values">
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

          {/* Right: 3 National & Regional Charts */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">Risk Tier Distribution ({mapDistricts.length} Locations)</span>
              </div>
              <div className="card-body">
                {mapLoading ? <LoadingState message="Loading distribution…" /> : <ScenarioBreakdownChart data={levelDistribution} />}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">Top States by Mean Risk Score</span>
              </div>
              <div className="card-body">
                {mapLoading ? <LoadingState message="Loading state means…" /> : <StateAvgScoreChart data={topAvgStates} />}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">Top States by High / Severe Count</span>
              </div>
              <div className="card-body">
                {mapLoading ? <LoadingState message="Loading state counts…" /> : <StateRiskBarChart data={topStates} />}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="disclaimer" role="note" style={{ marginTop: 'var(--space-4)' }}>
        <span className="disclaimer-icon" aria-hidden="true">⚠</span>
        <span>Decision-support estimate. Not an official flood warning.</span>
      </div>
    </main>
  );
}
