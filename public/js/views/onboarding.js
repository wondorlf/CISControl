import { estado, guardar } from "../store.js";
import { getCatalogo, getSectores } from "../api.js";
import { icon } from "../icons.js";
import { esc, ik, toast } from "../ui.js";
import { importarRespaldo } from "../respaldo.js";
import { navegar, render } from "../bus.js";

const NATURALEZA = [
  ["publica", "Sector público", "Entidades territoriales, dependencias y servicios públicos."],
  ["privada", "Sector privado", "Empresas, comercio, industria, finanzas y tecnología."],
  ["mixta", "Mixta o especializada", "Salud, educación, ISP y organizaciones con operación sensible."],
];

const IG = [
  {
    n: 1,
    titulo: "Higiene esencial",
    texto: "Inventario, cuentas, copias de seguridad y actualizaciones. Es la base que toda organización debería tener y el punto de partida obligatorio.",
    perfil: "Organizaciones pequeñas o con recursos limitados que necesitan reducir el riesgo más común.",
  },
  {
    n: 2,
    titulo: "Protección intermedia",
    texto: "Suma monitoreo, gestión de vulnerabilidades, configuración segura y control de proveedores. Es el nivel habitual para entidades reguladas o con datos sensibles.",
    perfil: "Entidades públicas, salud, educación, industria y empresas con clientes o datos personales.",
  },
  {
    n: 3,
    titulo: "Protección avanzada",
    texto: "Añade cifrado, respuesta ante incidentes, pruebas de penetración y vigilancia continua. Exige equipo y presupuesto dedicados.",
    perfil: "Sector financiero, infraestructura crítica, defensa y organizaciones de alto valor para un atacante.",
  },
];

let paso = 1;
let nombre = "";
let sectorId = "";
let ig = null;
let igManual = false;

const perfiles = () => getSectores()?.perfiles || [];
const perfilSel = () => perfiles().find((p) => p.id === sectorId) || null;

function preparar() {
  if (!nombre) nombre = estado.org?.nombre || "";
  if (!sectorId) sectorId = estado.org?.sector || "";
  if (!ig) ig = Number(perfilSel()?.igSugerido || estado.auditoria.targetIG || 1);
}

function stepper() {
  return `<div class="stepper" aria-label="Paso ${paso} de 3">
    ${[1, 2, 3].map((n) => `<i class="${n < paso ? "done" : n === paso ? "done" : ""}" title="Paso ${n}"></i>`).join("")}
  </div>`;
}

function nav({ atras = true, siguiente, texto = "Continuar" }) {
  return `<div style="display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:16px;flex-wrap:wrap">
    <div>${atras ? `<button class="btn" data-atras>${ik("arrowLeft", 14)} Atrás</button>` : `<span></span>`}</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      ${siguiente === false ? "" : `<span class="small muted">Paso ${paso} de 3</span>`}
      <button class="btn btn-primary" data-siguiente ${siguiente === false ? "disabled" : ""}>${icon("arrowRight", 14)} ${esc(texto)}</button>
    </div>
  </div>`;
}

