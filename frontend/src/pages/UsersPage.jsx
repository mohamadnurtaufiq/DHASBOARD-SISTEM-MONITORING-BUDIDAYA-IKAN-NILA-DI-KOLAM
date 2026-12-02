import React, { useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

export default function UsersPage({ onToast }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/users');
      setUsers(res.users || []);
    } catch (err) {
      onToast(err.message, 'danger');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  return (
    <article className="panel">
      <div className="panel-head">
        <div>
          <h3>🗄️ Daftar Akun Terdaftar (Tabel MySQL `aquamonitor_ta.users`)</h3>
          <p>
            Data ini terhubung langsung ke database MySQL. Anda juga bisa membuka{' '}
            <a href="http://localhost/phpmyadmin" target="_blank" rel="noopener noreferrer" style={{ color: '#0284c7', fontWeight: 700 }}>
              http://localhost/phpmyadmin ↗
            </a>{' '}
            → database <code>aquamonitor_ta</code> → tabel <code>users</code> untuk melihat kolom <code>email</code>, <code>password</code> (terenkripsi bcrypt), <code>role</code>, dan <code>whatsapp_number</code>.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={loadUsers}>↻ Muat Ulang</button>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Nama Lengkap</th>
              <th>Email</th>
              <th>Peran (Role)</th>
              <th>Nomor WhatsApp</th>
              <th>Status Alert WA</th>
              <th>Waktu Registrasi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>Memuat data MySQL...</td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td><strong>{u.name}</strong></td>
                  <td><code>{u.email}</code></td>
                  <td>
                    <span className={`badge ${u.role === 'admin' ? 'normal' : 'warning'}`}>
                      {u.role.toUpperCase()}
                    </span>
                  </td>
                  <td>{u.whatsapp_number ? <strong>+{u.whatsapp_number}</strong> : '-'}</td>
                  <td>
                    {u.role === 'admin' ? (
                      <span className={`badge ${u.wa_alerts_enabled ? 'normal' : 'warning'}`}>
                        {u.wa_alerts_enabled ? 'Aktif' : 'Dijeda'}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td>{u.created_at}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </article>
  );
}

