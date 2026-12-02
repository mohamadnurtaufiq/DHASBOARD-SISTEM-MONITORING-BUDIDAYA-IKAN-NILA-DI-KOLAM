import React, { useState } from 'react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function AuthPage({ onToast }) {
  const { loginSuccess } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'reset'

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [regRole, setRegRole] = useState('admin');
  const [regWa, setRegWa] = useState('');

  // Reset password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetVerify, setResetVerify] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busy, setBusy] = useState(false);

  function switchMode(next) {
    setMode(next);
    setError('');
    setSuccessMsg('');
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword })
      });
      onToast(`Selamat datang kembali, ${res.user.name}!`, 'ok');
      loginSuccess(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          role: regRole,
          whatsapp_number: regRole === 'admin' ? regWa.trim() : ''
        })
      });
      onToast(res.message || 'Registrasi berhasil!', 'ok');
      loginSuccess(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail.trim(),
          verify_value: resetVerify.trim(),
          new_password: resetPassword
        })
      });
      setSuccessMsg(res.message);
      setLoginEmail(resetEmail.trim());
      setLoginPassword('');
      onToast('Password berhasil diperbarui!', 'ok');
      setTimeout(() => switchMode('login'), 1200);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-backdrop" />
      <div className="auth-grid">
        <section className="auth-hero">
          <div className="brand-pill">
            <span className="pulse-dot" />
            <span>React • MySQL phpMyAdmin • ESP32</span>
          </div>
          <h1>
            AquaMonitor<br />
            <span>Kolam Budidaya Pintar</span>
          </h1>
          <p className="hero-desc">
            Pantau kualitas air kolam ikan secara real-time langsung dari <strong>ESP32</strong> —
            dilengkapi pembacaan <strong>6 Sensor</strong>: <strong>Suhu</strong>, <strong>TDS</strong>,{' '}
            <strong>pH</strong>, <strong>Turbidity</strong>, <strong>DO (Oksigen)</strong>, dan{' '}
            <strong>Ultrasonik AJ-SR04M</strong> (<strong>30 cm • 40 cm • 50 cm</strong>)
            serta <strong>Notifikasi WhatsApp otomatis</strong> khusus Admin di database <strong>MySQL (phpMyAdmin)</strong>.
          </p>

          <div className="hero-feature-grid">
            <div className="hero-feature">
              <div className="hf-icon temp">🌡️</div>
              <div>
                <strong>Suhu &amp; TDS Air</strong>
                <span>DS18B20 (°C) &amp; TDS Meter (ppm)</span>
              </div>
            </div>
            <div className="hero-feature">
              <div className="hf-icon tds">🧪</div>
              <div>
                <strong>pH, Turbidity &amp; DO</strong>
                <span>Keasaman, Kekeruhan (NTU) &amp; Oksigen (mg/L)</span>
              </div>
            </div>
            <div className="hero-feature">
              <div className="hf-icon level">📏</div>
              <div>
                <strong>AJ-SR04M Ultrasonik</strong>
                <span>Deteksi 3 ketinggian: 30, 40, 50 cm</span>
              </div>
            </div>
            <div className="hero-feature">
              <div className="hf-icon wa">💬</div>
              <div>
                <strong>Notifikasi WA + phpMyAdmin</strong>
                <span>Data akun &amp; alert tersimpan di MySQL</span>
              </div>
            </div>
          </div>

          <div className="demo-hint-box">
            <strong>Akun Demo Bawaan (Tersimpan di Tabel `users` phpMyAdmin):</strong>
            <div className="demo-creds">
              <span><strong>Admin:</strong> admin@kolam.id / admin123</span>
              <span><strong>User:</strong> user@kolam.id / user123</span>
            </div>
          </div>
        </section>

        <section className="auth-card">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              className={`auth-tab ${mode !== 'register' ? 'active' : ''}`}
              onClick={() => switchMode('login')}
            >
              Masuk
            </button>
            <button
              type="button"
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => switchMode('register')}
            >
              Registrasi Akun
            </button>
          </div>

          {mode === 'login' && (
            <form className="auth-form" onSubmit={handleLogin}>
              <h2>Masuk ke Dashboard</h2>
              <p className="form-sub">Masukkan akun yang terdaftar di database MySQL.</p>

              <div className="field">
                <label htmlFor="login-email">Email</label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="contoh@kolam.id"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="login-password">Password</label>
                <div className="password-wrap">
                  <input
                    id="login-password"
                    type={showLoginPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan password Anda"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="toggle-pw-btn"
                    onClick={() => setShowLoginPw((v) => !v)}
                    title="Tampilkan/Sembunyikan password"
                  >
                    {showLoginPw ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>

              {error && <div className="form-error">{error}</div>}

              <button type="submit" disabled={busy} className="btn btn-primary btn-full">
                {busy ? 'Memproses...' : 'Masuk Dashboard'}
              </button>

              <div className="auth-links-row">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setResetEmail(loginEmail);
                    switchMode('reset');
                  }}
                >
                  Lupa password? Reset di sini
                </button>
              </div>

              <div className="auth-quick-fill">
                <span>Akun demo:</span>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    setLoginEmail('admin@kolam.id');
                    setLoginPassword('admin123');
                    setError('');
                  }}
                >
                  Isi Admin
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    setLoginEmail('user@kolam.id');
                    setLoginPassword('user123');
                    setError('');
                  }}
                >
                  Isi User
                </button>
              </div>
            </form>
          )}

          {mode === 'register' && (
            <form className="auth-form" onSubmit={handleRegister}>
              <h2>Registrasi Akun Baru</h2>
              <p className="form-sub">
                Akun yang didaftarkan langsung tersimpan di tabel <code>users</code> pada <strong>phpMyAdmin</strong>.
              </p>

              <div className="field">
                <label htmlFor="reg-name">Nama Lengkap</label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  placeholder="Contoh: Mohamad Nur Taufiq"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="reg-email">Email</label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="nama@gmail.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="reg-password">Password (min. 6 karakter)</label>
                <div className="password-wrap">
                  <input
                    id="reg-password"
                    type={showRegPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Minimal 6 karakter"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="toggle-pw-btn"
                    onClick={() => setShowRegPw((v) => !v)}
                  >
                    {showRegPw ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>

              <div className="field">
                <label>Pilih Peran Akun</label>
                <div className="role-selector">
                  <label className="role-option">
                    <input
                      type="radio"
                      name="reg-role"
                      value="admin"
                      checked={regRole === 'admin'}
                      onChange={() => setRegRole('admin')}
                    />
                    <div className="role-box">
                      <div className="role-title">🛡️ Admin Kolam</div>
                      <div className="role-desc">Kelola sistem + Terima Notifikasi WA</div>
                    </div>
                  </label>
                  <label className="role-option">
                    <input
                      type="radio"
                      name="reg-role"
                      value="user"
                      checked={regRole === 'user'}
                      onChange={() => setRegRole('user')}
                    />
                    <div className="role-box">
                      <div className="role-title">👤 User / Petambak</div>
                      <div className="role-desc">Lihat data monitoring &amp; grafik</div>
                    </div>
                  </label>
                </div>
              </div>

              {regRole === 'admin' && (
                <div className="field wa-highlight-field">
                  <label htmlFor="reg-wa">
                    Nomor WhatsApp Admin <span className="badge-required">Wajib untuk Notifikasi WA</span>
                  </label>
                  <input
                    id="reg-wa"
                    type="tel"
                    required
                    placeholder="Contoh: 081234567890 atau 6281234567890"
                    value={regWa}
                    onChange={(e) => setRegWa(e.target.value)}
                  />
                  <small className="field-hint">
                    Nomor WA ini dicantumkan di panel Admin &amp; tabel MySQL untuk menerima peringatan otomatis sensor.
                  </small>
                </div>
              )}

              {error && <div className="form-error">{error}</div>}

              <button type="submit" disabled={busy} className="btn btn-primary btn-full">
                {busy ? 'Menyimpan ke MySQL...' : 'Daftar & Masuk Dashboard'}
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form className="auth-form" onSubmit={handleReset}>
              <h2>Reset Password Akun</h2>
              <p className="form-sub">
                Verifikasi pakai <strong>Email</strong> dan <strong>Nomor WhatsApp terdaftar</strong> (Admin) atau{' '}
                <strong>Nama Lengkap</strong> (User).
              </p>

              <div className="field">
                <label htmlFor="reset-email">Email Terdaftar</label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  placeholder="nama@gmail.com"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="reset-verify">Nomor WhatsApp Admin (atau Nama Lengkap untuk User)</label>
                <input
                  id="reset-verify"
                  type="text"
                  required
                  placeholder="Contoh: 081234567890"
                  value={resetVerify}
                  onChange={(e) => setResetVerify(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="reset-password">Password Baru (min. 6 karakter)</label>
                <div className="password-wrap">
                  <input
                    id="reset-password"
                    type={showResetPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Masukkan password baru"
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="toggle-pw-btn"
                    onClick={() => setShowResetPw((v) => !v)}
                  >
                    {showResetPw ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>

              {error && <div className="form-error">{error}</div>}
              {successMsg && <div className="form-success">{successMsg}</div>}

              <button type="submit" disabled={busy} className="btn btn-primary btn-full">
                {busy ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>

              <div className="auth-links-row">
                <button type="button" className="link-btn" onClick={() => switchMode('login')}>
                  ← Kembali ke Halaman Masuk
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

