import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { calcular, ordenarPendientes, siguienteMejorAccion, ESTADOS, PUNTAJE } from "../public/js/calc.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogo = JSON.parse(readFileSync(join(ROOT, "data", "cis-controls-v8.1.json"), "utf8"));
const ig1 = catalogo.salvaguardas.filter((s) => s.ig === 1);

function auditoria(respuestas = {}, targetIG = 1, umbrales) {
  return { targetIG, respuestas, umbrales: umbrales || { cumple: 95, observaciones: 70 } };
}

function todas(estado, { evidencia = 1 } = {}) {
  return Object.fromEntries(ig1.map((s) => [s.id, { estado, evidencias: evidencia }]));
}

test("el catálogo de prueba tiene el universo IG1 esperado", () => {
  assert.equal(catalogo.controles.length, 18);
  assert.equal(catalogo.salvaguardas.length, 153);
  assert.equal(ig1.length, 56);
});

test("sin respuestas el puntaje es 0 y no cumple", () => {
  const r = calcular(catalogo, auditoria());
  assert.equal(r.puntaje, 0);
  assert.equal(r.confianza, 0);
  assert.equal(r.veredicto, "no-cumple");
  assert.equal(r.evaluadas, 0);
  assert.equal(r.pendientes, 56);
});

test("todo cumple con evidencia da 100 % y veredicto cumple", () => {
  const r = calcular(catalogo, auditoria(todas("cumple")));
  assert.equal(r.puntaje, 100);
  assert.equal(r.confianza, 100);
  assert.equal(r.veredicto, "cumple");
  assert.equal(r.declaradasSinEvidencia, 0);
});

test("todo cumple sin evidencia baja la confianza y cuenta declaraciones", () => {
  const r = calcular(catalogo, auditoria(todas("cumple", { evidencia: 0 })));
  assert.equal(r.puntaje, 100);
  assert.equal(r.confianza, 0);
  assert.equal(r.declaradasSinEvidencia, 56);
  assert.equal(r.declaraciones.length, 56);
  assert.equal(r.declaraciones[0].salvaguarda, ig1[0].id);
});

test("un crítico abierto impide el veredicto cumple aunque el puntaje sea alto", () => {
  const respuestas = todas("cumple");
  respuestas["1.1"] = { estado: "no", evidencias: 1 };
  const r = calcular(catalogo, auditoria(respuestas));
  assert.equal(r.criticosAbiertos, 1);
  assert.ok(r.puntaje >= 95);
  assert.equal(r.pendientes, 0);
  assert.equal(r.veredicto, "no-cumple");
});

test("una salvaguarda no aplica sale del cálculo y no resta", () => {
  const respuestas = todas("cumple");
  respuestas["1.1"] = { estado: "na", evidencias: 0, justificacion: "No hay servidores propios en esta sede." };
  const r = calcular(catalogo, auditoria(respuestas));
  assert.equal(r.evaluadas, 56);
  assert.equal(r.aplicables, 55);
  assert.equal(r.puntaje, 100);
  assert.equal(r.veredicto, "cumple");
});

test("los umbrales personalizados cambian el veredicto", () => {
  const respuestas = todas("cumple");
  respuestas["1.1"] = { estado: "parcial", evidencias: 1 };
  const r = calcular(catalogo, auditoria(respuestas, 1, { cumple: 100, observaciones: 95 }));
  assert.ok(r.puntaje > 95 && r.puntaje < 100);
  assert.equal(r.veredicto, "observaciones");
});

test("el puntaje promedia sobre todo el universo aplicable, no solo lo respondido", () => {
  const respuestas = { "1.1": { estado: "parcial", evidencias: 0 } };
  const r = calcular(catalogo, auditoria(respuestas));
  assert.equal(r.aplicables, 56);
  assert.equal(r.evaluadas, 1);
  assert.equal(r.pendientes, 55);
  assert.equal(r.puntaje, Math.round(PUNTAJE.parcial / 56));
  assert.equal(r.veredicto, "no-cumple");
});

test("responder seis salvaguardas no da veredicto cumple ni 100 %", () => {
  const respuestas = Object.fromEntries(ig1.slice(0, 6).map((s) => [s.id, { estado: "cumple", evidencias: 1 }]));
  const r = calcular(catalogo, auditoria(respuestas));
  assert.equal(r.evaluadas, 6);
  assert.equal(r.pendientes, 50);
  assert.ok(r.puntaje < 20, `puntaje ${r.puntaje}`);
  assert.equal(r.veredicto, "no-cumple");
});

test("ordenarPendientes prioriza el control que el perfil marca como urgente", () => {
  const sector = { prioridad: { "1": 1, "2": 5 } };
  const cola = ordenarPendientes(catalogo, auditoria(), sector);
  assert.equal(cola[0].control, 2);
  const siguiente = siguienteMejorAccion(catalogo, auditoria(), sector);
  assert.equal(siguiente.control, 2);
});

test("ESTADOS contiene los cinco estados del flujo", () => {
  assert.deepEqual([...ESTADOS].sort(), ["cumple", "na", "no", "parcial", "sin"].sort());
});
