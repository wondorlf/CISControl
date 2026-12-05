// Estado de la aplicación y reglas de persistencia.
import { guardarEstado, leerEstado, guardarBlob, borrarBlob, borrarTodo } from "./db.js";

export const UMBRALES = { cumple: 95, observaciones: 70 };

const nuevoId = () =>
  globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function estadoInicial() {
  return {
    version: 1,
    org: null,
    auditoria: {
      id: nuevoId(),
      targetIG: 1,
      respuestas: {},
      umbrales: { ...UMBRALES },
      creada: new Date().toISOString(),
      cerrada: false,
      cerradaEn: null,
    },
    evidencias: [],
    notas: {},
    favoritos: [],
    historial: [],
    tema: "auto",
    ultimaVista: "inicio",
  };
}

export const estado = estadoInicial();

let temporizador = null;

export function guardar(inmediato = false) {
  if (temporizador) clearTimeout(temporizador);
  if (inmediato) return guardarEstado(estado);
  temporizador = setTimeout(() => guardarEstado(estado), 250);
  return Promise.resolve();
}

export async function cargar() {
  const guardado = await leerEstado();
  if (guardado && typeof guardado === "object") {
    const base = estadoInicial();
    Object.assign(estado, base, guardado);
    estado.auditoria = { ...base.auditoria, ...(guardado.auditoria || {}) };
    estado.auditoria.umbrales = { ...UMBRALES, ...(guardado.auditoria?.umbrales || {}) };
    estado.evidencias = Array.isArray(guardado.evidencias) ? guardado.evidencias : [];
    estado.notas = guardado.notas || {};
    estado.favoritos = Array.isArray(guardado.favoritos) ? guardado.favoritos : [];
    estado.historial = Array.isArray(guardado.historial) ? guardado.historial : [];
  }
  return estado;
}

export const perfil = () => estado.org;
export const respuestas = () => estado.auditoria.respuestas;

export function respuesta(id) {
  return estado.auditoria.respuestas[id] || { estado: "sin", evidencias: 0 };
}

export function fijarEstado(id, nuevoEstado, extra = {}) {
  if (estado.auditoria.cerrada) return false;
  const anterior = respuesta(id);
  estado.auditoria.respuestas[id] = {
    ...anterior,
    ...extra,
    estado: nuevoEstado,
    actualizado: new Date().toISOString(),
  };
  if (nuevoEstado !== "na") delete estado.auditoria.respuestas[id].justificacion;
  guardar();
  return true;
}

export function fijarJustificacion(id, texto) {
  if (estado.auditoria.cerrada) return false;
  const r = respuesta(id);
  estado.auditoria.respuestas[id] = {
    ...r,
    justificacion: String(texto || "").slice(0, 2000),
    actualizado: new Date().toISOString(),
  };
  guardar();
  return true;
}

export function evidenciasDe(id) {
  return estado.evidencias.filter((e) => e.salvaguarda === id);
}

export function contarEvidencias(id) {
  return evidenciasDe(id).length;
}

export async function agregarEvidencia({ salvaguarda, archivo, sha256, descripcion, vence }) {
  const id = nuevoId();
  const blobKey = `evidencia:${id}`;
  await guardarBlob(blobKey, archivo);
  const meta = {
    id,
    salvaguarda,
    nombre: archivo.name || "captura",
    mime: archivo.type || "application/octet-stream",
    tamano: archivo.size,
    sha256,
    descripcion: String(descripcion || "").slice(0, 500),
    fecha: new Date().toISOString(),
    vence: vence || null,
    blobKey,
  };
  estado.evidencias.unshift(meta);
  const r = respuesta(salvaguarda);
  estado.auditoria.respuestas[salvaguarda] = {
    ...r,
    evidencias: contarEvidencias(salvaguarda),
    actualizado: new Date().toISOString(),
  };
  guardar(true);
  return meta;
}

export async function eliminarEvidencia(id) {
  const idx = estado.evidencias.findIndex((e) => e.id === id);
  if (idx < 0) return false;
  const [meta] = estado.evidencias.splice(idx, 1);
  await borrarBlob(meta.blobKey);
  const r = respuesta(meta.salvaguarda);
  estado.auditoria.respuestas[meta.salvaguarda] = {
    ...r,
    evidencias: contarEvidencias(meta.salvaguarda),
    actualizado: new Date().toISOString(),
  };
  guardar(true);
  return true;
}

export function nota(id, texto) {
  const t = String(texto || "").slice(0, 4000);
  if (t.trim()) estado.notas[id] = t;
  else delete estado.notas[id];
  // Guardado explícito: no debe perderse si se recarga justo después.
  guardar(true);
}

export function favorito(id) {
  const i = estado.favoritos.indexOf(id);
  if (i >= 0) estado.favoritos.splice(i, 1);
  else estado.favoritos.push(id);
  guardar();
  return i < 0;
}

export function cerrarAuditoria() {
  if (estado.auditoria.cerrada) return false;
  estado.historial.unshift({
    id: estado.auditoria.id,
    fecha: new Date().toISOString(),
    targetIG: estado.auditoria.targetIG,
    respuestas: JSON.parse(JSON.stringify(estado.auditoria.respuestas)),
    umbrales: { ...estado.auditoria.umbrales },
  });
  estado.auditoria.cerrada = true;
  estado.auditoria.cerradaEn = new Date().toISOString();
  guardar(true);
  return true;
}

export function abrirRevision() {
  const anteriores = JSON.parse(JSON.stringify(estado.auditoria.respuestas));
  estado.auditoria = {
    id: nuevoId(),
    targetIG: estado.auditoria.targetIG,
    respuestas: anteriores,
    umbrales: { ...estado.auditoria.umbrales },
    creada: new Date().toISOString(),
    cerrada: false,
    cerradaEn: null,
  };
  guardar(true);
}

export function exportar() {
  return {
    formato: "cisbiblia/estado",
    version: 1,
    exportado: new Date().toISOString(),
    contenido: JSON.parse(JSON.stringify(estado)),
  };
}

export async function importar(obj) {
  const datos = obj?.contenido || obj;
  if (!datos || typeof datos !== "object" || !datos.auditoria) {
    throw new Error("El archivo no tiene el formato de CISBiblia");
  }
  const base = estadoInicial();
  Object.assign(estado, base, datos);
  estado.auditoria = { ...base.auditoria, ...datos.auditoria };
  estado.auditoria.umbrales = { ...UMBRALES, ...(datos.auditoria.umbrales || {}) };
  estado.evidencias = Array.isArray(datos.evidencias) ? datos.evidencias : [];
  guardar(true);
}

export async function borrarDatos() {
  await borrarTodo();
  const base = estadoInicial();
  for (const k of Object.keys(estado)) delete estado[k];
  Object.assign(estado, base);
  await guardarEstado(estado);
}
