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

/**
 * Convierte texto numérico a número respetando el formato paraguayo:
 * punto para miles y coma para decimales (50.000,00 -> 50000; 14.300 -> 14300).
 */
export function aNumero(s) {
  let t = String(s ?? '').replace(/Gs\.?|₲|€|EUR|USD|\$/gi, '').replace(/\s/g, '').replace(/[^\d.,-]/g, '');
  if (!t) return null;
  const signo = t.startsWith('-') ? -1 : 1;
  t = t.replace(/-/g, '');
  if (!t) return null;
  if (t.includes(',') && t.includes('.')) {
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/,/g, '');
  } else if (t.includes(',')) {
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else if (/,\d{1,2}$/.test(t)) t = t.replace(',', '.');
    else t = t.replace(/,/g, '');
  } else if (t.includes('.')) {
    // 1.250.000 es miles; 35.00 (dos decimales) es decimal.
    if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '');
  }
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return n * signo;
}

// Cantidades con decimales (10,234 L -> 10.234): la coma siempre es decimal.
function aNumeroCantidad(s) {
  let t = String(s || '').replace(/\s/g, '');
  if (t.includes(',') && t.includes('.')) {
    if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(/,/g, '');
  } else if (t.includes(',')) t = t.replace(',', '.');
  const n = Number(t.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

const RX_MONTO = /(?:(Gs\.?|₲|€|EUR|USD|\$)\s*)?(?<![\d.,/-])(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d.,/-])/gi;

/**
 * Extrae importes de una línea o texto. Descarta códigos de barras (números
 * largos sin separadores de miles), RUC, fechas y teléfonos.
 * `minimo` permite leer tickets en euros/dólares con totales chicos (< 100).
 */
export function buscarMontos(texto, minimo = 100) {
  const out = [];
  for (const m of String(texto ?? '').matchAll(RX_MONTO)) {
    const tieneMoneda = !!m[1];
    const raw = m[2];
    const digitos = raw.replace(/\D/g, '');
    // Código de barras / código interno: 9 o más dígitos corridos sin moneda ni separadores.
    if (!tieneMoneda && digitos.length >= 9 && !raw.includes('.') && !raw.includes(',')) continue;
    const n = aNumero(raw);
    if (n != null && n >= minimo) out.push(n);
  }
  return out;
}

const RE_TOTAL_PROHIBIDO = /sub\s*-?\s*total|\btotal\s+(?:de\s+)?(?:iva|impuestos?|art[ií]culos?|[ií]tems?|items?|productos?|unidades?|ahorro|descuentos?|exentas?|gravadas?)|^\s*(?:pago|pagado|recibido|vuelto|cambio|efectivo|tarjeta|entrega)\b/i;
const RE_TOTAL_FUERTE = /total\s*(?:a\s*pagar|general|final|compra|factura|neto|euros?|usd)|importe\s*(?:total\s*)?a\s*pagar|neto\s*a\s*pagar|\ba\s+pagar\b/i;
const RE_TOTAL_DEBIL = /\btotal\b/i;

export function detectarTotal(lineas) {
  const lista = (lineas || []).map((l) => String(l));
  let mejor = null;
  for (let i = lista.length - 1; i >= 0; i--) {
    const l = lista[i];
    if (RE_TOTAL_PROHIBIDO.test(l)) continue;
    const fuerte = RE_TOTAL_FUERTE.test(l);
    if (!fuerte && !RE_TOTAL_DEBIL.test(l)) continue;
    let nums = buscarMontos(l, 1);
    if (!nums.length) {
      // El importe puede estar en la línea siguiente (etiqueta sola).
      for (let j = i + 1; j <= Math.min(i + 2, lista.length - 1); j++) {
        if (RE_TOTAL_PROHIBIDO.test(lista[j])) continue;
        const n2 = buscarMontos(lista[j], 1);
        if (n2.length) { nums = n2; break; }
      }
    }
    if (!nums.length) continue;
    const score = fuerte ? 3 : 2;
    const valor = nums[nums.length - 1];
    if (!mejor || score > mejor.score) mejor = { valor, score, i };
    // Al iterar de abajo hacia arriba, a igual score nos quedamos con el primero (el más bajo).
  }
  if (mejor) return mejor.valor;
  // Reserva: mayor importe que no parezca código ni pago.
  const permitidas = lista.filter((l) => !RE_TOTAL_PROHIBIDO.test(l) && !/vuelto|recibido|cambio|efectivo|tarjeta|descuento/i.test(l));
  const todos = buscarMontos(permitidas.join('\n'), 1);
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
function fechaCercaDeClave(linea) {
  const m = String(linea).match(/(fecha(?:\s+de)?\s*(?:emisi[oó]n|factura|ticket|compra)?|emisi[oó]n|emitid[oa])/i);
  if (!m) return null;
  const tras = fechaEnLinea(linea.slice(m.index));
  if (tras) return tras;
  return fechaEnLinea(linea.slice(0, m.index));
}
export function detectarFecha(texto) {
  const lineas = String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const ignorar = /(timbrado|vigencia|vencimiento|vence|inicio\s+de\s+actividades)/i;
  const clave = /(fecha|emisi[oó]n|emitid[oa])/i;
  for (const l of lineas) {
    if (!clave.test(l)) continue;
    const f = fechaCercaDeClave(l);
    if (f) return f;
  }
  for (let i = 0; i < lineas.length; i++) {
    if (!clave.test(lineas[i])) continue;
    if (i + 1 < lineas.length && !ignorar.test(lineas[i + 1])) {
      const f = fechaEnLinea(lineas[i + 1]);
      if (f) return f;
    }
  }
  for (const l of lineas) {
    if (ignorar.test(l)) continue;
    const f = fechaEnLinea(l);
    if (f) return f;
  }
  return null;
}

const MARCAS_CONOCIDAS = [
  [/sabadell/i, 'Banco Sabadell'],
  [/bbva/i, 'BBVA'],
  [/santander/i, 'Banco Santander'],
  [/caixabank|la\s+caixa/i, 'CaixaBank'],
  [/banco\s+familiar/i, 'Banco Familiar'],
];

export function detectarComercio(lineas) {
  const todos = (lineas || []).map((l) => String(l)).join(' ');
  for (const [rx, nombre] of MARCAS_CONOCIDAS) {
    if (rx.test(todos)) return nombre;
  }
  const ignorar = /(?:^|\s)(?:ruc|timbrado|fecha|hora|cdc|factura|simplificada|documento|comprobante|cliente|total|subtotal|iva|imp|e-?kuatia|telefono|tel[eé]fono|tlf\.?|tel\.?|n\.?i\.?f\.?|c\.?i\.?f\.?|nif|cif|dni|direcci[oó]n|dir\.?|sucursal|suc\.?|casa\s+central|ticket|bienvenid[oa]|informese|nuestras|oficinas|s[ií]ganos|vis[ií]tenos|consulte|gracias|vuelva|www\.|https?:|@|cajero|caja|vendedor|pedido|mesa|nota\s+de|recibo|avda?\.?|calle|ruta|local|codigo|descripcion|cantidad|precio|importe|comerciante|minorista|devoluciones|tarjeta|visa)(?=\s|$|[.:,])/i;
  for (const raw of (lineas || []).slice(0, 10)) {
    let t = String(raw).replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 .,&'-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.length < 3 || t.length > 60) continue;
    if (/^\d+$/.test(t)) continue;
    if (ignorar.test(t)) continue;
    // Líneas con letras sueltas suelen ser basura del OCR (p. ej. «1 en ... B BENG VP»).
    if (/(?:^|\s)[A-Za-z](?=\s|$)/.test(t)) continue;
    const letras = (t.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) || []).length;
    const digitos = (t.match(/\d/g) || []).length;
    if (letras < 3 || digitos > 8) continue;
    t = t.replace(/^[\s.,&-]+|[\s,&-]+$/g, '');
    if (t.length >= 3) return t.slice(0, 60);
  }
  return '';
}

/**
 * IVA incluido en el precio (Paraguay). Devuelve el IVA total impreso:
 * suma las tasas 5% y 10% si vienen desglosadas, o toma «TOTAL IVA».
 */
export function detectarIva(lineas) {
  let totalIva = null;
  const porTasa = {};
  for (const l of lineas || []) {
    if (!/\biva\b/i.test(l)) continue;
    const nums = buscarMontos(l);
    if (!nums.length) continue;
    const n = nums[nums.length - 1];
    if (/total\s+(?:de\s+)?iva/i.test(l)) { totalIva = n; continue; }
    const mTasa = l.match(/iva\s*(?:incluido\s*)?(\d{1,2})\s*%/i) || l.match(/\((\d{1,2})\s*%\)/);
    if (mTasa) {
      const tasa = Number(mTasa[1]);
      if (tasa === 5 || tasa === 10) porTasa[tasa] = n;
    } else {
      porTasa.otro = n;
    }
  }
  if (totalIva != null) return totalIva;
  const vals = Object.values(porTasa);
  return vals.length ? vals.reduce((a, b) => a + b, 0) : 0;
}

const MULT = /(\d+(?:[.,]\d+)?)\s*(?:kgs?|gr?|lt?s?|l|ml|un|u|und|pcs?)?\s*[xX×]\s*(?:Gs\.?\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d+)?)/i;

