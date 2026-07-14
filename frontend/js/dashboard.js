if (!Api.getToken()) location.href = '/index.html';

const user = Api.getUser();
document.getElementById('whoami').textContent = user ? `${user.name || user.username} (${user.role})` : '';

document.getElementById('logoutBtn').addEventListener('click', () => {
  Api.clearToken();
  location.href = '/index.html';
});

// ---------------- Tabs ----------------
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// ---------------- Modal helper ----------------
function openModal(title, fieldsHtml, onSubmit) {
  const root = document.getElementById('modalRoot');
  root.innerHTML = `
    <div class="modal-overlay" id="modalOverlay">
      <div class="modal-box">
        <h3>${title}</h3>
        <form id="modalForm">${fieldsHtml}</form>
        <p class="error-text" id="modalError" hidden></p>
        <div class="modal-actions">
          <button type="button" class="ghost-btn" id="modalCancel">Cancel</button>
          <button type="submit" form="modalForm" class="primary-btn">Save</button>
        </div>
      </div>
    </div>`;
  document.getElementById('modalCancel').onclick = () => (root.innerHTML = '');
  document.getElementById('modalOverlay').onclick = (e) => { if (e.target.id === 'modalOverlay') root.innerHTML = ''; };
  document.getElementById('modalForm').onsubmit = async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('modalError');
    errEl.hidden = true;
    const formData = Object.fromEntries(new FormData(e.target).entries());
    try {
      await onSubmit(formData);
      root.innerHTML = '';
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  };
}

// ---------------- Doors ----------------
async function loadDoors() {
  const doors = await Api.get('/doors');
  const grid = document.getElementById('doorGrid');
  if (doors.length === 0) {
    grid.innerHTML = '<p class="muted">Abhi koi door add nahi hua. "+ Add Door" par click karein.</p>';
    return;
  }
  grid.innerHTML = doors.map((d) => `
    <div class="door-card" data-id="${d.id}">
      <p class="door-name">${escapeHtml(d.name)}</p>
      <p class="door-loc">${escapeHtml(d.location || d.controller_name)} · Ch ${d.channel_no}</p>
      <div class="door-status ${d.controller_status === 'online' ? 'online' : 'offline'}">
        <span class="dot"></span> ${d.controller_status === 'online' ? 'Controller Online' : 'Controller Offline'}
      </div>
      <button class="door-open-btn" data-door-id="${d.id}">Unlock Door</button>
    </div>
  `).join('');

  grid.querySelectorAll('.door-open-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = 'Opening...';
      try {
        const result = await Api.post(`/doors/${btn.dataset.doorId}/open`, {});
        btn.textContent = 'Unlocked ✓';
        setTimeout(() => { btn.textContent = 'Unlock Door'; btn.disabled = false; }, 2500);
      } catch (err) {
        alert(err.message);
        btn.textContent = 'Unlock Door';
        btn.disabled = false;
      }
    });
  });
}

