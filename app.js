import { procesarTicket, leerQR } from './ocr.js';

const DB = 'gastos-local';
const STORE = 'estado';
const CLAVE_ESTADO = 'principal';

const CATEGORIAS = ['Alimentos', 'Limpieza', 'Transporte', 'Salud', 'Hogar', 'Tecnología', 'Educación', 'Otro'];
const INGRESOS = ['Sueldo', 'Venta', 'Otro ingreso'];
const REGLAS = [
  [/superseis|el real|coto|sta\.? elena|ganadera|yeruti|tupi|mercado|abasto|despensa|panaderia|heladera|tomate|leche|arroz/i, 'Alimentos'],
  [/farmacia|medico|clinica|hospital|remedio|laboratorio/i, 'Salud'],
  [/taxi|uber|bolt|combustible|gasolina|pasaje|colectivo|estacionamiento|peaje/i, 'Transporte'],
  [/bristol|nissei|tupi|chacomer|electromax|inverfin|electronico|celular|tv/i, 'Tecnología'],
  [/limpieza|detergente|jabon|desinfectante|papel higienico/i, 'Limpieza'],
  [/alquiler|luz|agua|internet|gas|condominio/i, 'Hogar'],
  [/curso|escuela|universidad|libro|matricula/i, 'Educación'],
];

const PALETAS = {
  petroleo: '#0F4C5C',
  grafito: '#2F3E46',
  verde: '#1B7F4B',
  vino: '#7A3040',
  personalizada: null,
};

const ICONO_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 7h12"/><path d="M4 12h8"/><path d="M4 17h16"/><path d="M17 8l3 3 3-3" transform="translate(-4 0)"/></svg>`;

let estado = null;
let claveActiva = null;
let saltActivo = null;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function gs(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return 'Gs. ' + new Intl.NumberFormat('es-PY').format(Math.round(Number(n)));
}
function hoyISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function mesDe(iso) { return String(iso || '').slice(0, 7); }
function nombreMes(iso) {
  const [a, m] = String(iso).split('-').map(Number);
  return new Intl.DateTimeFormat('es-PY', { month: 'long', year: 'numeric' }).format(new Date(a, m - 1, 1));
}
function sugerirCategoria(texto) {
  const t = String(texto || '');
  for (const [rx, cat] of REGLAS) if (rx.test(t)) return cat;
  return 'Alimentos';
}
function aviso(texto) {
  const el = $('aviso');
  el.textContent = texto;
  el.classList.remove('oculto');
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => el.classList.add('oculto'), 3200);
}
function uuid() {
  return (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
}

/* ---------- IndexedDB + cifrado local opcional ---------- */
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
async function leerRegistro() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(CLAVE_ESTADO);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function escribirRegistro(registro) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(registro, CLAVE_ESTADO);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
async function derivarClave(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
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
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(reg.iv) },
    clave,
    new Uint8Array(reg.datos)
  );
  return JSON.parse(new TextDecoder().decode(clear));
}
async function guardar() {
  const registro = await serializar(estado, claveActiva, saltActivo || []);
  await escribirRegistro(registro);
}

function estadoInicial() {
  return {
    settings: {
      nombre: 'Mis gastos',
      modo: 'claro',
      paleta: 'petroleo',
      acento: '#0F4C5C',
      icono: null,
      presupuesto: 0,
      presupuestosCategoria: {},
      pin: null, // { salt: number[] }
    },
    movimientos: [],
  };
}
function normalizarEstado(datos) {
  const base = estadoInicial();
  if (!datos || typeof datos !== 'object') return base;
  return {
    settings: { ...base.settings, ...(datos.settings || {}) },
    movimientos: Array.isArray(datos.movimientos) ? datos.movimientos : [],
  };
}

