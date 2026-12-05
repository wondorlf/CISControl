// Persistencia local: IndexedDB para estado y blobs de evidencia.
// Si IndexedDB no está disponible, el estado cae a localStorage y las
// evidencias quedan solo en memoria (se avisa en la interfaz).
const DB = "cisbiblia";
const VERSION = 1;
const KV = "kv";
const BLOBS = "blobs";
const LS_KEY = "cisbiblia:estado";

let dbPromise = null;
const memoria = new Map();

export function idbDisponible() {
  return typeof indexedDB !== "undefined";
}

function abrir() {
  if (!idbDisponible()) return Promise.reject(new Error("IndexedDB no disponible"));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
      if (!db.objectStoreNames.contains(BLOBS)) db.createObjectStore(BLOBS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(store, modo, fn) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, modo);
    const os = t.objectStore(store);
    let peticion;
    try {
      peticion = fn(os);
    } catch (e) {
      reject(e);
      return;
    }
    // `get`/`put`/`delete` devuelven un IDBRequest: hay que resolver su
    // `.result` cuando la transacción termina, no el request en sí.
    t.oncomplete = () => resolve(peticion && typeof peticion === "object" && "result" in peticion ? peticion.result : peticion);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const peticion = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export async function guardarEstado(estado) {
  const texto = JSON.stringify(estado);
  try {
    await tx(KV, "readwrite", (os) => os.put(texto, "estado"));
  } catch {
    try {
      localStorage.setItem(LS_KEY, texto);
    } catch {
      /* sin persistencia */
    }
  }
}

export async function leerEstado() {
  try {
    const texto = await tx(KV, "readonly", (os) => os.get("estado"));
    if (texto) return JSON.parse(texto);
  } catch {
    /* sigue abajo */
  }
  try {
    const texto = localStorage.getItem(LS_KEY);
    if (texto) return JSON.parse(texto);
  } catch {
    /* sin datos */
  }
  return null;
}

export async function guardarBlob(clave, blob) {
  memoria.set(clave, blob);
  try {
    await tx(BLOBS, "readwrite", (os) => os.put(blob, clave));
  } catch {
    /* queda en memoria */
  }
}

export async function leerBlob(clave) {
  if (memoria.has(clave)) return memoria.get(clave);
  try {
    const blob = await tx(BLOBS, "readonly", (os) => os.get(clave));
    if (blob) memoria.set(clave, blob);
    return blob || null;
  } catch {
    return null;
  }
}

export async function borrarBlob(clave) {
  memoria.delete(clave);
  try {
    await tx(BLOBS, "readwrite", (os) => os.delete(clave));
  } catch {
    /* nada */
  }
}

export async function borrarTodo() {
  memoria.clear();
  try {
    await tx(KV, "readwrite", (os) => os.clear());
    await tx(BLOBS, "readwrite", (os) => os.clear());
  } catch {
    /* nada */
  }
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    /* nada */
  }
  // Bases antiguas creadas por la versión con acceso por nombre. Se borran
  // para que «limpiar todo» deje el navegador realmente en cero.
  try {
    const db = await abrir();
    db.close();
    dbPromise = null;
    if (indexedDB.databases) {
      const bases = await indexedDB.databases();
      await Promise.all(
        bases
          .filter((base) => base.name && base.name.startsWith(DB))
          .map(
            (base) =>
              new Promise((resolver) => {
                const peticionBorrado = indexedDB.deleteDatabase(base.name);
                peticionBorrado.onsuccess = peticionBorrado.onerror = peticionBorrado.onblocked = () => resolver();
              })
          )
      );
    }
  } catch {
    /* sin soporte para enumerar bases */
  }
}

export async function estimarUso() {
  if (!navigator.storage?.estimate) return null;
  try {
    return await navigator.storage.estimate();
  } catch {
    return null;
  }
}
