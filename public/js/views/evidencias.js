import { estado, agregarEvidencia, eliminarEvidencia } from "../store.js";
import { leerBlob } from "../db.js";
import { getCatalogo, etiquetaActivo } from "../api.js";
import { salvaguardasDelNivel, perfilActual } from "../resultado.js";
import {
  esc,
  norm,
  ik,
  fmtFecha,
  fmtTamano,
  badgeEstado,
  vacio,
  toast,
  modal,
  cerrarModal,
  confirmar,
  descargar,
  sha256,
  sumarMeses,
  hoyISO,
  porcentaje,
} from "../ui.js";
import { navegar, render } from "../bus.js";

const MAX_BYTES = 25 * 1024 * 1024;

let busqueda = "";
let filtroSalvaguarda = "";
let filtroVence = "todos";

const estadoDe = (id) => estado.auditoria.respuestas[id]?.estado || "sin";
const nombreSalvaguarda = (id) => {
  const s = getCatalogo()?.salvaguardas?.find((x) => x.id === id);
  return s ? s.titulo : "Salvaguarda no encontrada";
};

function vencimiento(e) {
  if (!e.vence) return { clave: "sin", texto: "Sin vencimiento", clase: "neutral", icono: "minusCircle" };
  const dias = Math.ceil((new Date(e.vence).getTime() - Date.now()) / 86400000);
  if (dias < 0) return { clave: "vencida", texto: `Vencida hace ${Math.abs(dias)} d`, clase: "danger", icono: "alert" };
  if (dias === 0) return { clave: "por-vencer", texto: "Vence hoy", clase: "warning", icono: "clock" };
  if (dias <= 30) return { clave: "por-vencer", texto: `Vence en ${dias} d`, clase: "warning", icono: "clock" };
  return { clave: "vigente", texto: `Vigente hasta ${fmtFecha(e.vence)}`, clase: "success", icono: "checkCircle" };
}

function coincide(e) {
  const texto = `${e.nombre} ${e.descripcion || ""} ${e.salvaguarda} ${nombreSalvaguarda(e.salvaguarda)}`;
  if (busqueda && !norm(texto).includes(norm(busqueda))) return false;
  if (filtroSalvaguarda && e.salvaguarda !== filtroSalvaguarda) return false;
  if (filtroVence !== "todos" && vencimiento(e).clave !== filtroVence) return false;
  return true;
}

function resumen() {
  const lista = estado.evidencias;
  const cuenta = { vigente: 0, "por-vencer": 0, vencida: 0, sin: 0 };
  for (const e of lista) cuenta[vencimiento(e).clave]++;
  const evaluadas = salvaguardasDelNivel().filter((s) => ["cumple", "parcial"].includes(estadoDe(s.id)));
  const conEvidencia = evaluadas.filter((s) => lista.some((e) => e.salvaguarda === s.id));
  return {
    total: lista.length,
    cuenta,
    evaluadas: evaluadas.length,
    conEvidencia: conEvidencia.length,
    cobertura: porcentaje(conEvidencia.length, evaluadas.length),
  };
}

