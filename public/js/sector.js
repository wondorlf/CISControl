// Lectura del perfil sectorial. La app no es neutral: si hay un perfil
// seleccionado, prioridades, ejemplos, riesgos y normativa salen de aquí.
import { perfilActual } from "./resultado.js";

export const perfilSector = () => perfilActual();

export const contexto = () => perfilActual()?.contexto || "tu organización";
export const enfoque = () => perfilActual()?.enfoque || "";
export const riesgos = () => perfilActual()?.riesgos || [];
export const normativa = () => perfilActual()?.normativa || [];
export const igSugerido = () => Number(perfilActual()?.igSugerido || 1);

export const prioridadControl = (control) =>
  Number(perfilActual()?.prioridad?.[String(control)] ?? 3);

export function nivelPrioridad(p) {
  if (p >= 5) return { etiqueta: "Muy alta", clase: "danger", icono: "alert" };
  if (p === 4) return { etiqueta: "Alta", clase: "warning", icono: "arrowRight" };
  if (p === 3) return { etiqueta: "Media", clase: "neutral", icono: "minusCircle" };
  return { etiqueta: "Baja", clase: "neutral", icono: "down" };
}

export const prioridadDe = (salvaguarda) => prioridadControl(salvaguarda.control);

export function ejemploDe(id) {
  return perfilActual()?.ejemplos?.[id] || "";
}

export function noAplicaSugerido(id) {
  return (perfilActual()?.noAplica || []).find((n) => n.id === id) || null;
}

/** Frase corta que explica por qué esta salvaguarda importa en este perfil. */
export function motivo(s) {
  const p = prioridadDe(s);
  const sugerido = noAplicaSugerido(s.id);
  if (sugerido) {
    return `En ${contexto()} suele considerarse no aplica: ${sugerido.justificacion}`;
  }
  if (p >= 5) {
    const ej = ejemploDe(s.id);
    return `Prioridad máxima para ${contexto()}.${ej ? ` ${ej}` : ` ${enfoque()}`}`;
  }
  if (p === 4) {
    const ej = ejemploDe(s.id);
    return `Prioridad alta para ${contexto()}.${ej ? ` ${ej}` : " Conviene resolverla este trimestre."}`;
  }
  if (p === 3) return `Prioridad media para ${contexto()}: importante, pero después de las de arriba.`;
  return `Prioridad baja para ${contexto()}: documéntala sin gastar más esfuerzo del necesario.`;
}

/** Controles ordenados por prioridad del perfil (para paneles de inicio). */
export function controlesPrioritarios(controles, limite = 5) {
  return (controles || [])
    .map((c) => ({ ...c, prioridad: prioridadControl(c.id), nivel: nivelPrioridad(prioridadControl(c.id)) }))
    .sort((a, b) => b.prioridad - a.prioridad || a.id - b.id)
    .slice(0, limite);
}
