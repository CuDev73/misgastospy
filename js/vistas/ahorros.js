import { $, esc, gs } from '../ui.js';
import { app } from '../estado.js';
import {
  hoyISO, disponibleReal, disponibleActual, reservaTotal, resumenAhorros,
  saldoMeta, progresoMeta, restanteMeta, metaPorId, operacionesDeMeta, excesoReserva,
} from '../calculos.js';

function chipEstado(meta) {
  const labels = { activa: 'Activa', pausada: 'Pausada', completada: 'Completada', archivada: 'Archivada' };
  return `<span class="meta-chip ${esc(meta.estado)}">${esc(labels[meta.estado] || meta.estado)}</span>`;
}
function chipModo(meta) {
  return `<span class="meta-chip ${meta.modo === 'reservado' ? 'reservado' : ''}">${meta.modo === 'reservado' ? 'Reservado' : 'Seguimiento'}</span>`;
}

export function renderAhorros() {
  const estado = app.estado;
  const r = resumenAhorros(estado);
  $('ahorro-total-seguimiento').textContent = gs(r.totalSeguimiento);
  $('ahorro-total-reservado').textContent = gs(r.totalReservado);
  $('ahorro-disponible-real').textContent = gs(r.disponibleReal);
  $('ahorro-disponible-real').className = `monto-medio ${r.disponibleReal < 0 ? 'texto-danger' : ''}`;
  $('ahorro-metas-activas').textContent = String(r.metasActivas);
  const exceso = excesoReserva(estado);
  const alerta = $('ahorro-alerta');
  if (reservaTotal(estado) > 0 && exceso > 0) {
    alerta.textContent = `Inconsistencia: faltan ₲ ${exceso.toLocaleString('es-PY')} para cubrir las reservas. Resolvelo liberando/transformando reservas, subiendo el presupuesto o registrando ingresos.`;
    alerta.classList.remove('oculto');
  } else {
    alerta.textContent = '';
    alerta.classList.add('oculto');
  }

  const metas = (estado.metasAhorro || []).slice().sort((a, b) => {
    const orden = { activa: 0, pausada: 1, completada: 2, archivada: 3 };
    return (orden[a.estado] ?? 9) - (orden[b.estado] ?? 9) || String(a.nombre).localeCompare(String(b.nombre));
  });
  const cont = $('lista-metas');
  if (!metas.length) {
    cont.innerHTML = '<p class="texto-small">Todavía no creaste metas. Podés separar una parte de tu dinero sin mezclarlo con los gastos.</p>';
  } else {
    cont.innerHTML = metas.map((m) => {
      const saldo = saldoMeta(estado, m.id);
      const prog = progresoMeta(estado, m);
      const restante = restanteMeta(estado, m);
      const icono = m.icono ? `<span>${esc(m.icono)}</span>` : '';
      const color = m.color ? ` style="border-left:4px solid ${esc(m.color)}"` : '';
      const fecha = m.fechaObjetivo ? `<span class="texto-small">Objetivo: ${esc(m.fechaObjetivo)}</span>` : '';
      return `
      <div class="meta-card" data-meta-card="${esc(m.id)}"${color}>
        <div class="meta-card-cabeza">
          <div>
            <div class="meta-card-nombre">${icono}<span>${esc(m.nombre)}</span></div>
            <div class="fila-botones" style="margin-top:4px">${chipModo(m)} ${chipEstado(m)}</div>
          </div>
          <button class="btn-texto" data-meta-ver="${esc(m.id)}" type="button">Ver</button>
        </div>
        <div class="barra-progreso"><div class="barra-progreso-relleno" style="width:${prog.toFixed(1)}%"></div></div>
        <div class="fila-2">
          <span class="texto-small">${gs(saldo)} de ${gs(m.objetivo || 0)}</span>
          <span class="texto-small" style="text-align:right">${prog.toFixed(0)}%</span>
        </div>
        <div class="fila-2">
          <span class="texto-small">Falta: ${gs(restante)}</span>
          ${fecha}
        </div>
      </div>`;
    }).join('');
  }

  // refrescar detalle si está abierto
  if (app.metaSeleccionada) {
    const meta = metaPorId(estado, app.metaSeleccionada);
    if (meta) renderDetalleMeta(meta.id);
    else { $('panel-detalle-meta').classList.add('oculto'); app.metaSeleccionada = null; }
  }
}

