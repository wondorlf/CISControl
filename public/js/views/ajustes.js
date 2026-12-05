import {
  estado,
  guardar,
  cerrarAuditoria,
  abrirRevision,
  borrarDatos,
} from "../store.js";
import { getCatalogo, getSectores, getOrigen } from "../api.js";
import { perfilActual, resultadoActual } from "../resultado.js";
import { icon } from "../icons.js";
import {
  esc,
  ik,
  fmtFecha,
  fmtTamano,
  TEXTO_VEREDICTO,
  toast,
  confirmar,
} from "../ui.js";
import { estimarUso } from "../db.js";
import { descargarRespaldo, importarRespaldo } from "../respaldo.js";
import { render } from "../bus.js";

const NATURALEZA = {
  publica: "Sector público",
  privada: "Sector privado",
  mixta: "Mixta o especializada",
};

const TEMAS = [
  ["auto", "Automático", "Sigue el tema del sistema"],
  ["light", "Claro", "Fondo blanco y texto oscuro"],
  ["dark", "Oscuro", "Fondo oscuro para salas con poca luz"],
];

function aplicarTemaVisual() {
  const efectivo =
    estado.tema === "light" || estado.tema === "dark"
      ? estado.tema
      : matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  document.documentElement.dataset.theme = efectivo;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", efectivo === "dark" ? "#0B1220" : "#2563EB");
  const boton = document.getElementById("btn-tema");
  if (boton) boton.innerHTML = icon(efectivo === "dark" ? "sun" : "moon", 16);
}

function opcionesSector(actual) {
  const perfiles = getSectores()?.perfiles || [];
  return Object.entries(NATURALEZA)
    .map(([clave, titulo]) => {
      const lista = perfiles.filter((p) => p.naturaleza === clave);
      if (!lista.length) return "";
      return `<optgroup label="${esc(titulo)}">
        ${lista
          .map(
            (p) =>
              `<option value="${esc(p.id)}" ${p.id === actual ? "selected" : ""}>${esc(p.nombre)} · IG recomendado ${p.igSugerido}</option>`
          )
          .join("")}
      </optgroup>`;
    })
    .join("");
}

function guardarEntidad({ silencioso = false } = {}) {
  const nombre = document.getElementById("org-nombre")?.value.trim() || "";
  const sector = document.getElementById("org-sector")?.value || "";
  if (nombre.length < 2) {
    toast("Escribe el nombre de la entidad (mínimo 2 caracteres).", "error");
    return false;
  }
  const perfil = (getSectores()?.perfiles || []).find((p) => p.id === sector);
  if (!perfil) {
    toast("Selecciona un perfil sectorial válido.", "error");
    return false;
  }
  estado.org = {
    ...(estado.org || {}),
    nombre,
    sector,
    creado: estado.org?.creado || new Date().toISOString(),
    actualizado: new Date().toISOString(),
  };
  guardar(true);
  if (!silencioso) toast("Perfil de la entidad guardado", "success");
  return true;
}

