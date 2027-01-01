import { $, actualizarAvisoReservas } from './ui.js';
import { app, guardar, cargarEstado } from './estado.js';
import { estadoInicial, autoPostFijos, excesoReserva, reservaTotal } from './calculos.js';
import { aplicarApariencia } from './apariencia.js';
import { enlazar } from './eventos.js';
import { mostrarVista } from './navegacion.js';
import { llenarCategorias } from './vistas/movimientos.js';
import { sincronizarAjustes } from './vistas/ajustes.js';
import { mostrarOnboarding } from './vistas/onboarding.js';
import { revisarRecordatorios } from './recordatorios.js';

function mostrarErrorLectura() {
  const el = $('banner-reservas');
  if (!el) return;
  el.textContent = 'No se pudieron leer tus datos guardados. No se guardará nada para no sobrescribirlos; recargá la página o revisá el almacenamiento del navegador.';
  el.classList.remove('oculto');
}

function arrancar() {
  llenarCategorias();
  if (app.dbLecturaFallida) {
    aplicarApariencia(app.estado);
    sincronizarAjustes();
    mostrarVista(app.vistaActual);
    mostrarErrorLectura();
    return;
  }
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
  actualizarAvisoReservas(app.estado);
  if (auto && app.estado === sim) guardar().catch((e) => console.error('Error al guardar auto-post:', e));
  const revisar = () => revisarRecordatorios(app.estado).catch((e) => console.error('Error en recordatorios:', e));
  if (!app.estado.settings.onboarding) {
    mostrarOnboarding((resultado) => {
      aplicarApariencia(app.estado);
      sincronizarAjustes();
      if (resultado?.accion === 'fijo') {
        mostrarVista('fijos');
        $('nuevo-fijo')?.click();
      } else {
        mostrarVista(app.vistaActual);
      }
      revisar();
    });
  } else {
    revisar();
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
    app.dbLecturaFallida = true;
    app.estado = estadoInicial();
    app.estado.settings.onboarding = true;
  }
  arrancar();
}

iniciar();