document.getElementById('addDoorBtn').addEventListener('click', async () => {
  const controllers = await Api.get('/controllers');
  if (controllers.length === 0) {
    alert('Pehle ek controller add karein (Controllers tab se).');
    return;
  }
  const options = controllers.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${c.ip_address})</option>`).join('');
  openModal('Add Door', `
    <label>Controller <select name="controller_id" required>${options}</select></label>
    <label>Channel No. (1-4) <input name="channel_no" type="number" min="1" max="4" required></label>
    <label>Door Name <input name="name" required placeholder="e.g. Main Gate"></label>
    <label>Location <input name="location" placeholder="e.g. Building A"></label>
  `, async (data) => {
    await Api.post('/doors', {
      controller_id: Number(data.controller_id),
      channel_no: Number(data.channel_no),
      name: data.name,
      location: data.location
    });
    await loadDoors();
  });
});

// ---------------- Controllers ----------------
async function loadControllers() {
  const controllers = await Api.get('/controllers');
  const tbody = document.querySelector('#controllerTable tbody');
  tbody.innerHTML = controllers.map((c) => `
    <tr>
      <td>${escapeHtml(c.name)}</td>
      <td>${escapeHtml(c.model)}</td>
      <td class="mono">${escapeHtml(c.ip_address)}:${c.port}</td>
      <td class="mono">${escapeHtml(c.serial_number || '—')}</td>
      <td><span class="badge ${c.status}">${c.status}</span></td>
      <td class="muted">${c.last_seen ? new Date(c.last_seen).toLocaleString() : '—'}</td>
      <td><button class="link-btn" data-del-controller="${c.id}">Delete</button></td>
    </tr>
  `).join('') || '<tr><td colspan="7" class="muted">Koi controller add nahi hua</td></tr>';

  tbody.querySelectorAll('[data-del-controller]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Ye controller aur uske saare doors delete ho jayenge. Confirm?')) return;
      await Api.del(`/controllers/${btn.dataset.delController}`);
      await loadControllers();
    });
  });
}

document.getElementById('addControllerBtn').addEventListener('click', () => {
  openModal('Add C3-460 Controller', `
    <label>Name <input name="name" required placeholder="e.g. Factory Gate Panel"></label>
    <label>IP Address <input name="ip_address" required placeholder="192.168.1.201"></label>
    <label>Port <input name="port" type="number" value="4370"></label>
    <label>Serial Number <input name="serial_number" placeholder="Panel SN (ADMS mode ke liye)"></label>
    <label>Location <input name="location" placeholder="e.g. Baddi Plant, Gate 2"></label>
  `, async (data) => {
    await Api.post('/controllers', {
      name: data.name,
      ip_address: data.ip_address,
      port: Number(data.port) || 4370,
      serial_number: data.serial_number,
      location: data.location
    });
    await loadControllers();
  });
});

// ---------------- Persons ----------------
async function loadPersons() {
  const persons = await Api.get('/persons');
  const tbody = document.querySelector('#personTable tbody');
  tbody.innerHTML = persons.map((p) => `
    <tr>
      <td>${escapeHtml(p.full_name)}</td>
      <td class="mono">${escapeHtml(p.employee_code || '—')}</td>
      <td class="mono">${escapeHtml(p.card_number || '—')}</td>
      <td>${escapeHtml(p.department || '—')}</td>
      <td><button class="link-btn" data-del-person="${p.id}">Delete</button></td>
    </tr>
  `).join('') || '<tr><td colspan="5" class="muted">Koi person add nahi hua</td></tr>';

  tbody.querySelectorAll('[data-del-person]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this person?')) return;
      await Api.del(`/persons/${btn.dataset.delPerson}`);
      await loadPersons();
    });
  });
}

document.getElementById('addPersonBtn').addEventListener('click', () => {
  openModal('Add Person', `
    <label>Full Name <input name="full_name" required></label>
    <label>Employee Code <input name="employee_code"></label>
    <label>Card Number <input name="card_number"></label>
    <label>Department <input name="department"></label>
  `, async (data) => {
    await Api.post('/persons', data);
    await loadPersons();
  });
});

// ---------------- Users ----------------
async function loadUsers() {
  if (user?.role !== 'admin') {
    document.getElementById('tab-users').innerHTML = '<p class="muted">Sirf admin ye section dekh sakta hai.</p>';
    return;
  }
  const users = await Api.get('/auth/users');
  const tbody = document.querySelector('#userTable tbody');
  tbody.innerHTML = users.map((u) => `
    <tr><td>${escapeHtml(u.username)}</td><td>${escapeHtml(u.full_name || '—')}</td><td>${escapeHtml(u.role)}</td></tr>
  `).join('');
}

document.getElementById('addUserBtn').addEventListener('click', () => {
  openModal('Add Dashboard User', `
    <label>Username <input name="username" required></label>
    <label>Full Name <input name="full_name"></label>
    <label>Password <input name="password" type="password" required minlength="6"></label>
    <label>Role
      <select name="role">
        <option value="operator">Operator</option>
        <option value="admin">Admin</option>
        <option value="viewer">Viewer</option>
      </select>
    </label>
  `, async (data) => {
    await Api.post('/auth/users', data);
    await loadUsers();
  });
});

// ---------------- Events ----------------
function renderEventRow(e) {
  return `<tr>
    <td class="muted">${new Date(e.occurred_at).toLocaleString()}</td>
    <td>${escapeHtml(e.door_name || '—')}</td>
    <td>${escapeHtml(e.person_name || '—')}</td>
    <td>${escapeHtml(e.event_type)}</td>
  </tr>`;
}

async function loadEvents() {
  const events = await Api.get('/events?limit=100');
  document.querySelector('#eventTable tbody').innerHTML = events.map(renderEventRow).join('') || '<tr><td colspan="4" class="muted">Abhi koi event nahi</td></tr>';
}

// ---------------- WebSocket live updates ----------------
function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws`);
  const dot = document.getElementById('wsDot');

  ws.onopen = () => dot.classList.add('live');
  ws.onclose = () => { dot.classList.remove('live'); setTimeout(connectWs, 3000); };
  ws.onerror = () => dot.classList.remove('live');

  ws.onmessage = (msg) => {
    try {
      const payload = JSON.parse(msg.data);
      if (payload.type === 'access_event') {
        const tbody = document.querySelector('#eventTable tbody');
        if (tbody) tbody.insertAdjacentHTML('afterbegin', renderEventRow(payload.data));
      }
    } catch {}
  };
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------------- Init ----------------
(async function init() {
  try {
    await Promise.all([loadDoors(), loadControllers(), loadPersons(), loadEvents(), loadUsers()]);
  } catch (err) {
    console.error(err);
  }
  connectWs();
})();
