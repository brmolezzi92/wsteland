import { io } from 'https://esm.run/socket.io-client';
import { invoke } from 'https://esm.run/@tauri-apps/api/core';
import { listen }  from 'https://esm.run/@tauri-apps/api/event';

// ── State ────────────────────────────────────────────────────────────────────
let socket = null;
let metrics = null;
let spells  = {};
let classes = {};
let config  = {};
let selectedSpell = null;
let selectedClass = null;

// ── Tabs ─────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(t => {
  t.addEventListener('click', () => {
    document.querySelectorAll('.tab,.tab-panel').forEach(el => el.classList.remove('active'));
    t.classList.add('active');
    document.getElementById('panel-' + t.dataset.tab).classList.add('active');
    if (t.dataset.tab === 'spells')  requestSpells();
    if (t.dataset.tab === 'classes') requestClasses();
    if (t.dataset.tab === 'config')  requestConfig();
  });
});

// ── Server launch events (Tauri) ─────────────────────────────────────────────
await listen('status', e => {
  if (e.payload === 'running') setTimeout(connectAdmin, 1500);
});

// ── Connect to admin socket ───────────────────────────────────────────────────
function connectAdmin() {
  const url   = document.getElementById('serverUrl').value.trim()   || 'http://localhost:8787';
  const token = document.getElementById('adminToken').value.trim() || 'cambiame';
  localStorage.setItem('adminUrl',   url);
  localStorage.setItem('adminToken', token);

  if (socket) socket.disconnect();
  socket = io(url + '/admin', { auth: { token }, transports: ['websocket'] });

  socket.on('connect', () => {
    setStatus(true);
    socket.emit('get_spells');
    socket.emit('get_classes');
    socket.emit('get_config');
  });
  socket.on('disconnect', () => setStatus(false));

  socket.on('metrics', m => { metrics = m; renderMetrics(); });
  socket.on('spells',  s => { spells = s;  renderSpells(); });
  socket.on('classes', c => { classes = c; renderClasses(); });
  socket.on('config',  c => { config = c;  renderConfig(); });
  socket.on('save_ok', w => showToast(`✓ ${w} guardado en disco`));
  socket.on('save_err', e => showToast(`✗ Error: ${e}`, true));
}
window.connectAdmin = connectAdmin;

function setStatus(on) {
  document.getElementById('dot').className   = 'dot ' + (on ? 'on' : 'off');
  document.getElementById('lbl').className   = 'lbl ' + (on ? 'on' : 'off');
  document.getElementById('lbl').textContent = on ? 'CONECTADO' : 'DESCONECTADO';
}

// Auto-connect restore
const savedUrl   = localStorage.getItem('adminUrl');
const savedToken = localStorage.getItem('adminToken');
if (savedUrl)   document.getElementById('serverUrl').value  = savedUrl;
if (savedToken) document.getElementById('adminToken').value = savedToken;

// ── Server launcher (Tauri) ───────────────────────────────────────────────────
window.startServer = async () => {
  const path = document.getElementById('serverPath').value.trim();
  if (!path) return;
  localStorage.setItem('serverPath', path);
  try { await invoke('start_server', { path }); } catch(e) { showToast('Error: ' + e, true); }
};
window.stopServer = async () => {
  try { await invoke('stop_server'); } catch(e) {}
};
const savedPath = localStorage.getItem('serverPath');
if (savedPath) document.getElementById('serverPath').value = savedPath;

await listen('tunnel-url', e => {
  const url = e.payload;
  if (url) document.getElementById('tunnelUrl').value = url;
});
window.copyTunnel = () => {
  const v = document.getElementById('tunnelUrl').value;
  if (v) { navigator.clipboard.writeText(v); showToast('URL copiada'); }
};

