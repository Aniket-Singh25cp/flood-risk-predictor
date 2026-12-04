/**
 * Dashboard.jsx — Clean CWC-inspired full-viewport GIS Explorer.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { getRiskMapData } from '../services/riskMapService.js';
import RiskMap from '../components/RiskMap.jsx';

export default function Dashboard() {
  const { data, loading, error, refetch } = useApi(getRiskMapData);
  const [visibleCount, setVisibleCount] = useState(null);

  const districts = data?.districts ?? [];
  const isMock = districts.some(d => d.mock);

  return (
    <main className="gis-stage" aria-label="India Flood Risk GIS Explorer">
      <div className="gis-map-wrap">
        <RiskMap
          data={data}
          loading={loading}
          error={error}
          onRetry={refetch}
          onVisibleCountChange={setVisibleCount}
          height="100%"
        />
      </div>

      {/* Compact CWC-style dark status footer */}
      <footer className="gis-footer-bar">
        <div className="gis-footer-stats">
          <span>
            <strong>{loading ? '…' : visibleCount ?? districts.length}</strong> / {districts.length} GeoNames ADM2 points shown
          </span>
          {isMock && (
            <span className="mock-notice">Synthetic scenarios (not live data)</span>
          )}
          <Link to="/predict" style={{ color: '#93c5fd', fontWeight: 600 }}>
            Run Prediction →
          </Link>
        </div>
        <div style={{ color: '#fde68a' }}>
          {data?.disclaimer ?? 'Decision-support estimate. Not an official flood warning.'}
        </div>
      </footer>
    </main>
  );
}
