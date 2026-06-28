/* ===== DB.JS — Capa de almacenamiento local (IndexedDB) ===== */
/* Todo se guarda en el dispositivo. Nada sale a internet. */

const DB_NAME = 'rodapp_db';
const DB_VERSION = 1;
let dbInstance = null;

function openDB() {
  return new Promise((resolve, reject) => {
    if (dbInstance) return resolve(dbInstance);
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;

      if (!db.objectStoreNames.contains('movimientos')) {
        const store = db.createObjectStore('movimientos', { keyPath: 'id', autoIncrement: true });
        store.createIndex('fecha', 'fechaHora', { unique: false });
        store.createIndex('tipo', 'tipo', { unique: false });
        store.createIndex('plataforma', 'plataforma', { unique: false });
      }

      if (!db.objectStoreNames.contains('plataformas')) {
        const pStore = db.createObjectStore('plataformas', { keyPath: 'id', autoIncrement: true });
        pStore.createIndex('nombre', 'nombre', { unique: false });
      }
    };

    req.onsuccess = (e) => {
      dbInstance = e.target.result;
      resolve(dbInstance);
    };

    req.onerror = (e) => reject(e.target.error);
  });
}

async function seedDefaultPlatforms() {
  const existing = await dbGetAll('plataformas');
  if (existing.length > 0) return;

  const defaults = [
    { nombre: 'Uber', color: '#000000', sistema: true },
    { nombre: 'Picap', color: '#FFC400', sistema: true },
    { nombre: 'inDriver', color: '#3B82F6', sistema: true },
    { nombre: 'Didi', color: '#F2A93B', sistema: true },
    { nombre: 'Cabify', color: '#8B5CF6', sistema: true },
    { nombre: 'Particular', color: '#00D97E', sistema: true },
  ];
  for (const p of defaults) {
    await dbAdd('plataformas', p);
  }
}

const EXPENSE_CATEGORIES = [
  { id: 'gasolina', nombre: 'Gasolina', icon: '⛽' },
  { id: 'mantenimiento', nombre: 'Mantenimiento', icon: '🔧' },
  { id: 'parqueadero', nombre: 'Parqueadero', icon: '🅿️' },
  { id: 'peajes', nombre: 'Peajes', icon: '🛣️' },
  { id: 'comida', nombre: 'Comida', icon: '🍽️' },
  { id: 'lavado', nombre: 'Lavado', icon: '🚿' },
  { id: 'otro', nombre: 'Otro', icon: '📦' },
];

function dbAdd(storeName, obj) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).add(obj);
    req.onsuccess = () => resolve(req.result);
    req.onerror = (e) => reject(e.target.error);
  }));
}

function dbPut(storeName, obj) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(obj);
    req.onsuccess = () => resolve(req.result);
    req.onerror = (e) => reject(e.target.error);
  }));
}

function dbDelete(storeName, id) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = (e) => reject(e.target.error);
  }));
}

function dbGetAll(storeName) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = (e) => reject(e.target.error);
  }));
}

function dbClearAll() {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(['movimientos', 'plataformas'], 'readwrite');
    tx.objectStore('movimientos').clear();
    tx.objectStore('plataformas').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  }));
}

async function exportBackup() {
  const movimientos = await dbGetAll('movimientos');
  const plataformas = await dbGetAll('plataformas');
  return {
    app: 'RodApp',
    version: 1,
    exportedAt: new Date().toISOString(),
    movimientos,
    plataformas
  };
}

async function importBackup(data) {
  if (!data || !Array.isArray(data.movimientos) || !Array.isArray(data.plataformas)) {
    throw new Error('Archivo de respaldo inválido');
  }
  await dbClearAll();
  const db = await openDB();

  for (const p of data.plataformas) {
    const { id, ...rest } = p;
    await dbAdd('plataformas', rest);
  }
  for (const m of data.movimientos) {
    const { id, ...rest } = m;
    await dbAdd('movimientos', rest);
  }
}
