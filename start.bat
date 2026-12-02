@echo off
title AquaMonitor TA - React + Express + MySQL (phpMyAdmin) + ESP32
cd /d "%~dp0"
echo ====================================================================
echo   AquaMonitor TA — Sistem Monitoring Budidaya Ikan Kolam
echo   Stack: React (Vite) + Express + MySQL (phpMyAdmin) + ESP32
echo ====================================================================
echo   1. Pastikan XAMPP / Laragon MySQL sudah RUNNING!
echo   2. Dashboard Web : http://localhost:3000
echo   3. phpMyAdmin    : http://localhost/phpmyadmin (DB: aquamonitor_ta)
echo ====================================================================
node backend/server.js
pause
