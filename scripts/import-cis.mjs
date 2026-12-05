// Importa los identificadores de CIS Controls v8.1 desde un CSV exportado del
// Excel oficial o desde un JSON con el mismo formato. No descarga ni reproduce
// el texto oficial: solo toma número, título corto de referencia, IG y activo.
//
// Uso:
//   node scripts/import-cis.mjs ruta/al/cis-controls-v8.1.csv
//   node scripts/import-cis.mjs ruta.csv --force   (sobrescribe el JSON canónico)
//   node scripts/import-cis.mjs ruta.csv --out data/source/otro.json
//
// El Excel oficial (.xlsx) no se lee directamente para no añadir dependencias.
// Ábrelo en Excel/LibreOffice, guárdalo como «CSV UTF-8» y usa este script.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const bandera = (nombre) => args.includes(nombre);
const valorDe = (nombre) => {
  const i = args.indexOf(nombre);
  return i >= 0 ? args[i + 1] : null;
};
const entradaArg = args.find((a) => !a.startsWith("--") && a !== valorDe("--out") && a !== valorDe("-o"));
const entrada = resolve(ROOT, entradaArg || "data/source/cis-v8.1-ids.json");
const forzar = bandera("--force");
const salida = resolve(
  ROOT,
  valorDe("--out") || valorDe("-o") || (forzar ? "data/source/cis-v8.1-ids.json" : "data/source/cis-v8.1-importado.json")
);

const normalizar = (texto) =>
  String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function detectarDelimitador(linea) {
  const candidatos = [",", ";", "\t"];
  let mejor = ",";
  let maximo = -1;
  for (const c of candidatos) {
    const n = linea.split(c).length;
    if (n > maximo) {
      maximo = n;
      mejor = c;
    }
  }
  return mejor;
}

export function parsearCSV(texto) {
  const limpio = texto.replace(/^\uFEFF/, "");
  const primera = limpio.split(/\r?\n/).find((l) => l.trim()) || "";
  const delimitador = detectarDelimitador(primera);
  const filas = [];
  let campo = "";
  let fila = [];
  let entreComillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') {
        entreComillas = false;
      } else {
        campo += c;
      }
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === delimitador) {
      fila.push(campo);
      campo = "";
    } else if (c === "\n") {
      fila.push(campo.replace(/\r$/, ""));
      if (fila.some((x) => x.trim())) filas.push(fila);
      fila = [];
      campo = "";
    } else {
      campo += c;
    }
  }
  fila.push(campo.replace(/\r$/, ""));
  if (fila.some((x) => x.trim())) filas.push(fila);
  return filas;
}

function indiceDe(cabeceras, alias) {
  const normalizadas = cabeceras.map(normalizar);
  for (const a of alias) {
    const buscado = normalizar(a);
    const exacto = normalizadas.indexOf(buscado);
    if (exacto >= 0) return exacto;
  }
  for (const a of alias) {
    const buscado = normalizar(a);
    const parcial = normalizadas.findIndex((h) => h.includes(buscado));
    if (parcial >= 0) return parcial;
  }
  return -1;
}

const verdadero = (v) => /^(x|si|sí|yes|true|1|●|✓|y)$/i.test(String(v || "").trim());

function mapearActivo(valor) {
  const n = normalizar(valor);
  if (n.includes("device") || n.includes("dispositivo")) return "devices";
  if (n.includes("application") || n.includes("aplicacion")) return "applications";
  if (n.includes("data") || n.includes("dato")) return "data";
  if (n.includes("network") || n.includes("red")) return "network";
  if (n.includes("user") || n.includes("usuario")) return "users";
  return "otros";
}

const CONTEO = { ig1: 56, ig2: 130, ig3: 153 };

