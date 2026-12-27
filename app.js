import { procesarTicket } from './ocr.js';
import { leerQR, iniciarEscanerQR, parsearQRKuDE } from './qr.js';

const DB = 'gastos-local';
const STORE = 'estado';
const CLAVE_ESTADO = 'principal';

const CATEGORIAS = ['Alimentos', 'Limpieza', 'Transporte', 'Salud', 'Hogar', 'Tecnología', 'Educación', 'Suscripciones', 'Otro'];
const INGRESOS = ['Sueldo', 'Venta', 'Otro ingreso'];
const FRECUENCIAS = {
  semanal: 52 / 12, quincenal: 26 / 12, mensual: 1, bimestral: 1 / 2,
  trimestral: 1 / 3, semestral: 1 / 6, anual: 1 / 12,
};
const MESES_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const REGLAS = [
  [/netflix|spotify|gimnasio|youtube|disney|hbo|icloud|suscripcion/i, 'Suscripciones'],
  [/superseis|el real|coto|sta\.? elena|ganadera|yeruti|tupi|mercado|abasto|panaderia|heladera|tomate|leche|arroz/i, 'Alimentos'],
  [/farmacia|medico|clinica|hospital|remedio|laboratorio/i, 'Salud'],
  [/taxi|uber|bolt|combustible|gasolina|pasaje|colectivo|estacionamiento|peaje/i, 'Transporte'],
  [/bristol|nissei|chacomer|electromax|inverfin|electronico|celular|tv/i, 'Tecnología'],
  [/limpieza|detergente|jabon|desinfectante|papel higienico/i, 'Limpieza'],
  [/alquiler|luz|agua|internet|gas|condominio/i, 'Hogar'],
  [/curso|escuela|universidad|libro|matricula/i, 'Educación'],
];
const PALETAS = {
  quixotic: '#0E8A47',
  petroleo: '#0F4C5C',
  grafito: '#2F3E46',
  vino: '#7A3040',
  personalizada: null,
};
const ICONO_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 7h12"/><path d="M4 12h8"/><path d="M4 17h16"/><path d="M17 8l3 3 3-3" transform="translate(-4 0)"/></svg>`;

let estado = null;
let claveActiva = null;
let saltActivo = null;
let vistaActual = 'panel';
let filtroMov = 'todos';
let ritmo = 'mensual';
let flujo = 'mes';
let esIngreso = false;
let escanerQR = null;
let qrEnMarcha = false;
let qrActual = null;
let ocrActual = null;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gs = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : '₲ ' + new Intl.NumberFormat('es-PY').format(Math.round(Number(n))));
const abreviado = (n) => `${Math.round(Number(n) / 1000)}k`;
function hoyISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function mesDe(iso) { return String(iso || '').slice(0, 7); }
function nombreMes(iso) {
  const [a, m] = String(iso).split('-').map(Number);
  return new Intl.DateTimeFormat('es-PY', { month: 'long', year: 'numeric' }).format(new Date(a, m - 1, 1));
}
function mesAnterior(iso) {
  const [a, m] = String(iso).split('-').map(Number);
  const d = new Date(a, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function sugerirCategoria(texto) {
  const t = String(texto || '');
  for (const [rx, cat] of REGLAS) if (rx.test(t)) return cat;
  return 'Alimentos';
}
function uuid() { return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function aviso(texto) {
  const el = $('aviso');
  el.textContent = texto;
  el.classList.remove('oculto');
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => el.classList.add('oculto'), 3600);
}

/* ---------- IndexedDB + cifrado WebCrypto ---------- */
function abrirDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function leerRegistro() {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(CLAVE_ESTADO);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
function escribirRegistro(registro) {
  return abrirDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(registro, CLAVE_ESTADO);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  }));
}
async function derivarClave(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}
async function serializar(obj, clave, salt) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  if (!clave) return { cifrado: false, datos: obj };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, bytes);
  return { cifrado: true, salt: Array.from(salt), iv: Array.from(iv), datos: Array.from(new Uint8Array(cifrado)) };
}
async function deserializar(reg, clave) {
  if (!reg) return null;
  if (!reg.cifrado) return reg.datos;
  if (!clave) throw new Error('BLOQUEADO');
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(reg.iv) }, clave, new Uint8Array(reg.datos));
  return JSON.parse(new TextDecoder().decode(clear));
}
async function guardar() {
  await escribirRegistro(await serializar(estado, claveActiva, saltActivo || []));
}
function estadoInicial() {
  return {
    settings: {
      nombre: 'Mis gastos', modo: 'claro', paleta: 'quixotic', acento: '#0E8A47',
      icono: null, presupuesto: 0, presupuestosCategoria: {}, pin: null,
    },
    movimientos: [],
    recurrentes: [],
  };
}
function normalizarEstado(datos) {
  const base = estadoInicial();
  if (!datos || typeof datos !== 'object') return base;
  return {
    settings: { ...base.settings, ...(datos.settings || {}) },
    movimientos: Array.isArray(datos.movimientos) ? datos.movimientos : [],
    recurrentes: Array.isArray(datos.recurrentes) ? datos.recurrentes : [],
  };
}

