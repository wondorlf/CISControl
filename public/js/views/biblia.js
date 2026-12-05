import { estado, favorito, nota } from "../store.js";
import { getCatalogo, getGlosario, guia, termino, controlPorId, getPalabrasClave } from "../api.js";
import { buscar, SUGERENCIAS } from "../busqueda.js";
import { icon } from "../icons.js";
import { esc, badgeEstado, badgeIG, ik, vacio, modal, cerrarModal, toast } from "../ui.js";
import { navegar, render } from "../bus.js";
import { perfilActual } from "../resultado.js";
import { prioridadDe, nivelPrioridad, motivo, noAplicaSugerido } from "../sector.js";
import { pedirEstado } from "../acciones.js";

let busqueda = "";
let filtroIG = "aplican";
let filtroActivo = "todos";
let filtroEstado = "todos";
let abierta = "";
// Última ficha a la que ya se llevó al usuario, para no repetir el salto en cada render.
let fichaEnfocada = "";

// Carga progresiva: la lista filtra sobre el catálogo completo, pero solo se
// pinta una tanda de filas; el resto se añade al pulsar o al acercarse el final.
const TANDA = 24;
let tope = TANDA;

// Trabajo que necesita el DOM ya pintado (desplazar a una ficha, devolver el foco).
let alPintar = null;
function trasPintar(fn) {
  alPintar = fn;
}

const ESTADOS_FILTRO = [
  ["todos", "Todas"],
  ["cumple", "Cumple"],
  ["parcial", "Parcial"],
  ["no", "No cumple"],
  ["sin", "Sin evaluar"],
  ["favoritos", "Favoritas"],
];

function estadoDe(id) {
  return estado.auditoria.respuestas[id]?.estado || "sin";
}

// Flujo de consulta: deja claro en qué paso va el usuario dentro de la Biblia.
function pasosFlujo() {
  const actual = abierta ? 3 : busqueda.trim() ? 2 : 1;
  const pasos = [
    ["Busca una duda", "search"],
    ["Abre la ficha", "book"],
    ["Marca el estado", "checkCircle"],
  ];
  return `<ol class="flujo" aria-label="Flujo de consulta">
    ${pasos
      .map(([texto, ic], i) => {
        const n = i + 1;
        const clase = n === actual ? "activo" : n < actual ? "hecho" : "";
        return `<li class="flujo-paso ${clase}"${n === actual ? ' aria-current="step"' : ""}>
          <span class="flujo-num">${n < actual ? ik("check", 11) : n}</span>${ik(ic, 12)}${esc(texto)}
        </li>`;
      })
      .join("")}
  </ol>`;
}

// Barra de contexto de la ficha abierta: resume de dónde vienes y qué sigue.
// Es sticky para que siga visible mientras se lee una ficha larga.
function barraFicha() {
  if (!abierta) return "";
  const s = getCatalogo().salvaguardas.find((x) => x.id === abierta);
  if (!s) return "";
  const control = controlPorId(s.control);
  return `<div class="card barra-ficha" id="ficha-abierta">
    <div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">
      <span class="badge badge-blue">${ik("book", 12)} Ficha ${esc(s.id)}</span>
      <div style="flex:1;min-width:180px">
        <b>${esc(s.titulo)}</b>
        <div class="small muted">${busqueda.trim() ? `Resultado de «${esc(busqueda)}»` : "Consulta directa"} · Control ${s.control} · ${esc(control?.titulo || "")}</div>
      </div>
      ${badgeEstado(estadoDe(s.id))}
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      <button class="btn btn-sm" type="button" data-ir-estado="${esc(s.id)}">${ik("checkCircle", 13)} Marcar el estado</button>
      <button class="btn btn-sm" type="button" data-ir-pasos="${esc(s.id)}">${ik("list", 13)} Cómo cumplirla</button>
      ${
        busqueda.trim()
          ? `<button class="btn btn-sm btn-ghost" type="button" data-volver-busqueda>${ik("search", 13)} Volver a los resultados</button>`
          : `<button class="btn btn-sm btn-ghost" type="button" data-cerrar-ficha>${ik("x", 13)} Cerrar ficha</button>`
      }
    </div>
  </div>`;
}

