const { getPool, getAllSettings } = require('../config/db');
const { sendDirectMessage, getBotStatus } = require('./waBot');

// Cooldown tracker (untuk mode 'cooldown')
const lastAlertSentMap = new Map();

// State tracker untuk mode 'once_per_incident' (Kirim 1x per Kejadian — Anti-Spam!)
// Key: deviceId -> Set<string> kategori peringatan yang sedang aktif
const activeIncidentsMap = new Map();

function formatIndonesianTime(date = new Date()) {
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

function getAlertCategory(alertText) {
  return String(alertText || '').split('(')[0].trim();
}

function resetIncidentState(deviceId = null) {
  if (deviceId) {
    activeIncidentsMap.delete(deviceId);
  } else {
    activeIncidentsMap.clear();
  }
  lastAlertSentMap.clear();
}

function getActiveIncidentsSummary() {
  const summary = {};
  for (const [dev, set] of activeIncidentsMap.entries()) {
    summary[dev] = Array.from(set);
  }
  return summary;
}

async function sendViaProvider(phone, message, settings) {
  const provider = settings.wa_provider || 'simulasi';
  const token = (settings.wa_api_token || '').trim();
  const webhookUrl = (settings.wa_webhook_url || '').trim();

  // 1. Bot WA QR Internal (Baileys — 100% gratis, tanpa pihak ketiga)
  if (provider === 'bot_internal') {
    const bot = getBotStatus();
    if (bot.status === 'connected') {
      return sendDirectMessage(phone, message);
    }
    return {
      provider: 'bot_internal',
      delivery_status: 'simulated',
      provider_response: 'Bot WA QR Internal belum terhubung. Scan QR di menu Notifikasi WA untuk pengiriman otomatis.'
    };
  }

  // 2. Fonnte API
  if (provider === 'fonnte' && token) {
    try {
      const form = new URLSearchParams();
      form.append('target', phone);
      form.append('message', message);
      form.append('countryCode', '62');

      const resp = await fetch('https://api.fonnte.com/send', {
        method: 'POST',
        headers: { Authorization: token },
        body: form
      });
      const text = await resp.text();
      return {
        provider: 'fonnte',
        delivery_status: resp.ok ? 'sent' : 'failed',
        provider_response: text.slice(0, 300)
      };
    } catch (err) {
      return {
        provider: 'fonnte',
        delivery_status: 'failed',
        provider_response: `Error koneksi Fonnte: ${err.message}`
      };
    }
  }

  // 3. CallMeBot API
  if (provider === 'callmebot' && token) {
    try {
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(token)}`;
      const resp = await fetch(url);
      const text = await resp.text();
      return {
        provider: 'callmebot',
        delivery_status: resp.ok ? 'sent' : 'failed',
        provider_response: text.slice(0, 300)
      };
    } catch (err) {
      return {
        provider: 'callmebot',
        delivery_status: 'failed',
        provider_response: `Error koneksi CallMeBot: ${err.message}`
      };
    }
  }

  // 4. Custom Webhook
  if (provider === 'webhook' && webhookUrl) {
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, message, token: token || undefined, timestamp: new Date().toISOString() })
      });
      const text = await resp.text();
      return {
        provider: 'webhook',
        delivery_status: resp.ok ? 'sent' : 'failed',
        provider_response: text.slice(0, 300)
      };
    } catch (err) {
      return {
        provider: 'webhook',
        delivery_status: 'failed',
        provider_response: `Error koneksi Webhook: ${err.message}`
      };
    }
  }

  return {
    provider: 'simulasi',
    delivery_status: 'simulated',
    provider_response:
      provider === 'simulasi'
        ? 'Tercatat dalam mode simulasi. Scan QR Bot WA Internal di menu Notifikasi WA untuk pengiriman otomatis.'
        : `Token/URL provider "${provider}" belum diisi, dicatat sebagai simulasi.`
  };
}

async function getActiveAdminRecipients() {
  const [rows] = await getPool().query(
    `SELECT id, name, email, whatsapp_number
     FROM users
     WHERE role = 'admin'
       AND wa_alerts_enabled = 1
       AND whatsapp_number IS NOT NULL
       AND TRIM(whatsapp_number) != ''`
  );
  return rows;
}

async function logNotification({ user_id, recipient_name, recipient_phone, alert_type, message, provider, delivery_status, provider_response }) {
  const p = getPool();
  const [result] = await p.query(
    `INSERT INTO wa_notifications
      (user_id, recipient_name, recipient_phone, alert_type, message, provider, delivery_status, provider_response)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [user_id || null, recipient_name, recipient_phone, alert_type, message, provider, delivery_status, provider_response]
  );
  const [[saved]] = await p.query('SELECT * FROM wa_notifications WHERE id = ?', [result.insertId]);
  return saved;
}

function formatSixSensorsBlock(reading) {
  const phText = reading.ph !== null && reading.ph !== undefined ? `${Number(reading.ph).toFixed(2)} pH` : '-';
  const turbText = reading.turbidity !== null && reading.turbidity !== undefined ? `${Number(reading.turbidity).toFixed(1)} NTU` : '-';
  const doText = reading.do_mg_l !== null && reading.do_mg_l !== undefined ? `${Number(reading.do_mg_l).toFixed(2)} mg/L` : '-';

  return (
    `🌡️ Suhu Air: ${Number(reading.temperature).toFixed(1)} °C\n` +
    `💧 TDS Air: ${Math.round(reading.tds)} ppm\n` +
    `🧪 pH Air: ${phText}\n` +
    `🌫️ Turbidity: ${turbText}\n` +
    `🫧 DO (Oksigen): ${doText}\n` +
    `📏 Ketinggian Air (AJ-SR04M): ${Number(reading.water_level_cm).toFixed(1)} cm [${reading.level_label}]\n` +
    `📡 Jarak Ultrasonik: ${Number(reading.distance_cm).toFixed(1)} cm`
  );
}

/**
 * Mode Anti-Spam:
 * - 'once_per_incident' (Default): Kirim 1 KALI SAJA saat kondisi baru berubah dari Normal -> Bahaya.
 *   Selama kondisi masih sama, bot diam (NOL SPAM). Reset otomatis saat kolam kembali normal
 *   (dan opsional kirim 1 pesan pemulihan).
 * - 'cooldown': Kirim ulang maksimal 1x per N menit.
 */
async function dispatchSensorAlert({ deviceId, reading, evaluation, bypassCooldown = false }) {
  const settings = await getAllSettings();
  const alertMode = settings.wa_alert_mode || 'once_per_incident';
  const notifyRecovery = settings.wa_notify_recovery !== '0';
  const pondName = settings.pond_name || 'Kolam Budidaya Ikan';

  const currentAlerts = evaluation.alerts || [];
  const currentCategories = new Set(currentAlerts.map(getAlertCategory));
  const prevCategories = activeIncidentsMap.get(deviceId) || new Set();

  // ===== KASUS 1: KONDISI KEMBALI NORMAL =====
  if (currentAlerts.length === 0) {
    if (prevCategories.size > 0) {
      activeIncidentsMap.delete(deviceId);
      if (notifyRecovery) {
        const admins = await getActiveAdminRecipients();
        if (admins.length === 0) return { notifications: [], skippedReason: '' };

        const message =
          `✅ *KONDISI ${pondName.toUpperCase()} KEMBALI NORMAL*\n` +
          `Perangkat: ${deviceId}\n` +
          `Waktu: ${formatIndonesianTime()}\n\n` +
          `Semua 6 parameter sensor sudah kembali berada dalam batas aman:\n` +
          `${formatSixSensorsBlock(reading)}`;

        const results = [];
        for (const admin of admins) {
          const delivery = await sendViaProvider(admin.whatsapp_number, message, settings);
          const saved = await logNotification({
            user_id: admin.id,
            recipient_name: admin.name,
            recipient_phone: admin.whatsapp_number,
            alert_type: 'Kondisi Kolam Kembali Normal',
            message,
            ...delivery
          });
          results.push(saved);
        }
        return { notifications: results, skippedReason: '' };
      }
    }
    return { notifications: [], skippedReason: '' };
  }

  // ===== KASUS 2: ADA PERINGATAN SENSOR =====
  let alertsToSend = currentAlerts;

  if (alertMode === 'once_per_incident') {
    // Hanya kirim kategori peringatan yang BARU terjadi (belum pernah dikirim di kejadian aktif ini)
    const newAlerts = currentAlerts.filter((a) => !prevCategories.has(getAlertCategory(a)));

    // Perbarui state kejadian aktif (hapus kategori yang sudah sembuh, pertahankan yang masih aktif)
    activeIncidentsMap.set(deviceId, currentCategories);

    if (newAlerts.length === 0) {
      return {
        notifications: [],
        skippedReason: 'Anti-spam aktif (Kirim 1x per Kejadian): peringatan kondisi ini sudah dikirim, bot tidak spam hingga kolam kembali normal.'
      };
    }
    alertsToSend = newAlerts;
  } else {
    // Mode cooldown berkala
    const cooldownMs = Math.max(1, Number(settings.wa_cooldown_minutes || 5)) * 60 * 1000;
    const alertKey = `${deviceId}:${Array.from(currentCategories).sort().join('|')}`;
    const now = Date.now();
    if (!bypassCooldown) {
      const lastSent = lastAlertSentMap.get(alertKey) || 0;
      if (now - lastSent < cooldownMs) {
        return {
          notifications: [],
          skippedReason: `Anti-spam cooldown (${settings.wa_cooldown_minutes || 5} menit) aktif.`
        };
      }
    }
    lastAlertSentMap.set(alertKey, now);
    activeIncidentsMap.set(deviceId, currentCategories);
  }

  const admins = await getActiveAdminRecipients();
  if (admins.length === 0) return { notifications: [], skippedReason: '' };

  const alertSummary = alertsToSend.map((a) => `• ${a}`).join('\n');
  const alertType = getAlertCategory(alertsToSend[0]);

  const message =
    `🚨 *PERINGATAN ${pondName.toUpperCase()}*\n` +
    `Perangkat: ${deviceId}\n` +
    `Waktu: ${formatIndonesianTime()}\n\n` +
    `*Kondisi Terdeteksi:*\n${alertSummary}\n\n` +
    `*Data 6 Sensor Terkini:*\n` +
    `${formatSixSensorsBlock(reading)}\n\n` +
    `_(Pesan ini dikirim 1x per kejadian untuk mencegah spam. Bot akan diam hingga kondisi kembali normal.)_`;

  const results = [];
  for (const admin of admins) {
    const delivery = await sendViaProvider(admin.whatsapp_number, message, settings);
    const saved = await logNotification({
      user_id: admin.id,
      recipient_name: admin.name,
      recipient_phone: admin.whatsapp_number,
      alert_type: alertType,
      message,
      ...delivery
    });
    results.push(saved);
  }

  return { notifications: results, skippedReason: '' };
}

async function sendTestWhatsApp(adminUser, latestReading) {
  const settings = await getAllSettings();
  const pondName = settings.pond_name || 'Kolam Budidaya Ikan';
  const latestText = latestReading ? formatSixSensorsBlock(latestReading) : 'Belum ada data sensor terbaru.';

  const message =
    `✅ *TES NOTIFIKASI WA — ${pondName}*\n` +
    `Halo Admin *${adminUser.name}*,\n` +
    `Nomor WhatsApp Anda (+${adminUser.whatsapp_number}) telah terhubung dengan Sistem Monitoring Budidaya Ikan ESP32 (Mode Anti-Spam: Kirim 1x per Kejadian).\n\n` +
    `*Status 6 Sensor Saat Ini:*\n${latestText}\n` +
    `Waktu: ${formatIndonesianTime()}`;

  const delivery = await sendViaProvider(adminUser.whatsapp_number, message, settings);
  const saved = await logNotification({
    user_id: adminUser.id,
    recipient_name: adminUser.name,
    recipient_phone: adminUser.whatsapp_number,
    alert_type: 'Tes Koneksi WA Admin',
    message,
    ...delivery
  });

  return {
    notification: saved,
    waMeUrl: `https://wa.me/${adminUser.whatsapp_number}?text=${encodeURIComponent(message)}`
  };
}

module.exports = {
  dispatchSensorAlert,
  sendTestWhatsApp,
  resetIncidentState,
  getActiveIncidentsSummary
};
