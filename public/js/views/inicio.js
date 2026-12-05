import { estado } from "../store.js";
import { getCatalogo, etiquetaActivo } from "../api.js";
import { resultadoActual, siguiente, perfilActual } from "../resultado.js";
import { icon } from "../icons.js";
import { esc, anillo, COLOR_VEREDICTO, TEXTO_VEREDICTO, badgeEstado, ik } from "../ui.js";
import { navegar } from "../bus.js";
import { controlesPrioritarios, prioridadDe, nivelPrioridad, enfoque, contexto, motivo } from "../sector.js";

function tarjetaKpi({ icono, valor, etiqueta, detalle, color }) {
  return `<div class="card">
    <div class="kpi">
      <div class="kpi-row" style="color:${color || "var(--muted)"}">${icon(icono, 15)}<span class="micro" style="color:inherit">${etiqueta}</span></div>
      <div class="kpi-value">${valor}</div>
      <div class="kpi-label">${detalle}</div>
    </div>
  </div>`;
}

const vista = {
  titulo: "Inicio",
  html() {
    const catalogo = getCatalogo();
    const perfil = perfilActual();
    const r = resultadoActual();
    const sig = siguiente();
    const org = estado.org;
    const ig = estado.auditoria.targetIG;
    const universo = catalogo.salvaguardas.filter((s) => s.ig <= ig);
    const auditadas = r ? r.evaluadas : 0;

    if (!r) {
      return `<div class="card">${ik("info", 18)} Cargando datos del catálogo…</div>`;
    }

    const sinEvaluar = auditadas === 0;
    const color = sinEvaluar ? "var(--muted)" : COLOR_VEREDICTO[r.veredicto];
    const tituloVeredicto = sinEvaluar ? "Sin evaluar" : TEXTO_VEREDICTO[r.veredicto];
    const explicacion = sinEvaluar
      ? `Todavía no has evaluado salvaguardas de IG${ig}. La guía te lleva una por una en el orden que más suma.`
      : r.explicacion;

    const criticos = r.hallazgos.filter((h) => h.severidad === "critica" && h.estado === "no").length;
    const controles = controlesPrioritarios(r.porControl.filter((c) => c.total > 0), 18);
    const nivelSig = sig ? nivelPrioridad(prioridadDe(sig)) : null;

    return `
      <div class="page-head">
        <div>
          <h1>${esc(org?.nombre || "Mi organización")}</h1>
          <p>${esc(perfil?.nombre || "")} · Nivel meta IG${ig} · ${universo.length} salvaguardas aplicables. ${
            estado.auditoria.cerrada ? "Auditoría cerrada, solo lectura." : ""
          }</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-ir="biblia">${ik("book", 14)} Consultar biblia</button>
          <button class="btn btn-primary" data-ir="guia">${ik("compass", 14)} ${auditadas ? "Continuar guía" : "Empezar guía"}</button>
        </div>
      </div>

      <div class="alert alert-info" style="margin-bottom:14px">${ik("sparkles", 15)}
        <div class="small"><b>Enfoque para ${esc(contexto())}:</b> ${esc(enfoque())}</div>
      </div>

      <div class="grid grid-4" style="margin-bottom:14px">
        ${tarjetaKpi({
          icono: "target",
          etiqueta: "Puntaje IG" + ig,
          valor: `${r.puntaje}%`,
          detalle: `${auditadas} de ${universo.length} evaluadas`,
          color: color,
        })}
        ${tarjetaKpi({
          icono: "checkCircle",
          etiqueta: "Cumplen",
          valor: String(Object.values(estado.auditoria.respuestas).filter((x) => x.estado === "cumple").length),
          detalle: "Con o sin evidencia adjunta",
          color: "var(--success-text)",
        })}
        ${tarjetaKpi({
          icono: "alert",
          etiqueta: "Hallazgos",
          valor: String(r.hallazgos.length),
          detalle: criticos ? `${criticos} crítico${criticos > 1 ? "s" : ""} abierto${criticos > 1 ? "s" : ""}` : "Sin críticos abiertos",
          color: criticos ? "var(--danger-text)" : "var(--muted)",
        })}
        ${tarjetaKpi({
          icono: "shieldCheck",
          etiqueta: "Confianza",
          valor: `${r.confianza}%`,
          detalle: "Salvaguardas con evidencia",
          color: r.confianza >= 70 ? "var(--success-text)" : r.confianza >= 40 ? "var(--warning-text)" : "var(--danger-text)",
        })}
      </div>

      <div class="grid grid-main">
        <div class="card">
          <div class="verdict">
            ${anillo(r.puntaje, color, 132)}
            <div class="verdict-copy">
              <div class="micro">Veredicto provisional</div>
              <div class="verdict-title" style="color:${color}">
                ${sinEvaluar ? ik("circle", 20) : r.veredicto === "cumple" ? ik("shieldCheck", 20) : r.veredicto === "observaciones" ? ik("alert", 20) : ik("xCircle", 20)}
                ${tituloVeredicto}
              </div>
              <p class="note" style="margin-top:6px">${esc(explicacion)}</p>
              <div class="row" style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
                <button class="btn btn-sm" data-ir="veredicto">${ik("scale", 13)} Ver explicación y hallazgos</button>
                ${r.evaluadas < universo.length ? `<span class="badge badge-warning">${ik("clock", 12)} ${universo.length - r.evaluadas} sin evaluar</span>` : ""}
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="micro" style="margin-bottom:8px">Siguiente mejor acción</div>
          ${
            sig
              ? `<h2 style="margin-bottom:4px">${esc(sig.id)} · ${esc(sig.titulo)}</h2>
                 <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">
                   <span class="badge badge-blue">IG${sig.ig}</span>
                   ${nivelSig.clase !== "neutral" ? `<span class="badge badge-${nivelSig.clase}">${ik(nivelSig.icono, 11)} Prioridad ${esc(nivelSig.etiqueta)}</span>` : ""}
                   <span class="badge">${esc(etiquetaActivo(sig.activo))}</span>
                   ${badgeEstado(estado.auditoria.respuestas[sig.id]?.estado || "sin")}
                 </div>
                 <p class="note" style="margin-bottom:12px">${
                   estado.auditoria.respuestas[sig.id]?.estado === "no"
                     ? "Es un hallazgo abierto. Cerrarlo es lo que más sube el puntaje."
                     : estado.auditoria.respuestas[sig.id]?.estado === "parcial"
                       ? "Está a medias: completar lo que falta sube el puntaje sin empezar de cero."
                       : esc(motivo(sig))
                 }</p>
                 <button class="btn btn-primary" data-accion="ir-salvaguarda" data-id="${esc(sig.id)}">${ik("arrowRight", 14)} Cómo cumplirla</button>`
              : `<h2 style="margin-bottom:6px">Todo evaluado</h2>
                 <p class="note">No quedan salvaguardas pendientes en IG${ig}. Revisa el veredicto y exporta el informe.</p>
                 <button class="btn" style="margin-top:10px" data-ir="veredicto">${ik("scale", 14)} Ver veredicto</button>`
          }
        </div>
      </div>

      <div class="grid grid-2" style="margin-top:14px">
        <div class="card">
          <div class="card-head">
            <h2>Avance por control</h2>
            <span class="badge badge-blue">${ik("sparkles", 11)} Ordenado por tu perfil</span>
            <span class="badge">${controles.filter((c) => c.evaluadas > 0).length} de ${controles.length} con avance</span>
          </div>
          ${
            controles
              .map(
                (c) => `<div class="bar-row">
                  <div class="label"><span class="muted" style="width:22px;text-align:right">${c.control}</span><span title="${esc(c.titulo)}">${esc(c.titulo)}</span></div>
                  <div style="text-align:right">
                    <div class="small muted">${c.puntaje}%</div>
                    ${c.nivel.clase !== "neutral" ? `<span class="badge badge-${c.nivel.clase}" style="margin-top:2px">${esc(c.nivel.etiqueta)}</span>` : ""}
                  </div>
                  <div style="grid-column:1/-1;margin-top:-2px"><div class="progress"><i style="width:${c.puntaje}%"></i></div></div>
                </div>`
              )
              .join("")
          }
        </div>

        <div class="card">
          <div class="card-head"><h2>Accesos rápidos</h2></div>
          <div class="list">
            <button class="list-row" style="background:none;border:0;text-align:left;width:100%;cursor:pointer" data-ir="checklist">
              <span style="color:var(--accent)">${ik("list", 18)}</span>
              <span class="list-row-main"><span class="list-title">Checklist de trabajo</span><span class="list-sub">${universo.length - auditadas} salvaguardas por evaluar</span></span>
              ${ik("right", 16)}
            </button>
            <button class="list-row" style="background:none;border:0;text-align:left;width:100%;cursor:pointer" data-ir="evidencias">
              <span style="color:var(--accent)">${ik("camera", 18)}</span>
              <span class="list-row-main"><span class="list-title">Evidencias</span><span class="list-sub">${estado.evidencias.length} archivo${estado.evidencias.length === 1 ? "" : "s"} con huella SHA-256</span></span>
              ${ik("right", 16)}
            </button>
            <button class="list-row" style="background:none;border:0;text-align:left;width:100%;cursor:pointer" data-ir="biblia">
              <span style="color:var(--accent)">${ik("book", 18)}</span>
              <span class="list-row-main"><span class="list-title">Biblia de consulta</span><span class="list-sub">153 salvaguardas explicadas en lenguaje simple</span></span>
              ${ik("right", 16)}
            </button>
            <button class="list-row" style="background:none;border:0;text-align:left;width:100%;cursor:pointer" data-ir="ajustes">
              <span style="color:var(--accent)">${ik("building", 18)}</span>
              <span class="list-row-main"><span class="list-title">Perfil de la entidad</span><span class="list-sub">${esc(perfil?.nombre || "Sin perfil")} · IG${ig}</span></span>
              ${ik("right", 16)}
            </button>
          </div>
          <div class="alert alert-info" style="margin-top:12px">
            ${ik("info", 15)}
            <div class="small">Los ejemplos están adaptados a <b>${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}</b>. Puedes cambiarlo en Ajustes.</div>
          </div>
        </div>
      </div>
    `;
  },
  montar(raiz) {
    raiz.querySelectorAll("[data-ir]").forEach((b) => {
      b.onclick = () => navegar(b.dataset.ir);
    });
    raiz.querySelectorAll('[data-accion="ir-salvaguarda"]').forEach((b) => {
      b.onclick = () => navegar("biblia", b.dataset.id);
    });
  },
};

export default vista;