// Vista rápida: la ficha completa sin salir de los resultados de búsqueda, con
// los cinco campos, los pasos, el error común y el ejemplo. Las pestañas y el
// registro del estado quedan en la ficha del listado, a un clic.
function vistaRapida(s) {
  const g = guia(s.id);
  const control = controlPorId(s.control);
  const perfil = perfilActual();
  if (!g) {
    return `<div class="alert alert-info">${ik("info", 15)}
      <div>No se pudo cargar la ficha de <b>${esc(s.id)}</b> en este equipo. Recarga la página o revisa la conexión con el servidor.</div>
    </div>`;
  }
  const campos = [
    ["Objetivo de control", g.que],
    ["Evidencia esperada", g.evidencia],
    ["Prueba recomendada", g.prueba],
    ["Riesgo asociado", g.riesgo],
  ];
  return `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
      <span class="badge badge-blue">Control ${s.control}</span>
      ${badgeIG(s.ig)}
      ${badgeEstado(estadoDe(s.id))}
      <span class="badge">Esfuerzo ${esc(g.esfuerzo)}</span>
      <span class="badge">Impacto ${g.impacto}/5</span>
      <span class="badge">${esc(s.activo)}</span>
    </div>
    <div class="small muted" style="margin-bottom:10px">${esc(control?.titulo || "")}</div>
    <div style="display:grid;gap:10px">
      ${campos
        .map(
          ([rotulo, texto]) => `<div>
            <div class="micro">${rotulo}</div>
            <div class="note" style="font-size:13px">${esc(texto)}</div>
          </div>`
        )
        .join("")}
    </div>
    <div class="micro" style="margin-top:14px">Cómo cumplirlo</div>
    <ol class="steps">${g.pasos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
    <p class="quote" style="margin-top:10px"><b>Error común:</b> ${esc(g.error)}</p>
    <p class="note" style="margin-top:10px"><b>Ejemplo:</b> ${esc(g.ejemplo)}</p>
    <div class="alert alert-info" style="margin-top:12px">${ik("sparkles", 15)}
      <div class="small"><b>Prioridad para ${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}:</b> ${esc(motivo(s))}</div>
    </div>`;
}

function altoCabecera() {
  const valor = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h"));
  return Number.isFinite(valor) && valor > 0 ? valor : 60;
}

// Alto de la barra sticky de la ficha (0 si no está visible).
function altoBarra() {
  const barra = document.getElementById("ficha-abierta");
  return barra ? barra.getBoundingClientRect().height + 12 : 0;
}

// Desplaza dejando el elemento por debajo de la cabecera y de la barra, no debajo
// de ellas: así se ve entero y su encabezado se puede pulsar para cerrar.
function desplazarA(elemento, extra = 12) {
  if (!elemento) return;
  const margen = altoCabecera() + altoBarra() + extra;
  const y = elemento.getBoundingClientRect().top + window.scrollY - margen;
  window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
}

function resaltar(elemento, clase = "foco-destacado", ms = 1900) {
  if (!elemento) return;
  elemento.classList.remove(clase);
  void elemento.offsetWidth;
  elemento.classList.add(clase);
  setTimeout(() => elemento.classList.remove(clase), ms);
}

// Lleva la ficha recién abierta arriba, con su encabezado a la vista.
function centrarFicha(id) {
  const ficha = document.querySelector(`#app details[data-detalle="${id}"]`);
  if (!ficha) return;
  ficha.open = true;
  desplazarA(ficha);
  resaltar(ficha, "ficha-destacada", 1800);
}

