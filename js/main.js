import { $ } from './ui.js';
import { app, guardar, cargarEstado } from './estado.js';
import { estadoInicial, autoPostFijos } from './calculos.js';
import { aplicarApariencia } from './apariencia.js';
import { enlazar } from './eventos.js';
import { mostrarVista } from './navegacion.js';
import { llenarCategorias } from './vistas/movimientos.js';
import { sincronizarAjustes } from './vistas/ajustes.js';

function arrancar() {
  llenarCategorias();
  const auto = autoPostFijos(app.estado);
  aplicarApariencia(app.estado);
  sincronizarAjustes();
  mostrarVista(app.vistaActual);
  if (auto) guardar().catch((e) => console.error('Error al guardar auto-post:', e));
}

async function iniciar() {
  enlazar(arrancar);
  try {
    const { requiereClave } = await cargarEstado();
    if (requiereClave) {
      aplicarApariencia(app.estado);
      $('bloqueo').classList.remove('oculto');
      $('pin-entrada').focus();
      return;
    }
  } catch (err) {
    console.error(err);
    app.estado = estadoInicial();
  }
  arrancar();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

iniciar();
