import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { apiFetch } from './services/api';
import Sidebar from './components/Sidebar';
import AuthPage from './pages/AuthPage';
import OverviewPage from './pages/OverviewPage';
import HistoryPage from './pages/HistoryPage';
import WhatsAppPage from './pages/WhatsAppPage';
import UsersPage from './pages/UsersPage';
import Esp32Page from './pages/Esp32Page';
import SettingsPage from './pages/SettingsPage';

const PAGE_TITLES = {
  overview: ['Dashboard Monitoring Kolam', 'Pemantauan real-time 6 Sensor: Suhu, TDS, pH, Turbidity, DO & AJ-SR04M'],
  history: ['Riwayat & Ekspor Data Sensor', 'Catatan historis 6 sensor di MySQL — siap ekspor CSV untuk Tugas Akhir'],
  whatsapp: ['Notifikasi WhatsApp Admin', 'Daftar nomor WA Admin aktif & riwayat peringatan otomatis'],
  users: ['Data Pengguna (MySQL phpMyAdmin)', 'Daftar akun Admin & User yang terdaftar di database aquamonitor_ta'],
  esp32: ['Integrasi Mikrokontroler ESP32', 'Endpoint API, skema pinout 6 sensor & kode Arduino IDE'],
  settings: ['Pengaturan Sistem & Gateway WA', 'Kalibrasi 6 sensor, batas peringatan & profil WA Admin']
};

