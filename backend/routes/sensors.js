const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { getPool, getAllSettings, evaluateReading } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const { broadcastEvent } = require('../services/sse');
const { dispatchSensorAlert } = require('../services/whatsapp');

const router = express.Router();

function getLocalIPv4Addresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push({ interface: name, address: net.address });
      }
    }
  }
  return ips;
}

function maskPhone(phone) {
  if (!phone) return '-';
  if (phone.length <= 6) return phone;
  return phone.slice(0, 4) + '••••' + phone.slice(-3);
}

function filterSettingsForRole(settings, isAdmin) {
  if (isAdmin) return settings;
  return {
    pond_name: settings.pond_name,
    sensor_mount_height_cm: settings.sensor_mount_height_cm,
    temp_min: settings.temp_min,
    temp_max: settings.temp_max,
    tds_max: settings.tds_max,
    ph_min: settings.ph_min,
    ph_max: settings.ph_max,
    turbidity_max: settings.turbidity_max,
    do_min: settings.do_min,
    level_low_cm: settings.level_low_cm,
    level_mid_cm: settings.level_mid_cm,
    level_high_cm: settings.level_high_cm,
    wa_provider: settings.wa_provider
  };
}

function parseOptionalNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

async function saveReadingAndNotify({
  device_id,
  temperature,
  tds,
  ph,
  turbidity,
  do_mg_l,
  distance_cm,
  water_level_cm,
  bypassCooldown = false
}) {
  const settings = await getAllSettings();
  const mountHeight = Number(settings.sensor_mount_height_cm || 80);

  const missingNotes = [];
  let tempVal = parseOptionalNumber(temperature);
  let tdsVal = parseOptionalNumber(tds);
  const phVal = parseOptionalNumber(ph);
  const turbidityVal = parseOptionalNumber(turbidity);
  const doVal = parseOptionalNumber(do_mg_l);

  if (tempVal === null) {
    tempVal = 0;
    missingNotes.push('Suhu DS18B20 belum terbaca (null)');
  }
  if (tdsVal === null) {
    tdsVal = 0;
    missingNotes.push('Sensor TDS belum terbaca (null)');
  }

  let levelVal = parseOptionalNumber(water_level_cm);
  let distVal = parseOptionalNumber(distance_cm);

  if (levelVal === null && distVal === null) {
    levelVal = 0;
    distVal = mountHeight;
    missingNotes.push('Ultrasonik AJ-SR04M belum terbaca (null)');
  } else {
    if (levelVal === null) levelVal = Math.max(0, Number((mountHeight - distVal).toFixed(1)));
    if (distVal === null) distVal = Math.max(0, Number((mountHeight - levelVal).toFixed(1)));
  }

  const evaluation = evaluateReading(
    {
      temperature: tempVal,
      tds: tdsVal,
      ph: phVal,
      turbidity: turbidityVal,
      doMgL: doVal,
      waterLevelCm: levelVal
    },
    settings
  );
  const combinedNotes = missingNotes.length > 0 ? `${missingNotes.join('; ')} | ${evaluation.notes}` : evaluation.notes;
  const deviceId = String(device_id || 'WQM-001').trim() || 'WQM-001';

  const p = getPool();
  const [result] = await p.query(
    `INSERT INTO sensor_readings
      (device_id, temperature, tds, ph, turbidity, do_mg_l, distance_cm, water_level_cm, level_category, level_label, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      deviceId,
      Number(tempVal.toFixed(2)),
      Number(tdsVal.toFixed(1)),
      phVal !== null ? Number(phVal.toFixed(2)) : null,
      turbidityVal !== null ? Number(turbidityVal.toFixed(1)) : null,
      doVal !== null ? Number(doVal.toFixed(2)) : null,
      Number(distVal.toFixed(1)),
      Number(levelVal.toFixed(1)),
      evaluation.levelInfo.category,
      evaluation.levelInfo.label,
      evaluation.status,
      combinedNotes
    ]
  );

  const [[savedReading]] = await p.query('SELECT * FROM sensor_readings WHERE id = ?', [result.insertId]);
  broadcastEvent('reading', savedReading);

  const dispatchRes = await dispatchSensorAlert({
    deviceId,
    reading: savedReading,
    evaluation,
    bypassCooldown
  });
  const sentNotifications = dispatchRes.notifications || [];

  for (const n of sentNotifications) {
    broadcastEvent('notification', n);
  }

  return {
    reading: savedReading,
    evaluation,
    notifications: sentNotifications,
    wa_skipped_reason: dispatchRes.skippedReason || ''
  };
}

// POST /api/sensors/ingest — Endpoint untuk ESP32 (header x-api-key)
router.post('/ingest', async (req, res) => {
  try {
    const settings = await getAllSettings();
    const expectedKey = (settings.esp32_api_key || '').trim();
    const providedKey = String(req.headers['x-api-key'] || req.body.api_key || '').trim();

    if (expectedKey && providedKey !== expectedKey) {
      return res.status(403).json({ error: 'API Key ESP32 tidak valid. Periksa header x-api-key.' });
    }

    const result = await saveReadingAndNotify({
      device_id: req.body.device_id || 'WQM-001',
      temperature: req.body.temperature ?? req.body.suhu,
      tds: req.body.tds,
      ph: req.body.ph ?? req.body.pH,
      turbidity: req.body.turbidity ?? req.body.kekeruhan,
      do_mg_l: req.body.do_mg_l ?? req.body.do ?? req.body.dissolved_oxygen ?? req.body.oksigen,
      distance_cm: req.body.distance_cm ?? req.body.jarak_cm,
      water_level_cm: req.body.water_level_cm ?? req.body.water_level ?? req.body.ketinggian_air
    });

    return res.status(201).json({
      ok: true,
      reading: result.reading,
      alerts_triggered: result.evaluation.alerts,
      wa_notifications_sent: result.notifications.length
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// GET /api/sensors/latest
router.get('/latest', requireAuth, async (req, res) => {
  try {
    const p = getPool();
    const isAdmin = req.user.role === 'admin';
    const [[latest]] = await p.query('SELECT * FROM sensor_readings ORDER BY id DESC LIMIT 1');
    const [[stats]] = await p.query(`
      SELECT
        COUNT(*) AS total_readings,
        ROUND(AVG(temperature), 1) AS avg_temp,
        ROUND(AVG(tds), 0) AS avg_tds,
        ROUND(AVG(ph), 2) AS avg_ph,
        ROUND(AVG(turbidity), 1) AS avg_turbidity,
        ROUND(AVG(do_mg_l), 2) AS avg_do,
        ROUND(AVG(water_level_cm), 1) AS avg_level
      FROM (SELECT * FROM sensor_readings ORDER BY id DESC LIMIT 50) AS recent
    `);

    const [adminRows] = await p.query(
      "SELECT id, name, email, whatsapp_number, wa_alerts_enabled FROM users WHERE role = 'admin' ORDER BY id ASC"
    );
    const admins = adminRows.map((a) => ({
      id: a.id,
      name: a.name,
      whatsapp_number: isAdmin ? a.whatsapp_number : maskPhone(a.whatsapp_number),
      wa_alerts_enabled: Boolean(a.wa_alerts_enabled)
    }));

    const settings = await getAllSettings();
    res.json({
      latest: latest || null,
      stats,
      admins,
      settings: filterSettingsForRole(settings, isAdmin),
      server_info: {
        port: Number(process.env.PORT || 3000),
        local_ips: getLocalIPv4Addresses()
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sensors/history
router.get('/history', requireAuth, async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 50)));
    const [rows] = await getPool().query('SELECT * FROM sensor_readings ORDER BY id DESC LIMIT ?', [limit]);
    res.json({ readings: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/sensors/export.csv
router.get('/export.csv', requireAuth, async (req, res) => {
  try {
    const [rows] = await getPool().query('SELECT * FROM sensor_readings ORDER BY id DESC LIMIT 500');
    const header = 'ID,Waktu,Perangkat,Suhu_C,TDS_ppm,pH,Turbidity_NTU,DO_mg_L,Jarak_Ultrasonik_cm,Ketinggian_Air_cm,Kategori_Level,Label_Level,Status,Catatan\n';
    const csvLines = rows.map((r) =>
      [
        r.id,
        `"${r.created_at}"`,
        `"${r.device_id}"`,
        r.temperature,
        r.tds,
        r.ph ?? '',
        r.turbidity ?? '',
        r.do_mg_l ?? '',
        r.distance_cm,
        r.water_level_cm,
        `"${r.level_category}"`,
        `"${r.level_label}"`,
        `"${r.status}"`,
        `"${String(r.notes || '').replace(/"/g, '""')}"`
      ].join(',')
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="riwayat_sensor_kolam.csv"');
    res.send(header + csvLines.join('\n'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sensors/simulate
router.post('/simulate', requireAuth, async (req, res) => {
  try {
    const result = await saveReadingAndNotify({
      device_id: req.body.device_id || 'ESP32-SIMULATOR',
      temperature: req.body.temperature ?? 28.0,
      tds: req.body.tds ?? 275,
      ph: req.body.ph ?? 7.2,
      turbidity: req.body.turbidity ?? 15.0,
      do_mg_l: req.body.do_mg_l ?? req.body.do ?? 6.5,
      water_level_cm: req.body.water_level_cm ?? 40,
      distance_cm: req.body.distance_cm,
      bypassCooldown: Boolean(req.body.force_alert)
    });
    res.status(201).json({
      ok: true,
      reading: result.reading,
      alerts_triggered: result.evaluation.alerts,
      notifications: result.notifications,
      wa_skipped_reason: result.wa_skipped_reason
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/sensors/sketch
router.get('/sketch', requireAuth, (req, res) => {
  const sketchPath = path.join(__dirname, '..', '..', 'esp32_firmware', 'monitoring_kolam_esp32.ino');
  const code = fs.existsSync(sketchPath) ? fs.readFileSync(sketchPath, 'utf8') : '// Sketch tidak ditemukan';
  res.json({ code });
});

module.exports = router;

