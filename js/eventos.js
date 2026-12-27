import { $, aviso, reducirImagen, gs } from './ui.js';
import { app, guardar, desbloquear } from './estado.js';
import {
  agregarMovimiento, detectarDuplicado, diaDePago, estadoInicial, hoyISO, sugerirCategoria, uuid,
  crearCategoria, eliminarCategoria, contarReferencias, todasCategorias,
  excesoReserva, disponibleReal, disponibleActual, reservaTotal,
  crearMeta, registrarOperacion, transferirAhorro, convertirModoMeta,
  cambiarEstadoMeta, liberarSaldoParaArchivar, fusionarAhorros,
  saldoMeta, progresoMeta, restanteMeta, resumenAhorros, metaPorId,
} from './calculos.js';
import { derivarClave } from './cifrado.js';
import { escribirRegistro } from './db.js';
import { aplicarApariencia, pintarPaletas } from './apariencia.js';
import { mostrarVista } from './navegacion.js';
import {
  abrirAlta, actualizarCoherenciaTicket, alternarEscanerQR, aplicarTipoManual,
  detenerEscanerQR, mostrarQR, mostrarTabMov, pintarQRCrudo, renderMovimientos, llenarCategorias,
} from './vistas/movimientos.js';
import { renderResumen } from './vistas/resumen.js';
import { renderFijos } from './vistas/fijos.js';
import { exportarCSV, exportarJSON, sincronizarAjustes, renderizarCategoriasAdmin } from './vistas/ajustes.js';
import { renderAhorros, renderDetalleMeta } from './vistas/ahorros.js';
import { procesarTicket } from './ocr.js';
import { leerQR, parsearQRKuDE } from './qr.js';

// Listeners para la administración de categorías (renombrar, icono, color, activar/desactivar, borrar).
function enlazarCategoriasAdmin() {
  // Delegación: los controles se re-renderizan, así que un listener
  // en el contenedor alcanza a todos los [data-cat-*] actuales.
  const cont = $('lista-categorias');
  if (!cont || cont.dataset.categoriasIniciado) return;
  cont.dataset.categoriasIniciado = '1';
  cont.addEventListener('change', async (e) => {
    const b = e.target.closest('[data-cat-nombre], [data-cat-icono], [data-cat-color]');
    if (!b) return;
    if (b.dataset.catNombre !== undefined) {
      const id = b.dataset.catNombre;
      const cat = app.estado.categorias.find((c) => c.id === id);
      if (!cat) return;
      const n = b.value.trim();
      if (!n) { aviso('El nombre no puede estar vacío.'); b.value = cat.nombre; return; }
      if (todasCategorias(app.estado).some((c) => c.id !== id && c.nombre === n)) { aviso('Ya existe una categoría con ese nombre.'); return; }
      cat.nombre = n;
      await guardar(); renderizarCategoriasAdmin(); sincronizarAjustes(); llenarCategorias();
      aviso('Categoría renombrada.');
    } else if (b.dataset.catColor !== undefined) {
      const id = b.dataset.catColor;
      const cat = app.estado.categorias.find((c) => c.id === id);
      if (cat) { cat.color = b.value; await guardar(); renderizarCategoriasAdmin(); sincronizarAjustes(); }
    } else if (b.dataset.catIcono !== undefined) {
      const archivo = b.files?.[0]; if (!archivo) return;
      const id = b.dataset.catIcono;
      const cat = app.estado.categorias.find((c) => c.id === id);
      if (!cat) return;
      cat.icono = await reducirImagen(archivo, 128);
      await guardar(); renderizarCategoriasAdmin(); sincronizarAjustes();
      b.value = '';
    }
  });
  cont.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cat-toggle], [data-cat-borrar]');
    if (!b) return;
    if (b.dataset.catToggle !== undefined) {
      const id = b.dataset.catToggle;
      const cat = app.estado.categorias.find((c) => c.id === id);
      if (!cat) return;
      cat.activo = !cat.activo;
      await guardar(); renderizarCategoriasAdmin(); sincronizarAjustes(); llenarCategorias();
      aviso(cat.activo ? 'Categoría activada.' : 'Categoría desactivada (sigue en el historial).');
    } else if (b.dataset.catBorrar !== undefined) {
      const id = b.dataset.catBorrar;
      const cat = app.estado.categorias.find((c) => c.id === id);
      if (!cat) return;
      if (contarReferencias(app.estado, cat) > 0) { aviso(`No se puede borrar "${cat.nombre}": todavía se usa en movimientos o fijos.`); return; }
      if (!confirm(`¿Borrar la categoría "${cat.nombre}"?`)) return;
      eliminarCategoria(app.estado, cat);
      await guardar(); renderizarCategoriasAdmin(); sincronizarAjustes(); llenarCategorias();
      aviso('Categoría borrada.');
    }
  });
}


