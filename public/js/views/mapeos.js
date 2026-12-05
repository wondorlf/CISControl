import { getCatalogo, getMapeos } from "../api.js";
import { icon } from "../icons.js";
import { esc, norm, ik, vacio, toast } from "../ui.js";
import { render } from "../bus.js";

let busqueda = "";
let marco = "todos";

const MARCOS = [
  ["iso27001", "ISO 27001", "scale"],
  ["nistcsf", "NIST CSF 2.0", "target"],
  ["ley1581", "Ley 1581", "shield"],
];

const CLAVES = { iso27001: "iso", nistcsf: "nist", ley1581: "ley" };

function coincide(control, mapa) {
  if (!busqueda.trim()) return true;
  const textos = [String(control.id), control.titulo, control.descripcion, mapa?.nota || ""];
  for (const clave of ["iso", "nist", "ley"]) {
    for (const r of mapa?.[clave] || []) textos.push(r.ref, r.titulo);
  }
  return norm(textos.join(" ")).includes(norm(busqueda));
}

function totalRefs(mapa) {
  return ["iso", "nist", "ley"].reduce((n, clave) => n + (mapa?.[clave]?.length || 0), 0);
}

function columna([id, nombre, icono], mapa) {
  const refs = mapa?.[CLAVES[id]] || [];
  if (!refs.length) return "";
  return `<div data-columna="${id}">
    <div class="micro" style="display:flex;align-items:center;gap:6px;color:var(--accent)">${icon(icono, 13)} ${esc(nombre)}</div>
    <ul class="steps" style="margin-top:6px">
      ${refs
        .map(
          (r) => `<li><b class="mono">${esc(r.ref)}</b> <span class="small muted">${esc(r.titulo)}</span></li>`
        )
        .join("")}
    </ul>
  </div>`;
}

const vista = {
  titulo: "Mapeos normativos",
  html() {
    const datos = getMapeos();
    if (!datos) {
      return `<div class="card">${ik("cloudOff", 18)}
        <div class="small" style="margin-top:6px"><b>Los mapeos no están disponibles en este equipo.</b>
        Abre la app una vez con conexión para descargarlos; después quedan en la caché local y funcionan sin red.</div>
      </div>`;
    }

    const catalogo = getCatalogo();
    const filas = (catalogo?.controles || [])
      .map((c) => ({ control: c, mapa: datos.controles?.[String(c.id)] || null }))
      .filter((f) => f.mapa && coincide(f.control, f.mapa));

    const visibles = marco === "todos" ? MARCOS : MARCOS.filter(([id]) => id === marco);
    const refsTotales = (catalogo?.controles || []).reduce(
      (n, c) => n + totalRefs(datos.controles?.[String(c.id)]),
      0
    );

    return `
      <div class="page-head">
        <div>
          <h1>Mapeos normativos</h1>
          <p>Cómo se conecta cada control de CIS Controls v8.1 con ISO/IEC 27001:2022, NIST CSF 2.0 y la Ley 1581 de 2012. Sirve para conversar con auditoría, no para sustituirla.</p>
        </div>
        <div class="page-actions">
          <span class="badge badge-neutral">${ik("network", 12)} ${refsTotales} referencias · ${filas.length} de ${catalogo?.controles?.length || 0} controles</span>
        </div>
      </div>

      <div class="alert alert-info" style="margin-bottom:14px">${ik("info", 15)}
        <div class="small"><b>Correspondencia orientativa.</b> ${esc(datos.meta?.aviso || "")}</div>
      </div>

      <div class="card" style="margin-bottom:14px">
        <div class="search">
          ${ik("search", 16)}
          <input class="input" id="q-mapeos" type="search" placeholder="Buscar por control o referencia, por ejemplo ISO A.8.13" value="${esc(busqueda)}" aria-label="Buscar en los mapeos">
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px" role="group" aria-label="Filtrar por marco">
          <button class="chip" data-marco="todos" aria-pressed="${marco === "todos"}">Todos los marcos</button>
          ${MARCOS.map(
            ([id, nombre]) => `<button class="chip" data-marco="${id}" aria-pressed="${marco === id}">${esc(nombre)}</button>`
          ).join("")}
        </div>
      </div>

      ${
        filas.length
          ? filas
              .map(({ control, mapa }) => {
                const columnas = visibles.map((m) => columna(m, mapa)).filter(Boolean);
                return `<div class="card" data-control="${control.id}" style="margin-bottom:12px">
                  <div class="card-head">
                    <span class="badge badge-blue">Control ${control.id}</span>
                    <h2>${esc(control.titulo)}</h2>
                    <span class="badge" title="Referencias normativas de este control">${totalRefs(mapa)} referencias</span>
                  </div>
                  <p class="small muted" style="margin:0">${esc(control.descripcion)}</p>
                  <div class="grid grid-3" style="margin-top:14px">
                    ${columnas.join("")}
                  </div>
                  ${
                    mapa.nota
                      ? `<p class="quote" style="margin-top:14px"><b>Cómo se conecta:</b> ${esc(mapa.nota)}</p>`
                      : ""
                  }
                </div>`;
              })
              .join("")
          : vacio({
              icono: "search",
              titulo: "Sin coincidencias",
              texto: "Prueba otra referencia, el número del control o quita el filtro de marco.",
              accion: `<button class="btn" data-limpiar>${ik("refresh", 14)} Limpiar búsqueda</button>`,
            })
      }

      <div class="card small muted" style="margin-top:14px">
        <div class="micro" style="margin-bottom:8px">Marcos citados</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${(datos.meta?.marcos || [])
            .map(
              (m) => `<span><b>${esc(m.nombre)}</b> · ${esc(m.detalle || "")}
                <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer" style="margin-left:6px;text-decoration:underline;text-underline-offset:2px">${ik("external", 12)} Fuente oficial</a></span>`
            )
            .join("")}
        </div>
        <p style="margin-top:10px" class="small muted">Las citas de la Ley 1581 corresponden a sus artículos y literales. Las de ISO 27001, a los controles del Anexo A. Las de NIST CSF 2.0, a subcategorías del Core. La numeración de NIST conserva los saltos originales de la versión 2.0.</p>
      </div>`;
  },
  montar(raiz) {
    const entrada = raiz.querySelector("#q-mapeos");
    let t = null;
    entrada?.addEventListener("input", () => {
      busqueda = entrada.value;
      clearTimeout(t);
      t = setTimeout(() => {
        const pos = entrada.selectionStart;
        render();
        const nueva = document.getElementById("q-mapeos");
        nueva?.focus();
        nueva?.setSelectionRange(pos, pos);
      }, 160);
    });

    raiz.querySelectorAll("[data-marco]").forEach((b) => {
      b.onclick = () => {
        marco = b.dataset.marco;
        render();
      };
    });

    raiz.querySelector("[data-limpiar]")?.addEventListener("click", () => {
      busqueda = "";
      marco = "todos";
      render();
      toast("Filtros limpiados");
    });
  },
};

export default vista;
