const fs = require('node:fs');
const path = require('node:path');
const QRCode = require('qrcode');
const pino = require('pino');
const { broadcastEvent } = require('./sse');
const { getAllSettings, updateSettings, normalizeWhatsApp } = require('../config/db');

const SESSION_DIR = path.join(__dirname, '..', 'wa_session');

let sock = null;
let isStarting = false;
let reconnectTimer = null;
let connectTimeoutTimer = null;
let manualDisconnect = false;
let retryCount = 0;

const botState = {
  status: 'disconnected', // 'disconnected' | 'connecting' | 'qr' | 'connected'
  qrDataUrl: null,
  connectedPhone: '',
  connectedName: '',
  lastError: '',
  updatedAt: new Date().toISOString()
};

function getBotStatus() {
  return { ...botState };
}

function setBotState(patch) {
  Object.assign(botState, patch, { updatedAt: new Date().toISOString() });
  broadcastEvent('wa_bot_status', getBotStatus());
}

function clearTimers() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (connectTimeoutTimer) {
    clearTimeout(connectTimeoutTimer);
    connectTimeoutTimer = null;
  }
}

function hasRegisteredSession() {
  const credsPath = path.join(SESSION_DIR, 'creds.json');
  if (!fs.existsSync(credsPath)) return false;
  try {
    const raw = JSON.parse(fs.readFileSync(credsPath, 'utf8'));
    return Boolean(raw?.registered || raw?.me?.id);
  } catch {
    return false;
  }
}

function clearSessionDir() {
  try {
    if (fs.existsSync(SESSION_DIR)) {
      fs.rmSync(SESSION_DIR, { recursive: true, force: true });
    }
  } catch (err) {
    console.error('[WA BOT] Gagal hapus folder sesi:', err.message);
  }
}

async function connectBot({ isRetry = false } = {}) {
  // Hindari panggilan ganda jika sudah terhubung atau sedang inisialisasi socket baru
  if (botState.status === 'connected' || isStarting) {
    return getBotStatus();
  }
  if (!isRetry && botState.status === 'qr' && botState.qrDataUrl) {
    return getBotStatus();
  }

  isStarting = true;
  manualDisconnect = false;
  clearTimers();

  if (!isRetry) {
    retryCount = 0;
    // Jika sesi sebelumnya belum selesai scan QR (belum registered), bersihkan agar QR fresh langsung muncul
    if (!hasRegisteredSession()) {
      clearSessionDir();
    }
  }

  // Tutup socket lama jika masih tersisa
  if (sock) {
    try {
      sock.ev.removeAllListeners?.('connection.update');
      sock.ev.removeAllListeners?.('creds.update');
      sock.end?.(undefined);
    } catch {}
    sock = null;
  }

  setBotState({
    status: 'connecting',
    qrDataUrl: null,
    lastError: isRetry ? botState.lastError : ''
  });

  try {
    if (!fs.existsSync(SESSION_DIR)) {
      fs.mkdirSync(SESSION_DIR, { recursive: true });
    }

    const baileys = await import('@whiskeysockets/baileys');
    const makeWASocket = baileys.makeWASocket || baileys.default;
    const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } = baileys;

    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

    let version;
    try {
      const latest = await Promise.race([
        fetchLatestBaileysVersion(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000))
      ]);
      version = latest?.version;
    } catch {
      version = undefined;
    }

    const currentSock = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers?.ubuntu ? Browsers.ubuntu('AquaMonitor TA') : ['AquaMonitor TA', 'Chrome', '1.0.0'],
      connectTimeoutMs: 20000,
      syncFullHistory: false,
      markOnlineOnConnect: false
    });
    sock = currentSock;
    isStarting = false;

    // Safety timeout jika 25 detik belum dapat QR maupun koneksi
    connectTimeoutTimer = setTimeout(() => {
      if (sock === currentSock && botState.status === 'connecting') {
        console.warn('[WA BOT] Timeout menunggu QR Code dari WhatsApp.');
        try {
          currentSock.end?.(undefined);
        } catch {}
        sock = null;
        setBotState({
          status: 'disconnected',
          qrDataUrl: null,
          lastError: 'Waktu tunggu habis (25 detik) saat menghubungi WhatsApp. Pastikan laptop terhubung internet lalu klik coba lagi.'
        });
      }
    }, 25000);

    currentSock.ev.on('creds.update', saveCreds);

    currentSock.ev.on('connection.update', async (update) => {
      if (sock !== currentSock) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        if (connectTimeoutTimer) {
          clearTimeout(connectTimeoutTimer);
          connectTimeoutTimer = null;
        }
        try {
          const dataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
          setBotState({
            status: 'qr',
            qrDataUrl: dataUrl,
            lastError: ''
          });
          console.log('[WA BOT] QR Code siap di-scan di Dashboard -> menu Notifikasi WA');
        } catch (qrErr) {
          setBotState({ lastError: 'Gagal membuat gambar QR: ' + qrErr.message });
        }
      }

      if (connection === 'open') {
        clearTimers();
        retryCount = 0;
        const rawId = currentSock?.user?.id || '';
        const phone = normalizeWhatsApp(rawId.split(':')[0].split('@')[0]);
        const pushName = currentSock?.user?.name || 'Bot WhatsApp Kolam';

        setBotState({
          status: 'connected',
          qrDataUrl: null,
          connectedPhone: phone,
          connectedName: pushName,
          lastError: ''
        });
        console.log(`[WA BOT] Terhubung ke WhatsApp: +${phone} (${pushName})`);

        // Otomatis aktifkan provider bot_internal jika sebelumnya masih simulasi
        try {
          const currentSettings = await getAllSettings();
          if (!currentSettings.wa_provider || currentSettings.wa_provider === 'simulasi') {
            await updateSettings({ wa_provider: 'bot_internal' });
            console.log('[WA BOT] Provider WA otomatis diaktifkan ke: bot_internal');
          }
        } catch {}
      }

      if (connection === 'close') {
        clearTimers();
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const errMsg = lastDisconnect?.error?.message || '';
        console.log(`[WA BOT] Koneksi tertutup (code=${statusCode || 'unknown'}, msg=${errMsg})`);
        sock = null;

        if (manualDisconnect) {
          setBotState({
            status: 'disconnected',
            qrDataUrl: null,
            connectedPhone: '',
            connectedName: '',
            lastError: ''
          });
          return;
        }

        const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;
        if (isLoggedOut) {
          clearSessionDir();
          setBotState({
            status: 'disconnected',
            qrDataUrl: null,
            connectedPhone: '',
            connectedName: '',
            lastError: 'Sesi WhatsApp keluar/terputus. Klik "Hubungkan Bot WA" untuk scan QR baru.'
          });
          return;
        }

        // Jika error 405/408 sebelum scan selesai, hapus sesi setengah jadi supaya dapat QR fresh
        if (!hasRegisteredSession() && (statusCode === 405 || statusCode === 408)) {
          clearSessionDir();
        }

        // Auto-reconnect (termasuk kode 515 restartRequired yang selalu terjadi sekali sesudah scan QR)
        retryCount += 1;
        if (retryCount <= 5) {
          setBotState({
            status: 'connecting',
            qrDataUrl: null,
            lastError:
              statusCode === 515
                ? 'QR berhasil di-scan! Menyelesaikan koneksi WhatsApp...'
                : `Menyambungkan ulang (${retryCount}/5)...`
          });
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectBot({ isRetry: true }).catch(() => {});
          }, 1500);
        } else {
          retryCount = 0;
          setBotState({
            status: 'disconnected',
            qrDataUrl: null,
            lastError: `Gagal terhubung ke WhatsApp (${errMsg || statusCode || 'koneksi terputus'}). Cek internet laptop lalu klik "Hubungkan Bot WA" lagi.`
          });
        }
      }
    });

    return getBotStatus();
  } catch (err) {
    isStarting = false;
    clearTimers();
    sock = null;
    setBotState({
      status: 'disconnected',
      qrDataUrl: null,
      lastError: 'Gagal menjalankan Bot WA: ' + err.message
    });
    return getBotStatus();
  }
}

