const jwt = require('jsonwebtoken');
const { getPool } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'aquamonitor-ta-esp32-secret-2026';

function signUserToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, {
    expiresIn: '7d'
  });
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    whatsapp_number: user.whatsapp_number || '',
    wa_alerts_enabled: Boolean(user.wa_alerts_enabled),
    created_at: user.created_at
  };
}

async function requireAuth(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.query.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const [[user]] = await getPool().query(
      'SELECT id, name, email, role, whatsapp_number, wa_alerts_enabled, created_at FROM users WHERE id = ?',
      [decoded.id]
    );

    if (!user) {
      return res.status(401).json({ error: 'Sesi tidak valid, silakan login kembali.' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Token sesi kedaluwarsa, silakan login kembali.' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak: fitur ini khusus untuk peran Admin.' });
  }
  next();
}

module.exports = { signUserToken, sanitizeUser, requireAuth, requireAdmin };

