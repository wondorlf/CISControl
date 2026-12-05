// Carga de datos del catálogo. Imports estáticos para que el mismo módulo
// funcione en Node y en Cloudflare Workers (el bundler resuelve el JSON).
import catalogo from "../data/cis-controls-v8.1.json" with { type: "json" };
import sectores from "../data/sectores.json" with { type: "json" };
import glosario from "../data/glosario.json" with { type: "json" };
import contenido from "../data/contenido/ig1.json" with { type: "json" };
import contenidoIG2 from "../data/contenido/ig2.json" with { type: "json" };
import contenidoIG3 from "../data/contenido/ig3.json" with { type: "json" };
import auditoria from "../data/contenido/auditoria.json" with { type: "json" };
import mapeos from "../data/mapeos.json" with { type: "json" };
import palabrasClave from "../data/palabras-clave.json" with { type: "json" };

// Une la ficha de consulta con la prueba y el riesgo de auditoría.
const conAuditoria = (ficha, id) =>
  ficha ? { ...ficha, ...(auditoria[id] || {}) } : null;

export const contenidoCompleto = Object.fromEntries(
  Object.entries({ ...contenido, ...contenidoIG2, ...contenidoIG3 }).map(([id, ficha]) => [
    id,
    conAuditoria(ficha, id),
  ])
);

export { catalogo, sectores, glosario, contenido, contenidoIG2, contenidoIG3, auditoria, mapeos, palabrasClave };

export const perfilPorId = (id) => sectores.perfiles.find((p) => p.id === id) || sectores.perfiles[0];

export function salvaguardaConGuia(id) {
  const s = catalogo.salvaguardas.find((x) => x.id === id);
  if (!s) return null;
  const control = catalogo.controles.find((c) => c.id === s.control);
  const ficha = contenido[id] || contenidoIG2[id] || contenidoIG3[id] || null;
  return { ...s, controlTitulo: control?.titulo || "", guia: conAuditoria(ficha, id) };
}
