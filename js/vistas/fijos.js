import { $, esc, gs, etiquetaAviso } from '../ui.js';
import { app } from '../estado.js';
import {
  hoyISO, nombreMes, sumaTipo, movsDelMes, comprometidoMes,
  estadoFijoEnDia, ocurrenciasFijoMes, pagosFijoMes,
} from '../calculos.js';

export function etiquetaDiaFijo(r) {
  if (r.frecuencia === 'semanal') return 'Día de la semana (1 = lunes … 7 = domingo)';
  if (r.frecuencia === 'quincenal') return 'Primer día de pago (1–15)';
  if (r.frecuencia === 'cada_x_dias') return 'Día de inicio (1–31)';
  return 'Día de pago (1–31, -1 = último)';
}

export function actualizarBotonAvisos() {
  const btn = $('activar-avisos');
  if (!btn) return;
  if (typeof Notification === 'undefined') {
    btn.textContent = 'Avisos no disponibles';
    btn.disabled = true;
    return;
  }
  btn.disabled = false;
  if (Notification.permission === 'granted') btn.textContent = 'Recordatorios activados';
  else if (Notification.permission === 'denied') btn.textContent = 'Avisos bloqueados';
  else btn.textContent = 'Activar recordatorios';
}

export function renderFijos() {
  actualizarBotonAvisos();
  const estado = app.estado;
  const mes = hoyISO().slice(0, 7);
  const [anio, mesNum] = mes.split('-').map(Number);
  const diaHoy = Number(hoyISO().slice(8, 10));
  const comprometido = comprometidoMes(estado);
  const ingresos = sumaTipo(movsDelMes(estado, mes), 'ingreso');
  const ingresoRef = ingresos > 0 ? ingresos : Number(estado.settings.ingresoMensual || 0);
  const activos = estado.recurrentes.filter((r) => r.activo);
  $('fijos-compromiso').textContent = gs(comprometido);
  $('fijos-detalle').textContent = `${activos.length} activos · ${ingresoRef > 0 ? Math.round(comprometido / ingresoRef * 100) : 0}% de los ingresos del mes`;
  $('calendario-mes').textContent = nombreMes(hoyISO());

  function datosFijo(r) {
    if (!r.activo) return { grupo: 'pausado', texto: 'Pausado · no descuenta del mes', dia: null };
    const dias = ocurrenciasFijoMes(r, anio, mesNum);
    const pagos = pagosFijoMes(estado, r, mes).length;
    if (!dias.length) return { grupo: 'mas-adelante', texto: 'No vence este mes', dia: null };
    if (pagos >= dias.length) return { grupo: 'pagado', texto: 'Pagado este mes', dia: dias[dias.length - 1] };
    const pendiente = dias[Math.min(pagos, dias.length - 1)];
    const diff = pendiente - diaHoy;
    if (diff < 0) {
      const n = Math.abs(diff);
      return { grupo: 'vencido', texto: `Venció hace ${n} día${n === 1 ? '' : 's'}`, dia: pendiente };
    }
    if (diff === 0) return { grupo: 'esta-semana', texto: 'Vence hoy', dia: pendiente };
    if (diff <= 7) return { grupo: 'esta-semana', texto: `Vence en ${diff} día${diff === 1 ? '' : 's'}`, dia: pendiente };
    return { grupo: 'mas-adelante', texto: `Vence en ${diff} días`, dia: pendiente };
  }

  function itemFijo(r) {
    const info = datosFijo(r);
    const dia = info.dia != null ? String(info.dia) : (r.diaPago === -1 ? 'últ' : String(r.diaPago ?? '—'));
    const signo = r.tipo === 'ingreso' ? '+' : '−';
    const grupoClase = (info.grupo === 'esta-semana' || info.grupo === 'mas-adelante') ? 'proximo' : info.grupo;
    const estadoTxt = { vencido: 'Vencido', 'esta-semana': 'Próximo', 'mas-adelante': 'Programado', pagado: 'Pagado', pausado: 'Pausado' }[info.grupo];
    const puedeRegistrar = r.activo && info.grupo !== 'pagado';
    return `<div class="fijo-card${r.activo ? '' : ' inactivo'}" data-fijo="${esc(r.id)}">
      <div class="fijo-card-top">
        <div class="fijo-dia ${grupoClase}">${esc(dia)}</div>
        <div class="fijo-info">
          <div class="fijo-nombre">${esc(r.nombre)}</div>
          <div class="fijo-sub ${grupoClase}">${esc(info.texto)}</div>
          <div class="fijo-meta">${esc(r.categoria || 'Otro')}${r.tipo === 'ingreso' ? '' : ` · Aviso: ${esc(etiquetaAviso(r.avisoDias ?? 1))}`}</div>
        </div>
        <div class="fijo-der">
          <div class="fijo-monto">${signo}${gs(r.monto)}</div>
          <div class="fijo-estado">${estadoTxt}</div>
        </div>
      </div>
      <div class="fijo-acciones">
        ${puedeRegistrar ? `<button class="btn-texto" type="button" data-pagar="${esc(r.id)}">${r.tipo === 'ingreso' ? 'Registrar ingreso' : 'Confirmar pago'}</button>` : ''}
        <button class="btn-texto" type="button" data-editar="${esc(r.id)}">Editar</button>
        <button class="btn-texto" type="button" data-pausar="${esc(r.id)}">${r.activo ? 'Pausar' : 'Reactivar'}</button>
        <button class="btn-texto" type="button" data-borrarfijo="${esc(r.id)}">Borrar</button>
      </div>
    </div>`;
  }

  const orden = [
    ['vencido', 'Vencidos', 'vencido'],
    ['esta-semana', 'Esta semana', 'proximo'],
    ['mas-adelante', 'Más adelante', 'neutro'],
    ['pagado', 'Pagados', 'pagado'],
    ['pausado', 'Pausados', 'pausado'],
  ];
  const grupos = Object.fromEntries(orden.map(([k]) => [k, []]));
  estado.recurrentes.forEach((r) => { grupos[datosFijo(r).grupo].push(r); });
  const partes = [];
  orden.forEach(([clave, titulo, clase]) => {
    if (!grupos[clave].length) return;
    partes.push(`<section>
      <h3 class="fijo-grupo-titulo ${clase}">${titulo} · ${grupos[clave].length}</h3>
      <div class="fijo-lista">${grupos[clave].map(itemFijo).join('')}</div>
    </section>`);
  });
  $('lista-recurrentes').innerHTML = estado.recurrentes.length
    ? `<div class="fijo-agenda">${partes.join('')}</div>`
    : '<p class="texto-small">Todavía no cargaste ningún fijo. Sumá alquiler, luz, internet o una suscripción para calcular cuánto podés gastar hoy.</p>';

  // Calendario del mes: se dibuja siempre y el CSS lo muestra desde 720 px.
  const inicio = new Date(anio, mesNum - 1, 1).getDay();
  const totalDias = new Date(anio, mesNum, 0).getDate();
  const celdas = [];
  for (let i = 0; i < inicio; i++) celdas.push('<div class="celda vacia"></div>');
  for (let d = 1; d <= totalDias; d++) {
    const iso = `${mes}-${String(d).padStart(2, '0')}`;
    const estados = activos.map((r) => estadoFijoEnDia(estado, r, iso)).filter(Boolean);
    const clase = estados.includes('vencido') ? 'vencido' : (estados.includes('proximo') ? 'proximo' : (estados.includes('pagado') ? 'pagado' : ''));
    celdas.push(`<div class="celda${iso === hoyISO() ? ' hoy' : ''}"><span class="dia">${d}</span>${clase ? `<span class="marca ${clase}"></span>` : ''}</div>`);
  }
  $('calendario').innerHTML = celdas.join('');
}
