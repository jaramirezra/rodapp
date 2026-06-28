/* ===== APP.JS — Lógica principal de RodApp ===== */

let state = {
  movimientos: [],
  plataformas: [],
  currentView: 'dashboard',
  currentPeriod: 'dia',
  modalType: 'ingreso',
  editingId: null,
  selectedPlatformId: null,
  selectedCategoryId: null,
};

const COLORS = ['#00D97E','#3B82F6','#F2A93B','#E5484D','#8B5CF6','#FFC400','#06B6D4','#EC4899','#F2F4F6','#000000'];

/* ===== INIT ===== */
async function init() {
  await seedDefaultPlatforms();
  await reloadData();
  bindEvents();
  setDefaultDateTime();
  render();
}

async function reloadData() {
  state.movimientos = await dbGetAll('movimientos');
  state.plataformas = await dbGetAll('plataformas');
}

function setDefaultDateTime() {
  const now = new Date();
  const fecha = now.toISOString().split('T')[0];
  const hora = now.toTimeString().slice(0,5);
  document.getElementById('inputFecha').value = fecha;
  document.getElementById('inputHora').value = hora;
}

/* ===== FORMAT HELPERS ===== */
function money(n) {
  const rounded = Math.round(n);
  return '$' + rounded.toLocaleString('es-CO');
}
function moneySigned(n, sign) {
  return (sign === '+' ? '+' : '-') + money(Math.abs(n));
}

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function startOfWeek(d) {
  const date = new Date(d);
  const day = date.getDay();
  const diff = (day === 0 ? -6 : 1) - day; // lunes como inicio
  date.setDate(date.getDate() + diff);
  date.setHours(0,0,0,0);
  return date;
}

function filterByPeriod(movs, period) {
  if (period === 'todo') return movs;
  const now = new Date();
  return movs.filter(m => {
    const d = new Date(m.fechaHora);
    if (period === 'dia') {
      return d.toDateString() === now.toDateString();
    }
    if (period === 'semana') {
      const start = startOfWeek(now);
      return d >= start;
    }
    if (period === 'mes') {
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }
    return true;
  });
}

/* ===== VIEW SWITCHING ===== */
function switchView(view) {
  state.currentView = view;
  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  document.getElementById('view-' + view).classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  document.getElementById('periodBar').classList.toggle('hidden', view !== 'dashboard' && view !== 'historial');
  closeDrawer();
  render();
}

/* ===== RENDER ===== */
function render() {
  if (state.currentView === 'dashboard') renderDashboard();
  if (state.currentView === 'historial') renderHistorial();
  if (state.currentView === 'plataformas') renderPlatformManage();
}

function renderDashboard() {
  const movs = filterByPeriod(state.movimientos, state.currentPeriod);
  const ingresos = movs.filter(m => m.tipo === 'ingreso');
  const gastos = movs.filter(m => m.tipo === 'gasto');

  const totalIngresos = ingresos.reduce((s,m) => s + m.monto, 0);
  const totalGastos = gastos.reduce((s,m) => s + m.monto, 0);
  const neto = totalIngresos - totalGastos;

  document.getElementById('heroNeto').textContent = money(neto);
  document.getElementById('heroNeto').style.color = neto >= 0 ? 'var(--text)' : 'var(--down)';
  document.getElementById('heroIngresos').textContent = moneySigned(totalIngresos, '+');
  document.getElementById('heroGastos').textContent = moneySigned(totalGastos, '-');

  const totalKm = ingresos.reduce((s,m) => s + (m.km || 0), 0);
  const porKm = totalKm > 0 ? (totalIngresos / totalKm) : 0;
  const porViaje = ingresos.length > 0 ? (totalIngresos / ingresos.length) : 0;

  document.getElementById('metricKm').textContent = totalKm > 0 ? money(porKm) : '—';
  document.getElementById('metricKmTotal').textContent = totalKm > 0 ? totalKm.toFixed(1) + ' km' : '0 km';
  document.getElementById('metricViajes').textContent = ingresos.length;
  document.getElementById('metricPorViaje').textContent = porViaje > 0 ? money(porViaje) : '—';

  // barra de rendimiento $/km — referencia visual: 1000-3500 COP/km es rango típico
  const pct = Math.min(100, Math.max(0, ((porKm - 500) / (3000 - 500)) * 100));
  document.getElementById('metricKmBar').style.width = pct + '%';
  document.getElementById('metricKmBar').style.background = porKm >= 1500 ? 'var(--up)' : (porKm >= 800 ? 'var(--amber)' : 'var(--down)');

  renderPlatformBreakdown(ingresos);
  renderExpenseBreakdown(gastos);
}

