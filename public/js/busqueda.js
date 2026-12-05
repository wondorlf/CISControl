// Buscador de la Biblia: ordena por relevancia en lugar de exigir que la
// consulta aparezca literal. Entiende preguntas («¿cómo protejo las copias?»)
// y suma sinónimos de uso local (respaldo por copia, clave por contraseña,
// computador por equipo).

const VACIAS = new Set([
  "a", "al", "algo", "algun", "alguna", "algunas", "algunos", "ante", "antes",
  "aqui", "asi", "bajo", "bien", "cada", "como", "con", "contra", "cual",
  "cuales", "cuando", "cuanto", "de", "debe", "deben", "deberia", "del",
  "desde", "donde", "dos", "durante", "e", "el", "ella", "ellas", "ellos",
  "en", "entre", "era", "es", "esa", "ese", "eso", "esta", "estan", "este",
  "esto", "estos", "fue", "ha", "hacer", "hago", "hasta", "hay", "la", "las",
  "le", "les", "lo", "los", "mas", "me", "mejor", "mi", "mis", "mucho", "muy",
  "necesito", "ni", "no", "nos", "o", "otra", "otro", "para", "pero", "poco",
  "por", "porque", "puede", "puedo", "que", "quien", "se", "segun", "ser",
  "si", "sin", "sobre", "son", "su", "sus", "tambien", "te", "tiene", "tienen",
  "todo", "todos", "tu", "tus", "un", "una", "unas", "uno", "unos", "y", "ya",
  "yo", "ayuda", "ayudame", "dime", "explicame", "quiero", "saber", "sirve",
  "forma", "manera", "pasos", "recomiendas", "debo", "deberia", "podria",
]);

// Términos equivalentes o de uso frecuente en Colombia.
const SINONIMOS = {
  respaldo: ["copia", "backup", "restauracion", "recuperacion"],
  copia: ["respaldo", "backup", "copia de seguridad"],
  contrasena: ["clave", "credencial", "credenciales", "password", "autenticacion"],
  clave: ["contrasena", "credencial", "autenticacion"],
  computador: ["equipo", "dispositivo", "activo", "pc", "compu"],
  compu: ["computador", "equipo", "dispositivo"],
  equipo: ["computador", "dispositivo", "activo"],
  celular: ["movil", "telefono", "dispositivo"],
  dispositivo: ["equipo", "computador", "celular", "activo"],
  actualizacion: ["actualizar", "parche", "parches", "parcheo"],
  actualizar: ["actualizacion", "parche", "parchear"],
  parche: ["actualizacion", "actualizar"],
  vulnerabilidad: ["falla", "fallas", "hueco", "debilidad", "debilidades"],
  malware: ["virus", "antivirus", "ransomware", "troyano"],
  antivirus: ["malware", "virus"],
  virus: ["malware", "antivirus", "ransomware", "troyano"],
  inventario: ["activo", "activos", "equipos", "dispositivos"],
  activo: ["inventario", "equipo", "dispositivo"],
  red: ["conexion", "internet", "wifi", "router", "firewall", "redes"],
  internet: ["red", "conexion", "navegacion"],
  wifi: ["red", "conexion", "internet"],
  acceso: ["usuario", "cuenta", "permiso", "credencial", "ingreso"],
  usuario: ["cuenta", "acceso", "perfil"],
  permiso: ["acceso", "privilegio", "autorizacion"],
  cifrado: ["cifrar", "encriptado", "encriptacion", "criptografia"],
  registro: ["log", "logs", "auditoria", "bitacora", "historial"],
  auditoria: ["registro", "log", "revision", "revisar"],
  proveedor: ["tercero", "terceros", "contratista", "suministrador"],
  nube: ["cloud", "externo", "servicio"],
  correo: ["email", "phishing", "suplantacion"],
  phishing: ["correo", "suplantacion", "estafa"],
  entrenamiento: ["capacitacion", "formacion", "concientizacion"],
  capacitacion: ["entrenamiento", "formacion", "concientizacion"],
  incidente: ["ataque", "brecha", "emergencia"],
  robar: ["robo", "acceso", "fuga", "perdida", "exfiltracion", "intrusion"],
  robo: ["robar", "acceso", "fuga", "perdida", "exfiltracion", "intrusion"],
  roban: ["robar", "robo", "acceso", "fuga", "perdida", "exfiltracion"],
  hackeo: ["intrusion", "atacante", "acceso", "compromiso", "incidente"],
  hackean: ["intrusion", "atacante", "acceso", "compromiso", "incidente"],
  hackear: ["intrusion", "atacante", "acceso", "compromiso", "incidente"],
  hackearon: ["intrusion", "atacante", "acceso", "compromiso", "incidente"],
  perder: ["perdida", "recuperacion", "respaldo", "restauracion"],
  perdida: ["respaldo", "recuperacion", "restauracion"],
  continuidad: ["respaldo", "recuperacion", "restauracion"],
  recuperacion: ["respaldo", "restauracion", "continuidad"],
  monitoreo: ["vigilancia", "alertas", "registro"],
  configuracion: ["ajuste", "ajustes", "endurecimiento"],
  cortafuegos: ["firewall", "puerto", "red"],
  firewall: ["cortafuegos", "puerto", "red"],
  usb: ["extraible", "dispositivo", "medio"],
};

