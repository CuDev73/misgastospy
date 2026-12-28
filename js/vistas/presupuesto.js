import { $, esc, gs, ponerMonto, formatearMiles } from '../ui.js';
import { app } from '../estado.js';
import {
  hoyISO, presupuestoMensual, comprometidoMes, movsDelMes, sumaTipo,
  obtenerCategorias, presupuestosCategoriaNormalizados, resumenPresupuestosCategoria,
} from '../calculos.js';

export function renderPresupuesto() {
  const estado = app.estado;
  const s = estado.settings || {};
  const mes = hoyISO().slice(0, 7);
  const inputTotal = $('presupuesto-total');
  if (inputTotal && document.activeElement !== inputTotal) {
    ponerMonto(inputTotal, s.presupuesto || 0);
  }

  const efectivo = presupuestoMensual(estado, mes);
  const comprometido = comprometidoMes(estado, mes);
  const actual = movsDelMes(estado, mes);
  const variables = sumaTipo(actual.filter((m) => !m.recurrenteId), 'gasto');
  const disponible = efectivo - comprometido - variables;

  const fijosActivos = (estado.recurrentes || []).filter((r) => r.activo && r.tipo !== 'ingreso');
  $('presupuesto-resumen-efectivo').textContent = gs(efectivo);
  $('presupuesto-resumen-fijos').textContent = gs(comprometido);
  $('presupuesto-resumen-fijos-detalle').textContent = fijosActivos.length
    ? `${fijosActivos.length} fijo${fijosActivos.length === 1 ? '' : 's'} activo${fijosActivos.length === 1 ? '' : 's'}`
    : 'Sin gastos fijos activos';
  $('presupuesto-resumen-variable').textContent = gs(variables);
  const elDisponible = $('presupuesto-resumen-disponible');
  elDisponible.textContent = gs(disponible);
  elDisponible.className = `monto-medio${disponible < 0 ? ' texto-danger' : ''}`;

  const ayudaTotal = $('presupuesto-total-ayuda');
  if (ayudaTotal) {
    const configurado = Number(s.presupuesto || 0);
    const ingreso = Number(s.ingresoMensual || 0);
    if (configurado > 0) {
      ayudaTotal.textContent = 'Es el techo mensual que fijaste. Los gastos fijos y los gastos variables se descuentan de este presupuesto.';
    } else if (ingreso > 0) {
      ayudaTotal.textContent = `Como está en 0, se usa tu ingreso mensual (${gs(ingreso)}); podés fijar un techo propio escribiendo un monto.`;
    } else if (efectivo > 0) {
      ayudaTotal.textContent = `Como está en 0, se usan los ingresos registrados este mes (${gs(efectivo)}).`;
    } else {
      ayudaTotal.textContent = 'Es el techo que querés gastar por mes. Si lo dejás en 0, se usa tu ingreso mensual o los ingresos registrados en el mes.';
    }
  }

  const mapa = presupuestosCategoriaNormalizados(estado);
  const filas = resumenPresupuestosCategoria(estado, mes);
  const asignado = filas.reduce((acc, f) => acc + f.limite, 0);
  $('presupuesto-asignado').textContent = `Asignado: ${gs(asignado)}${efectivo > 0 ? ` de ${gs(efectivo)}` : ''}`;

  const catsGasto = obtenerCategorias(estado, 'gasto');
  const ocupadas = new Set(Object.keys(mapa).filter((nombre) => Math.round(Number(mapa[nombre]) || 0) > 0));
  const disponibles = catsGasto.filter((c) => !ocupadas.has(c.nombre));
  const sel = $('presupuesto-nueva-categoria');
  const anterior = sel.value;
  sel.innerHTML = disponibles.length
    ? disponibles.map((c) => `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`).join('')
    : '<option value="">Sin categorías disponibles</option>';
  if (disponibles.some((c) => c.nombre === anterior)) sel.value = anterior;
  $('crear-presupuesto').disabled = disponibles.length === 0;
  $('presupuesto-crear-ayuda').textContent = disponibles.length
    ? 'Elegí una categoría de gasto y su límite mensual. Después podés editar el monto o quitar el presupuesto.'
    : (catsGasto.length
      ? 'Todas las categorías de gasto activas ya tienen presupuesto. Podés editar su límite abajo o crear una categoría nueva en Ajustes.'
      : 'No hay categorías de gasto activas. Creá una en Ajustes para asignarle un presupuesto.');

  const lista = $('lista-presupuestos');
  if (!filas.length) {
    lista.innerHTML = '<p class="texto-small">Todavía no creaste presupuestos por categoría. Asigná un límite a Alimentos, Transporte o la categoría que quieras controlar.</p>';
    return;
  }
  lista.innerHTML = filas.map((f) => {
    const pct = Math.min(100, f.progreso).toFixed(1);
    const detalle = f.excedido ? `Excedido por ${gs(f.exceso)}` : `Resta ${gs(Math.max(0, f.restante))}`;
    const porcentaje = Math.round((f.gastado / f.limite) * 100);
    const inactiva = f.activa ? '' : ' <span class="badge">Inactiva</span>';
    return `<div class="presupuesto-card" data-presupuesto-cat="${esc(f.nombre)}">
      <div class="presupuesto-card-top">
        <div class="presupuesto-card-info">
          <div class="presupuesto-card-nombre"><strong>${esc(f.nombre)}</strong>${inactiva}</div>
          <div class="texto-small">Gastado ${gs(f.gastado)} de ${gs(f.limite)} · ${detalle}</div>
        </div>
        <div class="presupuesto-card-acciones">
          <div class="dinero-campo presupuesto-editar">
            <input class="input input-dinero" type="text" inputmode="numeric" autocomplete="off"
              data-presupuesto-monto="${esc(f.nombre)}" value="${esc(formatearMiles(f.limite))}"
              aria-label="Límite mensual para ${esc(f.nombre)}" />
            <span class="dinero-sufijo" aria-hidden="true">Gs</span>
          </div>
          <button class="btn-texto" type="button" data-presupuesto-quitar="${esc(f.nombre)}">Quitar</button>
        </div>
      </div>
      <div class="barra-progreso${f.excedido ? ' excedida' : ''}">
        <div class="barra-progreso-relleno" style="width:${pct}%"></div>
      </div>
      <div class="texto-small">${porcentaje}% usado${f.excedido ? ' · límite superado' : ''}</div>
    </div>`;
  }).join('');
}
