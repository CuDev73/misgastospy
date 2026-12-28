import { excesoReserva, reservaTotal } from './calculos.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const gs = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : '₲ ' + new Intl.NumberFormat('es-PY').format(Math.round(Number(n))));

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