const norm = (texto) =>
  String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function raiz(palabra) {
  if (palabra.length <= 3) return palabra;
  if (/(iones|idades|ades|udes|edes)$/.test(palabra)) return palabra.slice(0, -2);
  if (palabra.endsWith("s")) return palabra.slice(0, -1);
  return palabra;
}

const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function variantes(palabra) {
  const conjunto = new Set([palabra, raiz(palabra)]);
  for (const base of [...conjunto]) {
    for (const extra of SINONIMOS[base] || []) conjunto.add(norm(extra));
  }
  return [...conjunto].filter((v) => v.length > 1);
}

function expresion(variante) {
  return new RegExp(`(^|[^a-z0-9])${escapar(variante)}`);
}

function contiene(texto, variantesConRegex) {
  return variantesConRegex.some((r) => r.regex.test(texto));
}

function fraseDe(texto, grupos) {
  const oraciones = String(texto || "").split(/(?<=[.!?])\s+/);
  for (const oracion of oraciones) {
    if (contiene(norm(oracion), grupos)) return oracion;
  }
  return String(texto || "");
}

function recortar(texto, maximo = 190) {
  const limpio = String(texto || "").replace(/\s+/g, " ").trim();
  if (limpio.length <= maximo) return limpio;
  return `${limpio.slice(0, maximo - 1).trimEnd()}…`;
}

/**
 * Busca salvaguardas y devuelve resultados ordenados por relevancia.
 *
 * @param {string} consulta
 * @param {Array} salvaguardas catálogo completo
 * @param {{guia?:Function, control?:Function, activo?:Function, ejemplo?:Function, glosario?:Array}} contexto
 */