function renderPlatformBreakdown(ingresos) {
  const el = document.getElementById('platformBreakdown');
  if (ingresos.length === 0) {
    el.innerHTML = '<div class="empty-state">Sin ingresos registrados en este período</div>';
    return;
  }
  const byPlatform = {};
  ingresos.forEach(m => {
    const key = m.plataforma || 'Sin definir';
    if (!byPlatform[key]) byPlatform[key] = { total: 0, count: 0, km: 0 };
    byPlatform[key].total += m.monto;
    byPlatform[key].count += 1;
    byPlatform[key].km += (m.km || 0);
  });
  const sorted = Object.entries(byPlatform).sort((a,b) => b[1].total - a[1].total);
  el.innerHTML = sorted.map(([name, data]) => {
    const plat = state.plataformas.find(p => p.nombre === name);
    const color = plat ? plat.color : '#586472';
    return `<div class="platform-row">
      <span class="platform-dot" style="background:${color}"></span>
      <div style="flex:1;">
        <div class="platform-row-name">${escapeHtml(name)}</div>
        <div class="platform-row-sub">${data.count} viaje${data.count !== 1 ? 's' : ''}${data.km > 0 ? ' · ' + data.km.toFixed(1) + ' km' : ''}</div>
      </div>
      <div class="platform-row-amount" style="color:var(--up)">${money(data.total)}</div>
    </div>`;
  }).join('');
}

function renderExpenseBreakdown(gastos) {
  const el = document.getElementById('expenseBreakdown');
  if (gastos.length === 0) {
    el.innerHTML = '<div class="empty-state">Sin gastos registrados en este período</div>';
    return;
  }
  const byCategory = {};
  gastos.forEach(m => {
    const key = m.categoria || 'otro';
    if (!byCategory[key]) byCategory[key] = 0;
    byCategory[key] += m.monto;
  });
  const sorted = Object.entries(byCategory).sort((a,b) => b[1] - a[1]);
  el.innerHTML = sorted.map(([catId, total]) => {
    const cat = EXPENSE_CATEGORIES.find(c => c.id === catId) || { nombre: catId, icon: '📦' };
    return `<div class="platform-row">
      <span style="font-size:16px;">${cat.icon}</span>
      <div style="flex:1;">
        <div class="platform-row-name">${escapeHtml(cat.nombre)}</div>
      </div>
      <div class="platform-row-amount" style="color:var(--down)">${money(total)}</div>
    </div>`;
  }).join('');
}

