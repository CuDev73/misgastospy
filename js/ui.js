import { excesoReserva, reservaTotal } from './calculos.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const gs = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : '₲ ' + new Intl.NumberFormat('es-PY').format(Math.round(Number(n))));

// Formato de miles en vivo para los campos de dinero: 100000 -> 100.000
export function formatearMiles(valor) {
  const digitos = String(valor ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
  if (!digitos) return '';
  return digitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parsearMonto(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? Math.round(valor) : 0;
  const digitos = String(valor ?? '').replace(/\D/g, '');
  if (!digitos) return 0;
  const n = Number(digitos);
  return Number.isFinite(n) ? n : 0;
}

// Escribe un valor monetario ya formateado en un input (0 se muestra vacío).
export function ponerMonto(input, valor) {
  const el = typeof input === 'string' ? $(input) : input;
  if (!el) return;
  const n = parsearMonto(valor);
  el.value = n > 0 ? formatearMiles(n) : '';
}

function formatearCampoDinero(input) {
  const original = input.value;
  const caret = input.selectionStart ?? original.length;
  const digitosAntes = original.slice(0, caret).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const formateado = formatearMiles(original);
  if (formateado === original) return;
  input.value = formateado;
  if (document.activeElement !== input || typeof input.setSelectionRange !== 'function') return;
  let pos = formateado.length;
  if (digitosAntes.length === 0) {
    pos = 0;
  } else {
    let vistos = 0;
    for (let i = 0; i < formateado.length; i++) {
      if (/\d/.test(formateado[i])) vistos++;
      if (vistos >= digitosAntes.length) { pos = i + 1; break; }
    }
  }
  try { input.setSelectionRange(pos, pos); } catch { /* algunos tipos de input no permiten selección */ }
}

export function instalarFormatoDinero() {
  if (typeof document === 'undefined' || document.documentElement.dataset.formatoDinero) return;
  document.documentElement.dataset.formatoDinero = '1';
  document.addEventListener('input', (e) => {
    const input = e.target?.closest?.('input.input-dinero');
    if (input) formatearCampoDinero(input);
  });
}

export function etiquetaAviso(dias) {
  const n = Number(dias);
  if (!Number.isFinite(n) || n < 0) return 'Sin aviso';
  if (n === 0) return 'El mismo día';
  return `${n} día${n === 1 ? '' : 's'} antes`;
}

export function aviso(texto) {
  const el = $('aviso');
  el.textContent = texto;
  el.classList.remove('oculto');
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => el.classList.add('oculto'), 3600);
}

// Aviso persistente e independiente del toast: reservas de ahorro sin cubrir.
export function actualizarAvisoReservas(estado) {
  if (typeof document === 'undefined') return;
  const el = $('banner-reservas');
  if (!el || !estado) return;
  const exceso = reservaTotal(estado) > 0 ? excesoReserva(estado) : 0;
  if (exceso > 0) {
    el.textContent = `Atención: hay ${gs(exceso)} de reservas sin cubrir. Revisá tu presupuesto, ingresos o metas reservadas.`;
    el.classList.remove('oculto');
  } else {
    el.textContent = '';
    el.classList.add('oculto');
  }
}

export function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function reducirImagen(archivo, maxLado = 128) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(archivo);
    img.onload = () => {
      const esc0 = Math.min(1, maxLado / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * esc0);
      canvas.height = Math.round(img.height * esc0);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Imagen inválida')); };
    img.src = url;
  });
}

export function tablaHtml(lista, completa = true) {
  if (!lista.length) return '<p class="texto-small">No hay movimientos con este filtro.</p>';
  return `<div class="tabla-scroll"><table class="tabla">
    <thead><tr><th>Comercio / Concepto</th>${completa ? '<th>Fecha</th><th>Origen</th><th>Estado</th><th>Categoría</th>' : ''}<th class="derecha">Monto</th>${completa ? '<th></th>' : ''}</tr></thead>
    <tbody>${lista.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map((m) => `
      <tr>
        <td><strong>${esc(m.comercio || m.categoria)}</strong>${m.notas ? `<div class="texto-small">${esc(String(m.notas).slice(0, 90))}</div>` : ''}</td>
        ${completa ? `<td>${esc(m.fecha)}</td>
          <td><span class="badge">${m.origen === 'ticket' ? 'OCR' : (m.origen === 'recurrente' ? 'Recurrente' : 'Manual')}</span></td>
          <td>${m.origen === 'ticket'
            ? (m.confianza === 'revisado' ? '<span class="badge badge-warn">Revisar suma</span>' : '<span class="badge badge-ok">Coherente</span>')
            : '<span class="muted">—</span>'}</td>
          <td>${esc(m.categoria)}</td>` : ''}
        <td class="derecha ${m.tipo === 'ingreso' ? 'texto-ok' : 'texto-egreso'}">${m.tipo === 'ingreso' ? '+' : '−'}${gs(m.monto)}</td>
        ${completa ? `<td class="derecha"><button class="btn-texto" data-borrar="${esc(m.id)}" type="button">Borrar</button></td>` : ''}
      </tr>`).join('')}
    </tbody></table></div>`;
}
