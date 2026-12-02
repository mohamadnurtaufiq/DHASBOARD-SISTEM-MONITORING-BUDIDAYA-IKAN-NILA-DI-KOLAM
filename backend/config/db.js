const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'aquamonitor_ta'
};

let pool = null;

const DEFAULT_SETTINGS = {
  esp32_api_key: 'AQUA-ESP32-2026',
  pond_name: 'Kolam Budidaya Utama #1',
  sensor_mount_height_cm: '80',
  temp_min: '25',
  temp_max: '32',
  tds_max: '500',
  ph_min: '6.5',
  ph_max: '8.5',
  turbidity_max: '50',
  do_min: '5.0',
  level_low_cm: '30',
  level_mid_cm: '40',
  level_high_cm: '50',
  wa_provider: 'simulasi',
  wa_api_token: '',
  wa_webhook_url: '',
  wa_alert_mode: 'once_per_incident',
  wa_notify_recovery: '1',
  wa_cooldown_minutes: '5',
  alert_on_level_low: '1',
  alert_on_level_high: '1'
};

function normalizeWhatsApp(raw) {
  if (!raw) return '';
  let digits = String(raw).replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

function classifyWaterLevel(waterLevelCm, settings) {
  const low = Number(settings.level_low_cm || 30);
  const mid = Number(settings.level_mid_cm || 40);
  const high = Number(settings.level_high_cm || 50);

  const lowToMid = (low + mid) / 2;
  const midToHigh = (mid + high) / 2;

  if (waterLevelCm < lowToMid) {
    return {
      category: '30cm',
      targetCm: low,
      label: `Rendah (${low} cm)`,
      severity: waterLevelCm <= low ? 'danger' : 'warning'
    };
  }
  if (waterLevelCm < midToHigh) {
    return {
      category: '40cm',
      targetCm: mid,
      label: `Normal (${mid} cm)`,
      severity: 'normal'
    };
  }
  return {
    category: '50cm',
    targetCm: high,
    label: `Tinggi (${high} cm)`,
    severity: waterLevelCm >= high ? 'warning' : 'normal'
  };
}

function evaluateReading({ temperature, tds, ph, turbidity, doMgL, waterLevelCm }, settings) {
  const tempMin = Number(settings.temp_min || 25);
  const tempMax = Number(settings.temp_max || 32);
  const tdsMax = Number(settings.tds_max || 500);
  const phMin = Number(settings.ph_min || 6.5);
  const phMax = Number(settings.ph_max || 8.5);
  const turbidityMax = Number(settings.turbidity_max || 50);
  const doMin = Number(settings.do_min || 5.0);
  const low = Number(settings.level_low_cm || 30);
  const high = Number(settings.level_high_cm || 50);
  const alertLow = settings.alert_on_level_low !== '0';
  const alertHigh = settings.alert_on_level_high !== '0';

  const levelInfo = classifyWaterLevel(waterLevelCm, settings);
  const alerts = [];
  let status = 'normal';

  if (temperature < tempMin) {
    alerts.push(`Suhu terlalu dingin (${temperature.toFixed(1)}°C < ${tempMin}°C)`);
    status = 'danger';
  } else if (temperature > tempMax) {
    alerts.push(`Suhu terlalu panas (${temperature.toFixed(1)}°C > ${tempMax}°C)`);
    status = 'danger';
  }

  if (tds > tdsMax) {
    alerts.push(`TDS terlalu tinggi (${Math.round(tds)} ppm > ${tdsMax} ppm)`);
    status = 'danger';
  } else if (tds > tdsMax * 0.85 && status === 'normal') {
    status = 'warning';
  }

  if (ph !== null && ph !== undefined && !Number.isNaN(Number(ph))) {
    const phVal = Number(ph);
    if (phVal < phMin) {
      alerts.push(`pH air terlalu asam (${phVal.toFixed(2)} < ${phMin})`);
      status = 'danger';
    } else if (phVal > phMax) {
      alerts.push(`pH air terlalu basa (${phVal.toFixed(2)} > ${phMax})`);
      status = 'danger';
    }
  }

  if (turbidity !== null && turbidity !== undefined && !Number.isNaN(Number(turbidity))) {
    const turbVal = Number(turbidity);
    if (turbVal > turbidityMax) {
      alerts.push(`Air terlalu keruh / Turbidity tinggi (${turbVal.toFixed(1)} NTU > ${turbidityMax} NTU)`);
      status = 'danger';
    } else if (turbVal > turbidityMax * 0.8 && status === 'normal') {
      status = 'warning';
    }
  }

  if (doMgL !== null && doMgL !== undefined && !Number.isNaN(Number(doMgL))) {
    const doVal = Number(doMgL);
    if (doVal < doMin) {
      alerts.push(`Oksigen terlarut (DO) terlalu rendah (${doVal.toFixed(2)} mg/L < ${doMin} mg/L)`);
      status = 'danger';
    } else if (doVal < doMin + 0.8 && status === 'normal') {
      status = 'warning';
    }
  }

  if (waterLevelCm <= low + 1 && alertLow) {
    alerts.push(`Ketinggian air surut di level ${low} cm (terukur ${waterLevelCm.toFixed(1)} cm)`);
    status = 'danger';
  } else if (waterLevelCm >= high - 1 && alertHigh) {
    alerts.push(`Ketinggian air penuh/tinggi di level ${high} cm (terukur ${waterLevelCm.toFixed(1)} cm)`);
    if (status === 'normal') status = 'warning';
  }

  return {
    levelInfo,
    status,
    alerts,
    notes: alerts.length > 0 ? alerts.join('; ') : 'Semua 6 parameter sensor kolam dalam kondisi optimal'
  };
}

function getPool() {
  if (!pool) {
    throw new Error('Koneksi MySQL belum diinisialisasi. Pastikan XAMPP/Laragon MySQL aktif.');
  }
  return pool;
}

async function getAllSettings() {
  const [rows] = await getPool().query('SELECT setting_key, setting_value FROM settings');
  const obj = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    obj[row.setting_key] = row.setting_value;
  }
  return obj;
}