function renderHistorial() {
  const movs = filterByPeriod(state.movimientos, state.currentPeriod)
    .slice()
    .sort((a,b) => new Date(b.fechaHora) - new Date(a.fechaHora));

  const el = document.getElementById('historialList');
  if (movs.length === 0) {
    el.innerHTML = '<div class="empty-state">No hay movimientos en este período</div>';
    return;
  }

  let html = '';
  let lastDay = null;
  movs.forEach(m => {
    const d = new Date(m.fechaHora);
    const dayKey = d.toDateString();
    if (dayKey !== lastDay) {
      lastDay = dayKey;
      html += `<div class="hist-day-label">${formatDayLabel(d)}</div>`;
    }
    const isIngreso = m.tipo === 'ingreso';
    const icon = isIngreso ? '↑' : '↓';
    const time = d.toTimeString().slice(0,5);
    let subtitle = '';
    if (isIngreso) {
      subtitle = (m.plataforma || 'Sin plataforma') + (m.km ? ` · ${m.km} km` : '') + ' · ' + time;
    } else {
      const cat = EXPENSE_CATEGORIES.find(c => c.id === m.categoria);
      subtitle = (cat ? cat.nombre : 'Otro') + ' · ' + time;
    }
    html += `<div class="hist-item" data-id="${m.id}">
      <div class="hist-icon ${isIngreso ? 'up' : 'down'}">${icon}</div>
      <div class="hist-info">
        <div class="hist-title">${escapeHtml(m.notas) || (isIngreso ? (m.plataforma || 'Ingreso') : 'Gasto')}</div>
        <div class="hist-sub">${escapeHtml(subtitle)}</div>
      </div>
      <div class="hist-amount ${isIngreso ? 'up' : 'down'}">${isIngreso ? '+' : '-'}${money(m.monto)}</div>
    </div>`;
  });
  el.innerHTML = html;

  el.querySelectorAll('.hist-item').forEach(item => {
    item.addEventListener('click', () => openEditModal(parseInt(item.dataset.id)));
  });
}

function formatDayLabel(d) {
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate()-1);
  if (d.toDateString() === today.toDateString()) return 'Hoy';
  if (d.toDateString() === yesterday.toDateString()) return 'Ayer';
  return d.toLocaleDateString('es-CO', { weekday:'long', day:'numeric', month:'long' });
}

function renderPlatformManage() {
  const el = document.getElementById('platformManageList');
  el.innerHTML = state.plataformas.map(p => `
    <div class="platform-manage-row">
      <span class="platform-dot" style="background:${p.color}"></span>
      <span class="platform-row-name">${escapeHtml(p.nombre)}</span>
      <button class="btn-remove-platform" data-id="${p.id}">Quitar</button>
    </div>
  `).join('');

  el.querySelectorAll('.btn-remove-platform').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = parseInt(btn.dataset.id);
      if (confirm('¿Quitar esta plataforma? Los movimientos ya registrados con ella no se borran.')) {
        await dbDelete('plataformas', id);
        await reloadData();
        renderPlatformManage();
        showToast('Plataforma eliminada');
      }
    });
  });
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/* ===== MODAL: NUEVO MOVIMIENTO ===== */
function openNewModal() {
  state.editingId = null;
  state.modalType = 'ingreso';
  state.selectedPlatformId = null;
  state.selectedCategoryId = null;

  document.getElementById('modalTitle').textContent = 'Nuevo movimiento';
  document.getElementById('btnEliminar').style.display = 'none';
  document.getElementById('inputMonto').value = '';
  document.getElementById('inputKm').value = '';
  document.getElementById('inputNotas').value = '';
  setDefaultDateTime();
  setModalType('ingreso');
  renderPlatformChips();
  renderCategoryChips();
  showModal();
}

function openEditModal(id) {
  const mov = state.movimientos.find(m => m.id === id);
  if (!mov) return;

  state.editingId = id;
  state.modalType = mov.tipo;
  document.getElementById('modalTitle').textContent = 'Editar movimiento';
  document.getElementById('btnEliminar').style.display = 'block';
  document.getElementById('inputMonto').value = mov.monto;
  document.getElementById('inputKm').value = mov.km || '';
  document.getElementById('inputNotas').value = mov.notas || '';

  const d = new Date(mov.fechaHora);
  document.getElementById('inputFecha').value = d.toISOString().split('T')[0];
  document.getElementById('inputHora').value = d.toTimeString().slice(0,5);

  setModalType(mov.tipo);

  const plat = state.plataformas.find(p => p.nombre === mov.plataforma);
  state.selectedPlatformId = plat ? plat.id : null;
  state.selectedCategoryId = mov.categoria || null;

  renderPlatformChips();
  renderCategoryChips();
  showModal();
}

