// Bus mínimo para pedir un re-render sin acoplar las vistas al router.
const canal = new EventTarget();

export function render() {
  canal.dispatchEvent(new Event("render"));
}

export function alRender(fn) {
  canal.addEventListener("render", fn);
}

export function navegar(vista, parametro = "") {
  const destino = `#/${vista}${parametro ? `/${parametro}` : ""}`;
  if (location.hash === destino) render();
  else location.hash = destino;
}