export function buscar(consulta, salvaguardas, contexto = {}) {
  const textoConsulta = String(consulta || "").trim();
  const normalizada = norm(textoConsulta);
  const esPregunta = /[¿?]/.test(textoConsulta) || /^(como|cual|cuales|que|donde|cuando|quien|por que|para que)\b/.test(normalizada);
  const tokens = normalizada
    .split(/[^a-z0-9.]+/)
    .filter((t) => t && !VACIAS.has(t))
    .slice(0, 12);

  const definiciones = [];
  if (tokens.length) {
    for (const termino of contexto.glosario || []) {
      const nombre = norm(termino.termino || "");
      const id = norm(termino.id || "");
      if (!nombre) continue;
      if (
        tokens.some((t) => nombre.startsWith(t) || raiz(t) === raiz(nombre)) ||
        (id && tokens.includes(id)) ||
        normalizada.includes(nombre)
      ) {
        definiciones.push(termino);
      }
      if (definiciones.length >= 2) break;
    }
  }

  if (!tokens.length) {
    return { consulta: textoConsulta, tokens, esPregunta, resultados: [], definiciones };
  }

  const grupos = tokens.map((token) =>
    variantes(token).map((v) => ({ variante: v, regex: expresion(v) }))
  );

  const resultados = [];
  for (const s of salvaguardas) {
    const g = contexto.guia?.(s.id);
    const control = contexto.control?.(s.control);
    const ejemploEntidad = contexto.ejemplo?.(s.id) || "";
    const activo = contexto.activo?.(s.activo) || s.activo;

    const campos = [
      { nombre: "id", texto: norm(s.id), peso: 80 },
      { nombre: "titulo", texto: norm(s.titulo), peso: 38 },
      { nombre: "referencia", texto: norm(s.tituloFuente), peso: 8 },
      { nombre: "que", texto: norm(g?.que), peso: 18 },
      { nombre: "pasos", texto: norm((g?.pasos || []).join(" ")), peso: 12 },
      { nombre: "ejemplo", texto: norm(g?.ejemplo), peso: 9 },
      { nombre: "evidencia", texto: norm(g?.evidencia), peso: 8 },
      { nombre: "prueba", texto: norm(g?.prueba), peso: 10 },
      { nombre: "riesgo", texto: norm(g?.riesgo), peso: 8 },
      { nombre: "error", texto: norm(g?.error), peso: 5 },
      { nombre: "entidad", texto: norm(ejemploEntidad), peso: 8 },
      { nombre: "control", texto: norm(`${control?.titulo || ""} ${control?.descripcion || ""}`), peso: 6 },
      { nombre: "activo", texto: norm(activo), peso: 4 },
      { nombre: "mapeo", texto: norm(`${(s.iso || []).join(" ")} ${s.nist || ""}`), peso: 2 },
    ].filter((c) => c.texto);

    let puntaje = 0;
    let encontrados = 0;
    for (const grupo of grupos) {
      let mejor = 0;
      for (const campo of campos) {
        if (!contiene(campo.texto, grupo)) continue;
        const bonus = campo.nombre === "titulo" || campo.nombre === "id" ? 10 : 0;
        mejor = Math.max(mejor, campo.peso + bonus);
      }
      if (mejor) {
        puntaje += mejor;
        encontrados += 1;
      }
    }
    if (!encontrados) continue;

    // Coincidencia exacta del número de salvaguarda («4.1»).
    if (s.id === textoConsulta) puntaje += 240;

    // Frase completa: premia la consulta tal cual, sin signos.
    const frase = normalizada.replace(/[^a-z0-9. ]/g, " ").replace(/\s+/g, " ").trim();
    if (frase.length >= 7 && campos.some((c) => c.texto.includes(frase))) puntaje += 45;

    // Más palabras distintas encontradas pesa más que repetir una sola.
    puntaje += encontrados * 30;

    // Para el extracto preferimos una explicación, no repetir el título.
    const descriptivos = campos.filter(
      (c) => !["id", "titulo", "referencia", "mapeo"].includes(c.nombre)
    );
    const campoSnippet =
      descriptivos
        .filter((c) => contiene(c.texto, grupos.flat()))
        .sort((a, b) => b.peso - a.peso)[0] || campos[1] || campos[0];
    const fuente = {
      titulo: s.titulo,
      referencia: s.tituloFuente,
      que: g?.que,
      pasos: (g?.pasos || []).join(" "),
      ejemplo: g?.ejemplo,
      evidencia: g?.evidencia,
      prueba: g?.prueba,
      riesgo: g?.riesgo,
      error: g?.error,
      entidad: ejemploEntidad,
      control: `${control?.titulo || ""} ${control?.descripcion || ""}`,
      activo,
      mapeo: `${(s.iso || []).join(" ")} ${s.nist || ""}`,
    }[campoSnippet.nombre];
    const extracto = recortar(fraseDe(fuente || s.titulo, grupos.flat()));

    resultados.push({ id: s.id, salvaguarda: s, puntaje, extracto });
  }

  resultados.sort(
    (a, b) => b.puntaje - a.puntaje || a.id.localeCompare(b.id, "es", { numeric: true })
  );

  return { consulta: textoConsulta, tokens, esPregunta, resultados, definiciones };
}

export const SUGERENCIAS = [
  "copias de seguridad",
  "contraseñas",
  "actualizaciones",
  "inventario de equipos",
  "correo con enlaces sospechosos",
  "acceso de terceros",
];
