import { estado, fijarEstado } from "../store.js";
import { getCatalogo, etiquetaActivo } from "../api.js";
import { salvaguardasDelNivel, perfilActual } from "../resultado.js";
import { prioridadDe, nivelPrioridad } from "../sector.js";
import { icon } from "../icons.js";
import { esc, norm, ik, badgeEstado, vacio, toast, modal, cerrarModal, descargar, csvFilas } from "../ui.js";
import { render, navegar } from "../bus.js";
import { pedirEstado } from "../acciones.js";

let busqueda = "";
let filtroControl = "todos";
let filtroEstado = "todos";
let soloSinEvidencia = false;
let soloPrioritarias = false;

// Carga progresiva de filas: filtros y conteos usan la lista completa.
const TANDA = 24;
let tope = TANDA;

// Trabajo que necesita el DOM ya pintado y última fila alcanzada con "siguiente".
let alPintar = null;
let ultimoPendiente = "";
function trasPintar(fn) {
  alPintar = fn;
}

const ESTADOS = [
  ["cumple", "Cumple", "checkCircle"],
  ["parcial", "Parcial", "alert"],
  ["no", "No cumple", "xCircle"],
  ["na", "No aplica", "minusCircle"],
];

const FILTROS = [
  ["todos", "Todas"],
  ["sin", "Sin evaluar"],
  ["cumple", "Cumple"],
  ["parcial", "Parcial"],
  ["no", "No cumple"],
  ["na", "No aplica"],
];

const estadoDe = (id) => estado.auditoria.respuestas[id]?.estado || "sin";
const evidenciasDe = (id) => estado.evidencias.filter((e) => e.salvaguarda === id).length;

function coincide(s) {
  if (busqueda && !norm(`${s.id} ${s.titulo}`).includes(norm(busqueda))) return false;
  if (filtroControl !== "todos" && s.control !== Number(filtroControl)) return false;
  if (filtroEstado !== "todos" && estadoDe(s.id) !== filtroEstado) return false;
  if (soloSinEvidencia && evidenciasDe(s.id) > 0) return false;
  if (soloPrioritarias && prioridadDe(s) < 4) return false;
  return true;
}

function seg(id) {
  const actual = estadoDe(id);
  return `<div class="seg" role="group" aria-label="Estado de ${id}">
    ${ESTADOS.map(
      ([v, t, ic]) =>
        `<button class="s-${v}" data-estado="${id}" data-v="${v}" aria-pressed="${actual === v}" title="${t}">${ik(ic, 12)}<span class="lbl">${t}</span></button>`
    ).join("")}
  </div>`;
}

function resumen() {
  const lista = salvaguardasDelNivel();
  const cuenta = { sin: 0, cumple: 0, parcial: 0, no: 0, na: 0 };
  for (const s of lista) cuenta[estadoDe(s.id)]++;
  const evaluadas = lista.length - cuenta.sin;
  const aplicables = lista.length - cuenta.na;
  const puntos = cuenta.cumple * 100 + cuenta.parcial * 50;
  const porcentaje = aplicables ? Math.round(puntos / aplicables) : 0;
  return { lista, cuenta, evaluadas, aplicables, porcentaje };
}

