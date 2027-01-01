import { $, esc, gs } from '../ui.js';
import { icono } from '../iconos.js';
import { app } from '../estado.js';
import {
  hoyISO, disponibleReal, disponibleActual, reservaTotal, resumenAhorros,
  saldoMeta, progresoMeta, restanteMeta, metaPorId, operacionesDeMeta, excesoReserva,
  usaPresupuesto,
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
    const pista = usaPresupuesto(estado) ? 'subiendo el presupuesto' : 'activando o subiendo el presupuesto';
    alerta.textContent = `Inconsistencia: faltan ${gs(exceso)} para cubrir las reservas. Resolvelo liberando o transformando reservas, o ${pista}.`;
    alerta.classList.remove('oculto');
  } else {
    alerta.textContent = '';
    alerta.classList.add('oculto');
  }

  const metas = (estado.metasAhorro || []).slice().sort((a, b) => {
    const orden = { activa: 0, pausada: 1, completada: 2, archivada: 3 };
    return (orden[a.estado] ?? 9) - (orden[b.estado] ?? 9) || String(a.nombre).localeCompare(String(b.nombre));
  });
  $('ahorro-resumen').classList.toggle('oculto', metas.length === 0);
  const cont = $('lista-metas');
  if (!metas.length) {
    cont.innerHTML = `<div class="estado-vacio">
      ${icono('ahorros')}
      <p class="texto-small">Sin metas todavía. Creá una con <strong>+ Nueva meta</strong>.</p>
    </div>`;
  } else {
    cont.innerHTML = `<div class="lista-metas-grid">${metas.map((m) => {
      const saldo = saldoMeta(estado, m.id);
      const prog = progresoMeta(estado, m);
      const restante = restanteMeta(estado, m);
      const emoji = m.icono ? `<span>${esc(m.icono)}</span>` : '';
      const punto = m.color ? `<span class="meta-dot" style="background:${esc(m.color)}"></span>` : '';
      const fecha = m.fechaObjetivo ? `<span class="texto-small">Meta: ${esc(m.fechaObjetivo)}</span>` : '';
      const activa = m.estado === 'activa';
      return `
      <div class="meta-card" data-meta-card="${esc(m.id)}" data-estado="${esc(m.estado)}">
        <div class="meta-card-cabeza">
          <div>
            <div class="meta-card-nombre">${punto}${emoji}<span>${esc(m.nombre)}</span></div>
            <div class="fila-botones" style="margin-top:4px">${chipModo(m)} ${chipEstado(m)}</div>
          </div>
          <button class="btn-texto" data-meta-ver="${esc(m.id)}" type="button" title="Ver detalle, editar o eliminar">${icono('editar')} Ver / Editar</button>
        </div>
        <div class="barra-progreso"><div class="barra-progreso-relleno" style="width:${prog.toFixed(1)}%"></div></div>
        <div class="meta-pie">
          <span>${gs(saldo)} de ${gs(m.objetivo || 0)}</span>
          <strong>${prog.toFixed(0)}%</strong>
        </div>
        <div class="meta-pie">
          <span>Falta: ${gs(restante)}</span>
          ${fecha}
        </div>
        <div class="meta-acciones">
          <button class="btn btn-primario" data-meta-aportar="${esc(m.id)}" type="button" ${activa ? '' : 'disabled'}>${icono('aportar')} Aportar</button>
          <button class="btn btn-secundario" data-meta-retirar="${esc(m.id)}" type="button" ${activa ? '' : 'disabled'}>${icono('retirar')} Retirar</button>
        </div>
      </div>`;
    }).join('')}</div>`;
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

  // resolver saldo reservado (solo al intentar archivar una meta activa,
  // o para metas pausadas/completadas); evita duplicar la transferencia normal.
  const resolver = $('meta-resolver');
  const necesitaResolver = meta.modo === 'reservado' && saldo > 0 && meta.estado !== 'archivada';
  const mostrarResolver = necesitaResolver && (meta.estado !== 'activa' || app.mostrarResolver === meta.id);
  resolver.classList.toggle('oculto', !mostrarResolver);
  $('meta-resolver-info').textContent = necesitaResolver
    ? `Esta meta tiene ${gs(saldo)} reservados. Para archivarla primero tenés que liberar o transferir ese saldo.`
    : 'No hay saldo reservado pendiente de resolver.';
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
    cont.innerHTML = `<div class="tabla-scroll"><table class="tabla"><thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th class="derecha">Monto</th></tr></thead><tbody>
      ${items.map((it) => {
        if (it._tipo === 'evento') {
          const e = it.e;
          return `<tr><td class="nowrap">${esc(e.fecha || '')}</td><td>Conversión</td><td>${esc(e.modoAnterior)} → ${esc(e.modoNuevo)}${e.descripcion ? ' · ' + esc(e.descripcion) : ''}</td><td class="derecha">${gs(e.saldoAfectado || 0)}</td></tr>`;
        }
        const o = it.o;
        const tipo = o.tipo === 'aporte' ? 'Aporte' : 'Retiro';
        const extra = o.esResolucion ? ' (resolución)' : (o.referencia ? ' (transferencia)' : '');
        return `<tr><td class="nowrap">${esc(o.fecha || '')}</td><td>${tipo}${extra}</td><td>${esc(o.descripcion || '')}</td><td class="derecha">${o.tipo === 'retiro' ? '-' : '+'}${gs(o.monto)}</td></tr>`;
      }).join('')}
    </tbody></table></div>`;
  }
}
