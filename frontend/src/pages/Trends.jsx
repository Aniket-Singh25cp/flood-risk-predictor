/** Trends page for the backend's synthetic-input heuristic trend endpoint. */

import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { fetchDistricts, fetchTrend } from '../services/api.js';
import { ProbabilityChart } from '../components/TrendChart.jsx';
import LoadingState from '../components/LoadingState.jsx';
import ErrorState from '../components/ErrorState.jsx';

export default function Trends() {
  const [districtId, setDistrictId] = useState(1);
  const {
    data: districtData,
    loading: districtsLoading,
    error: districtsError,
  } = useApi(fetchDistricts);
  const {
    data: trendData,
    loading: trendLoading,
    error: trendError,
    refetch,
  } = useApi(() => fetchTrend(districtId), [districtId]);
  const districts = districtData ?? [];
  const activeDistrict = districts.find(district => district.id === districtId);

  return (
    <main className="page-content">
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h1>Illustrative Risk Trends</h1>
            <p>Synthetic-rainfall heuristic scores—not observed history or a live forecast.</p>
          </div>
          {trendData?.mock && <span className="mock-notice">Synthetic scenarios</span>}
        </div>
      </header>

      <div style={{ marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <label className="form-label" htmlFor="district-select" style={{ margin: 0 }}>Location:</label>
        <select
          id="district-select"
          className="form-select"
          value={districtId}
          onChange={event => setDistrictId(Number(event.target.value))}
          disabled={districtsLoading || Boolean(districtsError)}
        >
          {districts.map(district => (
            <option key={district.id} value={district.id}>{district.name} ({district.state})</option>
          ))}
        </select>
      </div>

      {districtsError && <ErrorState error={districtsError} />}

      {!districtsError && (
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              {activeDistrict ? `${activeDistrict.name} — Heuristic Score` : 'Heuristic Score'}
            </span>
            {trendData?.mock && <span className="mock-notice">Synthetic scenarios</span>}
          </div>
          <div className="card-body">
            {trendLoading && <LoadingState message="Loading illustrative trend…" />}
            {trendError && <ErrorState error={trendError} onRetry={refetch} />}
            {!trendLoading && !trendError && trendData && (
              <>
                <ProbabilityChart data={trendData.series} />
                <p className="text-muted text-sm" style={{ marginTop: 8 }}>
                  This multi-day series is generated from synthetic rainfall scenarios. It is not a forecast or calibrated flood probability.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      <div className="disclaimer" role="note" style={{ marginTop: 'var(--space-5)' }}>
        <span className="disclaimer-icon" aria-hidden="true">⚠</span>
        <span>Decision-support estimate. Not an official flood warning. Trend values are illustrative heuristic scores only.</span>
      </div>
    </main>
  );
}
