import { $, gs } from '../ui.js';
import { app } from '../estado.js';
import {
  MESES_MES, hoyISO, hoyISOde, mesAnterior, movsDelMes, sumaTipo, comprometidoMes, presupuestoMensual,
  usaPresupuesto,
} from '../calculos.js';

export function renderResumen() {
  const estado = app.estado;
  const mes = hoyISO().slice(0, 7);
  const actual = movsDelMes(estado, mes);
  const gastos = sumaTipo(actual, 'gasto');
  const ingresos = sumaTipo(actual, 'ingreso');
  const conPresupuesto = usaPresupuesto(estado);
  const presupuesto = presupuestoMensual(estado, mes);
  const variables = actual.filter((m) => m.tipo === 'gasto' && !m.recurrenteId);
  const gastoVariable = sumaTipo(variables, 'gasto');
  const base = conPresupuesto ? presupuesto : ingresos;
  const comprometido = conPresupuesto ? comprometidoMes(estado) : (gastos - gastoVariable);

  const ant = sumaTipo(movsDelMes(estado, mesAnterior(mes)), 'gasto');
  $('kpi-comparacion').textContent = ant > 0
    ? `Gastaste ${gastos >= ant ? `${Math.round((gastos - ant) / ant * 100)}% más` : `${Math.round((ant - gastos) / ant * 100)}% menos`} que el mes anterior (${gs(ant)}).`
    : 'Todavía no hay datos del mes anterior para comparar.';

  // Ritmo de gasto
  const barras = [];
  const etiquetas = [];
  if (app.ritmo === 'mensual') {
    const base = new Date().getFullYear(), m0 = new Date().getMonth();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base, m0 - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      barras.push(sumaTipo(movsDelMes(estado, key), 'gasto'));
      etiquetas.push(MESES_MES[d.getMonth()]);
    }
  } else {
    const hoy = new Date();
    for (let i = 5; i >= 0; i--) {
      const fin = new Date(hoy.getTime() - i * 7 * 86400000);
      const ini = new Date(fin.getTime() - 6 * 86400000);
      barras.push(estado.movimientos.filter((m) => m.tipo === 'gasto' && m.fecha >= hoyISOde(ini) && m.fecha <= hoyISOde(fin))
        .reduce((a, m) => a + Number(m.monto), 0));
      etiquetas.push(`${ini.getDate()}/${ini.getMonth() + 1}`);
    }
  }
  const max = Math.max(...barras, 1);
  $('grafico-barras').innerHTML = barras.map((v, i) => {
    const pct = Math.max(2, Math.round(v / max * 100));
    return `<div class="barra ${i === barras.length - 1 ? 'actual' : ''}" style="height:${pct}%" title="${gs(v)}">${i === barras.length - 1 ? `<span class="valor">${gs(v)}</span>` : ''}</div>`;
  }).join('');
  $('eje-x').innerHTML = etiquetas.map((e) => `<span>${e}</span>`).join('');

  // Serie de saldo proyectado: lo gastado día a día y una proyección según
  // el promedio diario de gastos variables del mes (no una tasa arbitraria).
  const [anio, mesNum] = mes.split('-').map(Number);
  const dias = new Date(anio, mesNum, 0).getDate();
  const diaHoy = Math.min(dias, Number(hoyISO().slice(8, 10)) || 1);
  const porDia = {};
  variables.forEach((m) => {
    const monto = Number(m.monto) || 0;
    porDia[m.fecha] = (porDia[m.fecha] || 0) + monto;
  });
  const promedioDiario = gastoVariable / Math.max(1, diaHoy);
  const proyeccionRestante = promedioDiario * Math.max(0, dias - diaHoy);
  const escala = Math.max(1, base);
  const pts = [];
  let acum = 0;
  for (let d = 1; d <= dias; d++) {
    const iso = `${mes}-${String(d).padStart(2, '0')}`;
    if (d <= diaHoy) acum += porDia[iso] || 0;
    const gastoCurva = d <= diaHoy ? acum : gastoVariable + promedioDiario * (d - diaHoy);
    const saldo = base - comprometido - gastoCurva;
    const y = 90 - Math.max(0, Math.min(1, saldo / escala)) * 78;
    pts.push([(d - 1) / Math.max(1, dias - 1) * 300, y]);
  }
  const linea = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${linea} L300,96 L0,96 Z`;
  const hoyIdx = Math.min(dias - 1, diaHoy - 1);
  const hoyX = pts[hoyIdx][0].toFixed(1);
  $('serie-area').innerHTML = `<path d="${area}" fill="var(--brand-soft)"/><path d="${linea}" fill="none" stroke="var(--brand)" stroke-width="2"/><line x1="${hoyX}" y1="0" x2="${hoyX}" y2="96" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3"/>`;

  const saldoFin = base - comprometido - gastoVariable - proyeccionRestante;
  if (conPresupuesto) {
    $('proyeccion-resumen').textContent = presupuesto > 0
      ? `Al ritmo actual (${gs(promedioDiario)} por día en gastos variables), el saldo estimado al cierre sería ${gs(saldoFin)}${saldoFin < 0 ? ' (te faltaría plata)' : ''}.`
      : 'Configurá un presupuesto o registrá un ingreso para ver la proyección.';
  } else {
    $('proyeccion-resumen').textContent = (ingresos > 0 || gastos > 0)
      ? `Al ritmo actual (${gs(promedioDiario)} por día en gastos variables), el saldo estimado al cierre sería ${gs(saldoFin)}${saldoFin < 0 ? ' (te faltaría plata)' : ''}.`
      : 'Anotá ingresos y gastos para ver la proyección.';
  }
}
