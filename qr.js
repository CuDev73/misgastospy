const JSQR_LOCAL = './vendor/jsqr.min.js';
let cargandoJsQR = null;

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
      const c = canvasDesdeFuente(video, video.videoWidth, video.videoHeight, 1000);
      const texto = await decodificarCanvas(c);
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
