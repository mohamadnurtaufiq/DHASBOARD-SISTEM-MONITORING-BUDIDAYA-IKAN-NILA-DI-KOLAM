# 🐟 AquaMonitor TA — React + Express + MySQL (phpMyAdmin) + ESP32

Sistem Monitoring Budidaya Ikan di Kolam berbasis **React (Vite)**, **Node.js Express**, **Database MySQL (phpMyAdmin via XAMPP/Laragon)**, dan **Mikrokontroler ESP32**.

### Sensor & Fitur Utama
- **Sensor Suhu Air (DS18B20)** — `°C`
- **Sensor Kualitas Air (TDS)** — `ppm`
- **Sensor Ultrasonik AJ-SR04M** — deteksi **3 ketinggian air: 30 cm (Rendah), 40 cm (Normal), 50 cm (Tinggi)** dengan visual kolam interaktif.
- **Registrasi & Login (Admin / User)** tersimpan langsung di **MySQL (`aquamonitor_ta.users`)** — terlihat langsung di **phpMyAdmin** lengkap dengan kolom `name`, `email`, `password` *(hash bcrypt)*, `role`, dan `whatsapp_number`.
- **Notifikasi WhatsApp Otomatis Khusus Admin** (Fonnte API / CallMeBot / Webhook / Mode Simulasi + tombol tes `wa.me`).
- **Fitur Lupa / Reset Password** dengan verifikasi Email + Nomor WA Admin terdaftar, serta tombol lihat password (`👁️`).

---

## 🗄️ 1. Menyiapkan Database MySQL di phpMyAdmin (XAMPP / Laragon)

1. Buka **XAMPP Control Panel** (atau **Laragon**), lalu klik **Start** pada **Apache** dan **MySQL**.
2. Konfigurasi default MySQL sudah disiapkan di `backend/.env`:
   ```env
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=aquamonitor_ta
   ```
   *(Ubah `DB_PASSWORD` di `backend/.env` jika MySQL Anda memakai password).*
3. **Database & tabel dibuat otomatis** saat server backend dijalankan pertama kali! Anda juga bisa meng-import manual file `database/aquamonitor_ta.sql` di phpMyAdmin jika diinginkan.
4. Buka **`http://localhost/phpmyadmin`** → pilih database **`aquamonitor_ta`** → klik tabel:
   - `users` — daftar semua Admin & User yang registrasi beserta kolom `password` & `whatsapp_number`
   - `sensor_readings` — riwayat data suhu, TDS, jarak ultrasonik & ketinggian air (30/40/50 cm)
   - `wa_notifications` — riwayat log notifikasi WhatsApp Admin
   - `settings` — batas ambang sensor & konfigurasi gateway WA

---

## 🚀 2. Cara Menjalankan Dashboard

### Mode Praktis (Satu Klik — Produksi)
1. Pastikan MySQL di XAMPP/Laragon sedang **Running**.
2. Klik dua kali **`start.bat`** (atau jalankan `node backend/server.js`).
3. Buka browser ke **`http://localhost:3000`**.

### Mode Pengembangan (React Dev Server + Hot Reload)
Jalankan di 2 terminal terpisah:
```bash
# Terminal 1 (Backend API + MySQL)
node backend/server.js

# Terminal 2 (Frontend React Vite)
cd frontend
npm.cmd run dev
```
Lalu buka **`http://localhost:5173`**.

### Akun Demo Bawaan (Tersedia di Tabel `users` phpMyAdmin)
- **Admin:** `admin@kolam.id` / `admin123` *(WA: `6281234567890`)*
- **User:** `user@kolam.id` / `user123`

---

## 🔌 3. Menghubungkan ke ESP32

1. Buka `esp32_firmware/monitoring_kolam_esp32.ino` di **Arduino IDE**.
2. Instal library `OneWire` dan `DallasTemperature`.
3. Ubah `WIFI_SSID`, `WIFI_PASSWORD`, dan `SERVER_URL` sesuai IP Wi-Fi laptop yang tampil di terminal `start.bat` atau menu **Integrasi ESP32** (`http://<IP_LAPTOP>:3000/api/sensors/ingest`).
4. Pastikan ESP32 dan laptop berada di **WiFi 2.4 GHz yang sama**, lalu Upload dan buka Serial Monitor (`115200` baud).
