import { $, gs, tablaHtml } from '../ui.js';
import { app } from '../estado.js';
import {
  hoyISO, nombreMes, movsDelMes, sumaTipo, comprometidoMes,
  reservaTotal, excesoReserva, presupuestoMensual,
  usaPresupuesto, balanceDelMes,
} from '../calculos.js';

export function renderPanel() {
  const estado = app.estado;
  const mes = hoyISO().slice(0, 7);
  const actual = movsDelMes(estado, mes);
  const gastos = sumaTipo(actual, 'gasto');
  const ingresos = sumaTipo(actual, 'ingreso');
  const conPresupuesto = usaPresupuesto(estado);
  const presupuesto = presupuestoMensual(estado, mes);
  const comprometido = comprometidoMes(estado);
  const gastosVariables = sumaTipo(actual.filter((m) => !m.recurrenteId), 'gasto');
  const balance = balanceDelMes(estado, mes);
  const disponibleActualCalc = conPresupuesto
    ? presupuesto - comprometido - gastosVariables
    : balance;
  const reservado = reservaTotal(estado);
  const disponible = disponibleActualCalc - reservado;
  const usuario = String(estado.settings.usuario || '').trim();
  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : (hora < 20 ? 'Buenas tardes' : 'Buenas noches');
  $('saludo').textContent = usuario ? `${saludo}, ${usuario}` : saludo;
  $('periodo').textContent = `${nombreMes(hoyISO())} · ${actual.length} movimiento${actual.length === 1 ? '' : 's'}`;
  $('kpi-podes-titulo').textContent = conPresupuesto ? 'Disponible del mes' : 'Balance del mes';
  $('kpi-podes-gastar').textContent = gs(disponible);
  $('kpi-podes-gastar').className = `monto-grande ${disponible < 0 ? 'texto-danger' : ''}`;
  const detalle = $('kpi-podes-detalle');
  const exceso = excesoReserva(estado);
  if (reservado > 0 && exceso > 0) {
    const baseTxt = conPresupuesto ? 'Disponible del mes' : 'Balance del mes';
    detalle.textContent = `Inconsistencia: faltan ${gs(exceso)} para cubrir reservas. ${baseTxt} ${gs(disponibleActualCalc)} − reservado ${gs(reservado)}.`;
    detalle.className = 'texto-small texto-viejo';
  } else if (!conPresupuesto) {
    detalle.textContent = reservado > 0
      ? `Ingresos ${gs(ingresos)} − gastos ${gs(gastos)} − reservado en metas ${gs(reservado)}.`
      : `Ingresos ${gs(ingresos)} − gastos ${gs(gastos)}.`;
    detalle.className = 'texto-small';
  } else {
    const base = Number(estado.settings.presupuesto || 0) > 0
      ? `Presupuesto ${gs(presupuesto)}`
      : (presupuesto > 0 ? `Ingreso ${gs(presupuesto)}` : 'Sin presupuesto configurado');
    detalle.textContent = reservado > 0
      ? `Disponible del mes ${gs(disponibleActualCalc)} − reservado en metas ${gs(reservado)}.`
      : `${base} − comprometido ${gs(comprometido)} − gastado variable ${gs(gastosVariables)}`;
    detalle.className = 'texto-small';
  }
  $('kpi-gastado').textContent = gs(gastos);
  $('kpi-ingresos').textContent = gs(ingresos);
  const fijosActivos = (estado.recurrentes || []).filter((r) => r.activo && r.tipo !== 'ingreso');
  $('kpi-fijos').textContent = gs(comprometido);
  $('kpi-fijos-detalle').textContent = fijosActivos.length
    ? `${fijosActivos.length} fijo${fijosActivos.length === 1 ? '' : 's'} activo${fijosActivos.length === 1 ? '' : 's'} este mes`
    : 'Sin gastos fijos activos';
  const recientes = estado.movimientos.slice()
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .slice(0, 5);
  $('historial-reciente').innerHTML = recientes.length ? tablaHtml(recientes, false) : '<p class="texto-small">Sin movimientos todavía.</p>';
  $('panel-guia').classList.toggle(
    'oculto',
    !!estado.settings.guiaCerrada || estado.movimientos.length > 0 || (estado.metasAhorro || []).length > 0,
  );
}
