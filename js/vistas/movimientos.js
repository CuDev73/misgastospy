import { $, esc, gs, aviso, tablaHtml, ponerMonto } from '../ui.js';
import { app } from '../estado.js';
import { FRECUENCIAS, hoyISO, sugerirCategoria, obtenerCategorias, todasCategorias } from '../calculos.js';
import { iniciarEscanerQR, parsearQRKuDE } from '../qr.js';
import { renderResumen } from './resumen.js';
export function renderMovimientos() {
  const q = ($('buscar-mov').value || '').toLowerCase().trim();
  const lista = app.estado.movimientos.filter((m) => {
    if (app.filtroMov === 'gasto' || app.filtroMov === 'ingreso') return m.tipo === app.filtroMov;
    if (app.filtroMov === 'ticket') return m.origen === 'ticket';
    return true;
  }).filter((m) => !q || `${m.comercio} ${m.categoria} ${m.notas} ${m.fecha}`.toLowerCase().includes(q));
  $('tabla-movimientos').innerHTML = tablaHtml(lista, true);
}

function opcionesCategorias(estado, tipo) {
  return obtenerCategorias(estado, tipo).map((c) => `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`).join('');
}

export function llenarCategoriasFijo(seleccionada = null) {
  const sel = $('f-categoria');
  if (!sel) return;
  const tipo = $('f-tipo')?.value === 'ingreso' ? 'ingreso' : 'gasto';
  const cats = obtenerCategorias(app.estado, tipo);
  const actual = seleccionada ?? sel.value;
  sel.innerHTML = cats.map((c) => `<option value="${esc(c.nombre)}">${esc(c.nombre)}</option>`).join('');
  if (actual && cats.some((c) => c.nombre === actual)) {
    sel.value = actual;
  } else if (actual) {
    // Conserva la categoría actual si quedó inactiva, para no cambiarla al editar.
    const cat = todasCategorias(app.estado).find((c) => c.nombre === actual && c.tipo === tipo);
    if (cat) {
      const opt = document.createElement('option');
      opt.value = cat.nombre;
      opt.textContent = `${cat.nombre} (inactiva)`;
      sel.appendChild(opt);
      sel.value = cat.nombre;
    }
  }
}

export function llenarCategorias() {
  // Usa las categorías personalizables (activas), separadas por tipo.
  $('m-categoria').innerHTML = (app.esIngreso ? opcionesCategorias(app.estado, 'ingreso') : opcionesCategorias(app.estado, 'gasto'));
  $('t-categoria').innerHTML = opcionesCategorias(app.estado, 'gasto');
  llenarCategoriasFijo();
  const selFrec = $('f-frecuencia');
  if (selFrec && !selFrec.options.length) {
    const ordenFrec = ['mensual', ...Object.keys(FRECUENCIAS).filter((f) => f !== 'mensual'), 'cada_x_dias'];
    selFrec.innerHTML = ordenFrec
      .map((f, i) => `<option value="${f}"${i === 0 ? ' selected' : ''}>${f === 'cada_x_dias' ? 'Cada X días' : f.charAt(0).toUpperCase() + f.slice(1)}</option>`).join('');
  }
}

export function aplicarTipoManual(tipo) {
  app.esIngreso = tipo === 'ingreso';
  $('m-tipo').value = app.esIngreso ? 'ingreso' : 'gasto';
  document.querySelectorAll('#selector-tipo .tipo-opcion').forEach((b) => {
    const activa = b.dataset.tipo === $('m-tipo').value;
    b.classList.toggle('activa', activa);
    b.setAttribute('aria-pressed', activa ? 'true' : 'false');
  });
  $('m-categoria').innerHTML = (app.esIngreso ? opcionesCategorias(app.estado, 'ingreso') : opcionesCategorias(app.estado, 'gasto'));
  if (!$('panel-alta').classList.contains('oculto') && !$('panel-manual').classList.contains('oculto')) {
    $('titulo-alta').textContent = app.esIngreso ? 'Nuevo ingreso' : 'Nuevo egreso';
  }
}

function pintarPestanasAlta(tab) {
  const esTicket = tab === 'ticket';
  document.querySelectorAll('#pestañas-alta .tab-sup').forEach((b) => b.classList.toggle('activa', b.dataset.tab === (esTicket ? 'ticket' : 'manual')));
  $('panel-manual').classList.toggle('oculto', esTicket);
  $('panel-ticket').classList.toggle('oculto', !esTicket);
  $('titulo-alta').textContent = esTicket ? 'Escanear ticket' : (app.esIngreso ? 'Nuevo ingreso' : 'Nuevo egreso');
}

export function mostrarTabAlta(tab) {
  const esTicket = tab === 'ticket';
  if (!esTicket) detenerEscanerQR();
  pintarPestanasAlta(esTicket ? 'ticket' : 'manual');
}

export function abrirAlta(tab = 'manual', tipo = null) {
  const esTicket = tab === 'ticket';
  $('panel-alta').classList.remove('oculto');
  document.documentElement.classList.add('con-modal');
  if (!esTicket) {
    aplicarTipoManual(tipo === 'ingreso' ? 'ingreso' : 'gasto');
    $('m-monto').value = '';
    $('m-comercio').value = '';
    $('m-fecha').value = hoyISO();
    $('m-comercio').dataset.tocado = '';
    const sugerida = sugerirCategoria($('m-comercio').value);
    const sel = $('m-categoria');
    if ([...sel.options].some((o) => o.value === sugerida)) sel.value = sugerida;
  }
  pintarPestanasAlta(esTicket ? 'ticket' : 'manual');
  const caja = $('panel-alta').querySelector('.modal-caja-alta');
  if (caja) caja.scrollTop = 0;
}

