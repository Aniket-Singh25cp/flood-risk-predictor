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
    <main className="gis-stage" aria-label="Full India Scenario Risk Map">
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
          {isMock && <span className="mock-notice">Synthetic rainfall scenarios</span>}
          {data?.model_provenance === 'synthetic-benchmark-v1' && (
            <span className="mock-notice">Synthetic-trained model · not validated on observed flood outcomes</span>
          )}
          {data?.threshold != null && <span>Flood cutoff ≥ {(data.threshold * 100).toFixed(2)}%</span>}
          <Link to="/predict" style={{ color: '#93c5fd', fontWeight: 600 }}>
            Run Prediction →
          </Link>
        </div>
        <div style={{ color: '#fde68a' }}>
          {data?.model_provenance === 'synthetic-benchmark-v1'
            ? 'Synthetic scenarios and benchmark labels; not observed district flood data. Decision-support estimate. Not an official flood warning.'
            : data?.disclaimer ?? 'Decision-support estimate. Not an official flood warning.'}
        </div>
      </footer>
    </main>
  );
}
