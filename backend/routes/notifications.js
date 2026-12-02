const express = require('express');
const { getPool } = require('../config/db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { sendTestWhatsApp, resetIncidentState, getActiveIncidentsSummary } = require('../services/whatsapp');
const { getBotStatus, connectBot, logoutBot } = require('../services/waBot');
const { broadcastEvent } = require('../services/sse');

const router = express.Router();

// GET /api/notifications (Admin only)
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const [rows] = await getPool().query('SELECT * FROM wa_notifications ORDER BY id DESC LIMIT 60');
    res.json({
      notifications: rows,
      bot: getBotStatus(),
      active_incidents: getActiveIncidentsSummary()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/notifications (Admin only — bersihkan semua log notifikasi WA)
router.delete('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    await getPool().query('DELETE FROM wa_notifications');
    res.json({ ok: true, message: 'Semua log notifikasi WhatsApp berhasil dibersihkan.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/notifications/test (Admin only)
router.post('/test', requireAuth, requireAdmin, async (req, res) => {
  try {
    if (!req.user.whatsapp_number) {
      return res.status(400).json({ error: 'Nomor WhatsApp Anda belum diisi di profil.' });
    }
    const [[latest]] = await getPool().query('SELECT * FROM sensor_readings ORDER BY id DESC LIMIT 1');
    const result = await sendTestWhatsApp(req.user, latest || null);
    broadcastEvent('notification', result.notification);
    res.json({
      ok: true,
      notification: result.notification,
      wa_me_url: result.waMeUrl
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/notifications/bot/status (Admin only)
router.get('/bot/status', requireAuth, requireAdmin, (req, res) => {
  res.json({
    bot: getBotStatus(),
    active_incidents: getActiveIncidentsSummary()
  });
});

// POST /api/notifications/bot/connect (Admin only) — Mulai Bot WA & tampilkan QR di dashboard
router.post('/bot/connect', requireAuth, requireAdmin, async (req, res) => {
  try {
    const bot = await connectBot();
    res.json({ ok: true, bot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/notifications/bot/logout (Admin only) — Putuskan sesi WA & hapus kredensial
router.post('/bot/logout', requireAuth, requireAdmin, async (req, res) => {
  try {
    const bot = await logoutBot();
    res.json({ ok: true, bot, message: 'Bot WhatsApp berhasil diputuskan.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/notifications/bot/reset-incident (Admin only) — Reset status kejadian anti-spam
router.post('/bot/reset-incident', requireAuth, requireAdmin, (req, res) => {
  resetIncidentState();
  res.json({
    ok: true,
    message: 'Status anti-spam (1x per kejadian) direset. Peringatan berikutnya akan dikirim kembali.'
  });
});

module.exports = router;
