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
    <main className="gis-stage" aria-label="India flood scenario explorer">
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
          {isMock && <span className="mock-notice">Generated scenarios · not live data</span>}
          <Link to="/predict" style={{ color: '#93c5fd', fontWeight: 600 }}>
            Build a scenario →
          </Link>
        </div>
        <p className="gis-footer-note">
          Generated rainfall inputs, not local measurements.
          {data?.model_provenance === 'synthetic-benchmark-v1'
            ? ' Synthetic benchmark model; not validated against observed district flood outcomes.'
            : ''}
          {' '}{data?.disclaimer ?? 'Decision-support estimate. Not an official flood warning.'}
        </p>
      </footer>
    </main>
  );
}
