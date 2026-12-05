import { estado, nota, favorito } from "../store.js";
import { getCatalogo, guia, etiquetaActivo } from "../api.js";
import { colaPendientes, perfilActual, resultadoActual } from "../resultado.js";
import { motivo, prioridadDe, nivelPrioridad, noAplicaSugerido } from "../sector.js";
import { icon } from "../icons.js";
import { esc, ik, badgeEstado, modal, cerrarModal, toast, vacio } from "../ui.js";
import { navegar, render } from "../bus.js";
import { pedirEstado } from "../acciones.js";

const saltados = new Set();

// Navegación de la guía: permite volver a una salvaguarda ya vista.
let actualId = null;
let visibleId = null;
const antes = [];
const despues = [];

const pasosHechos = () => {
  const r = resultadoActual();
  return r ? { hechas: r.evaluadas, total: r.universo, puntaje: r.puntaje } : { hechas: 0, total: 0, puntaje: 0 };
};

function bloqueGuia(s) {
  const g = guia(s.id);
  const perfil = perfilActual();
  const ejemploPerfil = perfil?.ejemplos?.[s.id];
  if (!g) {
    return `<div class="alert alert-info">${ik("info", 15)}
      <div><b>No se pudo cargar la guía de esta salvaguarda.</b> Revisa la conexión con el servidor y recarga la página.
      Mientras tanto, puedes consultar su título de referencia en la Biblia.</div>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="micro">Referencia oficial traducida</div>
      <p class="note" style="margin-top:6px">${esc(s.tituloFuente)}</p>
      ${ejemploPerfil ? `<p class="quote" style="margin-top:10px"><b>En ${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}:</b> ${esc(ejemploPerfil)}</p>` : ""}
    </div>`;
  }
  return `
    <div class="grid grid-main">
      <div class="card">
        <div class="micro">Qué significa</div>
        <p class="note" style="margin:6px 0 14px">${esc(g.que)}</p>
        <div class="micro" style="margin-bottom:8px">Cómo cumplirla</div>
        <ol class="steps">${g.pasos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
        <p class="quote" style="margin-top:14px"><b>Error común:</b> ${esc(g.error)}</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="card">
          <div class="micro">Evidencia que sirve</div>
          <p class="note" style="margin-top:6px">${esc(g.evidencia)}</p>
          <button class="btn btn-sm" style="margin-top:10px" data-evidencia="${s.id}">${ik("camera", 13)} Adjuntar evidencia</button>
        </div>
        <div class="card">
          <div class="micro">Ejemplo${perfil ? ` en ${esc(perfil.nombre.toLowerCase())}` : ""}</div>
          <p class="note" style="margin-top:6px">${esc(ejemploPerfil || g.ejemplo)}</p>
          ${ejemploPerfil && ejemploPerfil !== g.ejemplo ? `<p class="small muted" style="margin-top:8px">Ejemplo general: ${esc(g.ejemplo)}</p>` : ""}
        </div>
        <div class="card">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="badge">Esfuerzo ${esc(g.esfuerzo)}</span>
            <span class="badge">Impacto ${g.impacto}/5</span>
            <span class="badge">${esc(etiquetaActivo(s.activo))}</span>
          </div>
          <div class="micro" style="margin-top:12px">Nota personal</div>
          <textarea class="textarea" id="nota-guia" maxlength="4000" placeholder="Qué encontraste, con quién hablaste, qué falta…" style="margin-top:6px;min-height:70px">${esc(
            estado.notas[s.id] || ""
          )}</textarea>
          <button class="btn btn-sm" style="margin-top:8px" data-guardar-nota="${s.id}">${ik("save", 13)} Guardar nota</button>
        </div>
      </div>
    </div>`;
}