/* ---------- Apariencia ---------- */
function hexRgb(hex) {
  const c = String(hex || '#0E8A47').replace('#', '');
  return c.length === 6 ? [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)) : [14, 138, 71];
}
function rgbHex(rgb) { return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function mezclar(a, b, t) {
  const x = hexRgb(a), y = hexRgb(b);
  return rgbHex(x.map((v, i) => v * (1 - t) + y[i] * t));
}
function aplicarApariencia() {
  const s = estado.settings;
  const modo = s.modo === 'sistema' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro') : s.modo;
  document.documentElement.dataset.modo = modo;
  const brand = s.paleta === 'personalizada' ? (s.acento || '#0E8A47') : (PALETAS[s.paleta] || PALETAS.quixotic);
  const fondo = modo === 'oscuro' ? '#191919' : '#FFFFFF';
  const root = document.documentElement.style;
  root.setProperty('--brand', brand);
  root.setProperty('--brand-hover', mezclar(brand, modo === 'oscuro' ? '#FFFFFF' : '#000000', 0.15));
  root.setProperty('--brand-dark', modo === 'oscuro' ? mezclar(brand, '#FFFFFF', 0.55) : mezclar(brand, '#000000', 0.25));
  root.setProperty('--brand-soft', mezclar(brand, fondo, modo === 'oscuro' ? 0.8 : 0.88));
  root.setProperty('--brand-soft-2', mezclar(brand, fondo, modo === 'oscuro' ? 0.55 : 0.72));
  root.setProperty('--sobre-brand', '#FFFFFF');
  $('theme-color').setAttribute('content', brand);

  document.title = s.nombre || 'Mis gastos';
  $('nombre-app').textContent = s.nombre || 'Mis gastos';
  $('bloqueo-titulo').textContent = s.nombre || 'Mis gastos';
  $('fecha-hoy').textContent = new Intl.DateTimeFormat('es-PY', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const iconoHtml = s.icono ? `<img src="${esc(s.icono)}" alt="Ícono de la app" />` : ICONO_SVG;
  $('icono-app').innerHTML = iconoHtml;
  $('vista-icono').innerHTML = iconoHtml;
  $('bloqueo-icono').innerHTML = iconoHtml;
  $('alternar-modo').innerHTML = modo === 'oscuro'
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`;
  document.querySelectorAll('#opciones-modo button').forEach((b) => b.classList.toggle('activa', b.dataset.modo === s.modo));
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.classList.toggle('activa', b.dataset.paleta === s.paleta));
  $('campo-acento').classList.toggle('oculto', s.paleta !== 'personalizada');
  $('aj-acento').value = s.acento || '#0E8A47';
}
function reducirImagen(archivo, maxLado = 128) {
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

/* ---------- Cálculos ---------- */
function movsDelMes(mes) {
  return estado.movimientos.filter((m) => mesDe(m.fecha) === mes)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
}
const sumaTipo = (lista, tipo) => lista.filter((m) => m.tipo === tipo).reduce((a, m) => a + Number(m.monto || 0), 0);
function monthlyAmount(r) {
  const monto = Number(r.monto || 0);
  if (r.frecuencia === 'cada_x_dias') return monto * 30 / Math.max(1, Number(r.cadaXdias || 30));
  return monto * (FRECUENCIAS[r.frecuencia] ?? 1);
}
function comprometidoMes() {
  // Si el fijo ya fue pagado este mes, se usa el monto real; si no, la estimación mensual.
  // Así nunca se descuenta dos veces cuando hay auto-post o pago confirmado.
  const mes = hoyISO().slice(0, 7);
  return estado.recurrentes.filter((r) => r.activo && r.tipo !== 'ingreso')
    .reduce((a, r) => {
      const pago = estado.movimientos.find((m) => m.recurrenteId === r.id && mesDe(m.fecha) === mes);
      return a + (pago ? Number(pago.monto) : monthlyAmount(r));
    }, 0);
}
function diaDePago(r, anio, mes) {
  const ultimo = new Date(anio, mes, 0).getDate();
  return r.diaPago === -1 ? ultimo : Math.min(Math.max(1, Number(r.diaPago || 1)), ultimo);
}
function estadoFijoEnDia(r, iso) {
  const [a, m, d] = iso.split('-').map(Number);
  if (diaDePago(r, a, m) !== d) return null;
  const pagado = estado.movimientos.some((mv) => mv.recurrenteId === r.id && mesDe(mv.fecha) === iso.slice(0, 7));
  if (pagado) return 'pagado';
  return iso < hoyISO() ? 'vencido' : 'proximo';
}

/* ---------- Panel ---------- */
function renderPanel() {
  const mes = hoyISO().slice(0, 7);
  const actual = movsDelMes(mes);
  const gastos = sumaTipo(actual, 'gasto');
  const ingresos = sumaTipo(actual, 'ingreso');
  const presupuesto = Number(estado.settings.presupuesto || 0);
  const comprometido = comprometidoMes();
  const pagadoFijos = sumaTipo(actual.filter((m) => m.recurrenteId), 'gasto');
  const gastosVariables = sumaTipo(actual.filter((m) => !m.recurrenteId), 'gasto');
  const disponible = presupuesto - comprometido - gastosVariables;
  const nombre = estado.settings.nombre || '';
  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : (hora < 20 ? 'Buenas tardes' : 'Buenas noches');
  $('saludo').textContent = nombre && nombre !== 'Mis gastos' ? `${saludo}, ${nombre}` : saludo;
  $('periodo').textContent = `${nombreMes(hoyISO())} · ${actual.length} movimientos`;
  $('kpi-presupuesto').textContent = gs(presupuesto);
  $('kpi-despues-fijos').textContent = gs(presupuesto - comprometido);
  $('kpi-comprometido-detalle').textContent = `Comprometido: ${gs(comprometido)} · Pagado: ${gs(pagadoFijos)}`;
  $('kpi-ingresos').textContent = gs(ingresos);
  $('kpi-gastado').textContent = gs(gastos);
  $('kpi-podes-gastar').textContent = gs(disponible);
  $('kpi-podes-gastar').className = `monto-grande ${disponible < 0 ? 'texto-danger' : ''}`;
  $('kpi-podes-detalle').textContent = 'Presupuesto − comprometido − gastado';
  $('badge-mes').textContent = 'Sincronización local';

  const ant = sumaTipo(movsDelMes(mesAnterior(mes)), 'gasto');
  $('kpi-comparacion').textContent = ant > 0
    ? `Gasto ${gastos >= ant ? `${Math.round((gastos - ant) / ant * 100)}% más` : `${Math.round((ant - gastos) / ant * 100)}% menos`} que el mes anterior (${gs(ant)}).`
    : 'Todavía no hay datos del mes anterior para comparar.';

  // Ritmo de gasto
  const barras = [];
  const etiquetas = [];
  if (ritmo === 'mensual') {
    const base = new Date().getFullYear(), m0 = new Date().getMonth();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base, m0 - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      barras.push(sumaTipo(movsDelMes(key), 'gasto'));
      etiquetas.push(MESES_MES[d.getMonth()]);
    }
  } else {
    const hoy = new Date();
    for (let i = 5; i >= 0; i--) {
      const fin = new Date(hoy.getTime() - i * 7 * 86400000);
      const ini = new Date(fin.getTime() - 6 * 86400000);
      barras.push(estado.movimientos.filter((m) => m.tipo === 'gasto' && m.fecha >= hoyISOde(ini) && m.fecha <= hoyISOde(fin))
        .reduce((a, m) => a + Number(m.monto), 0));
      etiquetas.push(`${ini.getDate()}/${ini.getMonth() + 1}`);
    }
  }
  const max = Math.max(...barras, 1);
  $('grafico-barras').innerHTML = barras.map((v, i) => {
    const pct = Math.max(2, Math.round(v / max * 100));
    return `<div class="barra ${i === barras.length - 1 ? 'actual' : ''}" style="height:${pct}%" title="${gs(v)}">${i === barras.length - 1 ? `<span class="valor">${gs(v)}</span>` : ''}</div>`;
  }).join('');
  $('eje-x').innerHTML = etiquetas.map((e) => `<span>${esc(e)}</span>`).join('');

  // Serie de saldo proyectado
  const dias = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const pts = [];
  let acum = 0;
  const porDia = {};
  actual.filter((m) => m.tipo === 'gasto' && !m.recurrenteId).forEach((m) => { porDia[m.fecha] = (porDia[m.fecha] || 0) + Number(m.monto); });
  for (let d = 1; d <= dias; d++) {
    const iso = `${mes}-${String(d).padStart(2, '0')}`;
    acum += porDia[iso] || 0;
    const saldo = presupuesto - comprometido - acum - (iso > hoyISO() ? presupuesto * 0.02 * (d - Number(hoyISO().slice(8, 10))) / dias : 0);
    pts.push([(d - 1) / Math.max(1, dias - 1) * 300, 90 - Math.max(0, Math.min(1, saldo / Math.max(1, presupuesto - comprometido))) * 78]);
  }
  const linea = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${linea} L300,96 L0,96 Z`;
  const hoyIdx = Math.min(dias - 1, Number(hoyISO().slice(8, 10)) - 1);
  const hoyX = pts[hoyIdx][0].toFixed(1);
  $('serie-area').innerHTML = `<path d="${area}" fill="var(--brand-soft)"/><path d="${linea}" fill="none" stroke="var(--brand)" stroke-width="2"/><line x1="${hoyX}" y1="0" x2="${hoyX}" y2="96" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3 3"/>`;

  // Próximos fijos
  $('kpi-comprometido').textContent = gs(comprometido);
  const activos = estado.recurrentes.filter((r) => r.activo && r.tipo !== 'ingreso');
  const prox15 = activos.slice().sort((a, b) => diaDePago(a, new Date().getFullYear(), new Date().getMonth() + 1) - diaDePago(b, new Date().getFullYear(), new Date().getMonth() + 1));
  $('kpi-comprometido-sub').textContent = `Próximos 15 días · ${prox15.length} compromiso${prox15.length === 1 ? '' : 's'}`;
  $('iniciales-fijos').innerHTML = prox15.slice(0, 8).map((r) => {
    const iso = `${mes}-${String(diaDePago(r, new Date().getFullYear(), new Date().getMonth() + 1)).padStart(2, '0')}`;
    const est = estadoFijoEnDia(r, iso) || 'proximo';
    return `<span class="inicial ${est}" title="${esc(r.nombre)} · ${gs(r.monto)} · ${iso}">${esc(r.nombre.slice(0, 2).toUpperCase())}</span>`;
  }).join('') || '<span class="texto-small">Sin fijos cargados</span>';

  // Historial reciente
  const recientes = estado.movimientos.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 6);
  $('historial-reciente').innerHTML = recientes.length ? tablaHtml(recientes, false) : '<p class="texto-small">Todavía no cargaste ningún movimiento.</p>';
}
function hoyISOde(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

/* ---------- Tabla de movimientos ---------- */
function tablaHtml(lista, completa = true) {
  if (!lista.length) return '<p class="texto-small">No hay movimientos con este filtro.</p>';
  return `<div class="tabla-scroll"><table class="tabla">
    <thead><tr><th>Comercio / Concepto</th>${completa ? '<th>Fecha</th><th>Origen</th><th>Estado</th><th>Categoría</th>' : ''}<th class="derecha">Monto</th>${completa ? '<th></th>' : ''}</tr></thead>
    <tbody>${lista.slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map((m) => `
      <tr>
        <td><strong>${esc(m.comercio || m.categoria)}</strong>${m.notas ? `<div class="texto-small">${esc(String(m.notas).slice(0, 90))}</div>` : ''}</td>
        ${completa ? `<td>${esc(m.fecha)}</td>
          <td><span class="badge">${m.origen === 'ticket' ? 'OCR' : (m.origen === 'recurrente' ? 'Recurrente' : 'Manual')}</span></td>
          <td>${m.confianza === 'revisado' ? '<span class="badge badge-warn">Revisar suma</span>' : '<span class="badge badge-ok">Coherente</span>'}</td>
          <td>${esc(m.categoria)}</td>` : ''}
        <td class="derecha ${m.tipo === 'ingreso' ? 'texto-ok' : 'texto-egreso'}">${m.tipo === 'ingreso' ? '+' : '−'}${gs(m.monto)}</td>
        ${completa ? `<td class="derecha"><button class="btn-texto" data-borrar="${esc(m.id)}" type="button">Borrar</button></td>` : ''}
      </tr>`).join('')}
    </tbody></table></div>`;
}
function renderMovimientos() {
  const q = ($('buscar-mov').value || '').toLowerCase().trim();
  const lista = estado.movimientos.filter((m) => {
    if (filtroMov === 'gasto' || filtroMov === 'ingreso') return m.tipo === filtroMov;
    if (filtroMov === 'ticket') return m.origen === 'ticket';
    return true;
  }).filter((m) => !q || `${m.comercio} ${m.categoria} ${m.notas} ${m.fecha}`.toLowerCase().includes(q));
  $('tabla-movimientos').innerHTML = tablaHtml(lista, true);
}

/* ---------- Fijos y recurrentes ---------- */
function renderFijos() {
  const comprometido = comprometidoMes();
  const ingresos = sumaTipo(movsDelMes(hoyISO().slice(0, 7)), 'ingreso');
  const activos = estado.recurrentes.filter((r) => r.activo);
  $('fijos-compromiso').textContent = gs(comprometido);
  $('fijos-detalle').textContent = `${activos.length} activos · ${ingresos > 0 ? Math.round(comprometido / ingresos * 100) : 0}% de los ingresos del mes`;
  $('calendario-mes').textContent = nombreMes(hoyISO());

  const [anio, mes] = hoyISO().slice(0, 7).split('-').map(Number);
  const dias = new Date(anio, mes, 0).getDate();
  const inicio = new Date(anio, mes - 1, 1).getDay();
  const celdas = [];
  for (let i = 0; i < inicio; i++) celdas.push('<div class="celda vacia"></div>');
  for (let d = 1; d <= dias; d++) {
    const iso = `${hoyISO().slice(0, 7)}-${String(d).padStart(2, '0')}`;
    const estados = activos.map((r) => estadoFijoEnDia(r, iso)).filter(Boolean);
    const clase = estados.includes('vencido') ? 'vencido' : (estados.includes('proximo') ? 'proximo' : (estados.includes('pagado') ? 'pagado' : ''));
    celdas.push(`<div class="celda ${iso === hoyISO() ? '' : ''}"><span class="dia">${d}</span>${clase ? `<span class="marca ${clase}"></span>` : ''}</div>`);
  }
  $('calendario').innerHTML = celdas.join('');

  $('lista-recurrentes').innerHTML = estado.recurrentes.length ? `<ul class="lista">${estado.recurrentes.map((r) => {
    const pagado = estado.movimientos.some((m) => m.recurrenteId === r.id && mesDe(m.fecha) === hoyISO().slice(0, 7));
    return `<li>
      <div>
        <strong>${esc(r.nombre)}</strong> ${r.activo ? '' : '<span class="badge">Pausado</span>'}
        <div class="texto-small">${esc(r.frecuencia)} · día ${r.diaPago === -1 ? 'último' : r.diaPago} · ${esc(r.tipo)}${r.autoPost ? ' · auto' : ''}</div>
      </div>
      <div style="text-align:right">
        <div class="tabular"><strong>${gs(r.monto)}</strong> /mes: ${gs(monthlyAmount(r))}</div>
        <div class="fila-botones" style="justify-content:flex-end;margin-top:4px">
          ${!pagado && r.tipo !== 'ingreso' ? `<button class="btn-texto" data-pagar="${esc(r.id)}" type="button">Confirmar pago</button>` : (pagado ? '<span class="badge badge-ok">Pagado</span>' : '')}
          <button class="btn-texto" data-editar="${esc(r.id)}" type="button">Editar</button>
          <button class="btn-texto" data-pausar="${esc(r.id)}" type="button">${r.activo ? 'Pausar' : 'Activar'}</button>
          <button class="btn-texto texto-viejo" data-borrarfijo="${esc(r.id)}" type="button">Borrar</button>
        </div>
      </div>
    </li>`;
  }).join('')}</ul>` : '<p class="texto-small">Todavía no cargaste ningún fijo. Sumá alquiler, luz, internet o una suscripción para calcular cuánto podés gastar hoy.</p>';
}
function autoPostFijos() {
  const mes = hoyISO().slice(0, 7);
  let cambios = 0;
  estado.recurrentes.filter((r) => r.activo && r.autoPost && r.tipo !== 'variable')
    .forEach((r) => {
      const ya = estado.movimientos.some((m) => m.recurrenteId === r.id && mesDe(m.fecha) === mes);
      if (ya) return;
      const dia = diaDePago(r, Number(mes.slice(0, 4)), Number(mes.slice(5, 7)));
      if (dia > Number(hoyISO().slice(8, 10))) return;
      estado.movimientos.push({
        id: uuid(), tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto',
        monto: Math.round(Number(r.monto)), fecha: `${mes}-${String(dia).padStart(2, '0')}`,
        comercio: r.comercio || r.nombre, categoria: r.categoria, notas: 'Auto-post de fijo',
        origen: 'recurrente', recurrenteId: r.id, confianza: 'confirmado',
      });
      cambios++;
    });
  return cambios;
}
function detectarDuplicado(m) {
  const mismaCantidad = (x) => Math.abs(Number(x.monto) - Number(m.monto)) <= Math.max(1000, Number(m.monto) * 0.01);
  const mismoComercio = (x) => String(x.comercio || '').trim().toLowerCase() === String(m.comercio || '').trim().toLowerCase();
  return estado.movimientos.some((x) => x.id !== m.id && mismoComercio(x) && mismaCantidad(x) &&
    Math.abs((new Date(x.fecha) - new Date(m.fecha)) / 86400000) <= (x.origen === 'recurrente' ? 3 : 0));
}

/* ---------- Vistas y formularios ---------- */
function mostrarVista(vista) {
  vistaActual = vista;
  if (vista !== 'movimientos') detenerEscanerQR();
  ['panel', 'movimientos', 'fijos', 'ajustes'].forEach((v) => $(`vista-${v}`).classList.toggle('oculto', v !== vista));
  document.querySelectorAll('[data-vista]').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
  if (vista === 'panel') renderPanel();
  if (vista === 'movimientos') renderMovimientos();
  if (vista === 'fijos') renderFijos();
  if (vista === 'ajustes') sincronizarAjustes();
}
function llenarCategorias() {
  const opciones = (l) => l.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('m-categoria').innerHTML = opciones(esIngreso ? INGRESOS : CATEGORIAS);
  $('t-categoria').innerHTML = opciones(CATEGORIAS);
  $('f-categoria').innerHTML = opciones(CATEGORIAS) + opciones(INGRESOS);
  const ordenFrec = ['mensual', ...Object.keys(FRECUENCIAS).filter((f) => f !== 'mensual'), 'cada_x_dias'];
  $('f-frecuencia').innerHTML = ordenFrec
    .map((f, i) => `<option value="${f}"${i === 0 ? ' selected' : ''}>${f === 'cada_x_dias' ? 'Cada X días' : f.charAt(0).toUpperCase() + f.slice(1)}</option>`).join('');
}
function aplicarTipoManual(tipo) {
  esIngreso = tipo === 'ingreso';
  $('m-tipo').value = esIngreso ? 'ingreso' : 'gasto';
  document.querySelectorAll('#selector-tipo .tipo-opcion').forEach((b) => {
    const activa = b.dataset.tipo === $('m-tipo').value;
    b.classList.toggle('activa', activa);
    b.setAttribute('aria-pressed', activa ? 'true' : 'false');
  });
  $('m-categoria').innerHTML = (esIngreso ? INGRESOS : CATEGORIAS)
    .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
}
function sincronizarAjustes() {
  const s = estado.settings;
  $('aj-nombre').value = s.nombre || '';
  $('aj-presupuesto').value = s.presupuesto || '';
  $('aj-clave').value = '';
  $('presupuestos-categoria').innerHTML = CATEGORIAS.map((c) => `
    <div class="fila-2" style="align-items:center">
      <label class="texto-small" for="pc-${esc(c)}">${esc(c)}</label>
      <input class="input precio" id="pc-${esc(c)}" data-cat="${esc(c)}" type="number" min="0" step="1000" inputmode="numeric" placeholder="0" value="${Number((s.presupuestosCategoria || {})[c] || 0) || ''}" />
    </div>`).join('');
}
function agregarMovimiento(m) {
  const mov = {
    id: uuid(), fecha: hoyISO(), comercio: '', categoria: 'Alimentos', notas: '',
    origen: 'manual', confianza: 'confirmado', ...m, monto: Math.round(Number(m.monto)),
  };
  estado.movimientos.push(mov);
  return mov;
}
function abrirAlta(tab) {
  $('panel-alta').classList.remove('oculto');
  if (tab === 'manual') aplicarTipoManual('gasto');
  document.querySelectorAll('#pestañas-alta .tab-sup').forEach((b) => b.classList.toggle('activa', b.dataset.tab === tab));
  $('panel-manual').classList.toggle('oculto', tab !== 'manual');
  $('panel-ticket').classList.toggle('oculto', tab !== 'ticket');
  $('titulo-alta').textContent = tab === 'ticket' ? 'Escanear ticket' : 'Nuevo movimiento';
  $('panel-alta').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportarJSON() {
  const copia = { settings: { ...estado.settings, pin: estado.settings.pin ? { activo: true } : null }, movimientos: estado.movimientos, recurrentes: estado.recurrentes };
  descargar(`gastos-${hoyISO()}.json`, JSON.stringify(copia, null, 2), 'application/json');
  aviso('Copia JSON descargada.');
}
function exportarCSV() {
  const head = 'fecha;tipo;monto_gs;comercio;categoria;notas;origen';
  const filas = estado.movimientos.map((m) => [m.fecha, m.tipo, m.monto, m.comercio, m.categoria, m.notas, m.origen]
    .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'));
  descargar(`gastos-${hoyISO()}.csv`, '\ufeff' + [head, ...filas].join('\n'), 'text/csv;charset=utf-8');
  aviso('Copia CSV descargada.');
}

function pintarQRCrudo(texto, qr) {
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
function actualizarCoherenciaTicket(r, qr) {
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
    el.textContent = ok
      ? `La suma de los ítems${r.iva ? ` + IVA (${gs(r.iva)})` : ''} coincide con el total. Confirmá igualmente los valores.`
      : `Revisá: la suma de los ítems${r.iva ? ` + IVA (${gs(r.iva)})` : ''} (${gs(esperada)}) no da el total (${gs(totalOCR)}). Corregí antes de guardar.`;
    el.className = `texto-small ${ok ? 'texto-ok' : 'texto-warn'}`;
  } else {
    el.textContent = 'No se pudo comprobar la suma. Revisá el total antes de guardar.';
    el.className = 'texto-small texto-warn';
  }
}
function mostrarQR(texto, aplicar = true) {
  const qr = parsearQRKuDE(texto);
  qrActual = qr;
  pintarQRCrudo(texto, qr);
  $('ticket-estado').textContent = qr ? 'QR KuDE leído.' : 'QR leído.';
  if (!qr || !aplicar) return;
  $('t-fecha').value = qr.fecha || $('t-fecha').value || hoyISO();
  $('t-total').value = qr.total;
  actualizarCoherenciaTicket(ocrActual, qr);
  $('revision-ticket').classList.remove('oculto');
}
function detenerEscanerQR() {
  if (escanerQR) { escanerQR.detener(); escanerQR = null; }
  qrEnMarcha = false;
  $('qr-en-vivo').classList.add('oculto');
  $('qr-camara').textContent = 'Escanear QR en vivo';
}
async function alternarEscanerQR() {
  if (qrEnMarcha) return detenerEscanerQR();
  if (!navigator.mediaDevices?.getUserMedia) return aviso('Este navegador no permite abrir la cámara acá.');
  qrEnMarcha = true;
  $('qr-en-vivo').classList.remove('oculto');
  $('qr-camara').textContent = 'Detener cámara';
  $('ticket-estado').textContent = 'Buscando QR frente a la cámara…';
  try {
    escanerQR = await iniciarEscanerQR($('qr-video'), {
      onCodigo: (texto) => { detenerEscanerQR(); mostrarQR(texto); },
      onError: () => { detenerEscanerQR(); $('ticket-estado').textContent = 'No se pudo leer el QR con la cámara.'; },
    });
  } catch {
    detenerEscanerQR();
    $('ticket-estado').textContent = 'No se pudo abrir la cámara. Revisá el permiso o usá una foto del QR.';
  }
}

function enlazar() {
  document.querySelectorAll('[data-vista]').forEach((b) => b.addEventListener('click', () => mostrarVista(b.dataset.vista)));
  $('alternar-modo').addEventListener('click', async () => {
    estado.settings.modo = document.documentElement.dataset.modo === 'oscuro' ? 'claro' : 'oscuro';
    aplicarApariencia(); await guardar();
  });

  $('accion-nuevo').addEventListener('click', () => { mostrarVista('movimientos'); abrirAlta('manual'); });
  $('accion-escanear').addEventListener('click', () => { mostrarVista('movimientos'); abrirAlta('ticket'); });
  $('mov-nuevo').addEventListener('click', () => abrirAlta('manual'));
  $('mov-escanear').addEventListener('click', () => abrirAlta('ticket'));
  $('cerrar-alta').addEventListener('click', () => {
    detenerEscanerQR();
    $('panel-alta').classList.add('oculto');
  });
  document.querySelectorAll('#pestañas-alta .tab-sup').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tab !== 'ticket') detenerEscanerQR();
    document.querySelectorAll('#pestañas-alta .tab-sup').forEach((x) => x.classList.toggle('activa', x === b));
    $('panel-manual').classList.toggle('oculto', b.dataset.tab !== 'manual');
    $('panel-ticket').classList.toggle('oculto', b.dataset.tab !== 'ticket');
    $('titulo-alta').textContent = b.dataset.tab === 'ticket' ? 'Escanear ticket' : 'Nuevo movimiento';
  }));
  document.querySelectorAll('#toggle-ritmo button').forEach((b) => b.addEventListener('click', () => {
    ritmo = b.dataset.ritmo;
    document.querySelectorAll('#toggle-ritmo button').forEach((x) => x.classList.toggle('activa', x === b));
    renderPanel();
  }));
  document.querySelectorAll('#toggle-flujo button').forEach((b) => b.addEventListener('click', () => {
    flujo = b.dataset.flujo;
    document.querySelectorAll('#toggle-flujo button').forEach((x) => x.classList.toggle('activa', x === b));
    renderPanel();
  }));
  document.querySelectorAll('#filtros-mov button').forEach((b) => b.addEventListener('click', () => {
    filtroMov = b.dataset.filtro;
    document.querySelectorAll('#filtros-mov button').forEach((x) => x.classList.toggle('activa', x === b));
    renderMovimientos();
  }));
  $('buscar-mov').addEventListener('input', renderMovimientos);

  document.querySelectorAll('#selector-tipo .tipo-opcion').forEach((b) => b.addEventListener('click', () => aplicarTipoManual(b.dataset.tipo)));
  $('m-comercio').addEventListener('input', () => {
    if (!esIngreso && !$('m-comercio').dataset.tocado) $('m-categoria').value = sugerirCategoria($('m-comercio').value);
  });
  $('guardar-manual').addEventListener('click', async () => {
    const monto = Number($('m-monto').value);
    if (!monto || monto <= 0) return aviso('Ingresá un monto mayor a cero.');
    const mov = agregarMovimiento({
      tipo: $('m-tipo').value, monto, comercio: $('m-comercio').value.trim(),
      categoria: $('m-categoria').value, fecha: $('m-fecha').value || hoyISO(),
    });
    await guardar();
    $('m-monto').value = ''; $('m-comercio').value = ''; $('m-comercio').dataset.tocado = '';
    $('panel-alta').classList.add('oculto');
    mostrarVista('panel');
    aviso(detectarDuplicado(mov) ? 'Guardado, pero coincide con un fijo auto-posteado: revisá si es duplicado.' : 'Guardado.');
  });

  $('tabla-movimientos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-borrar]'); if (!b) return;
    estado.movimientos = estado.movimientos.filter((m) => m.id !== b.dataset.borrar);
    await guardar(); renderMovimientos(); aviso('Movimiento borrado.');
  });

  /* Ticket -> OCR local -> validación -> revisión */
  $('ticket-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    $('ticket-estado').textContent = 'Preparando imagen…';
    $('revision-ticket').classList.add('oculto');
    $('qr-crudo').classList.add('oculto');
    $('ticket-cdc').classList.add('oculto');
    ocrActual = null; qrActual = null;
    try {
      const vista = await reducirImagen(archivo, 1000);
      $('ticket-vista').src = vista; $('ticket-vista').classList.remove('oculto');
      const qrPromesa = leerQR(archivo).catch(() => null);
      const r = await procesarTicket(archivo, (msg) => { $('ticket-estado').textContent = msg; });
      const qrTexto = await qrPromesa;
      if (qrTexto) {
        const qr = parsearQRKuDE(qrTexto);
        qrActual = qr;
        pintarQRCrudo(qrTexto, qr);
      }
      if (!r.texto) {
        if (qrActual) {
          $('ticket-estado').textContent = 'QR KuDE leído; no se pudo leer texto del ticket. Revisá el total y completá el comercio.';
          $('t-fecha').value = qrActual.fecha || hoyISO();
          $('t-total').value = qrActual.total;
          actualizarCoherenciaTicket(null, qrActual);
          $('revision-ticket').classList.remove('oculto');
        } else {
          $('ticket-estado').textContent = 'No se pudo leer texto. Completá los datos a mano.';
        }
        return;
      }
      ocrActual = r;
      const qr = qrActual;
      $('t-comercio').value = r.comercio || '';
      $('t-fecha').value = qr?.fecha || r.fecha || hoyISO();
      $('t-total').value = qr?.total ?? r.total ?? '';
      $('t-notas').value = r.items?.length ? r.items.join('\n') : r.texto.slice(0, 600);
      $('t-categoria').value = sugerirCategoria(`${r.comercio || ''} ${r.items?.join(' ') || ''}`);
      actualizarCoherenciaTicket(r, qr);
      $('revision-ticket').classList.remove('oculto');
      $('ticket-estado').textContent = qr
        ? 'Lectura OCR + QR terminada. Revisá los datos antes de guardar.'
        : 'Lectura terminada. Revisá los datos antes de guardar.';
    } catch (err) {
      $('ticket-estado').textContent = 'No se pudo procesar la imagen en este dispositivo. Podés cargar el gasto a mano.';
      console.error(err);
    }
    e.target.value = '';
  });
  $('leer-qr').addEventListener('click', () => { detenerEscanerQR(); $('qr-archivo').click(); });
  $('qr-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    $('ticket-estado').textContent = 'Buscando QR en la foto…';
    try {
      const texto = await leerQR(archivo);
      if (texto) mostrarQR(texto);
      else $('ticket-estado').textContent = 'No se detectó ningún QR en la imagen.';
    } catch {
      $('ticket-estado').textContent = 'No se pudo leer el QR de la imagen en este navegador.';
    }
    e.target.value = '';
  });
  $('qr-camara').addEventListener('click', alternarEscanerQR);
  $('qr-detener').addEventListener('click', detenerEscanerQR);
  $('guardar-ticket').addEventListener('click', async () => {
    const monto = Number($('t-total').value);
    if (!monto || monto <= 0) return aviso('Confirmá el total antes de guardar.');
    const duda = $('ticket-coherencia').classList.contains('texto-warn');
    const mov = agregarMovimiento({
      tipo: 'gasto', monto, comercio: $('t-comercio').value.trim(),
      categoria: $('t-categoria').value, fecha: $('t-fecha').value || hoyISO(),
      notas: $('t-notas').value.trim(), origen: 'ticket', confianza: duda ? 'revisado' : 'confirmado',
    });
    await guardar();
    detenerEscanerQR();
    ocrActual = null; qrActual = null;
    $('revision-ticket').classList.add('oculto'); $('ticket-vista').classList.add('oculto');
    $('qr-crudo').classList.add('oculto'); $('ticket-cdc').classList.add('oculto');
    $('ticket-estado').textContent = ''; $('ticket-coherencia').textContent = '';
    $('panel-alta').classList.add('oculto');
    mostrarVista('panel');
    aviso(detectarDuplicado(mov) ? 'Gasto guardado, pero coincide con un fijo: revisá si es duplicado.' : 'Gasto guardado.');
  });

  /* Fijos */
  $('nuevo-fijo').addEventListener('click', () => {
    $('f-id').value = ''; $('f-nombre').value = ''; $('f-monto').value = '';
    $('f-comercio').value = ''; $('f-notas').value = ''; $('f-dia').value = '5';
    $('f-autopost').checked = false; $('f-activo').checked = true;
    $('titulo-fijo').textContent = 'Nuevo recurrente';
    $('panel-fijo').classList.remove('oculto');
  });
  $('cerrar-fijo').addEventListener('click', () => $('panel-fijo').classList.add('oculto'));
  $('guardar-fijo').addEventListener('click', async () => {
    const nombre = $('f-nombre').value.trim();
    const monto = Number($('f-monto').value);
    if (!nombre || !monto || monto <= 0) return aviso('Completá nombre y monto.');
    const id = $('f-id').value || uuid();
    const datos = {
      id, nombre, tipo: $('f-tipo').value, monto, categoria: $('f-categoria').value,
      comercio: $('f-comercio').value.trim(), frecuencia: $('f-frecuencia').value,
      diaPago: Number($('f-dia').value), autoPost: $('f-autopost').checked,
      activo: $('f-activo').checked, notas: $('f-notas').value.trim(),
    };
    const idx = estado.recurrentes.findIndex((r) => r.id === id);
    if (idx >= 0) estado.recurrentes[idx] = datos; else estado.recurrentes.push(datos);
    await guardar();
    $('panel-fijo').classList.add('oculto');
    renderFijos(); aviso('Fijo guardado.');
  });
  $('lista-recurrentes').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const r = estado.recurrentes.find((x) => x.id === (b.dataset.pagar || b.dataset.editar || b.dataset.pausar || b.dataset.borrarfijo));
    if (!r) return;
    if (b.dataset.pagar) {
      agregarMovimiento({ tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto', monto: r.monto,
        comercio: r.comercio || r.nombre, categoria: r.categoria, origen: 'recurrente', recurrenteId: r.id,
        notas: `Pago confirmado de ${r.nombre}` });
      await guardar(); renderFijos(); aviso('Pago confirmado y agregado a movimientos.');
    } else if (b.dataset.editar) {
      $('f-id').value = r.id; $('f-nombre').value = r.nombre; $('f-monto').value = r.monto;
      $('f-tipo').value = r.tipo; $('f-frecuencia').value = r.frecuencia; $('f-dia').value = r.diaPago;
      $('f-comercio').value = r.comercio || ''; $('f-categoria').value = r.categoria;
      $('f-notas').value = r.notas || ''; $('f-autopost').checked = !!r.autoPost; $('f-activo').checked = !!r.activo;
      $('titulo-fijo').textContent = 'Editar recurrente';
      $('panel-fijo').classList.remove('oculto');
    } else if (b.dataset.pausar) {
      r.activo = !r.activo; await guardar(); renderFijos(); aviso(r.activo ? 'Fijo activado.' : 'Fijo pausado sin borrar historial.');
    } else if (b.dataset.borrarfijo) {
      if (!confirm(`¿Borrar "${r.nombre}"? Los movimientos ya registrados se conservan.`)) return;
      estado.recurrentes = estado.recurrentes.filter((x) => x.id !== r.id);
      await guardar(); renderFijos(); aviso('Fijo borrado.');
    }
  });
  $('activar-avisos').addEventListener('click', async () => {
    if (!('Notification' in window)) return aviso('Este navegador no admite avisos locales.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return aviso('Avisos no habilitados.');
    const hoy = Number(hoyISO().slice(8, 10));
    const prox = estado.recurrentes.filter((r) => r.activo && r.tipo !== 'ingreso' &&
      diaDePago(r, new Date().getFullYear(), new Date().getMonth() + 1) - hoy <= 2 &&
      diaDePago(r, new Date().getFullYear(), new Date().getMonth() + 1) >= hoy);
    new Notification(estado.settings.nombre || 'Mis gastos', {
      body: prox.length ? `Próximos vencimientos: ${prox.map((r) => r.nombre).join(', ')}.` : 'Avisos activados para los próximos vencimientos.',
    });
    aviso('Avisos activados (se muestran al abrir la app).');
  });

  /* Ajustes */
  $('aj-nombre').addEventListener('input', async (e) => { estado.settings.nombre = e.target.value.slice(0, 28); aplicarApariencia(); await guardar(); });
  document.querySelectorAll('#opciones-modo button').forEach((b) => b.addEventListener('click', async () => {
    estado.settings.modo = b.dataset.modo; aplicarApariencia(); await guardar();
  }));
  $('opciones-paleta').innerHTML = Object.entries(PALETAS).map(([p, color]) => `
    <button class="paleta ${p === 'personalizada' ? 'paleta-personalizada' : ''}" data-paleta="${p}" type="button" title="${esc(p)}" aria-label="Paleta ${esc(p)}">
      ${color ? `<span style="background:${color}"></span>` : '<span class="paleta-mezcla"><i style="background:#3B6D11"></i><i style="background:#A32D2D"></i><i style="background:#854F0B"></i><i style="background:#5F5F5F"></i></span>'}
    </button>`).join('');
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.addEventListener('click', async () => {
    estado.settings.paleta = b.dataset.paleta; aplicarApariencia(); await guardar();
  }));
  $('aj-acento').addEventListener('input', async (e) => { estado.settings.acento = e.target.value; aplicarApariencia(); await guardar(); });
  $('aj-icono').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    estado.settings.icono = await reducirImagen(archivo, 128); aplicarApariencia(); await guardar(); e.target.value = '';
  });
  $('quitar-icono').addEventListener('click', async () => { estado.settings.icono = null; aplicarApariencia(); await guardar(); });
  $('aj-presupuesto').addEventListener('change', async (e) => { estado.settings.presupuesto = Math.max(0, Number(e.target.value) || 0); await guardar(); });
  $('presupuestos-categoria').addEventListener('change', async (e) => {
    const cat = e.target.dataset.cat; if (!cat) return;
    estado.settings.presupuestosCategoria ||= {};
    estado.settings.presupuestosCategoria[cat] = Math.max(0, Number(e.target.value) || 0);
    await guardar();
  });

  $('activar-clave').addEventListener('click', async () => {
    const pass = $('aj-clave').value;
    if (pass.length < 4) return aviso('Usá al menos 4 caracteres.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    saltActivo = Array.from(salt);
    claveActiva = await derivarClave(pass, salt);
    estado.settings.pin = { activo: true };
    await guardar(); $('aj-clave').value = '';
    aviso('Contraseña activa. Tus datos quedaron cifrados en este dispositivo.');
  });
  $('desactivar-clave').addEventListener('click', async () => {
    claveActiva = null; saltActivo = null; estado.settings.pin = null;
    await guardar(); aviso('Contraseña desactivada.');
  });
  $('form-desbloqueo').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      if (!saltActivo) throw new Error('Sin salt');
      claveActiva = await derivarClave($('pin-entrada').value, new Uint8Array(saltActivo));
      const datos = await deserializar(await leerRegistro(), claveActiva);
      if (!datos) throw new Error('Sin datos');
      estado = normalizarEstado(datos);
      $('bloqueo').classList.add('oculto');
      $('pin-entrada').value = ''; $('pin-error').classList.add('oculto');
      arrancar();
    } catch { claveActiva = null; $('pin-error').classList.remove('oculto'); }
  });

  $('exportar-json').addEventListener('click', exportarJSON);
  $('exportar-csv').addEventListener('click', exportarCSV);
  $('importar-disparar').addEventListener('click', () => $('importar-archivo').click());
  $('importar-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    try {
      const datos = JSON.parse(await archivo.text());
      const vistos = new Set(estado.movimientos.map((m) => m.id));
      let agregados = 0;
      (Array.isArray(datos.movimientos) ? datos.movimientos : []).forEach((m) => {
        if (!vistos.has(m.id)) { estado.movimientos.push(m); vistos.add(m.id); agregados++; }
      });
      const rvistos = new Set(estado.recurrentes.map((r) => r.id));
      (Array.isArray(datos.recurrentes) ? datos.recurrentes : []).forEach((r) => { if (!rvistos.has(r.id)) estado.recurrentes.push(r); });
      await guardar(); mostrarVista(vistaActual);
      aviso(`Importados ${agregados} movimientos nuevos.`);
    } catch { aviso('El archivo no es una copia válida.'); }
    e.target.value = '';
  });
  $('borrar-todo').addEventListener('click', async () => {
    if (!confirm('¿Borrar todos los movimientos, fijos y ajustes de este dispositivo? No se puede deshacer.')) return;
    estado = estadoInicial(); claveActiva = null; saltActivo = null;
    await escribirRegistro(null);
    aplicarApariencia(); sincronizarAjustes(); mostrarVista('panel'); aviso('Datos borrados.');
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (estado.settings.modo === 'sistema') aplicarApariencia();
  });
}

function arrancar() {
  llenarCategorias();
  const auto = autoPostFijos();
  aplicarApariencia();
  sincronizarAjustes();
  mostrarVista(vistaActual);
  if (auto) guardar().catch((e) => console.error('Error al guardar auto-post:', e));
}

async function iniciar() {
  enlazar();
  try {
    const registro = await leerRegistro();
    if (registro?.cifrado) {
      saltActivo = registro.salt || null;
      estado = normalizarEstado(null);
      aplicarApariencia();
      $('bloqueo').classList.remove('oculto');
      $('pin-entrada').focus();
      return;
    }
    estado = normalizarEstado(await deserializar(registro, null));
  } catch (err) {
    console.error(err);
    estado = estadoInicial();
  }
  arrancar();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

iniciar();