function setModalType(type) {
  state.modalType = type;
  document.querySelectorAll('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === type));
  document.getElementById('groupPlatform').classList.toggle('hidden', type !== 'ingreso');
  document.getElementById('groupKm').classList.toggle('hidden', type !== 'ingreso');
  document.getElementById('groupCategoria').classList.toggle('hidden', type !== 'gasto');
}

function renderPlatformChips() {
  const el = document.getElementById('platformChips');
  el.innerHTML = state.plataformas.map(p => `
    <button class="chip ${state.selectedPlatformId === p.id ? 'active' : ''}" data-id="${p.id}" type="button">
      <span class="chip-dot" style="background:${p.color}"></span>${escapeHtml(p.nombre)}
    </button>
  `).join('');
  el.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.selectedPlatformId = parseInt(chip.dataset.id);
      renderPlatformChips();
    });
  });
}

function renderCategoryChips() {
  const el = document.getElementById('categoryChips');
  el.innerHTML = EXPENSE_CATEGORIES.map(c => `
    <button class="chip ${state.selectedCategoryId === c.id ? 'active' : ''}" data-id="${c.id}" type="button">
      ${c.icon} ${escapeHtml(c.nombre)}
    </button>
  `).join('');
  el.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.selectedCategoryId = chip.dataset.id;
      renderCategoryChips();
    });
  });
}

async function saveMovimiento() {
  const monto = parseFloat(document.getElementById('inputMonto').value);
  if (!monto || monto <= 0) {
    showToast('Ingresa un monto válido');
    return;
  }

  const fecha = document.getElementById('inputFecha').value;
  const hora = document.getElementById('inputHora').value || '00:00';
  const fechaHora = new Date(`${fecha}T${hora}`).toISOString();

  const km = parseFloat(document.getElementById('inputKm').value) || null;
  const notas = document.getElementById('inputNotas').value.trim();

  if (state.modalType === 'ingreso' && !state.selectedPlatformId) {
    showToast('Selecciona una plataforma');
    return;
  }
  if (state.modalType === 'gasto' && !state.selectedCategoryId) {
    showToast('Selecciona una categoría');
    return;
  }

  const plat = state.plataformas.find(p => p.id === state.selectedPlatformId);

  const obj = {
    tipo: state.modalType,
    monto,
    fechaHora,
    notas,
    plataforma: state.modalType === 'ingreso' ? (plat ? plat.nombre : null) : null,
    km: state.modalType === 'ingreso' ? km : null,
    categoria: state.modalType === 'gasto' ? state.selectedCategoryId : null,
  };

  if (state.editingId) {
    obj.id = state.editingId;
    await dbPut('movimientos', obj);
    showToast('Movimiento actualizado');
  } else {
    await dbAdd('movimientos', obj);
    showToast(state.modalType === 'ingreso' ? 'Ingreso guardado' : 'Gasto guardado');
  }

  await reloadData();
  closeModal();
  render();
}

async function deleteMovimiento() {
  if (!state.editingId) return;
  if (!confirm('¿Eliminar este movimiento?')) return;
  await dbDelete('movimientos', state.editingId);
  await reloadData();
  closeModal();
  render();
  showToast('Movimiento eliminado');
}

function showModal() {
  document.getElementById('modalOverlay').classList.remove('hidden');
}
function closeModal() {
  document.getElementById('modalOverlay').classList.add('hidden');
}

/* ===== MODAL: NUEVA PLATAFORMA ===== */
let selectedColor = COLORS[0];

