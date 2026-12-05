// Valida catálogo, contenido propio, perfiles sectoriales y glosario.
// Uso: npm run validate:catalog
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validarDatos } from "./validate-data.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (ruta) => JSON.parse(readFileSync(join(ROOT, ruta), "utf8"));

const { errores, avisos, resumen } = validarDatos({
  catalogo: leer("data/cis-controls-v8.1.json"),
  contenido: leer("data/contenido/ig1.json"),
  contenidoIG2: leer("data/contenido/ig2.json"),
  contenidoIG3: leer("data/contenido/ig3.json"),
  auditoria: leer("data/contenido/auditoria.json"),
  sectores: leer("data/sectores.json"),
  glosario: leer("data/glosario.json"),
  palabrasClave: leer("data/palabras-clave.json"),
  mapeos: leer("data/mapeos.json"),
  source: leer("data/source/cis-v8.1-ids.json"),
});

console.log("CISBiblia · validación de datos");
console.log(`Controles: ${resumen.controles} · Salvaguardas: ${resumen.salvaguardas}`);
console.log(`IG1: ${resumen.distribucion.ig1} · IG1+IG2: ${resumen.distribucion.ig2} · Total: ${resumen.distribucion.ig3}`);
console.log(`Perfiles: ${resumen.perfiles} · Fichas IG1: ${resumen.fichasIG1} · Fichas IG2: ${resumen.fichasIG2} · Fichas IG3: ${resumen.fichasIG3}`);
console.log(`Fichas de auditoría: ${resumen.fichasAuditoria} · Términos: ${resumen.terminos} · Palabras clave: ${resumen.palabrasClave}`);
console.log(`Mapeos: ${resumen.mapeos} controles · ${resumen.referenciasMapeos} referencias normativas`);

if (avisos.length) {
  console.log("\nAvisos:");
  for (const a of avisos) console.log(`  · ${a}`);
}

if (errores.length) {
  console.error(`\n${errores.length} error(es):`);
  for (const e of errores) console.error(`  ✗ ${e}`);
  process.exit(1);
}

console.log("\nTodo válido.");
