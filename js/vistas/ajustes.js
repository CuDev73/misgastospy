import { $, esc, aviso, descargar } from '../ui.js';
import { app } from '../estado.js';
import { todasCategorias, hoyISO } from '../calculos.js';

export function sincronizarAjustes() {
  const s = app.estado.settings;
  $('aj-nombre').value = s.nombre || '';
  $('aj-usuario').value = s.usuario || '';
  $('aj-ingreso').value = s.ingresoMensual || '';
  $('aj-presupuesto').value = s.presupuesto || '';
  $('aj-clave').value = '';
  const catsGasto = todasCategorias(app.estado).filter((c) => c.tipo === 'gasto' && c.activo);
  $('presupuestos-categoria').innerHTML = catsGasto.length
    ? catsGasto.map((c) => `
      <div class="presupuesto-fila">
        <label for="pc-${esc(c.id)}">${esc(c.nombre)}</label>
        <input class="input precio" id="pc-${esc(c.id)}" data-cat="${esc(c.nombre)}" type="number" min="0" step="1000" inputmode="numeric" placeholder="0" value="${Number((s.presupuestosCategoria || {})[c.nombre] || 0) || ''}" />
      </div>`).join('')
    : '<p class="texto-small">No hay categorías de gasto activas.</p>';
  renderizarCategoriasAdmin();
}

// Lista las categorías personalizables agrupadas por tipo, en tarjetas compactas.
export function renderizarCategoriasAdmin() {
  const cont = $('lista-categorias');
  if (!cont) return;
  const lista = todasCategorias(app.estado);
  const grupos = [{ tipo: 'gasto', titulo: 'Gastos' }, { tipo: 'ingreso', titulo: 'Ingresos' }];
  cont.innerHTML = grupos.map(({ tipo, titulo }) => {
    const cats = lista.filter((c) => c.tipo === tipo);
    return `<div class="cat-grupo">
      <h3 class="texto-h3 cat-grupo-titulo">${titulo} <span class="muted">· ${cats.filter((c) => c.activo).length} activas de ${cats.length}</span></h3>
      <div class="cat-grupo-lista">${cats.map((c) => {
        const iconoId = `cat-icono-${c.id}`;
        return `<div class="cat-card${c.activo ? '' : ' inactiva'}" data-cat-id="${esc(c.id)}">
          <div class="cat-card-top">
            <label class="cat-icono-btn" for="${esc(iconoId)}" title="Cambiar icono">
              ${c.icono ? `<img src="${esc(c.icono)}" alt="Icono de ${esc(c.nombre)}" />` : '<span aria-hidden="true">＋</span>'}
            </label>
            <input type="file" accept="image/*" class="oculto" data-cat-icono="${esc(c.id)}" id="${esc(iconoId)}" aria-label="Icono de ${esc(c.nombre)}" />
            <input type="color" class="cat-color-input" data-cat-color="${esc(c.id)}" value="${esc(c.color || '#0E8A47')}" aria-label="Color de ${esc(c.nombre)}" />
            <input class="input cat-nombre-input" value="${esc(c.nombre)}" data-cat-nombre="${esc(c.id)}" aria-label="Nombre de ${esc(c.nombre)}" maxlength="32" />
          </div>
          <div class="cat-card-acciones">
            <span class="badge cat-tipo-tag">${c.activo ? 'Activa' : 'Inactiva'}</span>
            <button class="btn-texto" data-cat-toggle="${esc(c.id)}" type="button">${c.activo ? 'Desactivar' : 'Activar'}</button>
            <button class="btn-texto" data-cat-borrar="${esc(c.id)}" type="button">Borrar</button>
          </div>
        </div>`;
      }).join('')}</div>
    </div>`;
  }).join('');
}

export function exportarJSON() {
  const estado = app.estado;
  const copia = {
    settings: { ...estado.settings, pin: estado.settings.pin ? { activo: true } : null },
    movimientos: estado.movimientos,
    recurrentes: estado.recurrentes,
    categorias: estado.categorias || [],
    metasAhorro: estado.metasAhorro || [],
    operacionesAhorro: estado.operacionesAhorro || [],
    eventosAhorro: estado.eventosAhorro || [],
  };
  descargar(`gastos-${hoyISO()}.json`, JSON.stringify(copia, null, 2), 'application/json');
  aviso('Copia JSON descargada.');
}

export function exportarCSV() {
  const head = 'fecha;tipo;monto_gs;comercio;categoria;notas;origen';
  const filas = app.estado.movimientos.map((m) => [m.fecha, m.tipo, m.monto, m.comercio, m.categoria, m.notas, m.origen]
    .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'));
  descargar(`gastos-${hoyISO()}.csv`, '\ufeff' + [head, ...filas].join('\n'), 'text/csv;charset=utf-8');
  aviso('Copia CSV descargada.');
}
