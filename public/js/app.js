import { cargarDatos, getError } from "./api.js";
import { estado, cargar } from "./store.js";
import { alRender, render, navegar } from "./bus.js";
import { icon } from "./icons.js";
import { esc, toast, errorEstado } from "./ui.js";
import inicio from "./views/inicio.js";
import guia from "./views/guia.js";
import biblia from "./views/biblia.js";
import mapeos from "./views/mapeos.js";
import checklist from "./views/checklist.js";
import evidencias from "./views/evidencias.js";
import veredicto from "./views/veredicto.js";
import ajustes from "./views/ajustes.js";
import onboarding from "./views/onboarding.js";

const VISTAS = { inicio, guia, biblia, mapeos, checklist, evidencias, veredicto, ajustes, onboarding };
const ORDEN = ["inicio", "guia", "biblia", "mapeos", "checklist", "evidencias", "veredicto", "ajustes"];

const ETIQUETAS = {
  inicio: { texto: "Inicio", icono: "home" },
  guia: { texto: "Guía", icono: "compass" },
  biblia: { texto: "Biblia", icono: "book" },
  mapeos: { texto: "Normativa", icono: "network" },
  checklist: { texto: "Checklist", icono: "list" },
  evidencias: { texto: "Evidencias", icono: "camera" },
  veredicto: { texto: "Veredicto", icono: "scale" },
  ajustes: { texto: "Ajustes", icono: "settings" },
  onboarding: { texto: "Configuración inicial", icono: "building" },
};

let listo = false;
let fallo = null;
let vistaActual = "inicio";

function pintarNavegacion() {
  const nav = document.getElementById("nav");
  for (const boton of nav.querySelectorAll("[data-vista]")) {
    const clave = boton.dataset.vista;
    const meta = ETIQUETAS[clave];
    boton.innerHTML = `${icon(meta.icono, 17)}<span>${meta.texto}</span>`;
    boton.setAttribute("aria-current", clave === vistaActual ? "page" : "false");
    boton.onclick = () => navegar(clave);
  }
}

function temaEfectivo() {
  if (estado.tema === "light" || estado.tema === "dark") return estado.tema;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function aplicarTema() {
  const efectivo = temaEfectivo();
  document.documentElement.dataset.theme = efectivo;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", efectivo === "dark" ? "#0B1220" : "#2563EB");
  const boton = document.getElementById("btn-tema");
  if (boton) {
    boton.innerHTML = icon(efectivo === "dark" ? "sun" : "moon", 16);
    boton.setAttribute("aria-label", efectivo === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro");
  }
}

function estadoGuardado() {
  const nodo = document.getElementById("estado-guardado");
  if (!nodo) return;
  if (!navigator.onLine) {
    nodo.className = "badge badge-warning";
    nodo.innerHTML = `${icon("cloudOff", 12)} Sin conexión`;
    return;
  }
  nodo.className = "badge badge-success";
  nodo.innerHTML = `${icon("check", 12)} Guardado local`;
}

function organizacionEnCabecera() {
  const chip = document.getElementById("org-chip");
  if (!chip) return;
  if (!estado.org) {
    chip.hidden = true;
    return;
  }
  chip.hidden = false;
  chip.setAttribute("aria-label", `${estado.org.nombre} · IG${estado.auditoria.targetIG} — Entidad`);
  chip.innerHTML = `${icon("building", 13)} ${esc(estado.org.nombre)} · IG${estado.auditoria.targetIG}`;
  chip.onclick = () => navegar("ajustes");
}

function rutaActual() {
  const partes = (location.hash.replace(/^#\/?/, "") || "inicio").split("/");
  const nombre = VISTAS[partes[0]] ? partes[0] : "inicio";
  return { nombre, parametro: partes[1] || "" };
}

export function renderizar() {
  if (!listo) return;
  const app = document.getElementById("app");
  const { nombre, parametro } = rutaActual();

  if (!estado.org && nombre !== "onboarding" && nombre !== "ajustes") {
    location.hash = "#/onboarding";
    return;
  }
  if (estado.org && nombre === "onboarding") {
    location.hash = "#/inicio";
    return;
  }

  vistaActual = nombre;
  const vista = VISTAS[nombre];
  document.getElementById("titulo-vista").textContent = vista.titulo || ETIQUETAS[nombre]?.texto || "";
  document.title = `${vista.titulo || "CISBiblia"} · CISBiblia`;
  pintarNavegacion();
  organizacionEnCabecera();
  estadoGuardado();

  const posicion = window.scrollY;
  app.innerHTML = vista.html({ parametro });
  vista.montar?.(app, { parametro });
  window.scrollTo(0, posicion);
  estado.ultimaVista = nombre;
}

function arrancar() {
  aplicarTema();
  document.getElementById("btn-tema").onclick = () => {
    const actual = temaEfectivo();
    estado.tema = actual === "dark" ? "light" : "dark";
    import("./store.js").then((m) => m.guardar());
    aplicarTema();
  };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (estado.tema === "auto") aplicarTema();
  });

  window.addEventListener("online", estadoGuardado);
  window.addEventListener("offline", () => {
    estadoGuardado();
    toast("Sin conexión. Puedes seguir trabajando; todo se guarda en el equipo.", "error");
  });
  window.addEventListener("hashchange", renderizar);
  alRender(renderizar);

  const app = document.getElementById("app");
  if (fallo) {
    app.innerHTML = errorEstado(
      fallo.message || "Error desconocido",
      `<button class="btn btn-primary" style="margin-top:10px" id="reintentar">${icon("refresh", 14)} Reintentar</button>`
    );
    document.getElementById("reintentar").onclick = () => location.reload();
    return;
  }
  listo = true;
  if (!location.hash) location.hash = estado.org ? "#/inicio" : "#/onboarding";
  renderizar();
}

async function iniciar() {
  try {
    await cargar();
    await cargarDatos();
  } catch (error) {
    fallo = error || getError();
  }
  arrancar();

  if ("serviceWorker" in navigator) {
    const registrar = () =>
      navigator.serviceWorker.register(new URL("sw.js", document.baseURI)).catch(() => {
        /* la app sigue funcionando sin SW */
      });
    // Si la carga de datos terminó después del evento load, registrar ya; de lo
    // contrario no habría service worker y la app no quedaría disponible offline.
    if (document.readyState === "complete") registrar();
    else window.addEventListener("load", registrar, { once: true });
  }
}

document.addEventListener("DOMContentLoaded", iniciar);
export { render };