function desdeCSV(texto) {
  const filas = parsearCSV(texto);
  if (filas.length < 2) throw new Error("El CSV no tiene filas de datos");
  const cabeceras = filas[0];
  const col = {
    id: indiceDe(cabeceras, ["cis safeguard", "safeguard", "salvaguarda", "id"]),
    title: indiceDe(cabeceras, ["title", "titulo", "safeguard title"]),
    asset: indiceDe(cabeceras, ["asset type", "tipo de activo", "asset"]),
    ig1: indiceDe(cabeceras, ["ig1", "ig 1"]),
    ig2: indiceDe(cabeceras, ["ig2", "ig 2"]),
    ig3: indiceDe(cabeceras, ["ig3", "ig 3"]),
    ig: indiceDe(cabeceras, ["implementation group", "grupo de implementacion", "nivel"]),
  };
  if (col.id < 0) throw new Error("No se encontró la columna de salvaguarda (CIS Safeguard / ID)");
  if (col.title < 0) throw new Error("No se encontró la columna de título (Title)");
  if (col.ig1 < 0 && col.ig2 < 0 && col.ig3 < 0 && col.ig < 0) {
    throw new Error("No se encontraron columnas IG1/IG2/IG3 ni «Implementation Group»");
  }

  const safeguards = [];
  const activosDesconocidos = new Set();
  const sinIG = [];
  for (const fila of filas.slice(1)) {
    const id = String(fila[col.id] || "").trim();
    if (!/^(?:[1-9]|1[0-8])\.(?:[1-9]|1[0-9])$/.test(id)) continue;
    const title = String(fila[col.title] || "").trim();
    if (!title) throw new Error(`${id}: sin título`);

    let ig = 0;
    if (col.ig1 >= 0 && verdadero(fila[col.ig1])) ig = 1;
    else if (col.ig2 >= 0 && verdadero(fila[col.ig2])) ig = 2;
    else if (col.ig3 >= 0 && verdadero(fila[col.ig3])) ig = 3;
    else if (col.ig >= 0) {
      const n = Number(String(fila[col.ig] || "").replace(/[^\d]/g, ""));
      if (n >= 1 && n <= 3) ig = n;
    }
    if (!ig) {
      sinIG.push(id);
      continue;
    }

    const activoCrudo = col.asset >= 0 ? fila[col.asset] : "";
    const asset = mapearActivo(activoCrudo);
    if (activoCrudo && !["devices", "applications", "data", "network", "users", "otros"].includes(normalizar(activoCrudo))) {
      activosDesconocidos.add(String(activoCrudo).trim());
    }
    safeguards.push({ id, title, ig, asset });
  }

  if (sinIG.length) throw new Error(`Salvaguardas sin IG identificable: ${sinIG.slice(0, 8).join(", ")}${sinIG.length > 8 ? "…" : ""}`);
  if (!safeguards.length) throw new Error("No se leyó ninguna salvaguarda válida");
  return { safeguards, activosDesconocidos };
}

function contar(safeguards) {
  return {
    ig1: safeguards.filter((s) => s.ig === 1).length,
    ig2: safeguards.filter((s) => s.ig <= 2).length,
    ig3: safeguards.length,
  };
}

function validarConteos(counts, permitir) {
  const diferencias = Object.entries(CONTEO).filter(([k, v]) => counts[k] !== v);
  if (diferencias.length && !permitir) {
    throw new Error(
      `Conteos distintos de CIS v8.1: ${diferencias.map(([k, v]) => `${k}=${counts[k]} (esperado ${v})`).join(", ")}. Usa --allow-counts solo si estás importando otra versión.`
    );
  }
}

if (!existsSync(entrada)) {
  console.error(`No existe el archivo: ${entrada}`);
  process.exit(1);
}

try {
  const crudo = readFileSync(entrada, "utf8");
  let safeguards;
  let activosDesconocidos = new Set();
  let origenTipo = "csv";

  if (entrada.toLowerCase().endsWith(".json")) {
    origenTipo = "json";
    const datos = JSON.parse(crudo);
    safeguards = datos.safeguards;
    if (!Array.isArray(safeguards)) throw new Error("El JSON no tiene la propiedad safeguards");
    for (const s of safeguards) {
      if (!/^\d{1,2}\.\d{1,2}$/.test(s.id) || !s.title || ![1, 2, 3].includes(s.ig)) {
        throw new Error(`Registro inválido en el JSON: ${JSON.stringify(s).slice(0, 120)}`);
      }
      s.asset = s.asset || "otros";
    }
  } else {
    const r = desdeCSV(crudo);
    safeguards = r.safeguards;
    activosDesconocidos = r.activosDesconocidos;
  }

  const ids = new Set();
  for (const s of safeguards) {
    if (ids.has(s.id)) throw new Error(`Salvaguarda duplicada: ${s.id}`);
    ids.add(s.id);
  }
  safeguards.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  const counts = contar(safeguards);
  validarConteos(counts, bandera("--allow-counts"));

  const datos = {
    _provenance: {
      description:
        "Identificadores, nivel mínimo IG y tipo de activo de las salvaguardas de CIS Controls v8.1. No contiene texto descriptivo de CIS.",
      source: entrada.replace(ROOT + "\\", "").replaceAll("\\", "/"),
      authority: "https://www.cisecurity.org/controls/cis-controls-list",
      extracted: new Date().toISOString().slice(0, 10),
      note: "Importado con scripts/import-cis.mjs. Los títulos en español de la app son redacción propia.",
      formatoOrigen: origenTipo,
    },
    counts,
    safeguards,
  };

  writeFileSync(salida, JSON.stringify(datos, null, 2) + "\n");
  console.log(`Importadas ${safeguards.length} salvaguardas desde ${entrada}`);
  console.log(`IG1 ${counts.ig1} · IG1+IG2 ${counts.ig2} · Total ${counts.ig3}`);
  console.log(`Escrito: ${salida}`);
  if (activosDesconocidos.size) {
    console.warn(`Tipos de activo no reconocidos (se guardaron como «otros»): ${[...activosDesconocidos].join(", ")}`);
  }
  console.log("\nSiguiente paso:");
  if (salida.endsWith("cis-v8.1-ids.json")) {
    console.log("  npm run build:catalog && npm run validate:catalog");
  } else {
    console.log(`  Revisa el archivo, reemplaza data/source/cis-v8.1-ids.json y ejecuta npm run build:catalog y npm run validate:catalog.`);
  }
} catch (error) {
  console.error(`Error de importación: ${error.message}`);
  process.exit(1);
}
