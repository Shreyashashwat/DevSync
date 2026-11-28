import React, { useState, useEffect, useRef } from 'react';
import {
  LineChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { exportChartData } from '../utils/ExportUtils';

/** Reads design-system tokens as concrete colors and refreshes on theme change. */
function useThemeTokens() {
  const read = () => {
    const s = getComputedStyle(document.documentElement);
    const g = (n, fb) => (s.getPropertyValue(n).trim() || fb);
    return {
      brand: g('--brand', '#1763c6'),
      accent: g('--accent', '#e4682a'),
      danger: g('--danger', '#c0392b'),
      ok: g('--ok', '#15803d'),
      muted: g('--text-muted', '#566376'),
      border: g('--border', '#d9e1ec'),
      surface: g('--surface', '#ffffff'),
    };
  };
  const [tokens, setTokens] = useState(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setTokens(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return tokens;
}

const ComplaintsChart = ({ complaints = [] }) => {
  const chartRef = useRef(null);
  const [selectedRange, setSelectedRange] = useState('all');
  const t = useThemeTokens();

  const transformData = (complaintsList, range) => {
    if (!complaintsList.length) return [];

    const sorted = [...complaintsList].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    const now = new Date();
    let startDate = new Date(sorted[0]?.createdAt || now);

    switch (range) {
      case '7d': startDate = new Date(now.getTime() - 7 * 864e5); break;
      case '30d': startDate = new Date(now.getTime() - 30 * 864e5); break;
      case '3mo': startDate = new Date(now.getTime() - 90 * 864e5); break;
      case '1yr': startDate = new Date(now.getTime() - 365 * 864e5); break;
      default: break;
    }

    const endDate = new Date(now);
    const allRelevantComplaints = sorted.filter(
      (c) => new Date(c.createdAt) <= endDate && new Date(c.createdAt) >= startDate
    );

    const dailyMap = {};
    allRelevantComplaints.forEach((complaint) => {
      const date = new Date(complaint.createdAt).toISOString().split('T')[0];
      dailyMap[date] = (dailyMap[date] || 0) + 1;
    });

    const dates = [];
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      dates.push(currentDate.toISOString().split('T')[0]);
      currentDate.setDate(currentDate.getDate() + 1);
    }

    let cumulative = 0;
    return dates.map((date) => {
      cumulative += dailyMap[date] || 0;
      return {
        date,
        daily: dailyMap[date] || 0,
        cumulative,
        slaViolations: allRelevantComplaints.filter(
          (c) =>
            new Date(c.createdAt).toISOString().split('T')[0] === date &&
            c.deadline && new Date(c.deadline) < new Date(c.resolvedAt || now)
        ).length,
      };
    });
  };

  const data = transformData(complaints, selectedRange);
  const maxCumulative = Math.max(...data.map((d) => d.cumulative), 0);

  const CustomTooltip = ({ active, payload }) => {
    if (!active || !payload || !payload[0]) return null;
    const d = payload[0].payload;
    const formattedDate = new Date(d.date).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    });
    return (
      <div style={{
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 'var(--radius-md)', padding: '0.7rem 0.85rem', boxShadow: 'var(--shadow-md)',
      }}>
        <div style={{ fontWeight: 700, fontSize: 'var(--fs-sm)', marginBottom: '0.4rem' }}>{formattedDate}</div>
        <div style={{ display: 'grid', gap: '0.25rem', fontSize: 'var(--fs-xs)' }}>
          <span style={{ color: 'var(--text-muted)' }}>Total: <strong style={{ color: 'var(--text)' }}>{d.cumulative}</strong></span>
          <span style={{ color: 'var(--text-muted)' }}>New that day: <strong style={{ color: 'var(--text)' }}>+{d.daily}</strong></span>
          {d.slaViolations > 0 && (
            <span style={{ color: 'var(--danger)' }}>SLA violations: <strong>{d.slaViolations}</strong></span>
          )}
        </div>
      </div>
    );
  };

  const handleExport = async () => {
    if (!chartRef.current) return alert('Chart not available for export');
    try {
      const html2canvas = (await import('html2canvas')).default;
      await new Promise((r) => setTimeout(r, 400));
      const chartElement = chartRef.current.querySelector('.recharts-wrapper') || chartRef.current;
      const rect = chartElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) throw new Error('Chart element has no dimensions');

      const canvas = await html2canvas(chartElement, {
        backgroundColor: t.surface, scale: 2, useCORS: true, allowTaint: true, logging: false,
        width: rect.width, height: rect.height,
      });
      const dataUrl = canvas.toDataURL('image/png');
      if (!dataUrl || dataUrl === 'data:,') throw new Error('Generated data URL is empty');
      const link = document.createElement('a');
      link.download = `complaints-chart-${new Date().toISOString().split('T')[0]}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export chart: ' + error.message);
    }
  };

  const formatDate = (dateStr) =>
    new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return (
    <div className="card card-pad" ref={chartRef}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h2 className="section-title">Complaints over time</h2>
          <p className="muted" style={{ fontSize: 'var(--fs-sm)' }}>Cumulative complaints by day</p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.3rem' }}>
            {['7d', '30d', '3mo', '1yr', 'all'].map((range) => (
              <button
                key={range}
                onClick={() => setSelectedRange(range)}
                className={`btn btn-sm ${selectedRange === range ? 'btn-primary' : 'btn-ghost'}`}
              >
                {range === 'all' ? 'All' : range.toUpperCase()}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.3rem' }}>
            <button onClick={() => exportChartData(data, 'csv', 'complaints-chart')} className="btn btn-ghost btn-sm">CSV</button>
            <button onClick={() => exportChartData(data, 'json', 'complaints-chart')} className="btn btn-ghost btn-sm">JSON</button>
            <button onClick={() => exportChartData(data, 'pdf', 'complaints-chart')} className="btn btn-ghost btn-sm">PDF</button>
            <button onClick={handleExport} className="btn btn-ghost btn-sm" title="Export as PNG">PNG</button>
          </div>
        </div>
      </div>

      {/* Total badge */}
      <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <span className="stat-label">Total complaints</span>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)', fontWeight: 700 }}>{maxCumulative}</span>
        {data.length > 1 && (
          <span className="badge badge-ok">+{data[data.length - 1]?.daily || 0} today</span>
        )}
      </div>

      {data.length > 0 ? (
        <ResponsiveContainer width="100%" height={360}>
          <LineChart data={data} margin={{ top: 10, right: 16, left: 4, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={t.border} vertical={false} />
            <XAxis
              dataKey="date" tickFormatter={formatDate}
              stroke={t.muted} fontSize={11} tickLine={false}
              axisLine={{ stroke: t.border }}
            />
            <YAxis
              stroke={t.muted} fontSize={11} tickLine={false}
              axisLine={{ stroke: t.border }}
              tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toString())}
              allowDecimals={false}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ stroke: t.border }} />
            <defs>
              <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={t.brand} stopOpacity={0.18} />
                <stop offset="100%" stopColor={t.brand} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="cumulative" stroke="none" fill="url(#areaGradient)" />
            <Line
              type="monotone" dataKey="cumulative" stroke={t.brand} strokeWidth={2.5}
              dot={false} activeDot={{ r: 5, fill: t.brand, stroke: t.surface, strokeWidth: 2 }}
              animationDuration={900}
            />
            {data.map((entry, index) =>
              entry.slaViolations > 0 ? (
                <ReferenceLine key={index} x={entry.date} stroke={t.danger} strokeWidth={1.5} strokeDasharray="4 4" />
              ) : null
            )}
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <div className="empty-state">
          <p className="empty-state__title">No complaints data</p>
          <p className="empty-state__desc">Try adjusting the date range or check back later.</p>
        </div>
      )}
    </div>
  );
};

export default ComplaintsChart;
