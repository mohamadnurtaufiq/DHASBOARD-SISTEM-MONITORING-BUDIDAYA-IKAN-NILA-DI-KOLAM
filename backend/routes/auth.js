const express = require('express');
const bcrypt = require('bcryptjs');
const { getPool, normalizeWhatsApp } = require('../config/db');
const { signUserToken, sanitizeUser, requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const role = req.body.role === 'admin' ? 'admin' : 'user';
    const waRaw = String(req.body.whatsapp_number || '').trim();
    const waNormalized = normalizeWhatsApp(waRaw);

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
    }
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Format email tidak valid.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password minimal 6 karakter.' });
    }
    if (role === 'admin' && (!waNormalized || waNormalized.length < 10 || waNormalized.length > 15)) {
      return res.status(400).json({
        error: 'Admin wajib mencantumkan nomor WhatsApp aktif yang valid (contoh: 081234567890 atau 6281234567890).'
      });
    }

    const p = getPool();
    const [[existing]] = await p.query('SELECT id FROM users WHERE LOWER(TRIM(email)) = ?', [email]);
    if (existing) {
      return res.status(409).json({ error: 'Email sudah terdaftar di database. Silakan masuk atau gunakan email lain.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await p.query(
      `INSERT INTO users (name, email, password, role, whatsapp_number, wa_alerts_enabled)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, email, passwordHash, role, role === 'admin' ? waNormalized : waNormalized || null, role === 'admin' ? 1 : 0]
    );

    const [[user]] = await p.query(
      'SELECT id, name, email, role, whatsapp_number, wa_alerts_enabled, created_at FROM users WHERE id = ?',
      [result.insertId]
    );

    const token = signUserToken(user);
    return res.status(201).json({
      message:
        role === 'admin'
          ? `Registrasi Admin berhasil & tersimpan di MySQL! Nomor WA +${waNormalized} aktif menerima notifikasi.`
          : 'Registrasi akun User berhasil & tersimpan di MySQL!',
      token,
      user: sanitizeUser(user)
    });
  } catch (err) {
    console.error('[REGISTER ERROR]', err);
    return res.status(500).json({ error: 'Gagal mendaftarkan akun: ' + err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const [[user]] = await getPool().query('SELECT * FROM users WHERE LOWER(TRIM(email)) = ?', [email]);
    if (!user) {
      return res.status(401).json({ error: 'Email belum terdaftar. Silakan klik tab "Registrasi Akun" terlebih dahulu.' });
    }

    const valid =
      (await bcrypt.compare(password, user.password)) ||
      (password !== password.trim() && (await bcrypt.compare(password.trim(), user.password)));

    if (!valid) {
      return res.status(401).json({
        error: 'Password salah. Cek ketikan dengan ikon mata (👁️) atau klik "Lupa password? Reset di sini".'
      });
    }

    const token = signUserToken(user);
    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('[LOGIN ERROR]', err);
    return res.status(500).json({ error: 'Gagal memproses login: ' + err.message });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const verifyInput = String(req.body.verify_value || '').trim();
    const newPassword = String(req.body.new_password || '');

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Masukkan email akun yang terdaftar.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    }

    const p = getPool();
    const [[user]] = await p.query('SELECT * FROM users WHERE LOWER(TRIM(email)) = ?', [email]);
    if (!user) {
      return res.status(404).json({ error: 'Email tidak ditemukan di database MySQL.' });
    }

    if (user.role === 'admin' && user.whatsapp_number) {
      const inputWa = normalizeWhatsApp(verifyInput);
      if (!inputWa || inputWa !== user.whatsapp_number) {
        return res.status(403).json({
          error: 'Nomor WhatsApp tidak cocok dengan nomor WA Admin yang terdaftar pada email ini.'
        });
      }
    } else if (!verifyInput || verifyInput.toLowerCase() !== String(user.name || '').trim().toLowerCase()) {
      return res.status(403).json({ error: 'Nama lengkap tidak cocok dengan akun yang terdaftar.' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await p.query('UPDATE users SET password = ? WHERE id = ?', [hash, user.id]);
    return res.json({ message: 'Password berhasil diperbarui! Silakan login dengan password baru Anda.' });
  } catch (err) {
    console.error('[RESET PW ERROR]', err);
    return res.status(500).json({ error: 'Gagal mereset password: ' + err.message });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const name = String(req.body.name || user.name).trim();
    const waRaw = req.body.whatsapp_number !== undefined ? String(req.body.whatsapp_number).trim() : user.whatsapp_number || '';
    const waNormalized = waRaw ? normalizeWhatsApp(waRaw) : '';
    const waEnabled = req.body.wa_alerts_enabled !== undefined ? (req.body.wa_alerts_enabled ? 1 : 0) : user.wa_alerts_enabled;

    if (user.role === 'admin' && (!waNormalized || waNormalized.length < 10)) {
      return res.status(400).json({ error: 'Nomor WhatsApp Admin harus valid (minimal 10 digit).' });
    }

    const p = getPool();
    await p.query('UPDATE users SET name = ?, whatsapp_number = ?, wa_alerts_enabled = ? WHERE id = ?', [
      name,
      waNormalized || null,
      user.role === 'admin' ? waEnabled : 0,
      user.id
    ]);

    const [[updated]] = await p.query(
      'SELECT id, name, email, role, whatsapp_number, wa_alerts_enabled, created_at FROM users WHERE id = ?',
      [user.id]
    );
    return res.json({ message: 'Profil & Nomor WA berhasil diperbarui di MySQL.', user: sanitizeUser(updated) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/users (Admin only — daftar semua akun terdaftar di MySQL phpMyAdmin)
router.get('/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const [rows] = await getPool().query(
      'SELECT id, name, email, role, whatsapp_number, wa_alerts_enabled, created_at FROM users ORDER BY id DESC'
    );
    res.json({ users: rows.map(sanitizeUser) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