function coincide(s, encontrados) {
  if (busqueda.trim() && !encontrados.has(s.id)) return false;
  if (filtroIG === "aplican" && s.ig > estado.auditoria.targetIG) return false;
  if (filtroIG !== "aplican" && filtroIG !== "todas" && s.ig !== Number(filtroIG)) return false;
  if (filtroActivo !== "todos" && s.activo !== filtroActivo) return false;
  const e = estadoDe(s.id);
  if (filtroEstado === "favoritos" && !estado.favoritos.includes(s.id)) return false;
  if (filtroEstado !== "todos" && filtroEstado !== "favoritos" && e !== filtroEstado) return false;
  return true;
}

function fichaContenido(s) {
  const g = guia(s.id);
  const perfil = perfilActual();
  const ejemplo = perfil?.ejemplos?.[s.id] || g?.ejemplo || "";
  const control = controlPorId(s.control);
  if (!g) {
    return `<div class="alert alert-info">${ik("info", 15)}
      <div>No se pudo cargar la ficha de <b>${s.id}</b> en este equipo. Recarga la página o revisa la conexión con el servidor.
      La referencia es: <b>${esc(s.tituloFuente)}</b>.</div>
    </div>`;
  }
  const campos = [
    ["Norma / numeral", `<b>CIS Controls v8.1 · Salvaguarda ${s.id}</b><br><span class="small muted">${esc(control?.titulo || "")}</span>`],
    ["Objetivo de control", esc(g.que)],
    ["Evidencia esperada", esc(g.evidencia)],
    ["Prueba recomendada", esc(g.prueba)],
    ["Riesgo asociado", esc(g.riesgo)],
  ];
  return `
    <div style="border:1px solid var(--border);border-radius:10px;overflow:hidden">
      ${campos
        .map(
          ([rotulo, texto], i) => `<div style="display:grid;grid-template-columns:minmax(90px,130px) 1fr;gap:10px;padding:9px 12px;${i ? "border-top:1px solid var(--border)" : ""}">
            <div class="micro">${rotulo}</div>
            <div class="note" style="font-size:13px">${texto}</div>
          </div>`
        )
        .join("")}
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px">
      <span class="badge">Esfuerzo ${esc(g.esfuerzo)}</span>
      <span class="badge">Impacto ${g.impacto}/5</span>
      <span class="badge">${esc(s.activo)}</span>
      <button class="btn btn-sm" data-evidencia="${s.id}">${ik("camera", 13)} Adjuntar evidencia</button>
    </div>
    <div class="alert alert-info" style="margin-top:10px">${ik("sparkles", 15)}
      <div class="small"><b>Prioridad para ${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}:</b> ${esc(motivo(s))}</div>
    </div>
    <div class="tabs" role="tablist" style="margin-top:12px">
      <button class="tab" role="tab" aria-selected="true" data-tab="pasos">Cómo cumplirlo</button>
      <button class="tab" role="tab" aria-selected="false" data-tab="ejemplo">Ejemplo</button>
      <button class="tab" role="tab" aria-selected="false" data-tab="entidad">En tu entidad</button>
    </div>
    <div data-panel="pasos">
      <ol class="steps">${g.pasos.map((p) => `<li>${esc(p)}</li>`).join("")}</ol>
      <p class="quote" style="margin-top:10px"><b>Error común:</b> ${esc(g.error)}</p>
    </div>
    <div data-panel="ejemplo" hidden>
      <p class="note">${esc(g.ejemplo)}</p>
      ${ejemplo && ejemplo !== g.ejemplo ? `<p class="quote" style="margin-top:10px"><b>En ${esc(perfil?.nombre?.toLowerCase() || "tu entidad")}:</b> ${esc(ejemplo)}</p>` : ""}
    </div>
    <div data-panel="entidad" hidden>
      <p class="note">${esc(ejemplo || "Ajusta este paso a tu operación concreta.")}</p>
      <div class="micro" style="margin-top:12px">Términos relacionados</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
        ${termino("linea-base") ? `<span class="chip">${esc(termino("linea-base").termino)}</span>` : ""}
        <span class="chip">${esc(perfil?.nombre || "Tu entidad")}</span>
      </div>
    </div>`;
}

