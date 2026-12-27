import { $, esc, gs } from '../ui.js';
import { app } from '../estado.js';
import {
  hoyISO, mesDe, nombreMes, sumaTipo, movsDelMes, comprometidoMes, monthlyAmount,
  estadoFijoEnDia,
} from '../calculos.js';

export function renderFijos() {
  const estado = app.estado;
  const comprometido = comprometidoMes(estado);
  const ingresos = sumaTipo(movsDelMes(estado, hoyISO().slice(0, 7)), 'ingreso');
  const activos = estado.recurrentes.filter((r) => r.activo);
  $('fijos-compromiso').textContent = gs(comprometido);
  $('fijos-detalle').textContent = `${activos.length} activos · ${ingresos > 0 ? Math.round(comprometido / ingresos * 100) : 0}% de los ingresos del mes`;
  $('calendario-mes').textContent = nombreMes(hoyISO());

  const [anio, mes] = hoyISO().slice(0, 7).split('-').map(Number);
  const dias = new Date(anio, mes, 0).getDate();
  const inicio = new Date(anio, mes - 1, 1).getDay();
  const celdas = [];
  for (let i = 0; i < inicio; i++) celdas.push('<div class="celda vacia"></div>');
  for (let d = 1; d <= dias; d++) {
    const iso = `${hoyISO().slice(0, 7)}-${String(d).padStart(2, '0')}`;
    const estados = activos.map((r) => estadoFijoEnDia(estado, r, iso)).filter(Boolean);
    const clase = estados.includes('vencido') ? 'vencido' : (estados.includes('proximo') ? 'proximo' : (estados.includes('pagado') ? 'pagado' : ''));
    celdas.push(`<div class="celda ${iso === hoyISO() ? '' : ''}"><span class="dia">${d}</span>${clase ? `<span class="marca ${clase}"></span>` : ''}</div>`);
  }
  $('calendario').innerHTML = celdas.join('');

  $('lista-recurrentes').innerHTML = estado.recurrentes.length ? `<ul class="lista">${estado.recurrentes.map((r) => {
    const pagado = estado.movimientos.some((m) => m.recurrenteId === r.id && mesDe(m.fecha) === hoyISO().slice(0, 7));
    return `<li>
      <div>
        <strong>${esc(r.nombre)}</strong> ${r.activo ? '' : '<span class="badge">Pausado</span>'}
        <div class="texto-small">${esc(r.frecuencia)} · día ${r.diaPago === -1 ? 'último' : r.diaPago} · ${esc(r.tipo)}${r.autoPost ? ' · auto' : ''}</div>
      </div>
      <div style="text-align:right">
        <div class="tabular"><strong>${gs(r.monto)}</strong> /mes: ${gs(monthlyAmount(r))}</div>
        <div class="fila-botones" style="justify-content:flex-end;margin-top:4px">
          ${!pagado && r.tipo !== 'ingreso' ? `<button class="btn-texto" data-pagar="${esc(r.id)}" type="button">Confirmar pago</button>` : (pagado ? '<span class="badge badge-ok">Pagado</span>' : '')}
          <button class="btn-texto" data-editar="${esc(r.id)}" type="button">Editar</button>
          <button class="btn-texto" data-pausar="${esc(r.id)}" type="button">${r.activo ? 'Pausar' : 'Activar'}</button>
          <button class="btn-texto texto-viejo" data-borrarfijo="${esc(r.id)}" type="button">Borrar</button>
        </div>
      </div>
    </li>`;
  }).join('')}</ul>` : '<p class="texto-small">Todavía no cargaste ningún fijo. Sumá alquiler, luz, internet o una suscripción para calcular cuánto podés gastar hoy.</p>';
}
