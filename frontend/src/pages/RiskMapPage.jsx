/**
 * RiskMapPage.jsx — Full-viewport India GIS risk map.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { getRiskMapData } from '../services/riskMapService.js';
import RiskMap from '../components/RiskMap.jsx';

export default function RiskMapPage() {
  const { data, loading, error, refetch } = useApi(getRiskMapData);
  const [visibleCount, setVisibleCount] = useState(null);

  const districts = data?.districts ?? [];
  const isMock = districts.some(d => d.mock);

  return (
    <main className="gis-stage" aria-label="Full India scenario score map">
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

      <footer className="gis-footer-bar">
        <div className="gis-footer-stats">
          <span>
            <strong>{loading ? '…' : visibleCount ?? districts.length}</strong> / {districts.length} GeoNames ADM2 points
          </span>
          {isMock && <span className="mock-notice">Scenario data</span>}
          {data?.model_provenance === 'synthetic-benchmark-v1' && (
            <span className="mock-notice">Synthetic benchmark model</span>
          )}
          <Link to="/predict" style={{ color: '#93c5fd', fontWeight: 600 }}>
            Build a scenario →
          </Link>
        </div>
        <p className="gis-footer-note">
          Scenario scores use generated rainfall inputs, not local measurements.
          {data?.model_provenance === 'synthetic-benchmark-v1'
            ? ' The model is not validated against observed district flood outcomes.'
            : ''}
          {' '}{data?.disclaimer ?? 'Decision-support estimate. Not an official flood warning.'}
        </p>
      </footer>
    </main>
  );
}
