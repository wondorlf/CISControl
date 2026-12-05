// Validación de datos de CISBiblia. Se usa desde scripts/validate-catalog.mjs
// y desde las pruebas. No depende de red ni de IndexedDB.

export const CONTEOS_ESPERADOS = { ig1: 56, ig2: 130, ig3: 153 };
export const NATURALEZAS = ["publica", "privada", "mixta"];

const esTexto = (v) => typeof v === "string" && v.trim().length > 0;
const idValido = (id) => /^(?:[1-9]|1[0-8])\.(?:[1-9]|1[0-9])$/.test(String(id));

const REF_ISO = /^A\.(?:5|6|7|8)\.[0-9]{1,2}$/;
const REF_NIST = /^(?:GV|ID|PR|DE|RS|RC)\.[A-Z]{2}-[0-9]{2}$/;
const REF_LEY = /^Art\. [0-9]{1,2}(?: [a-z])?$/;

export function validarDatos({ catalogo, contenido, contenidoIG2, contenidoIG3, auditoria, sectores, glosario, palabrasClave, source, mapeos } = {}) {
  const errores = [];
  const avisos = [];
  const error = (mensaje) => errores.push(mensaje);
  const aviso = (mensaje) => avisos.push(mensaje);

  if (!catalogo) {
    error("Falta el catálogo");
    return { errores, avisos, resumen: {} };
  }

  const { meta, controles, salvaguardas } = catalogo;
  if (!Array.isArray(controles) || !Array.isArray(salvaguardas)) {
    error("El catálogo debe traer arrays controles y salvaguardas");
    return { errores, avisos, resumen: {} };
  }

  // Controles
  if (controles.length !== 18) error(`Se esperaban 18 controles y hay ${controles.length}`);
  const idsControl = new Set();
  for (const c of controles) {
    if (!Number.isInteger(c.id) || c.id < 1 || c.id > 18) error(`Control con id inválido: ${c.id}`);
    if (idsControl.has(c.id)) error(`Control duplicado: ${c.id}`);
    idsControl.add(c.id);
    if (!esTexto(c.titulo)) error(`Control ${c.id} sin título`);
    if (!esTexto(c.descripcion)) error(`Control ${c.id} sin descripción`);
    if (!Array.isArray(c.activos) || !c.activos.length) error(`Control ${c.id} sin tipos de activo`);
  }

  // Salvaguardas
  if (salvaguardas.length !== 153) error(`Se esperaban 153 salvaguardas y hay ${salvaguardas.length}`);
  const ids = new Set();
  const activos = Object.keys(meta?.activos || {});
  const porControl = new Map();
  const distribucion = { ig1: 0, ig2: 0, ig3: 0 };
  for (const s of salvaguardas) {
    if (!idValido(s.id)) error(`Identificador inválido: ${s.id}`);
    if (ids.has(s.id)) error(`Salvaguarda duplicada: ${s.id}`);
    ids.add(s.id);
    if (!idsControl.has(s.control)) error(`${s.id}: control ${s.control} no existe`);
    if (Number(String(s.id).split(".")[0]) !== s.control) error(`${s.id}: el control no coincide con el prefijo`);
    if (![1, 2, 3].includes(s.ig)) error(`${s.id}: IG inválido (${s.ig})`);
    if (!activos.includes(s.activo)) error(`${s.id}: tipo de activo desconocido (${s.activo})`);
    if (!esTexto(s.titulo)) error(`${s.id}: sin título propio`);
    if (!esTexto(s.tituloFuente)) error(`${s.id}: sin título de referencia`);
    porControl.set(s.control, (porControl.get(s.control) || 0) + 1);
    if (s.ig === 1) distribucion.ig1++;
    if (s.ig <= 2) distribucion.ig2++;
    distribucion.ig3++;
  }
  for (const c of controles) {
    if (!porControl.get(c.id)) error(`El control ${c.id} no tiene salvaguardas`);
  }
  for (const [clave, esperado] of Object.entries(CONTEOS_ESPERADOS)) {
    if (distribucion[clave] !== esperado) error(`Distribución ${clave}: ${distribucion[clave]} (esperado ${esperado})`);
    if (meta?.conteos?.[clave] !== esperado) error(`meta.conteos.${clave} no coincide con ${esperado}`);
  }

  // Contenido propio de IG1
  if (!contenido || typeof contenido !== "object") {
    error("Falta data/contenido/ig1.json");
  } else {
    const ig1 = new Set(salvaguardas.filter((s) => s.ig === 1).map((s) => s.id));
    const claves = Object.keys(contenido);
    for (const id of ig1) if (!contenido[id]) error(`Falta la ficha de contenido ${id}`);
    for (const id of claves) {
      if (!ids.has(id)) error(`Ficha de contenido para una salvaguarda inexistente: ${id}`);
      else if (!ig1.has(id)) error(`Ficha de contenido fuera de IG1: ${id}`);
      const g = contenido[id];
      for (const campo of ["que", "ejemplo", "evidencia", "error", "esfuerzo"]) {
        if (!esTexto(g?.[campo])) error(`${id}: ficha sin «${campo}»`);
      }
      if (!Array.isArray(g?.pasos) || g.pasos.length < 2) error(`${id}: ficha sin pasos suficientes`);
      if (!Number.isInteger(g?.impacto) || g.impacto < 1 || g.impacto > 5) error(`${id}: impacto inválido`);
    }
    if (claves.length !== ig1.size) aviso(`Fichas IG1: ${claves.length} de ${ig1.size}`);
  }

  // Contenido propio de IG2
  if (!contenidoIG2 || typeof contenidoIG2 !== "object") {
    error("Falta data/contenido/ig2.json");
  } else {
    const ig2 = new Set(salvaguardas.filter((s) => s.ig === 2).map((s) => s.id));
    const claves = Object.keys(contenidoIG2);
    for (const id of ig2) if (!contenidoIG2[id]) error(`Falta la ficha de contenido IG2 ${id}`);
    for (const id of claves) {
      if (!ids.has(id)) error(`Ficha IG2 para una salvaguarda inexistente: ${id}`);
      else if (!ig2.has(id)) error(`Ficha IG2 fuera de IG2: ${id}`);
      const g = contenidoIG2[id];
      for (const campo of ["que", "ejemplo", "evidencia", "error", "esfuerzo"]) {
        if (!esTexto(g?.[campo])) error(`${id}: ficha IG2 sin «${campo}»`);
      }
      if (!Array.isArray(g?.pasos) || g.pasos.length < 2) error(`${id}: ficha IG2 sin pasos suficientes`);
      if (!Number.isInteger(g?.impacto) || g.impacto < 1 || g.impacto > 5) error(`${id}: impacto IG2 inválido`);
    }
    if (claves.length !== ig2.size) aviso(`Fichas IG2: ${claves.length} de ${ig2.size}`);
  }

  // Contenido propio de IG3
  if (!contenidoIG3 || typeof contenidoIG3 !== "object") {
    error("Falta data/contenido/ig3.json");
  } else {
    const ig3 = new Set(salvaguardas.filter((s) => s.ig === 3).map((s) => s.id));
    const claves = Object.keys(contenidoIG3);
    for (const id of ig3) if (!contenidoIG3[id]) error(`Falta la ficha de contenido IG3 ${id}`);
    for (const id of claves) {
      if (!ids.has(id)) error(`Ficha IG3 para una salvaguarda inexistente: ${id}`);
      else if (!ig3.has(id)) error(`Ficha IG3 fuera de IG3: ${id}`);
      const g = contenidoIG3[id];
      for (const campo of ["que", "ejemplo", "evidencia", "error", "esfuerzo"]) {
        if (!esTexto(g?.[campo])) error(`${id}: ficha IG3 sin «${campo}»`);
      }
      if (!Array.isArray(g?.pasos) || g.pasos.length < 2) error(`${id}: ficha IG3 sin pasos suficientes`);
      if (!Number.isInteger(g?.impacto) || g.impacto < 1 || g.impacto > 5) error(`${id}: impacto IG3 inválido`);
    }
    if (claves.length !== ig3.size) aviso(`Fichas IG3: ${claves.length} de ${ig3.size}`);
  }

  // Ficha de auditoría: prueba recomendada y riesgo asociado
  if (!auditoria || typeof auditoria !== "object") {
    error("Falta data/contenido/auditoria.json");
  } else {
    for (const id of ids) {
      const a = auditoria[id];
      if (!a) {
        error(`Falta la ficha de auditoría ${id}`);
        continue;
      }
      for (const campo of ["prueba", "riesgo"]) {
        if (!esTexto(a[campo]) || a[campo].trim().length < 20) {
          error(`${id}: ficha de auditoría sin «${campo}» suficiente`);
        }
      }
    }
    for (const id of Object.keys(auditoria)) {
      if (!ids.has(id)) error(`Ficha de auditoría para una salvaguarda inexistente: ${id}`);
    }
  }

  // Índice de palabras clave (entre 15 y 50)
  const palabras = palabrasClave?.palabras;
  if (!Array.isArray(palabras) || palabras.length < 15 || palabras.length > 50) {
    error(`El índice de palabras clave debe tener entre 15 y 50 términos (hay ${palabras?.length || 0})`);
  } else {
    const vistas = new Set();
    for (const p of palabras) {
      if (!esTexto(p?.termino) || !esTexto(p?.consulta)) {
        error(`Palabra clave incompleta: ${p?.termino || "(sin término)"}`);
        continue;
      }
      if (vistas.has(p.termino)) error(`Palabra clave duplicada: ${p.termino}`);
      vistas.add(p.termino);
    }
  }

  // Perfiles sectoriales
  const perfiles = sectores?.perfiles;
  if (!Array.isArray(perfiles) || !perfiles.length) {
    error("Faltan los perfiles sectoriales");
  } else {
    const idsPerfil = new Set();
    for (const p of perfiles) {
      if (!esTexto(p.id)) error("Perfil sin id");
      if (idsPerfil.has(p.id)) error(`Perfil duplicado: ${p.id}`);
      idsPerfil.add(p.id);
      if (!esTexto(p.nombre)) error(`Perfil ${p.id} sin nombre`);
      if (!NATURALEZAS.includes(p.naturaleza)) error(`Perfil ${p.id}: naturaleza inválida`);
      if (![1, 2, 3].includes(p.igSugerido)) error(`Perfil ${p.id}: igSugerido inválido`);
      if (!esTexto(p.enfoque)) error(`Perfil ${p.id}: sin enfoque`);
      if (!esTexto(p.contexto)) error(`Perfil ${p.id}: sin contexto`);
      if (!Array.isArray(p.riesgos) || !p.riesgos.length) error(`Perfil ${p.id}: sin riesgos`);
      if (!Array.isArray(p.normativa)) error(`Perfil ${p.id}: normativa debe ser un array`);
      if (!p.prioridad || typeof p.prioridad !== "object") {
        error(`Perfil ${p.id}: sin prioridad por control`);
      } else {
        for (const c of controles) {
          const valor = p.prioridad[String(c.id)];
          if (!Number.isInteger(valor) || valor < 1 || valor > 5) {
            error(`Perfil ${p.id}: prioridad del control ${c.id} inválida`);
          }
        }
      }
      for (const id of Object.keys(p.ejemplos || {})) {
        if (!ids.has(id)) error(`Perfil ${p.id}: ejemplo para salvaguarda inexistente ${id}`);
      }
      for (const n of p.noAplica || []) {
        if (!ids.has(n.id)) error(`Perfil ${p.id}: no aplica para salvaguarda inexistente ${n.id}`);
        if (!esTexto(n.justificacion) || n.justificacion.trim().length < 20) {
          error(`Perfil ${p.id}: justificación «no aplica» demasiado corta para ${n.id}`);
        }
      }
    }
  }

  // Glosario
  const terminos = glosario?.terminos;
  if (!Array.isArray(terminos) || !terminos.length) {
    error("Falta el glosario");
  } else {
    const idsTermino = new Set();
    for (const t of terminos) {
      if (!esTexto(t.id) || !esTexto(t.termino) || !esTexto(t.definicion)) error(`Término incompleto: ${t.id || "(sin id)"}`);
      if (idsTermino.has(t.id)) error(`Término duplicado: ${t.id}`);
      idsTermino.add(t.id);
    }
  }

  // Mapeos normativos (si se entregan)
  let referenciasMapeos = 0;
  if (mapeos) {
    const formatos = { iso: REF_ISO, nist: REF_NIST, ley: REF_LEY };
    const marcosEsperados = ["iso27001", "nistcsf", "ley1581"];
    const marcos = mapeos.meta?.marcos;
    if (!Array.isArray(marcos) || marcos.length !== marcosEsperados.length) {
      error("Los mapeos deben declarar los tres marcos normativos");
    } else {
      for (const id of marcosEsperados) {
        if (!marcos.some((m) => m.id === id)) error(`Falta el marco ${id} en los mapeos`);
      }
      for (const m of marcos) {
        if (!esTexto(m.nombre)) error(`Marco ${m.id || "(sin id)"} sin nombre`);
        if (!esTexto(m.url)) error(`Marco ${m.id} sin URL de fuente`);
      }
    }
    if (!esTexto(mapeos.meta?.aviso)) error("Los mapeos deben incluir el aviso de correspondencia orientativa");
    const mapaControles = mapeos.controles;
    if (!mapaControles || typeof mapaControles !== "object") {
      error("Falta el objeto controles en los mapeos");
    } else {
      for (const c of controles) {
        const m = mapaControles[String(c.id)];
        if (!m) {
          error(`Los mapeos no cubren el control ${c.id}`);
          continue;
        }
        if (!esTexto(m.nota)) error(`Mapeo del control ${c.id} sin nota de conexión`);
        for (const [clave, formato] of Object.entries(formatos)) {
          const refs = m[clave];
          if (!Array.isArray(refs) || !refs.length) {
            error(`Mapeo del control ${c.id}: falta la lista «${clave}»`);
            continue;
          }
          const vistos = new Set();
          for (const r of refs) {
            if (!esTexto(r?.ref) || !esTexto(r?.titulo)) error(`Mapeo del control ${c.id}: referencia incompleta en «${clave}»`);
            else if (!formato.test(r.ref)) error(`Mapeo del control ${c.id}: referencia «${r.ref}» no válida para ${clave}`);
            if (r?.ref && vistos.has(r.ref)) error(`Mapeo del control ${c.id}: referencia duplicada ${r.ref}`);
            vistos.add(r?.ref);
          }
          referenciasMapeos += refs.length;
        }
      }
      for (const clave of Object.keys(mapaControles)) {
        if (!idsControl.has(Number(clave))) error(`Mapeo para un control inexistente: ${clave}`);
      }
    }
  }

  // Fuente de identificadores (si se entrega)
  if (source) {
    const fuente = source.safeguards;
    if (!Array.isArray(fuente) || fuente.length !== 153) {
      error("La fuente de identificadores debe traer 153 salvaguardas");
    } else {
      const mapa = new Map(fuente.map((s) => [s.id, s]));
      for (const s of salvaguardas) {
        const f = mapa.get(s.id);
        if (!f) error(`La fuente no contiene ${s.id}`);
        else {
          if (f.ig !== s.ig) error(`${s.id}: IG difiere entre fuente (${f.ig}) y catálogo (${s.ig})`);
          if (f.asset !== s.activo) error(`${s.id}: activo difiere entre fuente (${f.asset}) y catálogo (${s.activo})`);
        }
      }
      for (const id of mapa.keys()) if (!ids.has(id)) error(`La fuente trae una salvaguarda desconocida: ${id}`);
    }
  }

  return {
    errores,
    avisos,
    resumen: {
      controles: controles.length,
      salvaguardas: salvaguardas.length,
      distribucion,
      perfiles: perfiles?.length || 0,
      fichasIG1: contenido ? Object.keys(contenido).length : 0,
      fichasIG2: contenidoIG2 ? Object.keys(contenidoIG2).length : 0,
      fichasIG3: contenidoIG3 ? Object.keys(contenidoIG3).length : 0,
      fichasAuditoria: auditoria ? Object.keys(auditoria).length : 0,
      terminos: terminos?.length || 0,
      palabrasClave: palabras?.length || 0,
      mapeos: mapeos ? Object.keys(mapeos.controles || {}).length : 0,
      referenciasMapeos,
    },
  };
}
