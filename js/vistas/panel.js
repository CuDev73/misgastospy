import { $, gs, tablaHtml } from '../ui.js';
import { app } from '../estado.js';
import { hoyISO, nombreMes, movsDelMes, sumaTipo, comprometidoMes } from '../calculos.js';

export function renderPanel() {
  const estado = app.estado;
  const mes = hoyISO().slice(0, 7);
  const actual = movsDelMes(estado, mes);
  const gastos = sumaTipo(actual, 'gasto');
  const ingresos = sumaTipo(actual, 'ingreso');
  const presupuesto = Number(estado.settings.presupuesto || 0);
  const comprometido = comprometidoMes(estado);
  const gastosVariables = sumaTipo(actual.filter((m) => !m.recurrenteId), 'gasto');
  const disponible = presupuesto - comprometido - gastosVariables;
  const nombre = estado.settings.nombre || '';
  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : (hora < 20 ? 'Buenas tardes' : 'Buenas noches');
  $('saludo').textContent = nombre && nombre !== 'Mis gastos' ? `${saludo}, ${nombre}` : saludo;
  $('periodo').textContent = `${nombreMes(hoyISO())} · ${actual.length} movimientos`;
  $('kpi-podes-gastar').textContent = gs(disponible);
  $('kpi-podes-gastar').className = `monto-grande ${disponible < 0 ? 'texto-danger' : ''}`;
  $('kpi-gastado').textContent = gs(gastos);
  $('kpi-ingresos').textContent = gs(ingresos);
  const recientes = estado.movimientos.slice()
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .slice(0, 5);
  $('historial-reciente').innerHTML = recientes.length ? tablaHtml(recientes, false) : '<p class="texto-small">Todavía no cargaste ningún movimiento.</p>';
}
