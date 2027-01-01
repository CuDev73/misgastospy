import { excesoReserva, reservaTotal, hoyISO } from './calculos.js';
import { icono } from './iconos.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const gs = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : 'Gs ' + new Intl.NumberFormat('es-PY').format(Math.round(Number(n))));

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
  if (!el) return;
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

/* ---------- Iconos pixel ---------- */

export function pintarIconos(raiz = document) {
  raiz.querySelectorAll('[data-icono]').forEach((el) => {
    if (el.dataset.iconoPintado === el.dataset.icono) return;
    el.innerHTML = icono(el.dataset.icono);
    el.dataset.iconoPintado = el.dataset.icono;
    el.classList.add('ico');
  });
}

/* ---------- Modales propios (reemplazan alert/confirm/prompt nativos) ---------- */

let modalActivo = null;

function asegurarTecladoModal() {
  if (asegurarTecladoModal.instalado) return;
  asegurarTecladoModal.instalado = true;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalActivo) {
      e.preventDefault();
      modalActivo.cerrar();
    }
  });
}

/**
 * Abre un modal propio centrado. Devuelve { el, fondo, cerrar }.
 * `onCerrar` se ejecuta una sola vez al cerrar (por botón, fondo, Escape o api.cerrar).
 */
export function abrirModal({ titulo = '', html = '', acciones = '', onCerrar = null, ancho = '' } = {}) {
  asegurarTecladoModal();
  if (modalActivo) modalActivo.cerrar();
  const fondo = document.createElement('div');
  fondo.className = 'modal-fondo';
  fondo.innerHTML = `<div class="modal-caja ${ancho}" role="dialog" aria-modal="true" aria-label="${esc(titulo || 'Ventana')}">
    <div class="modal-cabeza">
      <h2 class="texto-h2">${esc(titulo)}</h2>
      <button class="btn-icono modal-x" type="button" aria-label="Cerrar" data-modal-x>✕</button>
    </div>
    <div class="modal-cuerpo pila">${html}</div>
    ${acciones ? `<div class="modal-acciones">${acciones}</div>` : ''}
  </div>`;
  pintarIconos(fondo);
  document.body.appendChild(fondo);
  document.documentElement.classList.add('con-modal');
  const api = { fondo, el: fondo.querySelector('.modal-caja'), cerrado: false };
  api.cerrar = () => {
    if (api.cerrado) return;
    api.cerrado = true;
    fondo.remove();
    if (modalActivo === api) modalActivo = null;
    if (!document.querySelector('.modal-fondo:not(.oculto)')) document.documentElement.classList.remove('con-modal');
    try { if (typeof onCerrar === 'function') onCerrar(); } catch (err) { console.error(err); }
  };
  fondo.addEventListener('click', (e) => { if (e.target === fondo) api.cerrar(); });
  fondo.querySelector('[data-modal-x]').addEventListener('click', () => api.cerrar());
  modalActivo = api;
  return api;
}

export function confirmar({
  titulo = 'Confirmar',
  mensaje = '',
  textoOk = 'Confirmar',
  textoCancelar = 'Cancelar',
  peligro = false,
} = {}) {
  return new Promise((resolve) => {
    let resuelto = false;
    const fin = (v) => { if (resuelto) return; resuelto = true; resolve(v); };
    const html = `<p class="texto-modal">${esc(mensaje).replace(/\n/g, '<br>')}</p>`;
    const acciones = `<button class="btn btn-secundario" type="button" data-modal-cancelar>${esc(textoCancelar)}</button>
      <button class="btn ${peligro ? 'btn-peligro' : 'btn-primario'}" type="button" data-modal-ok>${esc(textoOk)}</button>`;
    const modal = abrirModal({ titulo, html, acciones, onCerrar: () => fin(false) });
    const ok = modal.el.querySelector('[data-modal-ok]');
    modal.el.querySelector('[data-modal-cancelar]').addEventListener('click', () => { fin(false); modal.cerrar(); });
    ok.addEventListener('click', () => { fin(true); modal.cerrar(); });
    ok.focus();
  });
}

