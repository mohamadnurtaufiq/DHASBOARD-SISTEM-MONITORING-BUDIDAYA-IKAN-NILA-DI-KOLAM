import React from 'react';
import PondGauge3Level from '../components/PondGauge3Level';
import SensorChart from '../components/SensorChart';

function formatStatusLabel(status) {
  if (status === 'danger') return 'Kritis / Bahaya';
  if (status === 'warning') return 'Peringatan';
  return 'Optimal';
}

function shortTime(ts) {
  if (!ts) return '-';
  const parts = String(ts).split(' ');
  return parts[1] ? parts[1].slice(0, 5) : ts;
}

export default function OverviewPage({
  user,
  latest,
  stats,
  history,
  admins,
  settings,
  busySim,
  onSimulate,
  onRefresh,
  onTestWa,
  onNavigate
}) {
  const isAdmin = user?.role === 'admin';
  const tempMin = Number(settings?.temp_min || 25);
  const tempMax = Number(settings?.temp_max || 32);
  const tdsMax = Number(settings?.tds_max || 500);
  const phMin = Number(settings?.ph_min || 6.5);
  const phMax = Number(settings?.ph_max || 8.5);
  const turbMax = Number(settings?.turbidity_max || 50);
  const doMin = Number(settings?.do_min || 5.0);
  const lowCm = Number(settings?.level_low_cm || 30);
  const midCm = Number(settings?.level_mid_cm || 40);
  const highCm = Number(settings?.level_high_cm || 50);

  const tempVal = latest ? Number(latest.temperature) : null;
  const tempPct = tempVal !== null ? Math.min(100, Math.max(5, ((tempVal - 15) / 25) * 100)) : 0;
  const tempBad = tempVal !== null && (tempVal < tempMin || tempVal > tempMax);

  const tdsVal = latest ? Number(latest.tds) : null;
  const tdsPct = tdsVal !== null ? Math.min(100, Math.max(5, (tdsVal / Math.max(tdsMax * 1.4, 700)) * 100)) : 0;
  const tdsStatus = tdsVal === null ? '' : tdsVal > tdsMax ? 'danger' : tdsVal > tdsMax * 0.85 ? 'warning' : 'normal';

  const phVal = latest && latest.ph !== null && latest.ph !== undefined ? Number(latest.ph) : null;
  const phPct = phVal !== null ? Math.min(100, Math.max(2, (phVal / 14) * 100)) : 0;
  const phStatus = phVal === null ? '' : phVal < phMin || phVal > phMax ? 'danger' : 'normal';

  const turbVal = latest && latest.turbidity !== null && latest.turbidity !== undefined ? Number(latest.turbidity) : null;
  const turbPct = turbVal !== null ? Math.min(100, Math.max(3, (turbVal / Math.max(turbMax * 1.6, 100)) * 100)) : 0;
  const turbStatus = turbVal === null ? '' : turbVal > turbMax ? 'danger' : turbVal > turbMax * 0.8 ? 'warning' : 'normal';

  const doVal = latest && latest.do_mg_l !== null && latest.do_mg_l !== undefined ? Number(latest.do_mg_l) : null;
  const doPct = doVal !== null ? Math.min(100, Math.max(4, (doVal / 12) * 100)) : 0;
  const doStatus = doVal === null ? '' : doVal < doMin ? 'danger' : doVal < doMin + 0.8 ? 'warning' : 'normal';

  const levelCat = latest?.level_category || '';
  const lvlClass = levelCat === '30cm' ? 'danger' : levelCat === '50cm' ? 'warning' : 'normal';

  return (
    <section>
      <div className="info-banner">
        <div className="banner-left">
          <span className="banner-icon">{isAdmin ? '🛡️' : '👁️'}</span>
          <div>
            <strong>
              {isAdmin && user?.whatsapp_number
                ? `Admin Terdaftar — Notifikasi WhatsApp (+${user.whatsapp_number})`
                : 'Mode User (Monitoring Kolam)'}
            </strong>
            <p>
              {isAdmin
                ? user?.wa_alerts_enabled
                  ? 'Nomor WhatsApp Anda aktif menerima peringatan otomatis saat suhu, TDS, atau ketinggian air (30/40/50 cm) keluar batas.'
                  : 'Notifikasi WA akun Anda sedang dijeda. Aktifkan kembali di menu Pengaturan.'
                : 'Anda dapat memantau seluruh data sensor kolam secara real-time. Daftar sebagai Admin untuk menerima notifikasi WhatsApp.'}
            </p>
          </div>
        </div>
        <div className="banner-actions">
          {isAdmin && (
            <button className="btn btn-wa" onClick={onTestWa}>
              💬 Tes Notifikasi WA
            </button>
          )}
          <button className="btn btn-secondary" onClick={onRefresh}>
            ↻ Segarkan
          </button>
        </div>
      </div>

      {/* 3 Primary Sensor Cards */}
      <div className="kpi-grid">
        <article className="sensor-card card-temp">
          <div className="sensor-card-head">
            <div>
              <span className="sensor-kicker">SENSOR SUHU (DS18B20)</span>
              <div className="sensor-value-row">
                <span className="sensor-value">{tempVal !== null ? tempVal.toFixed(1) : '--'}</span>
                <span className="sensor-unit">°C</span>
              </div>
            </div>
            <div className="sensor-icon-box temp">🌡️</div>
          </div>
          <div className="sensor-bar-track">
            <div className="sensor-bar-fill temp" style={{ width: `${tempPct}%` }} />
          </div>
          <div className="sensor-card-foot">
            <span className={`badge ${tempVal === null ? '' : tempBad ? 'danger' : 'normal'}`}>
              {tempVal === null ? 'Menunggu' : tempVal > tempMax ? 'Terlalu Panas' : tempVal < tempMin ? 'Terlalu Dingin' : 'Suhu Optimal'}
            </span>
            <span className="sensor-range">Optimal: {tempMin}°C – {tempMax}°C</span>
          </div>
        </article>

        <article className="sensor-card card-tds">
          <div className="sensor-card-head">
            <div>
              <span className="sensor-kicker">SENSOR KUALITAS AIR (TDS)</span>
              <div className="sensor-value-row">
                <span className="sensor-value">{tdsVal !== null ? Math.round(tdsVal) : '--'}</span>
                <span className="sensor-unit">ppm</span>
              </div>
            </div>
            <div className="sensor-icon-box tds">💧</div>
          </div>
          <div className="sensor-bar-track">
            <div className="sensor-bar-fill tds" style={{ width: `${tdsPct}%` }} />
          </div>
          <div className="sensor-card-foot">
            <span className={`badge ${tdsStatus}`}>
              {tdsVal === null ? 'Menunggu' : tdsStatus === 'danger' ? 'TDS Terlalu Tinggi' : tdsStatus === 'warning' ? 'Mendekati Batas' : 'Air Jernih / Baik'}
            </span>
            <span className="sensor-range">Batas Maks: {tdsMax} ppm</span>
          </div>
        </article>

        <article className="sensor-card card-level">
          <div className="sensor-card-head">
            <div>
              <span className="sensor-kicker">ULTRASONIK AJ-SR04M</span>
              <div className="sensor-value-row">
                <span className="sensor-value">{latest ? Number(latest.water_level_cm).toFixed(1) : '--'}</span>
                <span className="sensor-unit">cm</span>
              </div>
            </div>
            <div className="sensor-icon-box level">📏</div>
          </div>
          <div className="level-3-pills">
            <div className={`lvl-pill ${levelCat === '30cm' ? 'active-low' : ''}`}>
              <strong>{lowCm} cm</strong>
              <span>Rendah</span>
            </div>
            <div className={`lvl-pill ${levelCat === '40cm' ? 'active-mid' : ''}`}>
              <strong>{midCm} cm</strong>
              <span>Normal</span>
            </div>
            <div className={`lvl-pill ${levelCat === '50cm' ? 'active-high' : ''}`}>
              <strong>{highCm} cm</strong>
              <span>Tinggi</span>
            </div>
          </div>
          <div className="sensor-card-foot">
            <span className={`badge ${latest ? lvlClass : ''}`}>{latest?.level_label || 'Menunggu'}</span>
            <span className="sensor-range">
              Jarak sensor: <strong>{latest ? Number(latest.distance_cm).toFixed(1) : '--'}</strong> cm
            </span>
          </div>
        </article>

        {/* pH Sensor */}
        <article className="sensor-card card-ph">
          <div className="sensor-card-head">
            <div>
              <span className="sensor-kicker">SENSOR pH AIR</span>
              <div className="sensor-value-row">
                <span className="sensor-value">{phVal !== null ? phVal.toFixed(2) : '--'}</span>
                <span className="sensor-unit">pH</span>
              </div>
            </div>
            <div className="sensor-icon-box ph">🧪</div>
          </div>
          <div className="sensor-bar-track">
            <div className="sensor-bar-fill ph" style={{ width: `${phPct}%` }} />
          </div>
          <div className="sensor-card-foot">
            <span className={`badge ${phStatus}`}>
              {phVal === null ? 'Belum Terbaca' : phVal < phMin ? 'Terlalu Asam' : phVal > phMax ? 'Terlalu Basa' : 'pH Optimal'}
            </span>
            <span className="sensor-range">Optimal: {phMin} – {phMax} pH</span>
          </div>
        </article>

        {/* Turbidity Sensor */}
        <article className="sensor-card card-turbidity">
          <div className="sensor-card-head">
            <div>
              <span className="sensor-kicker">SENSOR TURBIDITY (KEKERUHAN)</span>
              <div className="sensor-value-row">
                <span className="sensor-value">{turbVal !== null ? turbVal.toFixed(1) : '--'}</span>
                <span className="sensor-unit">NTU</span>
              </div>
            </div>
            <div className="sensor-icon-box turbidity">🌫️</div>
          </div>
          <div className="sensor-bar-track">
            <div className="sensor-bar-fill turbidity" style={{ width: `${turbPct}%` }} />
          </div>
          <div className="sensor-card-foot">
            <span className={`badge ${turbStatus}`}>
              {turbVal === null ? 'Belum Terbaca' : turbStatus === 'danger' ? 'Air Keruh' : turbStatus === 'warning' ? 'Agak Keruh' : 'Air Jernih'}
            </span>
            <span className="sensor-range">Batas Maks: {turbMax} NTU</span>
          </div>
        </article>

        {/* DO Sensor */}
        <article className="sensor-card card-do">
          <div className="sensor-card-head">
            <div>
              <span className="sensor-kicker">SENSOR DO (OKSIGEN TERLARUT)</span>
              <div className="sensor-value-row">
                <span className="sensor-value">{doVal !== null ? doVal.toFixed(2) : '--'}</span>
                <span className="sensor-unit">mg/L</span>
              </div>
            </div>
            <div className="sensor-icon-box do">🫧</div>
          </div>
          <div className="sensor-bar-track">
            <div className="sensor-bar-fill do" style={{ width: `${doPct}%` }} />
          </div>
          <div className="sensor-card-foot">
            <span className={`badge ${doStatus}`}>
              {doVal === null ? 'Belum Terbaca' : doStatus === 'danger' ? 'Oksigen Rendah!' : doStatus === 'warning' ? 'Waspada DO' : 'Oksigen Baik'}
            </span>
            <span className="sensor-range">Minimal: ≥ {doMin} mg/L</span>
          </div>
        </article>
      </div>

      {/* Pond Gauge + Chart */}
      <div className="dashboard-split">
        <PondGauge3Level reading={latest} onSimulate={onSimulate} busySim={busySim} />
        <SensorChart history={history} settings={settings} stats={stats} />
      </div>

      {/* Bottom Grid */}
      <div className="dashboard-bottom-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h3>📱 Nomor WhatsApp Admin Penerima Notifikasi</h3>
              <p>Daftar Admin terdaftar di MySQL yang menerima peringatan sensor kolam</p>
            </div>
          </div>
          <div className="admin-wa-list">
            {admins.length === 0 ? (
              <p style={{ color: '#64748b', fontSize: '0.86rem' }}>Belum ada Admin terdaftar.</p>
            ) : (
              admins.map((a) => (
                <div className="admin-wa-card" key={a.id}>
                  <div>
                    <strong>🛡️ {a.name}</strong>
                    <div className="admin-wa-phone">💬 +{a.whatsapp_number || '-'}</div>
                  </div>
                  <span className={`badge ${a.wa_alerts_enabled ? 'normal' : 'warning'}`}>
                    {a.wa_alerts_enabled ? 'Notifikasi WA Aktif' : 'Dijeda'}
                  </span>
                </div>
              ))
            )}
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h3>⚡ Aktivitas Sensor Terbaru</h3>
              <p>6 data terakhir yang masuk dari ESP32 ke MySQL</p>
            </div>
            <button className="btn btn-sm btn-secondary" onClick={() => onNavigate('history')}>
              Lihat Semua →
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table compact">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Suhu</th>
                  <th>TDS</th>
                  <th>pH</th>
                  <th>Turbidity</th>
                  <th>DO</th>
                  <th>Air</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 6).map((r) => (
                  <tr key={r.id}>
                    <td>{shortTime(r.created_at)}</td>
                    <td><strong>{Number(r.temperature).toFixed(1)}°C</strong></td>
                    <td>{Math.round(r.tds)}</td>
                    <td>{r.ph != null ? Number(r.ph).toFixed(2) : '-'}</td>
                    <td>{r.turbidity != null ? `${Number(r.turbidity).toFixed(1)}` : '-'}</td>
                    <td>{r.do_mg_l != null ? `${Number(r.do_mg_l).toFixed(2)}` : '-'}</td>
                    <td>
                      <strong>{Number(r.water_level_cm).toFixed(1)} cm</strong>{' '}
                      <small style={{ color: '#64748b' }}>({r.level_category})</small>
                    </td>
                    <td><span className={`badge ${r.status}`}>{formatStatusLabel(r.status)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </section>
  );
}

