const JSQR_LOCAL = './vendor/jsqr.min.js';
let cargandoJsQR = null;

const HOSTS_KUDE = ['ekuatia.set.gov.py', 'www.ekuatia.set.gov.py', 'ekuatia.dnit.gov.py', 'www.ekuatia.dnit.gov.py'];

export function hexATexto(hex) {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  let out = '';
  for (let i = 0; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  return out;
}

export function parsearQRKuDE(texto) {
  const limpio = String(texto || '').trim().replace(/&amp;/gi, '&');
  if (!limpio) return null;
  let url;
  try { url = new URL(limpio); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  if (!HOSTS_KUDE.includes(url.hostname)) return null;
  if (!/\/qr\/?$/i.test(url.pathname)) return null;
  const p = url.searchParams;
  const cdc = (p.get('Id') || '').trim();
  if (!/^\d{44}$/.test(cdc)) return null;

  let fecha = null;
  const fechaDec = hexATexto(p.get('dFeEmiDE') || '');
  const mf = fechaDec && fechaDec.match(/^(\d{4}-\d{2}-\d{2})/);
  if (mf) {
    const [a, m, d] = mf[1].split('-').map(Number);
    const valida = new Date(a, m - 1, d);
    if (valida.getFullYear() === a && valida.getMonth() === m - 1 && valida.getDate() === d) fecha = mf[1];
  }
  if (!fecha) {
    const mc = cdc.slice(25, 33).match(/^(\d{4})(\d{2})(\d{2})$/);
    if (mc) fecha = `${mc[1]}-${mc[2]}-${mc[3]}`;
  }
  const entero = (clave) => {
    const v = p.get(clave);
    if (v == null || v.trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : null;
  };
  const total = entero('dTotGralOpe');
  if (total == null || total < 0) return null;
  const rucReceptor = (p.get('dRucRec') || '').trim() || null;
  const rucEmisor = `${cdc.slice(2, 10)}-${cdc[10]}`;
  return {
    version: p.get('nVersion') || null,
    cdc,
    fecha,
    ruc: rucReceptor || rucEmisor,
    rucReceptor,
    rucEmisor,
    total,
    totalIva: entero('dTotIVA'),
    items: entero('cItems'),
  };
}

function cargarJsQR() {
  if (globalThis.jsQR) return Promise.resolve(globalThis.jsQR);
  if (cargandoJsQR) return cargandoJsQR;
  cargandoJsQR = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = JSQR_LOCAL;
    s.async = true;
    s.onload = () => globalThis.jsQR ? resolve(globalThis.jsQR) : reject(new Error('jsQR no disponible'));
    s.onerror = () => reject(new Error('No se pudo cargar el lector QR local'));
    document.head.appendChild(s);
  }).catch((e) => { cargandoJsQR = null; throw e; });
  return cargandoJsQR;
}

async function porBarcodeDetector(fuente) {
  if (!('BarcodeDetector' in globalThis)) return null;
  try {
    const detector = new BarcodeDetector({ formats: ['qr_code'] });
    const codigos = await detector.detect(fuente);
    return codigos?.length ? (codigos[0].rawValue || '') : null;
  } catch {
    return null;
  }
}

export async function decodificarCanvas(canvas) {
  const porDetector = await porBarcodeDetector(canvas);
  if (porDetector) return porDetector;
  const jsQR = await cargarJsQR();
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const res = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
  return res?.data || null;
}

function canvasDesdeFuente(fuente, ancho, alto, maxLado) {
  const escala = Math.min(1, maxLado / Math.max(ancho, alto));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(ancho * escala));
  canvas.height = Math.max(1, Math.round(alto * escala));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(fuente, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function leerQR(archivo) {
  const bitmap = await createImageBitmap(archivo);
  try {
    const canvas = canvasDesdeFuente(bitmap, bitmap.width, bitmap.height, 1200);
    return await decodificarCanvas(canvas);
  } finally {
    bitmap.close();
  }
}

export async function iniciarEscanerQR(video, { onCodigo, onError, intervalo = 200 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Cámara no disponible');
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' } }, audio: false,
  });
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play().catch(() => {});
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let activo = true;
  let ocupado = false;
  const detener = () => {
    activo = false;
    clearInterval(timer);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  const timer = setInterval(async () => {
    if (!activo || ocupado || video.readyState < 2 || !video.videoWidth) return;
    ocupado = true;
    try {
      const escala = Math.min(1, 1000 / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.round(video.videoWidth * escala));
      const h = Math.max(1, Math.round(video.videoHeight * escala));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx.drawImage(video, 0, 0, w, h);
      const texto = await decodificarCanvas(canvas);
      if (texto && activo) {
        detener();
        onCodigo?.(texto);
      }
    } catch (err) {
      if (activo) { detener(); onError?.(err); }
    } finally {
      ocupado = false;
    }
  }, intervalo);
  return { detener };
}