export function renderDetalleMeta(metaId) {
  const estado = app.estado;
  const meta = metaPorId(estado, metaId);
  if (!meta) { $('panel-detalle-meta').classList.add('oculto'); return; }
  app.metaSeleccionada = metaId;
  $('panel-detalle-meta').classList.remove('oculto');
  $('detalle-meta-nombre').textContent = `${meta.icono ? meta.icono + ' ' : ''}${meta.nombre}`;
  const saldo = saldoMeta(estado, meta.id);
  const prog = progresoMeta(estado, meta);
  const restante = restanteMeta(estado, meta);
  $('detalle-meta-info').textContent = `${meta.modo === 'reservado' ? 'Reservado' : 'Seguimiento'} · ${meta.estado} · Objetivo ${gs(meta.objetivo || 0)}${meta.fechaObjetivo ? ' · Fecha objetivo ' + meta.fechaObjetivo : ''}`;
  $('detalle-meta-saldo').textContent = gs(saldo);
  $('detalle-meta-barra').style.width = `${prog.toFixed(1)}%`;
  $('detalle-meta-progreso').textContent = `${prog.toFixed(1)}% completado · Falta ${gs(restante)}`;

  // acciones
  $('meta-aportar').disabled = meta.estado !== 'activa';
  $('meta-retirar').disabled = meta.estado !== 'activa';
  $('meta-pausar').textContent = meta.estado === 'pausada' ? 'Reactivar' : (meta.estado === 'completada' ? 'Reabrir' : 'Pausar');
  $('meta-pausar').disabled = !(meta.estado === 'activa' || meta.estado === 'pausada' || meta.estado === 'completada');
  $('meta-completar').disabled = meta.estado !== 'activa';
  $('meta-convertir').disabled = meta.estado === 'archivada';
  $('meta-archivar').disabled = meta.estado === 'archivada';
  $('meta-editar').disabled = meta.estado === 'archivada';

  // destinos de transferencia (otras metas reservadas activas)
  const destinos = (estado.metasAhorro || []).filter((x) => x.id !== meta.id && x.modo === 'reservado' && x.estado === 'activa');

  // transferencia normal (metas reservadas activas)
  const bloqueNormal = $('meta-transferir-normal');
  const puedeTransferirNormal = meta.modo === 'reservado' && meta.estado === 'activa' && saldo > 0 && destinos.length > 0;
  bloqueNormal.classList.toggle('oculto', !(meta.modo === 'reservado' && meta.estado === 'activa' && destinos.length > 0));
  $('meta-transferir-normal-destino').innerHTML = destinos.length
    ? destinos.map((x) => `<option value="${esc(x.id)}">${esc(x.nombre)} (${gs(saldoMeta(estado, x.id))})</option>`).join('')
    : '<option value="">No hay otra meta reservada activa</option>';
  $('meta-transferir-normal-btn').disabled = !puedeTransferirNormal;
  const inputMonto = $('meta-transferir-normal-monto');
  if (!inputMonto.value && saldo > 0) inputMonto.placeholder = String(saldo);

  // resolver saldo reservado (para archivar)
  const resolver = $('meta-resolver');
  const necesitaResolver = meta.modo === 'reservado' && saldo > 0 && meta.estado !== 'archivada';
  if (meta.modo === 'reservado' && meta.estado !== 'archivada') {
    resolver.classList.toggle('oculto', !necesitaResolver);
    $('meta-resolver-info').textContent = necesitaResolver
      ? `Esta meta tiene ${gs(saldo)} reservados. Para archivarla primero tenés que liberar o transferir ese saldo.`
      : 'No hay saldo reservado pendiente de resolver.';
  } else {
    resolver.classList.add('oculto');
  }
  $('meta-transferir-destino').innerHTML = destinos.length
    ? destinos.map((x) => `<option value="${esc(x.id)}">${esc(x.nombre)} (${gs(saldoMeta(estado, x.id))})</option>`).join('')
    : '<option value="">No hay otra meta reservada activa</option>';
  $('meta-transferir').disabled = !necesitaResolver || destinos.length === 0;
  $('meta-liberar').disabled = !necesitaResolver;

  // historial (operaciones + eventos de conversión)
  const ops = operacionesDeMeta(estado, meta.id).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.creadoEn || '').localeCompare(String(a.creadoEn || '')));
  const eventos = (estado.eventosAhorro || []).filter((e) => e.metaId === meta.id).map((e) => ({ ...e, _tipo: 'evento' }));
  const items = [
    ...ops.map((o) => ({ _tipo: 'op', fecha: o.fecha, o })),
    ...eventos.map((e) => ({ _tipo: 'evento', fecha: e.fecha, e })),
  ].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  const cont = $('meta-historial');
  if (!items.length) {
    cont.innerHTML = '<p class="texto-small">Sin operaciones todavía.</p>';
  } else {
    cont.innerHTML = `<table class="tabla"><thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Monto</th></tr></thead><tbody>
      ${items.map((it) => {
        if (it._tipo === 'evento') {
          const e = it.e;
          return `<tr><td>${esc(e.fecha || '')}</td><td>Conversión</td><td>${esc(e.modoAnterior)} → ${esc(e.modoNuevo)}${e.descripcion ? ' · ' + esc(e.descripcion) : ''}</td><td>${gs(e.saldoAfectado || 0)}</td></tr>`;
        }
        const o = it.o;
        const tipo = o.tipo === 'aporte' ? 'Aporte' : 'Retiro';
        const extra = o.esResolucion ? ' (resolución)' : (o.referencia ? ' (transferencia)' : '');
        return `<tr><td>${esc(o.fecha || '')}</td><td>${tipo}${extra}</td><td>${esc(o.descripcion || '')}</td><td>${o.tipo === 'retiro' ? '-' : '+'}${gs(o.monto)}</td></tr>`;
      }).join('')}
    </tbody></table>`;
  }
}
