/**
 * RiskMap.jsx
 * Full-bleed Leaflet GIS map centred on India with CWC-style floating widgets:
 * - Top-left: Map Legends dropdown + Search Districts widget
 * - Top-right: Street/Terrain basemap switcher + Reset view + ZoomControl
 * - Bottom-right: Risk-level checkbox layer filter panel
 * - Bottom-left: Selected point inspector (when a marker/search result is selected)
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, ZoomControl, useMap } from 'react-leaflet';
import { riskColor, riskLabel, formatProbability, RISK_LEVELS } from '../utils/riskUtils.js';
import RiskBadge from './RiskBadge.jsx';
import LoadingState from './LoadingState.jsx';
import ErrorState from './ErrorState.jsx';
import { buildPredictHref } from '../utils/predictionRoute.js';

import L from 'leaflet';
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl:       'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl:     'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const INDIA_CENTER = [22.5, 82.0];
const INDIA_ZOOM   = 5;

const BASEMAPS = {
  street: {
    label: 'Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  terrain: {
    label: 'Terrain',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: 'Map data: &copy; OpenStreetMap contributors, SRTM | Style: &copy; OpenTopoMap (CC-BY-SA)',
  },
};

const LEVEL_RANGES = {
  Low:    '< 25%',
  Medium: '25–50%',
  High:   '50–75%',
  Severe: '≥ 75%',
};

function MapController({ selectedDistrict, resetTick }) {
  const map = useMap();

  useEffect(() => {
    if (selectedDistrict) {
      map.flyTo([selectedDistrict.latitude, selectedDistrict.longitude], 8, { duration: 0.6 });
    }
  }, [selectedDistrict, map]);

  useEffect(() => {
    if (resetTick > 0) {
      map.flyTo(INDIA_CENTER, INDIA_ZOOM, { duration: 0.5 });
    }
  }, [resetTick, map]);

  return null;
}

function DistrictMarker({ district, isSelected, onSelect }) {
  const color = riskColor(district.level);
  const level = riskLabel(district.level);
  const pct   = formatProbability(district.probability);
  const scoreLabel = 'Scenario score';

  return (
    <CircleMarker
      center={[district.latitude, district.longitude]}
      radius={isSelected ? 10 : 5.5}
      eventHandlers={{
        click: () => onSelect?.(district),
      }}
      pathOptions={{
        color:       isSelected ? '#172554' : '#ffffff',
        fillColor:   color,
        fillOpacity: isSelected ? 1 : 0.88,
        weight:      isSelected ? 2.5 : 1,
        opacity:     1,
      }}
      aria-label={`${district.name}, ${district.state}: ${level} scenario level, ${scoreLabel.toLowerCase()} ${pct}`}
    >
      <Popup>
        <div style={{ minWidth: 195, fontFamily: 'var(--font-sans)' }}>
          <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: '#0b3954', marginBottom: 2 }}>
            {district.name}
          </div>
          <div style={{ fontSize: '0.8125rem', color: '#526273', marginBottom: 8 }}>
            {district.state}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontSize: '0.8125rem', color: '#374151' }}>Scenario level</span>
            <RiskBadge
              level={district.level}
              scoreLabel="scenario score"
              levelLabel="scenario level"
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: '0.8125rem', color: '#374151' }}>{scoreLabel}</span>
            <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>{pct}</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#374151', marginBottom: 8 }}>
            Scenario rainfall (mm): 1d {district.rain_1d} · 3d {district.rain_3d} · 7d {district.rain_7d}
          </div>
          {district.inputs_assumed?.length > 0 && (
            <div style={{ fontSize: '0.6875rem', color: '#92400e', marginBottom: 8 }}>
              Model defaults used for: {district.inputs_assumed.join(', ')}
            </div>
          )}
          <Link
            to={buildPredictHref(district)}
            className="btn btn-sm btn-primary"
            style={{ width: '100%', justifyContent: 'center', color: '#fff', marginBottom: 6 }}
          >
            Run this scenario →
          </Link>
          <div style={{ fontSize: '0.6875rem', color: '#6b7280', lineHeight: 1.35 }}>
            Generated inputs, not local measurements.
          </div>
        </div>
      </Popup>
    </CircleMarker>
  );
}

export default function RiskMap({
  data,
  loading,
  error,
  onRetry,
  onVisibleCountChange,
  height = '100%',
}) {
  const [basemap, setBasemap] = useState('street');
  const [legendOpen, setLegendOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [resetTick, setResetTick] = useState(0);
  const [enabledLevels, setEnabledLevels] = useState({
    Low: true,
    Medium: true,
    High: true,
    Severe: true,
  });

  const districts = useMemo(() => data?.districts ?? [], [data]);

  const countsByLevel = useMemo(() => {
    const counts = { Low: 0, Medium: 0, High: 0, Severe: 0 };
    for (const d of districts) {
      if (counts[d.level] !== undefined) counts[d.level] += 1;
    }
    return counts;
  }, [districts]);

  const visibleDistricts = useMemo(
    () => districts.filter(d => enabledLevels[d.level]),
    [districts, enabledLevels]
  );

  useEffect(() => {
    onVisibleCountChange?.(visibleDistricts.length);
  }, [visibleDistricts.length, onVisibleCountChange]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return districts
      .filter(d => d.name.toLowerCase().includes(q) || d.state.toLowerCase().includes(q))
      .slice(0, 12);
  }, [districts, searchQuery]);

  function toggleLevel(level) {
    setEnabledLevels(prev => ({ ...prev, [level]: !prev[level] }));
  }

  function handleSelectFromSearch(d) {
    setEnabledLevels(prev => ({ ...prev, [d.level]: true }));
    setSelectedDistrict(d);
    setSearchQuery('');
  }

  const activeLayer = BASEMAPS[basemap];

  return (
    <div style={{ position: 'relative', height, width: '100%' }}>
      {/* Top-left floating widgets: Map Legends + Search Districts */}
      {!loading && !error && (
        <div className="gis-floating-bar">
          {/* Legends dropdown */}
          <div className="gis-widget-box">
            <button
              type="button"
              className="gis-widget-trigger"
              onClick={() => setLegendOpen(o => !o)}
              aria-expanded={legendOpen}
              aria-controls="gis-legend-dropdown"
            >
              <span>Map legends</span>
              <span aria-hidden="true">{legendOpen ? '▴' : '▾'}</span>
            </button>
            {legendOpen && (
              <div id="gis-legend-dropdown" className="gis-widget-dropdown" role="note" aria-label="Scenario score bands">
                {RISK_LEVELS.map(level => (
                  <div key={level} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0', gap: 12 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span style={{ width: 11, height: 11, borderRadius: '50%', background: riskColor(level), display: 'inline-block' }} aria-hidden="true" />
                      <span style={{ fontWeight: 600 }}>{level}</span>
                    </span>
                    <span className="text-xs text-muted">{LEVEL_RANGES[level]}</span>
                  </div>
                ))}
                <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--color-border-light)', fontSize: '0.6875rem', color: '#92400e' }}>
                  GeoNames ADM2 points · synthetic scenarios
                </div>
              </div>
            )}
          </div>

          {/* Search districts/stations widget */}
          <div className="gis-widget-box gis-search-wrap">
            <svg className="gis-search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <label className="sr-only" htmlFor="gis-station-search">Search districts or states</label>
            <input
              id="gis-station-search"
              type="search"
              className="gis-search-input"
              placeholder="Search districts…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchMatches.length > 0 && (
              <div className="gis-search-results" role="listbox" aria-label="Matching districts">
                {searchMatches.map(d => (
                  <button
                    key={d.district_id}
                    type="button"
                    role="option"
                    aria-selected={selectedDistrict?.district_id === d.district_id}
                    className="gis-search-item"
                    onClick={() => handleSelectFromSearch(d)}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{d.name}</div>
                      <div className="text-xs text-muted">{d.state}</div>
                    </div>
                    <RiskBadge level={d.level} levelLabel="scenario level" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Top-right basemap switcher + reset view */}
      {!loading && !error && (
        <div className="gis-topright-controls">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div className="map-layer-toggle" role="group" aria-label="Basemap layer">
              {Object.entries(BASEMAPS).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  className={`map-layer-btn${basemap === key ? ' active' : ''}`}
                  onClick={() => setBasemap(key)}
                  aria-pressed={basemap === key}
                >
                  {cfg.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="gis-widget-box"
              style={{ padding: '6px 10px', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
              onClick={() => {
                setSelectedDistrict(null);
                setResetTick(t => t + 1);
              }}
              title="Reset to India view"
            >
              Reset View
            </button>
          </div>
        </div>
      )}

      {/* Bottom-left Selected Point Inspector (only when selected) */}
      {!loading && !error && selectedDistrict && (
        <div className="gis-inspector-card" role="region" aria-label="Selected district inspector">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--color-navy)' }}>
                {selectedDistrict.name}
              </div>
              <div className="text-xs text-muted">{selectedDistrict.state}</div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              style={{ padding: '3px 8px' }}
              onClick={() => setSelectedDistrict(null)}
              aria-label="Close selected district"
            >
              ✕
            </button>
          </div>
          <div className="gis-inspector-score">
            <RiskBadge level={selectedDistrict.level} scoreLabel="scenario score" levelLabel="scenario level" />
            <span>
              Scenario score <strong>{formatProbability(selectedDistrict.probability)}</strong>
            </span>
          </div>
          <div className="gis-inspector-input-title">Inputs behind scenario score</div>
          <div className="gis-inspector-inputs" aria-label="Scenario rainfall inputs">
            <div><span className="text-muted">1d:</span> <strong>{selectedDistrict.rain_1d} mm</strong></div>
            <div><span className="text-muted">3d:</span> <strong>{selectedDistrict.rain_3d} mm</strong></div>
            <div><span className="text-muted">7d:</span> <strong>{selectedDistrict.rain_7d} mm</strong></div>
          </div>
          <p className="gis-inspector-note">
            Generated rainfall scenario, not a local measurement or forecast.
          </p>
          <Link
            to={buildPredictHref(selectedDistrict)}
            className="btn btn-sm btn-primary"
            style={{ width: '100%', justifyContent: 'center' }}
          >
            Run this scenario →
          </Link>
        </div>
      )}

      {/* Bottom-right CWC-style Layer Filter Checkbox Panel */}
      {!loading && !error && (
        <div className="gis-layer-panel" role="group" aria-label="Filter map by scenario level">
          {RISK_LEVELS.map(level => (
            <label key={level} className="gis-layer-row">
              <span className="gis-layer-check">
                <input
                  type="checkbox"
                  checked={enabledLevels[level]}
                  onChange={() => toggleLevel(level)}
                />
                <span
                  style={{ width: 10, height: 10, borderRadius: '50%', background: riskColor(level), display: 'inline-block', flexShrink: 0 }}
                  aria-hidden="true"
                />
                <span>{level} scenario</span>
              </span>
              <span className="text-xs text-muted">{countsByLevel[level]}</span>
            </label>
          ))}
        </div>
      )}

      {loading && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 1000,
          background: 'rgba(255,255,255,0.86)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <LoadingState message="Loading India GIS risk layer…" />
        </div>
      )}

      {error && !loading && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 1000,
          background: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      )}

      <MapContainer
        center={INDIA_CENTER}
        zoom={INDIA_ZOOM}
        zoomControl={false}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
        aria-label="India scenario score map"
      >
        <ZoomControl position="topright" />
        <TileLayer
          key={basemap}
          url={activeLayer.url}
          attribution={activeLayer.attribution}
        />
        <MapController selectedDistrict={selectedDistrict} resetTick={resetTick} />
        {visibleDistricts.map(d => (
          <DistrictMarker
            key={d.district_id}
            district={d}
            isSelected={selectedDistrict?.district_id === d.district_id}
            onSelect={setSelectedDistrict}
          />
        ))}
      </MapContainer>
    </div>
  );
}
