/*
  WQMS + AquaMonitor TA - ESP32 DevKit V1 (6 SENSOR LENGKAP)
  Sensor yang didukung:
   1. DS18B20 (Suhu Air)            -> GPIO 4
   2. Analog TDS Meter V1.0         -> GPIO 34 (ADC1_CH6 - WiFi aman)
   3. Analog pH Sensor (PH-4502C)   -> GPIO 35 (ADC1_CH7 - WiFi aman)
   4. Analog Turbidity Sensor       -> GPIO 32 (ADC1_CH4 - WiFi aman)
   5. Analog Dissolved Oxygen (DO)  -> GPIO 33 (ADC1_CH5 - WiFi aman)
   6. AJ-SR04M (Ultrasonik)         -> TRIG = GPIO 25, ECHO = GPIO 26

  Target: Dashboard AquaMonitor Lokal (React + Express + MySQL phpMyAdmin)
          + Opsional Supabase REST API (ubah ENABLE_SUPABASE ke true jika diperlukan)
*/

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <math.h>

// ====================== KONFIGURASI WIFI ======================
const char* WIFI_SSID     = "hasanah lantai 1";
const char* WIFI_PASSWORD = "1234567890";

// ================== KONFIGURASI DASHBOARD LOKAL ==================
// IP Wi-Fi laptop Anda yang menjalankan `node server.js` (cek via ipconfig jika berubah)
const char* DASHBOARD_URL     = "http://192.168.0.192:3000/api/sensors/ingest";
const char* DASHBOARD_API_KEY = "AQUA-ESP32-2026";
const char* DEVICE_ID         = "WQM-001";

// ================== OPSIONAL: SUPABASE CLOUD ==================
const bool  ENABLE_SUPABASE          = false;
const char* SUPABASE_URL             = "https://zbyykzaguckmvkfjedpk.supabase.co/rest/v1/water_quality_readings";
const char* SUPABASE_PUBLISHABLE_KEY = "sb_publishable_wEGQFp_C1dm-mZdr_0TvAg_f183xULN";

// ========================== PIN CONFIG ==========================
// Semua sensor analog memakai pin ADC1 (GPIO 32, 33, 34, 35) agar tidak bentrok dengan Wi-Fi ESP32
const int DS18B20_PIN   = 4;
const int TDS_PIN       = 34;  // ADC1_CH6
const int PH_PIN        = 35;  // ADC1_CH7
const int TURBIDITY_PIN = 32;  // ADC1_CH4
const int DO_PIN        = 33;  // ADC1_CH5
const int TRIG_PIN      = 25;  // AJ-SR04M RX / TRIG
const int ECHO_PIN      = 26;  // AJ-SR04M TX / ECHO

// ===================== KALIBRASI SENSOR =====================
// 1. AJ-SR04M: jarak dari ujung sensor ke dasar kolam (cm)
const float TANK_HEIGHT_CM = 80.0f;

// 2. Kalibrasi pH (PH-4502C / Gravity pH):
//    Ukur tegangan pada larutan buffer pH 7.0 dan pH 4.0 lalu sesuaikan nilai di bawah:
const float PH_NEUTRAL_VOLTAGE = 1.65f;  // Tegangan pada pH 7.0 (jika pakai divider ke 3.3V ~1.65V; tanpa divider ~2.50V)
const float PH_STEP_PER_UNIT   = 0.18f;  // Perubahan voltase per 1 satuan pH (umumnya ~0.18V)

// 3. Kalibrasi Turbidity (kekeruhan air):
//    Jika menggunakan voltage divider 1k & 2k dari modul 5V ke 3.3V, sesuaikan TURB_VOLTAGE_SCALE = 1.5f
const float TURB_VOLTAGE_SCALE = 1.5f;   // 1.0f jika tanpa divider, 1.5f jika pakai divider 1k/2k
const float TURB_CLEAR_VOLTAGE = 4.20f;  // Tegangan pada air jernih (0 NTU)

// 4. Kalibrasi Dissolved Oxygen (DFRobot Gravity Analog DO / sejenis):
//    Celupkan probe di air jenuh oksigen (diaerasi) pada suhu ~25 C, catat tegangannya (mV) di CAL_DO_V_SAT_MV
const float CAL_DO_V_SAT_MV    = 1600.0f; // Tegangan saturasi kalibrasi 1 titik (mV)

// Jadwal kirim data setiap 5 detik
const unsigned long UPLOAD_INTERVAL_MS     = 5000UL;
const unsigned long WIFI_RETRY_INTERVAL_MS = 10000UL;