// Flujo de trabajo: fila de tres pasos para no perder el hilo de la auditoría.
function pasosFlujo() {
  const { lista, cuenta } = resumen();
  const completa = lista.length > 0 && cuenta.sin === 0;
  const enfocado = filtroControl !== "todos" || busqueda.trim();
  const actual = completa ? 3 : enfocado ? 2 : 1;
  const pasos = [
    ["Elige el control", "list"],
    ["Marca el estado", "checkCircle"],
    ["Revisa el veredicto", "scale"],
  ];
  return `<ol class="flujo" aria-label="Flujo de la auditoría">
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

// Barra de contexto del control o la búsqueda activa: dice cuánto falta y
// permite saltar a la siguiente fila sin evaluar sin recorrer el listado.
function barraContexto() {
  if (filtroControl === "todos" && !busqueda.trim()) return "";
  const { lista } = resumen();
  const objetivo = lista.filter(coincide);
  if (!objetivo.length) return "";
  const hechas = objetivo.filter((s) => estadoDe(s.id) !== "sin").length;
  const pendientes = objetivo.length - hechas;
  const control =
    filtroControl === "todos" ? null : getCatalogo().controles.find((c) => c.id === Number(filtroControl));
  const siguiente = objetivo.find((s) => estadoDe(s.id) === "sin") || objetivo[0];
  const pct = Math.round((hechas / objetivo.length) * 100);
  return `<div class="card barra-contexto no-print" id="barra-contexto">
    <div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">
      <span class="badge badge-blue">${control ? `Control ${control.id}` : `${ik("search", 12)} Búsqueda`}</span>
      <div style="flex:1;min-width:180px">
        <b>${control ? esc(control.titulo) : `«${esc(busqueda.trim())}»`}</b>
        <div class="small muted">${hechas} de ${objetivo.length} evaluadas en este filtro</div>
      </div>
      <span class="badge ${pendientes ? "badge-warning" : "badge-success"}">${pendientes ? `${pendientes} sin evaluar` : "Sin pendientes"}</span>
    </div>
    <div class="progress" style="margin-top:10px"><i style="width:${pct}%"></i></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
      ${
        pendientes
          ? `<button class="btn btn-sm" type="button" data-ir-pendiente>${ik("arrowRight", 13)} Ir al siguiente sin evaluar</button>`
          : `<button class="btn btn-sm" type="button" data-ver-veredicto>${ik("scale", 13)} Revisar el veredicto</button>`
      }
      <button class="btn btn-sm" type="button" data-ver-biblia="${esc(siguiente.id)}">${ik("book", 13)} Ver ficha en la Biblia</button>
      <button class="btn btn-sm btn-ghost" type="button" data-limpiar-foco>${ik("x", 13)} Quitar filtro</button>
    </div>
  </div>`;
}

function altoCabecera() {
  const valor = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h"));
  return Number.isFinite(valor) && valor > 0 ? valor : 60;
}

// Desplaza dejando el destino por debajo de la cabecera y de la barra sticky.
function desplazarA(elemento, extra = 12) {
  if (!elemento) return;
  const barra = document.getElementById("barra-contexto");
  const altoBarra = barra ? barra.getBoundingClientRect().height + 12 : 0;
  const y = elemento.getBoundingClientRect().top + window.scrollY - (altoCabecera() + altoBarra + extra);
  window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
}

function resaltar(elemento, clase = "foco-destacado", ms = 1900) {
  if (!elemento) return;
  elemento.classList.remove(clase);
  void elemento.offsetWidth;
  elemento.classList.add(clase);
  setTimeout(() => elemento.classList.remove(clase), ms);
}

// Lleva la vista a una fila concreta y la marca para que se note el salto.
function enfocarFila(id) {
  const fila = document.querySelector(`#app .list-row[data-fila="${id}"]`);
  if (!fila) return;
  desplazarA(fila);
  resaltar(fila, "fila-destacada", 1600);
}

