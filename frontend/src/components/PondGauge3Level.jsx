import React from 'react';

export default function PondGauge3Level({ reading, onSimulate, busySim }) {
  const levelCm = reading ? Number(reading.water_level_cm) : 40;
  const clampedCm = Math.min(58, Math.max(5, levelCm));
  const waterTopY = 234 - clampedCm * 3.1;
  const waterHeight = 234 - waterTopY + 4;
  const status = reading?.status || 'normal';
  const statusText = status === 'danger' ? 'Kritis / Bahaya' : status === 'warning' ? 'Peringatan' : 'Optimal';

  return (
    <article className="panel pond-visual-panel">
      <div className="panel-head">
        <div>
          <h3>Visual Ketinggian Air Kolam (AJ-SR04M)</h3>
          <p>3 batas pengukuran ketinggian air: 30 cm, 40 cm, dan 50 cm</p>
        </div>
        <span className={`badge ${status}`}>{statusText}</span>
      </div>

      <div className="pond-svg-wrap">
        <svg viewBox="0 0 320 260" className="pond-svg" role="img" aria-label="Visualisasi Ketinggian Air Kolam">
          <defs>
            <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#0369a1" stopOpacity="0.96" />
            </linearGradient>
            <clipPath id="tankClip">
              <rect x="44" y="48" width="200" height="186" rx="14" />
            </clipPath>
          </defs>

          {/* Sensor AJ-SR04M */}
          <rect x="114" y="8" width="60" height="18" rx="5" fill="#1e293b" />
          <circle cx="132" cy="17" r="4" fill="#38bdf8" />
          <circle cx="156" cy="17" r="4" fill="#38bdf8" />
          <text x="144" y="38" textAnchor="middle" fill="#64748b" fontSize="10" fontWeight="600">
            AJ-SR04M
          </text>

          {/* Gelombang ultrasonik */}
          <line
            x1="144"
            y1="42"
            x2="144"
            y2={Math.max(48, waterTopY - 2)}
            stroke="#0ea5e9"
            strokeWidth="2"
            strokeDasharray="4 4"
            style={{ transition: 'all 0.5s ease' }}
          />

          {/* Wadah Kolam */}
          <rect x="44" y="48" width="200" height="186" rx="14" fill="#f0f9ff" stroke="#94a3b8" strokeWidth="3" />

          {/* Air Kolam */}
          <g clipPath="url(#tankClip)">
            <rect
              x="44"
              y={waterTopY}
              width="200"
              height={waterHeight}
              fill="url(#waterGrad)"
              style={{ transition: 'all 0.5s ease' }}
            />
            <path
              d={`M44 ${waterTopY} Q94 ${waterTopY - 8} 144 ${waterTopY} T244 ${waterTopY} L244 ${waterTopY + 14} L44 ${waterTopY + 14} Z`}
              fill="#7dd3fc"
              opacity="0.55"
              style={{ transition: 'all 0.5s ease' }}
            />
            <g opacity="0.9">
              <text x="95" y="175" fontSize="18">🐟</text>
              <text x="165" y="205" fontSize="15">🐠</text>
            </g>
          </g>

          {/* Garis Referensi 50 cm */}
          <line x1="44" y1="79" x2="254" y2="79" stroke="#f59e0b" strokeWidth="1.8" strokeDasharray="5 3" />
          <rect x="256" y="68" width="58" height="22" rx="6" fill="#fef3c7" stroke="#f59e0b" />
          <text x="285" y="83" textAnchor="middle" fill="#b45309" fontSize="11" fontWeight="700">50 cm</text>

          {/* Garis Referensi 40 cm */}
          <line x1="44" y1="110" x2="254" y2="110" stroke="#10b981" strokeWidth="1.8" strokeDasharray="5 3" />
          <rect x="256" y="99" width="58" height="22" rx="6" fill="#d1fae5" stroke="#10b981" />
          <text x="285" y="114" textAnchor="middle" fill="#047857" fontSize="11" fontWeight="700">40 cm</text>

          {/* Garis Referensi 30 cm */}
          <line x1="44" y1="141" x2="254" y2="141" stroke="#ef4444" strokeWidth="1.8" strokeDasharray="5 3" />
          <rect x="256" y="130" width="58" height="22" rx="6" fill="#fee2e2" stroke="#ef4444" />
          <text x="285" y="145" textAnchor="middle" fill="#b91c1c" fontSize="11" fontWeight="700">30 cm</text>

          <text x="144" y="252" textAnchor="middle" fill="#475569" fontSize="11" fontWeight="600">
            {reading ? `Ketinggian Air: ${Number(reading.water_level_cm).toFixed(1)} cm (${reading.level_label})` : 'Menunggu data sensor...'}
          </text>
        </svg>
      </div>

      <div className="sim-box">
        <div className="sim-title">🧪 Simulasi Uji 6 Sensor ESP32 &amp; Notifikasi WA</div>
        <div className="sim-buttons">
          <button disabled={busySim} className="sim-btn danger" onClick={() => onSimulate('level30')}>Air 30 cm (Surut)</button>
          <button disabled={busySim} className="sim-btn ok" onClick={() => onSimulate('level40')}>Normal (6 Sensor)</button>
          <button disabled={busySim} className="sim-btn warn" onClick={() => onSimulate('level50')}>Air 50 cm (Penuh)</button>
          <button disabled={busySim} className="sim-btn danger" onClick={() => onSimulate('hot')}>Suhu 34.5°C</button>
          <button disabled={busySim} className="sim-btn danger" onClick={() => onSimulate('tds')}>TDS 620 ppm</button>
          <button disabled={busySim} className="sim-btn danger" onClick={() => onSimulate('phLow')}>pH Asam 5.4</button>
          <button disabled={busySim} className="sim-btn danger" onClick={() => onSimulate('turbHigh')}>Keruh 85 NTU</button>
          <button disabled={busySim} className="sim-btn danger" onClick={() => onSimulate('doLow')}>DO Rendah 3.2</button>
        </div>
      </div>
    </article>
  );
}

