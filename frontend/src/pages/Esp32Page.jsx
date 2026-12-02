import React, { useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

export default function Esp32Page({ serverInfo, settings, onToast }) {
  const [sketch, setSketch] = useState('Memuat kode firmware ESP32...');

  useEffect(() => {
    apiFetch('/api/sensors/sketch')
      .then((res) => setSketch(res.code))
      .catch((err) => setSketch(`Gagal memuat sketch: ${err.message}`));
  }, []);

  const port = serverInfo?.port || 3000;
  const primaryIp = serverInfo?.local_ips?.[0]?.address || window.location.hostname || 'localhost';
  const endpoint = `http://${primaryIp}:${port}/api/sensors/ingest`;
  const apiKey = settings?.esp32_api_key || 'AQUA-ESP32-2026';

  function copyText(text, label) {
    navigator.clipboard?.writeText(text);
    onToast(`${label} disalin!`, 'ok');
  }

  return (
    <section>
      <div className="esp-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <h3>🔌 Endpoint Koneksi ESP32</h3>
              <p>Arahkan HTTP POST dari ESP32 ke alamat server lokal berikut (WiFi 2.4 GHz yang sama)</p>
            </div>
          </div>

          <div className="endpoint-box">
            <div className="endpoint-label">URL API Ingest ESP32 (POST JSON):</div>
            <div className="code-copy-row">
              <code>{endpoint}</code>
              <button className="btn btn-sm btn-secondary" onClick={() => copyText(endpoint, 'URL Endpoint')}>
                Salin
              </button>
            </div>
            <div className="endpoint-ips">
              {(serverInfo?.local_ips || []).map((ip) => (
                <span className="ip-chip" key={ip.address}>
                  {ip.interface}: http://{ip.address}:{port}/api/sensors/ingest
                </span>
              ))}
            </div>
          </div>

          <div className="endpoint-box">
            <div className="endpoint-label">Header API Key (<code>x-api-key</code>):</div>
            <div className="code-copy-row">
              <code>{apiKey}</code>
              <button className="btn btn-sm btn-secondary" onClick={() => copyText(apiKey, 'API Key')}>
                Salin
              </button>
            </div>
          </div>

          <div className="endpoint-box">
            <div className="endpoint-label">Contoh Payload JSON 6 Sensor dari ESP32:</div>
            <pre className="code-block">{`{
  "device_id": "WQM-001",
  "temperature": 28.4,
  "tds": 275,
  "ph": 7.25,
  "turbidity": 14.5,
  "do_mg_l": 6.80,
  "distance_cm": 40.0,
  "water_level_cm": 40.0
}`}</pre>
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <h3>🛠️ Wiring Pinout ESP32 ke Sensor</h3>
              <p>Skema koneksi standar DS18B20, Sensor TDS, dan Ultrasonik AJ-SR04M</p>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table compact">
              <thead>
                <tr>
                  <th>Sensor</th>
                  <th>Pin Sensor</th>
                  <th>Pin ESP32</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>DS18B20 (Suhu)</strong></td>
                  <td>VCC / GND / DATA</td>
                  <td>3.3V / GND / <strong>GPIO 4</strong></td>
                  <td>Tambahkan resistor pull-up 4.7kΩ antara DATA &amp; 3.3V</td>
                </tr>
                <tr>
                  <td><strong>Sensor TDS</strong></td>
                  <td>VCC / GND / AOUT</td>
                  <td>3.3V / GND / <strong>GPIO 34</strong></td>
                  <td>Pin ADC1 (aman saat WiFi ESP32 aktif)</td>
                </tr>
                <tr>
                  <td><strong>Sensor pH</strong></td>
                  <td>VCC / GND / PO (Analog)</td>
                  <td>5V (VIN) / GND / <strong>GPIO 35</strong></td>
                  <td>Pin ADC1 (aman saat WiFi aktif, gunakan pembagi tegangan jika output &gt;3.3V)</td>
                </tr>
                <tr>
                  <td><strong>Sensor Turbidity</strong></td>
                  <td>VCC / GND / AOUT</td>
                  <td>5V (VIN) / GND / <strong>GPIO 32</strong></td>
                  <td>Pin ADC1 (pakai voltage divider 1kΩ &amp; 2kΩ jika output analog 0–4.5V)</td>
                </tr>
                <tr>
                  <td><strong>Sensor DO (Oksigen)</strong></td>
                  <td>VCC / GND / AOUT</td>
                  <td>3.3V–5V / GND / <strong>GPIO 33</strong></td>
                  <td>Pin ADC1 (DFRobot Gravity Analog Dissolved Oxygen / sejenis)</td>
                </tr>
                <tr>
                  <td><strong>AJ-SR04M (Ultrasonik)</strong></td>
                  <td>VCC / GND / TRIG / ECHO</td>
                  <td>5V (VIN) / GND / <strong>GPIO 25</strong> / <strong>GPIO 26</strong></td>
                  <td>Pembagi tegangan (1kΩ &amp; 2kΩ) pada pin ECHO ke 3.3V</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="calibration-note">
            <strong>📏 Rumus 3 Ketinggian Air (30 cm, 40 cm, 50 cm):</strong>
            <br />
            Pasang sensor AJ-SR04M menghadap permukaan air pada ketinggian tetap dari dasar kolam (default <code>80 cm</code>).
            <br />
            <code>Ketinggian Air = 80 cm - Jarak Ultrasonik</code>
            <br />• Jarak <strong>50 cm</strong> → Ketinggian Air <strong>30 cm (Rendah)</strong>
            <br />• Jarak <strong>40 cm</strong> → Ketinggian Air <strong>40 cm (Normal)</strong>
            <br />• Jarak <strong>30 cm</strong> → Ketinggian Air <strong>50 cm (Tinggi/Penuh)</strong>
          </div>
        </article>
      </div>

      <article className="panel">
        <div className="panel-head">
          <div>
            <h3>💻 Kode Firmware ESP32 (Arduino IDE)</h3>
            <p>Ubah SSID WiFi, Password WiFi, dan IP Server laptop Anda lalu Upload ke ESP32</p>
          </div>
          <div className="panel-actions">
            <button className="btn btn-secondary" onClick={() => copyText(sketch, 'Kode ESP32')}>
              📋 Salin Kode
            </button>
            <a className="btn btn-primary" href="/download/monitoring_kolam_esp32.ino" download>
              ⬇ Download .ino
            </a>
          </div>
        </div>
        <pre className="code-block sketch-code">{sketch}</pre>
      </article>
    </section>
  );
}