function abrirCarga(archivos, salvaguardaInicial = "") {
  if (estado.auditoria.cerrada) {
    toast("La auditoría está cerrada. Abre una revisión en Ajustes.", "error");
    return;
  }
  const lista = [...archivos].filter((a) => {
    if (a.size > MAX_BYTES) {
      toast(`«${a.name}» supera 25 MB y no se adjuntó.`, "error");
      return false;
    }
    return true;
  });
  if (!lista.length) return;

  const salvaguardas = salvaguardasDelNivel();
  if (!salvaguardas.length) {
    toast("No hay salvaguardas en el nivel meta actual.", "error");
    return;
  }
  const sugerida =
    salvaguardaInicial ||
    filtroSalvaguarda ||
    salvaguardas.find((s) => ["cumple", "parcial"].includes(estadoDe(s.id)) && !estado.evidencias.some((e) => e.salvaguarda === s.id))?.id ||
    salvaguardas[0].id;

  const m = modal({
    titulo: lista.length === 1 ? "Adjuntar evidencia" : `Adjuntar ${lista.length} archivos`,
    cuerpo: `
      <div class="alert alert-info">${ik("lock", 15)}
        <div class="small">Los archivos se guardan solo en este navegador. La huella SHA-256 se calcula aquí mismo y sirve para demostrar que el archivo no cambió.</div>
      </div>
      <div class="field">
        <label for="ev-salvaguarda">Salvaguarda a la que pertenece</label>
        <select class="select" id="ev-salvaguarda">
          ${salvaguardas
            .map(
              (s) =>
                `<option value="${esc(s.id)}" ${s.id === sugerida ? "selected" : ""}>${esc(s.id)} · ${esc(s.titulo)} (IG${s.ig})</option>`
            )
            .join("")}
        </select>
      </div>
      <div class="field">
        <label for="ev-descripcion">Qué demuestra este archivo</label>
        <textarea class="textarea" id="ev-descripcion" maxlength="500" placeholder="Ejemplo: captura del panel de inventario con fecha visible y equipos activos."></textarea>
      </div>
      <div class="field">
        <label for="ev-vence">Vencimiento de la evidencia</label>
        <input class="input" id="ev-vence" type="date" value="${sumarMeses(hoyISO(), 12).slice(0, 10)}">
        <span class="small muted">Una captura de inventario suele caducar en 12 meses. Déjalo vacío si no vence.</span>
      </div>
      <div class="list" style="margin-top:2px">
        ${lista
          .map(
            (a) => `<div class="list-row" style="padding:8px 0">
              <span style="color:var(--accent)">${ik(a.type?.startsWith("image/") ? "camera" : "file", 16)}</span>
              <span class="list-row-main"><span class="list-title">${esc(a.name)}</span><span class="list-sub">${fmtTamano(a.size)}</span></span>
            </div>`
          )
          .join("")}
      </div>`,
    acciones: `<button class="btn" data-cancelar>Cancelar</button><button class="btn btn-primary" data-guardar>${ik("upload", 14)} Guardar con huella</button>`,
    ancho: 560,
  });

  m.querySelector("[data-cancelar]").onclick = cerrarModal;
  const boton = m.querySelector("[data-guardar]");
  boton.onclick = async () => {
    const salvaguarda = m.querySelector("#ev-salvaguarda").value;
    const descripcion = m.querySelector("#ev-descripcion").value.trim();
    const vence = m.querySelector("#ev-vence").value || null;
    if (!descripcion) {
      toast("Escribe qué demuestra el archivo.", "error");
      return;
    }
    boton.disabled = true;
    const original = boton.innerHTML;
    boton.innerHTML = `${ik("clock", 14)} Calculando huella…`;
    let hechas = 0;
    try {
      for (const archivo of lista) {
        const hash = await sha256(archivo);
        await agregarEvidencia({ salvaguarda, archivo, sha256: hash, descripcion, vence });
        hechas++;
      }
      cerrarModal();
      toast(`${hechas} evidencia${hechas > 1 ? "s" : ""} guardada${hechas > 1 ? "s" : ""} con SHA-256`, "success");
      filtroSalvaguarda = "";
      render();
    } catch (error) {
      boton.disabled = false;
      boton.innerHTML = original;
      toast(`No se pudo guardar: ${error?.message || "error desconocido"}`, "error");
    }
  };
}

