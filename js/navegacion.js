import { $ } from './ui.js';
import { app } from './estado.js';
import { renderPanel } from './vistas/panel.js';
import { renderMovimientos, detenerEscanerQR, mostrarTabMov } from './vistas/movimientos.js';
import { renderFijos } from './vistas/fijos.js';
import { sincronizarAjustes } from './vistas/ajustes.js';
import { renderAhorros } from './vistas/ahorros.js';

export function mostrarVista(vista) {
  const cambio = app.vistaActual !== vista;
  app.vistaActual = vista;
  if (cambio && typeof window !== 'undefined') window.scrollTo(0, 0);
  if (vista !== 'movimientos') detenerEscanerQR();
  ['panel', 'movimientos', 'fijos', 'ahorros', 'ajustes'].forEach((v) => $(`vista-${v}`).classList.toggle('oculto', v !== vista));
  document.querySelectorAll('[data-vista]').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
  if (vista === 'panel') renderPanel();
  if (vista === 'movimientos') { renderMovimientos(); mostrarTabMov(app.movTab); }
  if (vista === 'fijos') renderFijos();
  if (vista === 'ahorros') renderAhorros();
  if (vista === 'ajustes') sincronizarAjustes();
}
