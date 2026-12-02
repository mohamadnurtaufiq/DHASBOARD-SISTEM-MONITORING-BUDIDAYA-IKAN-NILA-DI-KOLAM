import React, { useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

export default function WhatsAppPage({
  admins,
  settings,
  notifications,
  botStatus,
  activeIncidents,
  testWaResult,
  onTestWa,
  onReload,
  onBotStatusChange,
  onNavigate,
  onToast
}) {
  const [botBusy, setBotBusy] = useState(false);
  const [refreshingLogs, setRefreshingLogs] = useState(false);
  const [clearingLogs, setClearingLogs] = useState(false);
  const status = botStatus?.status || 'disconnected';

  // Fallback polling tiap 2 detik saat sedang menghubungkan / menunggu scan QR agar QR pasti langsung muncul
  useEffect(() => {
    if (status !== 'connecting' && status !== 'qr') return;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch('/api/notifications/bot/status');
        if (res.bot) onBotStatusChange(res.bot);
      } catch {}
    }, 2000);
    return () => clearInterval(timer);
  }, [status, onBotStatusChange]);

  async function handleConnectBot() {
    setBotBusy(true);
    try {
      const res = await apiFetch('/api/notifications/bot/connect', { method: 'POST' });
      if (res.bot) onBotStatusChange(res.bot);
      onToast('Memulai Bot WA Internal... Tunggu QR Code muncul di bawah.', 'ok');
    } catch (err) {
      onToast(err.message, 'danger');
    } finally {
      setBotBusy(false);
    }
  }

  async function handleLogoutBot() {
    setBotBusy(true);
    try {
      const res = await apiFetch('/api/notifications/bot/logout', { method: 'POST' });
      if (res.bot) onBotStatusChange(res.bot);
      onToast(res.message || 'Bot WA berhasil diputuskan.', 'ok');
    } catch (err) {
      onToast(err.message, 'danger');
    } finally {
      setBotBusy(false);
    }
  }

  async function handleResetIncidents() {
    try {
      const res = await apiFetch('/api/notifications/bot/reset-incident', { method: 'POST' });
      onToast(res.message, 'ok');
      await onReload();
    } catch (err) {
      onToast(err.message, 'danger');
    }
  }

  async function handleRefreshLogs() {
    setRefreshingLogs(true);
    try {
      await onReload();
      onToast('Log notifikasi WhatsApp berhasil disegarkan dari MySQL.', 'ok');
    } catch (err) {
      onToast(err.message, 'danger');
    } finally {
      setRefreshingLogs(false);
    }
  }

  async function handleClearLogs() {
    if (!window.confirm('Yakin ingin menghapus seluruh riwayat log notifikasi WhatsApp di database?')) return;
    setClearingLogs(true);
    try {
      const res = await apiFetch('/api/notifications', { method: 'DELETE' });
      await onReload();
      onToast(res.message || 'Log notifikasi WA berhasil dibersihkan.', 'ok');
    } catch (err) {
      onToast(err.message, 'danger');
    } finally {
      setClearingLogs(false);
    }
  }

  const incidentEntries = Object.entries(activeIncidents || {}).filter(([, list]) => list.length > 0);
  const alertModeLabel =
    (settings?.wa_alert_mode || 'once_per_incident') === 'once_per_incident'
      ? 'Kirim 1x per Kejadian (Anti-Spam)'
      : `Berkala setiap ${settings?.wa_cooldown_minutes || 5} menit`;

  const providerLabelMap = {
    bot_internal: 'BOT WA QR INTERNAL',
    fonnte: 'FONNTE API',
    callmebot: 'CALLMEBOT',
    webhook: 'CUSTOM WEBHOOK',
    simulasi: 'SIMULASI'
  };
  const providerLabel = providerLabelMap[settings?.wa_provider || 'simulasi'] || 'SIMULASI';

  return (
    <section>
      {/* PANEL BOT WA QR INTERNAL */}
      <article className="panel wa-bot-panel">
        <div className="panel-head">
          <div>
            <h3>🤖 Bot WhatsApp Internal (Scan QR Langsung di Dashboard)</h3>
            <p>100% gratis tanpa Fonnte • Otomatis mengirim 1x per kejadian ke semua Admin terdaftar (Anti-Spam)</p>
          </div>
          <span className={`badge ${status === 'connected' ? 'normal' : status === 'qr' || status === 'connecting' ? 'warning' : 'danger'}`}>
            {status === 'connected'
              ? `🟢 Terhubung (+${botStatus.connectedPhone})`
              : status === 'qr'
                ? '📷 Menunggu Scan QR'
                : status === 'connecting'
                  ? '⏳ Menghubungkan...'
                  : '⚪ Belum Terhubung'}
          </span>
        </div>

        <div className="wa-bot-grid">
          <div className="wa-bot-qr-area">
            {status === 'connected' ? (
              <div className="bot-connected-box">
                <div className="bot-connected-icon">✅</div>
                <strong>WhatsApp Bot Aktif &amp; Siap Mengirim Otomatis!</strong>
                <div className="bot-connected-meta">
                  Nomor Pengirim: <code>+{botStatus.connectedPhone}</code> ({botStatus.connectedName || 'WhatsApp'})
                </div>
                <p>
                  Sesi login tersimpan otomatis. Setiap sensor keluar batas aman, bot akan mengirim pesan <strong>1 kali saja</strong> dan
                  diam sampai kondisi kolam kembali normal.
                </p>
                <div className="bot-actions-row">
                  <button className="btn btn-wa" onClick={onTestWa}>
                    💬 Kirim Tes WA Sekarang
                  </button>
                  <button className="btn btn-danger-outline" disabled={botBusy} onClick={handleLogoutBot}>
                    🔌 Putuskan / Ganti Nomor
                  </button>
                </div>
              </div>
            ) : status === 'qr' && botStatus?.qrDataUrl ? (
              <div className="bot-qr-box">
                <img src={botStatus.qrDataUrl} alt="QR Code WhatsApp Bot" className="bot-qr-img" />
                <div className="bot-qr-steps">
                  <strong>Cara Scan QR di HP Anda:</strong>
                  <ol>
                    <li>Buka aplikasi <strong>WhatsApp</strong> di HP Anda</li>
                    <li>Ketuk ikon titik tiga (⋮) → pilih <strong>Perangkat Tertaut</strong></li>
                    <li>Ketuk <strong>Tautkan Perangkat</strong> lalu arahkan kamera ke QR di samping</li>
                  </ol>
                  <small>QR otomatis diperbarui bila kedaluwarsa. Setelah terhubung, provider WA otomatis aktif.</small>
                </div>
              </div>
            ) : (
              <div className="bot-idle-box">
                <p>
                  {status === 'connecting'
                    ? 'Sedang membuat koneksi ke WhatsApp & menyiapkan QR Code... Mohon tunggu beberapa detik.'
                    : 'Hubungkan WhatsApp Anda sekali saja lewat QR Code agar sistem dapat mengirim peringatan 6 sensor secara 100% otomatis.'}
                </p>
                {botStatus?.lastError && <div className="form-error" style={{ marginTop: 10 }}>{botStatus.lastError}</div>}
                <div className="bot-actions-row" style={{ marginTop: 12 }}>
                  <button className="btn btn-wa" disabled={botBusy || status === 'connecting'} onClick={handleConnectBot}>
                    {status === 'connecting' ? '⏳ Memuat QR Code...' : '📱 Hubungkan Bot WA (Tampilkan QR)'}
                  </button>
                  {status === 'connecting' && (
                    <button className="btn btn-secondary" onClick={handleLogoutBot}>
                      Batalkan
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="wa-antispam-box">
            <h4>🛡️ Proteksi Anti-Spam (Aman untuk Nomor WA)</h4>
            <div className="gateway-summary">
              <div className="gw-row">
                <span>Provider Aktif</span>
                <strong>{providerLabel}</strong>
              </div>
              <div className="gw-row">
                <span>Mode Pengiriman</span>
                <strong>{alertModeLabel}</strong>
              </div>
              <div className="gw-row">
                <span>Pesan Pemulihan Normal</span>
                <strong>{settings?.wa_notify_recovery !== '0' ? 'Aktif (✅)' : 'Nonaktif'}</strong>
              </div>
              <div className="gw-row">
                <span>Total Admin Penerima</span>
                <strong>{admins.filter((a) => a.wa_alerts_enabled).length} Nomor WA</strong>
              </div>
            </div>

            {incidentEntries.length > 0 && (
              <div className="active-incident-note">
                <strong>Kejadian Aktif (Sudah Dikirim 1x — Tidak Spam):</strong>
                <ul>
                  {incidentEntries.map(([dev, list]) => (
                    <li key={dev}>
                      <code>{dev}</code>: {list.join(', ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="bot-actions-row" style={{ marginTop: 12 }}>
              <button className="btn btn-sm btn-secondary" onClick={handleResetIncidents}>
                ↻ Reset Status 1x Kejadian
              </button>
              <button className="btn btn-sm btn-secondary" onClick={() => onNavigate('settings')}>
                ⚙️ Atur Mode &amp; Batas →
              </button>
            </div>
          </div>
        </div>
      </article>

      {/* DAFTAR ADMIN & HASIL TES */}
      <article className="panel">
        <div className="panel-head">
          <div>
            <h3>💬 Nomor WhatsApp Admin Penerima Notifikasi</h3>
            <p>Semua Admin dengan status aktif di tabel MySQL `users` akan menerima peringatan otomatis</p>
          </div>
          <button className="btn btn-wa" onClick={onTestWa}>
            Kirim Tes WA ke Nomor Saya
          </button>
        </div>

        <div className="admin-wa-list">
          {admins.map((a) => (
            <div className="admin-wa-card" key={a.id}>
              <div>
                <strong>🛡️ {a.name}</strong>
                <div className="admin-wa-phone">💬 +{a.whatsapp_number || '-'}</div>
              </div>
              <span className={`badge ${a.wa_alerts_enabled ? 'normal' : 'warning'}`}>
                {a.wa_alerts_enabled ? 'Notifikasi WA Aktif' : 'Dijeda'}
              </span>
            </div>
          ))}
        </div>

        {testWaResult && (
          <div className="wa-test-result">
            <strong>
              {testWaResult.notification.delivery_status === 'sent'
                ? '✅ Pesan Tes BERHASIL Terkirim Langsung ke WhatsApp!'
                : `ℹ️ Tes WA Tercatat (${String(testWaResult.notification.delivery_status).toUpperCase()})`}
            </strong>
            <br />
            Nomor Tujuan: <strong>+{testWaResult.notification.recipient_phone}</strong>
            <br />
            <small>{testWaResult.notification.provider_response}</small>
            {testWaResult.notification.delivery_status !== 'sent' && (
              <>
                <br />
                <a href={testWaResult.wa_me_url} target="_blank" rel="noopener noreferrer">
                  📲 Atau klik di sini untuk buka manual via WhatsApp Web/App ↗
                </a>
              </>
            )}
          </div>
        )}
      </article>

      {/* LOG RIWAYAT NOTIFIKASI */}
      <article className="panel">
        <div className="panel-head">
          <div>
            <h3>📜 Log Riwayat Notifikasi WhatsApp (MySQL `wa_notifications`)</h3>
            <p>Riwayat semua pesan peringatan &amp; pemulihan yang dikirim ke nomor WA Admin ({notifications.length} log)</p>
          </div>
          <div className="panel-actions">
            <button type="button" className="btn btn-secondary" disabled={refreshingLogs} onClick={handleRefreshLogs}>
              {refreshingLogs ? '⏳ Menyegarkan...' : '↻ Segarkan Log'}
            </button>
            {notifications.length > 0 && (
              <button type="button" className="btn btn-danger-outline" disabled={clearingLogs} onClick={handleClearLogs}>
                {clearingLogs ? '⏳ Menghapus...' : '🗑️ Bersihkan Log'}
              </button>
            )}
          </div>
        </div>

        <div className="wa-log-list">
          {notifications.length === 0 ? (
            <p style={{ color: '#64748b', fontSize: '0.88rem' }}>Belum ada notifikasi WhatsApp tercatat.</p>
          ) : (
            notifications.map((n) => {
              const waLink = `https://wa.me/${encodeURIComponent(n.recipient_phone)}?text=${encodeURIComponent(n.message)}`;
              return (
                <div className="wa-log-item" key={n.id}>
                  <div className="wa-log-head">
                    <div>
                      <strong>{n.alert_type}</strong>
                      <span style={{ color: '#15803d', fontWeight: 700, marginLeft: 8 }}>
                        → {n.recipient_name} (+{n.recipient_phone})
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className={`badge ${n.delivery_status}`}>
                        {n.delivery_status === 'sent' ? 'Terkirim WA' : n.delivery_status === 'simulated' ? 'Simulasi' : 'Gagal'}
                      </span>
                      <a className="btn btn-sm btn-secondary" href={waLink} target="_blank" rel="noopener noreferrer">
                        Buka di WA ↗
                      </a>
                    </div>
                  </div>
                  <div className="wa-log-msg">{n.message}</div>
                  <div className="wa-log-foot">
                    <span>
                      Waktu: {n.created_at} • Provider: {n.provider}
                    </span>
                    <span>{n.provider_response}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </article>
    </section>
  );
}
