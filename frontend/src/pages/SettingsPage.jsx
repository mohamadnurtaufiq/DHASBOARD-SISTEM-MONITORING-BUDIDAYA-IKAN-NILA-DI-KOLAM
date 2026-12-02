import React, { useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

export default function SettingsPage({ user, settings, onProfileUpdated, onSettingsUpdated, onToast }) {
  const [name, setName] = useState(user?.name || '');
  const [waNumber, setWaNumber] = useState(user?.whatsapp_number || '');
  const [waEnabled, setWaEnabled] = useState(Boolean(user?.wa_alerts_enabled));

  const [form, setForm] = useState({
    pond_name: 'Kolam Budidaya Utama #1',
    temp_min: '25',
    temp_max: '32',
    tds_max: '500',
    ph_min: '6.5',
    ph_max: '8.5',
    turbidity_max: '50',
    do_min: '5.0',
    sensor_mount_height_cm: '80',
    level_low_cm: '30',
    level_mid_cm: '40',
    level_high_cm: '50',
    esp32_api_key: 'AQUA-ESP32-2026',
    wa_alert_mode: 'once_per_incident',
    wa_notify_recovery: '1',
    wa_cooldown_minutes: '5',
    wa_provider: 'bot_internal',
    wa_api_token: '',
    wa_webhook_url: ''
  });

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setWaNumber(user.whatsapp_number || '');
      setWaEnabled(Boolean(user.wa_alerts_enabled));
    }
  }, [user]);

  useEffect(() => {
    if (settings && Object.keys(settings).length) {
      setForm((prev) => ({ ...prev, ...settings }));
    }
  }, [settings]);

  async function saveProfile(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          whatsapp_number: waNumber.trim(),
          wa_alerts_enabled: waEnabled
        })
      });
      onProfileUpdated(res.user);
      onToast('Profil & Nomor WA Admin berhasil diperbarui di MySQL!', 'ok');
    } catch (err) {
      onToast(err.message, 'danger');
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form)
      });
      onSettingsUpdated(res.settings);
      onToast('Pengaturan sensor & gateway WA berhasil disimpan di MySQL!', 'ok');
    } catch (err) {
      onToast(err.message, 'danger');
    }
  }

  const updateField = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="settings-grid">
      <article className="panel">
        <div className="panel-head">
          <div>
            <h3>👤 Profil &amp; Nomor WhatsApp Admin</h3>
            <p>Perbarui nomor WA Anda untuk menerima notifikasi kolam</p>
          </div>
        </div>
        <form onSubmit={saveProfile}>
          <div className="field">
            <label>Nama Admin</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label>Nomor WhatsApp (Format 628xxx atau 08xxx)</label>
            <input type="tel" required value={waNumber} onChange={(e) => setWaNumber(e.target.value)} />
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={waEnabled} onChange={(e) => setWaEnabled(e.target.checked)} />
            <span>Aktifkan penerimaan notifikasi WhatsApp otomatis pada akun ini</span>
          </label>
          <button type="submit" className="btn btn-primary">Simpan Profil Admin</button>
        </form>
      </article>

      <article className="panel">
        <div className="panel-head">
          <div>
            <h3>🎛️ Kalibrasi Sensor &amp; Gateway WhatsApp</h3>
            <p>Atur batas suhu, TDS, tinggi pasang AJ-SR04M, dan provider WA</p>
          </div>
        </div>
        <form onSubmit={saveSettings}>
          <div className="field">
            <label>Nama Kolam</label>
            <input type="text" required value={form.pond_name} onChange={updateField('pond_name')} />
          </div>

          <div className="field-row-2">
            <div className="field">
              <label>Suhu Min (°C)</label>
              <input type="number" step="0.5" required value={form.temp_min} onChange={updateField('temp_min')} />
            </div>
            <div className="field">
              <label>Suhu Maks (°C)</label>
              <input type="number" step="0.5" required value={form.temp_max} onChange={updateField('temp_max')} />
            </div>
          </div>

          <div className="field-row-2">
            <div className="field">
              <label>Batas TDS Maks (ppm)</label>
              <input type="number" step="10" required value={form.tds_max} onChange={updateField('tds_max')} />
            </div>
            <div className="field">
              <label>Tinggi Pasang AJ-SR04M (cm)</label>
              <input type="number" step="1" required value={form.sensor_mount_height_cm} onChange={updateField('sensor_mount_height_cm')} />
            </div>
          </div>

          <div className="field-row-2">
            <div className="field">
              <label>pH Minimum</label>
              <input type="number" step="0.1" min="0" max="14" required value={form.ph_min} onChange={updateField('ph_min')} />
            </div>
            <div className="field">
              <label>pH Maksimum</label>
              <input type="number" step="0.1" min="0" max="14" required value={form.ph_max} onChange={updateField('ph_max')} />
            </div>
          </div>

          <div className="field-row-2">
            <div className="field">
              <label>Batas Turbidity Maks (NTU)</label>
              <input type="number" step="1" min="0" required value={form.turbidity_max} onChange={updateField('turbidity_max')} />
            </div>
            <div className="field">
              <label>Batas DO Minimum (mg/L)</label>
              <input type="number" step="0.1" min="0" required value={form.do_min} onChange={updateField('do_min')} />
            </div>
          </div>

          <div className="field-row-3">
            <div className="field">
              <label>Level 1 (cm)</label>
              <input type="number" required value={form.level_low_cm} onChange={updateField('level_low_cm')} />
            </div>
            <div className="field">
              <label>Level 2 (cm)</label>
              <input type="number" required value={form.level_mid_cm} onChange={updateField('level_mid_cm')} />
            </div>
            <div className="field">
              <label>Level 3 (cm)</label>
              <input type="number" required value={form.level_high_cm} onChange={updateField('level_high_cm')} />
            </div>
          </div>

          <div className="field-row-2">
            <div className="field">
              <label>API Key ESP32</label>
              <input type="text" required value={form.esp32_api_key} onChange={updateField('esp32_api_key')} />
            </div>
            <div className="field">
              <label>Mode Anti-Spam Notifikasi WA</label>
              <select value={form.wa_alert_mode || 'once_per_incident'} onChange={updateField('wa_alert_mode')}>
                <option value="once_per_incident">Kirim 1x per Kejadian (Anti-Spam — Direkomendasikan)</option>
                <option value="cooldown">Kirim Ulang Berkala (sesuai jeda menit)</option>
              </select>
            </div>
          </div>

          <div className="field-row-2">
            <div className="field">
              <label>Notifikasi Saat Kolam Kembali Normal</label>
              <select value={form.wa_notify_recovery ?? '1'} onChange={updateField('wa_notify_recovery')}>
                <option value="1">Aktif (Kirim 1x pesan ✅ Kolam Normal)</option>
                <option value="0">Nonaktif (Hanya kirim saat bahaya)</option>
              </select>
            </div>
            <div className="field">
              <label>Jeda Menit (khusus mode berkala)</label>
              <input type="number" min="1" max="60" required value={form.wa_cooldown_minutes} onChange={updateField('wa_cooldown_minutes')} />
            </div>
          </div>

          <hr className="divider" />

          <div className="field">
            <label>Provider Gateway WhatsApp</label>
            <select value={form.wa_provider} onChange={updateField('wa_provider')}>
              <option value="bot_internal">Bot WA QR Internal (Gratis, Scan QR langsung di Dashboard)</option>
              <option value="simulasi">Mode Simulasi (Tercatat di Dashboard + Link wa.me)</option>
              <option value="fonnte">Fonnte API (fonnte.com)</option>
              <option value="callmebot">CallMeBot WhatsApp API</option>
              <option value="webhook">Custom Webhook URL</option>
            </select>
          </div>

          <div className="field">
            <label>API Token Fonnte / APIKey CallMeBot</label>
            <input type="text" placeholder="Kosongkan untuk mode simulasi" value={form.wa_api_token} onChange={updateField('wa_api_token')} />
          </div>

          <div className="field">
            <label>Custom Webhook URL (Opsional)</label>
            <input type="url" placeholder="https://contoh-gateway.anda/send" value={form.wa_webhook_url} onChange={updateField('wa_webhook_url')} />
          </div>

          <button type="submit" className="btn btn-primary">Simpan Pengaturan Sistem</button>
        </form>
      </article>
    </div>
  );
}