function DashboardApp({ addToast }) {
  const { user, setUser, token, loading, logout } = useAuth();
  const [page, setPage] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('aqua_sidebar_collapsed') === '1');

  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('aqua_sidebar_collapsed', next ? '1' : '0');
      return next;
    });
  }

  const [latest, setLatest] = useState(null);
  const [stats, setStats] = useState(null);
  const [history, setHistory] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [settings, setSettings] = useState({});
  const [serverInfo, setServerInfo] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [botStatus, setBotStatus] = useState({ status: 'disconnected', qrDataUrl: null, connectedPhone: '', connectedName: '', lastError: '' });
  const [activeIncidents, setActiveIncidents] = useState({});
  const [testWaResult, setTestWaResult] = useState(null);
  const [busySim, setBusySim] = useState(false);

  const isAdmin = user?.role === 'admin';

  const loadAllData = useCallback(async () => {
    if (!token) return;
    try {
      const [latestRes, histRes] = await Promise.all([
        apiFetch('/api/sensors/latest'),
        apiFetch('/api/sensors/history?limit=80')
      ]);
      setLatest(latestRes.latest);
      setStats(latestRes.stats);
      setAdmins(latestRes.admins || []);
      setSettings(latestRes.settings || {});
      setServerInfo(latestRes.server_info || null);
      setHistory(histRes.readings || []);

      if (user?.role === 'admin') {
        const notifRes = await apiFetch('/api/notifications');
        setNotifications(notifRes.notifications || []);
        if (notifRes.bot) setBotStatus(notifRes.bot);
        if (notifRes.active_incidents) setActiveIncidents(notifRes.active_incidents);
      }
    } catch (err) {
      if (err.status === 401) logout();
      else addToast(err.message, 'danger');
    }
  }, [token, user?.role, logout, addToast]);

  useEffect(() => {
    if (user && token) {
      loadAllData();
    }
  }, [user, token, loadAllData]);

  // SSE Real-Time Stream
  useEffect(() => {
    if (!user || !token) return;
    const es = new EventSource(`/api/stream?token=${encodeURIComponent(token)}`);

    es.addEventListener('reading', (evt) => {
      try {
        const reading = JSON.parse(evt.data);
        setLatest(reading);
        setHistory((prev) => [reading, ...prev].slice(0, 150));
      } catch {}
    });

    es.addEventListener('notification', (evt) => {
      try {
        const notif = JSON.parse(evt.data);
        if (user.role === 'admin') {
          setNotifications((prev) => [notif, ...prev].slice(0, 60));
          addToast(`💬 Notifikasi WA (${notif.alert_type}) → +${notif.recipient_phone}`, 'warn');
        }
      } catch {}
    });

    es.addEventListener('wa_bot_status', (evt) => {
      try {
        const nextBot = JSON.parse(evt.data);
        setBotStatus(nextBot);
        if (nextBot.status === 'connected') {
          addToast(`🤖 Bot WA Internal terhubung (+${nextBot.connectedPhone})!`, 'ok');
        }
      } catch {}
    });

    return () => es.close();
  }, [user, token, addToast]);

  async function handleSimulate(preset) {
    const payloads = {
      level30: { temperature: 28.2, tds: 285, ph: 7.1, turbidity: 18.0, do_mg_l: 6.4, water_level_cm: 30, force_alert: true },
      level40: { temperature: 28.0, tds: 260, ph: 7.25, turbidity: 14.0, do_mg_l: 6.8, water_level_cm: 40, force_alert: false },
      level50: { temperature: 27.6, tds: 255, ph: 7.3, turbidity: 15.0, do_mg_l: 6.7, water_level_cm: 50, force_alert: true },
      hot: { temperature: 34.5, tds: 310, ph: 7.2, turbidity: 19.0, do_mg_l: 5.5, water_level_cm: 40, force_alert: true },
      tds: { temperature: 28.8, tds: 620, ph: 7.1, turbidity: 28.0, do_mg_l: 5.8, water_level_cm: 40, force_alert: true },
      phLow: { temperature: 28.1, tds: 290, ph: 5.4, turbidity: 20.0, do_mg_l: 6.2, water_level_cm: 40, force_alert: true },
      turbHigh: { temperature: 28.3, tds: 340, ph: 7.0, turbidity: 85.0, do_mg_l: 5.6, water_level_cm: 40, force_alert: true },
      doLow: { temperature: 29.0, tds: 310, ph: 7.1, turbidity: 22.0, do_mg_l: 3.2, water_level_cm: 40, force_alert: true }
    };
    setBusySim(true);
    try {
      const res = await apiFetch('/api/sensors/simulate', {
        method: 'POST',
        body: JSON.stringify(payloads[preset] || payloads.level40)
      });
      if (res.wa_skipped_reason) {
        addToast(`🛡️ ${res.wa_skipped_reason}`, 'ok');
      } else if (res.alerts_triggered?.length) {
        addToast(`Simulasi terkirim! Peringatan (1x): ${res.alerts_triggered[0]}`, 'warn');
      } else {
        addToast(`Simulasi terkirim: Kondisi normal (Air ${res.reading.water_level_cm} cm)`, 'ok');
      }
      await loadAllData();
    } catch (err) {
      addToast(err.message, 'danger');
    } finally {
      setBusySim(false);
    }
  }

  async function handleTestWa() {
    try {
      const res = await apiFetch('/api/notifications/test', { method: 'POST' });
      setTestWaResult(res);
      addToast(`Tes notifikasi WA diproses ke +${res.notification.recipient_phone}!`, 'ok');
      const notifRes = await apiFetch('/api/notifications');
      setNotifications(notifRes.notifications || []);
    } catch (err) {
      addToast(err.message, 'danger');
    }
  }

  if (loading) {
    return (
      <div className="auth-shell">
        <div style={{ color: '#fff', fontWeight: 700, fontSize: '1.1rem' }}>Memuat AquaMonitor...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onToast={addToast} />;
  }

  const [title, subtitle] = PAGE_TITLES[page] || PAGE_TITLES.overview;

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        activePage={page}
        onNavigate={(p) => {
          setPage(p);
          setSidebarOpen(false);
        }}
        waCount={notifications.length}
        open={sidebarOpen}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapse}
        onCloseMobile={() => setSidebarOpen(false)}
        onLogout={() => {
          logout();
          addToast('Anda telah keluar dari dashboard.', 'ok');
        }}
      />

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="sidebar-toggle-btn"
              onClick={() => {
                if (window.innerWidth <= 820) {
                  setSidebarOpen((o) => !o);
                } else {
                  toggleSidebarCollapse();
                }
              }}
              title={sidebarCollapsed ? 'Tampilkan sidebar penuh' : 'Perkecil sidebar'}
              aria-label="Toggle Sidebar"
            >
              ☰
            </button>
            <div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="topbar-right">
            <div className={`status-pill ${latest ? 'online' : ''}`}>
              <span className="status-dot" />
              <span>{latest ? `${latest.device_id} • ${latest.created_at}` : 'Menunggu ESP32...'}</span>
            </div>
            {isAdmin && user.whatsapp_number && (
              <div className="wa-admin-pill">
                <span>💬 WA Admin:</span>
                <strong>+{user.whatsapp_number}</strong>
              </div>
            )}
          </div>
        </header>

        {page === 'overview' && (
          <OverviewPage
            user={user}
            latest={latest}
            stats={stats}
            history={history}
            admins={admins}
            settings={settings}
            busySim={busySim}
            onSimulate={handleSimulate}
            onRefresh={async () => {
              await loadAllData();
              addToast('Data sensor diperbarui.', 'ok');
            }}
            onTestWa={handleTestWa}
            onNavigate={setPage}
          />
        )}

        {page === 'history' && <HistoryPage history={history} onReload={loadAllData} onToast={addToast} />}

        {page === 'whatsapp' && isAdmin && (
          <WhatsAppPage
            admins={admins}
            settings={settings}
            notifications={notifications}
            botStatus={botStatus}
            activeIncidents={activeIncidents}
            testWaResult={testWaResult}
            onTestWa={handleTestWa}
            onReload={loadAllData}
            onBotStatusChange={setBotStatus}
            onNavigate={setPage}
            onToast={addToast}
          />
        )}

        {page === 'users' && isAdmin && <UsersPage onToast={addToast} />}

        {page === 'esp32' && <Esp32Page serverInfo={serverInfo} settings={settings} onToast={addToast} />}

        {page === 'settings' && isAdmin && (
          <SettingsPage
            user={user}
            settings={settings}
            onProfileUpdated={(updated) => {
              setUser(updated);
              loadAllData();
            }}
            onSettingsUpdated={(updated) => {
              setSettings(updated);
              loadAllData();
            }}
            onToast={addToast}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <AuthProvider>
      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
      <DashboardApp addToast={addToast} />
    </AuthProvider>
  );
}

