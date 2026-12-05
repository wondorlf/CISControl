// Acciones compartidas sobre el estado de una salvaguarda.
import { estado, fijarEstado } from "./store.js";
import { modal, cerrarModal, toast, esc } from "./ui.js";
import { render } from "./bus.js";

/**
 * Cambia el estado de una salvaguarda. Para «No aplica» exige justificación.
 * Devuelve true si el cambio se aplicó de inmediato.
 */
export function pedirEstado(id, valor, { alTerminar, justificacionInicial } = {}) {
  if (estado.auditoria.cerrada) {
    toast("La auditoría está cerrada. Abre una revisión en Ajustes.", "error");
    return false;
  }
  if (valor !== "na") {
    fijarEstado(id, valor);
    toast("Estado guardado");
    alTerminar ? alTerminar() : render();
    return true;
  }

  modal({
    titulo: `No aplica · ${id}`,
    cuerpo: `<p class="note">Una salvaguarda «No aplica» sale del cálculo, pero exige justificación. La justificación queda en el informe.</p>
      <div class="field"><label for="just">Justificación</label>
      <textarea class="textarea" id="just" maxlength="2000" placeholder="Por qué esta salvaguarda no corresponde a la entidad.">${esc(
        estado.auditoria.respuestas[id]?.justificacion || justificacionInicial || ""
      )}</textarea></div>`,
    acciones: `<button class="btn" data-cancelar>Cancelar</button><button class="btn btn-primary" data-guardar>Guardar</button>`,
    ancho: 560,
  });
  document.querySelector("[data-cancelar]").onclick = cerrarModal;
  document.querySelector("[data-guardar]").onclick = () => {
    const texto = document.getElementById("just").value.trim();
    if (texto.length < 12) {
      toast("Escribe una justificación de al menos 12 caracteres.", "error");
      return;
    }
    fijarEstado(id, "na", { justificacion: texto });
    cerrarModal();
    toast("Guardado como No aplica");
    alTerminar ? alTerminar() : render();
  };
  return false;
}