function acciones(s) {
  const actual = estado.auditoria.respuestas[s.id]?.estado || "sin";
  const sugerido = noAplicaSugerido(s.id);
  return `<div class="card" style="margin-top:12px">
    <div class="card-head">
      <h3>¿Cómo está hoy en tu entidad?</h3>
      ${badgeEstado(actual)}
    </div>
    ${
      sugerido
        ? `<div class="alert alert-warning" style="margin-bottom:12px">${ik("minusCircle", 15)}
            <div class="small"><b>Tu perfil sugiere «No aplica».</b> ${esc(sugerido.justificacion)}
            <button class="btn btn-sm" style="margin-left:8px" data-na-sugerida="${esc(s.id)}">Usar esta justificación</button></div>
          </div>`
        : ""
    }
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      ${[
        ["cumple", "Cumple", "checkCircle", "btn-primary"],
        ["parcial", "Parcial", "alert", ""],
        ["no", "No cumple", "xCircle", ""],
        ["na", "No aplica", "minusCircle", ""],
      ]
        .map(
          ([v, t, ic, clase]) =>
            `<button class="btn ${clase}" data-estado="${s.id}" data-v="${v}">${ik(ic, 14)} ${t}</button>`
        )
        .join("")}
      <span style="flex:1"></span>
      ${antes.length ? `<button class="btn btn-ghost" data-atras>${ik("arrowLeft", 14)} Anterior</button>` : ""}
      ${despues.length || actualId ? `<button class="btn btn-ghost" data-adelante>Siguiente ${ik("arrowRight", 14)}</button>` : ""}
      <button class="btn btn-ghost" data-saltar="${s.id}">${ik("arrowRight", 14)} Saltar por ahora</button>
    </div>
    <div class="small muted" style="margin-top:10px">${ik("info", 12)} Marcar «Cumple» sin evidencia queda como declaración no verificada en el informe.</div>
  </div>`;
}

