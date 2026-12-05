import { estado, cerrarAuditoria, abrirRevision } from "../store.js";
import { getCatalogo } from "../api.js";
import { resultadoActual, colaPendientes, perfilActual } from "../resultado.js";
import {
  esc,
  ik,
  fmtFecha,
  anillo,
  COLOR_VEREDICTO,
  TEXTO_VEREDICTO,
  badgeEstado,
  badgeSeveridad,
  vacio,
  toast,
  confirmar,
  descargar,
  csvFilas,
} from "../ui.js";
import { prioridadDe, nivelPrioridad, ejemploDe, riesgos as riesgosPerfil, normativa as normativaPerfil, enfoque as enfoquePerfil, contexto } from "../sector.js";
import { navegar, render } from "../bus.js";

const SEV_PESO = { critica: 3, alta: 2, media: 1, baja: 0 };
const estadoDe = (id) => estado.auditoria.respuestas[id]?.estado || "sin";

function chipPrioridad(control) {
  const p = prioridadDe({ control: Number(control) });
  const n = nivelPrioridad(p);
  return `<span class="badge badge-${n.clase}">${ik(n.icono, 11)} ${esc(n.etiqueta)}</span>`;
}

function hallazgosPriorizados(r) {
  return r.hallazgos
    .map((h) => ({ ...h, prioridad: prioridadDe({ control: h.control }), nivel: nivelPrioridad(prioridadDe({ control: h.control })) }))
    .sort((a, b) => b.prioridad - a.prioridad || SEV_PESO[b.severidad] - SEV_PESO[a.severidad] || a.salvaguarda.localeCompare(b.salvaguarda));
}

function planDeAccion() {
  const catalogo = getCatalogo();
  return colaPendientes()
    .slice(0, 6)
    .map((s) => {
      const control = catalogo?.controles?.find((c) => c.id === s.control);
      return {
        ...s,
        controlTitulo: control?.titulo || "",
        prioridad: prioridadDe(s),
        nivel: nivelPrioridad(prioridadDe(s)),
        actual: estadoDe(s.id),
        ejemplo: ejemploDe(s.id),
      };
    });
}

function noAplicaDeclaradas() {
  return Object.entries(estado.auditoria.respuestas)
    .filter(([, r]) => r.estado === "na")
    .map(([id, r]) => ({ id, justificacion: r.justificacion || "" }));
}

function declaradasSinEvidencia(r) {
  return r.declaraciones || [];
}

function controlesPrioritarios(r) {
  return r.porControl
    .filter((c) => c.total > 0)
    .map((c) => ({ ...c, prioridad: prioridadDe({ control: c.control }), nivel: nivelPrioridad(prioridadDe({ control: c.control })) }))
    .sort((a, b) => b.prioridad - a.prioridad || a.control - b.control);
}

function avisoCierre() {
  if (!estado.auditoria.cerrada) return "";
  return `<div class="alert alert-info no-print" style="margin-bottom:14px">${ik("lock", 15)}
    <div><b>Auditoría cerrada.</b> El veredicto es de solo lectura desde el ${fmtFecha(estado.auditoria.cerradaEn, true)}. Abre una revisión para seguir editando sin perder este resultado.</div>
  </div>`;
}

function firma() {
  return `<div class="firma">Nombre, cargo y firma del responsable de la auditoría</div>`;
}

function bloquePuntaje(r, color, compacto = false) {
  return `<div class="verdict">
    ${anillo(r.puntaje, color, compacto ? 104 : 132)}
    <div class="verdict-copy">
      <div class="micro">Veredicto ${estado.auditoria.cerrada ? "final" : "provisional"}</div>
      <div class="verdict-title" style="color:${color}">
        ${r.veredicto === "cumple" ? ik("shieldCheck", 20) : r.veredicto === "observaciones" ? ik("alert", 20) : ik("xCircle", 20)}
        ${TEXTO_VEREDICTO[r.veredicto]}
      </div>
      <p class="note" style="margin-top:6px">${esc(r.explicacion)}</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
        <span class="badge badge-neutral">Umbral cumple ${estado.auditoria.umbrales.cumple}%</span>
        <span class="badge badge-neutral">Observaciones ${estado.auditoria.umbrales.observaciones}%</span>
        <span class="badge badge-${r.criticosAbiertos ? "danger" : "success"}">${r.criticosAbiertos} crítico${r.criticosAbiertos === 1 ? "" : "s"} abierto${r.criticosAbiertos === 1 ? "" : "s"}</span>
        <span class="badge badge-blue">Confianza ${r.confianza}%</span>
      </div>
    </div>
  </div>`;
}