const vista = {
  titulo: "Checklist",
  html({ parametro } = {}) {
    const catalogo = getCatalogo();
    const { lista, cuenta, evaluadas, aplicables, porcentaje } = resumen();

    if (parametro === "imprimir") {
      const org = estado.org;
      const perfil = perfilActual();
      return `
        <div class="page-head no-print">
          <div>
            <h1>Checklist en blanco</h1>
            <p>Lista para diligenciar a mano durante la visita. Se imprime solo lo aplicable a IG${estado.auditoria.targetIG} (${lista.length} salvaguardas).</p>
          </div>
          <div class="page-actions">
            <button class="btn" data-volver>${ik("arrowLeft", 14)} Volver</button>
            <button class="btn btn-primary" data-imprimir>${ik("printer", 14)} Imprimir</button>
          </div>
        </div>
        <div class="print-title">
          <div class="micro">CISBiblia · CIS Controls v8.1</div>
          <h1>Lista de verificación · IG${estado.auditoria.targetIG}</h1>
          <p>${esc(org?.nombre || "")} · ${esc(perfil?.nombre || "")} · ${new Date().toLocaleDateString("es-CO")}</p>
        </div>
        <div class="card">
          <table class="sheet">
            <thead>
              <tr><th>ID</th><th>Salvaguarda</th><th>Nivel</th><th class="c">C</th><th class="c">P</th><th class="c">NC</th><th class="c">NA</th><th>Evidencia / observación</th></tr>
            </thead>
            <tbody>
              ${lista
                .map(
                  (s) => `<tr>
                    <td class="mono"><b>${s.id}</b></td>
                    <td>${esc(s.titulo)}</td>
                    <td class="c">IG${s.ig}</td>
                    <td class="c box"></td><td class="c box"></td><td class="c box"></td><td class="c box"></td>
                    <td></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
        <div class="firma">Nombre, cargo y firma del responsable</div>`;
    }

    const filtradas = lista.filter(coincide);
    const visibles = filtradas.slice(0, tope);
    const restantes = filtradas.length - visibles.length;
    const controles = catalogo.controles
      .filter((c) => lista.some((s) => s.control === c.id))
      .sort((a, b) => prioridadDe({ control: b.id }) - prioridadDe({ control: a.id }) || a.id - b.id);
    const conAvance = controles.filter((c) => lista.some((s) => s.control === c.id && estadoDe(s.id) !== "sin"));

    return `
      <div class="page-head">
        <div>
          <h1>Checklist de trabajo</h1>
          <p>Marca cada salvaguarda según lo que encontraste. El puntaje y el veredicto se recalculan al instante. No necesitas conexión.</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-accion="imprimir">${ik("printer", 14)} Checklist en blanco</button>
          <button class="btn" data-accion="csv">${ik("download", 14)} Exportar CSV</button>
          <button class="btn btn-primary" data-accion="bloque">${ik("list", 14)} Acciones en bloque</button>
        </div>
      </div>

      ${pasosFlujo()}

      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap">
          <div class="kpi" style="min-width:120px">
            <div class="kpi-label">Avance</div>
            <div class="kpi-value" style="color:var(--accent)">${porcentaje}%</div>
            <div class="kpi-label">${evaluadas} de ${lista.length} evaluadas</div>
          </div>
          <div style="flex:1;min-width:200px">
            <div class="progress lg"><i style="width:${porcentaje}%"></i></div>
            <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:10px">
              <span class="badge badge-success">${ik("checkCircle", 12)} ${cuenta.cumple} cumplen</span>
              <span class="badge badge-warning">${ik("alert", 12)} ${cuenta.parcial} parciales</span>
              <span class="badge badge-danger">${ik("xCircle", 12)} ${cuenta.no} no cumplen</span>
              <span class="badge badge-neutral">${ik("circle", 12)} ${cuenta.sin} sin evaluar</span>
              ${cuenta.na ? `<span class="badge">${ik("minusCircle", 12)} ${cuenta.na} no aplica</span>` : ""}
            </div>
          </div>
          <div class="small muted" style="max-width:24ch">${aplicables} aplicables de ${lista.length} en IG${estado.auditoria.targetIG}.</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <div class="search" style="flex:1;min-width:220px">
            ${ik("search", 16)}
            <input class="input" id="q-check" type="search" placeholder="Buscar por número o título" value="${esc(busqueda)}" aria-label="Buscar salvaguarda">
          </div>
          <select class="select" id="f-control" aria-label="Filtrar por control" style="width:auto;min-width:190px">
            <option value="todos">Todos los controles</option>
            ${controles
              .map(
                (c) =>
                  `<option value="${c.id}" ${filtroControl === String(c.id) ? "selected" : ""}>${c.id}. ${esc(c.titulo)}</option>`
              )
              .join("")}
          </select>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;align-items:center">
          ${FILTROS.map(([v, t]) => `<button class="chip" data-fest="${v}" aria-pressed="${filtroEstado === v}">${t}</button>`).join("")}
          <span style="width:6px"></span>
          <button class="chip" data-sin-evidencia aria-pressed="${soloSinEvidencia}">${ik("camera", 12)} Sin evidencia</button>
          <button class="chip" data-prioritarias aria-pressed="${soloPrioritarias}">${ik("alert", 12)} Prioridad alta</button>
        </div>
      </div>

      ${barraContexto()}

      ${
        filtradas.length
          ? controles
              .filter((c) => visibles.some((s) => s.control === c.id))
              .map((c) => {
                const delControl = visibles.filter((s) => s.control === c.id);
                const totalControl = filtradas.filter((s) => s.control === c.id).length;
                const hechas = filtradas.filter((s) => s.control === c.id && estadoDe(s.id) !== "sin").length;
                return `<div class="card ${filtroControl !== "todos" && Number(filtroControl) === c.id ? "card-foco" : ""}" style="margin-bottom:12px">
                  <div class="card-head">
                    <span class="badge badge-blue">Control ${c.id}</span>
                    <h2>${esc(c.titulo)}</h2>
                    <span class="small muted">${hechas} de ${totalControl}</span>
                  </div>
                  <div class="list">
                    ${delControl
                      .map((s) => {
                        const nivel = nivelPrioridad(prioridadDe(s));
                        return `<div class="list-row" data-fila="${s.id}">
                          <b class="mono" style="width:34px">${s.id}</b>
                          <div class="list-row-main">
                            <div class="list-title">${esc(s.titulo)}</div>
                            <div class="list-sub" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                              <span class="badge">IG${s.ig}</span>
                              ${nivel.clase !== "neutral" ? `<span class="badge badge-${nivel.clase}">${ik(nivel.icono, 11)} ${esc(nivel.etiqueta)}</span>` : ""}
                              <span>${esc(etiquetaActivo(s.activo))}</span>
                              ${evidenciasDe(s.id) ? `<span class="badge badge-blue">${ik("camera", 11)} ${evidenciasDe(s.id)}</span>` : ""}
                              ${estadoDe(s.id) === "na" && estado.auditoria.respuestas[s.id]?.justificacion ? `<span title="${esc(estado.auditoria.respuestas[s.id].justificacion)}">${ik("info", 12)}</span>` : ""}
                            </div>
                          </div>
                          ${seg(s.id)}
                          ${badgeEstado(estadoDe(s.id))}
                        </div>`;
                      })
                      .join("")}
                  </div>
                </div>`;
              })
              .join("") +
            (restantes > 0
              ? `<div class="card" style="text-align:center" data-mas-contenedor>
                  <p class="small muted" style="margin:0 0 8px">Mostrando ${visibles.length} de ${filtradas.length} salvaguardas.</p>
                  <button class="btn" data-ver-mas>${ik("arrowRight", 14)} Mostrar ${Math.min(TANDA, restantes)} más</button>
                </div>`
              : "")
          : vacio({
              icono: "search",
              titulo: "Ninguna salvaguarda coincide",
              texto: "Cambia el filtro de estado, el control o la búsqueda.",
              accion: `<button class="btn" data-accion="limpiar">Limpiar filtros</button>`,
            })
      }
      <div class="no-print small muted" style="display:flex;justify-content:space-between;margin-top:8px;flex-wrap:wrap;gap:8px">
        <span>${restantes > 0 ? `${visibles.length} de ${filtradas.length} visibles` : `${filtradas.length} salvaguardas visibles`}</span>
        <span>${conAvance.length} de ${controles.length} controles con avance</span>
      </div>`;
  },
  montar(raiz, { parametro } = {}) {
    if (parametro === "imprimir") {
      raiz.querySelector("[data-volver]").onclick = () => {
        location.hash = "#/checklist";
      };
      raiz.querySelector("[data-imprimir]").onclick = () => window.print();
      return;
    }

    const entrada = raiz.querySelector("#q-check");
    let t = null;
    entrada?.addEventListener("input", () => {
      busqueda = entrada.value;
      tope = TANDA;
      clearTimeout(t);
      t = setTimeout(() => {
        const pos = entrada.selectionStart;
        render();
        const nueva = document.getElementById("q-check");
        nueva?.focus();
        nueva?.setSelectionRange(pos, pos);
      }, 160);
    });

    raiz.querySelector("#f-control")?.addEventListener("change", (e) => {
      filtroControl = e.target.value;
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
    raiz.querySelector("[data-sin-evidencia]")?.addEventListener("click", () => {
      soloSinEvidencia = !soloSinEvidencia;
      tope = TANDA;
      render();
    });
    raiz.querySelector("[data-prioritarias]")?.addEventListener("click", () => {
      soloPrioritarias = !soloPrioritarias;
      tope = TANDA;
      render();
    });

    raiz.querySelector("[data-ver-mas]")?.addEventListener("click", () => {
      tope += TANDA;
      render();
    });

    raiz.querySelectorAll("[data-estado]").forEach((b) => {
      b.onclick = () => pedirEstado(b.dataset.estado, b.dataset.v);
    });

    raiz.querySelector('[data-accion="limpiar"]')?.addEventListener("click", () => {
      busqueda = "";
      filtroControl = "todos";
      filtroEstado = "todos";
      soloSinEvidencia = false;
      soloPrioritarias = false;
      tope = TANDA;
      render();
    });

    raiz.querySelector('[data-accion="imprimir"]')?.addEventListener("click", () => {
      location.hash = "#/checklist/imprimir";
    });

    raiz.querySelector('[data-accion="csv"]')?.addEventListener("click", () => {
      const perfil = perfilActual();
      const filas = [
        ["ID", "Control", "Salvaguarda", "Nivel", "Prioridad", "Activo", "Estado", "Evidencias", "Justificación"],
        ...salvaguardasDelNivel().map((s) => [
          s.id,
          s.control,
          s.titulo,
          `IG${s.ig}`,
          nivelPrioridad(prioridadDe(s)).etiqueta,
          etiquetaActivo(s.activo),
          estadoDe(s.id),
          evidenciasDe(s.id),
          estado.auditoria.respuestas[s.id]?.justificacion || "",
        ]),
        [],
        ["Entidad", estado.org?.nombre || ""],
        ["Perfil", perfil?.nombre || ""],
        ["Nivel meta", `IG${estado.auditoria.targetIG}`],
        ["Fecha", new Date().toISOString()],
      ];
      const nombre = `checklist-${new Date().toISOString().slice(0, 10)}.csv`;
      descargar(nombre, "\ufeff" + csvFilas(filas), "text/csv;charset=utf-8");
      toast("CSV descargado");
    });

    raiz.querySelector('[data-accion="bloque"]')?.addEventListener("click", () => {
      if (estado.auditoria.cerrada) return toast("La auditoría está cerrada.", "error");
      const objetivo = salvaguardasDelNivel().filter(coincide);
      const sinEvaluar = objetivo.filter((s) => estadoDe(s.id) === "sin").length;
      const m = modal({
        titulo: "Acciones en bloque",
        cuerpo: `<p class="note">Se aplicará a <b>${objetivo.length}</b> salvaguardas visibles con los filtros actuales (${sinEvaluar} sin evaluar).</p>
          <div class="field"><label for="b-accion">Acción</label>
            <select class="select" id="b-accion">
              <option value="sin-a-no">Marcar sin evaluar como «No cumple»</option>
              <option value="sin-a-cumple">Marcar sin evaluar como «Cumple»</option>
              <option value="borrar">Quitar la evaluación de las visibles</option>
            </select>
          </div>
          <div class="alert alert-warning">${ik("alert", 15)}<div class="small">Un cambio masivo se guarda al instante. «Cumple» sin evidencia queda como declaración no verificada.</div></div>`,
        acciones: `<button class="btn" data-cancelar>Cancelar</button><button class="btn btn-primary" data-aplicar>Aplicar</button>`,
      });
      m.querySelector("[data-cancelar]").onclick = cerrarModal;
      m.querySelector("[data-aplicar]").onclick = () => {
        const accion = m.querySelector("#b-accion").value;
        let n = 0;
        for (const s of objetivo) {
          const actual = estadoDe(s.id);
          if (accion === "borrar") {
            if (actual === "sin") continue;
            fijarEstado(s.id, "sin");
            n++;
          } else {
            if (actual !== "sin") continue;
            fijarEstado(s.id, accion === "sin-a-no" ? "no" : "cumple");
            n++;
          }
        }
        cerrarModal();
        toast(n ? `${n} salvaguarda${n > 1 ? "s" : ""} actualizada${n > 1 ? "s" : ""}` : "No había nada que cambiar");
        render();
      };
    });

    // La barra de contexto salta a la siguiente pendiente y la resalta.
    raiz.querySelector("[data-ir-pendiente]")?.addEventListener("click", () => {
      const objetivo = resumen().lista.filter(coincide);
      const pendientes = objetivo.filter((s) => estadoDe(s.id) === "sin");
      if (!pendientes.length) return;
      const i = pendientes.findIndex((s) => s.id === ultimoPendiente);
      const siguiente = pendientes[(i + 1) % pendientes.length];
      ultimoPendiente = siguiente.id;
      const pos = objetivo.findIndex((s) => s.id === siguiente.id);
      if (pos + 1 > tope) {
        tope = pos + 1;
        trasPintar(() => enfocarFila(siguiente.id));
        render();
        return;
      }
      enfocarFila(siguiente.id);
    });

    raiz.querySelector("[data-ver-biblia]")?.addEventListener("click", (e) => {
      navegar("biblia", e.currentTarget.dataset.verBiblia);
    });

    raiz.querySelector("[data-ver-veredicto]")?.addEventListener("click", () => navegar("veredicto"));

    raiz.querySelector("[data-limpiar-foco]")?.addEventListener("click", () => {
      busqueda = "";
      filtroControl = "todos";
      tope = TANDA;
      render();
    });

    const pendientePintado = alPintar;
    alPintar = null;
    if (pendientePintado) requestAnimationFrame(pendientePintado);
  },
};

export default vista;
