import React from 'react';

export default function Sidebar({
  user,
  activePage,
  onNavigate,
  waCount,
  open,
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  onLogout
}) {
  const isAdmin = user?.role === 'admin';

  const items = [
    { id: 'overview', icon: '📊', label: 'Dashboard Live' },
    { id: 'history', icon: '📈', label: 'Riwayat & Ekspor' },
    ...(isAdmin
      ? [
          { id: 'whatsapp', icon: '💬', label: 'Notifikasi WA', badge: waCount },
          { id: 'users', icon: '🗄️', label: 'Akun (MySQL)' }
        ]
      : []),
    { id: 'esp32', icon: '🔌', label: 'Integrasi ESP32' },
    ...(isAdmin ? [{ id: 'settings', icon: '⚙️', label: 'Pengaturan' }] : [])
  ];

  return (
    <>
      {open && <div className="sidebar-overlay" onClick={onCloseMobile} />}
      <aside className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-main">
            <div className="brand-logo" title="AquaMonitor">🐟</div>
            {!collapsed && (
              <div className="brand-text">
                <div className="brand-name">AquaMonitor</div>
                <div className="brand-sub">React • MySQL • ESP32</div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={onToggleCollapse}
            title={collapsed ? 'Perlebar sidebar' : 'Perkecil sidebar'}
            aria-label={collapsed ? 'Perlebar sidebar' : 'Perkecil sidebar'}
          >
            {collapsed ? '❯' : '❮'}
          </button>
        </div>

        <nav className="sidebar-nav">
          {items.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
              title={item.label}
            >
              <span className="nav-icon">{item.icon}</span>
              {!collapsed && <span className="nav-label">{item.label}</span>}
              {item.badge !== undefined && (
                <span className={`nav-badge ${collapsed ? 'mini' : ''}`}>{item.badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-user">
          <div className="user-avatar" title={user?.name || 'User'}>
            {(user?.name || 'U').charAt(0).toUpperCase()}
          </div>
          {!collapsed && (
            <div className="user-meta">
              <div className="user-name">{user?.name}</div>
              <div className="user-role-pill">{isAdmin ? 'ADMIN • WA AKTIF' : 'USER VIEWER'}</div>
              <div className="user-wa-line">
                {isAdmin && user?.whatsapp_number ? `WA: +${user.whatsapp_number}` : 'Mode Monitoring'}
              </div>
            </div>
          )}
          <button className="btn-icon-logout" onClick={onLogout} title="Keluar">
            ⎋
          </button>
        </div>
      </aside>
    </>
  );
}