async function updateSettings(updates) {
  const p = getPool();
  for (const [key, value] of Object.entries(updates)) {
    if (key in DEFAULT_SETTINGS && value !== undefined && value !== null) {
      await p.query(
        'INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
        [key, String(value)]
      );
    }
  }
  return getAllSettings();
}

async function initDatabase() {
  // 1. Connect without database first so we can auto-create aquamonitor_ta in phpMyAdmin
  const bootstrapConn = await mysql.createConnection({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password
  });

  await bootstrapConn.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB_CONFIG.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await bootstrapConn.end();

  // 2. Create connection pool to aquamonitor_ta
  pool = mysql.createPool({
    host: DB_CONFIG.host,
    port: DB_CONFIG.port,
    user: DB_CONFIG.user,
    password: DB_CONFIG.password,
    database: DB_CONFIG.database,
    waitForConnections: true,
    connectionLimit: 10,
    dateStrings: true
  });

  // 3. Create tables automatically (matches database/aquamonitor_ta.sql)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(120) NOT NULL,
      password VARCHAR(255) NOT NULL COMMENT 'Password terenkripsi (bcrypt)',
      role ENUM('admin', 'user') NOT NULL DEFAULT 'user',
      whatsapp_number VARCHAR(20) DEFAULT NULL COMMENT 'Format 628xxx (wajib untuk role admin)',
      wa_alerts_enabled TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_users_email (email),
      KEY idx_users_role (role)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sensor_readings (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      device_id VARCHAR(50) NOT NULL DEFAULT 'WQM-001',
      temperature DECIMAL(5,2) NOT NULL,
      tds DECIMAL(7,1) NOT NULL,
      ph DECIMAL(4,2) DEFAULT NULL,
      turbidity DECIMAL(7,1) DEFAULT NULL,
      do_mg_l DECIMAL(5,2) DEFAULT NULL,
      distance_cm DECIMAL(6,1) NOT NULL,
      water_level_cm DECIMAL(6,1) NOT NULL,
      level_category ENUM('30cm', '40cm', '50cm') NOT NULL DEFAULT '40cm',
      level_label VARCHAR(50) NOT NULL DEFAULT 'Normal (40 cm)',
      status ENUM('normal', 'warning', 'danger') NOT NULL DEFAULT 'normal',
      notes TEXT DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_sensor_created_at (created_at),
      KEY idx_sensor_device (device_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Auto-migrasi kolom ph, turbidity, do_mg_l untuk database MySQL yang sudah ada sebelumnya
  const [existingCols] = await pool.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'sensor_readings'`,
    [DB_CONFIG.database]
  );
  const colSet = new Set(existingCols.map((c) => c.COLUMN_NAME));
  if (!colSet.has('ph')) {
    await pool.query("ALTER TABLE sensor_readings ADD COLUMN ph DECIMAL(4,2) DEFAULT NULL COMMENT 'pH air (0-14)' AFTER tds");
  }
  if (!colSet.has('turbidity')) {
    await pool.query("ALTER TABLE sensor_readings ADD COLUMN turbidity DECIMAL(7,1) DEFAULT NULL COMMENT 'Kekeruhan air (NTU)' AFTER ph");
  }
  if (!colSet.has('do_mg_l')) {
    await pool.query("ALTER TABLE sensor_readings ADD COLUMN do_mg_l DECIMAL(5,2) DEFAULT NULL COMMENT 'Dissolved Oxygen (mg/L)' AFTER turbidity");
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS wa_notifications (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id INT UNSIGNED DEFAULT NULL,
      recipient_name VARCHAR(100) NOT NULL,
      recipient_phone VARCHAR(25) NOT NULL,
      alert_type VARCHAR(100) NOT NULL,
      message TEXT NOT NULL,
      provider VARCHAR(30) NOT NULL DEFAULT 'simulasi',
      delivery_status ENUM('sent', 'simulated', 'failed') NOT NULL DEFAULT 'simulated',
      provider_response TEXT DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_wa_created_at (created_at),
      CONSTRAINT fk_wa_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      setting_key VARCHAR(64) NOT NULL,
      setting_value TEXT NOT NULL,
      PRIMARY KEY (setting_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await pool.query('INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)', [k, v]);
  }

  // 4. Seed demo users if table is empty
  const [[{ cnt: userCount }]] = await pool.query('SELECT COUNT(*) AS cnt FROM users');
  if (userCount === 0) {
    const adminHash = await bcrypt.hash('admin123', 10);
    const userHash = await bcrypt.hash('user123', 10);
    await pool.query(
      'INSERT INTO users (name, email, password, role, whatsapp_number, wa_alerts_enabled) VALUES (?, ?, ?, ?, ?, ?)',
      ['Admin Kolam Utama', 'admin@kolam.id', adminHash, 'admin', '6281234567890', 1]
    );
    await pool.query(
      'INSERT INTO users (name, email, password, role, whatsapp_number, wa_alerts_enabled) VALUES (?, ?, ?, ?, ?, ?)',
      ['Operator Kolam', 'user@kolam.id', userHash, 'user', null, 0]
    );
  }

  // 5. Seed initial sensor readings if empty
  const [[{ cnt: readingCount }]] = await pool.query('SELECT COUNT(*) AS cnt FROM sensor_readings');
  if (readingCount === 0) {
    const settings = await getAllSettings();
    const mountHeight = Number(settings.sensor_mount_height_cm || 80);
    const samples = [
      { minsAgo: 55, temp: 27.4, tds: 245, ph: 7.2, turb: 14.5, doVal: 6.8, level: 40.0 },
      { minsAgo: 50, temp: 27.8, tds: 252, ph: 7.3, turb: 15.2, doVal: 6.7, level: 39.5 },
      { minsAgo: 45, temp: 28.1, tds: 260, ph: 7.1, turb: 17.0, doVal: 6.5, level: 36.2 },
      { minsAgo: 40, temp: 28.5, tds: 288, ph: 6.9, turb: 22.4, doVal: 6.1, level: 30.0 },
      { minsAgo: 35, temp: 28.9, tds: 310, ph: 6.8, turb: 24.8, doVal: 5.9, level: 30.5 },
      { minsAgo: 30, temp: 29.2, tds: 335, ph: 7.0, turb: 21.0, doVal: 6.0, level: 38.8 },
      { minsAgo: 25, temp: 28.7, tds: 305, ph: 7.2, turb: 18.6, doVal: 6.3, level: 40.2 },
      { minsAgo: 20, temp: 28.4, tds: 290, ph: 7.3, turb: 16.5, doVal: 6.5, level: 44.5 },
      { minsAgo: 15, temp: 28.2, tds: 278, ph: 7.4, turb: 15.0, doVal: 6.6, level: 50.0 },
      { minsAgo: 10, temp: 28.0, tds: 270, ph: 7.3, turb: 14.2, doVal: 6.7, level: 46.0 },
      { minsAgo: 5,  temp: 27.9, tds: 265, ph: 7.2, turb: 13.8, doVal: 6.8, level: 40.4 },
      { minsAgo: 1,  temp: 28.1, tds: 268, ph: 7.25, turb: 14.0, doVal: 6.75, level: 40.1 }
    ];

    for (const p of samples) {
      const distance = Number((mountHeight - p.level).toFixed(1));
      const ev = evaluateReading(
        { temperature: p.temp, tds: p.tds, ph: p.ph, turbidity: p.turb, doMgL: p.doVal, waterLevelCm: p.level },
        settings
      );
      await pool.query(
        `INSERT INTO sensor_readings
          (device_id, temperature, tds, ph, turbidity, do_mg_l, distance_cm, water_level_cm, level_category, level_label, status, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE))`,
        ['WQM-001', p.temp, p.tds, p.ph, p.turb, p.doVal, distance, p.level, ev.levelInfo.category, ev.levelInfo.label, ev.status, ev.notes, p.minsAgo]
      );
    }
  }

  // 6. Seed initial WA log if empty
  const [[{ cnt: waCount }]] = await pool.query('SELECT COUNT(*) AS cnt FROM wa_notifications');
  if (waCount === 0) {
    const [[firstAdmin]] = await pool.query("SELECT id, name, whatsapp_number FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1");
    if (firstAdmin && firstAdmin.whatsapp_number) {
      await pool.query(
        `INSERT INTO wa_notifications
          (user_id, recipient_name, recipient_phone, alert_type, message, provider, delivery_status, provider_response, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 40 MINUTE))`,
        [
          firstAdmin.id,
          firstAdmin.name,
          firstAdmin.whatsapp_number,
          'Ketinggian Air 30 cm',
          '[AQUAMONITOR KOLAM] Peringatan!\nPerangkat: ESP32-KOLAM-01\n• Ketinggian air surut di level 30 cm (terukur 30.0 cm)\nSuhu: 28.5°C | TDS: 288 ppm | Air: 30.0 cm (Rendah 30 cm)\nSegera cek pompa pengisian air kolam.',
          'simulasi',
          'simulated',
          'Mode simulasi aktif (isi API Token Fonnte/CallMeBot di Pengaturan untuk kirim WA nyata)'
        ]
      );
    }
  }

  return pool;
}

module.exports = {
  DB_CONFIG,
  initDatabase,
  getPool,
  normalizeWhatsApp,
  getAllSettings,
  updateSettings,
  classifyWaterLevel,
  evaluateReading
};

