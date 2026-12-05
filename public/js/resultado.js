// Resultado actual: combina el estado local con el catálogo y el perfil.
import { estado, contarEvidencias } from "./store.js";
import { getCatalogo, getSectores } from "./api.js";
import { calcular, siguienteMejorAccion, ordenarPendientes } from "./calc.js";

export function perfilActual() {
  return getSectores()?.perfiles?.find((p) => p.id === estado.org?.sector) || getSectores()?.perfiles?.[0] || null;
}

export function auditoriaParaCalculo() {
  const respuestas = {};
  for (const [id, r] of Object.entries(estado.auditoria.respuestas)) {
    respuestas[id] = { ...r, evidencias: contarEvidencias(id) };
  }
  return {
    targetIG: estado.auditoria.targetIG,
    respuestas,
    umbrales: estado.auditoria.umbrales,
    sector: estado.org?.sector,
  };
}

export function resultadoActual() {
  const catalogo = getCatalogo();
  if (!catalogo) return null;
  return calcular(catalogo, auditoriaParaCalculo());
}

export function siguiente() {
  const catalogo = getCatalogo();
  if (!catalogo) return null;
  return siguienteMejorAccion(catalogo, auditoriaParaCalculo(), perfilActual());
}

export function colaPendientes() {
  const catalogo = getCatalogo();
  if (!catalogo) return [];
  return ordenarPendientes(catalogo, auditoriaParaCalculo(), perfilActual());
}

export function salvaguardasDelNivel() {
  return (getCatalogo()?.salvaguardas || []).filter((s) => s.ig <= estado.auditoria.targetIG);
}

export function pendientes() {
  return salvaguardasDelNivel().filter((s) => {
    const estadoActual = estado.auditoria.respuestas[s.id]?.estado || "sin";
    return estadoActual === "sin" || estadoActual === "no" || estadoActual === "parcial";
  });
}