/* ---------- Apariencia ---------- */
function colorLegible(hex) {
  const c = String(hex || '#0F4C5C').replace('#', '');
  if (c.length !== 6) return '#FFFFFF';
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.58 ? '#1A1A1A' : '#FFFFFF';
}
function aplicarApariencia() {
  const s = estado.settings;
  const modo = s.modo === 'sistema'
    ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro')
    : s.modo;
  document.documentElement.dataset.modo = modo;
  const acento = s.paleta === 'personalizada' ? (s.acento || '#0F4C5C') : PALETAS[s.paleta] || PALETAS.petroleo;
  document.documentElement.style.setProperty('--acento', acento);
  document.documentElement.style.setProperty('--sobre-acento', colorLegible(acento));
  $('theme-color').setAttribute('content', acento);

  document.title = s.nombre || 'Mis gastos';
  $('nombre-app').textContent = s.nombre || 'Mis gastos';
  $('bloqueo-titulo').textContent = s.nombre || 'Mis gastos';
  $('fecha-hoy').textContent = new Intl.DateTimeFormat('es-PY', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

  const iconoHtml = s.icono
    ? `<img src="${esc(s.icono)}" alt="Ícono de la app" />`
    : ICONO_SVG;
  $('icono-app').innerHTML = iconoHtml;
  $('vista-icono').innerHTML = iconoHtml;
  $('bloqueo-icono').innerHTML = iconoHtml;

  $('alternar-modo').innerHTML = modo === 'oscuro'
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`;

  document.querySelectorAll('#opciones-modo .opcion').forEach((b) => b.classList.toggle('activa', b.dataset.modo === s.modo));
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.classList.toggle('activa', b.dataset.paleta === s.paleta));
  $('campo-acento').classList.toggle('oculto', s.paleta !== 'personalizada');
  $('aj-acento').value = s.acento || '#0F4C5C';
}

function reducirImagen(archivo, maxLado = 128) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(archivo);
    img.onload = () => {
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });
}

/* ---------- Vista Inicio ---------- */
function movimientosDelMes(mes) {
  return estado.movimientos
    .filter((m) => mesDe(m.fecha) === mes)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.id).localeCompare(String(a.id)));
}
function suma(lista, tipo) {
  return lista.filter((m) => m.tipo === tipo).reduce((acc, m) => acc + Number(m.monto || 0), 0);
}
function renderInicio() {
  const mes = hoyISO().slice(0, 7);
  const actual = movimientosDelMes(mes);
  const anterior = movimientosDelMes(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString().slice(0, 7));
  const gastos = suma(actual, 'gasto');
  const ingresos = suma(actual, 'ingreso');
  const saldo = ingresos - gastos;
  const gastosAnt = suma(anterior, 'gasto');
  const presupuesto = Number(estado.settings.presupuesto || 0);
  const pct = presupuesto > 0 ? Math.round((gastos / presupuesto) * 100) : 0;

  let diff = '';
  if (gastosAnt > 0) {
    const d = Math.round(((gastos - gastosAnt) / gastosAnt) * 100);
    diff = `<p class="texto-small muted">${d === 0 ? 'Igual que' : (d > 0 ? `${d}% más que` : `${Math.abs(d)}% menos que`)} el mes anterior (${gs(gastosAnt)})</p>`;
  }

  const porCat = {};
  const porComercio = {};
  actual.filter((m) => m.tipo === 'gasto').forEach((m) => {
    porCat[m.categoria] = (porCat[m.categoria] || 0) + Number(m.monto);
    const c = m.comercio || 'Sin comercio';
    porComercio[c] = (porComercio[c] || 0) + Number(m.monto);
  });
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const comercios = Object.entries(porComercio).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const presupuestosCat = estado.settings.presupuestosCategoria || {};

  const listaPorDia = {};
  actual.forEach((m) => { (listaPorDia[m.fecha] ||= []).push(m); });
  const dias = Object.keys(listaPorDia).sort().reverse();

  $('vista-inicio').innerHTML = `
    <div class="pila">
      <section class="card pila">
        <p class="texto-small muted">${esc(nombreMes(hoyISO()))}</p>
        <div class="resumen">
          <div><p class="texto-small muted">Gastos</p><p class="dato">${gs(gastos)}</p></div>
          <div><p class="texto-small muted">Ingresos</p><p class="dato ${ingresos > 0 ? 'texto-barato' : ''}">${gs(ingresos)}</p></div>
        </div>
        <p class="texto-small">Saldo del mes: <strong class="tabular">${gs(saldo)}</strong></p>
        ${diff}
        ${presupuesto > 0 ? `
          <div class="campo">
            <p class="texto-small muted">Presupuesto: ${gs(presupuesto)} · ${pct}%</p>
            <div class="barra-progreso ${pct > 100 ? 'excedida' : ''}"><div style="width:${Math.min(100, pct)}%"></div></div>
            ${pct > 100 ? `<p class="texto-small texto-viejo">Pasaste el presupuesto en ${gs(gastos - presupuesto)}.</p>` : ''}
          </div>` : ''}
      </section>

      ${cats.length ? `
      <section class="card pila">
        <h2 class="texto-h2">Por categoría</h2>
        ${cats.map(([cat, val]) => {
          const limite = Number(presupuestosCat[cat] || 0);
          const excede = limite > 0 && val > limite;
          return `<div>
            <div style="display:flex;justify-content:space-between;gap:8px">
              <span>${esc(cat)} ${excede ? '<span class="badge texto-viejo">Excedida</span>' : ''}</span>
              <span class="tabular">${gs(val)}${limite > 0 ? `<span class="muted"> / ${gs(limite)}</span>` : ''}</span>
            </div>
            <div class="barra-progreso ${excede ? 'excedida' : ''}" style="margin-top:4px"><div style="width:${Math.min(100, gastos ? Math.round(val / gastos * 100) : 0)}%"></div></div>
          </div>`;
        }).join('')}
      </section>` : ''}

      ${comercios.length ? `
      <section class="card pila">
        <h2 class="texto-h2">Dónde gastaste más</h2>
        ${comercios.map(([c, v]) => `<div style="display:flex;justify-content:space-between;gap:8px"><span>${esc(c)}</span><span class="tabular">${gs(v)}</span></div>`).join('')}
      </section>` : ''}

      <section class="card pila">
        <h2 class="texto-h2">Movimientos</h2>
        ${actual.length ? dias.map((dia) => `
          <p class="dia">${esc(nombreMes(dia))} · ${esc(dia.slice(8, 10))}</p>
          <ul class="lista">
            ${listaPorDia[dia].map((m) => `
              <li>
                <div class="detalle">
                  <div class="nombre">${esc(m.comercio || m.categoria)}</div>
                  <div class="texto-small muted">${esc(m.categoria)}${m.origen === 'ticket' ? ' · ticket' : ''}${m.confianza === 'revisado' ? ' · <span class="texto-cuota">revisado</span>' : ''}</div>
                  ${m.notas ? `<div class="texto-small muted" style="white-space:pre-wrap">${esc(String(m.notas).slice(0, 220))}</div>` : ''}
                </div>
                <div style="text-align:right">
                  <div class="monto ${m.tipo === 'ingreso' ? 'ingreso' : ''}">${m.tipo === 'ingreso' ? '+' : '−'}${gs(m.monto)}</div>
                  <button class="btn-texto" data-borrar="${esc(m.id)}" type="button">Borrar</button>
                </div>
              </li>`).join('')}
          </ul>`).join('') : `
          <p class="texto-small muted">Todavía no cargaste ningún movimiento. Agregá uno a mano o escaneá un ticket.</p>`}
      </section>
    </div>`;
}

/* ---------- Navegación y formularios ---------- */
function mostrarVista(vista) {
  ['inicio', 'agregar', 'ajustes'].forEach((v) => $(`vista-${v}`).classList.toggle('oculto', v !== vista));
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('activa', b.dataset.vista === vista));
  if (vista === 'inicio') renderInicio();
  if (vista === 'ajustes') sincronizarAjustes();
}
function llenarCategorias() {
  const opciones = (lista) => lista.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('m-categoria').innerHTML = opciones(CATEGORIAS) + opciones(INGRESOS);
  $('t-categoria').innerHTML = opciones(CATEGORIAS);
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
  estado.movimientos.push({
    id: uuid(),
    fecha: hoyISO(),
    comercio: '',
    categoria: 'Alimentos',
    notas: '',
    origen: 'manual',
    confianza: 'confirmado',
    ...m,
    monto: Math.round(Number(m.monto)),
  });
}

function descargar(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportarJSON() {
  const copia = { settings: { ...estado.settings, pin: estado.settings.pin ? { activo: true } : null }, movimientos: estado.movimientos };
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

/* ---------- Eventos ---------- */
function enlazar() {
  document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => mostrarVista(b.dataset.vista)));
  $('alternar-modo').addEventListener('click', async () => {
    estado.settings.modo = document.documentElement.dataset.modo === 'oscuro' ? 'claro' : 'oscuro';
    aplicarApariencia();
    await guardar();
  });

  document.querySelectorAll('.pestaña').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.pestaña').forEach((x) => x.classList.toggle('activa', x === b));
    $('panel-manual').classList.toggle('oculto', b.dataset.tab !== 'manual');
    $('panel-ticket').classList.toggle('oculto', b.dataset.tab !== 'ticket');
  }));

  $('m-tipo').addEventListener('change', () => {
    esIngreso = $('m-tipo').value === 'ingreso';
    $('m-categoria').innerHTML = (esIngreso ? INGRESOS : CATEGORIAS).map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  });
  $('m-comercio').addEventListener('input', () => {
    if (!esIngreso && !$('m-comercio').dataset.tocado) $('m-categoria').value = sugerirCategoria($('m-comercio').value);
  });
  $('guardar-manual').addEventListener('click', async () => {
    const monto = Number($('m-monto').value);
    if (!monto || monto <= 0) return aviso('Ingresá un monto mayor a cero.');
    agregarMovimiento({
      tipo: $('m-tipo').value,
      monto,
      comercio: $('m-comercio').value.trim(),
      categoria: $('m-categoria').value,
      fecha: $('m-fecha').value || hoyISO(),
    });
    await guardar();
    $('m-monto').value = '';
    $('m-comercio').value = '';
    $('m-comercio').dataset.tocado = '';
    mostrarVista('inicio');
    aviso('Guardado.');
  });

  $('vista-inicio').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-borrar]');
    if (!b) return;
    const id = b.dataset.borrar;
    estado.movimientos = estado.movimientos.filter((m) => m.id !== id);
    await guardar();
    renderInicio();
    aviso('Movimiento borrado.');
  });

  /* Ticket -> OCR local -> validación -> revisión editable */
  $('ticket-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    $('ticket-estado').textContent = 'Preparando imagen…';
    $('revision-ticket').classList.add('oculto');
    try {
      const vista = await reducirImagen(archivo, 1000);
      $('ticket-vista').src = vista;
      $('ticket-vista').classList.remove('oculto');
      const r = await procesarTicket(vista, (mensaje) => { $('ticket-estado').textContent = mensaje; });
      $('ticket-estado').textContent = r.texto ? 'Lectura terminada. Revisá los datos antes de guardar.' : 'No se pudo leer texto. Completá los datos a mano.';
      if (!r.texto) return;
      $('t-comercio').value = r.comercio || '';
      $('t-fecha').value = r.fecha || hoyISO();
      $('t-total').value = r.total ?? '';
      $('t-notas').value = r.items?.length ? r.items.join('\n') : r.texto.slice(0, 600);
      $('t-categoria').value = sugerirCategoria(`${r.comercio || ''} ${r.items?.join(' ') || ''}`);
      const coherencia = $('ticket-coherencia');
      if (r.sumaCalculada != null && r.total != null) {
        const dif = Math.abs(r.sumaCalculada - r.total);
        const ok = dif <= Math.max(50, r.total * 0.01);
        coherencia.textContent = ok
          ? 'La suma de los ítems coincide con el total. Confirmá igualmente los valores.'
          : `Revisá: la suma de los ítems (${gs(r.sumaCalculada)}) no da el total (${gs(r.total)}). Corregí antes de guardar.`;
        coherencia.className = `texto-small ${ok ? 'texto-barato' : 'texto-viejo'}`;
      } else {
        coherencia.textContent = 'No se pudo comprobar la suma. Revisá el total antes de guardar.';
        coherencia.className = 'texto-small texto-cuota';
      }
      $('revision-ticket').classList.remove('oculto');
    } catch (err) {
      $('ticket-estado').textContent = 'No se pudo procesar la imagen en este dispositivo. Podés cargar el gasto a mano.';
      console.error(err);
    }
    e.target.value = '';
  });

  $('leer-qr').addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', async () => {
      const archivo = input.files?.[0];
      if (!archivo) return;
      try {
        const cdc = await leerQR(archivo);
        const el = $('ticket-cdc');
        if (cdc) {
          el.innerHTML = `CDC detectado: <strong class="tabular">${esc(cdc)}</strong><br>Para contrastar el monto, consultalo en <a href="https://www.dnit.gov.py/web/e-kuatia" target="_blank" rel="noopener" class="texto-barato">e-Kuatia (DNIT)</a>.`;
          el.classList.remove('oculto');
          $('ticket-estado').textContent = 'QR leído sin OCR.';
        } else {
          $('ticket-estado').textContent = 'No se detectó ningún QR en la imagen.';
        }
      } catch {
        $('ticket-estado').textContent = 'La lectura de QR no está disponible en este navegador.';
      }
    });
    input.click();
  });

  $('guardar-ticket').addEventListener('click', async () => {
    const monto = Number($('t-total').value);
    if (!monto || monto <= 0) return aviso('Confirmá el total antes de guardar.');
    const problema = $('ticket-coherencia').classList.contains('texto-viejo');
    agregarMovimiento({
      tipo: 'gasto',
      monto,
      comercio: $('t-comercio').value.trim(),
      categoria: $('t-categoria').value,
      fecha: $('t-fecha').value || hoyISO(),
      notas: $('t-notas').value.trim(),
      origen: 'ticket',
      confianza: problema ? 'revisado' : 'confirmado',
    });
    await guardar();
    $('revision-ticket').classList.add('oculto');
    $('ticket-vista').classList.add('oculto');
    $('ticket-estado').textContent = '';
    $('ticket-coherencia').textContent = '';
    mostrarVista('inicio');
    aviso('Gasto guardado.');
  });

  /* Ajustes */
  $('aj-nombre').addEventListener('input', async (e) => {
    estado.settings.nombre = e.target.value.slice(0, 28);
    aplicarApariencia();
    await guardar();
  });
  document.querySelectorAll('#opciones-modo .opcion').forEach((b) => b.addEventListener('click', async () => {
    estado.settings.modo = b.dataset.modo;
    aplicarApariencia();
    await guardar();
  }));
  $('opciones-paleta').innerHTML = Object.keys(PALETAS).map((p) => `
    <button class="paleta ${p === 'personalizada' ? 'paleta-personalizada' : ''}" data-paleta="${p}" type="button" title="${esc(p)}" aria-label="Paleta ${esc(p)}">
      <span ${PALETAS[p] ? `style="background:${PALETAS[p]}"` : ''}></span>
    </button>`).join('');
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.addEventListener('click', async () => {
    estado.settings.paleta = b.dataset.paleta;
    aplicarApariencia();
    await guardar();
  }));
  $('aj-acento').addEventListener('input', async (e) => {
    estado.settings.acento = e.target.value;
    aplicarApariencia();
    await guardar();
  });
  $('aj-icono').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    estado.settings.icono = await reducirImagen(archivo, 128);
    aplicarApariencia();
    await guardar();
    e.target.value = '';
  });
  $('quitar-icono').addEventListener('click', async () => {
    estado.settings.icono = null;
    aplicarApariencia();
    await guardar();
  });
  $('aj-presupuesto').addEventListener('change', async (e) => {
    estado.settings.presupuesto = Math.max(0, Number(e.target.value) || 0);
    await guardar();
  });
  $('presupuestos-categoria').addEventListener('change', async (e) => {
    const cat = e.target.dataset.cat;
    if (!cat) return;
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
    await guardar();
    $('aj-clave').value = '';
    aviso('Contraseña activa. Tus datos quedaron cifrados en este dispositivo.');
  });
  $('desactivar-clave').addEventListener('click', async () => {
    claveActiva = null;
    saltActivo = null;
    estado.settings.pin = null;
    await guardar();
    aviso('Contraseña desactivada.');
  });

  $('form-desbloqueo').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      if (!saltActivo) throw new Error('Sin salt');
      const salt = new Uint8Array(saltActivo);
      claveActiva = await derivarClave($('pin-entrada').value, salt);
      const datos = await deserializar(await leerRegistro(), claveActiva);
      if (!datos) throw new Error('Sin datos');
      estado = normalizarEstado(datos);
      $('bloqueo').classList.add('oculto');
      $('pin-entrada').value = '';
      $('pin-error').classList.add('oculto');
      arrancar();
    } catch {
      claveActiva = null;
      $('pin-error').classList.remove('oculto');
    }
  });

  $('exportar-json').addEventListener('click', exportarJSON);
  $('exportar-csv').addEventListener('click', exportarCSV);
  $('importar-disparar').addEventListener('click', () => $('importar-archivo').click());
  $('importar-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    try {
      const datos = JSON.parse(await archivo.text());
      const nuevos = Array.isArray(datos.movimientos) ? datos.movimientos : [];
      const vistos = new Set(estado.movimientos.map((m) => m.id));
      let agregados = 0;
      nuevos.forEach((m) => { if (!vistos.has(m.id)) { estado.movimientos.push(m); vistos.add(m.id); agregados++; } });
      await guardar();
      renderInicio();
      aviso(`Importados ${agregados} movimientos nuevos.`);
    } catch {
      aviso('El archivo no es una copia válida.');
    }
    e.target.value = '';
  });
  $('borrar-todo').addEventListener('click', async () => {
    if (!confirm('¿Borrar todos los movimientos y ajustes de este dispositivo? No se puede deshacer.')) return;
    estado = estadoInicial();
    claveActiva = null;
    saltActivo = null;
    await escribirRegistro(null);
    aplicarApariencia();
    sincronizarAjustes();
    renderInicio();
    aviso('Datos borrados.');
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (estado.settings.modo === 'sistema') aplicarApariencia();
  });
}

let esIngreso = false;

function arrancar() {
  llenarCategorias();
  aplicarApariencia();
  sincronizarAjustes();
  mostrarVista('inicio');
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