const vista = {
  titulo: "Guía paso a paso",
  html() {
    const catalogo = getCatalogo();
    const perfil = perfilActual();
    const cola = colaPendientes();
    const disponibles = cola.filter((s) => !saltados.has(s.id));
    const porId = new Map((catalogo?.salvaguardas || []).map((x) => [x.id, x]));
    const s = (actualId && porId.get(actualId)) || disponibles[0] || null;
    visibleId = s?.id || null;
    const { hechas, total, puntaje } = pasosHechos();
    const porcentaje = total ? Math.round((100 * hechas) / total) : 0;

    if (!s) {
      return `
        <div class="page-head">
          <div>
            <h1>Guía paso a paso</h1>
            <p>Recorrido ordenado por impacto para tu tipo de entidad. Primero lo que más sube el puntaje y cierra hallazgos críticos.</p>
          </div>
        </div>
        ${
          cola.length
            ? `<div class="card">${vacio({
                icono: "checkCircle",
                titulo: "Saltaste todo lo pendiente",
                texto: "No queda nada por revisar en esta vuelta. Puedes retomar desde el principio o pasar al veredicto con lo que ya evaluaste.",
                accion: `<button class="btn btn-primary" data-reiniciar>${ik("refresh", 14)} Retomar pendientes</button>
                  <button class="btn" data-ir="veredicto">${ik("scale", 14)} Ver veredicto</button>`,
              })}</div>`
            : `<div class="card">
                <div class="verdict">
                  <div style="color:var(--success-600)">${ik("shieldCheck", 46)}</div>
                  <div class="verdict-copy">
                    <div class="micro">Guía completada</div>
                    <div class="verdict-title">No quedan pendientes en IG${estado.auditoria.targetIG}</div>
                    <p class="note" style="margin-top:6px">Evaluaste ${hechas} de ${total} salvaguardas con un puntaje provisional de ${puntaje} %. Revisa el veredicto, adjunta evidencias faltantes y exporta el informe.</p>
                    <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
                      <button class="btn btn-primary" data-ir="veredicto">${ik("scale", 14)} Ver veredicto</button>
                      <button class="btn" data-ir="evidencias">${ik("camera", 14)} Revisar evidencias</button>
                      <button class="btn" data-ir="checklist">${ik("list", 14)} Checklist completo</button>
                    </div>
                  </div>
                </div>
              </div>`
        }`;
    }

    const control = catalogo.controles.find((c) => c.id === s.control);
    const nivel = nivelPrioridad(prioridadDe(s));

    return `
      <div class="page-head">
        <div>
          <h1>Guía paso a paso</h1>
          <p>Una salvaguarda a la vez, en el orden que más suma para ${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}.</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-ir="checklist">${ik("list", 14)} Ver todo el checklist</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
          <div style="flex:1;min-width:200px">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px">
              <span class="micro">Avance IG${estado.auditoria.targetIG}</span>
              <span class="small muted">${hechas} de ${total} · ${puntaje}%</span>
            </div>
            <div class="progress"><i style="width:${porcentaje}%"></i></div>
          </div>
          <span class="badge badge-neutral">${ik("clock", 12)} Quedan ${cola.length} pendientes</span>
        </div>
      </div>

      <div class="card">
        <div class="card-head" style="align-items:flex-start">
          <div style="flex:1">
            <div class="micro">Paso ${antes.length + 1} · Control ${s.control}${control ? ` · ${esc(control.titulo)}` : ""}</div>
            <h1 style="margin-top:4px"><span class="mono" style="color:var(--accent)">${s.id}</span> ${esc(s.titulo)}</h1>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
            <span class="badge badge-blue">IG${s.ig}</span>
            <span class="badge badge-${nivel.clase}">${ik(nivel.icono, 11)} Prioridad ${esc(nivel.etiqueta)}</span>
            <span class="badge">${esc(etiquetaActivo(s.activo))}</span>
            <button class="btn btn-sm btn-ghost" data-favorito="${s.id}">${ik("star", 13)} ${estado.favoritos.includes(s.id) ? "Favorita" : "Guardar"}</button>
            <button class="btn btn-sm btn-ghost" data-ficha="${s.id}">${ik("book", 13)} Ficha completa</button>
          </div>
        </div>
      </div>

      <div style="margin-top:12px">${bloqueGuia(s)}</div>
      <div class="alert alert-info" style="margin-top:12px">${ik("sparkles", 15)}
        <div class="small"><b>Por qué ahora para ${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}:</b> ${esc(motivo(s))}</div>
      </div>
      ${acciones(s)}`;
  },
  montar(raiz) {
    raiz.querySelector("[data-reiniciar]")?.addEventListener("click", () => {
      saltados.clear();
      antes.length = 0;
      despues.length = 0;
      actualId = null;
      render();
    });
    raiz.querySelector("[data-atras]")?.addEventListener("click", () => {
      if (!antes.length) return;
      despues.unshift(visibleId);
      actualId = antes.pop();
      render();
    });
    raiz.querySelector("[data-adelante]")?.addEventListener("click", () => {
      if (!despues.length) {
        antes.push(visibleId);
        actualId = null;
        render();
        return;
      }
      antes.push(visibleId);
      actualId = despues.shift();
      render();
    });
    raiz.querySelectorAll("[data-ir]").forEach((b) => {
      b.onclick = () => navegar(b.dataset.ir);
    });
    const registrar = (id) => {
      if (actualId === id) return;
      if (antes[antes.length - 1] !== id) antes.push(id);
      despues.length = 0;
    };
    const responder = (id, valor, extra = {}) => {
      pedirEstado(id, valor, {
        ...extra,
        alTerminar: () => {
          const nuevo = estado.auditoria.respuestas[id]?.estado || "sin";
          const saleDePendientes = nuevo !== "sin" && nuevo !== "no" && nuevo !== "parcial";
          registrar(id);
          if (saleDePendientes) {
            actualId = null;
            despues.length = 0;
          }
          render();
        },
      });
    };
    raiz.querySelectorAll("[data-estado]").forEach((b) => {
      b.onclick = () => responder(b.dataset.estado, b.dataset.v);
    });
    raiz.querySelectorAll("[data-na-sugerida]").forEach((b) => {
      b.onclick = () => {
        const sugerido = noAplicaSugerido(b.dataset.naSugerida);
        responder(b.dataset.naSugerida, "na", { justificacionInicial: sugerido?.justificacion || "" });
      };
    });
    raiz.querySelectorAll("[data-saltar]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.saltar;
        saltados.add(id);
        if (antes[antes.length - 1] !== id) antes.push(id);
        despues.length = 0;
        actualId = null;
        render();
      };
    });
    raiz.querySelectorAll("[data-evidencia]").forEach((b) => {
      b.onclick = () => navegar("evidencias", b.dataset.evidencia);
    });
    raiz.querySelectorAll("[data-ficha]").forEach((b) => {
      b.onclick = () => navegar("biblia", b.dataset.ficha);
    });
    raiz.querySelectorAll("[data-favorito]").forEach((b) => {
      b.onclick = () => {
        favorito(b.dataset.favorito);
        render();
      };
    });
    raiz.querySelectorAll("[data-guardar-nota]").forEach((b) => {
      b.onclick = () => {
        const campo = raiz.querySelector("#nota-guia");
        nota(b.dataset.guardarNota, campo.value);
        toast("Nota guardada");
      };
    });
  },
};

export default vista;