export function promptModal({
  titulo = 'Ingresá un dato',
  mensaje = '',
  valor = '',
  tipo = 'text',
  placeholder = '',
  textoOk = 'Aceptar',
  textoCancelar = 'Cancelar',
  soloLectura = false,
  validar = null,
} = {}) {
  return new Promise((resolve) => {
    let resuelto = false;
    const fin = (v) => { if (resuelto) return; resuelto = true; resolve(v); };
    const html = `${mensaje ? `<p class="texto-modal">${esc(mensaje)}</p>` : ''}
      <label class="campo"><span class="texto-small">${esc(titulo)}</span>
        <input id="modal-prompt-input" class="input" type="${esc(tipo)}" value="${esc(valor)}" placeholder="${esc(placeholder)}" autocomplete="off" ${soloLectura ? 'readonly' : ''} />
      </label>
      <p id="modal-prompt-error" class="texto-small texto-viejo oculto"></p>`;
    const acciones = `<button class="btn btn-secundario" type="button" data-modal-cancelar>${esc(textoCancelar)}</button>
      <button class="btn btn-primario" type="button" data-modal-ok>${esc(textoOk)}</button>`;
    const modal = abrirModal({
      titulo,
      html,
      acciones,
      onCerrar: () => { if (!modal.cerradoOk) fin(null); },
    });
    const input = modal.el.querySelector('#modal-prompt-input');
    const err = modal.el.querySelector('#modal-prompt-error');
    const aceptar = () => {
      const v = input.value;
      if (typeof validar === 'function') {
        const r = validar(v);
        if (r) { err.textContent = r; err.classList.remove('oculto'); input.focus(); return; }
      }
      modal.cerradoOk = true;
      fin(v);
      modal.cerrar();
    };
    modal.el.querySelector('[data-modal-cancelar]').addEventListener('click', () => { fin(null); modal.cerrar(); });
    modal.el.querySelector('[data-modal-ok]').addEventListener('click', aceptar);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); aceptar(); } });
    setTimeout(() => { input.focus(); if (!soloLectura) input.select?.(); }, 0);
  });
}

/* ---------- Ayuda global (icono ⓘ/? por sección) ---------- */

