import { icon, estadoInfo } from "./icons.js";

export const esc = (valor) =>
  String(valor ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

export const norm = (texto) =>
  String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export const ik = (nombre, tamano = 16, extra = "") => icon(nombre, tamano, extra);

export function fmtFecha(iso, conHora = false) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("es-CO", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      ...(conHora ? { hour: "2-digit", minute: "2-digit" } : {}),
    });
  } catch {
    return iso;
  }
}

export function fmtTamano(bytes) {
  if (!bytes) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(u.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
}

export function badgeEstado(estado) {
  const info = estadoInfo(estado);
  return `<span class="badge badge-${info.clase}">${ik(info.icono, 12)}${info.texto}</span>`;
}

export function badgeIG(ig) {
  return `<span class="badge badge-blue">IG${ig}</span>`;
}

export function badgeSeveridad(sev) {
  const mapa = {
    critica: { icono: "alert", clase: "danger", texto: "Crítica" },
    alta: { icono: "alert", clase: "warning", texto: "Alta" },
    media: { icono: "info", clase: "neutral", texto: "Media" },
    baja: { icono: "info", clase: "neutral", texto: "Baja" },
  };
  const i = mapa[sev] || mapa.media;
  return `<span class="badge badge-${i.clase}">${ik(i.icono, 12)}${i.texto}</span>`;
}

export const COLOR_VEREDICTO = {
  cumple: "var(--success-600)",
  observaciones: "var(--warning-600)",
  "no-cumple": "var(--danger-600)",
};

export const TEXTO_VEREDICTO = {
  cumple: "Cumple",
  observaciones: "Cumple con observaciones",
  "no-cumple": "No cumple",
};

export function anillo(puntaje, color, tamano = 128) {
  const r = tamano / 2 - 10;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, Number(puntaje) || 0));
  return `<svg class="ring" width="${tamano}" height="${tamano}" viewBox="0 0 ${tamano} ${tamano}" role="img" aria-label="${p} por ciento de avance">
    <circle cx="${tamano / 2}" cy="${tamano / 2}" r="${r}" fill="none" stroke="var(--border)" stroke-width="11"/>
    <circle cx="${tamano / 2}" cy="${tamano / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round"
      stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 ${tamano / 2} ${tamano / 2})"/>
    <text class="ring-text" x="${tamano / 2}" y="${tamano / 2 + 9}" text-anchor="middle">${p}%</text>
  </svg>`;
}

export function vacio({ icono = "search", titulo, texto, accion = "" }) {
  return `<div class="empty">
    <div class="empty-icon">${ik(icono, 20)}</div>
    <h3>${esc(titulo)}</h3>
    <p>${esc(texto)}</p>
    ${accion}
  </div>`;
}

export function errorEstado(mensaje, accion = "") {
  return `<div class="alert alert-danger" role="alert">
    ${ik("alert", 16)}
    <div><b>No se pudieron cargar los datos.</b><div class="small" style="margin-top:2px">${esc(mensaje)}</div>${accion}</div>
  </div>`;
}

export function skeletonLista(filas = 4) {
  return `<div class="card">
    <div class="skeleton sk-line" style="width:35%"></div>
    ${Array.from({ length: filas })
      .map(() => `<div style="display:flex;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--border)">
        <div class="skeleton" style="width:34px;height:34px;border-radius:8px"></div>
        <div style="flex:1"><div class="skeleton sk-line" style="width:55%"></div><div class="skeleton sk-line" style="width:30%;margin:0"></div></div>
        <div class="skeleton" style="width:90px;height:28px;border-radius:8px"></div>
      </div>`)
      .join("")}
  </div>`;
}

