// Motor de puntaje y veredicto. Funciones puras: el mismo resultado en Node,
// en el Worker y en las pruebas. Sin acceso a red ni a almacenamiento.

export const ESTADOS = ["sin", "no", "parcial", "cumple", "na"];

export const PUNTAJE = { cumple: 100, parcial: 50, no: 0, sin: 0, na: 0 };

export const ETIQUETA = {
  sin: "Sin evaluar",
  no: "No cumple",
  parcial: "Parcial",
  cumple: "Cumple",
  na: "No aplica",
};

export const UMBRALES_POR_DEFECTO = { cumple: 95, observaciones: 70 };

export function severidad(salvaguarda) {
  if (salvaguarda.ig === 1) return "critica";
  if (salvaguarda.ig === 2) return "alta";
  return "media";
}

/**
 * @param {object} catalogo catálogo completo (meta, controles, salvaguardas)
 * @param {object} auditoria { targetIG, respuestas: { "1.1": { estado, evidencias, justificacion } }, umbrales }
 */
export function calcular(catalogo, auditoria) {
  const targetIG = Number(auditoria?.targetIG || 1);
  const respuestas = auditoria?.respuestas || {};
  const umbrales = { ...UMBRALES_POR_DEFECTO, ...(auditoria?.umbrales || {}) };

  const universo = catalogo.salvaguardas.filter((s) => s.ig <= targetIG);
  const evaluadas = universo.filter((s) => {
    const r = respuestas[s.id];
    return r && r.estado && r.estado !== "sin";
  });
  const aplicables = universo.filter((s) => respuestas[s.id]?.estado !== "na");
  const pendientes = universo.length - evaluadas.length;

  // Las salvaguardas sin responder cuentan como 0: el puntaje refleja el avance
  // real sobre todo el universo aplicable, no solo sobre lo ya contestado.
  const suma = aplicables.reduce((n, s) => n + PUNTAJE[respuestas[s.id]?.estado || "sin"], 0);
  const puntaje = aplicables.length ? Math.round(suma / aplicables.length) : 0;

  const conEvidencia = aplicables.filter((s) => Number(respuestas[s.id]?.evidencias) > 0);
  const confianza = aplicables.length ? Math.round((100 * conEvidencia.length) / aplicables.length) : 0;

  const declaraciones = aplicables
    .filter((s) => respuestas[s.id]?.estado === "cumple" && Number(respuestas[s.id]?.evidencias) === 0)
    .map((s) => ({
      salvaguarda: s.id,
      control: s.control,
      titulo: s.titulo,
      severidad: severidad(s),
    }));

  const hallazgos = universosConBrecha(universo, respuestas).map((s, i) => ({
    id: `H-${String(i + 1).padStart(3, "0")}`,
    salvaguarda: s.id,
    control: s.control,
    titulo: s.titulo,
    estado: respuestas[s.id].estado,
    severidad: severidad(s),
    evidencia: Number(respuestas[s.id]?.evidencias || 0),
    declarada: respuestas[s.id].estado === "cumple" && Number(respuestas[s.id]?.evidencias) === 0,
  }));

  const criticosAbiertos = hallazgos.filter(
    (h) => h.severidad === "critica" && h.estado === "no"
  ).length;

  let veredicto;
  if (pendientes === 0 && puntaje >= umbrales.cumple && criticosAbiertos === 0) veredicto = "cumple";
  else if (puntaje >= umbrales.observaciones && criticosAbiertos === 0) veredicto = "observaciones";
  else veredicto = "no-cumple";

  const porControl = catalogo.controles
    .filter((c) => c.id <= 18)
    .map((c) => {
      const lista = universo.filter((s) => s.control === c.id);
      const ev = lista.filter((s) => {
        const r = respuestas[s.id];
        return r && r.estado && r.estado !== "sin" && r.estado !== "na";
      });
      const aplicablesControl = lista.filter((s) => respuestas[s.id]?.estado !== "na");
      const puntos = aplicablesControl.reduce((n, s) => n + PUNTAJE[respuestas[s.id]?.estado || "sin"], 0);
      return {
        control: c.id,
        titulo: c.titulo,
        evaluadas: ev.length,
        total: lista.length,
        puntaje: aplicablesControl.length ? Math.round(puntos / aplicablesControl.length) : 0,
      };
    });

  const porIG = [1, 2, 3].map((ig) => {
    const lista = catalogo.salvaguardas.filter((s) => s.ig <= ig);
    const ev = lista.filter((s) => {
      const r = respuestas[s.id];
      return r && r.estado && r.estado !== "sin" && r.estado !== "na";
    });
    const aplicablesIG = lista.filter((s) => respuestas[s.id]?.estado !== "na");
    const puntos = aplicablesIG.reduce((n, s) => n + PUNTAJE[respuestas[s.id]?.estado || "sin"], 0);
    return {
      ig,
      puntaje: aplicablesIG.length ? Math.round(puntos / aplicablesIG.length) : 0,
      evaluadas: ev.length,
      total: lista.length,
    };
  });

  const explicacion = explicar(veredicto, { puntaje, criticosAbiertos, confianza, umbrales, pendientes });

  return {
    targetIG,
    puntaje,
    confianza,
    veredicto,
    explicacion,
    universo: universo.length,
    evaluadas: evaluadas.length,
    aplicables: aplicables.length,
    pendientes,
    criticosAbiertos,
    declaradasSinEvidencia: declaraciones.length,
    declaraciones,
    hallazgos,
    porControl,
    porIG,
  };
}

