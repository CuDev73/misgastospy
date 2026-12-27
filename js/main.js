import { $ } from './ui.js';
import { app, guardar, cargarEstado } from './estado.js';
import { estadoInicial, autoPostFijos, excesoReserva, reservaTotal } from './calculos.js';
import { aplicarApariencia } from './apariencia.js';
import { enlazar } from './eventos.js';
import { mostrarVista } from './navegacion.js';
import { llenarCategorias } from './vistas/movimientos.js';
import { sincronizarAjustes } from './vistas/ajustes.js';

function arrancar() {
  llenarCategorias();
  const sim = structuredClone(app.estado);
  const auto = autoPostFijos(sim);
  if (auto && !(reservaTotal(sim) > 0 && excesoReserva(sim) > 0)) {
    app.estado = sim;
  } else if (auto) {
    console.warn('Auto-post omitido: consumiría dinero reservado.');
  }
  aplicarApariencia(app.estado);
  sincronizarAjustes();
  mostrarVista(app.vistaActual);
  if (auto && app.estado === sim) guardar().catch((e) => console.error('Error al guardar auto-post:', e));
  const exceso = excesoReserva(app.estado);
  if (reservaTotal(app.estado) > 0 && exceso > 0) {
    const avisoEl = document.getElementById('aviso');
    if (avisoEl) { avisoEl.textContent = `Atención: hay ₲ ${exceso.toLocaleString('es-PY')} de reservas sin cubrir. Resolvelo ajustando presupuesto, ingresos o reservas.`; avisoEl.classList.remove('oculto'); }
  }
}

async function iniciar() {
  enlazar(arrancar);
  // Registrar el Service Worker antes de cualquier chequeo de clave,
  // para que el shell offline esté disponible aunque la app arranque bloqueada.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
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
}

iniciar();
