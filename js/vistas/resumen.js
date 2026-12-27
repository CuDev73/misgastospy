import { $, gs } from '../ui.js';
import { app } from '../estado.js';
import { MESES_MES, hoyISO, hoyISOde, mesAnterior, movsDelMes, sumaTipo, comprometidoMes } from '../calculos.js';

export function renderResumen() {
  const estado = app.estado;
  const mes = hoyISO().slice(0, 7);
  const actual = movsDelMes(estado, mes);
  const gastos = sumaTipo(actual, 'gasto');
  const presupuesto = Number(estado.settings.presupuesto || 0);
  const comprometido = comprometidoMes(estado);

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

  // Serie de saldo proyectado
  const dias = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const pts = [];
  let acum = 0;
  const porDia = {};
  actual.filter((m) => m.tipo === 'gasto' && !m.recurrenteId).forEach((m) => { porDia[m.fecha] = (porDia[m.fecha] || 0) + Number(m.monto); });
  for (let d = 1; d <= dias; d++) {
    const iso = `${mes}-${String(d).padStart(2, '0')}`;
    acum += porDia[iso] || 0;
    const saldo = presupuesto - comprometido - acum - (iso > hoyISO() ? presupuesto * 0.02 * (d - Number(hoyISO().slice(8, 10))) / dias : 0);
    pts.push([(d - 1) / Math.max(1, dias - 1) * 300, 90 - Math.max(0, Math.min(1, saldo / Math.max(1, presupuesto - comprometido))) * 78]);
  }
  const linea = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${linea} L300,96 L0,96 Z`;
  const hoyIdx = Math.min(dias - 1, Number(hoyISO().slice(8, 10)) - 1);
  const hoyX = pts[hoyIdx][0].toFixed(1);
  $('serie-area').innerHTML = `<path d="${area}" fill="var(--brand-soft)"/><path d="${linea}" fill="none" stroke="var(--brand)" stroke-width="2"/><line x1="${hoyX}" y1="0" x2="${hoyX}" y2="96" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3"/>`;
}