const RE_METADATA = /(?:^|\s)(?:ruc|timbrado|cdc|fecha|hora|factura|simplificada|documento|comprobante|e-?kuatia|cliente|direcci[oó]n|tel[eé]fono|tlf\.?|tel\.?|n\.?i\.?f\.?|c\.?i\.?f\.?|nif|cif|dni|cajero|caja|vendedor|ticket|bienvenid[oa]|informese|nuestras|oficinas|gracias|vuelva|condici[oó]n|moneda|pedido|mesa|codigo|descripcion|cantidad|precio|importe|comerciante|minorista|devoluciones|tarjeta|visa)(?=\s|$|[.:,])/i;
const RE_PAGO = /vuelto|recibido|cambio|efectivo|tarjeta|cheque|transferencia|pago\s+con|entrega|redondeo|ahorro|saldo\s+(?:anterior|a\s+favor)|pedido|mesa\b|cajero|caja\b|vendedor|cliente|direcci[oó]n|tel[eé]fono|whatsapp|instagram|www\.|https?:/i;
const RE_RESUMEN = /(?:^|\s)(?:sub\s*-?\s*total|subtotal|total|iva|gravad[oa]s?|exent[oa]s?|liquidaci[oó]n)(?=\s|$|[.:(])/i;

function limpiarDesc(l, mult) {
  let d = String(l).replace(/Gs\.?\s*[\d.,]+/gi, ' ');
  if (mult) d = d.replace(/(\d+(?:[.,]\d+)?)\s*(?:kgs?|gr?|lt?s?|l|ml|un|u|und|pcs?)?\s*[xX×]\s*(?:Gs\.?\s*)?[\d.,]+(?:\s+[\d.,]+)?/gi, ' ');
  d = d.replace(/(?:^|\s)\d{6,}(?=\s|$)/g, ' ');
  d = d.replace(/(?:^|\s)[\d.,]+(?=\s|$)/g, ' ');
  return d.replace(/\s+/g, ' ').trim();
}

export function extraerItems(lineas) {
  const items = [];
  let suma = 0;
  let pendiente = null;
  for (const raw of lineas || []) {
    const l = String(raw).replace(/\s+/g, ' ').trim();
    if (!l) continue;

    // Descuentos: restan del total (no son un producto).
    if (/^(?:descuento|desc\.?|dcto)\b/i.test(l)) {
      const nums = buscarMontos(l.replace(/-\s*(?=\d)/g, ' '));
      if (nums.length) {
        const val = Math.abs(nums[nums.length - 1]);
        items.push(`Descuento — -${val}`);
        suma -= val;
      }
      pendiente = null;
      continue;
    }
    if (RE_METADATA.test(l) || RE_PAGO.test(l) || RE_RESUMEN.test(l)) { pendiente = null; continue; }
    if (/cant(?:idad)?\s+.*(?:descrip|producto|precio)|descripci[oó]n.*precio|precio\s+unitario|importe\s+total/i.test(l)) { pendiente = null; continue; }

    const esMonedaExtranjera = /(?:€|EUR|USD|\$)/i.test(l) || (/(?:total|importe|pagar|euros?)/i.test(l) && /\d+\.\d{2}\b/.test(l));
    const montos = buscarMontos(l, esMonedaExtranjera ? 1 : 100);
    const mult = l.match(MULT);
    if (mult) {
      const cant = aNumeroCantidad(mult[1]);
      const precio = aNumero(mult[2]);
      const esperado = cant != null && precio != null ? Math.round(cant * precio) : null;
      // "2 x 3.500 7.000": el último monto es el total impreso de la línea.
      // "2 x 3.500": sólo viene cantidad y precio unitario, se calcula el total.
      let val = null;
      if (montos.length >= 2) val = montos[montos.length - 1];
      else if (esperado != null) val = esperado;
      else if (montos.length) val = montos[montos.length - 1];
      if (val == null) continue;
      let desc = limpiarDesc(l, mult);
      if (desc.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').length < 2) desc = pendiente || 'Ítem';
      items.push(`${desc} — ${val}`);
      suma += val;
      pendiente = null;
      continue;
    }
    if (montos.length) {
      const desc = limpiarDesc(l, null);
      if (desc.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').length >= 2) {
        const val = montos[montos.length - 1];
        items.push(`${desc} — ${val}`);
        suma += val;
        pendiente = null;
      }
      // Línea con sólo números/código (p. ej. código de barras): se ignora.
      continue;
    }
    // Línea sin montos: puede ser el nombre de un ítem que continúa en la línea siguiente.
    const nombre = limpiarDesc(l, null);
    if (nombre.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '').length >= 2 && nombre.length <= 80) {
      pendiente = nombre;
    }
  }
  return { items, suma: items.length ? suma : null };
}

/**
 * Coherencia aritmética del ticket. En Paraguay los precios ya incluyen IVA,
 * así que la suma de ítems debe coincidir con el total. Se acepta como
 * compatibilidad el caso legado en que el total sume además el IVA aparte.
 */
export function evaluarCoherenciaTicket({ suma, iva, total }) {
  if (suma == null || total == null) return { sumaEsperada: suma, modoIva: null, coherente: false };
  const tol = Math.max(50, total * 0.01);
  if (Math.abs(suma - total) <= tol) return { sumaEsperada: suma, modoIva: 'incluido', coherente: true };
  if (iva > 0 && Math.abs(suma + iva - total) <= tol) return { sumaEsperada: suma + iva, modoIva: 'agregado', coherente: true };
  return { sumaEsperada: suma, modoIva: 'incluido', coherente: false };
}

function otsuGlobal(gris, n) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[gris[i]]++;
  let sumaTotal = 0;
  for (let v = 0; v < 256; v++) sumaTotal += v * hist[v];
  let sumaB = 0, pesoB = 0, maxVar = -1, umbral = 127;
  for (let v = 0; v < 256; v++) {
    pesoB += hist[v];
    if (!pesoB) continue;
    const pesoF = n - pesoB;
    if (!pesoF) break;
    sumaB += v * hist[v];
    const mB = sumaB / pesoB;
    const mF = (sumaTotal - sumaB) / pesoF;
    const varB = pesoB * pesoF * (mB - mF) * (mB - mF);
    if (varB > maxVar) { maxVar = varB; umbral = v; }
  }
  return umbral;
}

