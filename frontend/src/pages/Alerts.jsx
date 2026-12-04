/**
 * Alerts.jsx — Alert monitoring & threshold analytics.
 * Threshold alerts are derived from live GET /risk-map synthetic scenarios;
 * dispatch simulation is UI-only until BW5 POST /alerts/simulate goes live.
 */

import { useMemo, useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { getRiskMapData } from '../services/riskMapService.js';
import AlertTable from '../components/AlertTable.jsx';
import { StateRiskBarChart } from '../components/TrendChart.jsx';
import LoadingState from '../components/LoadingState.jsx';
import ErrorState from '../components/ErrorState.jsx';

const MAX_ROWS = 50;

export default function Alerts() {
  const { data, loading, error, refetch } = useApi(getRiskMapData);
  const [simulatedAlerts, setSimulatedAlerts] = useState([]);
  const [selectedDistrictId, setSelectedDistrictId] = useState('');
  const [channel, setChannel] = useState('sms');
  const [filterMode, setFilterMode] = useState('all'); // all | Severe | High | simulated
  const [search, setSearch] = useState('');

  const districts = useMemo(() => data?.districts ?? [], [data]);

  // Districts exceeding High / Severe thresholds from /risk-map
  const thresholdAlerts = useMemo(() => {
    return districts
      .filter(d => d.level === 'Severe' || d.level === 'High')
      .sort((a, b) => b.probability - a.probability)
      .map(d => ({
        id: `thresh-${d.district_id}`,
        district: d.name,
        state: d.state,
        level: d.level,
        probability: d.probability,
        detail: `${d.rainfall_scenario?.replace('synthetic-', 'Synthetic ') ?? 'Scenario'} (${d.rain_1d} mm/1d)`,
        status: 'threshold',
      }));
  }, [districts]);

  const severeCount = useMemo(() => thresholdAlerts.filter(a => a.level === 'Severe').length, [thresholdAlerts]);
  const highCount   = useMemo(() => thresholdAlerts.filter(a => a.level === 'High').length, [thresholdAlerts]);
  const cutoffPct   = useMemo(() => {
    if (districts.length === 0) return '—';
    const above = districts.filter(d => d.is_flood).length;
    return `${Math.round((above / districts.length) * 100)}%`;
  }, [districts]);

  // Top 6 states by Severe + High count
  const topStates = useMemo(() => {
    const byState = {};
    for (const d of districts) {
      if (d.level !== 'Severe' && d.level !== 'High') continue;
      if (!byState[d.state]) byState[d.state] = { state: d.state, Severe: 0, High: 0 };
      byState[d.state][d.level] += 1;
    }
    return Object.values(byState)
      .sort((a, b) => (b.Severe + b.High) - (a.Severe + a.High))
      .slice(0, 6);
  }, [districts]);

  const combinedAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = filterMode === 'simulated'
      ? simulatedAlerts
      : [...simulatedAlerts, ...thresholdAlerts].filter(a => {
          if (filterMode === 'Severe' || filterMode === 'High') return a.level === filterMode;
          return true;
        });

    if (!q) return list;
    return list.filter(a =>
      a.district.toLowerCase().includes(q) || (a.state ?? '').toLowerCase().includes(q)
    );
  }, [simulatedAlerts, thresholdAlerts, filterMode, search]);

  function handleSimulate(e) {
    e.preventDefault();
    const targetId = Number(selectedDistrictId || districts[0]?.district_id);
    const target = districts.find(d => d.district_id === targetId);
    if (!target) return;

    const entry = {
      id: `sim-${Date.now()}`,
      district: target.name,
      state: target.state,
      level: target.level,
      probability: target.probability,
      detail: `${channel.toUpperCase()} simulation · ${new Date().toLocaleTimeString('en-IN', { timeStyle: 'short' })}`,
      status: 'simulated',
    };
    setSimulatedAlerts(prev => [entry, ...prev]);
  }

  return (
    <main className="page-content">
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1>Alert Threshold Monitor</h1>
            <p>Locations exceeding High/Severe thresholds in synthetic scenarios, plus UI alert simulation (BW5 planned).</p>
          </div>
          <span className="mock-notice">Synthetic thresholds + UI simulation</span>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="stats-grid">
        <div className="stat-card accent-severe">
          <div className="stat-card-label">Severe threshold (≥75%)</div>
          <div className="stat-card-value">{loading ? '—' : severeCount}</div>
          <div className="stat-card-sub">From {districts.length} demo points</div>
        </div>
        <div className="stat-card accent-high">
          <div className="stat-card-label">High threshold (50–75%)</div>
          <div className="stat-card-value">{loading ? '—' : highCount}</div>
          <div className="stat-card-sub">Elevated scenarios</div>
        </div>
        <div className="stat-card accent-navy">
          <div className="stat-card-label">Above 0.50 cutoff</div>
          <div className="stat-card-value">{loading ? '—' : cutoffPct}</div>
          <div className="stat-card-sub">Share of synthetic points</div>
        </div>
        <div className="stat-card accent-low">
          <div className="stat-card-label">Simulated dispatches</div>
          <div className="stat-card-value">{simulatedAlerts.length}</div>
          <div className="stat-card-sub">Local UI session only</div>
        </div>
      </div>

      {error && <ErrorState error={error} onRetry={refetch} />}

      {!error && (
        <>
          {/* Analytics Chart + Simulation Panel */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
            <div className="card">
              <div className="card-header">
                <span className="card-title">Top States Exceeding Alert Thresholds</span>
                <span className="mock-notice">Synthetic</span>
              </div>
              <div className="card-body">
                {loading ? <LoadingState message="Loading state summary…" /> : <StateRiskBarChart data={topStates} />}
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <span className="card-title">Simulate Alert Dispatch</span>
                <span className="mock-notice">UI-only (BW5)</span>
              </div>
              <div className="card-body">
                <form onSubmit={handleSimulate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label" htmlFor="sim-district">Target location</label>
                    <select
                      id="sim-district"
                      className="form-select"
                      value={selectedDistrictId || (districts[0]?.district_id ?? '')}
                      onChange={e => setSelectedDistrictId(e.target.value)}
                      disabled={loading || districts.length === 0}
                    >
                      {districts.map(d => (
                        <option key={d.district_id} value={d.district_id}>
                          {d.name} ({d.state}) — {d.level}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="sim-channel">Dispatch channel</label>
                    <select
                      id="sim-channel"
                      className="form-select"
                      value={channel}
                      onChange={e => setChannel(e.target.value)}
                    >
                      <option value="sms">SMS</option>
                      <option value="email">Email</option>
                      <option value="webhook">Webhook</option>
                    </select>
                  </div>

                  <button type="submit" className="btn btn-primary" disabled={loading || districts.length === 0}>
                    Simulate Alert
                  </button>
                  <span className="form-hint">
                    Adds a local simulated entry to the log below. Backend persistence arrives with POST /alerts/simulate (BW5).
                  </span>
                </form>
              </div>
            </div>
          </div>

          {/* Filterable Alert Log */}
          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <span className="card-title">
                Alert Log ({combinedAlerts.length} total)
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <input
                  type="search"
                  className="form-input"
                  style={{ width: 210, padding: '5px 10px', fontSize: '0.8125rem' }}
                  placeholder="Filter district or state…"
                  aria-label="Filter alerts by district or state"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                <div className="filter-chips" role="group" aria-label="Filter alert type">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'Severe', label: 'Severe' },
                    { id: 'High', label: 'High' },
                    { id: 'simulated', label: `Simulated (${simulatedAlerts.length})` },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`filter-chip${filterMode === tab.id ? ' active' : ''}`}
                      onClick={() => setFilterMode(tab.id)}
                      aria-pressed={filterMode === tab.id}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {loading ? (
              <LoadingState message="Loading threshold alerts…" />
            ) : (
              <>
                <AlertTable alerts={combinedAlerts.slice(0, MAX_ROWS)} />
                {combinedAlerts.length > MAX_ROWS && (
                  <div style={{ padding: '10px 16px', fontSize: '0.75rem', color: 'var(--color-text-muted)', textAlign: 'center', borderTop: '1px solid var(--color-border-light)' }}>
                    Showing top {MAX_ROWS} of {combinedAlerts.length} entries — use search or tier filters to narrow down.
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      <div className="disclaimer" role="note" style={{ marginTop: 'var(--space-4)' }}>
        <span className="disclaimer-icon" aria-hidden="true">⚠</span>
        <span>Decision-support estimate. Not an official flood warning. Thresholds reflect synthetic scenarios and UI-only simulations until BW5.</span>
      </div>
    </main>
  );
}
