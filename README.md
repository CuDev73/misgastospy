# MisGastosPy

Una app sencilla para saber en qué se te va la plata, pensada para el día a día en Paraguay. Anotás tus gastos e ingresos **en guaraníes (Gs)**, ponés tu techo mensual, ves cuánto te queda disponible y cuánto podés guardar. Todo queda en tu celular: no hay cuentas, no hay servidores y no se manda nada a ningún lado.

La hice porque quería algo lindo, claro y sin vueltas para manejar mis gastos, con una estética pixel-art cálida y montos que se lean de un vistazo.

**Usar ahora:** [cudev73.github.io/misgastospy](https://cudev73.github.io/misgastospy/)
**Código:** [github.com/CuDev73/misgastospy](https://github.com/CuDev73/misgastospy)

---

## Cómo empezar

1. Entrá a la web desde el celular o la compu.
2. La primera vez te hago cuatro preguntas cortas: tu nombre, tu ingreso mensual (opcional) y si querés usar presupuesto mensual. Si lo activás, te propongo el 80 % de lo que ganás y lo podés cambiar; si lo desactivás, anotás gastos sin techo desde el principio.
3. Podés instalar la app desde el navegador: en Android, menú → «Agregar a pantalla de inicio»; en iPhone, Compartir → «Agregar a pantalla de inicio». Después de la primera carga anda sin internet.
4. En **Ajustes** (el engranaje de arriba a la derecha) están tu perfil, las categorías, la apariencia, la contraseña, los respaldos y la sección para apoyar el proyecto.

Si ya usabas la app en este dispositivo no te vuelvo a mostrar la presentación. Y si querés verla de nuevo, está en **Ajustes → Tu perfil → Ver guía inicial**.

---

## Cómo se usa

### Todo en guaraníes (Gs)

Los montos son en guaraníes: se escriben con separador de miles y se muestran como **Gs 12.500**. Uso `Gs` en vez del símbolo `₲` porque las fuentes pixel no traen ese carácter y se veía feo; con `Gs` todo mantiene la misma letra nítida.

### El botón naranja «+»

Es el que usás para anotar cualquier cosa. Lo tocás y primero te pregunto:

- **Egreso:** un gasto o pago que hiciste.
- **Ingreso:** plata que te entró.

Después se abre el formulario, ya con el tipo elegido. Ahí cargás el monto (se va formateando mientras escribís), la fecha (viene con hoy), el comercio y la categoría. Si la categoría no te convence, la cambiás a mano. En la pestaña **Ticket** podés sacar o elegir una foto y que la app te ayude a leerla.

### Inicio

Es tu resumen del mes:

- **Disponible del mes:** lo que te queda después de tu presupuesto, los gastos fijos y los gastos variables. Si desactivás el presupuesto, este número pasa a llamarse **Balance del mes** y muestra tus ingresos menos tus gastos.
- **Fijos del mes:** cuánto se te va en los pagos que se repiten.
- **Gastado** e **Ingresos** del mes.
- **Últimos 5 movimientos** y, si estás arrancando, la tarjeta **Primeros pasos** (que podés cerrar cuando quieras).

### Presupuesto

**Presupuesto es tu techo mensual para gastos.** Vos elegís cuánto querés gastar como máximo en el mes y la app lo usa para calcular tu disponible. Los gastos fijos salen de ese techo; lo que sobra es la plata que tenés para el resto del mes.

**Es opcional:** si preferís anotar sin límite, tocá **Desactivar presupuesto**. La app deja de mostrar alertas de techo y en Inicio te muestra tu balance real (ingresos menos gastos). Lo podés volver a activar cuando quieras; si tenés reservas en metas, no te deja desactivarlo si quedarían sin cubrir.

Con el presupuesto activo, además podés:

- Poner **límites por categoría** (por ejemplo, Alimentos) y ver cuánto gastaste, cuánto te queda y una barra de progreso.
- Ver un **gráfico** de cómo se reparte tu presupuesto entre gastos fijos, gastos variables y disponible (o si te pasaste).

Si dejás el techo en 0, uso tu ingreso mensual o los ingresos que hayas anotado en el mes. Todo esto aplica sólo con el presupuesto activo.

### Gastos fijos

Son los pagos que se repiten: alquiler, luz, agua, internet, suscripciones, cuotas. Los cargás **de a uno** y podés elegir cada cuánto se repiten (semanal, mensual, bimestral, anual, cada X días...).

- Se descuentan del presupuesto del mes.
- Podés **confirmar el pago** cuando lo hacés o activar el **auto-post** para que se anote solo.
- Cada gasto fijo tiene su propio recordatorio (sin aviso, el mismo día, unos días antes...).
- Si el fijo es un ingreso recurrente, también lo podés cargar.
- También podés crear un gasto fijo desde la tarjeta **Primeros pasos** o al terminar la guía inicial.

### Ahorros

Acá creás tus **metas** (un viaje, un fondo para imprevistos, una compra) con un monto a alcanzar. Hay dos formas:

- **Seguimiento:** anotás cuánto vas aportando y ves tu progreso, sin descontarlo del disponible del mes.
- **Reservado:** además de llevar el progreso, ese dinero se separa del disponible real para que no lo gastes sin querer.

En cada tarjeta tenés **+ Aportar** y **− Retirar**, y dentro de la meta podés pausarla, cambiar el modo, guardar el historial o eliminarla (si tiene saldo reservado, la app te protege).

### Movimientos

Es la lista completa de lo que anotaste. Podés filtrar por gastos, ingresos o tickets, buscar por comercio, categoría o nota, y ver la pestaña **Movimientos** o **Resumen**. En Resumen comparo contra el mes anterior, te muestro el ritmo de gasto y el saldo proyectado.

### Categorías

Las categorías se manejan en **Ajustes → Categorías**, y también tenés un acceso directo desde **Presupuesto** con el botón «Categorías».

Las principales están siempre a mano y con **Ver todas** se ve la lista completa de gastos e ingresos (incluidas las inactivas). Podés crear categorías nuevas, cambiarles el nombre, el icono y el color, activarlas o desactivarlas, y borrar solo las que no estén en uso. Las categorías iniciales quedan siempre disponibles.

### Tickets y QR

Si tenés una foto del ticket, la app puede leerla directamente en tu celular:

- Primero prepara la imagen en tonos de gris suave o con el color original y la pasa por OCR local (Tesseract.js) para sacar comercio, fecha, ítems y **total a pagar**. Si la primera lectura no parece confiable, reintenta con otra vista de la misma foto.
- Si el ticket trae un **QR de KuDE**, también lo puede leer desde una foto o con la cámara en vivo; en ese caso el total y la fecha del QR tienen prioridad.
- Como en Paraguay el IVA ya viene en el precio, comparo la suma de los ítems contra el total. Si no coincide, te lo aviso para que lo revises.
- **Vos siempre revisás antes de guardar.** El OCR puede pifiar con papel térmico arrugado o con poca luz.

### Categorías sugeridas y formato en vivo

Mientras escribís un comercio (por ejemplo «Superseis»), la app te sugiere una categoría según reglas locales. Todos los campos de plata agrupan los miles al toque y usan el sufijo `Gs`.

---

## Tus datos y tu privacidad

- **Todo queda en tu dispositivo:** movimientos, presupuestos, metas e historial viven en IndexedDB, en el navegador.
- **No hay login, ni backend, ni subida de fotos.** El OCR y la lectura de QR corren en tu celular.
- Si querés, podés activar una **contraseña** que cifra tus datos con AES-GCM. Ojo: si la olvidás, no se pueden recuperar.
- **Respaldos:** en Ajustes podés exportar un **JSON** (para restaurar en otro dispositivo) y un **CSV** (con `;` y BOM, para abrir en una planilla). Importar un respaldo no duplica lo que ya tenés.
- Si borrás los datos del navegador o cambiás de celular sin exportar antes, se pierden.
- La única descarga externa es el motor OCR de Tesseract.js la primera vez que usás un ticket; después queda cacheado por el Service Worker para funcionar sin conexión. Todo lo demás (Inter, fuentes pixel, iconos, lector QR) viaja con la app.

---

## Si te sirve, apoyá el proyecto

Mis gastos es gratis y sin anuncios. Si te sirve o te salvó algún fin de mes, podés colaborar con una **transferencia directa** desde **Ajustes → Apoyá el proyecto**. Los datos están en `js/apoyo.js`:

- **Banco Familiar** (otros bancos): cuenta `813467643`
- **Desde Familiar**: cuenta `81-3467643`
- **Titular:** Jhoan Ramirez
- **CI / Alias Eko:** `7007909`
- **Teléfono:** `+595 961 751338`

Las mejoras y cambios se publican en [cudev73.github.io/misgastospy](https://cudev73.github.io/misgastospy/). No hay plataformas intermedias ni cobros dentro de la app.

---

## Sobre la app por dentro

Está hecha con tecnologías web simples, **sin build, sin bundler y sin dependencias npm**: HTML, CSS y JavaScript modular (ES modules). Se puede servir desde cualquier hosting estático (GitHub Pages, Netlify, Vercel, Cloudflare Pages...). El Service Worker cachea todo el shell para funcionar offline; cuando publico cambios subo la versión del caché (`gastos-vN`) para que se actualice.

### Correr localmente

```bash
cd pwa
python3 -m http.server 8080
# abrir http://localhost:8080
# en el celular: http://IP-DE-TU-PC:8080 (misma Wi-Fi)
```

> El Service Worker y WebCrypto necesitan `localhost` o HTTPS. En GitHub Pages (HTTPS) funciona directo.

### Estructura

```
pwa/
├── index.html              # onboarding, vistas, barra inferior/riel, modal de alta y de +, ayuda
├── manifest.webmanifest
├── sw.js                   # Service Worker y lista del shell (subir CACHE al cambiar archivos)
├── css/
│   ├── tokens.css          # fuentes, variables y paletas claro/oscuro
│   └── styles.css          # componentes y estética pixel-art
├── js/
│   ├── iconos.js           # 29 iconos pixel-art 24×24 en SVG
│   ├── ui.js               # formato Gs, modales propios, ayuda global, avisos
│   ├── navegacion.js       # cambio entre vistas
│   ├── eventos.js          # listeners de la app
│   ├── calculos.js         # cuentas: presupuesto, fijos, ahorros, categorías
│   ├── ocr.js / qr.js      # lectura de tickets y KuDE
│   ├── ...                 # estado, db, cifrado, apariencia, apoyo, recordatorios
│   └── vistas/             # onboarding, panel, movimientos, presupuesto, fijos, ahorros, ajustes
├── assets/                 # iconos de la app y fuentes pixel (OFL)
├── vendor/jsqr.min.js      # lector QR local
├── tests/                  # tests unitarios (node) y smokes (Playwright)
├── README.md
└── reglas.md               # decisiones y reglas para no romper cosas
```

### Probar los cambios

```bash
cd pwa
for f in js/*.js js/vistas/*.js sw.js; do node --check "$f" || exit 1; done

node --test tests/*.test.mjs

# con el servidor local corriendo en http://127.0.0.1:8080
python3 tests/smoke_v2.py
python3 tests/smoke_ahorros.py
python3 tests/smoke_ocr.py
python3 tests/smoke_qr.py
```

Las pruebas cubren formato de montos en guaraníes, presupuestos (también el modo sin techo), categorías, ahorros, OCR/QR y el flujo completo de la PWA (onboarding, navegación, botón + con selector, alta en modal, tickets, modo oscuro, cifrado, export/import, offline y estética pixel-art).

### Estética y detalles

- **Pixel-art retro cálida:** bordes de 2–3 px, esquinas rectas, sombras duras, fondo cuadriculado, botones que se hunden al tocar y tonos crema/amarillo/naranja/verde.
- **Fuentes:** Inter para textos, ayudas, botones y formularios (así se lee limpio), Press Start 2P para títulos y etiquetas pixel, y VT323 para montos, números y la barra inferior. Todas OFL y guardadas en `assets/fonts/`.
- **Iconos:** 29 iconos pixel-art de 24×24 en `js/iconos.js`; se pintan en cualquier `<span data-icono="...">`. Fijos es una estrella y Ahorros una carita de cerdito cuadrada estilo Minecraft (el icono de la app instalada es esa misma carita sobre naranja).
- **Navegación:** en el celular, barra inferior con 6 lugares (Inicio, Movimientos, «+», Presupuesto, Fijos, Ahorros); Ajustes está en el engranaje de arriba. En pantallas grandes se usa un riel lateral.
- **Modos:** claro, oscuro o según el sistema, con cuatro paletas cálidas (**Naranja**, **Verde azulado**, **Café** y **Vino**) o color propio.
- **Modal de alta y ayuda:** todos los diálogos son propios (nada de `confirm()` ni `prompt()` del navegador).

---

## Límites honestos

- El OCR no es mágico: con tickets arrugados, borrosos o con moneda extranjera puede fallar. Por eso siempre mostramos los datos para revisar antes de guardar.
- La primera lectura de un ticket necesita internet para descargar el motor OCR; después queda cacheado.
- Los recordatorios de gastos fijos son locales: se muestran al abrir la app (no hay notificaciones push en segundo plano).
- No hay sincronización entre dispositivos ni pagos dentro de la app. Para cambiar de celular, exportá tu JSON y listo.
- Si olvidás la contraseña de cifrado, no hay forma de recuperar los datos.

Hecha con cariño para ordenar la plata en guaraníes, sin que el control de gastos se sienta como una tarea aburrida.
