import { $, esc, aviso, descargar } from '../ui.js';
import { app } from '../estado.js';
import { CATEGORIAS, hoyISO } from '../calculos.js';

export function sincronizarAjustes() {
  const s = app.estado.settings;
  $('aj-nombre').value = s.nombre || '';
  $('aj-presupuesto').value = s.presupuesto || '';
  $('aj-clave').value = '';
  $('presupuestos-categoria').innerHTML = CATEGORIAS.map((c) => `
    <div class="fila-2" style="align-items:center">
      <label class="texto-small" for="pc-${esc(c)}">${esc(c)}</label>
      <input class="input precio" id="pc-${esc(c)}" data-cat="${esc(c)}" type="number" min="0" step="1000" inputmode="numeric" placeholder="0" value="${Number((s.presupuestosCategoria || {})[c] || 0) || ''}" />
    </div>`).join('');
}

export function exportarJSON() {
  const estado = app.estado;
  const copia = { settings: { ...estado.settings, pin: estado.settings.pin ? { activo: true } : null }, movimientos: estado.movimientos, recurrentes: estado.recurrentes };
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
