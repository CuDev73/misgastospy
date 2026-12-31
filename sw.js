const CACHE = 'gastos-v19';
const SHELL = [
  './',
  './index.html',
  './css/tokens.css',
  './css/styles.css',
  './js/main.js',
  './js/estado.js',
  './js/db.js',
  './js/cifrado.js',
  './js/calculos.js',
  './js/iconos.js',
  './js/ui.js',
  './js/apariencia.js',
  './js/navegacion.js',
  './js/eventos.js',
  './js/ocr.js',
  './js/qr.js',
  './js/apoyo.js',
  './js/recordatorios.js',
  './js/vistas/panel.js',
  './js/vistas/resumen.js',
  './js/vistas/movimientos.js',
  './js/vistas/presupuesto.js',
  './js/vistas/fijos.js',
  './js/vistas/ahorros.js',
  './js/vistas/ajustes.js',
  './js/vistas/onboarding.js',
  './vendor/jsqr.min.js',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/fonts/Inter-Variable.woff2',
  './assets/fonts/PixelifySans-latin.woff2',
  './assets/fonts/PixelifySans-latin-ext.woff2',
  './assets/fonts/PressStart2P-latin.woff2',
  './assets/fonts/VT323-latin.woff2',
  './assets/fonts/OFL-Inter.txt',
  './assets/fonts/OFL-PixelifySans.txt',
  './assets/fonts/OFL-PressStart2P.txt',
  './assets/fonts/OFL-VT323.txt',
  './manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const esExterno = url.origin !== self.location.origin;
  if (esExterno && !/jsdelivr\.net|projectnaptha\.com|tesseract/.test(url.host)) return;

  e.respondWith(
    caches.match(req).then((cacheada) => {
      if (cacheada) return cacheada;
      return fetch(req).then((resp) => {
        if (resp.ok) {
          const copia = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return resp;
      });
    })
  );
});
