import { $, esc, gs, ponerMonto, formatearMiles } from '../ui.js';
import { app } from '../estado.js';
import {
  hoyISO, presupuestoMensual, comprometidoMes, movsDelMes, sumaTipo,
  obtenerCategorias, presupuestosCategoriaNormalizados, resumenPresupuestosCategoria,
  usaPresupuesto,
} from '../calculos.js';

export function renderPresupuesto() {
  const estado = app.estado;
  const s = estado.settings || {};
  const mes = hoyISO().slice(0, 7);
  const activo = usaPresupuesto(estado);
  $('contenido-presupuesto')?.classList.toggle('oculto', !activo);
  $('presupuesto-desactivado')?.classList.toggle('oculto', activo);
  $('desactivar-presupuesto')?.classList.toggle('oculto', !activo);
  if (!activo) return;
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
    if (configurado > 0) ayudaTotal.textContent = 'Techo mensual para tus gastos.';
    else if (efectivo > 0) ayudaTotal.textContent = `En 0 se usa tu ingreso mensual (${gs(efectivo)}).`;
    else ayudaTotal.textContent = 'En 0 se usa tu ingreso mensual o los ingresos del mes.';
  }

  // Gráfico de distribución del presupuesto (barra apilada + leyenda)
  const barra = $('presupuesto-grafico-barra');
  if (barra) {
    const fijosG = Math.max(0, comprometido);
    const varsG = Math.max(0, variables);
    const dispG = Math.max(0, disponible);
    const excesoG = Math.max(0, -disponible);
    const estado = $('presupuesto-grafico-estado');
    if (efectivo <= 0 && fijosG <= 0 && varsG <= 0) {
      barra.innerHTML = '<div class="gbarra-vacia">Sin presupuesto</div>';
      estado.textContent = 'Configurá tu techo mensual';
    } else {
      const base = Math.max(fijosG + varsG + dispG + excesoG, 1);
      const seg = [];
      if (fijosG > 0) seg.push(`<span class="seg-fijos" style="width:${(fijosG / base * 100).toFixed(2)}%" title="Gastos fijos: ${gs(fijosG)}"></span>`);
      if (varsG > 0) seg.push(`<span class="seg-variable" style="width:${(varsG / base * 100).toFixed(2)}%" title="Gastos variables: ${gs(varsG)}"></span>`);
      if (dispG > 0) seg.push(`<span class="seg-disponible" style="width:${(dispG / base * 100).toFixed(2)}%" title="Disponible: ${gs(dispG)}"></span>`);
      if (excesoG > 0) seg.push(`<span class="seg-exceso" style="width:${(excesoG / base * 100).toFixed(2)}%" title="Excedido: ${gs(excesoG)}"></span>`);
      barra.innerHTML = seg.join('');
      estado.textContent = excesoG > 0
        ? `Excedido por ${gs(excesoG)}`
        : (efectivo > 0 ? `${Math.round(((fijosG + varsG) / efectivo) * 100)}% comprometido` : 'Presupuesto en 0');
    }
    $('presupuesto-grafico-fijos').textContent = gs(fijosG);
    $('presupuesto-grafico-variable').textContent = gs(varsG);
    $('presupuesto-grafico-disponible').textContent = gs(dispG);
    $('presupuesto-grafico-exceso').textContent = gs(excesoG);
    $('presupuesto-grafico-exceso-item').classList.toggle('oculto', excesoG <= 0);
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
  const ayudaCrear = $('presupuesto-crear-ayuda');
  if (ayudaCrear) {
    ayudaCrear.textContent = disponibles.length
      ? 'Elegí una categoría y su límite mensual.'
      : (catsGasto.length
        ? 'Todas las categorías ya tienen límite. Editalos abajo.'
        : 'Creá categorías de gasto en Ajustes.');
  }

  const lista = $('lista-presupuestos');
  if (!filas.length) {
    lista.innerHTML = '<p class="texto-small">Todavía no creaste presupuestos por categoría. Elegí una arriba y asignale un límite.</p>';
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
