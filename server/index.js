// Servidor Node/Express de CISBiblia.
// Acceso por IP sobre HTTP en la red local (requisito EGAN). No hay login ni
// cuentas: el estado y las evidencias viven solo en el navegador.
import express from "express";
import helmet from "helmet";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { api } from "./api.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLICO = join(RAIZ, "public");
const PUERTO = Number(process.env.PORT || 4170);
const HOST = process.env.HOST || "0.0.0.0";
const HAY_TLS = String(process.env.APP_URL || "").startsWith("https://");

const app = express();
app.disable("x-powered-by");
// Detrás de Caddy/Nginx con HTTPS, la IP real llega en X-Forwarded-For.
app.set("trust proxy", HAY_TLS ? 1 : false);

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        "default-src": ["'self'"],
        "img-src": ["'self'", "data:", "blob:"],
        // Las vistas usan atributos style="…" para anchos de progreso, colores y
        // espaciados calculados. Sin 'unsafe-inline' el navegador los bloquea y
        // el layout se rompe; los scripts siguen restringidos a 'self'.
        "style-src": ["'self'", "'unsafe-inline'"],
        "script-src": ["'self'"],
        "connect-src": ["'self'"],
        "font-src": ["'self'"],
        "worker-src": ["'self'", "blob:"],
        "object-src": ["'none'"],
        "base-uri": ["'none'"],
        "form-action": ["'self'"],
        "frame-ancestors": ["'none'"],
        // Solo se fuerza HTTPS cuando la app declara APP_URL=https://.
        "upgrade-insecure-requests": HAY_TLS ? [] : null,
      },
    },
    // Sin TLS no tiene sentido HSTS; además impediría volver a HTTP.
    hsts: HAY_TLS ? { maxAge: 15552000 } : false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "no-referrer" },
    permissionsPolicy: {
      features: {
        camera: ["self"],
        microphone: [],
        geolocation: [],
        payment: [],
        usb: [],
      },
    },
  })
);

app.use(express.json({ limit: "1mb" }));

app.use(
  express.static(PUBLICO, {
    index: false,
    etag: true,
    lastModified: true,
    setHeaders(res, ruta) {
      if (ruta.endsWith(".html") || ruta.endsWith("sw.js") || ruta.endsWith("manifest.webmanifest")) {
        res.setHeader("cache-control", "no-cache");
      } else {
        res.setHeader("cache-control", "public, max-age=3600");
      }
    },
  })
);

app.use("/api", api());

// Shell de la SPA: cualquier ruta que no sea API ni archivo existente.
app.get(/.*/, (_req, res) => {
  res.setHeader("cache-control", "no-cache");
  res.sendFile(join(PUBLICO, "index.html"));
});

app.use((error, _req, res, _next) => {
  const status = Number(error?.status) || 500;
  if (status >= 500) console.error("[error]", error?.message || error);
  res.status(status).json({ error: status >= 500 ? "Error interno del servidor" : "Solicitud inválida" });
});

const servidor = app.listen(PUERTO, HOST, () => {
  const visible = HOST === "0.0.0.0" ? "localhost" : HOST;
  console.log(`CISBiblia en http://${visible}:${PUERTO} (red local: http://IP:${PUERTO})`);
  console.log(`Catálogo: public/ · API: /api/catalogo`);
  console.log("Acceso: abierto, sin login. Los datos de auditoría quedan en cada navegador.");
});

for (const señal of ["SIGINT", "SIGTERM"]) {
  process.on(señal, () => {
    servidor.close(() => process.exit(0));
  });
}