// Tabel saturasi oksigen terlarut (mg/L) pada 0..40 C (tekanan 1 atm, air tawar)
const float DO_SAT_TABLE[41] = {
  14.62f, 14.22f, 13.83f, 13.46f, 13.10f, 12.77f, 12.45f, 12.14f, 11.84f, 11.56f,
  11.29f, 11.03f, 10.78f, 10.54f, 10.31f, 10.08f,  9.87f,  9.67f,  9.47f,  9.28f,
   9.09f,  8.92f,  8.74f,  8.58f,  8.42f,  8.26f,  8.11f,  7.97f,  7.83f,  7.69f,
   7.56f,  7.43f,  7.31f,  7.18f,  7.07f,  6.95f,  6.84f,  6.73f,  6.62f,  6.52f,
   6.41f
};

// ======================== SENSOR OBJECTS ========================
OneWire oneWire(DS18B20_PIN);
DallasTemperature ds18b20(&oneWire);

float temperatureC = NAN;
float tdsPpm       = NAN;
float phValue      = NAN;
float turbidityNtu = NAN;
float doMgL        = NAN;
float waterLevelCm = NAN;
float distanceCm   = NAN;

unsigned long lastUploadMs      = 0;
unsigned long lastWifiAttemptMs = 0;

// Helper rata-rata ADC
float readAverageAdc(int pin, int sampleCount = 12)
{
  unsigned long total = 0;
  for (int i = 0; i < sampleCount; i++) {
    total += analogRead(pin);
    delay(8);
  }
  return (float)total / (float)sampleCount;
}

// =========================== WIFI ===============================
void startWiFi()
{
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiAttemptMs = millis();

  Serial.print("Menghubungkan ke Wi-Fi: ");
  Serial.println(WIFI_SSID);
  unsigned long startMs = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startMs < 15000UL) {
    Serial.print('.');
    delay(500);
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("Wi-Fi terhubung! IP ESP32: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("Wi-Fi belum terhubung, akan dicoba ulang otomatis.");
  }
}

void maintainWiFi()
{
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWifiAttemptMs >= WIFI_RETRY_INTERVAL_MS) {
    Serial.println("Menyambungkan ulang Wi-Fi...");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    lastWifiAttemptMs = millis();
  }
}

// ========================= 1. DS18B20 ===========================
float readTemperatureC()
{
  ds18b20.requestTemperatures();
  float value = ds18b20.getTempCByIndex(0);
  if (value == DEVICE_DISCONNECTED_C || !isfinite(value) || value < -55.0f || value > 125.0f) {
    Serial.println("DS18B20: invalid / sensor belum terdeteksi");
    return NAN;
  }
  return value;
}

// ========================= 2. TDS ===============================
float readTDSppm(float tempC, bool tempIsValid)
{
  float adcAvg = readAverageAdc(TDS_PIN, 10);
  if (adcAvg <= 1.0f || adcAvg >= 4094.0f) {
    Serial.println("TDS: pembacaan ADC tidak valid / sensor belum terpasang");
    return NAN;
  }
  float voltage = adcAvg * 3.3f / 4095.0f;
  float compTemp = tempIsValid ? tempC : 25.0f;
  float compCoeff = 1.0f + 0.02f * (compTemp - 25.0f);
  float compVolt = voltage / compCoeff;

  float value = (133.42f * compVolt * compVolt * compVolt
               - 255.86f * compVolt * compVolt
               + 857.39f * compVolt) * 0.5f;

  if (!isfinite(value)) return NAN;
  if (value < 0.0f) value = 0.0f;
  return value;
}

// ========================= 3. pH AIR ============================
float readPH()
{
  float adcAvg = readAverageAdc(PH_PIN, 12);
  if (adcAvg <= 5.0f || adcAvg >= 4090.0f) {
    Serial.println("pH: sensor belum terpasang / di luar rentang ADC");
    return NAN;
  }
  float voltage = adcAvg * 3.3f / 4095.0f;
  float ph = 7.0f + ((PH_NEUTRAL_VOLTAGE - voltage) / PH_STEP_PER_UNIT);
  if (!isfinite(ph)) return NAN;
  if (ph < 0.0f) ph = 0.0f;
  if (ph > 14.0f) ph = 14.0f;
  return ph;
}

