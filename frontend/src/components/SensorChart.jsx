import React, { useEffect, useRef, useState } from 'react';

function shortTime(ts) {
  if (!ts) return '-';
  const parts = String(ts).split(' ');
  return parts[1] ? parts[1].slice(0, 5) : ts;
}

export default function SensorChart({ history, settings, stats }) {
  const [mode, setMode] = useState('level');
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const draw = () => {
      const ctx = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;

      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);

      const W = rect.width;
      const H = rect.height;
      ctx.clearRect(0, 0, W, H);

      const points = [...(history || [])].slice(0, 24).reverse();
      if (points.length < 2) {
        ctx.fillStyle = '#64748b';
        ctx.font = '14px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Menunggu minimal 2 data sensor untuk grafik...', W / 2, H / 2);
        return;
      }

      const pad = { top: 20, right: 20, bottom: 34, left: 48 };
      const plotW = W - pad.left - pad.right;
      const plotH = H - pad.top - pad.bottom;

      let values = [];
      let minY = 0;
      let maxY = 60;
      let color = '#0284c7';
      let fillColor = 'rgba(2, 132, 199, 0.16)';
      let refLines = [];

      if (mode === 'level') {
        values = points.map((p) => Number(p.water_level_cm));
        minY = 20;
        maxY = 60;
        refLines = [
          { val: Number(settings?.level_low_cm || 30), label: '30cm', color: '#ef4444' },
          { val: Number(settings?.level_mid_cm || 40), label: '40cm', color: '#10b981' },
          { val: Number(settings?.level_high_cm || 50), label: '50cm', color: '#f59e0b' }
        ];
      } else if (mode === 'temp') {
        values = points.map((p) => Number(p.temperature));
        minY = 20;
        maxY = 38;
        color = '#ea580c';
        fillColor = 'rgba(234, 88, 12, 0.14)';
        refLines = [
          { val: Number(settings?.temp_min || 25), label: 'Min', color: '#38bdf8' },
          { val: Number(settings?.temp_max || 32), label: 'Max', color: '#ef4444' }
        ];
      } else if (mode === 'tds') {
        values = points.map((p) => Number(p.tds));
        minY = 0;
        maxY = Math.max(650, Math.ceil(Math.max(...values) / 100) * 100 + 50);
        color = '#6366f1';
        fillColor = 'rgba(99, 102, 241, 0.14)';
        refLines = [{ val: Number(settings?.tds_max || 500), label: 'Batas TDS', color: '#ef4444' }];
      } else if (mode === 'ph') {
        values = points.map((p) => (p.ph != null ? Number(p.ph) : 7.0));
        minY = 4;
        maxY = 10;
        color = '#9333ea';
        fillColor = 'rgba(147, 51, 234, 0.14)';
        refLines = [
          { val: Number(settings?.ph_min || 6.5), label: 'pH Min', color: '#f59e0b' },
          { val: Number(settings?.ph_max || 8.5), label: 'pH Max', color: '#ef4444' }
        ];
      } else if (mode === 'turbidity') {
        values = points.map((p) => (p.turbidity != null ? Number(p.turbidity) : 0));
        minY = 0;
        maxY = Math.max(100, Math.ceil(Math.max(...values) / 20) * 20 + 20);
        color = '#d97706';
        fillColor = 'rgba(217, 119, 6, 0.15)';
        refLines = [{ val: Number(settings?.turbidity_max || 50), label: 'Batas NTU', color: '#ef4444' }];
      } else {
        values = points.map((p) => (p.do_mg_l != null ? Number(p.do_mg_l) : 0));
        minY = 0;
        maxY = 12;
        color = '#059669';
        fillColor = 'rgba(5, 150, 105, 0.15)';
        refLines = [{ val: Number(settings?.do_min || 5.0), label: 'DO Min', color: '#ef4444' }];
      }

      const toX = (i) => pad.left + (i / (points.length - 1)) * plotW;
      const toY = (v) => {
        const clamped = Math.min(maxY, Math.max(minY, v));
        return pad.top + plotH - ((clamped - minY) / (maxY - minY)) * plotH;
      };

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.fillStyle = '#64748b';
      ctx.font = '11px Segoe UI, sans-serif';
      ctx.textAlign = 'right';
      for (let i = 0; i <= 4; i++) {
        const val = minY + ((maxY - minY) * i) / 4;
        const y = toY(val);
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(W - pad.right, y);
        ctx.stroke();
        ctx.fillText(String(Math.round(val)), pad.left - 8, y + 4);
      }

      refLines.forEach((ref) => {
        const y = toY(ref.val);
        ctx.save();
        ctx.strokeStyle = ref.color;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(W - pad.right, y);
        ctx.stroke();
        ctx.fillStyle = ref.color;
        ctx.font = 'bold 10px Segoe UI, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(ref.label, W - pad.right - 2, y - 4);
        ctx.restore();
      });

      ctx.beginPath();
      points.forEach((_, i) => {
        const x = toX(i);
        const y = toY(values[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(toX(points.length - 1), pad.top + plotH);
      ctx.lineTo(toX(0), pad.top + plotH);
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();

      ctx.beginPath();
      points.forEach((_, i) => {
        const x = toX(i);
        const y = toY(values[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      const labelEvery = Math.max(1, Math.floor(points.length / 5));
      points.forEach((p, i) => {
        const x = toX(i);
        const y = toY(values[i]);
        ctx.beginPath();
        ctx.arc(x, y, i === points.length - 1 ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();

        if (i % labelEvery === 0 || i === points.length - 1) {
          ctx.fillStyle = '#64748b';
          ctx.font = '10px Segoe UI, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(shortTime(p.created_at), x, H - 10);
        }
      });
    };

    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [history, settings, mode]);

  const latest = history?.[0];
  const latestLabel = latest
    ? mode === 'level'
      ? `${Number(latest.water_level_cm).toFixed(1)} cm`
      : mode === 'temp'
        ? `${Number(latest.temperature).toFixed(1)} °C`
        : mode === 'tds'
          ? `${Math.round(latest.tds)} ppm`
          : mode === 'ph'
            ? (latest.ph != null ? `${Number(latest.ph).toFixed(2)} pH` : '--')
            : mode === 'turbidity'
              ? (latest.turbidity != null ? `${Number(latest.turbidity).toFixed(1)} NTU` : '--')
              : (latest.do_mg_l != null ? `${Number(latest.do_mg_l).toFixed(2)} mg/L` : '--')
    : '--';

  return (
    <article className="panel chart-panel">
      <div className="panel-head">
        <div>
          <h3>Grafik 6 Sensor Real-Time</h3>
          <p>Nilai terbaru: {latestLabel} • {Math.min(24, history?.length || 0)} titik data MySQL</p>
        </div>
        <div className="chart-switcher">
          <button className={`chart-tab ${mode === 'level' ? 'active' : ''}`} onClick={() => setMode('level')}>Air</button>
          <button className={`chart-tab ${mode === 'temp' ? 'active' : ''}`} onClick={() => setMode('temp')}>Suhu</button>
          <button className={`chart-tab ${mode === 'tds' ? 'active' : ''}`} onClick={() => setMode('tds')}>TDS</button>
          <button className={`chart-tab ${mode === 'ph' ? 'active' : ''}`} onClick={() => setMode('ph')}>pH</button>
          <button className={`chart-tab ${mode === 'turbidity' ? 'active' : ''}`} onClick={() => setMode('turbidity')}>Turbidity</button>
          <button className={`chart-tab ${mode === 'do' ? 'active' : ''}`} onClick={() => setMode('do')}>DO</button>
        </div>
      </div>

      <div className="canvas-wrap">
        <canvas ref={canvasRef} style={{ width: '100%', height: '270px', display: 'block' }} />
      </div>

      <div className="mini-stats-row stats-6">
        <div className="mini-stat">
          <span>Rata-rata Suhu</span>
          <strong>{stats?.avg_temp != null ? `${stats.avg_temp} °C` : '--'}</strong>
        </div>
        <div className="mini-stat">
          <span>Rata-rata TDS</span>
          <strong>{stats?.avg_tds != null ? `${stats.avg_tds} ppm` : '--'}</strong>
        </div>
        <div className="mini-stat">
          <span>Rata-rata pH</span>
          <strong>{stats?.avg_ph != null ? `${stats.avg_ph}` : '--'}</strong>
        </div>
        <div className="mini-stat">
          <span>Rata-rata NTU</span>
          <strong>{stats?.avg_turbidity != null ? `${stats.avg_turbidity}` : '--'}</strong>
        </div>
        <div className="mini-stat">
          <span>Rata-rata DO</span>
          <strong>{stats?.avg_do != null ? `${stats.avg_do} mg/L` : '--'}</strong>
        </div>
        <div className="mini-stat">
          <span>Rata-rata Air</span>
          <strong>{stats?.avg_level != null ? `${stats.avg_level} cm` : '--'}</strong>
        </div>
      </div>
    </article>
  );
}

