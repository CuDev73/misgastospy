# PWA de finanzas personales (MVP)

App web progresiva (PWA) que funciona **sin cuentas**. Registrá gastos e ingresos en guaraníes, escaneá tickets con OCR local, leé el QR del KuDE, revisá los datos antes de guardar y seguí tu presupuesto mensual. Funciona offline después de la primera carga.

## Usar / Instalar

- **Usar en el navegador (PWA):** abrí la app publicada en GitHub Pages (si está habilitado): `https://cudev73.github.io/misgastospy/`. Desde ahí podés instalarla con “Agregar a pantalla de inicio” / “Instalar app”.
- **Descargar:** bajá el ZIP desde [Code → Download ZIP](https://github.com/CuDev73/misgastospy/archive/refs/heads/master.zip) o desde [Releases](https://github.com/CuDev73/misgastospy/releases) (cuando haya una versión publicada).
- **Ejecutar localmente:** ver abajo.

## Cómo probarla

```bash
python3 -m http.server 8080
```

Abrí `http://localhost:8080` (en el celular, `http://IP-DE-TU-PC:8080` en la misma Wi-Fi). Para la guía de instalación por dispositivo (Android, iPhone, computadora), andá a **Ajustes → Ayuda y soporte**.

> La PWA y WebCrypto necesitan `localhost` o **HTTPS** para funcionar. Si la subís a un hosting gratuito con SSL (InfinityFree, Netlify, Vercel, Cloudflare Pages), funciona igual sin backend.

## Estructura

Módulos ES nativos, **sin build ni dependencias npm**:

```
├── index.html               # único HTML, 4 vistas + barra inferior de 5 lugares + guía Ayuda en Ajustes
├── manifest.webmanifest
├── sw.js                    # Service Worker (cachea todo el shell)
├── reglas.md                # reglas y lecciones aprendidas
├── css/
│   ├── tokens.css           # @font-face + variables claro/oscuro
│   └── styles.css           # componentes (plano, bordes 1px, radios 6/14px)
├── js/
│   ├── main.js              # arranque
│   ├── estado.js            # estado en memoria + guardar/cargar/desbloquear
│   ├── db.js                # IndexedDB
│   ├── cifrado.js           # PBKDF2 + AES-GCM
│   ├── calculos.js          # dominio puro: categorías, fijos, comprometido, duplicados
│   ├── ui.js                # helpers DOM, formato ₲, tabla, descargas
│   ├── apariencia.js        # tema, paletas e ícono
│   ├── navegacion.js        # cambio de vistas
│   ├── eventos.js           # listeners de formularios y botones
│   ├── ocr.js               # Tesseract.js + preprocesado + parser
│   ├── qr.js                # jsQR/BarcodeDetector + parser URL KuDE
│   └── vistas/
│       ├── panel.js         # Inicio: disponible, gastado, ingresado y últimos 5
│       ├── resumen.js       # pestaña Resumen: comparación, ritmo y saldo proyectado
│       ├── movimientos.js   # lista, alta manual y ticket/QR
│       ├── fijos.js         # recurrentes y calendario
│       └── ajustes.js       # apariencia, datos, presupuesto
├── assets/
│   ├── icon.svg
│   └── fonts/Inter-Variable.woff2   # Inter auto-hospedada (400/500)
├── vendor/
│   └── jsqr.min.js          # lector QR local (respaldo de BarcodeDetector)
├── tests/
│   ├── validacion.test.mjs   # tests unitarios (node:test)
│   ├── qr.test.mjs          # Tests de QR
│   ├── estructura.test.mjs  # Tests de estructura
│   ├── categorias.test.mjs  # Tests de categorías personalizables
│   ├── smoke_ocr.py         # Tests de OCR (Python/Playwright)
│   └── smoke_qr.py          # Tests de QR (Python/Playwright)
```

## Qué hace

- **Navegación inferior fija** de 5 lugares (Inicio, Movimientos, «+» central, Fijos, Ajustes): el botón central (verde suave) abre el alta de egreso o ingreso; **Inicio** muestra solo disponible del mes, gastado, ingresado y últimos 5 movimientos; el gráfico, el saldo proyectado y la comparación con el mes anterior viven en la pestaña **Resumen** dentro de Movimientos.
- **Alta manual** de gastos e ingresos con selector grande Egreso/Ingreso: monto, fecha, categoría (sugerida por reglas) y comercio.
- **Ticket**: foto o galería → preprocesado local (gris, contraste, Otsu, ancho mínimo 1600 px) → **Tesseract.js en el dispositivo** (PSM 6) → extracción de comercio, fecha, ítems y total → **validación aritmética** (`suma de ítems + IVA` vs `total`) → **pantalla editable** antes de guardar. Nunca se guarda un monto sin confirmación.
- **QR del KuDE (opcional)**: lee el CDC de 44 dígitos, fecha de emisión, RUC receptor/emisor, total e IVA desde la URL del QR (con `BarcodeDetector` si existe o `jsQR` local si no), escaneo en vivo o desde foto, y muestra el texto crudo. Si hay KuDE, su fecha y total tienen prioridad sobre el OCR y se contrasta la suma de los ítems contra el total del QR.
- **Fijos y recurrentes**: alquiler, servicios, suscripciones e ingresos recurrentes; auto-post idempotente, pago confirmado, pausa/edición y cálculo de «Podés gastar hoy» sin doble descuento.
- **Presupuesto mensual** total y por categoría.
- **Personalización**: modo claro/oscuro/sistema, 4 paletas + color propio, ícono propio, nombre de la app y **contraseña opcional** (cifra los datos con AES-GCM / PBKDF2 en el propio celular, salt en metadatos).
- **Exportar/importar** JSON y CSV (`;` + BOM UTF-8 para Excel en español).
- **Estética plana con bordes**: sin sombras ni degradados, Inter 400/500, escala de espaciado 4/8/12/16/24, radios 6 px (controles) y 14 px (tarjetas) (con valores menores en controles auxiliares), colores semánticos verde/rojo/ámbar en claro y oscuro.
- **Categorías personalizables**: en Ajustes podés crear categorías de gastos e ingresos, editar nombre, icono y color, activar/desactivar (una categoría desactivada sigue en el historial pero no aparece en nuevos registros) y borrar solo si no se usan. Las iniciales (Alimentos, Limpieza, Transporte, Salud, Hogar, Tecnología, Educación, Suscripciones y Sueldo, Venta, Otro ingreso) son sugerencias.
- **Ayuda y soporte**: en Ajustes, guía de instalación para Android, iPhone y computadora, y notas sobre el funcionamiento offline y la privacidad.

## Verificación

Sin dependencias npm; se corre con Node 22+ y Playwright (Python):

```bash
for f in js/*.js js/vistas/*.js sw.js; do node --check "$f" || exit 1; done
node --test tests/validacion.test.mjs tests/qr.test.mjs tests/estructura.test.mjs tests/categorias.test.mjs tests/ahorros.test.mjs
python3 tests/smoke_v2.py    # servidor local en :8080
python3 tests/smoke_ocr.py
python3 tests/smoke_qr.py
```

`smoke_v2.py` cubre: 4 secciones, barra inferior de 5 lugares con «+» central de 44 px, Inicio liviano, pestaña Resumen con comparación/gráfico/saldo proyectado, alta manual, categorías por reglas, selector Egreso/Ingreso, fijos + «Podés gastar hoy», auto-post idempotente, filtros, estética plana (bordes 1px, radios 6/14, pesos 400/500, sin sombras/gradientes, `tabular-nums`), modo oscuro, paletas, export/import JSON y CSV, cifrado + bloqueo/desbloqueo, salt en metadatos, offline con Service Worker y alerta de duplicados. `smoke_ocr.py` cubre el preprocesado, PSM 6, ítems `cant x precio`, fecha por contexto e IVA. `smoke_qr.py` cubre foto QR, escaneo en vivo simulado, parseo KuDE, prioridad de total/fecha y offline con jsQR local.

## Privacidad

Todo se guarda en **IndexedDB de tu dispositivo**. No hay servidor, no hay login y **ninguna foto se sube a ningún lado**. El único recurso externo es el código del lector OCR (`cdn.jsdelivr.net`), que se descarga la primera vez con conexión y queda cacheado por el Service Worker para uso posterior sin internet. El lector QR (`vendor/jsqr.min.js`) y la fuente Inter viajan con la app.

**Si activás contraseña no hay recuperación**: si la olvidás, hay que borrar los datos de la app y empezar de nuevo. Exportá una copia JSON antes.

## Límites honestos del MVP

- El OCR en papel térmico arrugado o con poca luz se equivoca; por eso la validación y la revisión humana son obligatorias.
- El motor OCR se descarga la primera vez (requiere conexión) y queda en caché.
- Borrar los datos de navegación o cambiar de celular borra la información si no exportaste una copia.
- No incluye pagos, anuncios ni Play Store.
