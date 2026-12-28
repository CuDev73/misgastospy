import { $ } from './ui.js';
import { app } from './estado.js';
import { renderPanel } from './vistas/panel.js';
import { renderMovimientos, detenerEscanerQR, mostrarTabMov } from './vistas/movimientos.js';
import { renderPresupuesto } from './vistas/presupuesto.js';
import { renderFijos } from './vistas/fijos.js';
import { sincronizarAjustes } from './vistas/ajustes.js';
import { renderAhorros } from './vistas/ahorros.js';

const VISTAS = ['panel', 'movimientos', 'presupuesto', 'ahorros', 'ajustes'];

function pintarSubvistaPresupuesto() {
  const sub = app.subvistaPresupuesto === 'fijos' ? 'fijos' : 'presupuesto';
  app.subvistaPresupuesto = sub;
  $('subvista-presupuesto').classList.toggle('oculto', sub !== 'presupuesto');
  $('subvista-fijos').classList.toggle('oculto', sub !== 'fijos');
  document.querySelectorAll('#tabs-presupuesto [data-subpresupuesto]').forEach((b) => {
    const activa = b.dataset.subpresupuesto === sub;
    b.classList.toggle('activa', activa);
    b.setAttribute('aria-selected', activa ? 'true' : 'false');
  });
  if (sub === 'presupuesto') renderPresupuesto();
  else renderFijos();
}

export function mostrarVista(vista, opciones = {}) {
  // «fijos» es un acceso directo a Presupuesto → Gastos fijos.
  if (vista === 'fijos') {
    app.subvistaPresupuesto = 'fijos';
    vista = 'presupuesto';
  }
  if (vista === 'presupuesto' && opciones.subvista) {
    app.subvistaPresupuesto = opciones.subvista === 'fijos' ? 'fijos' : 'presupuesto';
  }
  if (!VISTAS.includes(vista)) vista = 'panel';
  const cambio = app.vistaActual !== vista;
  app.vistaActual = vista;
  if (cambio && typeof window !== 'undefined') window.scrollTo(0, 0);
  if (vista !== 'movimientos') detenerEscanerQR();
  VISTAS.forEach((v) => $(`vista-${v}`).classList.toggle('oculto', v !== vista));
  document.querySelectorAll('[data-vista]').forEach((b) => {
    b.classList.toggle('activa', b.dataset.vista === vista);
  });
  if (vista === 'panel') renderPanel();
  if (vista === 'movimientos') { renderMovimientos(); mostrarTabMov(app.movTab); }
  if (vista === 'presupuesto') pintarSubvistaPresupuesto();
  if (vista === 'ahorros') renderAhorros();
  if (vista === 'ajustes') sincronizarAjustes();
}
