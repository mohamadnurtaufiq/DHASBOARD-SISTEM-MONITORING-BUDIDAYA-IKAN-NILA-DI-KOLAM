const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const fs = require('node:fs');
const os = require('node:os');

const { DB_CONFIG, initDatabase } = require('./config/db');
const { requireAuth } = require('./middleware/auth');
const { addClient, removeClient } = require('./services/sse');
const { autoResumeIfSessionExists } = require('./services/waBot');

const authRoutes = require('./routes/auth');
const sensorRoutes = require('./routes/sensors');
const notificationRoutes = require('./routes/notifications');
const settingsRoutes = require('./routes/settings');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'AquaMonitor TA (React + Express + MySQL phpMyAdmin)',
    database: DB_CONFIG.database,
    time: new Date().toISOString()
  });
});

// SSE Real-time stream
app.get('/api/stream', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, user: req.user.name })}\n\n`);

  addClient(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      removeClient(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    removeClient(res);
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/sensors', sensorRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/settings', settingsRoutes);

// Download ESP32 sketch
app.get('/download/monitoring_kolam_esp32.ino', (req, res) => {
  const sketchPath = path.join(__dirname, '..', 'esp32_firmware', 'monitoring_kolam_esp32.ino');
  if (!fs.existsSync(sketchPath)) {
    return res.status(404).send('Firmware tidak ditemukan');
  }
  res.download(sketchPath, 'monitoring_kolam_esp32.ino');
});

// Serve built React frontend if dist exists (single-port production mode)
const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

function getLocalIPv4() {
  const nets = os.networkInterfaces();
  const list = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        list.push({ interface: name, address: net.address });
      }
    }
  }
  return list;
}

async function start() {
  try {
    await initDatabase();
    autoResumeIfSessionExists();
    app.listen(PORT, '0.0.0.0', () => {
      const ips = getLocalIPv4();
      console.log('===================================================================');
      console.log('  AquaMonitor TA — React + Express + MySQL (phpMyAdmin) + ESP32');
      console.log('===================================================================');
      console.log(`  MySQL Database  : ${DB_CONFIG.database} @ ${DB_CONFIG.host}:${DB_CONFIG.port} (TERHUBUNG)`);
      console.log(`  phpMyAdmin      : http://localhost/phpmyadmin`);
      console.log(`  Backend / Web   : http://localhost:${PORT}`);
      for (const ip of ips) {
        console.log(`  Endpoint ESP32  : http://${ip.address}:${PORT}/api/sensors/ingest (${ip.interface})`);
      }
      console.log('  Akun Demo Admin : admin@kolam.id / admin123 (WA: 6281234567890)');
      console.log('  Akun Demo User  : user@kolam.id  / user123');
      console.log('===================================================================');
    });
  } catch (err) {
    console.error('===================================================================');
    console.error('  [GAGAL KONEKSI MYSQL / phpMyAdmin]');
    console.error(`  Detail: ${err.message}`);
    console.error('  Pastikan XAMPP / Laragon sudah dibuka dan layanan MySQL berstatus RUNNING!');
    console.error('  Cek juga konfigurasi di file backend/.env (default XAMPP: root / password kosong).');
    console.error('===================================================================');
    process.exit(1);
  }
}

start();