function openPlatformModal() {
  selectedColor = COLORS[0];
  document.getElementById('inputPlatformName').value = '';
  renderColorChips();
  document.getElementById('platformModalOverlay').classList.remove('hidden');
}
function closePlatformModal() {
  document.getElementById('platformModalOverlay').classList.add('hidden');
}
function renderColorChips() {
  const el = document.getElementById('colorChips');
  el.innerHTML = COLORS.map(c => `
    <button class="color-chip ${selectedColor === c ? 'active' : ''}" data-color="${c}" style="background:${c}" type="button"></button>
  `).join('');
  el.querySelectorAll('.color-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      selectedColor = chip.dataset.color;
      renderColorChips();
    });
  });
}
async function savePlatform() {
  const nombre = document.getElementById('inputPlatformName').value.trim();
  if (!nombre) {
    showToast('Escribe un nombre');
    return;
  }
  await dbAdd('plataformas', { nombre, color: selectedColor, sistema: false });
  await reloadData();
  closePlatformModal();
  renderPlatformManage();
  showToast('Plataforma agregada');
}

/* ===== TOAST ===== */
let toastTimeout = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add('hidden'), 2200);
}

/* ===== DRAWER ===== */
function openDrawer() {
  document.getElementById('drawer').classList.remove('hidden');
  document.getElementById('drawerOverlay').classList.remove('hidden');
}
function closeDrawer() {
  document.getElementById('drawer').classList.add('hidden');
  document.getElementById('drawerOverlay').classList.add('hidden');
}

/* ===== EXPORT / IMPORT ===== */
async function handleExport() {
  const data = await exportBackup();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const fecha = todayISO();
  a.href = url;
  a.download = `rodapp-respaldo-${fecha}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Respaldo descargado');
}

function handleImportFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!confirm('Esto reemplazará TODOS tus datos actuales con los del respaldo. ¿Continuar?')) return;
      await importBackup(data);
      await reloadData();
      render();
      showToast('Respaldo restaurado');
    } catch (err) {
      showToast('Archivo inválido');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

async function handleClearAll() {
  if (!confirm('Esto borrará TODOS tus movimientos y plataformas permanentemente. ¿Estás seguro?')) return;
  if (!confirm('Última confirmación: no hay forma de recuperar esto sin un respaldo. ¿Borrar todo?')) return;
  await dbClearAll();
  await seedDefaultPlatforms();
  await reloadData();
  render();
  showToast('Todos los datos fueron borrados');
}

/* ===== EVENTS ===== */
function bindEvents() {
  document.getElementById('btnFab').addEventListener('click', openNewModal);
  document.getElementById('btnCloseModal').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'modalOverlay') closeModal();
  });
  document.getElementById('btnGuardar').addEventListener('click', saveMovimiento);
  document.getElementById('btnEliminar').addEventListener('click', deleteMovimiento);

  document.querySelectorAll('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => setModalType(btn.dataset.type));
  });

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.querySelectorAll('.drawer-item').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('btnMenu').addEventListener('click', openDrawer);
  document.getElementById('drawerOverlay').addEventListener('click', closeDrawer);

  document.querySelectorAll('.period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.currentPeriod = btn.dataset.period;
      document.querySelectorAll('.period-btn').forEach(b => b.classList.toggle('active', b === btn));
      render();
    });
  });

  document.getElementById('btnAddPlatform').addEventListener('click', openPlatformModal);
  document.getElementById('btnClosePlatformModal').addEventListener('click', closePlatformModal);
  document.getElementById('platformModalOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'platformModalOverlay') closePlatformModal();
  });
  document.getElementById('btnSavePlatform').addEventListener('click', savePlatform);

  document.getElementById('btnExport').addEventListener('click', handleExport);
  document.getElementById('btnImport').addEventListener('click', () => document.getElementById('fileImport').click());
  document.getElementById('fileImport').addEventListener('change', handleImportFile);
  document.getElementById('btnClearAll').addEventListener('click', handleClearAll);
}

/* ===== START ===== */
window.addEventListener('DOMContentLoaded', init);

/* ===== PWA: Service Worker ===== */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
