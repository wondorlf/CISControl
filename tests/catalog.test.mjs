import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validarDatos } from "../scripts/validate-data.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (ruta) => JSON.parse(readFileSync(join(ROOT, ruta), "utf8"));

const datos = {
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
};

test("los datos del proyecto pasan la validación completa", () => {
  const { errores, resumen } = validarDatos(datos);
  assert.deepEqual(errores, []);
  assert.equal(resumen.controles, 18);
  assert.equal(resumen.salvaguardas, 153);
  assert.deepEqual(resumen.distribucion, { ig1: 56, ig2: 130, ig3: 153 });
  assert.equal(resumen.fichasIG1, 56);
  assert.equal(resumen.fichasIG2, 74);
  assert.equal(resumen.fichasIG3, 23);
  assert.equal(resumen.fichasAuditoria, 153);
  assert.equal(resumen.palabrasClave, 30);
  assert.equal(resumen.mapeos, 18);
  assert.ok(resumen.referenciasMapeos > 0);
});

test("los mapeos cubren los 18 controles con los tres marcos y referencias válidas", () => {
  assert.equal(Object.keys(datos.mapeos.controles).length, 18);
  const formatos = {
    iso: /^A\.(?:5|6|7|8)\.[0-9]{1,2}$/,
    nist: /^(?:GV|ID|PR|DE|RS|RC)\.[A-Z]{2}-[0-9]{2}$/,
    ley: /^Art\. [0-9]{1,2}(?: [a-z])?$/,
  };
  for (let c = 1; c <= 18; c++) {
    const m = datos.mapeos.controles[String(c)];
    assert.ok(m, `falta el control ${c}`);
    for (const [clave, formato] of Object.entries(formatos)) {
      assert.ok(m[clave].length > 0, `control ${c}: «${clave}» vacío`);
      for (const r of m[clave]) assert.match(r.ref, formato, `control ${c}: referencia ${r.ref}`);
    }
  }
});

test("los perfiles sectoriales cubren los 18 controles con prioridad 1 a 5", () => {
  for (const perfil of datos.sectores.perfiles) {
    assert.ok(perfil.enfoque, `${perfil.id} sin enfoque`);
    assert.ok(perfil.igSugerido >= 1 && perfil.igSugerido <= 3, `${perfil.id} con IG inválido`);
    for (let c = 1; c <= 18; c++) {
      const p = perfil.prioridad[String(c)];
      assert.ok(Number.isInteger(p) && p >= 1 && p <= 5, `${perfil.id}: control ${c} sin prioridad válida`);
    }
  }
});

test("las justificaciones de no aplica apuntan a salvaguardas existentes", () => {
  const ids = new Set(datos.catalogo.salvaguardas.map((s) => s.id));
  for (const perfil of datos.sectores.perfiles) {
    for (const n of perfil.noAplica || []) {
      assert.ok(ids.has(n.id), `${perfil.id}: ${n.id} no existe`);
      assert.ok(n.justificacion.length >= 20, `${perfil.id}: justificación corta para ${n.id}`);
    }
  }
});

test("una alteración de conteos es detectada", () => {
  const roto = structuredClone(datos);
  roto.catalogo.meta.conteos.ig1 = 55;
  const { errores } = validarDatos(roto);
  assert.ok(errores.some((e) => e.includes("meta.conteos.ig1")));
});
