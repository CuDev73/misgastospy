# MisGastosPy

PWA de finanzas personales para Paraguay, **sin cuentas ni servidores**. Registra gastos e ingresos en guaraníes (₲), lee tickets con OCR local y QR de KuDE, organiza gastos fijos y presupuestos por categoría, planea metas de ahorro y calcula cuánto podés gastar sin tocar el dinero reservado. Funciona offline después de la primera carga.

## Usar / instalar

- **En el navegador (PWA):** `https://cudev73.github.io/misgastospy/` si GitHub Pages está habilitado. Desde ahí se puede instalar con «Agregar a pantalla de inicio» / «Instalar app».
- **Código:** [github.com/CuDev73/misgastospy](https://github.com/CuDev73/misgastospy) (Code → Download ZIP o Releases).
- **Localmente:**

```bash
python3 -m http.server 8080
# abrir http://localhost:8080 (en el celular, http://IP-DE-TU-PC:8080 en la misma Wi-Fi)
```

> La PWA, el Service Worker y WebCrypto necesitan `localhost` o **HTTPS**. En un hosting estático con SSL (GitHub Pages, Netlify, Vercel, Cloudflare Pages) funciona igual, sin backend.

## Primeros pasos (onboarding)

La primera vez se muestra una presentación de 4 pasos:

1. **Bienvenida:** qué hace la app y qué se puede cargar (gastos, ingresos, tickets, fijos).
2. **Perfil:** cómo te llamás, ingreso mensual (opcional) y presupuesto mensual para gastos. La app sugiere destinar el **80 % del ingreso** a gastos y permite cambiarlo. Los montos se muestran con separador de miles mientras escribís.
3. **Guía:** cómo está organizada la app (Inicio, Movimientos, Presupuesto con Gastos fijos, Ahorros y Ajustes).
4. **Metas de ahorro:** qué es una meta, diferencia entre **Seguimiento** (solo progreso) y **Reservado** (se descuenta del disponible) y cómo crear aportes, retiros y transferencias.

Se puede **omitir** la guía; en ambos casos queda guardado que ya se vio. El nombre se usa para el saludo de Inicio y el presupuesto sugerido. La guía se puede volver a abrir desde **Ajustes → Tu perfil → Ver guía inicial**. Los usuarios que ya tenían datos de versiones anteriores no ven el onboarding automáticamente.

## Qué incluye

### Inicio y Movimientos

- **Inicio** muestra el saludo, el disponible del mes, los **gastos fijos del mes**, lo gastado, lo ingresado y los últimos 5 movimientos, con accesos directos a **Ver presupuesto** y **Ver / agregar gastos fijos**. Si todavía no hay datos aparece la tarjeta «Primeros pasos».
- **Ayuda global:** cada sección tiene un botón `?` (`data-ayuda`) que abre un modal breve con la explicación del apartado y del cálculo; los textos explicativos largos dentro de las pantallas se reemplazaron por esta ayuda bajo demanda.
- **Formato de miles en vivo:** todos los campos de dinero (presupuesto, montos, fijos, metas, onboarding, Ajustes) agrupan con punto (`100.000`) y muestran el sufijo `Gs` mientras se escribe; al guardar se interpretan como enteros en guaraníes.
- **Movimientos** tiene la lista filtrable (todos, gastos, ingresos, tickets OCR), búsqueda por comercio/categoría/nota y la pestaña **Resumen** con comparación contra el mes anterior, gráfico de ritmo (semanal/mensual) y proyección de saldo explicada con los gastos variables del mes.
- **Alta manual** de gastos e ingresos: selector grande Egreso (rojo, por defecto) / Ingreso (verde), monto, fecha (viene con hoy), categoría sugerida por reglas y comercio. La categoría se puede cambiar a mano.
- **Categorías sugeridas** por reglas locales (supermercados, transporte, salud, servicios, suscripciones, etc.). Las categorías de gasto e ingreso son independientes.
- **Ticket con OCR local:** foto o galería → preprocesado en el dispositivo (gris, contraste, binarizado adaptativo Sauvola, ampliación a 1600–2400 px respetando EXIF) → Tesseract.js con `spa` (respaldo `eng`), `psm 6` y `preserve_interword_spaces=1` → extracción de comercio, fecha de emisión (descarta vigencia), ítems (incluye `cant x precio`, moneda extranjera, descuentos e ítems en dos líneas) y total a pagar (`TOTAL A PAGAR` / `TOTAL EUROS`, nunca subtotal, IVA, pagos ni vuelto). **IVA incluido:** como en Paraguay el IVA ya está en el precio, la coherencia compara `suma de ítems` contra el total; si no coincide se marca «Revisar suma» y se pide confirmación humana antes de guardar. Los errores de imagen/OCR/worker tienen mensajes propios y el worker se termina siempre en `finally`.
- **QR de KuDE (opcional):** lee el CDC de 44 dígitos, fecha de emisión, RUC emisor/receptor, total e IVA desde la URL del QR con `BarcodeDetector` si existe o `jsQR` local si no. Escaneo desde foto o cámara en vivo. Si hay KuDE, su fecha y total tienen prioridad sobre el OCR y se contrasta la suma de ítems contra el total del QR.

### Presupuesto

- **Presupuesto** es un apartado propio (no vive dentro de Ajustes) con dos sub-pestañas: **Presupuesto** y **Gastos fijos**.
- **Techo mensual total** (`#presupuesto-total`) y **presupuestos por categoría**: elegir una categoría de gasto, asignarle un límite mensual, editarlo en línea o quitarlo. Cada fila muestra gastado del mes, restante y barra de progreso.
- **Resumen del mes y gráfico:** presupuesto efectivo, gastos fijos del mes, gastos variables y disponible. El **gráfico «¿A dónde va tu presupuesto?»** muestra una barra apilada con gastos fijos, gastos variables, disponible y exceso, con leyenda de montos y estado (`% comprometido` o `Excedido por …`).
- **Accesos claros:** tarjetas **Ver presupuesto** y **Ver / agregar gastos fijos**, y botón **+ Agregar gasto fijo** en la pestaña de fijos. El icono `?` explica que Presupuesto es el techo mensual para todos los gastos, mientras que los gastos fijos son pagos recurrentes que se descuentan de ese techo (no son el presupuesto en sí).
- Si el techo total queda en 0, se usa el ingreso mensual configurado o los ingresos registrados en el mes.
- El renombre de una categoría migra también su presupuesto por categoría.

### Gastos fijos y recurrentes

- Se cargan **de a uno** desde **Presupuesto → Gastos fijos** con el botón **+ Agregar gasto fijo** (`#nuevo-fijo`): nombre, costo, día de pago, categoría o etiqueta personalizable (se puede crear una categoría nueva en el momento, p. ej. «Suscripciones») y **recordatorio de pago configurable** (sin aviso, el mismo día, 1, 2, 3, 5, 7 o 15 días antes).
- Fijos, variables, suscripciones e ingresos recurrentes con frecuencia semanal, quincenal, mensual, bimestral, trimestral, semestral, anual o **cada X días**.
- Agenda agrupada en **Vencidos**, **Esta semana**, **Más adelante**, **Pagados** y **Pausados**, con «Venció hace N días», edición, pausa/reactivación, borrado y confirmación de pago.
- **Recordatorios locales**: al activarlos se pide permiso de notificaciones y se muestra un aviso de prueba; al abrir la app se revisan los fijos próximos según la ventana configurada y se evita repetir el mismo aviso el mismo día. Todo funciona en el dispositivo, sin servidor.
- Los fijos con **auto-post** se registran solos al abrir la app de forma idempotente (una vez por vencimiento, sin duplicar al recargar).
- **Calendario del mes** en pantallas de 720 px o más.
- El comprometido mensual no se descuenta dos veces: si el fijo ya se pagó se usa el monto real; si no, la estimación mensual.

### Ahorros

- La vista **Ahorros** muestra primero las **tarjetas de metas** (nombre, progreso, saldo, objetivo, falta y fecha) y deja la explicación de qué es una meta y la diferencia entre **Seguimiento** y **Reservado** en el icono de ayuda `?` de la sección.
- Cada tarjeta activa tiene botones visibles **[+ Aportar]** y **[- Retirar]** que abren un **modal propio** con monto formateado en vivo, fecha automática de hoy y nota opcional. Las metas pausadas/completadas/archivadas deshabilitan esos botones.
- **Ver / Editar** abre el detalle con historial, transferencias entre metas, liberar saldo y completar. El formulario de edición incluye acciones como **iconos**: pausar/reactivar, cambiar entre seguimiento y reservado, archivar y **eliminar** (con confirmación; `eliminarMeta` no borra metas reservadas con saldo).
- **Todos los modales son propios** (`abrirModal`, `confirmar`, `promptModal` en `js/ui.js`): no se usan `confirm()` ni `prompt()` nativos en ningún flujo (borrar, archivar, convertir, desactivar contraseña, copiar datos, etc.).
- Protección de reservas: no se puede guardar un gasto, confirmar un pago, activar un fijo ni bajar el presupuesto si eso dejaría reservas sin cubrir. Se muestra un aviso persistente aparte de los avisos temporales.
- Historial de operaciones y conversiones por meta.

### Categorías, Ajustes y apoyo

- **Categorías personalizables:** la administración muestra una lista compacta con las **categorías principales de gasto** (Alimentos, Transporte, Hogar, Suscripciones y las activas que sumes) y un botón **Ver todas (N)** que despliega Gastos e Ingresos completos, incluidas inactivas. Crear, renombrar (actualiza movimientos, fijos y presupuesto por categoría), cambiar icono y color, activar/desactivar y borrar solo si no están en uso. Los nombres duplicados se rechazan sin distinguir mayúsculas. Las 12 categorías iniciales se conservan en el modelo y los tests.
- **Ajustes** reúne perfil (nombre, ingreso), categorías, apariencia, contraseña y respaldo, la guía de instalación/ayuda y la sección **«Apoyá el proyecto»**.
- **Apoyá el proyecto (transferencia directa):** sin plataformas intermedias ni cafecito. Los datos se muestran en tarjetas con botón **Copiar** y viven en `js/apoyo.js` (`APOYO.medios`): Banco Familiar cuenta `813467643` (otros bancos), cuenta `81-3467643` (desde Familiar), titular **Jhoan Ramirez** (Jhoan Ramirez Orden Lorena Villalba), CI `7007909`, alias Eko `7007909` y teléfono `+595961751338`. Al copiar un dato o tocar **Ya colaboré** se abre un agradecimiento y se recuerda que las mejoras se publican en la web de GitHub (`https://cudev73.github.io/misgastospy/`). También hay botones para **Compartir** la app y ver el repositorio.

### Apariencia y datos

- **Estética pixel-art retro cálida:** cajas enmarcadas con bordes de 2–3 px, **esquinas rectas (radios 0 px)**, **sombras duras** (`4px 4px 0`), fondo cuadriculado, botones con efecto de pulsado tipo píxel, sin degradados genéricos, y tonos crema/amarillo/naranja/verde. Fuentes locales: **Pixelify Sans** para la UI, **Press Start 2P** para títulos y etiquetas, **VT323** para números y montos, con **Inter** como respaldo (todas OFL, con licencias en `assets/fonts/`). Montos en `VT323` con `tabular-nums` y formato `₲` con `Intl.NumberFormat('es-PY')`.
- **Iconos pixel 16×16** dibujados en SVG por `js/iconos.js` (`icono(nombre)`) y pintados en el DOM con `pintarIconos()` sobre `[data-icono]` (riel, barra inferior, secciones, acciones de metas, ayuda, copiar, compartir, etc.).
- Modo claro, oscuro o según el sistema; 4 paletas cálidas (Quixotic `#e85d04`, Petróleo `#1d7a6b`, Grafito `#5b4636`, Vino `#a52a3a`) o color propio; nombre e ícono de la app personalizables; `theme-color` y manifest acompañan el modo.
- En móvil usa una barra inferior de 6 lugares (Inicio, Movimientos, «+» central de 48 px, **Presupuesto**, Ahorros, Ajustes); desde 900 px usa un riel lateral. Los campos y botones tienen `scroll-margin-bottom` para no quedar tapados por la barra fija.
- **Exportar JSON y CSV** (`;` + BOM UTF-8 para Excel en español) e **importar JSON validado**: verifica movimientos, fijos y ahorros, ignora registros inválidos contándolos en el mensaje, no duplica IDs existentes y fusiona categorías sin pisar las actuales.
- **Contraseña opcional:** cifra los datos en IndexedDB con AES-GCM y clave derivada por PBKDF2 (150 000 iteraciones, salt en metadatos). Desactivarla exige la contraseña actual y confirmación. Si se olvida, no hay recuperación.

## Privacidad y seguridad

- Todos los datos y las fotos se procesan en el dispositivo. **No hay servidor, login ni subida de imágenes.**
- Los datos viven en **IndexedDB**. Borrar los datos del navegador o cambiar de dispositivo los elimina si no se exportó una copia.
- La única descarga externa es el motor OCR de Tesseract.js (`cdn.jsdelivr.net`) con sus datos de idioma, la primera vez que se usa un ticket; luego queda en caché del Service Worker para funcionar sin conexión. El lector QR (`vendor/jsqr.min.js`), las fuentes pixel (Pixelify Sans, Press Start 2P, VT323), Inter y los iconos viajan con la app.
- La app es estática: cuando se publican cambios en el repositorio, se ven al recargar la web de GitHub Pages (el Service Worker sube su versión de caché `gastos-vN` para invalidar la anterior). No hay backend que reciba transferencias ni datos de donantes.
- Si falla la lectura inicial de IndexedDB, la app muestra un error y **bloquea cualquier guardado o borrado** para no sobrescribir datos que no pudo leer.

## Estructura del proyecto

Módulos ES nativos, **sin build, sin bundler y sin dependencias npm**:

```
.
├── index.html                 # único HTML: onboarding, 5 vistas, modales y barra inferior + riel
├── manifest.webmanifest
├── sw.js                      # Service Worker: shell cacheado (subir CACHE al cambiar archivos)
├── reglas.md                  # reglas y lecciones aprendidas
├── css/
│   ├── tokens.css             # @font-face, variables y paletas claro/oscuro
│   └── styles.css             # componentes, layout móvil/escritorio y estilos de vistas
├── js/
│   ├── main.js                # arranque, auto-post, onboarding y error de lectura
│   ├── estado.js              # estado en memoria, guardar/cargar/desbloquear y bloqueo de escritura
│   ├── db.js                  # IndexedDB (store único 'estado')
│   ├── cifrado.js             # PBKDF2 + AES-GCM
│   ├── iconos.js              # 25 iconos pixel 16×16 en SVG + icono(nombre)
│   ├── calculos.js            # dominio puro: categorías, fijos, presupuesto, ahorros, eliminarMeta, validación de import
│   ├── ui.js                  # helpers DOM, formato ₲ y de miles en vivo, tablas, avisos, modales propios y AYUDAS
│   ├── apariencia.js          # tema cálido, paletas, fuentes, iconos e ícono de app
│   ├── navegacion.js          # cambio de vistas y sub-pestañas de Presupuesto
│   ├── eventos.js             # listeners de toda la app (formularios, admin, respaldo, cifrado)
│   ├── recordatorios.js       # permiso de notificaciones, avisos de fijos y anti-repetición diaria
│   ├── apoyo.js               # sección «Apoyá el proyecto» configurable y compartir
│   ├── ocr.js                 # preprocesado + Tesseract.js + parser de tickets paraguayos
│   ├── qr.js                  # BarcodeDetector/jsQR + parser de URL KuDE
│   └── vistas/
│       ├── onboarding.js      # presentación inicial de 4 pasos, sugerencia de presupuesto y omitir
│       ├── panel.js           # Inicio
│       ├── resumen.js         # comparación, ritmo y saldo proyectado
│       ├── movimientos.js     # lista, alta manual y ticket/QR
│       ├── presupuesto.js     # techo mensual, resumen y presupuestos por categoría
│       ├── fijos.js           # agenda de recurrentes y calendario
│       ├── ahorros.js         # KPIs, tarjetas con aportar/retirar, detalle e historial
│       └── ajustes.js         # perfil, categorías compactas, apariencia, respaldo, apoyo y ayuda
├── assets/
│   ├── icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png
│   └── fonts/                 # Inter + Pixelify Sans + Press Start 2P + VT323 (woff2) y licencias OFL
├── vendor/
│   └── jsqr.min.js            # lector QR local
└── tests/
    ├── validacion.test.mjs    # fechas/montos, parser OCR y validación de import
    ├── categorias.test.mjs    # categorías, renombre y fusión
    ├── ahorros.test.mjs       # metas, reservas, presupuesto efectivo y fusión de ahorros
    ├── ocr.test.mjs           # parser OCR realista de tickets
    ├── qr.test.mjs            # parser KuDE y QR
    ├── presupuesto.test.mjs   # formato de miles, presupuestos por categoría y recordatorios
    ├── estructura.test.mjs    # SHELL de sw.js, imports y archivos
    ├── smoke_ocr.py           # Playwright: preprocesado y parser OCR
    ├── smoke_qr.py            # Playwright: QR desde foto, cámara simulada y offline
    ├── smoke_ahorros.py       # Playwright: Ahorros con modales propios, ayuda y apoyo
    └── smoke_v2.py            # Playwright: flujo completo de la PWA + estética + offline
```

## Cómo se calcula el dinero

- **Disponible del mes** = presupuesto efectivo − compromiso de fijos del mes − gastos variables del mes (sin `recurrenteId`).
- **Compromiso de fijos** = por cada fijo activo de gasto, el monto real pagado si ya hay pago en el mes; si no, su estimación mensual. En frecuencias con varios pagos por mes se toma el mayor entre lo pagado y la estimación.
- **Disponible real** = disponible del mes − total reservado en metas de ahorro en modo reservado.
- **Exceso de reserva** = lo que falta para cubrir las reservas; si es mayor a cero se muestra una alerta y se bloquean las operaciones que lo empeoren.

## Verificación

Requisitos: Node 22+ para los tests unitarios y Python 3 con Playwright para los smoke tests. No hay dependencias npm.

```bash
cd pwa
for f in js/*.js js/vistas/*.js sw.js; do node --check "$f" || exit 1; done

node --test tests/validacion.test.mjs tests/qr.test.mjs tests/estructura.test.mjs \
  tests/categorias.test.mjs tests/ahorros.test.mjs tests/ocr.test.mjs \
  tests/presupuesto.test.mjs

# con el servidor local corriendo en http://127.0.0.1:8080
python3 tests/smoke_v2.py
python3 tests/smoke_ahorros.py
python3 tests/smoke_ocr.py
python3 tests/smoke_qr.py
```

- **`smoke_v2.py`** recorre onboarding de 4 pasos (nombre, ingreso y presupuesto sugerido formateados, metas de ahorro), las 5 secciones con Presupuesto propio, **ayuda global por icono** y **apoyo por transferencia**, barra inferior pixel-art (6 lugares, «+» de 48 px), alta manual con formato de miles, categoría por reglas, pestaña Resumen, fijos con categoría inline y recordatorio configurable + auto-post idempotente, presupuestos por categoría (crear/editar/quitar con **modal de confirmación propio**, sin diálogos nativos), resumen del mes y fijos en Inicio, filtros, **estética pixel-art** (bordes 2 px, radios 0, sombras duras, fuentes pixel cargadas, monto 36 px), modo oscuro, paletas, export/import, cifrado con bloqueo/desbloqueo, offline con Service Worker y alerta de duplicados.
- **`smoke_ahorros.py`** cubre la ayuda de Ahorros, tarjetas con **Aportar/Retirar** en modal propio (monto formateado, fecha de hoy y nota), pausar/reactivar, convertir a reservado, protección de saldo reservado al archivar/eliminar, liberar saldo, eliminar meta, acceso directo a **+ Agregar gasto fijo** y datos de **Apoyo** con agradecimiento. Comprueba además que no se abre ningún diálogo nativo.
- **`smoke_ocr.py`** cubre el preprocesado a 1600 px, parámetros de Tesseract, ítems en dos líneas, total a pagar e IVA incluido.
- **`smoke_qr.py`** cubre QR desde foto, escaneo en vivo con cámara simulada, parseo KuDE, prioridad de total/fecha y offline con jsQR local.

## Límites honestos

- El OCR puede equivocarse en papel térmico arrugado o con poca luz (más aún si el ticket mezcla moneda extranjera o tiene bloques ilegibles); por eso siempre hay revisión humana antes de guardar. Las pruebas con los tres tickets reales de referencia mejoraron el total y la fecha, pero algunos comercios/ítems todavía requieren corrección manual.
- La primera lectura de un ticket necesita conexión para descargar el motor OCR; después queda cacheado.
- No incluye pagos, anuncios, backend ni sincronización entre dispositivos. Para respaldar o cambiar de celular, exportá una copia JSON.
- Los recordatorios de fijos son **locales**: se muestran al abrir la app (no hay notificaciones push en segundo plano).
- Las donaciones son **transferencias directas** a los datos publicados en `js/apoyo.js`; la app no procesa ni verifica pagos. Los cambios se publican en la web de GitHub Pages.
- Si olvidás la contraseña de cifrado, los datos no se pueden recuperar.
