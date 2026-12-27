const DB = 'gastos-local';
const STORE = 'estado';
const CLAVE_ESTADO = 'principal';

export function abrirDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function leerRegistro() {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(CLAVE_ESTADO);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

export function escribirRegistro(registro) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(registro, CLAVE_ESTADO);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}
