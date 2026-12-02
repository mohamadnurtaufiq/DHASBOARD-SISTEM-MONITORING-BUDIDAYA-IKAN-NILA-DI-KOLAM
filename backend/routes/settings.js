const express = require('express');
const { getAllSettings, updateSettings } = require('../config/db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/settings
router.get('/', requireAuth, async (req, res) => {
  try {
    const s = await getAllSettings();
    if (req.user.role === 'admin') {
      return res.json({ settings: s });
    }
    return res.json({
      settings: {
        pond_name: s.pond_name,
        sensor_mount_height_cm: s.sensor_mount_height_cm,
        temp_min: s.temp_min,
        temp_max: s.temp_max,
        tds_max: s.tds_max,
        ph_min: s.ph_min,
        ph_max: s.ph_max,
        turbidity_max: s.turbidity_max,
        do_min: s.do_min,
        level_low_cm: s.level_low_cm,
        level_mid_cm: s.level_mid_cm,
        level_high_cm: s.level_high_cm
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/settings (Admin only)
router.put('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const updated = await updateSettings(req.body || {});
    res.json({ message: 'Pengaturan sistem & gateway WA tersimpan di MySQL.', settings: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

