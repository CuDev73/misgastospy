# PWA de finanzas personales (MVP)

App instalable en el celular, **gratis, offline y sin cuentas**. Registrá gastos e ingresos en guaraníes, escaneá tickets con OCR local, revisá los datos antes de guardar y seguí tu presupuesto mensual.

## Cómo probarla

```bash
cd pwa
python3 -m http.server 8080
```

Abrí `http://localhost:8080` (en el celular, `http://IP-DE-TU-PC:8080` en la misma Wi-Fi). Para instalarla como app: menú del navegador → «Agregar a pantalla de inicio» / «Instalar app».

> La PWA y WebCrypto necesitan `localhost` o **HTTPS** para funcionar. Si la subís a un hosting gratuito con SSL (InfinityFree, Netlify, Vercel, Cloudflare Pages), funciona igual sin backend.

## Qué hace

- **Alta manual** de gastos e ingresos: monto, fecha, categoría (sugerida por reglas), comercio y nota.
- **Ticket**: foto o galería → preprocesado local → **Tesseract.js en el dispositivo** → extracción de comercio, fecha, ítems y total → **validación aritmética** (`suma de ítems` vs `total`) → **pantalla editable** antes de guardar. Nunca se guarda un monto sin confirmación.
- **QR del KuDE (opcional)**: lee el CDC de 44 dígitos sin OCR y te lleva a e-Kuatia de la DNIT para contrastar el monto. El QR no trae los ítems offline.
- **Resumen mensual**: gastos, ingresos, saldo, presupuesto total y por categoría, comparación con el mes anterior, gasto por comercio.
- **Personalización**: modo claro/oscuro/sistema, 4 paletas + color propio, ícono propio, nombre de la app y **contraseña opcional** (cifra los datos con AES-GCM / PBKDF2 en el propio celular).
- **Exportar/importar** JSON y CSV desde el primer día.

## Verificación

Sin dependencias npm; se corre con Node 22+ y Playwright (Python):

```bash
node --check app.js && node --check ocr.js && node --check sw.js
node --test tests/validacion.test.mjs
python3 smoke_v2.py   # con el servidor local en :8080
```

`smoke_v2.py` cubre: 4 secciones, alta manual, categorías por reglas, fijos + «Podés gastar hoy», auto-post idempotente, filtros, bordes 0 px, `tabular-nums`, modo oscuro, paletas, export/import JSON y CSV, cifrado + bloqueo/desbloqueo, salt en metadatos, modo offline con Service Worker y alerta de duplicados.

## Privacidad

Todo se guarda en **IndexedDB de tu dispositivo**. No hay servidor, no hay login y **ninguna foto se sube a ningún lado**. El único recurso externo es el código del lector OCR (`cdn.jsdelivr.net`), que se descarga la primera vez con conexión y queda cacheado por el Service Worker para uso posterior sin internet.

**Si activás contraseña no hay recuperación**: si la olvidás, hay que borrar los datos de la app y empezar de nuevo. Exportá una copia JSON antes.

## Límites honestos del MVP

- El OCR en papel térmico arrugado o con poca luz se equivoca; por eso la validación y la revisión humana son obligatorias.
- Los modelos de OCR pesan ~10–30 MB la primera vez (luego quedan en caché).
- Borrar los datos de navegación o cambiar de celular borra la información si no exportaste una copia.
- No incluye pagos, anuncios ni Play Store.

## Estado del proyecto más amplio

La carpeta `design/` conserva los tokens de la dirección anterior por si más adelante se retoma ese proyecto. Esta PWA es independiente y no necesita Supabase, claves ni mini laptop.
