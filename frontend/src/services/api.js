export function getStoredToken() {
  return localStorage.getItem('aqua_token') || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('aqua_token', token);
  else localStorage.removeItem('aqua_token');
}

export async function apiFetch(path, options = {}) {
  const token = getStoredToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const resp = await fetch(path, { cache: 'no-store', ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.error || `Permintaan gagal (${resp.status})`);
    err.status = resp.status;
    throw err;
  }
  return data;
}