/**
 * Gris -> contraste (percentiles 2..98) -> binarización adaptativa local (Sauvola).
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
  for (let i = 0; i < n; i++) {
    estirado[i] = Math.max(0, Math.min(255, Math.round((gris[i] - min) * 255 / (max - min))));
  }
  const out = new Uint8ClampedArray(data.length);
  if (ancho < 16 || alto < 16) {
    const u = otsuGlobal(estirado, n);
    for (let i = 0; i < n; i++) {
      const v = estirado[i] > u ? 255 : 0;
      const j = i * 4;
      out[j] = v; out[j + 1] = v; out[j + 2] = v; out[j + 3] = 255;
    }
    return out;
  }
  // Integrales para la media y desviación local (ventana ~ ancho/32, mínimo 17x17).
  const W = ancho + 1;
  const suma = new Float64Array(W * (alto + 1));
  const suma2 = new Float64Array(W * (alto + 1));
  for (let y = 1; y <= alto; y++) {
    let rs = 0, rs2 = 0;
    for (let x = 1; x <= ancho; x++) {
      const v = estirado[(y - 1) * ancho + (x - 1)];
      rs += v; rs2 += v * v;
      const k = y * W + x;
      suma[k] = suma[k - W] + rs;
      suma2[k] = suma2[k - W] + rs2;
    }
  }
  const r = Math.max(8, Math.round(Math.min(ancho, alto) / 32));
  const kSauvola = 0.2;
  const R = 128;
  for (let y = 0; y < alto; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(alto - 1, y + r);
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(ancho - 1, x + r);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const a = (y1 + 1) * W + (x1 + 1);
      const b = y0 * W + (x1 + 1);
      const c = (y1 + 1) * W + x0;
      const d = y0 * W + x0;
      const sum = suma[a] - suma[b] - suma[c] + suma[d];
      const sum2 = suma2[a] - suma2[b] - suma2[c] + suma2[d];
      const mean = sum / area;
      const variance = Math.max(0, sum2 / area - mean * mean);
      const std = Math.sqrt(variance);
      const umbral = mean * (1 + kSauvola * (std / R - 1));
      const v = estirado[y * ancho + x] > umbral ? 255 : 0;
      const j = (y * ancho + x) * 4;
      out[j] = v; out[j + 1] = v; out[j + 2] = v; out[j + 3] = 255;
    }
  }
  return out;
}

async function cargarFuente(imagen) {
  if (typeof HTMLCanvasElement !== 'undefined' && imagen instanceof HTMLCanvasElement) {
    return { fuente: imagen, ancho: imagen.width, alto: imagen.height, cerrar: () => {} };
  }
  if (typeof Blob !== 'undefined' && imagen instanceof Blob) {
    let bmp;
    try {
      // Respeta la orientación EXIF de las fotos de celular.
      bmp = await createImageBitmap(imagen, { imageOrientation: 'from-image' });
    } catch {
      bmp = await createImageBitmap(imagen);
    }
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
  let canvas;
  try {
    canvas = await preprocesarImagen(imagen);
  } catch (err) {
    const e = new Error('No se pudo abrir la imagen. Probá con otra foto o cargá el gasto a mano.');
    e.code = 'imagen';
    e.cause = err;
    throw e;
  }
  let T;
  try {
    T = await cargarTesseract();
  } catch (err) {
    const e = new Error('No se pudo cargar el lector OCR. Conectate una vez y reintentá.');
    e.code = 'ocr';
    e.cause = err;
    throw e;
  }
  onProgreso('Cargando lector en el celular…');
  let worker = null;
  let ultimoError = null;
  // Preferimos español para los tickets locales; si falla, inglés como respaldo.
  for (const lang of ['spa', 'eng']) {
    try {
      worker = await T.createWorker(lang, 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') onProgreso(`Leyendo ticket: ${Math.round((m.progress || 0) * 100)}%`);
        },
      });
      break;
    } catch (err) {
      ultimoError = err;
    }
  }
  if (!worker) {
    const e = new Error('No se pudo iniciar el lector OCR en este dispositivo.');
    e.code = 'worker';
    e.cause = ultimoError;
    throw e;
  }
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: T.PSM?.SINGLE_BLOCK ?? '6',
      preserve_interword_spaces: '1',
    });
    onProgreso('Leyendo ticket…');
    const { data } = await worker.recognize(canvas);
    const texto = (data?.text || '').trim();
    if (!texto) {
      return {
        texto: '', comercio: '', fecha: null, items: [], sumaCalculada: null,
        total: null, iva: 0, sumaEsperada: null, modoIva: null, coherente: false,
      };
    }
    const lineas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const { items, suma } = extraerItems(lineas);
    const iva = detectarIva(lineas);
    const total = detectarTotal(lineas);
    const { sumaEsperada, modoIva, coherente } = evaluarCoherenciaTicket({ suma, iva, total });
    return {
      texto,
      comercio: detectarComercio(lineas),
      fecha: detectarFecha(texto),
      total,
      items,
      iva,
      sumaCalculada: suma,
      sumaEsperada,
      modoIva,
      coherente,
    };
  } finally {
    try { await worker.terminate(); } catch { /* nada */ }
  }
}
