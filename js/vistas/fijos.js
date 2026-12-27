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

  // Agenda móvil: grupos Vencidos, Esta semana, Más adelante, Pagados
  const mes = hoyISO().slice(0, 7);
  const [anio, mesNum] = mes.split('-').map(Number);
  const ultimoDia = new Date(anio, mesNum, 0).getDate();
  const hoy = new Date();

  // Determinar grupo de cada fijo activo
  function grupoFijo(r) {
    if (!r.activo) return null;
    // Ya pagado este mes
    const pagado = estado.movimientos.some((m) => m.recurrenteId === r.id && mesDe(m.fecha) === mes);
    if (pagado) return 'pagado';
    // Día de pago
    const diaPago = r.diaPago === -1 ? ultimoDia : Math.min(Math.max(1, Number(r.diaPago || 1)), ultimoDia);
    const isoPago = `${mes}-${String(diaPago).padStart(2, '0')}`;
    // Comparar con hoy
    const fechaPago = new Date(anio, mesNum - 1, diaPago);
    const diffDias = Math.ceil((fechaPago - hoy) / 86400000);
    if (diffDias < 0) return 'vencido';
    if (diffDias <= 7) return 'esta-semana';
    return 'mas-adelante';
  }

  // Agrupar fijos activos
  const grupos = { 'vencido': [], 'esta-semana': [], 'mas-adelante': [], 'pagado': [] };
  activos.forEach((r) => {
    const g = grupoFijo(r);
    if (g && grupos[g]) grupos[g].push(r);
  });

  // Helper: crear fila de 56px
  function filaFijo(r) {
    const g = grupoFijo(r);
    if (!g) return '';
    const diaPago = r.diaPago === -1 ? ultimoDia : Math.min(Math.max(1, Number(r.diaPago || 1)), ultimoDia);
    const isoPago = `${mes}-${String(diaPago).padStart(2, '0')}`;
    const fechaPago = new Date(anio, mesNum - 1, diaPago);
    const diffDias = Math.ceil((fechaPago - hoy) / 86400000);
    const textoDias = diffDias < 0 ? 'venció hace' : diffDias <= 1 ? 'vence en 1 día' : `vence en ${diffDias} días`;
    const estClass = g === 'vencido' ? 'vencido' : (g === 'pagado' ? 'pagado' : 'proximo');
    const estadoTxt = g === 'vencido' ? 'Vencido' : (g === 'pagado' ? 'Pagado' : 'Próximo');
    const signo = r.tipo === 'ingreso' ? '+' : '−';
    return `<div class="fijo-item" data-id="${esc(r.id)}" style="height:56px;display:flex;align-items:center;gap:12px;padding:4px;border:1px solid var(--borde);border-radius:var(--radio);background:var(--fondo);cursor:pointer">
      <div class="dia-grande" style="width:36px;height:36px;border:1px solid var(--borde);border-radius:var(--radio);background:var(--fondo-suave);color:var(--texto);font-weight:500;display:grid;place-items:center;font-size:16px;">${diaPago}</div>
      <div class="fijo-info" style="flex:1;">
        <div class="texto-small" style="color:var(--texto-2);font-weight:500;">${esc(r.nombre)}</div>
        <div class="texto-small" style="color:var(--${estClass});">${textoDias}</div>
      </div>
      <div class="fijo-monto" style="text-align:right;font-variant-numeric:tabular-nums;color:var(--${estClass});font-weight:500;">${signo}${gs(r.monto)}</div>
      <div class="fijo-estado" style="font-size:10px;color:var(--${estClass});font-weight:500;">${estadoTxt}</div>
    </div>`;
  }

  const htmlItems = [];
  // Vencidos primero
  if (grupos['vencido'].length) {
    htmlItems.push('<h3 class="texto-h3" style="margin:4px 0 6px 0; font-size:11px; font-weight:500; color:var(--egreso);">Vencidos</h3>');
    htmlItems.push('<div class="fijo-lista">' + grupos['vencido'].map(filaFijo).join('') + '</div>');
  }
  // Esta semana
  if (grupos['esta-semana'].length) {
    htmlItems.push('<h3 class="texto-h3" style="margin:4px 0 6px 0; font-size:11px; font-weight:500; color:var(--aviso);">Esta semana</h3>');
    htmlItems.push('<div class="fijo-lista">' + grupos['esta-semana'].map(filaFijo).join('') + '</div>');
  }
  // Más adelante
  if (grupos['mas-adelante'].length) {
    htmlItems.push('<h3 class="texto-h3" style="margin:4px 0 6px 0; font-size:11px; font-weight:500; color:var(--texto-2);">Más adelante</h3>');
    htmlItems.push('<div class="fijo-lista">' + grupos['mas-adelante'].map(filaFijo).join('') + '</div>');
  }
  // Pagados
  if (grupos['pagado'].length) {
    htmlItems.push('<h3 class="texto-h3" style="margin:4px 0 6px 0; font-size:11px; font-weight:500; color:var(--ok);">Pagados</h3>');
    htmlItems.push('<div class="fijo-lista">' + grupos['pagado'].map(filaFijo).join('') + '</div>');
  }

  // Si no hay fijos activos, mostrar mensaje
  const totalActivos = Object.values(grupos).reduce((a, b) => a + b.length, 0);
  if (totalActivos === 0) {
    $('lista-recurrentes').innerHTML = '<p class="texto-small">Todavía no cargaste ningún fijo. Sumá alquiler, luz, internet o una suscripción para calcular cuánto podés gastar hoy.</p>';
  } else {
    $('lista-recurrentes').innerHTML = `<div class="fijo-agenda">${htmlItems.join('')}</div>`;
  }

  // Grilla de mes solo para pantallas anchas (>=700px)
  if (window.innerWidth >= 700) {
    const [anio2, mes2] = hoyISO().slice(0, 7).split('-').map(Number);
    const dias2 = new Date(anio2, mes2, 0).getDate();
    const inicio2 = new Date(anio2, mes2 - 1, 1).getDay();
    const celdas2 = [];
    for (let i = 0; i < inicio2; i++) celdas2.push('<div class="celda vacia"></div>');
    for (let d = 1; d <= dias2; d++) {
      const iso2 = `${hoyISO().slice(0, 7)}-${String(d).padStart(2, '0')}`;
      const estados2 = activos.map((r) => estadoFijoEnDia(estado, r, iso2)).filter(Boolean);
      const clase2 = estados2.includes('vencido') ? 'vencido' : (estados2.includes('proximo') ? 'proximo' : (estados2.includes('pagado') ? 'pagado' : ''));
      celdas2.push(`<div class="celda ${iso2 === hoyISO().slice(0, 7) ? 'hoy' : ''}"><span class="dia">${d}</span>${clase2 ? `<span class="marca ${clase2}"></span>` : ''}</div>`);
    }
    $('calendario').innerHTML = celdas2.join('');
    $('calendario').style.display = 'grid';
  } else {
    $('calendario').innerHTML = '';
    $('calendario').style.display = 'none';
  }
}
