# Reglas y lecciones aprendidas

Regla de ciclo: hipótesis → cambio mínimo → verificación con comando externo (exit 0) → registro.

## Lecciones de bugs corregidos

1. **Salt fuera del blob cifrado**: el salt de PBKDF2/AES-GCM va en metadatos legibles del registro IndexedDB (`registro.salt`), nunca dentro del JSON cifrado; si no, al recargar no se puede derivar la clave y el desbloqueo siempre falla.
2. **Auto-post idempotente**: antes de insertar un movimiento de un recurrente con `autoPost`, verificar `recurrenteId + mes` ya registrado; de lo contrario cada recarga duplica el gasto.
3. **No doble descuento de fijos**: «Podés gastar hoy» = presupuesto − compromiso efectivo (monto real si el fijo ya se pagó, estimación mensual si no) − gastos sin `recurrenteId`. Nunca restar el compromiso y además el movimiento auto-posteado.
4. **Orden de opciones en frecuencia**: `mensual` debe ser la primera opción y `selected` del selector; si `semanal` queda por defecto, un fijo mensual se proyecta ×4,33.
5. **Parser de tickets**: ignorar `DD/MM/AAAA`, RUC, timbrado, subtotal, IVA y total al sumar ítems; sumar el IVA detectado por separado antes de comparar con el total impreso (`suma + IVA` vs `total`, tolerancia 1% o ₲ 50).
6. **Revisión humana obligatoria**: si el OCR no lee texto o no puede comprobar la suma, marcar el campo en ámbar y exigir que la persona confirme el total; jamás guardar un monto supuesto.
7. **Pruebas Playwright**: usar viewport móvil (390×844) para ejercitar la barra inferior (≥900 px usa riel lateral), y `wait_for_selector` antes de assert sobre DOM actualizado por handlers `async`.
8. **Sincronía de metadatos de cifrado**: al activar contraseña, esperar el aviso de confirmación antes de recargar en tests (PBKDF2 con 150.000 iteraciones es asíncrono).
9. **QR KuDE**: la URL del QR real llega con `&amp;` si viene de XML; normalizar a `&` antes de parsear. El CDC son 44 dígitos (`Id`), `dFeEmiDE` es hex ASCII de la fecha ISO, `dTotGralOpe` puede traer decimales, `dRucRec` es el receptor y el emisor se deriva del CDC (`cdc.slice(2,10)+'-'+cdc[10]`). Estos datos tienen prioridad sobre el OCR y la suma de ítems se contrasta contra el total del QR.
10. **OCR de tickets**: preprocesar a gris + estirar contraste (percentiles 2..98) + binarizar Otsu y ampliar a ancho mínimo 1600 px antes de Tesseract; usar `psm 6`. En cada línea, el total del ítem es el último monto impreso; reconocer `cant x precio`; para la fecha preferir la línea de emisión y descartar timbrado/vigencia.
11. **Módulos ES sin build**: cada archivo nuevo en `js/` o `js/vistas/` debe agregarse a `SHELL` en `sw.js` y subir `CACHE` (`gastos-vN`) en cada cambio del shell; si falta, offline falla. Las rutas relativas cambian con la estructura (`../js/...` en tests, `../assets/fonts/...` en `css/tokens.css`). No hay paso de compilación ni bundler.
12. **Estética vigente**: plana con bordes (sin sombras ni degradados), Inter 400/500 auto-hospedada, radios 6 px en controles/filas y 14 px en tarjetas, tokens semánticos claro/oscuro (`--ok`, `--egreso`, `--aviso` y sus fondos), montos con `tabular-nums` y `₲` formateado con `Intl.NumberFormat('es-PY')`.
13. **Inicio liviano y pestañas**: Inicio muestra solo disponible del mes, gastado, ingresado y últimos 5 movimientos; comparación, ritmo de gasto y saldo proyectado van en la pestaña Resumen de Movimientos. El botón «+» central (`[data-accion="nuevo"]`) muestra Movimientos y abre el alta manual; al volver a la vista, `mostrarVista` debe restaurar `app.movTab`.