function fila(e) {
  const v = vencimiento(e);
  const esImagen = String(e.mime || "").startsWith("image/");
  return `<div class="list-row">
    <span style="color:var(--accent);flex:0 0 auto">${ik(esImagen ? "camera" : "file", 18)}</span>
    <div class="list-row-main">
      <div class="list-title" style="display:flex;gap:7px;align-items:center;flex-wrap:wrap">
        ${esc(e.nombre)}
        <span class="badge badge-blue">${esc(e.salvaguarda)}</span>
        <span class="badge badge-${v.clase}">${ik(v.icono, 11)} ${esc(v.texto)}</span>
      </div>
      <div class="list-sub">${esc(e.salvaguarda)} · ${esc(nombreSalvaguarda(e.salvaguarda))}</div>
      ${e.descripcion ? `<div class="small" style="margin-top:4px">${esc(e.descripcion)}</div>` : ""}
      <div class="small muted" style="margin-top:4px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <span>${fmtTamano(e.tamano)}</span>
        <span>${fmtFecha(e.fecha, true)}</span>
        <span class="mono" title="SHA-256 completo: ${esc(e.sha256)}">SHA-256 ${esc(String(e.sha256 || "").slice(0, 16))}…</span>
      </div>
    </div>
    <div style="display:flex;gap:4px;flex:0 0 auto">
      <button class="btn btn-icon btn-ghost" data-descargar="${esc(e.id)}" aria-label="Descargar ${esc(e.nombre)}" title="Descargar">${ik("download", 15)}</button>
      <button class="btn btn-icon btn-ghost" data-borrar="${esc(e.id)}" aria-label="Eliminar ${esc(e.nombre)}" title="Eliminar" style="color:var(--danger-600)">${ik("trash", 15)}</button>
    </div>
  </div>`;
}

