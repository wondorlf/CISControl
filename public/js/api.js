// Cliente de datos: catálogo, sectores, glosario y contenido.
// Offline-first: guarda una copia en localStorage para arrancar sin red.
const CLAVE = "cisbiblia:cache:v1";

// Los JSON se generan en build (scripts/build-pages.mjs) y se piden con rutas
// relativas: la app funciona igual en la raíz de un dominio que en
// https://usuario.github.io/repo/ (GitHub Pages).
const BASE = new URL("./", document.baseURI);
const datos = (archivo) => new URL(`api/${archivo}`, BASE).href;

let catalogo = null;
let sectores = null;
let glosario = null;
let contenido = null;
let mapeos = null;
let palabrasClave = null;
let origen = "red";
let ultimoError = null;

function leerCache() {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (!crudo) return null;
    const datos = JSON.parse(crudo);
    if (!datos?.catalogo?.salvaguardas?.length) return null;
    return datos;
  } catch {
    return null;
  }
}

function guardarCache() {
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ catalogo, sectores, glosario, contenido, mapeos, palabrasClave, fecha: Date.now() })
    );
  } catch {
    /* sin espacio: seguimos con memoria */
  }
}

async function pedir(ruta, señal) {
  const r = await fetch(ruta, { signal: señal, headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`${ruta}: HTTP ${r.status}`);
  return r.json();
}

export async function cargarDatos({ forzar = false } = {}) {
  if (catalogo && !forzar) return { catalogo, sectores, glosario, contenido, mapeos, palabrasClave, origen };
  const cache = leerCache();
  if (cache && !forzar) {
    catalogo = cache.catalogo;
    sectores = cache.sectores;
    glosario = cache.glosario;
    contenido = cache.contenido;
    mapeos = cache.mapeos || null;
    palabrasClave = cache.palabrasClave || null;
    origen = "cache";
  }
  const control = new AbortController();
  const tiempo = setTimeout(() => control.abort(), 6000);
  try {
    const [c, s, g, guias, map, palabras] = await Promise.all([
      pedir(datos("catalogo.json"), control.signal),
      pedir(datos("sectores.json"), control.signal),
      pedir(datos("glosario.json"), control.signal),
      pedir(datos("contenido.json"), control.signal),
      pedir(datos("mapeos.json"), control.signal),
      pedir(datos("palabras-clave.json"), control.signal),
    ]);
    catalogo = c;
    sectores = s;
    glosario = g;
    contenido = guias;
    mapeos = map;
    palabrasClave = palabras;
    origen = "red";
    ultimoError = null;
    guardarCache();
  } catch (error) {
    ultimoError = error;
    if (!catalogo) throw error;
    origen = "cache";
  } finally {
    clearTimeout(tiempo);
  }
  return { catalogo, sectores, glosario, contenido, mapeos, palabrasClave, origen };
}

export const getCatalogo = () => catalogo;
export const getMapeos = () => mapeos;
export const getPalabrasClave = () => palabrasClave;
export const getSectores = () => sectores;
export const getGlosario = () => glosario;
export const getContenido = () => contenido;
export const getOrigen = () => origen;
export const getError = () => ultimoError;

export async function veredictoEnServidor(payload) {
  const r = await fetch("/api/veredicto", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`El servidor respondió ${r.status}`);
  return r.json();
}

export function perfilPorId(id) {
  return sectores?.perfiles?.find((p) => p.id === id) || sectores?.perfiles?.[0] || null;
}

export function salvaguarda(id) {
  return catalogo?.salvaguardas?.find((s) => s.id === id) || null;
}

export function guia(id) {
  return contenido?.[id] || null;
}

export function controlPorId(id) {
  return catalogo?.controles?.find((c) => c.id === Number(id)) || null;
}

export function termino(id) {
  return glosario?.terminos?.find((t) => t.id === id) || null;
}

export const etiquetaActivo = (clave) => catalogo?.meta?.activos?.[clave] || clave;