function panelBusqueda(indice) {
  if (!busqueda.trim()) return "";
  const { resultados, definiciones, esPregunta } = indice;
  const sugerencias = SUGERENCIAS.slice(0, 4)
    .map((s) => `<button class="chip" type="button" data-sugerencia="${esc(s)}">${esc(s)}</button>`)
    .join("");

  if (!resultados.length) {
    return `<div class="card" style="margin-bottom:14px" id="panel-busqueda">
      <div class="card-head"><span class="badge badge-neutral">${ik("search", 12)} Sin coincidencias</span></div>
      <p class="small muted" style="margin-bottom:8px">No encontramos una salvaguarda para «${esc(busqueda)}». Prueba con una palabra más general o con una de estas ideas:</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${sugerencias}</div>
    </div>`;
  }

  return `<div class="card" style="margin-bottom:14px" id="panel-busqueda">
    <div class="card-head">
      <span class="badge badge-blue">${ik(esPregunta ? "sparkles" : "search", 12)} ${esPregunta ? "Respuesta sugerida" : "Mejor coincidencia"}</span>
      <h2 style="font-size:14px">${resultados.length} salvaguarda${resultados.length === 1 ? "" : "s"} relacionada${resultados.length === 1 ? "" : "s"}</h2>
    </div>
    <div class="list">
      ${resultados
        .slice(0, 3)
        .map(
          (r) => `<div class="list-row" data-resultado="${esc(r.id)}" role="button" tabindex="0" aria-label="Abrir la ficha completa de ${esc(r.id)}">
            <span class="badge badge-blue">${r.id}</span>
            <div class="list-row-main">
              <div class="list-title">${esc(r.salvaguarda.titulo)}</div>
              <div class="list-sub">${esc(r.extracto || "Abre la ficha para ver qué es y cómo cumplirla.")}</div>
            </div>
            ${badgeIG(r.salvaguarda.ig)}
            ${
              abierta === r.id
                ? `<span class="badge badge-success">${ik("check", 11)} Abierta</span>`
                : `<button class="btn btn-sm btn-ghost" type="button" data-vista-rapida="${r.id}" aria-label="Vista rápida de ${esc(r.id)}" title="Vista rápida">${ik("eye", 14)}</button>
                  <button class="btn btn-sm" type="button" data-abrir-resultado="${r.id}">Ver ficha</button>`
            }
          </div>`
        )
        .join("")}
    </div>
    ${
      definiciones.length
        ? `<div class="alert alert-info" style="margin-top:10px">${ik("help", 15)}
            <div class="small">${definiciones.map((d) => `<b>${esc(d.termino)}:</b> ${esc(d.definicion)}`).join(" ")}</div>
          </div>`
        : ""
    }
    <div class="small muted" style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
      <span>Otras búsquedas:</span>${sugerencias}
    </div>
  </div>`;
}