function pasoEntidad() {
  const grupos = NATURALEZA.map(([clave, titulo, nota]) => {
    const lista = perfiles().filter((p) => p.naturaleza === clave);
    if (!lista.length) return "";
    return `<div style="margin-top:14px">
      <div class="micro">${esc(titulo)}</div>
      <p class="small muted" style="margin:2px 0 8px">${esc(nota)}</p>
      <div class="guide-options">
        ${lista
          .map((p) => {
            const activo = p.id === sectorId;
            return `<button class="guide-opt" data-sector="${esc(p.id)}" aria-pressed="${activo}"
              style="${activo ? "border-color:var(--accent);background:var(--accent-soft);" : ""}">
              <b>${ik(activo ? "checkCircle" : "circle", 14)} ${esc(p.nombre)} ${p.igSugerido ? `<span class="badge badge-blue">IG${p.igSugerido}</span>` : ""}</b>
              <span>${esc(p.descripcion)}</span>
            </button>`;
          })
          .join("")}
      </div>
    </div>`;
  }).join("");

  const p = perfilSel();
  return `
    <div class="page-head">
      <div>
        <h1>Configura tu entidad</h1>
        <p>CISBiblia no es neutral: el perfil define qué priorizar, qué ejemplos verás y qué normativa se cita. Puedes cambiarlo después en Ajustes.</p>
      </div>
    </div>
    ${stepper()}
    <div class="card" style="margin-bottom:14px">
      <div class="field">
        <label for="ob-nombre">Nombre de la entidad</label>
        <input class="input" id="ob-nombre" maxlength="120" value="${esc(nombre)}" placeholder="Ejemplo: Alcaldía de Sibaté" autocomplete="organization">
        <span class="small muted">Aparece en la cabecera y en todos los informes.</span>
      </div>
      ${grupos}
    </div>
    <div class="card" style="margin-bottom:14px">
      <div class="card-head"><h2>¿Ya tienes un avance?</h2></div>
      <p class="small muted" style="margin-bottom:10px">Si exportaste el respaldo JSON en otro equipo, impórtalo aquí y sigue donde quedaste. También sirve para recuperar la auditoría después de limpiar los datos del navegador.</p>
      <button class="btn" data-importar type="button">${ik("upload", 14)} Importar respaldo JSON</button>
      <input type="file" id="file-importar-onb" accept="application/json,.json" hidden>
    </div>
    ${
      p
        ? `<div class="card" style="margin-bottom:14px">
            <div class="card-head"><h2>${esc(p.nombre)}</h2><span class="badge badge-blue">IG${p.igSugerido} recomendado</span></div>
            <p class="note">${esc(p.enfoque)}</p>
            ${p.riesgos?.length ? `<div class="micro" style="margin-top:12px">Lo que más duele en este perfil</div><ul class="steps" style="margin-top:4px">${p.riesgos.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
            ${p.normativa?.length ? `<div class="small muted" style="margin-top:10px">Normativa citada: ${p.normativa.map((x) => esc(x)).join(" · ")}</div>` : ""}
          </div>`
        : ""
    }
    <div class="card">${nav({ atras: false, siguiente: Boolean(nombre.trim().length >= 2 && p), texto: "Elegir nivel" })}</div>`;
}

function pasoNivel() {
  const conteos = getCatalogo()?.meta?.conteos || { ig1: 56, ig2: 130, ig3: 153 };
  const recomendado = Number(perfilSel()?.igSugerido || 1);
  const total = (n) => (n === 1 ? conteos.ig1 : n === 2 ? conteos.ig2 : conteos.ig3);

  return `
    <div class="page-head">
      <div>
        <h1>Elige el nivel meta</h1>
        <p>El nivel define cuántas salvaguardas entran al cálculo. Se puede subir después; bajar no borra lo evaluado.</p>
      </div>
    </div>
    ${stepper()}
    <div class="card" style="margin-bottom:14px">
      <div class="alert alert-info">${ik("sparkles", 15)}
        <div class="small">Para <b>${esc(perfilSel()?.nombre || "tu entidad")}</b> se recomienda <b>IG${recomendado}</b>. Puedes empezar por IG1 aunque elijas otro nivel; volver a IG1 siempre es posible.</div>
      </div>
      <div class="guide-options" style="grid-template-columns:minmax(0,1fr)">
        ${IG.map((nivel) => {
          const activo = ig === nivel.n;
          return `<button class="guide-opt" data-ig="${nivel.n}" aria-pressed="${activo}"
            style="${activo ? "border-color:var(--accent);background:var(--accent-soft);" : ""}">
            <b>${ik(activo ? "checkCircle" : "circle", 15)} IG${nivel.n} · ${esc(nivel.titulo)}
              ${nivel.n === recomendado ? `<span class="badge badge-blue">Recomendado para tu perfil</span>` : ""}
              <span class="badge">${total(nivel.n)} salvaguardas</span>
            </b>
            <span>${esc(nivel.texto)}</span>
            <span style="font-size:11.5px">${esc(nivel.perfil)}</span>
          </button>`;
        }).join("")}
      </div>
    </div>
    <div class="card">${nav({ texto: "Revisar y empezar" })}</div>`;
}

function pasoResumen() {
  const p = perfilSel();
  const conteos = getCatalogo()?.meta?.conteos || { ig1: 56, ig2: 130, ig3: 153 };
  const cantidad = ig === 1 ? conteos.ig1 : ig === 2 ? conteos.ig2 : conteos.ig3;
  const recomendado = Number(p?.igSugerido || 1);
  return `
    <div class="page-head">
      <div>
        <h1>Todo listo</h1>
        <p>Revisa el resumen. Al empezar se crea la auditoría local y la guía te llevará por las salvaguardas en orden de impacto.</p>
      </div>
    </div>
    ${stepper()}
    <div class="grid grid-main">
      <div class="card">
        <div class="card-head"><h2>Resumen de la configuración</h2><span class="badge badge-blue">IG${ig}</span></div>
        <div class="list">
          <div class="list-row">
            <span style="color:var(--accent)">${ik("building", 17)}</span>
            <div class="list-row-main"><div class="list-title">Entidad</div><div class="list-sub">${esc(nombre)}</div></div>
          </div>
          <div class="list-row">
            <span style="color:var(--accent)">${ik("users", 17)}</span>
            <div class="list-row-main"><div class="list-title">Perfil sectorial</div><div class="list-sub">${esc(p?.nombre || "Sin perfil")}</div></div>
          </div>
          <div class="list-row">
            <span style="color:var(--accent)">${ik("target", 17)}</span>
            <div class="list-row-main"><div class="list-title">Nivel meta</div><div class="list-sub">IG${ig} · ${cantidad} salvaguardas acumuladas · recomendado IG${recomendado}</div></div>
          </div>
          <div class="list-row">
            <span style="color:var(--accent)">${ik("database", 17)}</span>
            <div class="list-row-main"><div class="list-title">Dónde se guarda</div><div class="list-sub">En este navegador. Nada se envía a un servidor.</div></div>
          </div>
        </div>
        ${
          ig < recomendado
            ? `<div class="alert alert-warning" style="margin-top:12px">${ik("alert", 15)}
                <div class="small">Elegiste IG${ig} y el perfil sugiere IG${recomendado}. Es válido, pero el informe no cubrirá lo que este sector suele exigir. Podrás subir el nivel en Ajustes.</div>
              </div>`
            : ""
        }
      </div>
      <div style="display:flex;flex-direction:column;gap:14px">
        <div class="card">
          <div class="micro">Enfoque que seguirá la app</div>
          <p class="note" style="margin-top:6px">${esc(p?.enfoque || "")}</p>
        </div>
        <div class="card">
          <div class="micro">Qué pasa al empezar</div>
          <ul class="steps" style="margin-top:8px">
            <li>Se abre la guía en la salvaguarda de mayor prioridad.</li>
            <li>Cada respuesta recalcula puntaje y veredicto al instante.</li>
            <li>Puedes adjuntar evidencia con huella SHA-256.</li>
            <li>Al cerrar, se guarda un informe imprimible y un respaldo JSON.</li>
          </ul>
        </div>
      </div>
    </div>
    <div class="card" style="margin-top:14px">
      <div style="display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap">
        <button class="btn" data-atras>${ik("arrowLeft", 14)} Atrás</button>
        <button class="btn btn-primary" data-empezar>${ik("compass", 14)} Crear auditoría y empezar</button>
      </div>
    </div>`;
}

const vista = {
  titulo: "Configuración inicial",
  html() {
    preparar();
    if (paso === 1) return pasoEntidad();
    if (paso === 2) return pasoNivel();
    return pasoResumen();
  },
  montar(raiz) {
    raiz.querySelector("[data-importar]")?.addEventListener("click", () => {
      raiz.querySelector("#file-importar-onb")?.click();
    });
    raiz.querySelector("#file-importar-onb")?.addEventListener("change", async (e) => {
      const archivo = e.target.files?.[0];
      e.target.value = "";
      await importarRespaldo(archivo);
    });

    raiz.querySelector("#ob-nombre")?.addEventListener("input", (e) => {
      nombre = e.target.value;
      const boton = raiz.querySelector("[data-siguiente]");
      if (boton) boton.disabled = !(nombre.trim().length >= 2 && perfilSel());
    });

    raiz.querySelectorAll("[data-sector]").forEach((b) => {
      b.onclick = () => {
        sectorId = b.dataset.sector;
        if (!igManual) ig = Number(perfilSel()?.igSugerido || 1);
        const campo = raiz.querySelector("#ob-nombre");
        if (campo) nombre = campo.value;
        render();
      };
    });

    raiz.querySelectorAll("[data-ig]").forEach((b) => {
      b.onclick = () => {
        ig = Number(b.dataset.ig);
        igManual = true;
        render();
      };
    });

    raiz.querySelector("[data-siguiente]")?.addEventListener("click", () => {
      if (paso === 1) {
        if (nombre.trim().length < 2) return toast("Escribe el nombre de la entidad.", "error");
        if (!perfilSel()) return toast("Elige un perfil sectorial.", "error");
        paso = 2;
        render();
        return;
      }
      if (paso === 2) {
        paso = 3;
        render();
      }
    });

    raiz.querySelector("[data-atras]")?.addEventListener("click", () => {
      if (paso > 1) {
        paso--;
        render();
      }
    });

    raiz.querySelector("[data-empezar]")?.addEventListener("click", async () => {
      const p = perfilSel();
      if (!p || !nombre.trim()) return toast("Falta el nombre o el perfil.", "error");
      estado.org = {
        nombre: nombre.trim(),
        sector: p.id,
        creado: new Date().toISOString(),
      };
      estado.auditoria.targetIG = ig || p.igSugerido || 1;
      await guardar(true);
      toast(`Auditoría creada para ${nombre.trim()}`, "success");
      navegar("inicio");
    });
  },
};

export default vista;