// ── JUGADORES tab ─────────────────────────────────────────────────────────────
function renderMetrics() {
  if (!metrics) return;
  document.getElementById('stat-online').textContent  = metrics.playersOnline ?? 0;
  document.getElementById('stat-duels').textContent   = metrics.duels?.length ?? 0;
  document.getElementById('stat-uptime').textContent  = fmtUptime(metrics.uptimeSec);
  document.getElementById('stat-tick').textContent    = (metrics.tickRate ?? 0) + ' Hz';

  const tbody = document.getElementById('players-tbody');
  tbody.innerHTML = '';
  for (const p of (metrics.players ?? [])) {
    const hpPct = Math.round(p.hp / p.maxHp * 100);
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${p.username}</td>
      <td>${p.classId}</td>
      <td>${p.zoneName}</td>
      <td>
        <span style="color:${hpPct < 30 ? 'var(--red)' : 'var(--green)'}">${p.hp}/${p.maxHp}</span>
        <div class="hp-bar"><div class="hp-fill${hpPct<30?' low':''}" style="width:${hpPct}%"></div></div>
      </td>
      <td>${p.ping}ms</td>
      <td><span class="badge ${p.inDuel ? 'duel' : 'world'}">${p.inDuel ? 'DUELO' : 'MUNDO'}</span></td>
      <td><button class="btn btn-red btn-sm" onclick="kick('${p.userId}')">KICK</button></td>`;
    tbody.appendChild(row);
  }

  renderRooms();
}

window.kick = (uid) => { if (socket) socket.emit('kick', { userId: uid }); };

function fmtUptime(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return `${h}h ${m}m ${ss}s`;
}

// ── SALAS tab ─────────────────────────────────────────────────────────────────
function renderRooms() {
  if (!metrics) return;
  const duels = metrics.duels ?? [];
  const el = document.getElementById('rooms-1v1');
  el.innerHTML = '';
  if (!duels.length) {
    el.innerHTML = '<div class="room-empty">Sin duelos activos</div>';
  } else {
    for (const d of duels) {
      const card = document.createElement('div');
      card.className = 'room-card';
      const dur = Math.floor((Date.now() - d.startedAt) / 1000);
      card.innerHTML = `
        <div class="room-id">DUELO · ${fmtDur(dur)}</div>
        <div class="room-player"><span>${d.a.username}</span><span class="hp">${d.a.hp} HP</span></div>
        <div class="room-player"><span>${d.b.username}</span><span class="hp">${d.b.hp} HP</span></div>`;
      el.appendChild(card);
    }
  }
}
function fmtDur(s) { return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`; }

// ── CONFIG tab ────────────────────────────────────────────────────────────────
function requestConfig() { if (socket) socket.emit('get_config'); }
function renderConfig() {
  if (!config) return;
  document.getElementById('cfg-tick').textContent     = config.tickRate;
  document.getElementById('cfg-snap').textContent     = config.snapshotRate;
  document.getElementById('cfg-admin').textContent    = config.adminRate;
  document.getElementById('cfg-cdcap').value          = config.spellCdCap ?? 1;
}
window.saveCdCap = () => {
  const v = parseFloat(document.getElementById('cfg-cdcap').value);
  if (!socket || isNaN(v) || v <= 0) return;
  socket.emit('set_config', { field: 'spellCdCap', value: v });
};

// ── SPELLS tab ────────────────────────────────────────────────────────────────
function requestSpells() { if (socket) socket.emit('get_spells'); }

function renderSpells() {
  const list = document.getElementById('spell-list');
  list.innerHTML = '';
  for (const [id, sp] of Object.entries(spells)) {
    const el = document.createElement('div');
    el.className = 'spell-item' + (id === selectedSpell ? ' active' : '');
    el.dataset.id = id;
    el.innerHTML = `<div class="s-name">${sp.name}</div><div class="s-id">${id}</div>`;
    el.onclick = () => selectSpell(id);
    list.appendChild(el);
  }
  if (selectedSpell) renderSpellDetail(selectedSpell);
}

function selectSpell(id) {
  selectedSpell = id;
  document.querySelectorAll('.spell-item').forEach(el => el.classList.toggle('active', el.dataset.id === id));
  renderSpellDetail(id);
}

const NUM_FIELDS = ['energy_cost','cooldown','damage_base','heal_base','heal_multiplier',
  'aoe_radius','range','cc_duration','shield','shield_duration','invisible_duration'];
const STR_FIELDS = ['damage_type','effect','cc'];

function renderSpellDetail(id) {
  const sp = spells[id]; if (!sp) return;
  const el = document.getElementById('spell-detail');
  el.innerHTML = `<h2>${sp.name} <span style="color:var(--dim);font-size:12px">${id}</span></h2>
  <div class="field-grid" id="spell-fields"></div>
  <div class="save-row">
    <button class="btn btn-green" onclick="saveSpells()">GUARDAR EN DISCO</button>
    <span class="save-note">Los cambios se aplican en vivo. Guardar persiste al reiniciar.</span>
  </div>`;

  const grid = document.getElementById('spell-fields');

  // Numeric fields
  for (const f of NUM_FIELDS) {
    if (!(f in sp)) continue;
    const row = mkField(f, 'number', sp[f], val => {
      if (socket) socket.emit('set_spell', { spellId: id, field: f, value: parseFloat(val) });
    });
    grid.appendChild(row);
  }
  // String fields
  for (const f of STR_FIELDS) {
    if (!(f in sp)) continue;
    const row = mkField(f, 'text', sp[f], val => {
      if (socket) socket.emit('set_spell', { spellId: id, field: f, value: val });
    });
    grid.appendChild(row);
  }
  // Desc (full width)
  const desc = document.createElement('div');
  desc.className = 'field-row desc-field';
  desc.innerHTML = `<label>desc</label><textarea>${sp.desc ?? ''}</textarea>`;
  desc.querySelector('textarea').addEventListener('change', e => {
    if (socket) socket.emit('set_spell', { spellId: id, field: 'desc', value: e.target.value });
  });
  grid.appendChild(desc);
}

function mkField(label, type, value, onChange) {
  const row = document.createElement('div');
  row.className = 'field-row';
  row.innerHTML = `<label>${label}</label><input type="${type}" value="${value ?? ''}">`;
  row.querySelector('input').addEventListener('change', e => onChange(e.target.value));
  return row;
}

window.saveSpells = () => { if (socket) socket.emit('save_spells'); };

// ── CLASSES tab ───────────────────────────────────────────────────────────────
function requestClasses() { if (socket) socket.emit('get_classes'); }

function renderClasses() {
  const list = document.getElementById('class-list');
  list.innerHTML = '';
  for (const [id, cls] of Object.entries(classes)) {
    const el = document.createElement('div');
    el.className = 'class-item' + (id === selectedClass ? ' active' : '');
    el.dataset.id = id;
    el.innerHTML = `<div class="c-name">${cls.name}</div><div class="c-role">${cls.role}</div>`;
    el.onclick = () => selectClass(id);
    list.appendChild(el);
  }
  if (selectedClass) renderClassDetail(selectedClass);
}

function selectClass(id) {
  selectedClass = id;
  document.querySelectorAll('.class-item').forEach(el => el.classList.toggle('active', el.dataset.id === id));
  renderClassDetail(id);
}

const STAT_FIELDS = ['max_hp','max_energy','energy_regen','base_damage','armor','move_time_multiplier'];

function renderClassDetail(id) {
  const cls = classes[id]; if (!cls) return;
  const el = document.getElementById('class-detail');

  // Stats section
  const statsHtml = STAT_FIELDS.map(f => `
    <div class="field-row">
      <label>${f}</label>
      <input type="number" value="${cls.stats[f] ?? 0}" data-field="${f}">
    </div>`).join('');

  // Spells section
  const tagsHtml = (cls.spells ?? []).map(sid => `
    <div class="spell-tag">
      <span>${spells[sid]?.name ?? sid}</span>
      <span class="remove" onclick="removeSpell('${id}','${sid}')">×</span>
    </div>`).join('');

  const spellOptions = Object.entries(spells)
    .filter(([sid]) => !cls.spells.includes(sid))
    .map(([sid, sp]) => `<option value="${sid}">${sp.name}</option>`).join('');

  el.innerHTML = `
    <h2>${cls.name} <span style="color:var(--dim);font-size:11px">${cls.role}</span></h2>

    <div>
      <div class="section-title">ESTADÍSTICAS</div>
      <div class="stats-edit">${statsHtml}</div>
    </div>

    <div class="spells-assign">
      <div class="section-title">HECHIZOS ASIGNADOS</div>
      <div class="spell-tag-list" id="tag-list-${id}">${tagsHtml}</div>
      <div class="add-spell-row">
        <select id="add-select-${id}">
          <option value="">— Agregar hechizo —</option>
          ${spellOptions}
        </select>
        <button class="btn btn-amber btn-sm" onclick="addSpell('${id}')">AGREGAR</button>
      </div>
    </div>

    <div class="save-row">
      <button class="btn btn-green" onclick="saveClasses()">GUARDAR EN DISCO</button>
      <span class="save-note">Cambios en vivo. Guardar persiste al reiniciar.</span>
    </div>`;

  // Stat change listeners
  el.querySelectorAll('.stats-edit input').forEach(input => {
    input.addEventListener('change', e => {
      if (socket) socket.emit('set_class_stat', { classId: id, field: e.target.dataset.field, value: parseFloat(e.target.value) });
    });
  });
}

window.removeSpell = (classId, spellId) => {
  const cls = classes[classId]; if (!cls) return;
  cls.spells = cls.spells.filter(s => s !== spellId);
  if (socket) socket.emit('set_class_spells', { classId, spells: cls.spells });
};

window.addSpell = (classId) => {
  const sel = document.getElementById('add-select-' + classId);
  const spellId = sel.value; if (!spellId) return;
  const cls = classes[classId]; if (!cls) return;
  if (!cls.spells.includes(spellId)) cls.spells = [...cls.spells, spellId];
  if (socket) socket.emit('set_class_spells', { classId, spells: cls.spells });
  sel.value = '';
};

window.saveClasses = () => { if (socket) socket.emit('save_classes'); };

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(msg, err = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.background = err ? 'var(--red)' : 'var(--green)';
  t.style.opacity = '1';
  setTimeout(() => t.style.opacity = '0', 2500);
}