const vista = {
  titulo: "Biblia de consulta",
  html({ parametro }) {
    if (parametro) abierta = parametro;
    if (parametro && parametro !== fichaEnfocada) {
      fichaEnfocada = parametro;
      trasPintar(() => centrarFicha(parametro));
    }
    const catalogo = getCatalogo();
    const indice = buscar(busqueda, catalogo.salvaguardas, {
      guia: (id) => guia(id),
      control: (id) => catalogo.controles.find((c) => c.id === id) || null,
      activo: (clave) => catalogo.meta.activos[clave] || clave,
      ejemplo: (id) => perfilActual()?.ejemplos?.[id] || "",
      glosario: getGlosario()?.terminos || [],
    });
    const encontrados = new Map(indice.resultados.map((r) => [r.id, r]));
    // Si se abre una ficha desde otra vista y no está en la búsqueda activa,
    // manda la ficha: se limpia el término para que no quede fuera del listado.
    if (parametro && busqueda.trim() && !encontrados.has(parametro)) busqueda = "";
    const lista = catalogo.salvaguardas.filter((s) => coincide(s, encontrados));
    if (busqueda.trim()) {
      lista.sort(
        (a, b) =>
          (encontrados.get(b.id)?.puntaje || 0) - (encontrados.get(a.id)?.puntaje || 0) ||
          a.id.localeCompare(b.id, "es", { numeric: true })
      );
    }
    // Si se navega directo a una ficha, su fila debe estar dentro de la tanda.
    const indiceAbierta = abierta ? lista.findIndex((s) => s.id === abierta) : -1;
    const visibles = lista.slice(0, Math.max(tope, indiceAbierta + 1));
    const restantes = lista.length - visibles.length;
    const porControl = new Map();
    for (const s of visibles) {
      if (!porControl.has(s.control)) porControl.set(s.control, []);
      porControl.get(s.control).push(s);
    }
    const perfiles = catalogo.meta.activos;
    const fueraDelNivel = (s) => s.ig > estado.auditoria.targetIG;
    const palabras = getPalabrasClave()?.palabras || [];

    return `
      <div class="page-head">
        <div>
          <h1>Biblia de consulta</h1>
          <p>Escribe una pregunta o palabras clave y te mostramos la salvaguarda que mejor responde, con ejemplos de tu tipo de entidad. Consultar no cambia la auditoría.</p>
        </div>
        <div class="page-actions">
          <span class="badge badge-neutral">${ik("book", 12)} ${lista.length} de ${catalogo.salvaguardas.length}</span>
        </div>
      </div>

      ${pasosFlujo()}
      ${barraFicha()}

      <div class="card" style="margin-bottom:14px">
        <div class="search">
          ${ik("search", 16)}
          <input class="input" id="q-biblia" type="search" placeholder="Pregunta lo que necesites: ¿cómo protejo las copias de seguridad?" value="${esc(busqueda)}" aria-label="Buscar en la Biblia">
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
          ${[["aplican", "Solo mi nivel"], ["todas", "Todas"], ["1", "IG1"], ["2", "IG2"], ["3", "IG3"]]
            .map(([v, t]) => `<button class="chip" data-fig="${v}" aria-pressed="${filtroIG === v}">${t}</button>`)
            .join("")}
          <span style="width:8px"></span>
          <select class="select" id="f-activo" aria-label="Tipo de activo" style="width:auto;height:30px;font-size:12.5px">
            <option value="todos">Todo tipo de activo</option>
            ${Object.entries(perfiles)
              .map(([k, v]) => `<option value="${k}" ${filtroActivo === k ? "selected" : ""}>${esc(v)}</option>`)
              .join("")}
          </select>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          ${ESTADOS_FILTRO.map(([v, t]) => `<button class="chip" data-fest="${v}" aria-pressed="${filtroEstado === v}">${t}</button>`).join("")}
        </div>
      </div>

      ${
        palabras.length
          ? `<div class="card" style="margin-bottom:14px">
        <div class="card-head">
          <span class="badge badge-neutral">${ik("book", 12)} Palabras clave</span>
          <span class="small muted">Toca una para ver sus fichas</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${palabras
            .map(
              (p) => `<button class="chip" type="button" data-clave="${esc(p.consulta)}" aria-pressed="${busqueda === p.consulta}">${esc(p.termino)}</button>`
            )
            .join("")}
        </div>
      </div>`
          : ""
      }

      ${panelBusqueda(indice)}

      <div id="lista-biblia">
        ${
          lista.length
            ? [...porControl.entries()]
                .map(([controlId, salvaguardas]) => {
                  const control = catalogo.controles.find((c) => c.id === controlId);
                  return `<div class="card ${salvaguardas.some((s) => s.id === abierta) ? "card-foco" : ""}" style="margin-bottom:12px">
                    <div class="card-head">
                      <span class="badge badge-blue">Control ${controlId}</span>
                      <h2>${esc(control?.titulo || "")}</h2>
                      <span class="small muted">${salvaguardas.length}</span>
                    </div>
                    ${salvaguardas
                      .map((s) => {
                        const nivel = nivelPrioridad(prioridadDe(s));
                        const sugerido = noAplicaSugerido(s.id);
                        return `<details class="details" ${abierta === s.id ? "open" : ""} data-detalle="${s.id}" ${fueraDelNivel(s) ? 'style="opacity:.62"' : ""}>
                          <summary>
                            ${ik("right", 14, 'class="chev"')}
                            <b style="min-width:34px">${s.id}</b>
                            <span style="flex:1">${esc(s.titulo)}</span>
                            ${nivel.clase !== "neutral" ? `<span class="badge badge-${nivel.clase}">${ik(nivel.icono, 11)} ${esc(nivel.etiqueta)}</span>` : ""}
                            ${fueraDelNivel(s) ? `<span class="badge badge-neutral">IG${s.ig}</span>` : badgeIG(s.ig)}
                            ${badgeEstado(estadoDe(s.id))}
                            ${estado.favoritos.includes(s.id) ? `<span style="color:var(--warning-600)">${ik("star", 14)}</span>` : ""}
                          </summary>
                          <div class="details-body">
                            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
                              <span class="badge">${esc(catalogo.meta.activos[s.activo] || s.activo)}</span>
                              <button class="btn btn-sm btn-ghost" data-fav="${s.id}">${ik("star", 13)} ${estado.favoritos.includes(s.id) ? "Quitar de favoritas" : "Marcar favorita"}</button>
                              <button class="btn btn-sm btn-ghost" data-nota="${s.id}">${ik("pencil", 13)} ${estado.notas[s.id] ? "Editar nota" : "Agregar nota"}</button>
                            </div>
                            ${estado.notas[s.id] ? `<div class="alert" style="margin-bottom:10px">${ik("file", 15)}<div class="small">${esc(estado.notas[s.id])}</div></div>` : ""}
                            ${fichaContenido(s)}
                            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
                              <div class="micro" style="margin-bottom:6px">Mi estado</div>
                              <div class="seg" role="group" aria-label="Estado de ${s.id}">
                                ${[
                                  ["cumple", "Cumple", "checkCircle"],
                                  ["parcial", "Parcial", "alert"],
                                  ["no", "No cumple", "xCircle"],
                                  ["na", "No aplica", "minusCircle"],
                                ]
                                  .map(
                                    ([v, t, ic]) =>
                                      `<button class="s-${v}" data-estado="${s.id}" data-v="${v}" aria-pressed="${estadoDe(s.id) === v}">${ik(ic, 12)}<span class="lbl">${t}</span></button>`
                                  )
                                  .join("")}
                              </div>
                              ${estadoDe(s.id) === "cumple" && !estado.auditoria.respuestas[s.id]?.evidencias ? `<p class="small muted" style="margin-top:6px">${ik("info", 12)} Marcada como cumple sin evidencia: quedará como «declarada, no verificada».</p>` : ""}
                              ${estadoDe(s.id) === "na" && estado.auditoria.respuestas[s.id]?.justificacion ? `<p class="small muted" style="margin-top:6px">${ik("info", 12)} ${esc(estado.auditoria.respuestas[s.id].justificacion)}</p>` : ""}
                              ${sugerido ? `<button class="btn btn-sm btn-ghost" style="margin-top:8px" data-na-sugerida="${esc(s.id)}">${ik("minusCircle", 13)} Usar justificación del perfil</button>` : ""}
                            </div>
                          </div>
                        </details>`;
                      })
                      .join("")}
                  </div>`;
                })
                .join("") +
              (restantes > 0
                ? `<div class="card" style="text-align:center" data-mas-contenedor>
                    <p class="small muted" style="margin:0 0 8px">Mostrando ${visibles.length} de ${lista.length} salvaguardas.</p>
                    <button class="btn" data-ver-mas>${ik("arrowRight", 14)} Mostrar ${Math.min(TANDA, restantes)} más</button>
                  </div>`
                : "")
            : vacio({
                icono: "search",
                titulo: "Sin resultados",
                texto: "Prueba con otra palabra, cambia el nivel o quita los filtros.",
                accion: `<button class="btn" onclick="document.getElementById('q-biblia').value='';document.getElementById('q-biblia').dispatchEvent(new Event('input'))">Limpiar búsqueda</button>`,
              })
        }
      </div>`;
  },
  montar(raiz) {
    const entrada = raiz.querySelector("#q-biblia");
    let t = null;
    entrada?.addEventListener("input", () => {
      busqueda = entrada.value;
      tope = TANDA;
      clearTimeout(t);
      t = setTimeout(() => {
        const posicion = entrada.selectionStart ?? busqueda.length;
        render();
        const nueva = document.getElementById("q-biblia");
        if (!nueva) return;
        nueva.focus();
        nueva.setSelectionRange(posicion, posicion);
      }, 180);
    });

    // Abrir una ficha desde la búsqueda ya no borra la búsqueda: el usuario
    // sigue viendo sus resultados y la ficha se abre dentro de ese contexto.
    const abrirFicha = (id) => {
      abierta = id;
      fichaEnfocada = "";
      tope = TANDA;
      navegar("biblia", id);
    };
    raiz.querySelectorAll("[data-abrir-resultado]").forEach((b) => {
      b.onclick = () => abrirFicha(b.dataset.abrirResultado);
    });

    // Toda la fila del resultado es seleccionable: al pulsarla (o con Enter o
    // Espacio) se abre la ficha completa, con todos sus campos y pestañas.
    raiz.querySelectorAll("[data-resultado]").forEach((fila) => {
      fila.onclick = (e) => {
        if (e.target.closest("button")) return;
        abrirFicha(fila.dataset.resultado);
      };
      fila.onkeydown = (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        abrirFicha(fila.dataset.resultado);
      };
    });

    // Vista rápida en modal: consultar los datos clave sin perder la búsqueda
    // de vista ni tener que bajar hasta la ficha dentro del listado.
    raiz.querySelectorAll("[data-vista-rapida]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.vistaRapida;
        const s = getCatalogo().salvaguardas.find((x) => x.id === id);
        if (!s) return;
        const m = modal({
          titulo: `${s.id} · ${s.titulo}`,
          cuerpo: vistaRapida(s),
          ancho: 620,
          acciones: `<button class="btn" type="button" data-cerrar-vista>Cerrar</button>
            <button class="btn btn-primary" type="button" data-abrir-completa>${ik("book", 14)} Abrir ficha completa</button>`,
        });
        m.querySelector("[data-cerrar-vista]").onclick = cerrarModal;
        m.querySelector("[data-abrir-completa]").onclick = () => {
          cerrarModal();
          abrirFicha(id);
        };
      };
    });

    raiz.querySelectorAll("[data-sugerencia]").forEach((b) => {
      b.onclick = () => {
        busqueda = b.dataset.sugerencia;
        tope = TANDA;
        render();
      };
    });

    raiz.querySelectorAll("[data-clave]").forEach((b) => {
      b.onclick = () => {
        busqueda = b.dataset.clave;
        filtroIG = "todas";
        filtroActivo = "todos";
        filtroEstado = "todos";
        tope = TANDA;
        render();
      };
    });

    raiz.querySelector("[data-ver-mas]")?.addEventListener("click", () => {
      tope += TANDA;
      render();
    });

    raiz.querySelectorAll("[data-fig]").forEach((b) => {
      b.onclick = () => {
        filtroIG = b.dataset.fig;
        tope = TANDA;
        render();
      };
    });
    raiz.querySelector("#f-activo")?.addEventListener("change", (e) => {
      filtroActivo = e.target.value;
      tope = TANDA;
      render();
    });
    raiz.querySelectorAll("[data-fest]").forEach((b) => {
      b.onclick = () => {
        filtroEstado = b.dataset.fest;
        tope = TANDA;
        render();
      };
    });

    raiz.querySelectorAll("details[data-detalle]").forEach((d) => {
      d.addEventListener("toggle", () => {
        if (d.open) abierta = d.dataset.detalle;
        else if (abierta === d.dataset.detalle) abierta = "";
      });
    });

    raiz.querySelectorAll(".details").forEach((d) => {
      d.addEventListener("click", (e) => {
        const tab = e.target.closest("[data-tab]");
        if (!tab) return;
        const cuerpo = tab.closest(".details-body");
        cuerpo.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", x === tab ? "true" : "false"));
        cuerpo.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== tab.dataset.tab));
      });
    });

    raiz.querySelectorAll("[data-fav]").forEach((b) => {
      b.onclick = () => {
        const activo = favorito(b.dataset.fav);
        toast(activo ? "Agregada a favoritas" : "Quitada de favoritas");
        render();
      };
    });

    raiz.querySelectorAll("[data-nota]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.nota;
        modal({
          titulo: `Nota personal · ${id}`,
          cuerpo: `<div class="field"><label for="nota">Solo la ves tú. No se incluye en exportaciones por defecto.</label>
            <textarea class="textarea" id="nota" maxlength="4000" placeholder="Ejemplo: el contrato con el proveedor vence en marzo.">${esc(estado.notas[id] || "")}</textarea></div>`,
          acciones: `<button class="btn" data-cancelar>Cancelar</button><button class="btn btn-primary" data-guardar>Guardar nota</button>`,
        });
        document.querySelector("[data-cancelar]").onclick = cerrarModal;
        document.querySelector("[data-guardar]").onclick = () => {
          nota(id, document.getElementById("nota").value);
          cerrarModal();
          toast("Nota guardada");
          render();
        };
      };
    });

    raiz.querySelectorAll("[data-estado]").forEach((b) => {
      b.onclick = () => pedirEstado(b.dataset.estado, b.dataset.v);
    });

    raiz.querySelectorAll("[data-na-sugerida]").forEach((b) => {
      b.onclick = () => {
        const sugerido = noAplicaSugerido(b.dataset.naSugerida);
        pedirEstado(b.dataset.naSugerida, "na", { justificacionInicial: sugerido?.justificacion || "" });
      };
    });

    raiz.querySelectorAll("[data-evidencia]").forEach((b) => {
      b.onclick = () => navegar("evidencias", b.dataset.evidencia);
    });

    // La barra de la ficha lleva el foco a lo que el usuario quiere hacer ahora
    // y lo resalta, para que se note que la acción sí hizo algo.
    raiz.querySelectorAll("[data-ir-estado]").forEach((b) => {
      b.onclick = () => {
        const ficha = raiz.querySelector(`details[data-detalle="${b.dataset.irEstado}"]`);
        const seg = ficha?.querySelector(".seg");
        if (!ficha || !seg) return;
        ficha.open = true;
        desplazarA(seg);
        resaltar(seg);
        seg.querySelector('button[aria-pressed="true"]')?.focus({ preventScroll: true });
      };
    });

    raiz.querySelectorAll("[data-ir-pasos]").forEach((b) => {
      b.onclick = () => {
        const ficha = raiz.querySelector(`details[data-detalle="${b.dataset.irPasos}"]`);
        if (!ficha) return;
        ficha.open = true;
        ficha.querySelector('[data-tab="pasos"]')?.click();
        const panel = ficha.querySelector('[data-panel="pasos"]');
        desplazarA(panel);
        resaltar(panel);
      };
    });

    raiz.querySelector("[data-volver-busqueda]")?.addEventListener("click", () => {
      abierta = "";
      fichaEnfocada = "";
      trasPintar(() => {
        const destino = document.getElementById("panel-busqueda") || document.getElementById("q-biblia");
        destino?.scrollIntoView({ block: "center", behavior: "smooth" });
        document.getElementById("q-biblia")?.focus({ preventScroll: true });
      });
      navegar("biblia");
    });

    raiz.querySelector("[data-cerrar-ficha]")?.addEventListener("click", () => {
      abierta = "";
      fichaEnfocada = "";
      navegar("biblia");
    });

    const pendiente = alPintar;
    alPintar = null;
    if (pendiente) requestAnimationFrame(pendiente);
  },
};

export default vista;