const vista = {
  titulo: "Evidencias",
  html({ parametro } = {}) {
    if (parametro) filtroSalvaguarda = parametro;
    const { total, cuenta, evaluadas, conEvidencia, cobertura } = resumen();
    const perfiles = getCatalogo()?.meta?.activos || {};
    const visibles = estado.evidencias.filter(coincide);
    const pendientes = salvaguardasDelNivel().filter(
      (s) => ["cumple", "parcial"].includes(estadoDe(s.id)) && !estado.evidencias.some((e) => e.salvaguarda === s.id)
    );
    const perfil = perfilActual();
    const salvaguardasConEvidencia = [...new Set(estado.evidencias.map((e) => e.salvaguarda))].sort();

    return `
      <div class="page-head">
        <div>
          <h1>Evidencias</h1>
          <p>Pruebas de lo que declaras. Cada archivo queda con huella SHA-256, fecha y vencimiento; se guarda en este navegador, no en la nube.</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-adjuntar>${ik("upload", 14)} Adjuntar archivo</button>
          <button class="btn btn-primary" data-camara>${ik("camera", 14)} Tomar foto</button>
        </div>
      </div>

      <div class="grid grid-4" style="margin-bottom:14px">
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:var(--muted)">${ik("fileCheck", 15)}<span class="micro">Archivos</span></div><div class="kpi-value">${total}</div><div class="kpi-label">${fmtTamano(estado.evidencias.reduce((n, e) => n + (e.tamano || 0), 0))} en total</div></div></div>
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:var(--success-text)">${ik("checkCircle", 15)}<span class="micro">Vigentes</span></div><div class="kpi-value">${cuenta.vigente + cuenta.sin}</div><div class="kpi-label">${cuenta.sin} sin fecha de vencimiento</div></div></div>
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:var(--warning-text)">${ik("clock", 15)}<span class="micro">Por vencer</span></div><div class="kpi-value">${cuenta["por-vencer"]}</div><div class="kpi-label">En los próximos 30 días</div></div></div>
        <div class="card"><div class="kpi"><div class="kpi-row" style="color:var(--danger-text)">${ik("alert", 15)}<span class="micro">Vencidas</span></div><div class="kpi-value">${cuenta.vencida}</div><div class="kpi-label">Necesitan reemplazo</div></div></div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="card-head">
          <h2>Cobertura de evidencia</h2>
          <span class="badge badge-${cobertura >= 70 ? "success" : cobertura >= 40 ? "warning" : "neutral"}">${cobertura}%</span>
        </div>
        <div class="progress lg"><i style="width:${cobertura}%"></i></div>
        <p class="small muted" style="margin-top:8px">${conEvidencia} de ${evaluadas} salvaguardas evaluadas como cumple o parcial tienen al menos un archivo. La cobertura no cambia el puntaje: cambia la confianza del informe.</p>
        ${perfil ? `<p class="small muted" style="margin-top:4px">En ${esc(perfil.nombre.toLowerCase())} suele pedirse evidencia con fecha visible y responsable identificable.</p>` : ""}
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="dropzone" id="dropzone" tabindex="0" role="button">
          <div style="color:var(--accent)">${ik("upload", 24)}</div>
          <div style="margin-top:6px"><b>Arrastra aquí los archivos</b></div>
          <div class="small muted">o usa los botones de arriba. Imágenes, PDF, ofimática o texto. Máximo 25 MB por archivo.</div>
        </div>
        <input type="file" id="file-evidencia" multiple hidden>
        <input type="file" id="file-camara" accept="image/*" capture="environment" hidden>
        <div class="small muted" style="margin-top:8px">${ik("info", 12)} Las evidencias no se incluyen en el JSON de respaldo salvo los metadatos; los archivos viven en IndexedDB.</div>
      </div>

      ${
        pendientes.length
          ? `<div class="card" style="margin-bottom:14px">
              <div class="card-head">
                <h2>Declaradas sin evidencia</h2>
                <span class="badge badge-warning">${pendientes.length}</span>
              </div>
              <p class="small muted" style="margin-bottom:10px">Estas salvaguardas están como cumple o parcial, pero no tienen archivo. Mientras siga así, el informe las trata como declaración no verificada.</p>
              <div class="list">
                ${pendientes
                  .slice(0, 8)
                  .map(
                    (s) => `<div class="list-row">
                      <b class="mono" style="width:34px">${s.id}</b>
                      <div class="list-row-main"><div class="list-title">${esc(s.titulo)}</div><div class="list-sub">${badgeEstado(estadoDe(s.id))} · ${esc(etiquetaActivo(s.activo))}</div></div>
                      <button class="btn btn-sm" data-adjuntar-a="${esc(s.id)}">${ik("camera", 13)} Adjuntar</button>
                    </div>`
                  )
                  .join("")}
              </div>
              ${pendientes.length > 8 ? `<p class="small muted" style="margin-top:8px">y ${pendientes.length - 8} más…</p>` : ""}
            </div>`
          : ""
      }

      <div class="card" style="margin-bottom:14px">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <div class="search" style="flex:1;min-width:220px">
            ${ik("search", 16)}
            <input class="input" id="q-evidencia" type="search" placeholder="Buscar por archivo, descripción o salvaguarda" value="${esc(busqueda)}" aria-label="Buscar evidencia">
          </div>
          <select class="select" id="f-salvaguarda" aria-label="Filtrar por salvaguarda" style="width:auto;min-width:220px">
            <option value="">Todas las salvaguardas</option>
            ${salvaguardasConEvidencia
              .map(
                (id) =>
                  `<option value="${esc(id)}" ${filtroSalvaguarda === id ? "selected" : ""}>${esc(id)} · ${esc(nombreSalvaguarda(id))}</option>`
              )
              .join("")}
          </select>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
          ${[
            ["todos", "Todas"],
            ["vigente", "Vigentes"],
            ["sin", "Sin vencimiento"],
            ["por-vencer", "Por vencer"],
            ["vencida", "Vencidas"],
          ]
            .map(([v, t]) => `<button class="chip" data-fvence="${v}" aria-pressed="${filtroVence === v}">${t}</button>`)
            .join("")}
          ${
            filtroSalvaguarda
              ? `<button class="chip" data-limpiar>${ik("x", 12)} Quitar filtro ${esc(filtroSalvaguarda)}</button>`
              : ""
          }
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <h2>Archivos guardados</h2>
          <span class="badge">${visibles.length} visibles</span>
        </div>
        ${
          visibles.length
            ? `<div class="list">${visibles.map(fila).join("")}</div>`
            : vacio({
                icono: "camera",
                titulo: filtroSalvaguarda || busqueda || filtroVence !== "todos" ? "Ningún archivo coincide" : "Aún no hay evidencias",
                texto:
                  filtroSalvaguarda || busqueda || filtroVence !== "todos"
                    ? "Cambia el filtro o la búsqueda para ver otros archivos."
                    : "Adjunta una captura, un PDF firmado o una foto del equipo. Sin evidencia, el informe marca las respuestas como declaradas.",
                accion: `<button class="btn btn-primary" data-adjuntar>${ik("upload", 14)} Adjuntar la primera</button>`,
              })
        }
      </div>

      <div class="no-print small muted" style="margin-top:10px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span>${estado.evidencias.length} archivo${estado.evidencias.length === 1 ? "" : "s"} · almacenamiento local del navegador</span>
        <span>${Object.keys(perfiles).length} tipos de activo en el catálogo</span>
      </div>`;
  },
  montar(raiz) {
    const entrada = raiz.querySelector("#file-evidencia");
    const camara = raiz.querySelector("#file-camara");
    const zona = raiz.querySelector("#dropzone");

    const adjuntar = (archivos, inicial = "") => abrirCarga(archivos, inicial);

    raiz.querySelectorAll("[data-adjuntar]").forEach((b) => {
      b.onclick = () => entrada.click();
    });
    raiz.querySelector("[data-camara]")?.addEventListener("click", () => camara.click());
    raiz.querySelectorAll("[data-adjuntar-a]").forEach((b) => {
      b.onclick = () => {
        entrada.dataset.salvaguarda = b.dataset.adjuntarA;
        entrada.click();
      };
    });

    entrada?.addEventListener("change", () => {
      const inicial = entrada.dataset.salvaguarda || "";
      delete entrada.dataset.salvaguarda;
      if (entrada.files?.length) adjuntar(entrada.files, inicial);
      entrada.value = "";
    });
    camara?.addEventListener("change", () => {
      if (camara.files?.length) adjuntar(camara.files);
      camara.value = "";
    });

    if (zona) {
      zona.addEventListener("click", () => entrada.click());
      zona.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          entrada.click();
        }
      });
      for (const tipo of ["dragenter", "dragover"]) {
        zona.addEventListener(tipo, (e) => {
          e.preventDefault();
          zona.classList.add("drag");
        });
      }
      for (const tipo of ["dragleave", "drop"]) {
        zona.addEventListener(tipo, (e) => {
          e.preventDefault();
          zona.classList.remove("drag");
        });
      }
      zona.addEventListener("drop", (e) => {
        if (e.dataTransfer?.files?.length) adjuntar(e.dataTransfer.files);
      });
    }

    const campo = raiz.querySelector("#q-evidencia");
    let t = null;
    campo?.addEventListener("input", () => {
      busqueda = campo.value;
      clearTimeout(t);
      t = setTimeout(() => {
        const pos = campo.selectionStart;
        render();
        const nueva = document.getElementById("q-evidencia");
        nueva?.focus();
        nueva?.setSelectionRange(pos, pos);
      }, 160);
    });

    raiz.querySelector("#f-salvaguarda")?.addEventListener("change", (e) => {
      filtroSalvaguarda = e.target.value;
      render();
    });
    raiz.querySelectorAll("[data-fvence]").forEach((b) => {
      b.onclick = () => {
        filtroVence = b.dataset.fvence;
        render();
      };
    });
    raiz.querySelector("[data-limpiar]")?.addEventListener("click", () => {
      filtroSalvaguarda = "";
      render();
    });

    raiz.querySelectorAll("[data-descargar]").forEach((b) => {
      b.onclick = async () => {
        const meta = estado.evidencias.find((e) => e.id === b.dataset.descargar);
        if (!meta) return;
        const blob = await leerBlob(meta.blobKey);
        if (!blob) {
          toast("El archivo ya no está en este navegador. Solo quedan los metadatos.", "error");
          return;
        }
        descargar(meta.nombre, blob, meta.mime || "application/octet-stream");
      };
    });

    raiz.querySelectorAll("[data-borrar]").forEach((b) => {
      b.onclick = async () => {
        const meta = estado.evidencias.find((e) => e.id === b.dataset.borrar);
        if (!meta) return;
        const ok = await confirmar({
          titulo: "Eliminar evidencia",
          texto: `Se borrará «${meta.nombre}» de ${meta.salvaguarda} y su huella SHA-256. Esta acción no se puede deshacer.`,
          confirmar: "Eliminar",
          peligro: true,
        });
        if (!ok) return;
        await eliminarEvidencia(meta.id);
        toast("Evidencia eliminada");
        render();
      };
    });
  },
};

export default vista;