export function cerrarAlta() {
  detenerEscanerQR();
  $('panel-alta').classList.add('oculto');
  if (!document.querySelector('.modal-fondo:not(.oculto)')) document.documentElement.classList.remove('con-modal');
}

export function mostrarTabMov(tab) {
  app.movTab = tab;
  document.querySelectorAll('#tabs-mov button').forEach((b) => b.classList.toggle('activa', b.dataset.tabMov === tab));
  $('mov-lista').classList.toggle('oculto', tab !== 'lista');
  $('mov-resumen').classList.toggle('oculto', tab !== 'resumen');
  if (tab === 'resumen') renderResumen();
}

/* ---------- QR / ticket ---------- */
export function pintarQRCrudo(texto, qr) {
  $('qr-crudo').textContent = `QR crudo: ${texto}`;
  $('qr-crudo').classList.remove('oculto');
  const el = $('ticket-cdc');
  if (qr) {
    el.innerHTML = `QR KuDE reconocido · CDC <strong class="tabular">${esc(qr.cdc)}</strong><br>Emisión ${esc(qr.fecha || '—')} · RUC receptor ${esc(qr.rucReceptor || '—')} · RUC emisor ${esc(qr.rucEmisor)} · Total <strong class="tabular">${gs(qr.total)}</strong> · IVA ${gs(qr.totalIva)}<br><a href="https://ekuatia.set.gov.py/consultas/" target="_blank" rel="noopener" class="texto-ok">Consultar en e-Kuatia (DNIT)</a>`;
  } else {
    el.textContent = 'El QR se leyó, pero no es una URL KuDE de e-Kuatia reconocida. Solo se muestra el texto crudo.';
  }
  el.classList.remove('oculto');
}

export function actualizarCoherenciaTicket(r, qr) {
  const el = $('ticket-coherencia');
  const esperada = r ? (r.sumaEsperada ?? r.sumaCalculada) : null;
  const totalOCR = r?.total ?? null;
  if (qr) {
    const partes = [`QR KuDE: total ${gs(qr.total)}, emisión ${qr.fecha || '—'}, RUC receptor ${qr.rucReceptor || '—'}, RUC emisor ${qr.rucEmisor}.`];
    if (totalOCR != null && totalOCR !== qr.total) partes.push(`El OCR leyó ${gs(totalOCR)}; se usa el total del QR.`);
    let ok = false;
    if (esperada != null) {
      ok = Math.abs(esperada - qr.total) <= Math.max(50, qr.total * 0.01);
      partes.push(ok
        ? `La suma de los ítems del OCR (${gs(esperada)}) coincide con el total del QR. Confirmá igualmente.`
        : `La suma de los ítems del OCR (${gs(esperada)}) no coincide con el total del QR (${gs(qr.total)}). Revisá antes de guardar.`);
    } else {
      partes.push('No se pudo comprobar la suma de los ítems del OCR contra el QR; revisá antes de guardar.');
    }
    el.textContent = partes.join(' ');
    el.className = `texto-small ${ok ? 'texto-ok' : 'texto-warn'}`;
    return;
  }
  if (esperada != null && totalOCR != null) {
    const ok = Math.abs(esperada - totalOCR) <= Math.max(50, totalOCR * 0.01);
    const detalleIva = r.iva ? ` (IVA incluido: ${gs(r.iva)})` : '';
    el.textContent = ok
      ? `La suma de los ítems${detalleIva} coincide con el total. Confirmá igualmente los valores.`
      : `Revisá: la suma de los ítems${detalleIva} (${gs(esperada)}) no da el total (${gs(totalOCR)}). Corregí antes de guardar.`;
    el.className = `texto-small ${ok ? 'texto-ok' : 'texto-warn'}`;
  } else {
    el.textContent = 'No se pudo comprobar la suma. Revisá el total antes de guardar.';
    el.className = 'texto-small texto-warn';
  }
}

export function mostrarQR(texto, aplicar = true) {
  const qr = parsearQRKuDE(texto);
  app.qrActual = qr;
  pintarQRCrudo(texto, qr);
  $('ticket-estado').textContent = qr ? 'QR KuDE leído.' : 'QR leído.';
  if (!qr || !aplicar) return;
  $('t-fecha').value = qr.fecha || $('t-fecha').value || hoyISO();
  ponerMonto($('t-total'), qr.total);
  actualizarCoherenciaTicket(app.ocrActual, qr);
  $('revision-ticket').classList.remove('oculto');
}

export function detenerEscanerQR() {
  if (app.escanerQR) { app.escanerQR.detener(); app.escanerQR = null; }
  app.qrEnMarcha = false;
  $('qr-en-vivo').classList.add('oculto');
  $('qr-camara').textContent = 'Escanear QR en vivo';
}

export async function alternarEscanerQR() {
  if (app.qrEnMarcha) return detenerEscanerQR();
  if (!navigator.mediaDevices?.getUserMedia) return aviso('Este navegador no permite abrir la cámara acá.');
  app.qrEnMarcha = true;
  $('qr-en-vivo').classList.remove('oculto');
  $('qr-camara').textContent = 'Detener cámara';
  $('ticket-estado').textContent = 'Buscando QR frente a la cámara…';
  try {
    app.escanerQR = await iniciarEscanerQR($('qr-video'), {
      onCodigo: (texto) => { detenerEscanerQR(); mostrarQR(texto); },
      onError: () => { detenerEscanerQR(); $('ticket-estado').textContent = 'No se pudo leer el QR con la cámara.'; },
    });
  } catch {
    detenerEscanerQR();
    $('ticket-estado').textContent = 'No se pudo abrir la cámara. Revisá el permiso o usá una foto del QR.';
  }
}
