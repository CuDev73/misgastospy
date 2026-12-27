const CACHE = 'gastos-v6';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './ocr.js',
  './qr.js',
  './vendor/jsqr.min.js',
  './manifest.webmanifest',
  './icon.svg',
  './fonts/Inter-Variable.woff2',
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