function universosConBrecha(universo, respuestas) {
  return universo.filter((s) => {
    const r = respuestas[s.id];
    return r && (r.estado === "no" || r.estado === "parcial");
  });
}

function explicar(veredicto, { puntaje, criticosAbiertos, confianza, umbrales, pendientes }) {
  if (veredicto === "cumple") {
    return `Se alcanzó ${puntaje} %, igual o superior al ${umbrales.cumple} % exigido, no hay hallazgos críticos abiertos y todas las salvaguardas aplicables quedaron evaluadas.`;
  }
  if (veredicto === "observaciones" && pendientes > 0) {
    return `Se alcanzó ${puntaje} % y no hay hallazgos críticos abiertos, pero faltan ${pendientes} salvaguarda${pendientes === 1 ? "" : "s"} por evaluar. El veredicto «Cumple» exige responder todas las aplicables.`;
  }
  if (veredicto === "observaciones") {
    const falta = Math.max(0, umbrales.cumple - puntaje);
    return `Se alcanzó ${puntaje} %, por encima del ${umbrales.observaciones} % mínimo, pero faltan ${falta} puntos para el nivel «Cumple». No hay hallazgos críticos abiertos.`;
  }
  if (criticosAbiertos > 0) {
    return `Hay ${criticosAbiertos} hallazgo${criticosAbiertos > 1 ? "s" : ""} crítico${criticosAbiertos > 1 ? "s" : ""} abierto${criticosAbiertos > 1 ? "s" : ""}. Mientras exista uno, el veredicto no puede subir aunque el puntaje sea alto.`;
  }
  return `El puntaje de ${puntaje} % no alcanza el ${umbrales.observaciones} % mínimo para «Cumple con observaciones». Confianza de la evidencia: ${confianza} %.`;
}

/** Pendientes ordenados por impacto esperado: prioridad del sector, urgencia y nivel. */
export function ordenarPendientes(catalogo, auditoria, sector) {
  const respuestas = auditoria?.respuestas || {};
  const targetIG = Number(auditoria?.targetIG || 1);
  const pendientes = catalogo.salvaguardas.filter((s) => {
    if (s.ig > targetIG) return false;
    const r = respuestas[s.id];
    return !r || r.estado === "sin" || r.estado === "no" || r.estado === "parcial";
  });
  const peso = (s) => {
    const p = sector?.prioridad?.[String(s.control)] ?? 3;
    const estado = respuestas[s.id]?.estado;
    const urgencia = estado === "no" ? 3 : estado === "parcial" ? 2 : 1;
    return p * 2 + urgencia + (4 - s.ig);
  };
  return pendientes.slice().sort((a, b) => peso(b) - peso(a) || a.id.localeCompare(b.id));
}

export function siguienteMejorAccion(catalogo, auditoria, sector) {
  return ordenarPendientes(catalogo, auditoria, sector)[0] || null;
}