// ====================== 4. TURBIDITY (NTU) ======================
float readTurbidityNTU()
{
  float adcAvg = readAverageAdc(TURBIDITY_PIN, 12);
  if (adcAvg <= 5.0f || adcAvg >= 4090.0f) {
    Serial.println("Turbidity: sensor belum terpasang / di luar rentang ADC");
    return NAN;
  }
  float voltage = (adcAvg * 3.3f / 4095.0f) * TURB_VOLTAGE_SCALE;

  // Semakin keruh air, semakin rendah tegangan output sensor turbidity
  float ntu = 0.0f;
  if (voltage >= TURB_CLEAR_VOLTAGE) {
    ntu = 0.0f;
  } else if (voltage < 2.5f) {
    ntu = 300.0f;
  } else {
    // Rumus kurva standar sensor turbidity (dikalibrasi ke rentang kolam 0-300 NTU)
    ntu = (-1120.4f * voltage * voltage + 5742.3f * voltage - 4352.9f) / 10.0f;
    if (ntu < 0.0f) ntu = 0.0f;
  }
  return isfinite(ntu) ? ntu : NAN;
}

// ================= 5. DISSOLVED OXYGEN (DO mg/L) ================
float readDOmgL(float tempC, bool tempIsValid)
{
  float adcAvg = readAverageAdc(DO_PIN, 12);
  if (adcAvg <= 5.0f || adcAvg >= 4090.0f) {
    Serial.println("DO: sensor belum terpasang / di luar rentang ADC");
    return NAN;
  }
  float voltageMv = (adcAvg * 3300.0f) / 4095.0f;
  int tIdx = tempIsValid ? (int)roundf(tempC) : 25;
  if (tIdx < 0) tIdx = 0;
  if (tIdx > 40) tIdx = 40;

  float doSat = DO_SAT_TABLE[tIdx];
  float value = (voltageMv / CAL_DO_V_SAT_MV) * doSat;
  if (!isfinite(value)) return NAN;
  if (value < 0.0f) value = 0.0f;
  if (value > 20.0f) value = 20.0f;
  return value;
}

// ======================= 6. AJ-SR04M ============================
float readDistanceCm()
{
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(5);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(15);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long duration = pulseIn(ECHO_PIN, HIGH, 30000UL);
  if (duration == 0) {
    Serial.println("AJ-SR04M: tidak ada pantulan / di luar jangkauan");
    return NAN;
  }
  float value = (float)duration * 0.0343f / 2.0f;
  return (isfinite(value) && value > 0.0f) ? value : NAN;
}

float calculateWaterLevelCm(float measuredDistanceCm)
{
  if (!isfinite(measuredDistanceCm) || TANK_HEIGHT_CM <= 0.0f) return NAN;
  float level = TANK_HEIGHT_CM - measuredDistanceCm;
  if (level < 0.0f) level = 0.0f;
  if (level > TANK_HEIGHT_CM) level = TANK_HEIGHT_CM;
  return level;
}

// ======================== READ ALL 6 SENSORS ====================
void readAllSensors()
{
  temperatureC = readTemperatureC();
  bool tempOk  = isfinite(temperatureC);
  tdsPpm       = readTDSppm(temperatureC, tempOk);
  phValue      = readPH();
  turbidityNtu = readTurbidityNTU();
  doMgL        = readDOmgL(temperatureC, tempOk);
  distanceCm   = readDistanceCm();
  waterLevelCm = calculateWaterLevelCm(distanceCm);

  Serial.println("\n--- DATA 6 SENSOR KOLAM (WQM-001) ---");
  Serial.print("1. Suhu Air       : "); if (isfinite(temperatureC)) Serial.print(temperatureC, 2); else Serial.print("INVALID"); Serial.println(" C");
  Serial.print("2. TDS Air        : "); if (isfinite(tdsPpm)) Serial.print(tdsPpm, 1); else Serial.print("INVALID"); Serial.println(" ppm");
  Serial.print("3. pH Air         : "); if (isfinite(phValue)) Serial.print(phValue, 2); else Serial.print("INVALID"); Serial.println(" pH");
  Serial.print("4. Turbidity      : "); if (isfinite(turbidityNtu)) Serial.print(turbidityNtu, 1); else Serial.print("INVALID"); Serial.println(" NTU");
  Serial.print("5. DO (Oksigen)   : "); if (isfinite(doMgL)) Serial.print(doMgL, 2); else Serial.print("INVALID"); Serial.println(" mg/L");
  Serial.print("6. Jarak AJ-SR04M : "); if (isfinite(distanceCm)) Serial.print(distanceCm, 1); else Serial.print("INVALID"); Serial.println(" cm");
  Serial.print("   Ketinggian Air : "); if (isfinite(waterLevelCm)) Serial.print(waterLevelCm, 1); else Serial.print("INVALID"); Serial.println(" cm");
}