function tablaHallazgos(r) {
  const lista = hallazgosPriorizados(r);
  if (!lista.length) {
    return `<div class="alert alert-success">${ik("checkCircle", 15)}<div>No hay hallazgos abiertos: ninguna salvaguarda evaluada quedó en «No cumple» o «Parcial».</div></div>`;
  }
  return `<table class="sheet">
    <thead><tr><th>ID</th><th>Hallazgo</th><th class="c">Estado</th><th class="c">Severidad</th><th class="c">Prioridad sector</th><th class="c">Evid.</th></tr></thead>
    <tbody>
      ${lista
        .map(
          (h) => `<tr>
            <td class="mono"><b>${esc(h.salvaguarda)}</b></td>
            <td>${esc(h.titulo)}</td>
            <td class="c">${esc(h.estado === "no" ? "No cumple" : "Parcial")}</td>
            <td class="c">${esc(h.severidad)}</td>
            <td class="c">${esc(h.nivel.etiqueta)}</td>
            <td class="c">${h.evidencia}</td>
          </tr>`
        )
        .join("")}
    </tbody>
  </table>`;
}

function vistaImprimible(r) {
  const org = estado.org;
  const perfil = perfilActual();
  const color = COLOR_VEREDICTO[r.veredicto];
  const plan = planDeAccion();
  const noAplica = noAplicaDeclaradas();
  const riesgos = riesgosPerfil();
  const normas = normativaPerfil();

  return `
    <div class="page-head no-print">
      <div>
        <h1>Informe de veredicto</h1>
        <p>Versión lista para imprimir o guardar como PDF. Incluye puntaje, hallazgos, plan y justificaciones.</p>
      </div>
      <div class="page-actions">
        <button class="btn" data-volver>${ik("arrowLeft", 14)} Volver</button>
        <button class="btn btn-primary" data-imprimir>${ik("printer", 14)} Imprimir o guardar PDF</button>
      </div>
    </div>

    <div class="print-title">
      <div class="micro">CISBiblia · CIS Controls v8.1</div>
      <h1>Informe de veredicto · IG${estado.auditoria.targetIG}</h1>
      <p>${esc(org?.nombre || "")} · ${esc(perfil?.nombre || "")} · ${new Date().toLocaleDateString("es-CO")}</p>
    </div>

    <div class="card">
      <div class="micro">Alcance</div>
      <p class="note" style="margin-top:4px">Se evaluaron ${r.evaluadas} de ${r.universo} salvaguardas del nivel meta IG${estado.auditoria.targetIG}. ${r.universo - r.aplicables} quedaron declaradas «No aplica»; el puntaje promedia sobre las ${r.aplicables} aplicables. La confianza de la evidencia es ${r.confianza} %.</p>
      <div style="margin-top:10px">${bloquePuntaje(r, color, true)}</div>
    </div>

    <div class="card">
      <h2>Hallazgos priorizados</h2>
      <p class="small muted" style="margin:4px 0 8px">Ordenados primero por la prioridad del perfil sectorial y después por severidad.</p>
      ${tablaHallazgos(r)}
    </div>

    <div class="card">
      <h2>Plan de acción</h2>
      ${plan.length
        ? `<table class="sheet">
            <thead><tr><th class="c">#</th><th>Acción</th><th class="c">Control</th><th class="c">Prioridad</th><th class="c">Estado</th></tr></thead>
            <tbody>
              ${plan
                .map(
                  (p, i) => `<tr>
                    <td class="c">${i + 1}</td>
                    <td><b class="mono">${esc(p.id)}</b> ${esc(p.titulo)}${p.ejemplo ? `<div class="small muted">${esc(p.ejemplo)}</div>` : ""}</td>
                    <td class="c">${p.control}</td>
                    <td class="c">${esc(p.nivel.etiqueta)}</td>
                    <td class="c">${esc(p.actual === "no" ? "No cumple" : p.actual === "parcial" ? "Parcial" : "Sin evaluar")}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>`
        : `<p class="note">No quedan acciones pendientes en el nivel meta actual.</p>`}
    </div>

    ${riesgos.length || normas.length
      ? `<div class="card">
          <h2>Contexto del perfil: ${esc(perfil?.nombre || "")}</h2>
          ${riesgos.length ? `<div class="micro" style="margin-top:8px">Riesgos que no se pueden ignorar</div><ul class="steps" style="margin-top:4px">${riesgos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
          ${normas.length ? `<div class="micro" style="margin-top:10px">Normativa y marcos aplicables</div><ul class="steps" style="margin-top:4px">${normas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        </div>`
      : ""}

    ${declaradasSinEvidencia(r).length
      ? `<div class="card">
          <h2>Declaraciones sin evidencia</h2>
          <p class="small muted" style="margin-top:4px">El informe las registra, pero no las trata como verificadas.</p>
          <ul class="steps" style="margin-top:8px">${declaradasSinEvidencia(r).map((h) => `<li><b>${esc(h.salvaguarda)}</b> · ${esc(h.titulo)}</li>`).join("")}</ul>
        </div>`
      : ""}

    ${noAplica.length
      ? `<div class="card">
          <h2>Salvaguardas declaradas «No aplica»</h2>
          <table class="sheet">
            <thead><tr><th>ID</th><th>Justificación</th></tr></thead>
            <tbody>${noAplica.map((x) => `<tr><td class="mono"><b>${esc(x.id)}</b></td><td>${esc(x.justificacion || "Sin justificación registrada")}</td></tr>`).join("")}</tbody>
          </table>
        </div>`
      : ""}

    <div class="card">
      <p class="small muted">Este informe orienta una decisión y no certifica cumplimiento. CISBiblia no reproduce el texto oficial de CIS Controls; los títulos en español son redacción propia. La evaluación, la evidencia y la firma son responsabilidad de la entidad.</p>
    </div>
    ${firma()}`;
}

const vista = {
  titulo: "Veredicto",
  html({ parametro } = {}) {
    const r = resultadoActual();
    const perfil = perfilActual();
    if (!r) return `<div class="card">${ik("info", 18)} Cargando datos del catálogo…</div>`;
    if (!perfil) return `<div class="card">${ik("info", 18)} Configura el perfil de la entidad para calcular el veredicto.</div>`;

    if (parametro === "imprimir") return vistaImprimible(r);

    if (r.evaluadas === 0) {
      return `
        <div class="page-head">
          <div>
            <h1>Veredicto</h1>
            <p>El veredicto se calcula con lo que ya evaluaste. Todavía no hay ninguna salvaguarda respondida en IG${estado.auditoria.targetIG}.</p>
          </div>
        </div>
        <div class="card">${vacio({
          icono: "scale",
          titulo: "Sin datos para dictaminar",
          texto: `Evalúa al menos una salvaguarda de IG${estado.auditoria.targetIG}. La guía te lleva en el orden que más suma para ${contexto()}.`,
          accion: `<button class="btn btn-primary" data-ir="guia">${ik("compass", 14)} Empezar la guía</button>
            <button class="btn" data-ir="checklist">${ik("list", 14)} Ir al checklist</button>`,
        })}</div>
        ${bloqueContexto(perfil)}`;
    }

    const color = COLOR_VEREDICTO[r.veredicto];
    const hallazgos = hallazgosPriorizados(r);
    const plan = planDeAccion();
    const noAplica = noAplicaDeclaradas();
    const sinEvidencia = declaradasSinEvidencia(r);
    const controles = controlesPrioritarios(r);
    const riesgos = riesgosPerfil();
    const normas = normativaPerfil();

    return `
      <div class="page-head">
        <div>
          <h1>Veredicto</h1>
          <p>Cómo queda ${esc(estado.org?.nombre || "la entidad")} frente a IG${estado.auditoria.targetIG}, qué pesa más en ${contexto()} y qué hacer primero.</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-imprimir-vista>${ik("printer", 14)} Informe imprimible</button>
          <button class="btn" data-csv>${ik("download", 14)} Exportar CSV</button>
          ${
            estado.auditoria.cerrada
              ? `<button class="btn btn-primary" data-abrir>${ik("refresh", 14)} Abrir revisión</button>`
              : `<button class="btn btn-primary" data-cerrar>${ik("lock", 14)} Cerrar auditoría</button>`
          }
        </div>
      </div>

      ${avisoCierre()}

      <div class="grid grid-4" style="margin-bottom:14px">
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:${color}">${ik("target", 15)}<span class="micro">Puntaje</span></div><div class="kpi-value" style="color:${color}">${r.puntaje}%</div><div class="kpi-label">${r.aplicables} aplicables</div></div></div>
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:var(--muted)">${ik("list", 15)}<span class="micro">Evaluadas</span></div><div class="kpi-value">${r.evaluadas}/${r.universo}</div><div class="kpi-label">${r.pendientes} sin evaluar</div></div></div>
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:${hallazgos.length ? "var(--danger-text)" : "var(--success-text)"}">${ik("alert", 15)}<span class="micro">Hallazgos</span></div><div class="kpi-value">${hallazgos.length}</div><div class="kpi-label">${r.criticosAbiertos} crítico${r.criticosAbiertos === 1 ? "" : "s"}</div></div></div>
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:${r.confianza >= 70 ? "var(--success-text)" : "var(--warning-text)"}">${ik("shieldCheck", 15)}<span class="micro">Confianza</span></div><div class="kpi-value">${r.confianza}%</div><div class="kpi-label">${r.declaradasSinEvidencia} sin evidencia</div></div></div>
      </div>

      <div class="card" style="margin-bottom:14px">${bloquePuntaje(r, color)}</div>

      <div class="grid grid-main" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head">
            <h2>Hallazgos priorizados</h2>
            <span class="badge">${hallazgos.length}</span>
          </div>
          <p class="small muted" style="margin-bottom:8px">Primero lo que el perfil sectorial considera más urgente; después, por severidad.</p>
          ${
            hallazgos.length
              ? `<div class="list">
                  ${hallazgos
                    .map(
                      (h) => `<div class="list-row" style="align-items:flex-start">
                        <b class="mono" style="width:34px;padding-top:2px">${esc(h.salvaguarda)}</b>
                        <div class="list-row-main">
                          <div class="list-title" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${esc(h.titulo)} ${badgeSeveridad(h.severidad)}</div>
                          <div class="list-sub" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:4px">
                            ${badgeEstado(h.estado)}
                            ${chipPrioridad(h.control)}
                            <span>Control ${h.control}</span>
                            <span>${h.evidencia ? `${h.evidencia} evidencia${h.evidencia === 1 ? "" : "s"}` : "Sin evidencia"}</span>
                          </div>
                          ${ejemploDe(h.salvaguarda) ? `<p class="small muted" style="margin-top:5px">${esc(ejemploDe(h.salvaguarda))}</p>` : ""}
                        </div>
                        <button class="btn btn-sm btn-ghost" data-ficha="${esc(h.salvaguarda)}">${ik("book", 13)} Ficha</button>
                      </div>`
                    )
                    .join("")}
                </div>`
              : `<div class="alert alert-success">${ik("checkCircle", 15)}<div>No hay hallazgos abiertos en el nivel evaluado.</div></div>`
          }
        </div>

        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="card">
            <div class="micro">Lectura para ${esc(contexto())}</div>
            <p class="note" style="margin-top:6px">${esc(enfoquePerfil())}</p>
            ${perfil?.descripcion ? `<p class="small muted" style="margin-top:6px">${esc(perfil.descripcion)}</p>` : ""}
          </div>
          ${riesgos.length
            ? `<div class="card">
                <div class="micro">Riesgos abiertos del perfil</div>
                <ul class="steps" style="margin-top:8px">${riesgos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
              </div>`
            : ""}
          ${normas.length
            ? `<div class="card">
                <div class="micro">Normativa que aplica</div>
                <ul class="steps" style="margin-top:8px">${normas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
              </div>`
            : ""}
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="card-head">
          <h2>Plan de acción</h2>
          <span class="badge badge-neutral">${ik("compass", 11)} Orden por impacto</span>
        </div>
        ${
          plan.length
            ? `<div class="list">
                ${plan
                  .map(
                    (p, i) => `<div class="list-row">
                      <span class="badge badge-neutral">${i + 1}</span>
                      <b class="mono" style="width:34px">${esc(p.id)}</b>
                      <div class="list-row-main">
                        <div class="list-title">${esc(p.titulo)}</div>
                        <div class="list-sub" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:4px">
                          ${chipPrioridad(p.control)}
                          ${badgeEstado(p.actual)}
                          <span>Control ${p.control}${p.controlTitulo ? ` · ${esc(p.controlTitulo)}` : ""}</span>
                        </div>
                        ${p.ejemplo ? `<p class="small muted" style="margin-top:5px">${esc(p.ejemplo)}</p>` : ""}
                      </div>
                      <button class="btn btn-sm" data-ficha="${esc(p.id)}">${ik("arrowRight", 13)} Abrir</button>
                    </div>`
                  )
                  .join("")}
              </div>`
            : `<p class="note">No quedan acciones pendientes en IG${estado.auditoria.targetIG}. Revisa evidencias y cierra la auditoría.</p>`
        }
      </div>

      <div class="grid grid-2" style="margin-bottom:14px">
        <div class="card">
          <div class="card-head"><h2>Controles prioritarios</h2></div>
          <div class="list">
            ${controles
              .slice(0, 6)
              .map(
                (c) => `<div class="list-row">
                  <b class="mono" style="width:22px">${c.control}</b>
                  <div class="list-row-main">
                    <div class="list-title" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${esc(c.titulo)}</div>
                    <div class="list-sub">${c.evaluadas} de ${c.total} evaluadas</div>
                    <div class="progress" style="margin-top:5px"><i style="width:${c.puntaje}%"></i></div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                    ${nivelPrioridad(c.prioridad).clase !== "neutral" ? `<span class="badge badge-${nivelPrioridad(c.prioridad).clase}">${esc(nivelPrioridad(c.prioridad).etiqueta)}</span>` : ""}
                    <span class="small muted">${c.puntaje}%</span>
                  </div>
                </div>`
              )
              .join("")}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h2>Calidad del informe</h2></div>
          <div class="list">
            <div class="list-row">
              <span style="color:${sinEvidencia.length ? "var(--warning-600)" : "var(--success-600)"}">${ik(sinEvidencia.length ? "alert" : "checkCircle", 16)}</span>
              <div class="list-row-main"><div class="list-title">Declaraciones sin evidencia</div><div class="list-sub">${sinEvidencia.length ? "Quedan como no verificadas" : "Todas las respuestas afirmativas tienen archivo"}</div></div>
              <span class="badge badge-${sinEvidencia.length ? "warning" : "success"}">${sinEvidencia.length}</span>
            </div>
            <div class="list-row">
              <span style="color:${r.pendientes ? "var(--warning-600)" : "var(--success-600)"}">${ik(r.pendientes ? "clock" : "checkCircle", 16)}</span>
              <div class="list-row-main"><div class="list-title">Salvaguardas sin evaluar</div><div class="list-sub">${r.pendientes ? "Un informe completo no deja huecos" : "Universo cubierto"}</div></div>
              <span class="badge badge-${r.pendientes ? "warning" : "success"}">${r.pendientes}</span>
            </div>
            <div class="list-row">
              <span style="color:var(--accent)">${ik("minusCircle", 16)}</span>
              <div class="list-row-main"><div class="list-title">No aplica justificadas</div><div class="list-sub">${noAplica.length ? "Revisa que la justificación resista una auditoría" : "Ninguna exclusión declarada"}</div></div>
              <span class="badge">${noAplica.length}</span>
            </div>
          </div>
          ${sinEvidencia.length ? `<div class="alert alert-warning" style="margin-top:10px">${ik("camera", 15)}<div class="small">Adjunta evidencia a: ${sinEvidencia.slice(0, 4).map((h) => `<b>${esc(h.salvaguarda)}</b>`).join(", ")}${sinEvidencia.length > 4 ? "…" : ""}. <button class="btn btn-sm" style="margin-left:6px" data-ir="evidencias">Ir a evidencias</button></div></div>` : ""}
        </div>
      </div>

      ${
        noAplica.length
          ? `<div class="card" style="margin-bottom:14px">
              <div class="card-head"><h2>Salvaguardas «No aplica»</h2><span class="badge">${noAplica.length}</span></div>
              <div class="list">
                ${noAplica
                  .map(
                    (x) => `<div class="list-row">
                      <b class="mono" style="width:34px">${esc(x.id)}</b>
                      <div class="list-row-main"><div class="list-title">${esc(x.justificacion || "Sin justificación registrada")}</div><div class="list-sub">Queda fuera del cálculo y del informe como exclusión declarada</div></div>
                    </div>`
                  )
                  .join("")}
              </div>
            </div>`
          : ""
      }

      <div class="alert alert-info no-print">${ik("info", 15)}
        <div class="small"><b>Esto orienta, no certifica.</b> CISBiblia no reproduce el texto oficial de CIS Controls v8.1 (licencia CC BY-NC-ND 4.0). El veredicto depende de la honestidad de las respuestas y de la evidencia adjunta. La decisión y la firma son humanas.</div>
      </div>`;
  },
  montar(raiz, { parametro } = {}) {
    if (parametro === "imprimir") {
      raiz.querySelector("[data-volver]").onclick = () => navegar("veredicto");
      raiz.querySelector("[data-imprimir]").onclick = () => window.print();
      return;
    }

    raiz.querySelectorAll("[data-ir]").forEach((b) => {
      b.onclick = () => navegar(b.dataset.ir);
    });
    raiz.querySelectorAll("[data-ficha]").forEach((b) => {
      b.onclick = () => navegar("biblia", b.dataset.ficha);
    });
    raiz.querySelector("[data-imprimir-vista]")?.addEventListener("click", () => navegar("veredicto", "imprimir"));

    raiz.querySelector("[data-csv]")?.addEventListener("click", () => {
      const r = resultadoActual();
      const perfil = perfilActual();
      if (!r) return;
      const filas = [
        ["CISBiblia · veredicto"],
        ["Entidad", estado.org?.nombre || ""],
        ["Perfil", perfil?.nombre || ""],
        ["Nivel meta", `IG${estado.auditoria.targetIG}`],
        ["Fecha", new Date().toISOString()],
        ["Puntaje", `${r.puntaje}%`],
        ["Veredicto", TEXTO_VEREDICTO[r.veredicto]],
        ["Evaluadas", `${r.evaluadas} de ${r.universo}`],
        ["Confianza", `${r.confianza}%`],
        ["Críticos abiertos", r.criticosAbiertos],
        [],
        ["Hallazgos"],
        ["ID", "Control", "Salvaguarda", "Estado", "Severidad", "Prioridad", "Evidencias"],
        ...hallazgosPriorizados(r).map((h) => [h.salvaguarda, h.control, h.titulo, h.estado, h.severidad, h.nivel.etiqueta, h.evidencia]),
        [],
        ["Plan de acción"],
        ["ID", "Control", "Acción", "Prioridad", "Estado"],
        ...planDeAccion().map((p) => [p.id, p.control, p.titulo, p.nivel.etiqueta, p.actual]),
        [],
        ["Riesgos del perfil", ...riesgosPerfil()],
        ["Normativa", ...normativaPerfil()],
      ];
      descargar(`veredicto-${new Date().toISOString().slice(0, 10)}.csv`, "\ufeff" + csvFilas(filas), "text/csv;charset=utf-8");
      toast("CSV descargado");
    });

    raiz.querySelector("[data-cerrar]")?.addEventListener("click", async () => {
      const r = resultadoActual();
      const ok = await confirmar({
        titulo: "Cerrar auditoría",
        texto: `Se guardará una copia del resultado actual (${r?.puntaje || 0} %) en el historial y la auditoría quedará en solo lectura. Podrás abrir una revisión después.`,
        confirmar: "Cerrar auditoría",
      });
      if (!ok) return;
      cerrarAuditoria();
      toast("Auditoría cerrada y guardada en el historial", "success");
      render();
    });

    raiz.querySelector("[data-abrir]")?.addEventListener("click", async () => {
      const ok = await confirmar({
        titulo: "Abrir revisión",
        texto: "Se crea una revisión nueva con las respuestas actuales. El resultado cerrado queda en el historial. ¿Continuar?",
        confirmar: "Abrir revisión",
      });
      if (!ok) return;
      abrirRevision();
      toast("Revisión abierta");
      render();
    });
  },
};

function bloqueContexto(perfil) {
  const riesgos = riesgosPerfil();
  const normas = normativaPerfil();
  return `
    <div class="grid grid-2">
      <div class="card">
        <div class="micro">Enfoque para ${esc(contexto())}</div>
        <p class="note" style="margin-top:6px">${esc(enfoquePerfil())}</p>
      </div>
      <div class="card">
        <div class="micro">Qué se juega ${esc(perfil?.nombre?.toLowerCase() || "esta entidad")}</div>
        ${riesgos.length ? `<ul class="steps" style="margin-top:8px">${riesgos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="note" style="margin-top:6px">Sin riesgos específicos del perfil.</p>`}
        ${normas.length ? `<div class="small muted" style="margin-top:8px">Normativa: ${normas.map((x) => esc(x)).join(" · ")}</div>` : ""}
      </div>
    </div>`;
}

export default vista;
