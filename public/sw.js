// Service Worker propio (sin Workbox). Objetivo: que consulta, checklist,
// guía, evidencias y veredicto funcionen sin conexión.
//
// Todas las rutas se resuelven contra el scope del SW, así funciona igual en
// la raíz de un dominio que en https://usuario.github.io/repo/.
const VERSION = "cisbiblia-v18";
const BASE = self.registration.scope;
const url = (ruta) => new URL(ruta, BASE).href;

const SHELL = [
  "",
  "index.html",
  "manifest.webmanifest",
  "css/tokens.css",
  "css/app.css",
  "css/print.css",
  "js/app.js",
  "js/api.js",
  "js/db.js",
  "js/store.js",
  "js/ui.js",
  "js/icons.js",
  "js/calc.js",
  "js/bus.js",
  "js/busqueda.js",
  "js/respaldo.js",
  "js/resultado.js",
  "js/sector.js",
  "js/acciones.js",
  "js/views/inicio.js",
  "js/views/biblia.js",
  "js/views/mapeos.js",
  "js/views/checklist.js",
  "js/views/guia.js",
  "js/views/evidencias.js",
  "js/views/veredicto.js",
  "js/views/ajustes.js",
  "js/views/onboarding.js",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-180.png",
  "icons/icon-maskable-512.png",
].map(url);

// JSON generados por scripts/build-pages.mjs para funcionar sin servidor Node.
const DATOS = [
  "api/catalogo.json",
  "api/sectores.json",
  "api/glosario.json",
  "api/contenido.json",
  "api/mapeos.json",
  "api/palabras-clave.json",
].map(url);

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

async function redPrimero(request, cacheName) {
  try {
    const respuesta = await fetch(request);
    if (respuesta && respuesta.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, respuesta.clone());
    }
    return respuesta;
  } catch {
    const cache = await caches.open(cacheName);
    return (await cache.match(request)) || (await caches.match(url("index.html")));
  }
}

async function cachePrimero(request) {
  const cache = await caches.open(VERSION);
  const guardada = await cache.match(request);
  if (guardada) {
    fetch(request)
      .then((r) => r.ok && cache.put(request, r.clone()))
      .catch(() => undefined);
    return guardada;
  }
  const respuesta = await fetch(request);
  if (respuesta.ok) cache.put(request, respuesta.clone());
  return respuesta;
}

async function datosActualizados(request) {
  const cache = await caches.open(VERSION);
  const guardada = await cache.match(request);
  const red = fetch(request)
    .then((r) => {
      if (r.ok) cache.put(request, r.clone());
      return r;
    })
    .catch(() => null);
  return guardada || (await red) || Response.error();
}

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    evento.respondWith(redPrimero(request, VERSION));
    return;
  }
  if (DATOS.includes(request.url)) {
    evento.respondWith(datosActualizados(request));
    return;
  }
  if (request.url.startsWith(new URL("api/", BASE).href)) return;
  evento.respondWith(cachePrimero(request));
});

self.addEventListener("message", (evento) => {
  if (evento.data === "activar-version") self.skipWaiting();
});