// =================== KIRIM KE DASHBOARD AQUAMONITOR ===================
String buildDashboardJsonPayload()
{
  String json;
  json.reserve(280);

  json += "{\"device_id\":\"";
  json += DEVICE_ID;
  json += "\",\"temperature\":";
  json += isfinite(temperatureC) ? String(temperatureC, 2) : String("null");

  json += ",\"tds\":";
  json += isfinite(tdsPpm) ? String(tdsPpm, 1) : String("null");

  json += ",\"ph\":";
  json += isfinite(phValue) ? String(phValue, 2) : String("null");

  json += ",\"turbidity\":";
  json += isfinite(turbidityNtu) ? String(turbidityNtu, 1) : String("null");

  json += ",\"do_mg_l\":";
  json += isfinite(doMgL) ? String(doMgL, 2) : String("null");

  json += ",\"distance_cm\":";
  json += isfinite(distanceCm) ? String(distanceCm, 1) : String("null");

  json += ",\"water_level_cm\":";
  json += isfinite(waterLevelCm) ? String(waterLevelCm, 1) : String("null");

  json += "}";
  return json;
}

bool sendToDashboard(const String& jsonPayload)
{
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Kirim dilewati: Wi-Fi belum terhubung.");
    return false;
  }

  HTTPClient http;
  http.setTimeout(8000);
  if (!http.begin(DASHBOARD_URL)) {
    Serial.println("Gagal inisialisasi HTTP ke Dashboard.");
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DASHBOARD_API_KEY);

  Serial.print("Mengirim ke Dashboard -> ");
  Serial.println(jsonPayload);

  int httpCode = http.POST(jsonPayload);
  String responseBody = http.getString();
  Serial.print("Dashboard HTTP status: ");
  Serial.println(httpCode);
  if (responseBody.length() > 0) {
    Serial.print("Respon: ");
    Serial.println(responseBody);
  }
  http.end();

  if (httpCode >= 200 && httpCode < 300) {
    Serial.println("BERHASIL masuk ke Dashboard & MySQL!");
    return true;
  }

  Serial.println("GAGAL kirim ke Dashboard! Cek: node server.js aktif, IP laptop benar, & Firewall port 3000.");
  return false;
}

// =================== OPSIONAL: KIRIM KE SUPABASE ===================
bool sendToSupabase()
{
  if (!ENABLE_SUPABASE || WiFi.status() != WL_CONNECTED) return false;

  String json = "{\"device_id\":\"" + String(DEVICE_ID)
              + "\",\"temperature\":" + (isfinite(temperatureC) ? String(temperatureC, 2) : String("null"))
              + ",\"tds\":" + (isfinite(tdsPpm) ? String(tdsPpm, 2) : String("null"))
              + ",\"ph\":" + (isfinite(phValue) ? String(phValue, 2) : String("null"))
              + ",\"turbidity\":" + (isfinite(turbidityNtu) ? String(turbidityNtu, 1) : String("null"))
              + ",\"do_mg_l\":" + (isfinite(doMgL) ? String(doMgL, 2) : String("null"))
              + ",\"water_level\":" + (isfinite(waterLevelCm) ? String(waterLevelCm, 2) : String("null"))
              + "}";

  WiFiClientSecure secureClient;
  secureClient.setInsecure();
  HTTPClient http;
  http.setTimeout(10000);
  if (!http.begin(secureClient, SUPABASE_URL)) return false;

  http.addHeader("Content-Type", "application/json");
  http.addHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
  http.addHeader("Prefer", "return=minimal");

  int httpCode = http.POST(json);
  Serial.printf("Supabase HTTP status: %d\n", httpCode);
  http.end();
  return (httpCode >= 200 && httpCode < 300);
}

// ============================ SETUP =============================
void setup()
{
  Serial.begin(115200);
  delay(500);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);

  analogReadResolution(12);
  analogSetPinAttenuation(TDS_PIN, ADC_11db);
  analogSetPinAttenuation(PH_PIN, ADC_11db);
  analogSetPinAttenuation(TURBIDITY_PIN, ADC_11db);
  analogSetPinAttenuation(DO_PIN, ADC_11db);

  ds18b20.begin();

  Serial.println("================================================");
  Serial.println(" AquaMonitor TA - ESP32 6 Sensor -> MySQL Web");
  Serial.println("================================================");

  startWiFi();
}

// ============================= LOOP =============================
void loop()
{
  maintainWiFi();

  unsigned long now = millis();
  if (now - lastUploadMs >= UPLOAD_INTERVAL_MS) {
    lastUploadMs = now;

    readAllSensors();
    String payload = buildDashboardJsonPayload();
    sendToDashboard(payload);

    if (ENABLE_SUPABASE) {
      sendToSupabase();
    }
  }

  delay(10);
}
