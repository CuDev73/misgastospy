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

function fechaValida(anio, mes, dia) {
  if (anio < 100) anio += 2000;
  if (anio < 2000 || anio > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const d = new Date(anio, mes - 1, dia);
  if (d.getFullYear() !== anio || d.getMonth() !== mes - 1 || d.getDate() !== dia) return null;
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
function fechaEnLinea(linea) {
  let m = String(linea).match(/\b(\d{4})[/-](\d{1,2})[/-](\d{1,2})\b/);
  if (m) {
    const f = fechaValida(Number(m[1]), Number(m[2]), Number(m[3]));
    if (f) return f;
  }
  m = String(linea).match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  if (m) return fechaValida(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}
export function detectarFecha(texto) {
  const lineas = String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const ignorar = /(timbrado|vigencia|vencimiento|vence|inicio\s+de\s+actividades)/i;
  const clave = /(fecha|emisi[oó]n|emitid[oa])/i;
  for (let i = 0; i < lineas.length; i++) {
    if (ignorar.test(lineas[i]) || !clave.test(lineas[i])) continue;
    const f = fechaEnLinea(lineas[i]);
    if (f) return f;
    if (i + 1 < lineas.length && !ignorar.test(lineas[i + 1])) {
      const f2 = fechaEnLinea(lineas[i + 1]);
      if (f2) return f2;
    }
  }
  for (const l of lineas) {
    if (ignorar.test(l)) continue;
    const f = fechaEnLinea(l);
    if (f) return f;
  }
  return null;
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

const MULT = /(\d+(?:[.,]\d+)?)\s*[xX×]\s*(?:Gs\.?\s*)?([\d][\d.,]*)/;

export function extraerItems(lineas) {
  const saltar = /(total|subtotal|iva|descuento|ruc|timbrado|cdc|fecha|hora|factura|e-kuatia|cambio|efectivo|tarjeta|credito|debito|cliente|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i;
  const items = [];
  let suma = 0;
  for (const l of lineas) {
    if (saltar.test(l)) continue;
    const montos = buscarMontos(l);
    const mult = l.match(MULT);
    let val = null;
    if (mult) {
      const cant = aNumero(mult[1]);
      const precio = aNumero(mult[2]);
      const esperado = cant != null && precio != null ? Math.round(cant * precio) : null;
      // "2 x 3.500 7.000": el último monto es el total impreso de la línea.
      // "2 x 3.500": sólo viene cantidad y precio unitario, se calcula el total.
      if (montos.length >= 2) val = montos[montos.length - 1];
      else if (esperado != null) val = esperado;
      else if (montos.length) val = montos[montos.length - 1];
    } else if (montos.length) {
      val = montos[montos.length - 1];
    }
    if (val == null) continue;
    let desc = l.replace(/Gs\.?\s*[\d.,]+/gi, '');
    if (mult) desc = desc.replace(/(\d+(?:[.,]\d+)?)\s*[xX×]\s*(?:Gs\.?\s*)?[\d.,]+(?:\s+[\d.,]+)?/g, ' ');
    desc = desc.replace(/(?:^|\s)[\d.,]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
    if (desc.length < 2) desc = 'Ítem';
    items.push(`${desc} — ${val}`);
    suma += val;
  }
  return { items, suma: items.length ? suma : null };
}

/**
 * Gris -> contraste (percentiles 2..98) -> binarización Otsu.
 * Recibe RGBA y devuelve RGBA en blanco/negro opaco. Pura para poder testearla.
 */
export function preprocesarPixeles(data, ancho, alto) {
  const n = ancho * alto;
  const gris = new Uint8ClampedArray(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const g = Math.round(data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114);
    gris[i] = g;
    hist[g]++;
  }
  let acum = 0;
  let min = 0;
  let max = 255;
  const bajo = Math.floor(n * 0.02);
  const altoP = Math.max(1, Math.floor(n * 0.98));
  for (let v = 0; v < 256; v++) { acum += hist[v]; if (acum >= bajo) { min = v; break; } }
  acum = 0;
  for (let v = 0; v < 256; v++) { acum += hist[v]; if (acum >= altoP) { max = v; break; } }
  if (max <= min) max = Math.min(255, min + 1);
  const estirado = new Uint8ClampedArray(n);
  const hist2 = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(255, Math.round((gris[i] - min) * 255 / (max - min))));
    estirado[i] = v;
    hist2[v]++;
  }
  let sumaTotal = 0;
  for (let v = 0; v < 256; v++) sumaTotal += v * hist2[v];
  let sumaB = 0;
  let pesoB = 0;
  let maxVar = -1;
  let umbral = 127;
  for (let v = 0; v < 256; v++) {
    pesoB += hist2[v];
    if (!pesoB) continue;
    const pesoF = n - pesoB;
    if (!pesoF) break;
    sumaB += v * hist2[v];
    const mB = sumaB / pesoB;
    const mF = (sumaTotal - sumaB) / pesoF;
    const varB = pesoB * pesoF * (mB - mF) * (mB - mF);
    if (varB > maxVar) { maxVar = varB; umbral = v; }
  }
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < n; i++) {
    const v = estirado[i] > umbral ? 255 : 0;
    const j = i * 4;
    out[j] = v; out[j + 1] = v; out[j + 2] = v; out[j + 3] = 255;
  }
  return out;
}

async function cargarFuente(imagen) {
  if (typeof HTMLCanvasElement !== 'undefined' && imagen instanceof HTMLCanvasElement) {
    return { fuente: imagen, ancho: imagen.width, alto: imagen.height, cerrar: () => {} };
  }
  if (typeof Blob !== 'undefined' && imagen instanceof Blob) {
    const bmp = await createImageBitmap(imagen);
    return { fuente: bmp, ancho: bmp.width, alto: bmp.height, cerrar: () => bmp.close() };
  }
  if (typeof HTMLImageElement !== 'undefined' && imagen instanceof HTMLImageElement) {
    if (!imagen.complete) await imagen.decode();
    return { fuente: imagen, ancho: imagen.naturalWidth, alto: imagen.naturalHeight, cerrar: () => {} };
  }
  const url = typeof imagen === 'string' ? imagen : URL.createObjectURL(imagen);
  const img = new Image();
  try {
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
  } finally {
    if (typeof imagen !== 'string') URL.revokeObjectURL(url);
  }
  return { fuente: img, ancho: img.naturalWidth, alto: img.naturalHeight, cerrar: () => {} };
}

export async function preprocesarImagen(imagen) {
  const { fuente, ancho, alto, cerrar } = await cargarFuente(imagen);
  try {
    const anchoObjetivo = ancho < 1600 ? 1600 : Math.min(ancho, 2400);
    const escala = anchoObjetivo / Math.max(1, ancho);
    const w = Math.max(1, Math.round(ancho * escala));
    const h = Math.max(1, Math.round(alto * escala));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(fuente, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    img.data.set(preprocesarPixeles(img.data, w, h));
    ctx.putImageData(img, 0, 0);
    return canvas;
  } finally {
    cerrar();
  }
}

export async function procesarTicket(imagen, onProgreso = () => {}) {
  onProgreso('Preparando imagen del ticket…');
  const canvas = await preprocesarImagen(imagen);
  const T = await cargarTesseract();
  onProgreso('Cargando lector en el celular…');
  const worker = await T.createWorker('spa', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgreso(`Leyendo ticket: ${Math.round(m.progress * 100)}%`);
    },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: T.PSM?.SINGLE_BLOCK ?? '6' });
    const { data } = await worker.recognize(canvas);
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
