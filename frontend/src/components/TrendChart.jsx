/**
 * TrendChart.jsx
 * Recharts wrappers for hydrological trend and scenario distribution charts.
 */

import {
  ResponsiveContainer,
  AreaChart, Area,
  LineChart, Line,
  BarChart, Bar,
  Cell,
  XAxis, YAxis,
  CartesianGrid, Tooltip, Legend,
  ReferenceLine,
} from 'recharts';
import { riskColor } from '../utils/riskUtils.js';

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

const CUSTOM_TOOLTIP_STYLE = {
  background: '#fff',
  border: '1px solid #cfdbe6',
  borderRadius: 6,
  boxShadow: '0 2px 8px rgba(11,57,84,0.10)',
  fontSize: '0.8125rem',
  padding: '8px 12px',
  fontFamily: 'var(--font-sans)',
};

/** Multi-day heuristic score area/line chart with threshold bands */
export function ProbabilityChart({ data }) {
  const CustomDot = (props) => {
    const { cx, cy, payload } = props;
    if (cx == null || cy == null) return null;
    const color = riskColor(payload.level);
    return <circle cx={cx} cy={cy} r={4.5} fill={color} stroke="#fff" strokeWidth={1.5} />;
  };

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#233b8b" stopOpacity={0.18} />
            <stop offset="95%" stopColor="#233b8b" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3ebf2" vertical={false} />
        <XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11, fill: '#526273' }} axisLine={false} tickLine={false} />
        <YAxis
          tick={{ fontSize: 11, fill: '#526273' }}
          axisLine={false}
          tickLine={false}
          domain={[0, 1]}
          tickFormatter={v => `${Math.round(v * 100)}%`}
          width={44}
        />
        <ReferenceLine y={0.25} stroke="#ca8a04" strokeDasharray="4 4" strokeOpacity={0.75}
          label={{ value: 'Medium 25%', position: 'insideTopRight', fontSize: 10, fill: '#a16207' }} />
        <ReferenceLine y={0.50} stroke="#ea580c" strokeDasharray="4 4" strokeOpacity={0.8}
          label={{ value: 'Cutoff 50%', position: 'insideTopRight', fontSize: 10, fill: '#c2410c' }} />
        <ReferenceLine y={0.75} stroke="#dc2626" strokeDasharray="4 4" strokeOpacity={0.8}
          label={{ value: 'Severe 75%', position: 'insideTopRight', fontSize: 10, fill: '#b91c1c' }} />
        <Tooltip
          formatter={(v, _name, item) => [`${(v * 100).toFixed(1)}% (${item?.payload?.level ?? ''})`, 'Heuristic score']}
          labelFormatter={formatDate}
          contentStyle={CUSTOM_TOOLTIP_STYLE}
        />
        <Area
          type="monotone"
          dataKey="probability"
          name="Heuristic score"
          stroke="#233b8b"
          strokeWidth={2.25}
          fill="url(#scoreFill)"
          dot={<CustomDot />}
          activeDot={{ r: 6 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Distribution of risk levels across all /risk-map synthetic scenarios */
export function ScenarioBreakdownChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3ebf2" vertical={false} />
        <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#526273' }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: '#526273' }} axisLine={false} tickLine={false} width={40} />
        <Tooltip
          formatter={v => [`${v} locations`, 'Count']}
          contentStyle={CUSTOM_TOOLTIP_STYLE}
        />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={44}>
          {data.map(entry => (
            <Cell key={entry.level} fill={riskColor(entry.level)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Top states ranked by High + Severe counts from /risk-map */
export function StateRiskBarChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3ebf2" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11, fill: '#526273' }} axisLine={false} tickLine={false} allowDecimals={false} />
        <YAxis type="category" dataKey="state" tick={{ fontSize: 11, fill: '#141c24' }} axisLine={false} tickLine={false} width={110} />
        <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '0.75rem', paddingTop: 4 }} />
        <Bar dataKey="Severe" stackId="a" fill="#dc2626" barSize={14} radius={[0, 0, 0, 0]} />
        <Bar dataKey="High" stackId="a" fill="#ea580c" barSize={14} radius={[0, 3, 3, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Top states ranked by average flood risk score */
export function StateAvgScoreChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 4, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3ebf2" horizontal={false} />
        <XAxis
          type="number"
          domain={[0, 1]}
          tickFormatter={v => `${Math.round(v * 100)}%`}
          tick={{ fontSize: 11, fill: '#526273' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis type="category" dataKey="state" tick={{ fontSize: 11, fill: '#141c24' }} axisLine={false} tickLine={false} width={115} />
        <Tooltip
          formatter={(v, _name, item) => [
            `${(v * 100).toFixed(1)}% (${item?.payload?.count ?? 0} locations)`,
            'Mean score',
          ]}
          contentStyle={CUSTOM_TOOLTIP_STYLE}
        />
        <ReferenceLine x={0.5} stroke="#ea580c" strokeDasharray="4 4" strokeOpacity={0.75} />
        <Bar dataKey="avgScore" fill="#233b8b" barSize={14} radius={[0, 3, 3, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Rainfall bar chart (kept for compatibility) */
export function RainfallChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
        <XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} unit=" mm" width={52} />
        <Tooltip
          formatter={(v, n) => [`${v} mm`, n === 'rain_1d' ? '1-day' : n === 'rain_3d' ? '3-day' : '7-day']}
          labelFormatter={formatDate}
          contentStyle={CUSTOM_TOOLTIP_STYLE}
        />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: '0.75rem', paddingTop: 8 }}
          formatter={v => v === 'rain_1d' ? '1-day rainfall' : v === 'rain_3d' ? '3-day cumulative' : '7-day cumulative'}
        />
        <Bar dataKey="rain_1d" name="rain_1d" fill="#93c5fd" radius={[3,3,0,0]} maxBarSize={18} />
        <Bar dataKey="rain_3d" name="rain_3d" fill="#3b82f6" radius={[3,3,0,0]} maxBarSize={18} />
        <Bar dataKey="rain_7d" name="rain_7d" fill="#1e3a5f" radius={[3,3,0,0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** River level line chart (kept for compatibility) */
export function RiverLevelChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
        <XAxis dataKey="date" tickFormatter={formatDate} tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} unit=" m" width={44} />
        <Tooltip
          formatter={v => [`${v} m`, 'River level']}
          labelFormatter={formatDate}
          contentStyle={CUSTOM_TOOLTIP_STYLE}
        />
        <ReferenceLine y={5} stroke="#ea580c" strokeDasharray="4 4" label={{ value: 'Warning', position: 'insideTopRight', fontSize: 10, fill: '#ea580c' }} />
        <Line type="monotone" dataKey="river_level_m" name="River level (m)" stroke="#0369a1" strokeWidth={2} dot={{ r: 3, fill: '#0369a1' }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}
