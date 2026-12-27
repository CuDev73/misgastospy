import { $, aviso, reducirImagen } from './ui.js';
import { app, guardar, desbloquear } from './estado.js';
import {
  agregarMovimiento, detectarDuplicado, diaDePago, estadoInicial, hoyISO, sugerirCategoria, uuid,
} from './calculos.js';
import { derivarClave } from './cifrado.js';
import { escribirRegistro } from './db.js';
import { aplicarApariencia, pintarPaletas } from './apariencia.js';
import { mostrarVista } from './navegacion.js';
import {
  abrirAlta, actualizarCoherenciaTicket, alternarEscanerQR, aplicarTipoManual,
  detenerEscanerQR, mostrarQR, pintarQRCrudo, renderMovimientos,
} from './vistas/movimientos.js';
import { renderPanel } from './vistas/panel.js';
import { renderFijos } from './vistas/fijos.js';
import { exportarCSV, exportarJSON, sincronizarAjustes } from './vistas/ajustes.js';
import { procesarTicket } from './ocr.js';
import { leerQR, parsearQRKuDE } from './qr.js';

export function enlazar(alTerminarDesbloqueo) {
  document.querySelectorAll('[data-vista]').forEach((b) => b.addEventListener('click', () => mostrarVista(b.dataset.vista)));
  $('alternar-modo').addEventListener('click', async () => {
    app.estado.settings.modo = document.documentElement.dataset.modo === 'oscuro' ? 'claro' : 'oscuro';
    aplicarApariencia(app.estado); await guardar();
  });

  $('accion-nuevo').addEventListener('click', () => { mostrarVista('movimientos'); abrirAlta('manual'); });
  $('accion-escanear').addEventListener('click', () => { mostrarVista('movimientos'); abrirAlta('ticket'); });
  $('mov-nuevo').addEventListener('click', () => abrirAlta('manual'));
  $('mov-escanear').addEventListener('click', () => abrirAlta('ticket'));
  $('cerrar-alta').addEventListener('click', () => {
    detenerEscanerQR();
    $('panel-alta').classList.add('oculto');
  });
  document.querySelectorAll('#pestañas-alta .tab-sup').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.tab !== 'ticket') detenerEscanerQR();
    document.querySelectorAll('#pestañas-alta .tab-sup').forEach((x) => x.classList.toggle('activa', x === b));
    $('panel-manual').classList.toggle('oculto', b.dataset.tab !== 'manual');
    $('panel-ticket').classList.toggle('oculto', b.dataset.tab !== 'ticket');
    $('titulo-alta').textContent = b.dataset.tab === 'ticket' ? 'Escanear ticket' : 'Nuevo movimiento';
  }));
  document.querySelectorAll('#toggle-ritmo button').forEach((b) => b.addEventListener('click', () => {
    app.ritmo = b.dataset.ritmo;
    document.querySelectorAll('#toggle-ritmo button').forEach((x) => x.classList.toggle('activa', x === b));
    renderPanel();
  }));
  document.querySelectorAll('#toggle-flujo button').forEach((b) => b.addEventListener('click', () => {
    app.flujo = b.dataset.flujo;
    document.querySelectorAll('#toggle-flujo button').forEach((x) => x.classList.toggle('activa', x === b));
    renderPanel();
  }));
  document.querySelectorAll('#filtros-mov button').forEach((b) => b.addEventListener('click', () => {
    app.filtroMov = b.dataset.filtro;
    document.querySelectorAll('#filtros-mov button').forEach((x) => x.classList.toggle('activa', x === b));
    renderMovimientos();
  }));
  $('buscar-mov').addEventListener('input', renderMovimientos);

  document.querySelectorAll('#selector-tipo .tipo-opcion').forEach((b) => b.addEventListener('click', () => aplicarTipoManual(b.dataset.tipo)));
  $('m-comercio').addEventListener('input', () => {
    if (!app.esIngreso && !$('m-comercio').dataset.tocado) $('m-categoria').value = sugerirCategoria($('m-comercio').value);
  });
  $('guardar-manual').addEventListener('click', async () => {
    const monto = Number($('m-monto').value);
    if (!monto || monto <= 0) return aviso('Ingresá un monto mayor a cero.');
    const mov = agregarMovimiento(app.estado, {
      tipo: $('m-tipo').value, monto, comercio: $('m-comercio').value.trim(),
      categoria: $('m-categoria').value, fecha: $('m-fecha').value || hoyISO(),
    });
    await guardar();
    $('m-monto').value = ''; $('m-comercio').value = ''; $('m-comercio').dataset.tocado = '';
    $('panel-alta').classList.add('oculto');
    mostrarVista('panel');
    aviso(detectarDuplicado(app.estado, mov) ? 'Guardado, pero coincide con un fijo auto-posteado: revisá si es duplicado.' : 'Guardado.');
  });

  $('tabla-movimientos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-borrar]'); if (!b) return;
    app.estado.movimientos = app.estado.movimientos.filter((m) => m.id !== b.dataset.borrar);
    await guardar(); renderMovimientos(); aviso('Movimiento borrado.');
  });

  /* Ticket -> OCR local -> validación -> revisión */
  $('ticket-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    $('ticket-estado').textContent = 'Preparando imagen…';
    $('revision-ticket').classList.add('oculto');
    $('qr-crudo').classList.add('oculto');
    $('ticket-cdc').classList.add('oculto');
    app.ocrActual = null; app.qrActual = null;
    try {
      const vista = await reducirImagen(archivo, 1000);
      $('ticket-vista').src = vista; $('ticket-vista').classList.remove('oculto');
      const qrPromesa = leerQR(archivo).catch(() => null);
      const r = await procesarTicket(archivo, (msg) => { $('ticket-estado').textContent = msg; });
      const qrTexto = await qrPromesa;
      if (qrTexto) {
        const qr = parsearQRKuDE(qrTexto);
        app.qrActual = qr;
        pintarQRCrudo(qrTexto, qr);
      }
      if (!r.texto) {
        if (app.qrActual) {
          $('ticket-estado').textContent = 'QR KuDE leído; no se pudo leer texto del ticket. Revisá el total y completá el comercio.';
          $('t-fecha').value = app.qrActual.fecha || hoyISO();
          $('t-total').value = app.qrActual.total;
          actualizarCoherenciaTicket(null, app.qrActual);
          $('revision-ticket').classList.remove('oculto');
        } else {
          $('ticket-estado').textContent = 'No se pudo leer texto. Completá los datos a mano.';
        }
        return;
      }
      app.ocrActual = r;
      const qr = app.qrActual;
      $('t-comercio').value = r.comercio || '';
      $('t-fecha').value = qr?.fecha || r.fecha || hoyISO();
      $('t-total').value = qr?.total ?? r.total ?? '';
      $('t-notas').value = r.items?.length ? r.items.join('\n') : r.texto.slice(0, 600);
      $('t-categoria').value = sugerirCategoria(`${r.comercio || ''} ${r.items?.join(' ') || ''}`);
      actualizarCoherenciaTicket(r, qr);
      $('revision-ticket').classList.remove('oculto');
      $('ticket-estado').textContent = qr
        ? 'Lectura OCR + QR terminada. Revisá los datos antes de guardar.'
        : 'Lectura terminada. Revisá los datos antes de guardar.';
    } catch (err) {
      $('ticket-estado').textContent = 'No se pudo procesar la imagen en este dispositivo. Podés cargar el gasto a mano.';
      console.error(err);
    }
    e.target.value = '';
  });
  $('leer-qr').addEventListener('click', () => { detenerEscanerQR(); $('qr-archivo').click(); });
  $('qr-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    $('ticket-estado').textContent = 'Buscando QR en la foto…';
    try {
      const texto = await leerQR(archivo);
      if (texto) mostrarQR(texto);
      else $('ticket-estado').textContent = 'No se detectó ningún QR en la imagen.';
    } catch {
      $('ticket-estado').textContent = 'No se pudo leer el QR de la imagen en este navegador.';
    }
    e.target.value = '';
  });
  $('qr-camara').addEventListener('click', alternarEscanerQR);
  $('qr-detener').addEventListener('click', detenerEscanerQR);
  $('guardar-ticket').addEventListener('click', async () => {
    const monto = Number($('t-total').value);
    if (!monto || monto <= 0) return aviso('Confirmá el total antes de guardar.');
    const duda = $('ticket-coherencia').classList.contains('texto-warn');
    const mov = agregarMovimiento(app.estado, {
      tipo: 'gasto', monto, comercio: $('t-comercio').value.trim(),
      categoria: $('t-categoria').value, fecha: $('t-fecha').value || hoyISO(),
      notas: $('t-notas').value.trim(), origen: 'ticket', confianza: duda ? 'revisado' : 'confirmado',
    });
    await guardar();
    detenerEscanerQR();
    app.ocrActual = null; app.qrActual = null;
    $('revision-ticket').classList.add('oculto'); $('ticket-vista').classList.add('oculto');
    $('qr-crudo').classList.add('oculto'); $('ticket-cdc').classList.add('oculto');
    $('ticket-estado').textContent = ''; $('ticket-coherencia').textContent = '';
    $('panel-alta').classList.add('oculto');
    mostrarVista('panel');
    aviso(detectarDuplicado(app.estado, mov) ? 'Gasto guardado, pero coincide con un fijo: revisá si es duplicado.' : 'Gasto guardado.');
  });

  /* Fijos */
  $('nuevo-fijo').addEventListener('click', () => {
    $('f-id').value = ''; $('f-nombre').value = ''; $('f-monto').value = '';
    $('f-comercio').value = ''; $('f-notas').value = ''; $('f-dia').value = '5';
    $('f-autopost').checked = false; $('f-activo').checked = true;
    $('titulo-fijo').textContent = 'Nuevo recurrente';
    $('panel-fijo').classList.remove('oculto');
  });
  $('cerrar-fijo').addEventListener('click', () => $('panel-fijo').classList.add('oculto'));
  $('guardar-fijo').addEventListener('click', async () => {
    const nombre = $('f-nombre').value.trim();
    const monto = Number($('f-monto').value);
    if (!nombre || !monto || monto <= 0) return aviso('Completá nombre y monto.');
    const id = $('f-id').value || uuid();
    const datos = {
      id, nombre, tipo: $('f-tipo').value, monto, categoria: $('f-categoria').value,
      comercio: $('f-comercio').value.trim(), frecuencia: $('f-frecuencia').value,
      diaPago: Number($('f-dia').value), autoPost: $('f-autopost').checked,
      activo: $('f-activo').checked, notas: $('f-notas').value.trim(),
    };
    const idx = app.estado.recurrentes.findIndex((r) => r.id === id);
    if (idx >= 0) app.estado.recurrentes[idx] = datos; else app.estado.recurrentes.push(datos);
    await guardar();
    $('panel-fijo').classList.add('oculto');
    renderFijos(); aviso('Fijo guardado.');
  });
  $('lista-recurrentes').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const r = app.estado.recurrentes.find((x) => x.id === (b.dataset.pagar || b.dataset.editar || b.dataset.pausar || b.dataset.borrarfijo));
    if (!r) return;
    if (b.dataset.pagar) {
      agregarMovimiento(app.estado, { tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto', monto: r.monto,
        comercio: r.comercio || r.nombre, categoria: r.categoria, origen: 'recurrente', recurrenteId: r.id,
        notas: `Pago confirmado de ${r.nombre}` });
      await guardar(); renderFijos(); aviso('Pago confirmado y agregado a movimientos.');
    } else if (b.dataset.editar) {
      $('f-id').value = r.id; $('f-nombre').value = r.nombre; $('f-monto').value = r.monto;
      $('f-tipo').value = r.tipo; $('f-frecuencia').value = r.frecuencia; $('f-dia').value = r.diaPago;
      $('f-comercio').value = r.comercio || ''; $('f-categoria').value = r.categoria;
      $('f-notas').value = r.notas || ''; $('f-autopost').checked = !!r.autoPost; $('f-activo').checked = !!r.activo;
      $('titulo-fijo').textContent = 'Editar recurrente';
      $('panel-fijo').classList.remove('oculto');
    } else if (b.dataset.pausar) {
      r.activo = !r.activo; await guardar(); renderFijos(); aviso(r.activo ? 'Fijo activado.' : 'Fijo pausado sin borrar historial.');
    } else if (b.dataset.borrarfijo) {
      if (!confirm(`¿Borrar "${r.nombre}"? Los movimientos ya registrados se conservan.`)) return;
      app.estado.recurrentes = app.estado.recurrentes.filter((x) => x.id !== r.id);
      await guardar(); renderFijos(); aviso('Fijo borrado.');
    }
  });
  $('activar-avisos').addEventListener('click', async () => {
    if (!('Notification' in window)) return aviso('Este navegador no admite avisos locales.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return aviso('Avisos no habilitados.');
    const hoy = Number(hoyISO().slice(8, 10));
    const prox = app.estado.recurrentes.filter((r) => r.activo && r.tipo !== 'ingreso' &&
      diaDePago(r, new Date().getFullYear(), new Date().getMonth() + 1) - hoy <= 2 &&
      diaDePago(r, new Date().getFullYear(), new Date().getMonth() + 1) >= hoy);
    new Notification(app.estado.settings.nombre || 'Mis gastos', {
      body: prox.length ? `Próximos vencimientos: ${prox.map((r) => r.nombre).join(', ')}.` : 'Avisos activados para los próximos vencimientos.',
    });
    aviso('Avisos activados (se muestran al abrir la app).');
  });

  /* Ajustes */
  $('aj-nombre').addEventListener('input', async (e) => { app.estado.settings.nombre = e.target.value.slice(0, 28); aplicarApariencia(app.estado); await guardar(); });
  document.querySelectorAll('#opciones-modo button').forEach((b) => b.addEventListener('click', async () => {
    app.estado.settings.modo = b.dataset.modo; aplicarApariencia(app.estado); await guardar();
  }));
  pintarPaletas();
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.addEventListener('click', async () => {
    app.estado.settings.paleta = b.dataset.paleta; aplicarApariencia(app.estado); await guardar();
  }));
  $('aj-acento').addEventListener('input', async (e) => { app.estado.settings.acento = e.target.value; aplicarApariencia(app.estado); await guardar(); });
  $('aj-icono').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    app.estado.settings.icono = await reducirImagen(archivo, 128); aplicarApariencia(app.estado); await guardar(); e.target.value = '';
  });
  $('quitar-icono').addEventListener('click', async () => { app.estado.settings.icono = null; aplicarApariencia(app.estado); await guardar(); });
  $('aj-presupuesto').addEventListener('change', async (e) => { app.estado.settings.presupuesto = Math.max(0, Number(e.target.value) || 0); await guardar(); });
  $('presupuestos-categoria').addEventListener('change', async (e) => {
    const cat = e.target.dataset.cat; if (!cat) return;
    app.estado.settings.presupuestosCategoria ||= {};
    app.estado.settings.presupuestosCategoria[cat] = Math.max(0, Number(e.target.value) || 0);
    await guardar();
  });

  $('activar-clave').addEventListener('click', async () => {
    const pass = $('aj-clave').value;
    if (pass.length < 4) return aviso('Usá al menos 4 caracteres.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    app.saltActivo = Array.from(salt);
    app.claveActiva = await derivarClave(pass, salt);
    app.estado.settings.pin = { activo: true };
    await guardar(); $('aj-clave').value = '';
    aviso('Contraseña activa. Tus datos quedaron cifrados en este dispositivo.');
  });
  $('desactivar-clave').addEventListener('click', async () => {
    app.claveActiva = null; app.saltActivo = null; app.estado.settings.pin = null;
    await guardar(); aviso('Contraseña desactivada.');
  });
  $('form-desbloqueo').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await desbloquear($('pin-entrada').value);
      $('bloqueo').classList.add('oculto');
      $('pin-entrada').value = ''; $('pin-error').classList.add('oculto');
      alTerminarDesbloqueo();
    } catch { app.claveActiva = null; $('pin-error').classList.remove('oculto'); }
  });

  $('exportar-json').addEventListener('click', exportarJSON);
  $('exportar-csv').addEventListener('click', exportarCSV);
  $('importar-disparar').addEventListener('click', () => $('importar-archivo').click());
  $('importar-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    try {
      const datos = JSON.parse(await archivo.text());
      const vistos = new Set(app.estado.movimientos.map((m) => m.id));
      let agregados = 0;
      (Array.isArray(datos.movimientos) ? datos.movimientos : []).forEach((m) => {
        if (!vistos.has(m.id)) { app.estado.movimientos.push(m); vistos.add(m.id); agregados++; }
      });
      const rvistos = new Set(app.estado.recurrentes.map((r) => r.id));
      (Array.isArray(datos.recurrentes) ? datos.recurrentes : []).forEach((r) => { if (!rvistos.has(r.id)) app.estado.recurrentes.push(r); });
      await guardar(); mostrarVista(app.vistaActual);
      aviso(`Importados ${agregados} movimientos nuevos.`);
    } catch { aviso('El archivo no es una copia válida.'); }
    e.target.value = '';
  });
  $('borrar-todo').addEventListener('click', async () => {
    if (!confirm('¿Borrar todos los movimientos, fijos y ajustes de este dispositivo? No se puede deshacer.')) return;
    app.estado = estadoInicial(); app.claveActiva = null; app.saltActivo = null;
    await escribirRegistro(null);
    aplicarApariencia(app.estado); sincronizarAjustes(); mostrarVista('panel'); aviso('Datos borrados.');
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (app.estado.settings.modo === 'sistema') aplicarApariencia(app.estado);
  });
}
