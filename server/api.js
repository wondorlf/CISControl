// Rutas de la API REST. Validación de entradas con zod y respuestas JSON.
import { Router } from "express";
import { z } from "zod";
import { catalogo, sectores, glosario, contenidoIG2, contenidoIG3, contenidoCompleto, mapeos, palabrasClave, salvaguardaConGuia } from "./data.js";
import { calcular, siguienteMejorAccion, ESTADOS } from "../public/js/calc.js";

const VERSION = "1.0.0";

const RespuestaSchema = z.object({
  estado: z.enum(ESTADOS),
  evidencias: z.number().int().min(0).max(999).optional(),
  justificacion: z.string().max(2000).optional(),
});

const AuditoriaSchema = z.object({
  targetIG: z.number().int().min(1).max(3),
  sector: z.string().max(60).optional(),
  respuestas: z.record(z.string().regex(/^([0-9]{1,2})\.([0-9]{1,2})$/), RespuestaSchema),
  umbrales: z
    .object({
      cumple: z.number().int().min(1).max(100),
      observaciones: z.number().int().min(0).max(100),
    })
    .partial()
    .optional(),
});

const ETAG_CATALOGO = `W/"cis-${catalogo.meta.version}-${catalogo.salvaguardas.length}"`;

export function api() {
  const router = Router();

  router.get("/salud", (_req, res) => {
    res.json({ ok: true, version: VERSION, catalogo: catalogo.meta.version, entorno: process.env.APP_ENTORNO || "local" });
  });

  router.get("/meta", (_req, res) => {
    res.json({
      app: "CISBiblia",
      version: VERSION,
      catalogo: catalogo.meta,
      perfiles: sectores.perfiles.map((p) => ({ id: p.id, nombre: p.nombre, naturaleza: p.naturaleza })),
    });
  });

  router.get("/catalogo", (req, res) => {
    if (req.headers["if-none-match"] === ETAG_CATALOGO) return res.status(304).end();
    res.set("etag", ETAG_CATALOGO).set("cache-control", "public, max-age=300").json(catalogo);
  });

  router.get("/catalogo/:id", (req, res) => {
    if (!/^[0-9]{1,2}\.[0-9]{1,2}$/.test(req.params.id)) {
      return res.status(400).json({ error: "Identificador de salvaguarda inválido" });
    }
    const salvaguarda = salvaguardaConGuia(req.params.id);
    if (!salvaguarda) return res.status(404).json({ error: "Salvaguarda no encontrada" });
    res.json(salvaguarda);
  });

  router.get("/contenido", (_req, res) => {
    res.set("cache-control", "public, max-age=300").json(contenidoCompleto);
  });

  router.get("/palabras-clave", (_req, res) => {
    res.set("cache-control", "public, max-age=300").json(palabrasClave);
  });

  router.get("/contenido/ig2", (_req, res) => {
    res.set("cache-control", "public, max-age=300").json(contenidoIG2);
  });

  router.get("/contenido/ig3", (_req, res) => {
    res.set("cache-control", "public, max-age=300").json(contenidoIG3);
  });

  router.get("/sectores", (_req, res) => {
    res.set("cache-control", "public, max-age=300").json(sectores);
  });

  router.get("/glosario", (_req, res) => {
    res.set("cache-control", "public, max-age=300").json(glosario);
  });

  router.get("/mapeos", (_req, res) => {
    res.set("cache-control", "public, max-age=300").json(mapeos);
  });

  router.post("/veredicto", (req, res) => {
    const parsed = AuditoriaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        error: "Datos de auditoría inválidos",
        detalles: parsed.error.issues.slice(0, 8).map((i) => ({ ruta: i.path.join("."), mensaje: i.message })),
      });
    }
    const perfil = sectores.perfiles.find((p) => p.id === parsed.data.sector) || null;
    const resultado = calcular(catalogo, parsed.data);
    res.json({ ...resultado, siguiente: siguienteMejorAccion(catalogo, parsed.data, perfil) });
  });

  router.use((_req, res) => res.status(404).json({ error: "Recurso no encontrado" }));

  return router;
}