async function logoutBot() {
  manualDisconnect = true;
  isStarting = false;
  clearTimers();
  try {
    if (sock) {
      await sock.logout().catch(() => {});
      sock.end?.(undefined);
    }
  } catch {}
  sock = null;
  clearSessionDir();
  setBotState({
    status: 'disconnected',
    qrDataUrl: null,
    connectedPhone: '',
    connectedName: '',
    lastError: ''
  });
  return getBotStatus();
}

async function sendDirectMessage(phone, message) {
  if (!sock || botState.status !== 'connected') {
    return {
      provider: 'bot_internal',
      delivery_status: 'failed',
      provider_response: 'Bot WA Internal belum terhubung. Silakan scan QR di menu Notifikasi WA.'
    };
  }

  try {
    const cleanPhone = normalizeWhatsApp(phone);
    if (!cleanPhone) {
      return {
        provider: 'bot_internal',
        delivery_status: 'failed',
        provider_response: 'Nomor WhatsApp tujuan tidak valid.'
      };
    }

    let targetJid = `${cleanPhone}@s.whatsapp.net`;
    try {
      const check = await sock.onWhatsApp(cleanPhone);
      if (Array.isArray(check) && check[0]?.exists && check[0]?.jid) {
        targetJid = check[0].jid;
      }
    } catch {}

    await sock.sendMessage(targetJid, { text: message });
    return {
      provider: 'bot_internal',
      delivery_status: 'sent',
      provider_response: `Terkirim langsung ke +${cleanPhone} via Bot WA Internal (+${botState.connectedPhone})`
    };
  } catch (err) {
    return {
      provider: 'bot_internal',
      delivery_status: 'failed',
      provider_response: `Gagal kirim via Bot WA Internal: ${err.message}`
    };
  }
}

async function autoResumeIfSessionExists() {
  if (hasRegisteredSession()) {
    console.log('[WA BOT] Sesi WhatsApp tersimpan ditemukan, menyambungkan otomatis...');
    connectBot({ isRetry: true }).catch((err) => console.error('[WA BOT] Auto-resume error:', err.message));
  }
}

module.exports = {
  getBotStatus,
  connectBot,
  logoutBot,
  sendDirectMessage,
  autoResumeIfSessionExists
};