function limpiarFormMeta() {
  $('meta-id').value = '';
  $('meta-nombre').value = '';
  $('meta-objetivo').value = '';
  $('meta-modo').value = 'seguimiento';
  $('meta-fecha').value = '';
  $('meta-icono').value = '';
  $('meta-color').value = '#0E8A47';
  $('meta-inicial').value = '';
  $('meta-desc').value = '';
  $('titulo-meta').textContent = 'Nueva meta';
  $('meta-inicial').disabled = false;
}

function abrirFormMeta(meta = null) {
  limpiarFormMeta();
  if (meta) {
    $('meta-id').value = meta.id;
    $('meta-nombre').value = meta.nombre || '';
    $('meta-objetivo').value = meta.objetivo || '';
    $('meta-modo').value = meta.modo || 'seguimiento';
    $('meta-fecha').value = meta.fechaObjetivo || '';
    $('meta-icono').value = meta.icono || '';
    $('meta-color').value = meta.color || '#0E8A47';
    $('meta-desc').value = meta.descripcion || '';
    $('meta-inicial').value = '';
    $('meta-inicial').disabled = true; // el monto inicial solo al crear
    $('titulo-meta').textContent = 'Editar meta';
  }
  $('panel-meta').classList.remove('oculto');
}

function seleccionarMeta(metaId) {
  app.metaSeleccionada = metaId;
  $('meta-op-monto').value = '';
  $('meta-op-fecha').value = hoyISO();
  $('meta-op-desc').value = '';
  const t = $('meta-transferir-normal-monto'); if (t) t.value = '';
  renderDetalleMeta(metaId);
  $('panel-detalle-meta').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function enlazarAhorros() {
  $('nueva-meta').addEventListener('click', () => abrirFormMeta(null));
  $('cerrar-meta').addEventListener('click', () => $('panel-meta').classList.add('oculto'));
  $('cerrar-detalle-meta').addEventListener('click', () => { app.metaSeleccionada = null; $('panel-detalle-meta').classList.add('oculto'); });

  $('guardar-meta').addEventListener('click', async () => {
    const btn = $('guardar-meta');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const id = $('meta-id').value.trim();
      if (!id) {
        const r = crearMeta(app.estado, {
          nombre: $('meta-nombre').value,
          objetivo: Number($('meta-objetivo').value),
          modo: $('meta-modo').value,
          fechaObjetivo: $('meta-fecha').value || null,
          icono: $('meta-icono').value.trim() || null,
          color: $('meta-color').value || null,
          descripcion: $('meta-desc').value,
          montoInicial: $('meta-inicial').value === '' ? null : Number($('meta-inicial').value),
          fechaInicial: hoyISO(),
        });
        if (r.error) return aviso(r.error);
        await guardar(r.estado);
        app.estado = r.estado;
        $('panel-meta').classList.add('oculto');
        renderAhorros();
        seleccionarMeta(r.meta.id);
        aviso('Meta creada.');
      } else {
        const actual = metaPorId(app.estado, id);
        if (!actual) return aviso('La meta no existe.');
        const nombre = String($('meta-nombre').value || '').trim();
        const objetivo = Number($('meta-objetivo').value);
        if (!nombre) return aviso('El nombre de la meta no puede estar vacío.');
        if (!Number.isInteger(objetivo) || objetivo <= 0) return aviso('El objetivo debe ser un entero mayor a cero.');
        const duplicada = (app.estado.metasAhorro || []).some((m) => m.id !== id && String(m.nombre || '').trim().toLowerCase() === nombre.toLowerCase());
        if (duplicada) return aviso('Ya existe una meta con ese nombre.');
        const sim = structuredClone(app.estado);
        const meta = sim.metasAhorro.find((m) => m.id === id);
        meta.nombre = nombre;
        meta.objetivo = Math.round(objetivo);
        meta.fechaObjetivo = $('meta-fecha').value || null;
        meta.icono = $('meta-icono').value.trim() || null;
        meta.color = $('meta-color').value || null;
        meta.descripcion = String($('meta-desc').value || '').trim();
        // modo no se cambia por edición, solo por conversión explícita
        meta.actualizadoEn = hoyISO();
        await guardar(sim);
        app.estado = sim;
        $('panel-meta').classList.add('oculto');
        renderAhorros();
        aviso('Meta actualizada.');
      }
    } finally { btn.disabled = false; }
  });

  $('lista-metas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-meta-ver]');
    if (!b) return;
    seleccionarMeta(b.dataset.metaVer);
  });

  async function aplicarOperacion(tipo) {
    const metaId = app.metaSeleccionada;
    if (!metaId) return;
    const btn = tipo === 'aporte' ? $('meta-aportar') : $('meta-retirar');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = registrarOperacion(app.estado, {
        metaId, tipo,
        monto: Number($('meta-op-monto').value),
        fecha: $('meta-op-fecha').value || hoyISO(),
        descripcion: $('meta-op-desc').value,
      });
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
      $('meta-op-monto').value = '';
      $('meta-op-desc').value = '';
      renderAhorros();
      aviso(tipo === 'aporte' ? 'Aporte registrado.' : 'Retiro registrado.');
    } finally { btn.disabled = false; }
  }
  $('meta-aportar').addEventListener('click', () => aplicarOperacion('aporte'));
  $('meta-retirar').addEventListener('click', () => aplicarOperacion('retiro'));

  $('meta-editar').addEventListener('click', () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    if (meta.estado === 'archivada') return aviso('Las metas archivadas no se pueden editar.');
    abrirFormMeta(meta);
  });

  $('meta-pausar').addEventListener('click', async () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    let nuevo = null;
    let msg = '';
    if (meta.estado === 'activa') { nuevo = 'pausada'; msg = 'Meta pausada. Conserva su saldo e historial.'; }
    else if (meta.estado === 'pausada') { nuevo = 'activa'; msg = 'Meta reactivada.'; }
    else if (meta.estado === 'completada') {
      if (!confirm(`¿Reabrir "${meta.nombre}"? Volverá a aceptar operaciones.`)) return;
      nuevo = 'activa'; msg = 'Meta reabierta.';
    } else return;
    const r = cambiarEstadoMeta(app.estado, meta.id, nuevo);
    if (r.error) return aviso(r.error);
    await guardar(r.estado);
    app.estado = r.estado;
    renderAhorros();
    aviso(msg);
  });

  $('meta-completar').addEventListener('click', async () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    if (meta.estado !== 'activa') return aviso('Solo una meta activa se puede marcar como completada.');
    if (!confirm(`¿Marcar "${meta.nombre}" como completada? Conservará su saldo e historial. Para operar de nuevo habrá que reabrirla.`)) return;
    const r = cambiarEstadoMeta(app.estado, meta.id, 'completada');
    if (r.error) return aviso(r.error);
    await guardar(r.estado);
    app.estado = r.estado;
    renderAhorros();
    aviso('Meta marcada como completada.');
  });

  $('meta-convertir').addEventListener('click', async () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    if (meta.estado === 'archivada') return aviso('No se puede convertir una meta archivada.');
    const saldo = saldoMeta(app.estado, meta.id);
    const modoNuevo = meta.modo === 'reservado' ? 'seguimiento' : 'reservado';
    const dispActual = disponibleActual(app.estado);
    const resTotal = reservaTotal(app.estado);
    let preview = '';
    if (modoNuevo === 'reservado') {
      const nuevaReserva = resTotal + saldo;
      const nuevoDisponible = dispActual - nuevaReserva;
      preview = `Vas a pasar "${meta.nombre}" a RESERVADO.\nSaldo afectado: ₲ ${saldo.toLocaleString('es-PY')}.\nDisponible real actual: ₲ ${(dispActual - resTotal).toLocaleString('es-PY')}.\nDisponible real después: ₲ ${nuevoDisponible.toLocaleString('es-PY')}.`;
      if (nuevaReserva > dispActual) return aviso(`No se puede convertir: faltan ₲ ${(nuevaReserva - dispActual).toLocaleString('es-PY')} de disponible para reservar ese saldo.`);
    } else {
      const nuevaReserva = resTotal - saldo;
      const nuevoDisponible = dispActual - nuevaReserva;
      preview = `Vas a pasar "${meta.nombre}" a SEGUIMIENTO.\nSaldo afectado: ₲ ${saldo.toLocaleString('es-PY')}.\nDisponible real actual: ₲ ${(dispActual - resTotal).toLocaleString('es-PY')}.\nDisponible real después: ₲ ${nuevoDisponible.toLocaleString('es-PY')}.`;
    }
    if (!confirm(preview + '\n\n¿Confirmás la conversión?')) return;
    const r = convertirModoMeta(app.estado, { metaId: meta.id, modoNuevo, fecha: hoyISO(), descripcion: 'Conversión solicitada por el usuario' });
    if (r.error) return aviso(r.error);
    await guardar(r.estado);
    app.estado = r.estado;
    renderAhorros();
    aviso(`Modo cambiado a ${modoNuevo}.`);
  });

  $('meta-archivar').addEventListener('click', async () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    if (meta.estado === 'archivada') return aviso('La meta ya está archivada.');
    if (!['activa', 'pausada', 'completada'].includes(meta.estado)) return aviso('No se puede archivar esta meta.');
    const saldo = saldoMeta(app.estado, meta.id);
    if (meta.modo === 'reservado' && saldo > 0) {
      $('meta-resolver').classList.remove('oculto');
      renderDetalleMeta(meta.id);
      return aviso('Esta meta tiene saldo reservado. Primero liberá o transferí el saldo, luego archivá.');
    }
    if (!confirm(`¿Archivar "${meta.nombre}"? Conservará su información e historial, pero no aceptará operaciones.`)) return;
    const r = cambiarEstadoMeta(app.estado, meta.id, 'archivada');
    if (r.error) return aviso(r.error);
    await guardar(r.estado);
    app.estado = r.estado;
    $('panel-detalle-meta').classList.add('oculto');
    app.metaSeleccionada = null;
    renderAhorros();
    aviso('Meta archivada.');
  });

  $('meta-liberar').addEventListener('click', async () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    const saldo = saldoMeta(app.estado, meta.id);
    if (saldo <= 0) return aviso('La meta no tiene saldo para liberar.');
    if (!confirm(`¿Liberar ${gs(saldo)} de "${meta.nombre}" al disponible? Se registrará un retiro de resolución y la meta quedará en saldo 0 (sin cambiar su estado actual).`)) return;
    const r = liberarSaldoParaArchivar(app.estado, meta.id, hoyISO());
    if (r.error) return aviso(r.error);
    await guardar(r.estado);
    app.estado = r.estado;
    renderAhorros();
    aviso('Saldo liberado. Ahora podés archivar la meta si querés.');
  });

  $('meta-transferir-normal-btn').addEventListener('click', async () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    const destinoId = $('meta-transferir-normal-destino').value;
    const monto = Number($('meta-transferir-normal-monto').value);
    if (!destinoId) return aviso('Elegí una meta destino.');
    if (!Number.isInteger(monto) || monto <= 0) return aviso('Ingresá un monto entero mayor a cero.');
    const destino = metaPorId(app.estado, destinoId);
    if (!destino) return aviso('La meta destino no existe.');
    if (!confirm(`¿Transferir ${gs(monto)} de "${meta.nombre}" a "${destino.nombre}"? El total reservado no cambiará.`)) return;
    const r = transferirAhorro(app.estado, {
      origenId: meta.id, destinoId, monto, fecha: hoyISO(),
      descripcion: `Transferencia a ${destino.nombre}`,
      esResolucion: false,
    });
    if (r.error) return aviso(r.error);
    await guardar(r.estado);
    app.estado = r.estado;
    $('meta-transferir-normal-monto').value = '';
    renderAhorros();
    aviso('Transferencia realizada.');
  });

  $('meta-transferir').addEventListener('click', async () => {
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    const destinoId = $('meta-transferir-destino').value;
    if (!destinoId) return aviso('Elegí una meta destino.');
    const saldo = saldoMeta(app.estado, meta.id);
    if (saldo <= 0) return aviso('La meta no tiene saldo para transferir.');
    const destino = metaPorId(app.estado, destinoId);
    if (!destino) return aviso('La meta destino no existe.');
    if (!confirm(`¿Transferir ${gs(saldo)} de "${meta.nombre}" a "${destino.nombre}"? Se registrarán dos operaciones vinculadas (retiro y aporte) y el total reservado no cambiará.`)) return;
    const r = transferirAhorro(app.estado, {
      origenId: meta.id, destinoId, monto: saldo, fecha: hoyISO(),
      descripcion: `Transferencia de resolución desde ${meta.nombre}`,
      esResolucion: true,
    });
    if (r.error) return aviso(r.error);
    await guardar(r.estado);
    app.estado = r.estado;
    renderAhorros();
    aviso('Saldo transferido. Ahora podés archivar la meta si querés.');
  });
}

