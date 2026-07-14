const Api = (() => {
  function getToken() { return localStorage.getItem('av_token'); }
  function setToken(t) { localStorage.setItem('av_token', t); }
  function clearToken() { localStorage.removeItem('av_token'); localStorage.removeItem('av_user'); }
  function getUser() {
    try { return JSON.parse(localStorage.getItem('av_user') || 'null'); } catch { return null; }
  }
  function setUser(u) { localStorage.setItem('av_user', JSON.stringify(u)); }

  async function request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });

    if (res.status === 401) {
      clearToken();
      if (!location.pathname.endsWith('index.html') && location.pathname !== '/') {
        location.href = '/index.html';
      }
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body),
    del: (path) => request('DELETE', path),
    getToken, setToken, clearToken, getUser, setUser
  };
})();
