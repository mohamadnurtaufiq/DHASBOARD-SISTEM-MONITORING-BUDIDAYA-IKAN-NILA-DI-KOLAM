-- ============================================================================
-- AquaMonitor TA — Database MySQL untuk phpMyAdmin (XAMPP / Laragon)
-- Sistem Monitoring Budidaya Ikan di Kolam berbasis ESP32
-- Sensor: Suhu (DS18B20), TDS, Ultrasonik AJ-SR04M (30 cm, 40 cm, 50 cm)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `aquamonitor_ta`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `aquamonitor_ta`;

-- 1. Tabel Pengguna (Admin & User yang Registrasi — terlihat di phpMyAdmin)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(120) NOT NULL,
  `password` VARCHAR(255) NOT NULL COMMENT 'Password terenkripsi (bcrypt)',
  `role` ENUM('admin', 'user') NOT NULL DEFAULT 'user',
  `whatsapp_number` VARCHAR(20) DEFAULT NULL COMMENT 'Format 628xxx (wajib untuk role admin)',
  `wa_alerts_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel Pembacaan Sensor ESP32 (Suhu, TDS, pH, Turbidity, DO, AJ-SR04M 30/40/50 cm)
CREATE TABLE IF NOT EXISTS `sensor_readings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `device_id` VARCHAR(50) NOT NULL DEFAULT 'WQM-001',
  `temperature` DECIMAL(5,2) NOT NULL COMMENT 'Suhu air dalam Celcius (DS18B20)',
  `tds` DECIMAL(7,1) NOT NULL COMMENT 'TDS air dalam ppm',
  `ph` DECIMAL(4,2) DEFAULT NULL COMMENT 'Tingkat keasaman air (0-14 pH)',
  `turbidity` DECIMAL(7,1) DEFAULT NULL COMMENT 'Kekeruhan air dalam NTU',
  `do_mg_l` DECIMAL(5,2) DEFAULT NULL COMMENT 'Dissolved Oxygen / Oksigen terlarut dalam mg/L',
  `distance_cm` DECIMAL(6,1) NOT NULL COMMENT 'Jarak mentah ultrasonik AJ-SR04M (cm)',
  `water_level_cm` DECIMAL(6,1) NOT NULL COMMENT 'Ketinggian air terhitung (cm)',
  `level_category` ENUM('30cm', '40cm', '50cm') NOT NULL DEFAULT '40cm',
  `level_label` VARCHAR(50) NOT NULL DEFAULT 'Normal (40 cm)',
  `status` ENUM('normal', 'warning', 'danger') NOT NULL DEFAULT 'normal',
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sensor_created_at` (`created_at`),
  KEY `idx_sensor_device` (`device_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel Log Notifikasi WhatsApp Admin
CREATE TABLE IF NOT EXISTS `wa_notifications` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `recipient_name` VARCHAR(100) NOT NULL,
  `recipient_phone` VARCHAR(25) NOT NULL,
  `alert_type` VARCHAR(100) NOT NULL,
  `message` TEXT NOT NULL,
  `provider` VARCHAR(30) NOT NULL DEFAULT 'simulasi',
  `delivery_status` ENUM('sent', 'simulated', 'failed') NOT NULL DEFAULT 'simulated',
  `provider_response` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_wa_created_at` (`created_at`),
  CONSTRAINT `fk_wa_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel Pengaturan Sistem & Gateway WhatsApp
CREATE TABLE IF NOT EXISTS `settings` (
  `setting_key` VARCHAR(64) NOT NULL,
  `setting_value` TEXT NOT NULL,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Nilai default pengaturan
INSERT IGNORE INTO `settings` (`setting_key`, `setting_value`) VALUES
  ('esp32_api_key', 'AQUA-ESP32-2026'),
  ('pond_name', 'Kolam Budidaya Utama #1'),
  ('sensor_mount_height_cm', '80'),
  ('temp_min', '25'),
  ('temp_max', '32'),
  ('tds_max', '500'),
  ('ph_min', '6.5'),
  ('ph_max', '8.5'),
  ('turbidity_max', '50'),
  ('do_min', '5.0'),
  ('level_low_cm', '30'),
  ('level_mid_cm', '40'),
  ('level_high_cm', '50'),
  ('wa_provider', 'simulasi'),
  ('wa_api_token', ''),
  ('wa_webhook_url', ''),
  ('wa_alert_mode', 'once_per_incident'),
  ('wa_notify_recovery', '1'),
  ('wa_cooldown_minutes', '5'),
  ('alert_on_level_low', '1'),
  ('alert_on_level_high', '1');

