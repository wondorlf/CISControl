// Respaldo de la auditoría: descargar el JSON e importarlo para continuar
// en otro navegador o después de limpiar los datos.
import { estado, exportar, importar } from "./store.js";
import { confirmar, descargar, slug, toast } from "./ui.js";

function resumen(datos) {
  const contenido = datos?.contenido || datos;
  const entidad = contenido?.org?.nombre;
  const respuestas = Object.keys(contenido?.auditoria?.respuestas || {}).length;
  const cerrada = contenido?.auditoria?.cerrada ? " Auditoría cerrada." : "";
  return `${entidad ? `Entidad: ${entidad}. ` : ""}${respuestas} salvaguarda${respuestas === 1 ? "" : "s"} con respuesta.${cerrada}`;
}

export function descargarRespaldo() {
  const datos = exportar();
  const nombre = `cisbiblia-${slug(estado.org?.nombre || "respaldo")}-${new Date().toISOString().slice(0, 10)}.json`;
  descargar(nombre, JSON.stringify(datos, null, 2), "application/json;charset=utf-8");
  toast("Respaldo descargado", "success");
}

export async function importarRespaldo(archivo) {
  if (!archivo) return false;
  let datos;
  try {
    datos = JSON.parse(await archivo.text());
  } catch {
    toast("El archivo no es un JSON válido.", "error");
    return false;
  }
  if (!datos?.contenido && !datos?.auditoria) {
    toast("El archivo no tiene el formato de respaldo de CISBiblia.", "error");
    return false;
  }

  const ok = await confirmar({
    titulo: "Importar respaldo",
    texto: `${resumen(datos)} Se cargará en este navegador y reemplazará lo que haya ahora. Las evidencias actuales se pierden: el JSON trae sus datos y huellas, no los archivos. ¿Continuar?`,
    confirmar: "Importar y continuar",
    peligro: true,
  });
  if (!ok) return false;

  try {
    await importar(datos);
    toast("Respaldo importado. Abriendo la auditoría…", "success");
    setTimeout(() => location.reload(), 700);
    return true;
  } catch (error) {
    toast(error?.message || "No se pudo importar el archivo.", "error");
    return false;
  }
}
