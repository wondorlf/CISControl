// Genera la API como archivos JSON estáticos para publicar en GitHub Pages
// (u otro hosting sin Node). Node sigue sirviendo la app con server/index.js.
//
//   npm run build:pages
//
// Los archivos quedan en public/api/ y el cliente los pide como
// ./api/<nombre>.json, de modo que funciona igual en la raíz de un dominio que
// en https://usuario.github.io/repo/.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  catalogo,
  sectores,
  glosario,
  contenidoCompleto,
  mapeos,
  palabrasClave,
} from "../server/data.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const DESTINO = join(RAIZ, "public", "api");

const archivos = {
  "catalogo.json": catalogo,
  "sectores.json": sectores,
  "glosario.json": glosario,
  "contenido.json": contenidoCompleto,
  "mapeos.json": mapeos,
  "palabras-clave.json": palabrasClave,
};

// Se recrea la carpeta para no dejar JSON de versiones anteriores.
await rm(DESTINO, { recursive: true, force: true });
await mkdir(DESTINO, { recursive: true });

for (const [nombre, datos] of Object.entries(archivos)) {
  await writeFile(join(DESTINO, nombre), `${JSON.stringify(datos, null, 2)}\n`, "utf8");
}

console.log(`API estática lista en public/api (${Object.keys(archivos).length} archivos).`);
