import { $, esc, aviso, descargar } from '../ui.js';
import { app } from '../estado.js';
import { todasCategorias, hoyISO } from '../calculos.js';

export function sincronizarAjustes() {
  const s = app.estado.settings;
  $('aj-nombre').value = s.nombre || '';
  $('aj-presupuesto').value = s.presupuesto || '';
  $('aj-clave').value = '';
  $('presupuestos-categoria').innerHTML = todasCategorias(app.estado).map((c) => `
    <div class="fila-2" style="align-items:center">
      <label class="texto-small" for="pc-${esc(c.id)}">${esc(c.nombre)}</label>
      <input class="input precio" id="pc-${esc(c.id)}" data-cat="${esc(c.nombre)}" type="number" min="0" step="1000" inputmode="numeric" placeholder="0" value="${Number((s.presupuestosCategoria || {})[c.nombre] || 0) || ''}" />
    </div>`).join('');
  renderizarCategoriasAdmin();
}

// Lista las categorías personalizables (con sus datos de icono/color).
export function renderizarCategoriasAdmin() {
  const cont = $('lista-categorias');
  if (!cont) return;
  const lista = todasCategorias(app.estado);
  cont.innerHTML = lista.map((c) => `
    <div class="fila-2 cat-fila" data-cat-id="${esc(c.id)}" style="align-items:center; gap:12px">
      <div class="campo">
        <label class="texto-small">Icono</label>
        <span class="texto-small" data-cat-icono-preview="${esc(c.id)}">${c.icono ? `<img src="${esc(c.icono)}" alt="Icono" style="max-width:24px;max-height:24px">` : 'Sin icono'}</span>
        <input type="file" accept="image/*" class="oculto" data-cat-icono="${esc(c.id)}" id="cat-icono-${esc(c.id)}" />
        <label for="cat-icono-${esc(c.id)}" class="btn-texto">Elegir</label>
      </div>
      <div class="campo">
        <label class="texto-small">Color</label>
        <input type="color" data-cat-color="${esc(c.id)}" value="${esc(c.color || '#0E8A47')}" />
      </div>
      <div class="campo">
        <label class="texto-small">Nombre</label>
        <input class="input" value="${esc(c.nombre)}" data-cat-nombre="${esc(c.id)}" />
      </div>
      <div class="campo">
        <button class="btn btn-secundario" data-cat-toggle="${esc(c.id)}" type="button">${c.activo ? 'Desactivar' : 'Activar'}</button>
      </div>
      <div class="campo">
        <button class="btn-texto" data-cat-borrar="${esc(c.id)}" type="button">Borrar</button>
      </div>
    </div>`).join('');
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
