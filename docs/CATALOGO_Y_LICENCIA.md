# CISBiblia — Catálogo y licencia

## Qué contiene la app

| Archivo | Contenido | Origen |
|---------|-----------|--------|
| `data/cis-controls-v8.1.json` | 18 controles, 153 salvaguardas con ID, control, título propio, título de referencia (inglés), IG mínimo, tipo de activo | Hechos públicos (IDs, IG, activo) + **redacción propia en español** |
| `data/contenido/ig1.json` | 56 fichas de consulta (qué, ejemplo, evidencia, error, esfuerzo, impacto, pasos) | **Redacción 100 % propia** |
| `data/contenido/ig2.json` y `ig3.json` | 97 fichas de consulta restantes | **Redacción 100 % propia** |
| `data/contenido/auditoria.json` | Prueba recomendada y riesgo asociado de las 153 salvaguardas | **Redacción 100 % propia** |
| `data/palabras-clave.json` | 30 palabras clave del índice de consulta | **Redacción propia** |
| `data/sectores.json` | 10 perfiles con prioridad, riesgos, normativa, ejemplos, justificaciones «no aplica» | **Redacción propia** basada en fuentes públicas |
| `data/glosario.json` | 24 términos en lenguaje simple | **Redacción propia** |
| `data/source/cis-v8.1-ids.json` | Solo IDs, título corto en inglés, IG, activo (sin texto descriptivo) | Fuente verificada: https://github.com/Faux16/crml |

---

## Licencia de CIS Controls

**CIS Controls® v8.1** es propiedad de **Center for Internet Security, Inc.** y está bajo **CC BY-NC-ND 4.0** (Attribution-NonCommercial-NoDerivatives).

> **Resumen CC BY-NC-ND 4.0**: puedes compartir el material original (copiar y redistribuir en cualquier medio o formato) **siempre que** des atribución, no lo uses con fines comerciales y **no crees obras derivadas**. Si modificas el material, no puedes distribuir la versión modificada.

---

## Qué hace CISBiblia (y qué NO)

| Acción | ¿Lo hace? | Justificación |
|--------|-----------|---------------|
| Redistribuir el texto descriptivo oficial de CIS | **NO** | Prohibido por ND (NoDerivatives) |
| Usar los identificadores (1.1, 1.2… 18.8) | **SÍ** | Hechos públicos, no protegidos por copyright |
| Usar el nivel IG mínimo de cada salvaguarda | **SÍ** | Hecho público |
| Usar el tipo de activo (device, application, data…) | **SÍ** | Hecho público |
| Usar el título corto en inglés como *referencia* | **SÍ** | Título corto = identificador, no obra creativa |
| Escribir títulos, descripciones, pasos, ejemplos en español | **SÍ** | Obra derivada **propia**, no copia del original |
| Incluir mapeos a NIST CSF 2.0, ISO 27001, etc. | **SÍ** | Hechos públicos (CIS los publica) |
| Cobrar por la app o usarla comercialmente | **NO** (salvo acuerdo con CIS) | NC (NonCommercial) |

> **Conclusión**: CISBiblia **no redistribuye** el texto de CIS. Usa hechos públicos (IDs, IG, activo, título corto de referencia) y añade **contenido propio original en español** (títulos, qué significa, pasos, ejemplos, evidencias, errores, esfuerzo, impacto). Esto es compatible con CC BY-NC-ND 4.0.

---

## Fuente de los hechos públicos

- **Lista oficial de controles**: https://www.cisecurity.org/controls/cis-controls-list
- **Grupos de implementación (IG1/IG2/IG3)**: https://www.cisecurity.org/controls/implementation-groups
- **IG1 detalle**: https://www.cisecurity.org/controls/implementation-groups/ig1
- **Versión 8.1 (añade función Govern)**: https://www.cisecurity.org/controls/v8-1
- **Mapeos oficiales** (CIS v8.1 → CISA CPGs, CAN/DGSI, CSA CCM): https://www.cisecurity.org/controls/mappings
- **Fuente estructurada (YAML/JSON)**: https://github.com/Faux16/crml (examples/control_catalogs/cisv8-control-catalog.yaml) — usada para `data/source/cis-v8.1-ids.json`

---

## Validación automática

`scripts/validate-catalog.mjs` (y `npm run validate:catalog`) verifica:

1. 18 controles, 153 salvaguardas.
2. Distribución exacta: IG1=56, IG1+IG2=130, Total=153.
3. Cada salvaguarda tiene ID válido (`N.N`), control existente, IG 1-3, activo conocido.
4. Títulos propios y de referencia no vacíos.
5. 153 fichas de consulta completas y 153 fichas de auditoría con prueba y riesgo.
6. Índice de 30 palabras clave, dentro del rango de 15 a 50.
7. 10 perfiles sectoriales con prioridad 1-5 en 18 controles, riesgos/normativa no vacíos, justificaciones «no aplica» ≥20 caracteres.
8. 24 términos de glosario completos.
9. Coincidencia IG y activo con la fuente `cis-v8.1-ids.json`.

---

## Cómo regenerar el catálogo

1. Si CIS publica una versión nueva (v8.2, v9…):
   - Descarga el Excel oficial.
   - Guárdalo como CSV UTF-8.
   - Ejecuta: `node scripts/import-cis.mjs ruta/archivo.csv --force`
   - Ejecuta: `npm run build:catalog`
   - Ejecuta: `npm run validate:catalog`

2. `scripts/build-catalog.mjs` toma los IDs/IG/activo de `data/source/cis-v8.1-ids.json` y los títulos/descripciones propios (hardcoded en el script) para generar `data/cis-controls-v8.1.json`.

3. **Nunca** copies descripciones del Excel oficial al script. Escribe tus propios textos en español.

---

## Aviso legal en la app

La app muestra en Ajustes → Acerca de:

> **CISBiblia** es una herramienta de apoyo para la implementación y auditoría de CIS Controls v8.1.  
> No reproduce el texto oficial de CIS Controls (CC BY-NC-ND 4.0). Usa identificadores, niveles IG y tipos de activo —hechos públicos— más redacción propia en español.  
> **No certifica cumplimiento** ni sustituye una auditoría independiente.  
> CIS Controls® y CIS Critical Security Controls® son marcas registradas de Center for Internet Security, Inc.