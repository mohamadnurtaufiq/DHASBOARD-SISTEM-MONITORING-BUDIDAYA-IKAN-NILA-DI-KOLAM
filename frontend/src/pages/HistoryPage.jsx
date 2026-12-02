import React from 'react';
import { getStoredToken } from '../services/api';

function formatStatusLabel(status) {
  if (status === 'danger') return 'Kritis / Bahaya';
  if (status === 'warning') return 'Peringatan';
  return 'Optimal';
}

export default function HistoryPage({ history, onReload, onToast }) {
  const [loading, setLoading] = React.useState(false);

  async function handleReload() {
    setLoading(true);
    try {
      await onReload();
      onToast?.('Riwayat data sensor berhasil dimuat ulang.', 'ok');
    } finally {
      setLoading(false);
    }
  }

  function handleExportCsv() {
    window.open(`/api/sensors/export.csv?token=${encodeURIComponent(getStoredToken())}`, '_blank');
  }

  return (
    <article className="panel">
      <div className="panel-head">
        <div>
          <h3>Riwayat Lengkap Pembacaan Sensor (MySQL `sensor_readings`)</h3>
          <p>Data tersimpan di MySQL phpMyAdmin — dapat diekspor ke CSV untuk lampiran Tugas Akhir</p>
        </div>
        <div className="panel-actions">
          <button type="button" className="btn btn-secondary" disabled={loading} onClick={handleReload}>
            {loading ? '⏳ Memuat...' : '↻ Muat Ulang'}
          </button>
          <button type="button" className="btn btn-primary" onClick={handleExportCsv}>⬇ Ekspor CSV</button>
        </div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Waktu</th>
              <th>Perangkat</th>
              <th>Suhu (°C)</th>
              <th>TDS (ppm)</th>
              <th>pH</th>
              <th>Turbidity (NTU)</th>
              <th>DO (mg/L)</th>
              <th>Jarak Sensor</th>
              <th>Ketinggian Air</th>
              <th>Level (30/40/50)</th>
              <th>Status</th>
              <th>Catatan</th>
            </tr>
          </thead>
          <tbody>
            {history.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.created_at}</td>
                <td><code>{r.device_id}</code></td>
                <td><strong>{Number(r.temperature).toFixed(1)} °C</strong></td>
                <td>{Math.round(r.tds)} ppm</td>
                <td><strong>{r.ph != null ? Number(r.ph).toFixed(2) : '-'}</strong></td>
                <td>{r.turbidity != null ? `${Number(r.turbidity).toFixed(1)} NTU` : '-'}</td>
                <td><strong>{r.do_mg_l != null ? `${Number(r.do_mg_l).toFixed(2)} mg/L` : '-'}</strong></td>
                <td>{Number(r.distance_cm).toFixed(1)} cm</td>
                <td><strong>{Number(r.water_level_cm).toFixed(1)} cm</strong></td>
                <td>
                  <span className={`badge ${r.level_category === '30cm' ? 'danger' : r.level_category === '50cm' ? 'warning' : 'normal'}`}>
                    {r.level_label}
                  </span>
                </td>
                <td><span className={`badge ${r.status}`}>{formatStatusLabel(r.status)}</span></td>
                <td style={{ whiteSpace: 'normal', minWidth: 200, color: '#475569' }}>{r.notes || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