const vista = {
  titulo: "Ajustes",
  html() {
    const catalogo = getCatalogo();
    const perfil = perfilActual();
    const r = resultadoActual();
    const ig = estado.auditoria.targetIG;
    const recomendado = Number(perfil?.igSugerido || 1);
    const conteos = catalogo?.meta?.conteos || { ig1: 56, ig2: 130, ig3: 153 };
    const cerrada = estado.auditoria.cerrada;
    const org = estado.org;

    return `
      <div class="page-head">
        <div>
          <h1>Ajustes</h1>
          <p>Perfil de la entidad, nivel meta, puntos de corte y copia de seguridad. Si cambias de sector, se reordenan las prioridades y los ejemplos en toda la app.</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-exportar>${ik("download", 14)} Exportar respaldo</button>
          <button class="btn" data-importar>${ik("upload", 14)} Importar</button>
        </div>
      </div>

      <div class="grid grid-2" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head"><h2>Perfil de la entidad</h2>${perfil ? `<span class="badge badge-blue">${esc(perfil.nombre)}</span>` : ""}</div>
          <div class="field" style="margin-bottom:12px">
            <label for="org-nombre">Nombre de la entidad</label>
            <input class="input" id="org-nombre" maxlength="120" value="${esc(org?.nombre || "")}" placeholder="Ejemplo: ESE Hospital San Rafael">
          </div>
          <div class="field" style="margin-bottom:12px">
            <label for="org-sector">Tipo de entidad / sector</label>
            <select class="select" id="org-sector">${opcionesSector(org?.sector || perfil?.id || "")}</select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary" data-guardar-entidad>${ik("save", 14)} Guardar perfil</button>
            ${
              perfil
                ? `<button class="btn" data-aplicar-ig>${ik("target", 14)} Aplicar IG${recomendado} recomendado</button>`
                : ""
            }
          </div>
          ${
            perfil
              ? `<div class="alert alert-info" style="margin-top:12px">${ik("sparkles", 15)}
                  <div class="small"><b>${esc(perfil.nombre)}.</b> ${esc(perfil.enfoque)}</div>
                </div>
                ${
                  perfil.riesgos?.length
                    ? `<div class="micro" style="margin-top:12px">Riesgos del perfil</div><ul class="steps" style="margin-top:4px">${perfil.riesgos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
                    : ""
                }
                ${
                  perfil.normativa?.length
                    ? `<div class="small muted" style="margin-top:8px">Normativa: ${perfil.normativa.map((x) => esc(x)).join(" · ")}</div>`
                    : ""
                }`
              : ""
          }
        </div>

        <div class="card">
          <div class="card-head"><h2>Nivel meta</h2><span class="badge badge-blue">IG${ig}</span></div>
          <p class="small muted" style="margin-bottom:10px">El nivel define cuántas salvaguardas entran al cálculo. Toda organización debe cubrir IG1; IG2 e IG3 se suman encima.</p>
          <div class="guide-options" style="grid-template-columns:repeat(3,minmax(0,1fr))">
            ${[1, 2, 3]
              .map((n) => {
                const total = n === 1 ? conteos.ig1 : n === 2 ? conteos.ig2 : conteos.ig3;
                const activo = ig === n;
                const sugerido = recomendado === n;
                return `<button class="guide-opt" data-ig="${n}" ${cerrada ? "disabled" : ""} aria-pressed="${activo}"
                  style="${activo ? "border-color:var(--accent);background:var(--accent-soft);" : ""}${cerrada ? "opacity:.6;cursor:not-allowed;" : ""}">
                  <b>${ik(activo ? "checkCircle" : "circle", 14)} IG${n} ${sugerido ? `<span class="badge badge-blue">Sugerido</span>` : ""}</b>
                  <span>${total} salvaguardas acumuladas</span>
                </button>`;
              })
              .join("")}
          </div>
          ${
            ig < recomendado
              ? `<div class="alert alert-warning" style="margin-top:10px">${ik("alert", 15)}
                  <div class="small">Tu perfil sugiere <b>IG${recomendado}</b> y estás evaluando IG${ig}. Empezar por IG1 es válido, pero el informe no cubrirá lo que este sector suele exigir.</div>
                </div>`
              : ig > recomendado
                ? `<div class="alert alert-info" style="margin-top:10px">${ik("info", 15)}
                    <div class="small">Vas por encima de lo recomendado para el perfil (IG${recomendado}). Asegura primero que IG1 e IG2 estén sólidos antes de sumar IG3.</div>
                  </div>`
                : `<p class="small muted" style="margin-top:10px">${ik("checkCircle", 12)} Coincide con el nivel recomendado para ${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}.</p>`
          }

          <div style="border-top:1px solid var(--border);margin:16px 0 12px"></div>
          <div class="micro">Puntos de corte del veredicto</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">
            <div class="field" style="flex:1;min-width:130px">
              <label for="umbral-cumple">Cumple desde (%)</label>
              <input class="input" id="umbral-cumple" type="number" min="1" max="100" step="1" value="${estado.auditoria.umbrales.cumple}" ${cerrada ? "disabled" : ""}>
            </div>
            <div class="field" style="flex:1;min-width:130px">
              <label for="umbral-obs">Observaciones desde (%)</label>
              <input class="input" id="umbral-obs" type="number" min="0" max="99" step="1" value="${estado.auditoria.umbrales.observaciones}" ${cerrada ? "disabled" : ""}>
            </div>
          </div>
          <p class="small muted" style="margin-top:8px">Un hallazgo crítico abierto impide el veredicto «Cumple» aunque el puntaje sea alto.</p>
          <button class="btn" style="margin-top:8px" data-guardar-umbrales ${cerrada ? "disabled" : ""}>${ik("save", 14)} Guardar umbrales</button>
        </div>
      </div>

      <div class="grid grid-2" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head">
            <h2>Auditoría</h2>
            ${cerrada ? `<span class="badge badge-neutral">${ik("lock", 11)} Cerrada</span>` : `<span class="badge badge-success">${ik("pencil", 11)} Abierta</span>`}
          </div>
          <div class="list">
            <div class="list-row">
              <span style="color:var(--accent)">${ik("target", 16)}</span>
              <div class="list-row-main"><div class="list-title">Veredicto actual</div><div class="list-sub">${r ? `${r.puntaje}% · ${r.evaluadas} de ${r.universo} evaluadas` : "Sin datos"}</div></div>
              ${r ? `<span class="badge badge-${r.veredicto === "cumple" ? "success" : r.veredicto === "observaciones" ? "warning" : "danger"}">${TEXTO_VEREDICTO[r.veredicto]}</span>` : ""}
            </div>
            <div class="list-row">
              <span style="color:var(--muted)">${ik("clock", 16)}</span>
              <div class="list-row-main"><div class="list-title">Creada</div><div class="list-sub">${fmtFecha(estado.auditoria.creada, true)}</div></div>
            </div>
            <div class="list-row">
              <span style="color:var(--muted)">${ik("file", 16)}</span>
              <div class="list-row-main"><div class="list-title">Historial de cierres</div><div class="list-sub">${estado.historial.length} resultado${estado.historial.length === 1 ? "" : "s"} guardado${estado.historial.length === 1 ? "" : "s"}</div></div>
              <span class="badge">${estado.historial.length}</span>
            </div>
            <div class="list-row">
              <span style="color:var(--muted)">${ik("camera", 16)}</span>
              <div class="list-row-main"><div class="list-title">Evidencias</div><div class="list-sub">${estado.evidencias.length} archivo${estado.evidencias.length === 1 ? "" : "s"} local${estado.evidencias.length === 1 ? "" : "es"}</div></div>
              <span class="badge">${estado.evidencias.length}</span>
            </div>
          </div>
          ${
            cerrada
              ? `<div class="alert alert-info" style="margin-top:12px">${ik("lock", 15)}<div class="small">Cerrada el ${fmtFecha(estado.auditoria.cerradaEn, true)}. Al abrir una revisión se copian las respuestas actuales y el cierre queda en el historial.</div></div>
                <button class="btn btn-primary" style="margin-top:10px" data-abrir>${ik("refresh", 14)} Abrir revisión</button>`
              : `<p class="small muted" style="margin-top:10px">Cerrar guarda una foto del resultado y deja la auditoría en solo lectura. Es lo que se entrega.</p>
                <button class="btn btn-primary" style="margin-top:8px" data-cerrar>${ik("lock", 14)} Cerrar auditoría</button>`
          }
        </div>

        <div class="card">
          <div class="card-head"><h2>Datos y respaldo</h2></div>
          <div class="alert alert-warning">${ik("alert", 15)}
            <div class="small"><b>Todo vive en este navegador.</b> Si borras los datos del sitio o cambias de equipo, se pierde la auditoría. Exporta el JSON con frecuencia.</div>
          </div>
          <div class="list" style="margin-top:10px">
            <div class="list-row">
              <span style="color:var(--accent)">${ik("database", 16)}</span>
              <div class="list-row-main"><div class="list-title">Espacio usado en el navegador</div><div class="list-sub" id="uso-almacenamiento">Calculando…</div></div>
            </div>
            <div class="list-row">
              <span style="color:var(--muted)">${ik("cloudOff", 16)}</span>
              <div class="list-row-main"><div class="list-title">Origen de los datos</div><div class="list-sub">${getOrigen() === "red" ? "Servidor local" : "Copia sin conexión"} · catálogo v${esc(catalogo?.meta?.version || "8.1")}</div></div>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <button class="btn" data-exportar>${ik("download", 14)} Exportar JSON</button>
            <button class="btn" data-importar>${ik("upload", 14)} Importar JSON</button>
            <input type="file" id="file-importar" accept="application/json,.json" hidden>
          </div>
          <p class="small muted" style="margin-top:10px">El JSON incluye respuestas, notas, perfil e historial. <b>No incluye los archivos de evidencia</b>, solo sus datos y huellas: guárdalos aparte si los necesitas.</p>
          <div style="border-top:1px solid var(--danger-600);margin:16px 0 12px;opacity:.4"></div>
          <button class="btn btn-danger" data-borrar-todo>${ik("trash", 14)} Borrar todo y empezar de nuevo</button>
          <p class="small muted" style="margin-top:6px">Elimina auditoría, evidencias, notas e historial de este navegador y vuelve a la configuración inicial. No se puede deshacer.</p>
        </div>
      </div>

      <div class="grid grid-2" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head"><h2>Apariencia</h2></div>
          <div class="field">
            <label for="tema">Tema de la interfaz</label>
            <select class="select" id="tema">
              ${TEMAS.map(([v, t, d]) => `<option value="${v}" ${estado.tema === v ? "selected" : ""}>${t} — ${d}</option>`).join("")}
            </select>
          </div>
          <p class="small muted" style="margin-top:8px">El tema no afecta los datos ni el informe impreso, que siempre sale en blanco y negro legible.</p>
        </div>

        <div class="card">
          <div class="card-head"><h2>Acerca de CISBiblia</h2><span class="badge">v1.0</span></div>
          <p class="small" style="color:var(--text-2)">Consulta, implementación y auditoría de CIS Controls v8.1 con ejemplos por sector. Funciona sin conexión y guarda todo en el navegador.</p>
          <div class="small muted" style="margin-top:8px;display:flex;flex-direction:column;gap:4px">
            <span><b>Catálogo:</b> 18 controles y 153 salvaguardas · versión ${esc(catalogo?.meta?.version || "8.1")}.</span>
            <span><b>Licencia del original:</b> CC BY-NC-ND 4.0 (CIS). Los textos en español son redacción propia; no se redistribuye el documento oficial.</span>
            <span><b>Alcance:</b> orienta y documenta; no certifica cumplimiento ni sustituye una auditoría independiente.</span>
            <span><b>Fuente oficial:</b> <a href="https://www.cisecurity.org/controls" target="_blank" rel="noopener noreferrer">cisecurity.org/controls</a></span>
          </div>
        </div>
      </div>

      <div class="alert alert-info no-print">${ik("help", 15)}
        <div class="small">¿Vas a cambiar de sector a mitad de la auditoría? Es posible: las respuestas se conservan, pero cambian las prioridades, los ejemplos y las justificaciones sugeridas. Revisa el veredicto después del cambio.</div>
      </div>`;
  },
  montar(raiz) {
    let archivoImportar = null;

    raiz.querySelector("[data-guardar-entidad]")?.addEventListener("click", () => {
      if (guardarEntidad()) render();
    });

    raiz.querySelector("#org-sector")?.addEventListener("change", () => {
      if (!guardarEntidad({ silencioso: true })) return;
      const perfil = perfilActual();
      toast(`Perfil actualizado. Sugerido: IG${perfil?.igSugerido || 1}`);
      render();
    });

    raiz.querySelector("[data-aplicar-ig]")?.addEventListener("click", () => {
      const sugerido = Number(perfilActual()?.igSugerido || 1);
      if (estado.auditoria.cerrada) return toast("Abre una revisión para cambiar el nivel.", "error");
      if (estado.auditoria.targetIG === sugerido) return toast(`Ya estás en IG${sugerido}`);
      estado.auditoria.targetIG = sugerido;
      guardar(true);
      toast(`Nivel meta cambiado a IG${sugerido}`, "success");
      render();
    });

    raiz.querySelectorAll("[data-ig]").forEach((b) => {
      b.addEventListener("click", () => {
        if (estado.auditoria.cerrada) return;
        const nuevo = Number(b.dataset.ig);
        if (nuevo === estado.auditoria.targetIG) return;
        estado.auditoria.targetIG = nuevo;
        guardar(true);
        toast(`Nivel meta: IG${nuevo}`);
        render();
      });
    });

    raiz.querySelector("[data-guardar-umbrales]")?.addEventListener("click", () => {
      if (estado.auditoria.cerrada) return toast("Abre una revisión para cambiar umbrales.", "error");
      const cumple = Number(raiz.querySelector("#umbral-cumple").value);
      const observaciones = Number(raiz.querySelector("#umbral-obs").value);
      if (!Number.isFinite(cumple) || !Number.isFinite(observaciones)) return toast("Los umbrales deben ser números.", "error");
      if (cumple < 1 || cumple > 100 || observaciones < 0 || observaciones > 99) {
        return toast("Usa 1–100 para «Cumple» y 0–99 para «Observaciones».", "error");
      }
      if (observaciones >= cumple) return toast("«Observaciones» debe ser menor que «Cumple».", "error");
      estado.auditoria.umbrales = { cumple, observaciones };
      guardar(true);
      toast("Umbrales actualizados");
      render();
    });

    raiz.querySelector("[data-cerrar]")?.addEventListener("click", async () => {
      const r = resultadoActual();
      const ok = await confirmar({
        titulo: "Cerrar auditoría",
        texto: `Se guardará una copia del resultado actual (${r?.puntaje || 0} %) en el historial y la auditoría quedará en solo lectura.`,
        confirmar: "Cerrar auditoría",
      });
      if (!ok) return;
      cerrarAuditoria();
      toast("Auditoría cerrada", "success");
      render();
    });

    raiz.querySelector("[data-abrir]")?.addEventListener("click", async () => {
      const ok = await confirmar({
        titulo: "Abrir revisión",
        texto: "Se crea una revisión nueva con las respuestas actuales. El resultado cerrado queda en el historial.",
        confirmar: "Abrir revisión",
      });
      if (!ok) return;
      abrirRevision();
      toast("Revisión abierta");
      render();
    });

    raiz.querySelector("#tema")?.addEventListener("change", (e) => {
      estado.tema = e.target.value;
      guardar(true);
      aplicarTemaVisual();
      toast("Tema actualizado");
    });

    raiz.querySelectorAll("[data-exportar]").forEach((b) => {
      b.addEventListener("click", descargarRespaldo);
    });

    raiz.querySelectorAll("[data-importar]").forEach((b) => {
      b.addEventListener("click", () => {
        archivoImportar = raiz.querySelector("#file-importar");
        archivoImportar.click();
      });
    });

    raiz.querySelector("#file-importar")?.addEventListener("change", async (e) => {
      const archivo = e.target.files?.[0];
      e.target.value = "";
      await importarRespaldo(archivo);
    });

    raiz.querySelector("[data-borrar-todo]")?.addEventListener("click", async () => {
      const ok = await confirmar({
        titulo: "Borrar todos los datos",
        texto: "Se eliminarán auditoría, evidencias, notas, favoritos e historial de este navegador. Exporta un respaldo antes si lo necesitas. Esta acción no se puede deshacer.",
        confirmar: "Continuar",
        peligro: true,
      });
      if (!ok) return;
      const seguro = await confirmar({
        titulo: "Confirmación final",
        texto: "Última confirmación: no habrá forma de recuperar los datos locales. ¿Borrar todo?",
        confirmar: "Borrar definitivamente",
        peligro: true,
      });
      if (!seguro) return;
      await borrarDatos();
      location.hash = "#/onboarding";
      location.reload();
    });

    estimarUso().then((uso) => {
      const nodo = raiz.querySelector("#uso-almacenamiento");
      if (!nodo) return;
      if (!uso) {
        nodo.textContent = "El navegador no informa el uso de almacenamiento";
        return;
      }
      nodo.textContent = `${fmtTamano(uso.usage || 0)} de ${fmtTamano(uso.quota || 0)} disponibles`;
    });
  },
};

export default vista;