export const AYUDAS = {
  inicio: {
    titulo: 'Inicio',
    html: `<p>Tu resumen del mes de un vistazo.</p>
      <ul class="lista-ayuda">
        <li><strong>Disponible del mes:</strong> presupuesto menos gastos fijos comprometidos y gastos variables. Si desactivás el presupuesto, acá se muestra tu <strong>balance del mes</strong> (ingresos − gastos).</li>
        <li><strong>Gastado e ingresos:</strong> totales de los movimientos de este mes.</li>
        <li><strong>Fijos del mes:</strong> cuánto se te va en los pagos que se repiten; para verlos o editarlos entrá a <strong>Gastos fijos</strong> en la barra de abajo.</li>
        <li><strong>Últimos movimientos:</strong> los 5 registros más recientes.</li>
      </ul>`,
  },
  movimientos: {
    titulo: 'Movimientos',
    html: `<p>Acá se guardan todos tus gastos e ingresos, a mano o desde un ticket.</p>
      <ul class="lista-ayuda">
        <li>Tocá el botón naranja <strong>+</strong>: primero elegís <strong>Egreso</strong> o <strong>Ingreso</strong> y después se abre el formulario.</li>
        <li><strong>Ticket</strong> lee la foto en tu celular y te muestra los datos para revisar antes de guardar.</li>
        <li>La pestaña <strong>Resumen</strong> muestra la comparación con el mes anterior, el ritmo de gasto y el saldo proyectado.</li>
      </ul>`,
  },
  ticket: {
    titulo: 'Leer ticket o QR',
    html: `<p>Sacá una foto del ticket o elegila de la galería. El OCR se ejecuta en tu dispositivo, sin subir la imagen.</p>
      <ul class="lista-ayuda">
        <li>Revisá siempre comercio, fecha, total y categoría antes de guardar.</li>
        <li>Si el ticket trae un <strong>QR KuDE</strong>, se lee y completa el total y la fecha de emisión.</li>
        <li>Si la suma de los ítems no coincide con el total, el campo se marca en ámbar para que lo confirmes.</li>
      </ul>`,
  },
  presupuesto: {
    titulo: 'Presupuesto',
    html: `<p>El presupuesto es el techo mensual que decidís para tus gastos. Sirve para saber cuánto podés gastar sin quedarte corto.</p>
      <ul class="lista-ayuda">
        <li><strong>Presupuesto mensual:</strong> el total disponible para el mes. Si queda en 0, se usa tu ingreso mensual.</li>
        <li><strong>Es opcional:</strong> podés desactivarlo con el botón «Desactivar presupuesto» y anotar gastos e ingresos sin techo; en Inicio verás tu balance real del mes.</li>
        <li><strong>Gastos fijos:</strong> son pagos que se repiten (alquiler, servicios, suscripciones). Se descuentan del presupuesto tengan o no un movimiento anotado.</li>
        <li><strong>Gastos variables:</strong> los gastos del día a día que cargás en Movimientos.</li>
        <li><strong>Por categoría:</strong> límites opcionales para controlar rubros como Alimentos o Transporte.</li>
      </ul>`,
  },
  fijos: {
    titulo: 'Gastos fijos',
    html: `<p>Son los pagos que se repiten cada mes o con otra frecuencia: alquiler, luz, agua, internet, suscripciones o ingresos recurrentes.</p>
      <ul class="lista-ayuda">
        <li>Se descuentan del disponible del mes según su frecuencia.</li>
        <li>Podés confirmar el pago para registrarlo como movimiento, o activar el <strong>auto-post</strong> para que se anote solo una vez por período.</li>
        <li>Cada fijo tiene su propio recordatorio configurable.</li>
        <li>Podés crear un gasto fijo desde el formulario de esta vista, desde <strong>Primeros pasos</strong> o al terminar la guía inicial.</li>
      </ul>`,
  },
  ahorros: {
    titulo: 'Ahorros',
    html: `<p>Una meta de ahorro es un objetivo con un monto a alcanzar, por ejemplo un viaje o un fondo de emergencia.</p>
      <ul class="lista-ayuda">
        <li><strong>Seguimiento:</strong> registra aportes y retiros y muestra el progreso, sin descontar de tu disponible del mes.</li>
        <li><strong>Reservado:</strong> además separa ese dinero del disponible real para que no lo gastes sin querer.</li>
        <li>En cada tarjeta podés <strong>+ Aportar</strong> o <strong>− Retirar</strong> con fecha de hoy.</li>
        <li>Al editar una meta podés pausarla, cambiar su modo, archivarla o eliminarla.</li>
      </ul>`,
  },
  ajustes: {
    titulo: 'Ajustes',
    html: `<p>Personalizá tu perfil, las categorías, la apariencia, la contraseña, las copias de respaldo y el apoyo al proyecto.</p>
      <p>Todo se guarda solo en este dispositivo.</p>`,
  },
  categorias: {
    titulo: 'Categorías',
    html: `<p>Las categorías agrupan tus gastos e ingresos. Podés renombrarlas, cambiarles el icono o color, activarlas o desactivarlas.</p>
      <p>Viven en Ajustes porque se configuran cada tanto; igual las tenés a mano desde Presupuesto con el botón «Categorías».</p>
      <p>Una categoría desactivada sigue en el historial pero no aparece al cargar nuevos movimientos. Si una categoría se usa en movimientos o fijos no se puede borrar.</p>`,
  },
  apariencia: {
    titulo: 'Apariencia',
    html: `<p>Elegí modo claro, oscuro o el del sistema, la paleta de colores y el nombre o ícono de la app.</p>`,
  },
  clave: {
    titulo: 'Contraseña y respaldo',
    html: `<p>La contraseña cifra tus datos con AES-GCM en este dispositivo. Si la olvidás no se pueden recuperar.</p>
      <p>Exportá una copia JSON antes de cambiar de celular. Las copias CSV sirven para abrir tus movimientos en una planilla.</p>`,
  },
  apoyo: {
    titulo: 'Apoyá el proyecto',
    html: `<p>Mis gastos es gratuito y sin anuncios. Si te sirve, podés colaborar con una transferencia directa a los datos de abajo.</p>
      <p>Los cambios y mejoras se publican en la web de GitHub: <strong>cudev73.github.io/misgastospy</strong>.</p>`,
  },
  guia: {
    titulo: 'Guía rápida',
    html: `<ol class="lista-ayuda">
        <li>Para anotar algo tocá el botón naranja <strong>+</strong>: elegís <strong>Egreso</strong> o <strong>Ingreso</strong> y se abre el formulario.</li>
        <li>En <strong>Presupuesto</strong> poné el techo mensual para tus gastos (o desactivalo si preferís anotar sin límite). Los gastos fijos salen de ese techo.</li>
        <li>En <strong>Gastos fijos</strong> anotá alquiler, servicios o suscripciones que se repiten todos los meses. También podés crearlos desde <strong>Primeros pasos</strong>.</li>
        <li>Si querés guardar para algo, creá una <strong>meta de ahorro</strong> en Ahorros.</li>
        <li>Las categorías y el resto de la configuración están en <strong>Ajustes</strong> (icono de engranaje de arriba).</li>
      </ol>`,
  },
  instalar: {
    titulo: 'Instalar y usar sin conexión',
    html: `<ul class="lista-ayuda">
        <li><strong>Android (Chrome):</strong> menú ⋮ → «Agregar a pantalla de inicio».</li>
        <li><strong>iPhone (Safari):</strong> Compartir → «Agregar a pantalla de inicio».</li>
        <li><strong>Computadora:</strong> ícono de instalación en la barra de direcciones.</li>
        <li>Después de la primera carga (incluido el motor OCR) funciona sin internet.</li>
        <li>Tus datos y fotos quedan en tu dispositivo; no se suben a ningún servidor.</li>
      </ul>`,
  },
};

export function abrirAyuda(clave) {
  const a = AYUDAS[clave];
  if (!a) return;
  const modal = abrirModal({
    titulo: `Ayuda · ${a.titulo}`,
    html: `<div class="ayuda-contenido">${a.html}</div>`,
    acciones: `<button class="btn btn-primario" type="button" data-modal-ok>Entendido</button>`,
  });
  const ok = modal.el.querySelector('[data-modal-ok]');
  ok.addEventListener('click', () => modal.cerrar());
  ok.focus();
}

export function fechaHoyTexto() { return hoyISO(); }