let toastTimer = null;
export function toast(mensaje, tipo = "ok") {
  const raiz = document.getElementById("toasts");
  if (!raiz) return;
  raiz.innerHTML = `<div class="toast ${tipo === "error" ? "error" : tipo === "success" ? "success" : ""}" role="status">
    ${ik(tipo === "error" ? "alert" : "check", 14)}<span>${esc(mensaje)}</span>
  </div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (raiz.innerHTML = ""), 2600);
}

let modalActual = null;
let focoPrevio = null;

// Elementos que pueden recibir Tab dentro del modal, en orden visual.
function enfocables(contenedor) {
  return [...contenedor.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter((el) => el.hidden !== true && el.getClientRects().length > 0);
}

export function modal({ titulo, cuerpo, acciones = "", ancho = 520, alAbrir }) {
  cerrarModal();
  focoPrevio = document.activeElement;
  const contenedor = document.getElementById("modal-root");
  const envoltura = document.createElement("div");
  envoltura.className = "modal-backdrop";
  envoltura.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" style="max-width:${ancho}px">
    <div class="modal-head">
      <h2>${esc(titulo)}</h2>
      <button class="btn btn-icon btn-ghost" data-modal-close aria-label="Cerrar">${ik("x", 16)}</button>
    </div>
    <div class="modal-body">${cuerpo}</div>
    ${acciones ? `<div class="modal-foot">${acciones}</div>` : ""}
  </div>`;
  contenedor.appendChild(envoltura);
  modalActual = envoltura;
  const cerrarConClic = (e) => {
    if (e.target === envoltura) cerrarModal();
  };
  envoltura.addEventListener("click", cerrarConClic);
  // Concentración: el Tab no se escapa del modal y vuelve al pulsar Escape o cerrar.
  envoltura.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const lista = enfocables(envoltura);
    if (!lista.length) return;
    const primero = lista[0];
    const ultimo = lista[lista.length - 1];
    if (e.shiftKey && (document.activeElement === primero || !envoltura.contains(document.activeElement))) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && (document.activeElement === ultimo || !envoltura.contains(document.activeElement))) {
      e.preventDefault();
      primero.focus();
    }
  });
  envoltura.querySelector("[data-modal-close]")?.addEventListener("click", cerrarModal);
  const primerFoco = envoltura.querySelector("input,select,textarea,button");
  primerFoco?.focus();
  alAbrir?.(envoltura);
  return envoltura;
}

export function cerrarModal() {
  if (modalActual) {
    modalActual.remove();
    modalActual = null;
    const volver = focoPrevio;
    focoPrevio = null;
    if (volver && document.contains(volver) && typeof volver.focus === "function") {
      volver.focus({ preventScroll: true });
    }
  }
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") cerrarModal();
});

export function confirmar({ titulo, texto, confirmar = "Confirmar", peligro = false }) {
  return new Promise((resolve) => {
    const m = modal({
      titulo,
      cuerpo: `<p class="note">${esc(texto)}</p>`,
      acciones: `<button class="btn" data-r="0">Cancelar</button>
        <button class="btn ${peligro ? "btn-danger" : "btn-primary"}" data-r="1">${esc(confirmar)}</button>`,
    });
    m.addEventListener("click", (e) => {
      const b = e.target.closest("[data-r]");
      if (!b) return;
      cerrarModal();
      resolve(b.dataset.r === "1");
    });
  });
}

export function descargar(nombre, contenido, mime = "text/plain;charset=utf-8") {
  const blob = contenido instanceof Blob ? contenido : new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function csvFilas(filas) {
  return filas
    .map((fila) =>
      fila
        .map((celda) => {
          const t = String(celda ?? "");
          return /[";\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
        })
        .join(";")
    )
    .join("\r\n");
}

export function sha256(blob) {
  return blob.arrayBuffer().then((buf) => crypto.subtle.digest("SHA-256", buf)).then((hash) =>
    [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("")
  );
}

export function slug(texto) {
  return norm(texto).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const hoyISO = () => new Date().toISOString().slice(0, 10);

export function sumarMeses(fechaISO, meses) {
  const d = new Date(fechaISO);
  d.setMonth(d.getMonth() + meses);
  return d.toISOString();
}

export function porcentaje(parte, total) {
  return total ? Math.round((100 * parte) / total) : 0;
}
