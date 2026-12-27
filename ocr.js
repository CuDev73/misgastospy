const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

let cargando = null;
function cargarTesseract() {
  if (globalThis.Tesseract?.createWorker) return Promise.resolve(globalThis.Tesseract);
  if (cargando) return cargando;
  cargando = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TESSERACT_CDN;
    s.async = true;
    s.onload = () => globalThis.Tesseract?.createWorker
      ? resolve(globalThis.Tesseract)
      : reject(new Error('Tesseract no disponible'));
    s.onerror = () => reject(new Error('Sin conexión para descargar el lector la primera vez'));
    document.head.appendChild(s);
  }).catch((e) => { cargando = null; throw e; });
  return cargando;
}

export function aNumero(s) {
  let t = String(s || '').replace(/\s/g, '');
  // En Paraguay el punto suele separar miles: 1.200.000 -> 1200000
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(',', '.');
  const n = Number(t.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}
export function buscarMontos(texto) {
  return [...String(texto).matchAll(/Gs\.?\s*([\d.,]+)|(?<![\d.,/-])([\d]{1,3}(?:\.\d{3})+|\d{3,})(?![\d.,/-])/gi)]
    .map((m) => aNumero(m[1] || m[2]))
    .filter((n) => n != null && n >= 100);
}
export function detectarTotal(lineas) {
  const clave = /(total|importe\s*a\s*pagar|a\s*pagar|neto\s*a\s*pagar|total\s*factura)/i;
  for (let i = lineas.length - 1; i >= 0; i--) {
    if (clave.test(lineas[i])) {
      const nums = buscarMontos(lineas[i]);
      if (nums.length) return Math.max(...nums);
      for (let j = i + 1; j <= Math.min(i + 3, lineas.length - 1); j++) {
        const n = buscarMontos(lineas[j]);
        if (n.length) return Math.max(...n);
      }
    }
  }
  const todos = buscarMontos(lineas.join('\n'));
  return todos.length ? Math.max(...todos) : null;
}
export function detectarFecha(texto) {
  const m = String(texto).match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (!m) return null;
  let [, d, mes, anio] = m.map(Number);
  if (anio < 100) anio += 2000;
  if (d > 31 || mes > 12) return null;
  return `${anio}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function detectarComercio(lineas) {
  const ignorar = /^(ruc|timbrado|fecha|hora|cdc|factura|documento|cliente|total|subtotal|iva|imp|e-kuatia)/i;
  for (const l of lineas.slice(0, 8)) {
    const t = l.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 .,&-]/g, '').trim();
    if (t.length >= 3 && !ignorar.test(t) && !/^\d+$/.test(t)) return t.slice(0, 60);
  }
  return '';
}
export function detectarIva(lineas) {
  for (const l of lineas) {
    if (/\biva\b/i.test(l)) {
      const n = buscarMontos(l).filter((v) => v < 5000000);
      if (n.length) return Math.min(...n);
    }
  }
  return 0;
}
export function extraerItems(lineas) {
  const saltar = /(total|subtotal|iva|descuento|ruc|timbrado|cdc|fecha|hora|factura|e-kuatia|cambio|efectivo|tarjeta|credito|debito|cliente|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i;
  const items = [];
  let suma = 0;
  for (const l of lineas) {
    if (saltar.test(l)) continue;
    const montos = buscarMontos(l);
    if (!montos.length) continue;
    const val = Math.min(...montos);
    const desc = l.replace(/Gs\.?\s*[\d.,]+/gi, '').replace(/[\d.,]+\s*$/, '').replace(/^\s*\d+\s+/, '').trim();
    if (desc.length < 2) continue;
    items.push(`${desc} — ${val}`);
    suma += val;
  }
  return { items, suma: items.length ? suma : null };
}

export async function procesarTicket(imagen, onProgreso = () => {}) {
  const T = await cargarTesseract();
  onProgreso('Cargando lector en el celular…');
  const worker = await T.createWorker('spa', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgreso(`Leyendo ticket: ${Math.round(m.progress * 100)}%`);
    },
  });
  try {
    const { data } = await worker.recognize(imagen);
    const texto = (data?.text || '').trim();
    if (!texto) return { texto: '', items: [], sumaCalculada: null, total: null };
    const lineas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const { items, suma } = extraerItems(lineas);
    const iva = detectarIva(lineas);
    return {
      texto,
      comercio: detectarComercio(lineas),
      fecha: detectarFecha(texto),
      total: detectarTotal(lineas),
      items,
      iva,
      sumaCalculada: suma,
      sumaEsperada: suma != null ? suma + iva : null,
    };
  } finally {
    await worker.terminate();
  }
}

export async function leerQR(archivo) {
  if (!('BarcodeDetector' in globalThis)) return null;
  const detector = new BarcodeDetector({ formats: ['qr_code'] });
  const bitmap = await createImageBitmap(archivo);
  try {
    const codigos = await detector.detect(bitmap);
    if (!codigos.length) return null;
    const valor = codigos[0].rawValue || '';
    const cdc = valor.match(/\d{44}/);
    return cdc ? cdc[0] : valor.slice(0, 120);
  } finally {
    bitmap.close();
  }
}