export function enlazar(alTerminarDesbloqueo) {
  document.querySelectorAll('[data-vista]').forEach((b) => b.addEventListener('click', () => mostrarVista(b.dataset.vista)));
  $('alternar-modo').addEventListener('click', async () => {
    app.estado.settings.modo = document.documentElement.dataset.modo === 'oscuro' ? 'claro' : 'oscuro';
    aplicarApariencia(app.estado); await guardar();
  });

  document.querySelectorAll('[data-accion="nuevo"]').forEach((b) => b.addEventListener('click', () => { mostrarVista('movimientos'); abrirAlta('manual'); }));
  $('mov-escanear').addEventListener('click', () => abrirAlta('ticket'));
  document.querySelectorAll('#tabs-mov button').forEach((b) => b.addEventListener('click', () => mostrarTabMov(b.dataset.tabMov)));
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
    renderResumen();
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
    const datosMov = {
      tipo: $('m-tipo').value, monto, comercio: $('m-comercio').value.trim(),
      categoria: $('m-categoria').value, fecha: $('m-fecha').value || hoyISO(),
    };
    const sim = structuredClone(app.estado);
    const mov = agregarMovimiento(sim, datosMov);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede guardar: ese movimiento dejaría sin cubrir ₲ ${exceso.toLocaleString('es-PY')} de dinero reservado.`);
    await guardar(sim);
    app.estado = sim;
    $('m-monto').value = ''; $('m-comercio').value = ''; $('m-comercio').dataset.tocado = '';
    $('panel-alta').classList.add('oculto');
    mostrarVista('panel');
    aviso(detectarDuplicado(app.estado, mov) ? 'Guardado, pero coincide con un fijo auto-posteado: revisá si es duplicado.' : 'Guardado.');
  });

  $('tabla-movimientos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-borrar]'); if (!b) return;
    const sim = structuredClone(app.estado);
    sim.movimientos = sim.movimientos.filter((m) => m.id !== b.dataset.borrar);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede borrar: dejaría sin cubrir ₲ ${exceso.toLocaleString('es-PY')} de dinero reservado. Ajustá el presupuesto o liberá reservas primero.`);
    await guardar(sim);
    app.estado = sim;
    renderMovimientos(); aviso('Movimiento borrado.');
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
    const datosMov = {
      tipo: 'gasto', monto, comercio: $('t-comercio').value.trim(),
      categoria: $('t-categoria').value, fecha: $('t-fecha').value || hoyISO(),
      notas: $('t-notas').value.trim(), origen: 'ticket', confianza: duda ? 'revisado' : 'confirmado',
    };
    const sim = structuredClone(app.estado);
    const mov = agregarMovimiento(sim, datosMov);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede guardar: ese gasto dejaría sin cubrir ₲ ${exceso.toLocaleString('es-PY')} de dinero reservado.`);
    await guardar(sim);
    app.estado = sim;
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
    const sim = structuredClone(app.estado);
    const idx = sim.recurrentes.findIndex((r) => r.id === id);
    if (idx >= 0) sim.recurrentes[idx] = datos; else sim.recurrentes.push(datos);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede guardar: este fijo dejaría sin cubrir ₲ ${exceso.toLocaleString('es-PY')} de dinero reservado.`);
    await guardar(sim);
    app.estado = sim;
    $('panel-fijo').classList.add('oculto');
    renderFijos(); aviso('Fijo guardado.');
  });
  $('lista-recurrentes').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const r = app.estado.recurrentes.find((x) => x.id === (b.dataset.pagar || b.dataset.editar || b.dataset.pausar || b.dataset.borrarfijo));
    if (!r) return;
    if (b.dataset.pagar) {
      const sim = structuredClone(app.estado);
      agregarMovimiento(sim, { tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto', monto: r.monto,
        comercio: r.comercio || r.nombre, categoria: r.categoria, origen: 'recurrente', recurrenteId: r.id,
        notas: `Pago confirmado de ${r.nombre}` });
      const exceso = excesoReserva(sim);
      if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede confirmar este pago: dejaría sin cubrir ₲ ${exceso.toLocaleString('es-PY')} de dinero reservado.`);
      await guardar(sim);
      app.estado = sim;
      renderFijos(); aviso('Pago confirmado y agregado a movimientos.');
    } else if (b.dataset.editar) {
      $('f-id').value = r.id; $('f-nombre').value = r.nombre; $('f-monto').value = r.monto;
      $('f-tipo').value = r.tipo; $('f-frecuencia').value = r.frecuencia; $('f-dia').value = r.diaPago;
      $('f-comercio').value = r.comercio || ''; $('f-categoria').value = r.categoria;
      $('f-notas').value = r.notas || ''; $('f-autopost').checked = !!r.autoPost; $('f-activo').checked = !!r.activo;
      $('titulo-fijo').textContent = 'Editar recurrente';
      $('panel-fijo').classList.remove('oculto');
    } else if (b.dataset.pausar) {
      const sim = structuredClone(app.estado);
      const sr = sim.recurrentes.find((x) => x.id === r.id);
      sr.activo = !sr.activo;
      const exceso = excesoReserva(sim);
      if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede activar este fijo: dejaría sin cubrir ₲ ${exceso.toLocaleString('es-PY')} de dinero reservado.`);
      await guardar(sim);
      app.estado = sim;
      renderFijos(); aviso(sr.activo ? 'Fijo activado.' : 'Fijo pausado sin borrar historial.');
    } else if (b.dataset.borrarfijo) {
      if (!confirm(`¿Borrar "${r.nombre}"? Los movimientos ya registrados se conservan.`)) return;
      const sim = structuredClone(app.estado);
      sim.recurrentes = sim.recurrentes.filter((x) => x.id !== r.id);
      await guardar(sim);
      app.estado = sim;
      renderFijos(); aviso('Fijo borrado.');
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
  $('aj-presupuesto').addEventListener('change', async (e) => {
    const nuevo = Math.max(0, Number(e.target.value) || 0);
    const sim = structuredClone(app.estado);
    sim.settings.presupuesto = nuevo;
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) {
      e.target.value = app.estado.settings.presupuesto || '';
      return aviso(`No se puede bajar el presupuesto: quedarían ₲ ${exceso.toLocaleString('es-PY')} de reservas sin cubrir. Resolvé el exceso (liberá/convertí reservas o subí el presupuesto) antes de confirmar.`);
    }
    app.estado.settings.presupuesto = nuevo;
    await guardar();
  });
  $('presupuestos-categoria').addEventListener('change', async (e) => {
    const cat = e.target.dataset.cat; if (!cat) return;
    app.estado.settings.presupuestosCategoria ||= {};
    app.estado.settings.presupuestosCategoria[cat] = Math.max(0, Number(e.target.value) || 0);
    await guardar();
  });
  $('cat-nueva').addEventListener('click', async () => {
    const nombre = String($('cat-nuevo-nombre').value || '').trim();
    const tipo = $('cat-nuevo-tipo').value;
    if (!nombre) return aviso('Ingresá un nombre.');
    if (todasCategorias(app.estado).some((c) => c.nombre === nombre)) return aviso('Ya existe una categoría con ese nombre.');
    const cat = crearCategoria(app.estado, nombre, tipo);
    if (!cat) return aviso('No se pudo crear la categoría.');
    await guardar(); renderizarCategoriasAdmin(); sincronizarAjustes(); llenarCategorias();
    aviso(`Categoría "${cat.nombre}" creada.`);
    $('cat-nuevo-nombre').value = '';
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
      const sim = structuredClone(app.estado);
      const vistos = new Set(sim.movimientos.map((m) => m.id));
      let agregados = 0;
      (Array.isArray(datos.movimientos) ? datos.movimientos : []).forEach((m) => {
        if (m && m.id && !vistos.has(m.id)) { sim.movimientos.push(m); vistos.add(m.id); agregados++; }
      });
      const rvistos = new Set(sim.recurrentes.map((r) => r.id));
      (Array.isArray(datos.recurrentes) ? datos.recurrentes : []).forEach((r) => { if (r && r.id && !rvistos.has(r.id)) sim.recurrentes.push(r); });
      if (Array.isArray(datos.categorias) && datos.categorias.length) {
        sim.categorias = datos.categorias;
      }
      const fusion = fusionarAhorros(sim, datos);
      const candidato = fusion.estado;
      const huerfanas = fusion.huerfanas.length;
      const rotas = fusion.transferenciasRotas.length;
      const exceso = excesoReserva(candidato);
      await guardar(candidato);
      app.estado = candidato;
      mostrarVista(app.vistaActual);
      renderizarCategoriasAdmin(); sincronizarAjustes(); llenarCategorias();
      let msg = `Importados ${agregados} movimientos nuevos.`;
      if (huerfanas) msg += ` ${huerfanas} operación(es) de ahorro huérfanas no se incorporaron.`;
      if (rotas) msg += ` ${rotas} transferencia(s) inconsistente(s) no se incorporaron.`;
      if (reservaTotal(candidato) > 0 && exceso > 0) msg += ` Atención: hay ₲ ${exceso.toLocaleString('es-PY')} de reservas sin cubrir (inconsistencia a resolver).`;
      aviso(msg);
    } catch (err) { console.error(err); aviso('El archivo no es una copia válida.'); }
    e.target.value = '';
  });
  $('borrar-todo').addEventListener('click', async () => {
    if (!confirm('¿Borrar todos los movimientos, fijos y ajustes de este dispositivo? No se puede deshacer.')) return;
    app.estado = estadoInicial(); app.claveActiva = null; app.saltActivo = null;
    await escribirRegistro(null);
    aplicarApariencia(app.estado); sincronizarAjustes(); mostrarVista('panel'); aviso('Datos borrados.');
  });
  enlazarCategoriasAdmin();
  enlazarAhorros();

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (app.estado.settings.modo === 'sistema') aplicarApariencia(app.estado);
  });
}
