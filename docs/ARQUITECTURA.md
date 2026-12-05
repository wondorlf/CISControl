# CISBiblia — Arquitectura

Aplicación web (PWA) con un servidor Node.js y un cliente que funciona sin
conexión después de la primera carga.

```
Navegador                         Servidor
┌─────────────────────┐          ┌──────────────────────┐
│ Vistas y estado     │  /api/*  │ Express + helmet     │
│ IndexedDB           │◄────────►│ Catálogo y contenido │
│ Service Worker      │          │ Validación con zod   │
└─────────────────────┘          └──────────────────────┘
```

## Datos

| Archivo | Contenido |
|---------|-----------|
| `data/cis-controls-v8.1.json` | 18 controles y 153 salvaguardas con su nivel IG y tipo de activo. |
| `data/contenido/ig1.json`, `ig2.json`, `ig3.json` | Ficha de consulta de cada salvaguarda: qué es, pasos, ejemplo, evidencia y error común. |
| `data/contenido/auditoria.json` | Prueba recomendada y riesgo asociado de cada salvaguarda. |
| `data/palabras-clave.json` | 30 palabras clave del índice de consulta. |
| `data/sectores.json` | Perfiles sectoriales con prioridades, ejemplos y normativa colombiana. |
| `data/glosario.json` | Términos en lenguaje sencillo. |
| `data/mapeos.json` | Correspondencia de cada control con ISO 27001, NIST CSF 2.0 y Ley 1581. |

El servidor une la ficha de consulta con la prueba y el riesgo, y entrega todo
por `/api`. El navegador guarda una copia para arrancar sin red.

## Cliente

| Archivo | Responsabilidad |
|---------|-----------------|
| `public/js/app.js` | Arranque, rutas y tema. |
| `public/js/api.js` | Descarga y caché del catálogo y del contenido. |
| `public/js/busqueda.js` | Buscador por relevancia, sinónimos y preguntas. |
| `public/js/calc.js` | Motor de puntaje y veredicto, compartido con la API. |
| `public/js/db.js` | Persistencia en IndexedDB con respaldo en localStorage. |
| `public/js/views/biblia.js` | Índice de palabras clave, búsqueda y fichas de auditoría. |
| `public/js/views/` | Inicio, guía, normativa, checklist, evidencias, veredicto, ajustes y configuración inicial. |
| `public/sw.js` | Caché sin conexión. |

## Servidor

- `server/index.js`: Express, cabeceras de seguridad y entrega de la aplicación.
- `server/api.js`: endpoints de catálogo, contenido, glosario, palabras clave y cálculo del veredicto.
- `server/data.js`: carga de los archivos JSON.

La API es de solo lectura, salvo `POST /api/veredicto`, que recalcula el puntaje
sin guardar nada.

## Seguridad

- Sin cuentas ni sesiones: la aplicación abre directo.
- Política de contenido estricta (`default-src 'self'`), sin scripts en línea.
- HSTS y redirección a HTTPS solo cuando `APP_URL` empieza por `https://`.
- Las evidencias se guardan en el navegador con huella SHA-256.
- No se envían datos de auditoría al servidor.
