import {
  $, esc, aviso, reducirImagen, gs, actualizarAvisoReservas,
  instalarFormatoDinero, parsearMonto, ponerMonto, etiquetaAviso,
  confirmar, promptModal, abrirAyuda, abrirModal, pintarIconos,
} from './ui.js';
import { app, guardar, desbloquear } from './estado.js';
import {
  agregarMovimiento, detectarDuplicado, estadoInicial, hoyISO, sugerirCategoria, uuid,
  crearCategoria, eliminarCategoria, contarReferencias, todasCategorias, obtenerCategorias,
  renombrarCategoria, fusionarCategorias, validarMovimientoImportado, validarRecurrenteImportado,
  excesoReserva, disponibleActual, reservaTotal,
  crearMeta, registrarOperacion, transferirAhorro, convertirModoMeta,
  cambiarEstadoMeta, liberarSaldoParaArchivar, fusionarAhorros, eliminarMeta,
  saldoMeta, metaPorId,
} from './calculos.js';
import { derivarClave, deserializar } from './cifrado.js';
import { escribirRegistro, leerRegistro } from './db.js';
import { aplicarApariencia, pintarPaletas } from './apariencia.js';
import { mostrarVista } from './navegacion.js';
import {
  abrirAlta, cerrarAlta, actualizarCoherenciaTicket, alternarEscanerQR, aplicarTipoManual,
  detenerEscanerQR, mostrarQR, mostrarTabAlta, mostrarTabMov, pintarQRCrudo, renderMovimientos,
  llenarCategorias, llenarCategoriasFijo,
} from './vistas/movimientos.js';
import { renderPanel } from './vistas/panel.js';
import { renderResumen } from './vistas/resumen.js';
import { renderFijos, etiquetaDiaFijo, actualizarBotonAvisos } from './vistas/fijos.js';
import { renderPresupuesto } from './vistas/presupuesto.js';
import { exportarCSV, exportarJSON, sincronizarAjustes, renderizarCategoriasAdmin, alternarVerTodasCategorias } from './vistas/ajustes.js';
import { renderAhorros, renderDetalleMeta } from './vistas/ahorros.js';
import { mostrarOnboarding } from './vistas/onboarding.js';
import { procesarTicket } from './ocr.js';
import { leerQR, parsearQRKuDE } from './qr.js';
import { compartirApp, agradecerApoyo } from './apoyo.js';
import { solicitarYProbarRecordatorios } from './recordatorios.js';

function debounce(fn, ms = 400) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function asegurarOpcionCategoria(select, nombre) {
  if (!nombre) return;
  if (![...select.options].some((o) => o.value === nombre)) {
    const opt = document.createElement('option');
    opt.value = nombre;
    opt.textContent = `${nombre} (inactiva)`;
    select.appendChild(opt);
  }
  select.value = nombre;
}

function seleccionarCategoriaSugerida(nombre) {
  const sel = $('m-categoria');
  const cats = obtenerCategorias(app.estado, app.esIngreso ? 'ingreso' : 'gasto');
  sel.value = cats.some((c) => c.nombre === nombre) ? nombre : (cats[0]?.nombre || '');
}

function elegirCategoriaSugerida(idSelect, texto, tipo = 'gasto') {
  const sel = $(idSelect);
  if (!sel) return;
  const cats = obtenerCategorias(app.estado, tipo);
  const sugerida = sugerirCategoria(texto);
  sel.value = cats.some((c) => c.nombre === sugerida) ? sugerida : (cats[0]?.nombre || '');
}

function sincronizarCamposFijo() {
  const frecuencia = $('f-frecuencia').value;
  const dia = $('f-dia');
  $('f-dia-label').textContent = etiquetaDiaFijo({ frecuencia });
  const n = Number(dia.value);
  if (frecuencia === 'semanal') {
    dia.min = '1'; dia.max = '7';
    dia.value = String(Math.min(Math.max(1, n || 1), 7));
  } else if (frecuencia === 'quincenal') {
    dia.min = '1'; dia.max = '15';
    dia.value = String(Math.min(Math.max(1, n || 1), 15));
  } else if (frecuencia === 'cada_x_dias') {
    dia.min = '1'; dia.max = '31';
    dia.value = String(Math.min(Math.max(1, n || 1), 31));
  } else {
    dia.min = '-1'; dia.max = '31';
    if (dia.value === '') dia.value = '5';
  }
  $('campo-cada-dias').classList.toggle('oculto', frecuencia !== 'cada_x_dias');
}

function seleccionarAvisoFijo(valor) {
  const sel = $('f-aviso');
  const v = String(valor ?? 1);
  if (![...sel.options].some((o) => o.value === v)) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.dataset.extra = '1';
    opt.textContent = etiquetaAviso(Number(v));
    sel.appendChild(opt);
  }
  sel.value = v;
}

function limpiarAvisoFijoExtra() {
  const sel = $('f-aviso');
  sel.querySelectorAll('option[data-extra]').forEach((o) => o.remove());
  sel.value = '1';
}

function resetCategoriaInline() {
  $('f-nueva-categoria-fila').classList.add('oculto');
  $('f-nueva-categoria-nombre').value = '';
  $('f-toggle-categoria').textContent = '＋ Nueva';
}

async function crearCategoriaDesdeFijo() {
  const btn = $('f-crear-categoria');
  if (btn.disabled) return;
  const nombre = $('f-nueva-categoria-nombre').value.trim();
  if (!nombre) return aviso('Ingresá un nombre para la categoría.');
  const tipo = $('f-tipo').value === 'ingreso' ? 'ingreso' : 'gasto';
  const sim = structuredClone(app.estado);
  const cat = crearCategoria(sim, nombre, tipo);
  if (!cat) return aviso('Ya existe una categoría con ese nombre.');
  btn.disabled = true;
  try {
    await guardar(sim);
    app.estado = sim;
    renderizarCategoriasAdmin();
    sincronizarAjustes();
    llenarCategorias();
    llenarCategoriasFijo(cat.nombre);
    resetCategoriaInline();
    aviso(`Categoría "${cat.nombre}" creada.`);
  } catch (err) {
    console.error(err);
    aviso('No se pudo crear la categoría.');
  } finally { btn.disabled = false; }
}

// Listeners para la administración de categorías (renombrar, icono, color, activar/desactivar, borrar).
function enlazarCategoriasAdmin() {
  // Delegación: los controles se re-renderizan, así que un listener
  // en el contenedor alcanza a todos los [data-cat-*] actuales.
  const cont = $('lista-categorias');
  if (!cont || cont.dataset.categoriasIniciado) return;
  cont.dataset.categoriasIniciado = '1';
  cont.addEventListener('change', async (e) => {
    const b = e.target.closest('[data-cat-nombre], [data-cat-icono], [data-cat-color]');
    if (!b || b.disabled) return;
    if (b.dataset.catNombre !== undefined) {
      const id = b.dataset.catNombre;
      const r = renombrarCategoria(app.estado, id, b.value);
      if (r.error) {
        aviso(r.error);
        b.value = (app.estado.categorias.find((c) => c.id === id) || {}).nombre || '';
        return;
      }
      if (r.estado === app.estado) { b.value = r.categoria.nombre; return; }
      b.disabled = true;
      try {
        await guardar(r.estado);
        app.estado = r.estado;
        renderizarCategoriasAdmin();
        sincronizarAjustes();
        llenarCategorias();
        if (app.vistaActual === 'movimientos') renderMovimientos();
        aviso('Categoría renombrada.');
      } catch (err) {
        console.error(err);
        aviso('No se pudo guardar el cambio.');
      } finally { b.disabled = false; }
    } else if (b.dataset.catColor !== undefined) {
      const id = b.dataset.catColor;
      const sim = structuredClone(app.estado);
      const cat = sim.categorias.find((c) => c.id === id);
      if (!cat) return;
      cat.color = b.value;
      b.disabled = true;
      try {
        await guardar(sim);
        app.estado = sim;
        renderizarCategoriasAdmin();
        sincronizarAjustes();
      } catch (err) {
        console.error(err);
        renderizarCategoriasAdmin();
        aviso('No se pudo guardar el color.');
      } finally { b.disabled = false; }
    } else if (b.dataset.catIcono !== undefined) {
      const archivo = b.files?.[0];
      if (!archivo) return;
      const id = b.dataset.catIcono;
      b.disabled = true;
      try {
        const icono = await reducirImagen(archivo, 128);
        const sim = structuredClone(app.estado);
        const cat = sim.categorias.find((c) => c.id === id);
        if (!cat) return;
        cat.icono = icono;
        await guardar(sim);
        app.estado = sim;
        renderizarCategoriasAdmin();
        sincronizarAjustes();
      } catch (err) {
        console.error(err);
        renderizarCategoriasAdmin();
        aviso('No se pudo guardar el icono.');
      } finally { b.disabled = false; b.value = ''; }
    }
  });
  cont.addEventListener('click', async (e) => {
    if (e.target.closest('[data-cat-ver-todas]')) { alternarVerTodasCategorias(); return; }
    const b = e.target.closest('[data-cat-toggle], [data-cat-borrar]');
    if (!b || b.disabled) return;
    if (b.dataset.catToggle !== undefined) {
      const id = b.dataset.catToggle;
      const sim = structuredClone(app.estado);
      const cat = sim.categorias.find((c) => c.id === id);
      if (!cat) return;
      cat.activo = !cat.activo;
      b.disabled = true;
      try {
        await guardar(sim);
        app.estado = sim;
        renderizarCategoriasAdmin();
        sincronizarAjustes();
        llenarCategorias();
        aviso(cat.activo ? 'Categoría activada.' : 'Categoría desactivada (sigue en el historial).');
      } catch (err) {
        console.error(err);
        aviso('No se pudo guardar el cambio.');
      } finally { b.disabled = false; }
    } else if (b.dataset.catBorrar !== undefined) {
      const id = b.dataset.catBorrar;
      const cat = app.estado.categorias.find((c) => c.id === id);
      if (!cat) return;
      if (contarReferencias(app.estado, cat) > 0) { aviso(`No se puede borrar "${cat.nombre}": todavía se usa en movimientos o fijos.`); return; }
      if (!(await confirmar({ titulo: 'Borrar categoría', mensaje: `¿Borrar la categoría "${cat.nombre}"?`, textoOk: 'Borrar', peligro: true }))) return;
      const sim = structuredClone(app.estado);
      const catSim = sim.categorias.find((c) => c.id === id);
      if (!eliminarCategoria(sim, catSim)) { aviso('No se puede borrar la categoría.'); return; }
      if (sim.settings.presupuestosCategoria) delete sim.settings.presupuestosCategoria[cat.nombre];
      b.disabled = true;
      try {
        await guardar(sim);
        app.estado = sim;
        renderizarCategoriasAdmin();
        sincronizarAjustes();
        llenarCategorias();
        aviso('Categoría borrada.');
      } catch (err) {
        console.error(err);
        aviso('No se pudo borrar la categoría.');
      } finally { b.disabled = false; }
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
  $('meta-color').value = '#e85d04';
  $('meta-inicial').value = '';
  $('meta-desc').value = '';
  $('titulo-meta').textContent = 'Nueva meta';
  $('meta-inicial').disabled = false;
}

function prepararAccionesEdicionMeta(meta) {
  const bloque = $('meta-acciones-edicion');
  if (!bloque) return;
  if (!meta) { bloque.classList.add('oculto'); return; }
  bloque.classList.remove('oculto');
  const archivada = meta.estado === 'archivada';
  const btnPausar = $('meta-edit-pausar');
  const spanP = btnPausar.querySelector('[data-icono]');
  if (spanP) spanP.dataset.icono = (meta.estado === 'pausada' || meta.estado === 'completada') ? 'reactivar' : 'pausar';
  btnPausar.disabled = archivada;
  btnPausar.title = meta.estado === 'activa' ? 'Pausar meta' : (meta.estado === 'completada' ? 'Reabrir meta' : 'Reactivar meta');
  btnPausar.setAttribute('aria-label', btnPausar.title);
  const btnConvertir = $('meta-edit-convertir');
  const spanC = btnConvertir.querySelector('[data-icono]');
  if (spanC) spanC.dataset.icono = meta.modo === 'reservado' ? 'seguimiento' : 'reservar';
  btnConvertir.disabled = archivada;
  btnConvertir.title = meta.modo === 'reservado' ? 'Cambiar a seguimiento' : 'Cambiar a reservado';
  btnConvertir.setAttribute('aria-label', btnConvertir.title);
  const btnArchivar = $('meta-edit-archivar');
  btnArchivar.disabled = archivada;
  btnArchivar.title = archivada ? 'Meta archivada' : 'Archivar meta';
  btnArchivar.setAttribute('aria-label', btnArchivar.title);
  $('meta-edit-eliminar').title = 'Eliminar meta';
  $('meta-edit-eliminar').setAttribute('aria-label', 'Eliminar meta');
  pintarIconos(bloque);
}

function abrirFormMeta(meta = null) {
  limpiarFormMeta();
  if (meta) {
    $('meta-id').value = meta.id;
    $('meta-nombre').value = meta.nombre || '';
    ponerMonto($('meta-objetivo'), meta.objetivo || 0);
    $('meta-modo').value = meta.modo || 'seguimiento';
    $('meta-fecha').value = meta.fechaObjetivo || '';
    $('meta-icono').value = meta.icono || '';
    $('meta-color').value = meta.color || '#e85d04';
    $('meta-desc').value = meta.descripcion || '';
    $('meta-inicial').value = '';
    $('meta-inicial').disabled = true; // el monto inicial solo al crear
    $('titulo-meta').textContent = 'Editar meta';
  }
  prepararAccionesEdicionMeta(meta);
  $('panel-meta').classList.remove('oculto');
  $('panel-meta').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function seleccionarMeta(metaId) {
  app.metaSeleccionada = metaId;
  app.mostrarResolver = null;
  $('meta-op-monto').value = '';
  $('meta-op-fecha').value = hoyISO();
  $('meta-op-desc').value = '';
  const t = $('meta-transferir-normal-monto'); if (t) t.value = '';
  renderDetalleMeta(metaId);
  $('panel-detalle-meta').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function abrirModalOperacionMeta(metaId, tipo) {
  const meta = metaPorId(app.estado, metaId);
  if (!meta) return;
  if (meta.estado !== 'activa') return aviso('Solo las metas activas aceptan aportes o retiros.');
  const esAporte = tipo === 'aporte';
  const saldo = saldoMeta(app.estado, metaId);
  const html = `
    <div class="meta-modal-resumen">
      <span>${esc(meta.nombre)}</span>
      <strong>${gs(saldo)}</strong>
    </div>
    <div class="campo">
      <label for="meta-modal-monto">Monto (Gs)</label>
      <div class="dinero-campo">
        <input id="meta-modal-monto" class="input precio input-dinero" type="text" inputmode="numeric" autocomplete="off" placeholder="0" />
        <span class="dinero-sufijo" aria-hidden="true">Gs</span>
      </div>
    </div>
    <p class="meta-modal-fecha"><span data-icono="seguimiento"></span> Fecha: hoy (${esc(hoyISO())})</p>
    <div class="campo">
      <label for="meta-modal-desc">Nota (opcional)</label>
      <input id="meta-modal-desc" class="input" type="text" placeholder="${esAporte ? 'Ej: aguinaldo' : 'Ej: compra imprevista'}" />
    </div>
    <p id="meta-modal-error" class="texto-small texto-viejo oculto"></p>`;
  const acciones = `<button class="btn btn-secundario" type="button" data-modal-cancelar>Cancelar</button>
    <button class="btn ${esAporte ? 'btn-primario' : 'btn-secundario'}" type="button" data-modal-ok>${esAporte ? 'Aportar' : 'Retirar'}</button>`;
  const modal = abrirModal({ titulo: esAporte ? 'Aportar a la meta' : 'Retirar de la meta', html, acciones });
  pintarIconos(modal.el);
  const input = modal.el.querySelector('#meta-modal-monto');
  const desc = modal.el.querySelector('#meta-modal-desc');
  const err = modal.el.querySelector('#meta-modal-error');
  const ok = modal.el.querySelector('[data-modal-ok]');
  modal.el.querySelector('[data-modal-cancelar]').addEventListener('click', () => modal.cerrar());
  const enviar = async () => {
    if (ok.disabled) return;
    const monto = parsearMonto(input.value);
    if (!Number.isInteger(monto) || monto <= 0) {
      err.textContent = 'Ingresá un monto mayor a cero.';
      err.classList.remove('oculto');
      input.focus();
      return;
    }
    ok.disabled = true;
    try {
      const r = registrarOperacion(app.estado, {
        metaId, tipo, monto, fecha: hoyISO(), descripcion: desc.value.trim(),
      });
      if (r.error) { err.textContent = r.error; err.classList.remove('oculto'); return; }
      await guardar(r.estado);
      app.estado = r.estado;
      modal.cerrar();
      renderAhorros();
      aviso(esAporte ? 'Aporte registrado.' : 'Retiro registrado.');
    } catch (e) {
      console.error(e);
      err.textContent = 'No se pudo guardar la operación.';
      err.classList.remove('oculto');
    } finally {
      if (!modal.cerrado) ok.disabled = false;
    }
  };
  ok.addEventListener('click', enviar);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enviar(); } });
  setTimeout(() => input.focus(), 0);
}

async function convertirModoMetaConConfirmacion(meta, btn = null) {
  if (!meta) return false;
  if (meta.estado === 'archivada') { aviso('No se puede convertir una meta archivada.'); return false; }
  const saldo = saldoMeta(app.estado, meta.id);
  const modoNuevo = meta.modo === 'reservado' ? 'seguimiento' : 'reservado';
  const dispActual = disponibleActual(app.estado);
  const resTotal = reservaTotal(app.estado);
  let preview = '';
  if (modoNuevo === 'reservado') {
    const nuevaReserva = resTotal + saldo;
    const nuevoDisponible = dispActual - nuevaReserva;
    preview = `Vas a pasar "${meta.nombre}" a modo RESERVADO.\nSaldo afectado: ${gs(saldo)}.\nDisponible real actual: ${gs(dispActual - resTotal)}.\nDisponible real después: ${gs(nuevoDisponible)}.`;
    if (nuevaReserva > dispActual) {
      aviso(`No se puede convertir: faltan ${gs(nuevaReserva - dispActual)} de disponible para reservar ese saldo.`);
      return false;
    }
  } else {
    const nuevaReserva = resTotal - saldo;
    const nuevoDisponible = dispActual - nuevaReserva;
    preview = `Vas a pasar "${meta.nombre}" a modo SEGUIMIENTO.\nSaldo afectado: ${gs(saldo)}.\nDisponible real actual: ${gs(dispActual - resTotal)}.\nDisponible real después: ${gs(nuevoDisponible)}.`;
  }
  const ok = await confirmar({
    titulo: 'Cambiar modo de la meta',
    mensaje: `${preview}\n\n¿Confirmás la conversión?`,
    textoOk: 'Convertir',
  });
  if (!ok) return false;
  if (btn?.disabled) return false;
  if (btn) btn.disabled = true;
  try {
    const r = convertirModoMeta(app.estado, {
      metaId: meta.id, modoNuevo, fecha: hoyISO(), descripcion: 'Conversión solicitada por el usuario',
    });
    if (r.error) { aviso(r.error); return false; }
    await guardar(r.estado);
    app.estado = r.estado;
    renderAhorros();
    aviso(`Modo cambiado a ${modoNuevo}.`);
    return true;
  } catch (err) {
    console.error(err);
    aviso('No se pudo guardar la conversión.');
    return false;
  } finally {
    if (btn) btn.disabled = false;
  }
}

function enlazarAhorros() {
  $('nueva-meta').addEventListener('click', () => abrirFormMeta(null));
  $('cerrar-meta').addEventListener('click', () => $('panel-meta').classList.add('oculto'));
  $('cerrar-detalle-meta').addEventListener('click', () => {
    app.metaSeleccionada = null;
    app.mostrarResolver = null;
    $('panel-detalle-meta').classList.add('oculto');
  });

  $('guardar-meta').addEventListener('click', async () => {
    const btn = $('guardar-meta');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const id = $('meta-id').value.trim();
      if (!id) {
        const r = crearMeta(app.estado, {
          nombre: $('meta-nombre').value,
          objetivo: parsearMonto($('meta-objetivo').value),
          modo: $('meta-modo').value,
          fechaObjetivo: $('meta-fecha').value || null,
          icono: $('meta-icono').value.trim() || null,
          color: $('meta-color').value || null,
          descripcion: $('meta-desc').value,
          montoInicial: $('meta-inicial').value.trim() === '' ? null : parsearMonto($('meta-inicial').value),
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
        const objetivo = parsearMonto($('meta-objetivo').value);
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
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar la meta.');
    } finally { btn.disabled = false; }
  });

  $('lista-metas').addEventListener('click', (e) => {
    const ver = e.target.closest('[data-meta-ver]');
    if (ver) { seleccionarMeta(ver.dataset.metaVer); return; }
    const aportar = e.target.closest('[data-meta-aportar]');
    if (aportar) {
      if (aportar.disabled) return;
      abrirModalOperacionMeta(aportar.dataset.metaAportar, 'aporte');
      return;
    }
    const retirar = e.target.closest('[data-meta-retirar]');
    if (retirar) {
      if (retirar.disabled) return;
      abrirModalOperacionMeta(retirar.dataset.metaRetirar, 'retiro');
    }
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
        monto: parsearMonto($('meta-op-monto').value),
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
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar la operación.');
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

  // Acciones dentro del formulario de edición (iconos): pausar/reactivar, cambiar modo, archivar y eliminar.
  $('meta-edit-pausar').addEventListener('click', async () => {
    const btn = $('meta-edit-pausar');
    const meta = metaPorId(app.estado, $('meta-id').value);
    if (!meta || meta.estado === 'archivada') return aviso('Una meta archivada no se puede pausar.');
    const nuevo = meta.estado === 'activa' ? 'pausada' : 'activa';
    if (meta.estado === 'completada') {
      const ok = await confirmar({ titulo: 'Reabrir meta', mensaje: `¿Reabrir "${meta.nombre}"? Volverá a aceptar operaciones.`, textoOk: 'Reabrir' });
      if (!ok) return;
    }
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = cambiarEstadoMeta(app.estado, meta.id, nuevo);
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
      renderAhorros();
      const actualizada = metaPorId(app.estado, meta.id);
      if (actualizada) prepararAccionesEdicionMeta(actualizada);
      aviso(nuevo === 'pausada' ? 'Meta pausada.' : 'Meta reactivada.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el cambio.');
    } finally { btn.disabled = false; }
  });

  $('meta-edit-convertir').addEventListener('click', async () => {
    const btn = $('meta-edit-convertir');
    const meta = metaPorId(app.estado, $('meta-id').value);
    if (!meta) return;
    const ok = await convertirModoMetaConConfirmacion(meta, btn);
    if (!ok) return;
    const actualizada = metaPorId(app.estado, meta.id);
    if (actualizada) prepararAccionesEdicionMeta(actualizada);
  });

  $('meta-edit-archivar').addEventListener('click', async () => {
    const btn = $('meta-edit-archivar');
    const id = $('meta-id').value;
    const meta = metaPorId(app.estado, id);
    if (!meta) return;
    if (meta.estado === 'archivada') return aviso('La meta ya está archivada.');
    const saldo = saldoMeta(app.estado, meta.id);
    if (meta.modo === 'reservado' && saldo > 0) {
      app.mostrarResolver = meta.id;
      if (app.metaSeleccionada === meta.id) renderDetalleMeta(meta.id);
      aviso('Tiene saldo reservado: liberá o transferí el saldo desde el detalle antes de archivar.');
      return;
    }
    const ok = await confirmar({
      titulo: 'Archivar meta',
      mensaje: `¿Archivar "${meta.nombre}"? Conserva su historial, pero no aceptará operaciones.`,
      textoOk: 'Archivar',
    });
    if (!ok) return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = cambiarEstadoMeta(app.estado, meta.id, 'archivada');
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
      $('panel-meta').classList.add('oculto');
      if (app.metaSeleccionada === meta.id) {
        app.metaSeleccionada = null;
        app.mostrarResolver = null;
        $('panel-detalle-meta').classList.add('oculto');
      }
      renderAhorros();
      aviso('Meta archivada.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo archivar la meta.');
    } finally { btn.disabled = false; }
  });

  $('meta-edit-eliminar').addEventListener('click', async () => {
    const btn = $('meta-edit-eliminar');
    const id = $('meta-id').value;
    const meta = metaPorId(app.estado, id);
    if (!meta) return;
    const ok = await confirmar({
      titulo: 'Eliminar meta',
      mensaje: `¿Eliminar "${meta.nombre}" y todo su historial? No se puede deshacer.`,
      textoOk: 'Eliminar',
      peligro: true,
    });
    if (!ok) return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = eliminarMeta(app.estado, meta.id);
      if (r.error) { aviso(r.error); return; }
      await guardar(r.estado);
      app.estado = r.estado;
      $('panel-meta').classList.add('oculto');
      if (app.metaSeleccionada === meta.id) {
        app.metaSeleccionada = null;
        app.mostrarResolver = null;
        $('panel-detalle-meta').classList.add('oculto');
      }
      renderAhorros();
      aviso('Meta eliminada.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo eliminar la meta.');
    } finally { btn.disabled = false; }
  });

  $('meta-pausar').addEventListener('click', async () => {
    const btn = $('meta-pausar');
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    let nuevo = null;
    let msg = '';
    if (meta.estado === 'activa') { nuevo = 'pausada'; msg = 'Meta pausada. Conserva su saldo e historial.'; }
    else if (meta.estado === 'pausada') { nuevo = 'activa'; msg = 'Meta reactivada.'; }
    else if (meta.estado === 'completada') {
      const ok = await confirmar({ titulo: 'Reabrir meta', mensaje: `¿Reabrir "${meta.nombre}"? Volverá a aceptar operaciones.`, textoOk: 'Reabrir' });
      if (!ok) return;
      nuevo = 'activa'; msg = 'Meta reabierta.';
    } else return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = cambiarEstadoMeta(app.estado, meta.id, nuevo);
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el cambio.');
      return;
    } finally { btn.disabled = false; }
    renderAhorros();
    aviso(msg);
  });

  $('meta-completar').addEventListener('click', async () => {
    const btn = $('meta-completar');
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    if (meta.estado !== 'activa') return aviso('Solo una meta activa se puede marcar como completada.');
    const ok = await confirmar({
      titulo: 'Completar meta',
      mensaje: `¿Marcar "${meta.nombre}" como completada? Conservará su saldo e historial. Para operar de nuevo habrá que reabrirla.`,
      textoOk: 'Completar',
    });
    if (!ok) return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = cambiarEstadoMeta(app.estado, meta.id, 'completada');
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el cambio.');
      return;
    } finally { btn.disabled = false; }
    renderAhorros();
    aviso('Meta marcada como completada.');
  });

  $('meta-convertir').addEventListener('click', async () => {
    const btn = $('meta-convertir');
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    await convertirModoMetaConConfirmacion(meta, btn);
  });

  $('meta-archivar').addEventListener('click', async () => {
    const btn = $('meta-archivar');
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    if (meta.estado === 'archivada') return aviso('La meta ya está archivada.');
    if (!['activa', 'pausada', 'completada'].includes(meta.estado)) return aviso('No se puede archivar esta meta.');
    const saldo = saldoMeta(app.estado, meta.id);
    if (meta.modo === 'reservado' && saldo > 0) {
      app.mostrarResolver = meta.id;
      renderDetalleMeta(meta.id);
      $('meta-resolver').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return aviso('Esta meta tiene saldo reservado. Primero liberá o transferí el saldo, luego archivá.');
    }
    if (!(await confirmar({ titulo: 'Archivar meta', mensaje: `¿Archivar "${meta.nombre}"? Conservará su información e historial, pero no aceptará operaciones.`, textoOk: 'Archivar' }))) return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = cambiarEstadoMeta(app.estado, meta.id, 'archivada');
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
    } catch (err) {
      console.error(err);
      aviso('No se pudo archivar la meta.');
      return;
    } finally { btn.disabled = false; }
    app.metaSeleccionada = null;
    app.mostrarResolver = null;
    $('panel-detalle-meta').classList.add('oculto');
    renderAhorros();
    aviso('Meta archivada.');
  });

  $('meta-liberar').addEventListener('click', async () => {
    const btn = $('meta-liberar');
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    const saldo = saldoMeta(app.estado, meta.id);
    if (saldo <= 0) return aviso('La meta no tiene saldo para liberar.');
    if (!(await confirmar({ titulo: 'Liberar saldo', mensaje: `¿Liberar ${gs(saldo)} de "${meta.nombre}" al disponible? Se registrará un retiro de resolución y la meta quedará en saldo 0.`, textoOk: 'Liberar' }))) return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = liberarSaldoParaArchivar(app.estado, meta.id, hoyISO());
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
    } catch (err) {
      console.error(err);
      aviso('No se pudo liberar el saldo.');
      return;
    } finally { btn.disabled = false; }
    renderAhorros();
    aviso('Saldo liberado. Ahora podés archivar la meta si querés.');
  });

  $('meta-transferir-normal-btn').addEventListener('click', async () => {
    const btn = $('meta-transferir-normal-btn');
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    const destinoId = $('meta-transferir-normal-destino').value;
    const monto = parsearMonto($('meta-transferir-normal-monto').value);
    if (!destinoId) return aviso('Elegí una meta destino.');
    if (!Number.isInteger(monto) || monto <= 0) return aviso('Ingresá un monto entero mayor a cero.');
    const destino = metaPorId(app.estado, destinoId);
    if (!destino) return aviso('La meta destino no existe.');
    if (!(await confirmar({ titulo: 'Transferir entre metas', mensaje: `¿Transferir ${gs(monto)} de "${meta.nombre}" a "${destino.nombre}"? El total reservado no cambiará.`, textoOk: 'Transferir' }))) return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = transferirAhorro(app.estado, {
        origenId: meta.id, destinoId, monto, fecha: hoyISO(),
        descripcion: `Transferencia a ${destino.nombre}`,
        esResolucion: false,
      });
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
    } catch (err) {
      console.error(err);
      aviso('No se pudo realizar la transferencia.');
      return;
    } finally { btn.disabled = false; }
    $('meta-transferir-normal-monto').value = '';
    renderAhorros();
    aviso('Transferencia realizada.');
  });

  $('meta-transferir').addEventListener('click', async () => {
    const btn = $('meta-transferir');
    const meta = metaPorId(app.estado, app.metaSeleccionada);
    if (!meta) return;
    const destinoId = $('meta-transferir-destino').value;
    if (!destinoId) return aviso('Elegí una meta destino.');
    const saldo = saldoMeta(app.estado, meta.id);
    if (saldo <= 0) return aviso('La meta no tiene saldo para transferir.');
    const destino = metaPorId(app.estado, destinoId);
    if (!destino) return aviso('La meta destino no existe.');
    if (!(await confirmar({ titulo: 'Transferir saldo', mensaje: `¿Transferir ${gs(saldo)} de "${meta.nombre}" a "${destino.nombre}"? Se registrarán dos operaciones vinculadas y el total reservado no cambiará.`, textoOk: 'Transferir' }))) return;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = transferirAhorro(app.estado, {
        origenId: meta.id, destinoId, monto: saldo, fecha: hoyISO(),
        descripcion: `Transferencia de resolución desde ${meta.nombre}`,
        esResolucion: true,
      });
      if (r.error) return aviso(r.error);
      await guardar(r.estado);
      app.estado = r.estado;
    } catch (err) {
      console.error(err);
      aviso('No se pudo realizar la transferencia.');
      return;
    } finally { btn.disabled = false; }
    renderAhorros();
    aviso('Saldo transferido. Ahora podés archivar la meta si querés.');
  });
}

export function enlazar(alTerminarDesbloqueo) {
  instalarFormatoDinero();
  pintarIconos();
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ayuda]');
    if (!b) return;
    e.preventDefault();
    abrirAyuda(b.dataset.ayuda);
  });
  document.querySelectorAll('[data-vista]').forEach((b) => b.addEventListener('click', () => {
    mostrarVista(b.dataset.vista);
  }));
  $('alternar-modo').addEventListener('click', async () => {
    app.estado.settings.modo = document.documentElement.dataset.modo === 'oscuro' ? 'claro' : 'oscuro';
    aplicarApariencia(app.estado);
    try { await guardar(); } catch (err) { console.error(err); }
  });

  // El botón + primero pregunta si es egreso o ingreso; después abre el alta en modal.
  function abrirSelectorNuevo() {
    const modal = abrirModal({
      titulo: '¿Qué querés anotar?',
      html: `<p class="texto-small">Elegí una opción y se abre el formulario. Después podés cargarlo a mano o desde un ticket.</p>
        <div class="selector-nuevo">
          <button class="opcion-nuevo egreso" type="button" data-nuevo-tipo="gasto">
            <span class="opcion-nuevo-ico"><span data-icono="egreso"></span></span>
            <span class="opcion-nuevo-texto"><strong>Egreso</strong><small>Gasto o pago que hiciste</small></span>
          </button>
          <button class="opcion-nuevo ingreso" type="button" data-nuevo-tipo="ingreso">
            <span class="opcion-nuevo-ico"><span data-icono="ingreso"></span></span>
            <span class="opcion-nuevo-texto"><strong>Ingreso</strong><small>Plata que te entró</small></span>
          </button>
        </div>`,
      ancho: 'modal-caja-chica',
    });
    modal.el.querySelectorAll('[data-nuevo-tipo]').forEach((b) => b.addEventListener('click', () => {
      const tipo = b.dataset.nuevoTipo === 'ingreso' ? 'ingreso' : 'gasto';
      modal.cerrar();
      abrirAlta('manual', tipo);
    }));
  }
  document.querySelectorAll('[data-accion="nuevo"]').forEach((b) => b.addEventListener('click', abrirSelectorNuevo));
  $('mov-escanear').addEventListener('click', () => abrirAlta('ticket'));
  document.querySelectorAll('#tabs-mov button').forEach((b) => b.addEventListener('click', () => mostrarTabMov(b.dataset.tabMov)));
  $('cerrar-alta').addEventListener('click', cerrarAlta);
  $('panel-alta').addEventListener('click', (e) => { if (e.target === $('panel-alta')) cerrarAlta(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('panel-alta').classList.contains('oculto')) return;
    // Si hay otro modal encima (confirmaciones, ayuda), lo cierra primero ui.js.
    if (document.querySelector('body > .modal-fondo:not(#panel-alta):not(.oculto)')) return;
    e.preventDefault();
    cerrarAlta();
  });
  document.querySelectorAll('#pestañas-alta .tab-sup').forEach((b) => b.addEventListener('click', () => mostrarTabAlta(b.dataset.tab)));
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
    if (!app.esIngreso && !$('m-comercio').dataset.tocado) seleccionarCategoriaSugerida(sugerirCategoria($('m-comercio').value));
  });
  $('m-categoria').addEventListener('change', () => { $('m-comercio').dataset.tocado = '1'; });
  $('guardar-manual').addEventListener('click', async () => {
    const btn = $('guardar-manual');
    if (btn.disabled) return;
    const monto = parsearMonto($('m-monto').value);
    if (!Number.isFinite(monto) || monto <= 0) return aviso('Ingresá un monto mayor a cero.');
    const categoria = $('m-categoria').value;
    if (!categoria) return aviso('Elegí una categoría (o activá alguna en Ajustes).');
    const datosMov = {
      tipo: $('m-tipo').value, monto, comercio: $('m-comercio').value.trim(),
      categoria, fecha: $('m-fecha').value || hoyISO(),
    };
    const sim = structuredClone(app.estado);
    const mov = agregarMovimiento(sim, datosMov);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede guardar: ese movimiento dejaría sin cubrir ${gs(exceso)} de dinero reservado. Revisá tu presupuesto o liberá reservas.`);
    btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      $('m-monto').value = ''; $('m-comercio').value = ''; delete $('m-comercio').dataset.tocado;
      cerrarAlta();
      mostrarVista('panel');
      aviso(detectarDuplicado(app.estado, mov) ? 'Guardado, pero coincide con un fijo auto-posteado: revisá si es duplicado.' : 'Guardado.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el movimiento.');
    } finally { btn.disabled = false; }
  });

  $('tabla-movimientos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-borrar]'); if (!b || b.disabled) return;
    const sim = structuredClone(app.estado);
    sim.movimientos = sim.movimientos.filter((m) => m.id !== b.dataset.borrar);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede borrar: dejaría sin cubrir ${gs(exceso)} de dinero reservado. Ajustá el presupuesto o liberá reservas primero.`);
    b.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      renderMovimientos(); aviso('Movimiento borrado.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo borrar el movimiento.');
    } finally { b.disabled = false; }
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
          ponerMonto($('t-total'), app.qrActual.total);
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
      ponerMonto($('t-total'), qr?.total ?? r.total ?? 0);
      $('t-notas').value = r.items?.length ? r.items.join('\n') : r.texto.slice(0, 600);
      elegirCategoriaSugerida('t-categoria', `${r.comercio || ''} ${r.items?.join(' ') || ''}`, 'gasto');
      actualizarCoherenciaTicket(r, qr);
      $('revision-ticket').classList.remove('oculto');
      const avisosLectura = [];
      if (r.total == null) avisosLectura.push('no se detectó el total');
      else if (!r.coherente && r.items?.length) avisosLectura.push('la suma de ítems no coincide con el total');
      $('ticket-estado').textContent = qr
        ? 'Lectura OCR + QR terminada. Revisá los datos antes de guardar.'
        : (avisosLectura.length
          ? `Lectura terminada; ${avisosLectura.join(' y ')}. Revisá los datos antes de guardar.`
          : 'Lectura terminada. Revisá los datos antes de guardar.');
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
    const btn = $('guardar-ticket');
    if (btn.disabled) return;
    const monto = parsearMonto($('t-total').value);
    if (!Number.isFinite(monto) || monto <= 0) return aviso('Confirmá el total antes de guardar.');
    const categoria = $('t-categoria').value;
    if (!categoria) return aviso('Elegí una categoría (o activá alguna en Ajustes).');
    const duda = $('ticket-coherencia').classList.contains('texto-warn');
    const datosMov = {
      tipo: 'gasto', monto, comercio: $('t-comercio').value.trim(),
      categoria, fecha: $('t-fecha').value || hoyISO(),
      notas: $('t-notas').value.trim(), origen: 'ticket', confianza: duda ? 'revisado' : 'confirmado',
    };
    const sim = structuredClone(app.estado);
    const mov = agregarMovimiento(sim, datosMov);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede guardar: ese gasto dejaría sin cubrir ${gs(exceso)} de dinero reservado. Revisá tu presupuesto o liberá reservas.`);
    btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      detenerEscanerQR();
      app.ocrActual = null; app.qrActual = null;
      $('revision-ticket').classList.add('oculto'); $('ticket-vista').classList.add('oculto');
      $('qr-crudo').classList.add('oculto'); $('ticket-cdc').classList.add('oculto');
      $('ticket-estado').textContent = ''; $('ticket-coherencia').textContent = '';
      cerrarAlta();
      mostrarVista('panel');
      aviso(detectarDuplicado(app.estado, mov) ? 'Gasto guardado, pero coincide con un fijo: revisá si es duplicado.' : 'Gasto guardado.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el gasto.');
    } finally { btn.disabled = false; }
  });

  /* Fijos */
  function abrirNuevoFijo() {
    $('f-id').value = ''; $('f-nombre').value = ''; $('f-monto').value = '';
    $('f-tipo').value = 'fijo'; $('f-frecuencia').value = 'mensual';
    $('f-dia').value = '5'; $('f-cada-dias').value = '30';
    $('f-comercio').value = ''; $('f-notas').value = '';
    $('f-autopost').checked = false; $('f-activo').checked = true;
    llenarCategoriasFijo();
    limpiarAvisoFijoExtra();
    resetCategoriaInline();
    $('titulo-fijo').textContent = 'Nuevo gasto fijo';
    sincronizarCamposFijo();
    $('panel-fijo').classList.remove('oculto');
    $('panel-fijo').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('nuevo-fijo').addEventListener('click', abrirNuevoFijo);
  $('cerrar-fijo').addEventListener('click', () => $('panel-fijo').classList.add('oculto'));
  $('f-frecuencia').addEventListener('change', sincronizarCamposFijo);
  $('f-tipo').addEventListener('change', () => llenarCategoriasFijo());
  $('f-toggle-categoria').addEventListener('click', () => {
    const fila = $('f-nueva-categoria-fila');
    const abrir = fila.classList.contains('oculto');
    fila.classList.toggle('oculto', !abrir);
    $('f-toggle-categoria').textContent = abrir ? 'Cancelar' : '＋ Nueva';
    if (abrir) {
      fila.scrollIntoView({ block: 'center', behavior: 'smooth' });
      $('f-nueva-categoria-nombre').focus({ preventScroll: true });
    } else $('f-nueva-categoria-nombre').value = '';
  });
  $('f-crear-categoria').addEventListener('click', crearCategoriaDesdeFijo);
  $('f-nueva-categoria-nombre').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); crearCategoriaDesdeFijo(); }
  });
  $('guardar-fijo').addEventListener('click', async () => {
    const btn = $('guardar-fijo');
    if (btn.disabled) return;
    const nombre = $('f-nombre').value.trim();
    const monto = parsearMonto($('f-monto').value);
    if (!nombre || !Number.isInteger(monto) || monto <= 0) return aviso('Completá nombre y costo del pago.');
    const frecuencia = $('f-frecuencia').value;
    const diaPago = Number($('f-dia').value);
    const cadaXdias = Math.round(Number($('f-cada-dias').value));
    if (!Number.isInteger(diaPago)) return aviso('Indicá un día de pago válido.');
    if (frecuencia === 'semanal' && (diaPago < 1 || diaPago > 7)) return aviso('Para frecuencia semanal, el día va de 1 (lunes) a 7 (domingo).');
    if (frecuencia === 'quincenal' && (diaPago < 1 || diaPago > 15)) return aviso('Para frecuencia quincenal, el primer día va de 1 a 15.');
    if (frecuencia === 'cada_x_dias') {
      if (diaPago < 1 || diaPago > 31) return aviso('El día de inicio debe estar entre 1 y 31.');
      if (!Number.isInteger(cadaXdias) || cadaXdias < 1 || cadaXdias > 365) return aviso('Indicá cada cuántos días se repite (1 a 365).');
    } else if (!(diaPago === -1 || (diaPago >= 1 && diaPago <= 31))) {
      return aviso('El día de pago debe estar entre 1 y 31 (o -1 para el último día).');
    }
    const categoria = $('f-categoria').value;
    if (!categoria) return aviso('Elegí una categoría (o creá una nueva).');
    const avisoDias = Number($('f-aviso').value);
    if (!Number.isInteger(avisoDias) || avisoDias < -1 || avisoDias > 365) {
      return aviso('Elegí un recordatorio de pago válido.');
    }
    const id = $('f-id').value || uuid();
    const existente = app.estado.recurrentes.find((r) => r.id === id);
    const datos = {
      id, nombre, tipo: $('f-tipo').value, monto: Math.round(monto), categoria,
      comercio: $('f-comercio').value.trim(), frecuencia,
      diaPago, avisoDias, autoPost: $('f-autopost').checked,
      activo: $('f-activo').checked, notas: $('f-notas').value.trim(),
      creadoEn: existente?.creadoEn || hoyISO(),
    };
    if (frecuencia === 'cada_x_dias') datos.cadaXdias = cadaXdias;
    const sim = structuredClone(app.estado);
    const idx = sim.recurrentes.findIndex((r) => r.id === id);
    if (idx >= 0) sim.recurrentes[idx] = datos; else sim.recurrentes.push(datos);
    const exceso = excesoReserva(sim);
    if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede guardar: este fijo dejaría sin cubrir ${gs(exceso)} de dinero reservado. Revisá tu presupuesto o liberá reservas.`);
    btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      $('panel-fijo').classList.add('oculto');
      renderFijos();
      aviso('Fijo guardado.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el fijo.');
    } finally { btn.disabled = false; }
  });
  $('lista-recurrentes').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const id = b.dataset.pagar || b.dataset.editar || b.dataset.pausar || b.dataset.borrarfijo;
    const r = app.estado.recurrentes.find((x) => x.id === id);
    if (!r) return;
    if (b.dataset.editar) {
      $('f-id').value = r.id; $('f-nombre').value = r.nombre; ponerMonto($('f-monto'), r.monto);
      $('f-tipo').value = r.tipo; $('f-frecuencia').value = r.frecuencia; $('f-dia').value = r.diaPago;
      $('f-cada-dias').value = r.cadaXdias || 30;
      $('f-comercio').value = r.comercio || '';
      llenarCategoriasFijo(r.categoria || 'Otro');
      seleccionarAvisoFijo(r.avisoDias ?? 1);
      resetCategoriaInline();
      $('f-notas').value = r.notas || ''; $('f-autopost').checked = !!r.autoPost; $('f-activo').checked = !!r.activo;
      $('titulo-fijo').textContent = 'Editar gasto fijo';
      sincronizarCamposFijo();
      $('panel-fijo').classList.remove('oculto');
      $('panel-fijo').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (b.dataset.borrarfijo) {
      if (!(await confirmar({ titulo: 'Borrar gasto fijo', mensaje: `¿Borrar "${r.nombre}"? Los movimientos ya registrados se conservan.`, textoOk: 'Borrar', peligro: true }))) return;
    }
    b.disabled = true;
    try {
      if (b.dataset.pagar) {
        const sim = structuredClone(app.estado);
        agregarMovimiento(sim, { tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto', monto: r.monto,
          comercio: r.comercio || r.nombre, categoria: r.categoria, origen: 'recurrente', recurrenteId: r.id,
          notas: `Pago confirmado de ${r.nombre}` });
        const exceso = excesoReserva(sim);
        if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede confirmar este pago: dejaría sin cubrir ${gs(exceso)} de dinero reservado. Revisá tu presupuesto o liberá reservas.`);
        await guardar(sim);
        app.estado = sim;
        renderFijos(); aviso('Pago confirmado y agregado a movimientos.');
      } else if (b.dataset.pausar) {
        const sim = structuredClone(app.estado);
        const sr = sim.recurrentes.find((x) => x.id === r.id);
        sr.activo = !sr.activo;
        const exceso = excesoReserva(sim);
        if (reservaTotal(sim) > 0 && exceso > 0) return aviso(`No se puede activar este fijo: dejaría sin cubrir ${gs(exceso)} de dinero reservado. Revisá tu presupuesto o liberá reservas.`);
        await guardar(sim);
        app.estado = sim;
        renderFijos(); aviso(sr.activo ? 'Fijo activado.' : 'Fijo pausado sin borrar historial.');
      } else if (b.dataset.borrarfijo) {
        const sim = structuredClone(app.estado);
        sim.recurrentes = sim.recurrentes.filter((x) => x.id !== r.id);
        await guardar(sim);
        app.estado = sim;
        renderFijos(); aviso('Fijo borrado.');
      }
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el cambio.');
    } finally { if (b.isConnected) b.disabled = false; }
  });
  $('activar-avisos').addEventListener('click', async () => {
    const btn = $('activar-avisos');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = await solicitarYProbarRecordatorios(app.estado);
      if (!r.ok) {
        if (r.motivo === 'sin-soporte') aviso('Este navegador no admite avisos locales.');
        else if (r.motivo === 'denegado') aviso('Avisos no habilitados. Podés permitirlos desde la configuración del navegador.');
        else aviso('No se pudieron activar los recordatorios.');
      } else {
        aviso(r.pendientes.length
          ? 'Recordatorios activados. Te avisamos cuando se acerquen los vencimientos.'
          : 'Recordatorios activados.');
      }
    } catch (err) {
      console.error(err);
      aviso('No se pudieron activar los recordatorios.');
    } finally {
      actualizarBotonAvisos();
    }
  });

  /* Presupuesto */
  $('presupuesto-ir-fijos').addEventListener('click', () => mostrarVista('fijos'));
  $('presupuesto-ir-fijos-nuevo').addEventListener('click', () => {
    mostrarVista('fijos');
    abrirNuevoFijo();
  });
  $('presupuesto-ir-categorias').addEventListener('click', () => {
    mostrarVista('ajustes');
    setTimeout(() => {
      const card = $('card-categorias');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  });
  async function alternarPresupuestoActivo(activo, btn) {
    if (btn?.disabled) return;
    const sim = structuredClone(app.estado);
    sim.settings.presupuestoActivo = activo;
    if (!activo) {
      const excesoAntes = reservaTotal(app.estado) > 0 ? excesoReserva(app.estado) : 0;
      const excesoDespues = reservaTotal(sim) > 0 ? excesoReserva(sim) : 0;
      if (excesoDespues > excesoAntes) {
        return aviso(`No se puede desactivar el presupuesto: quedarían ${gs(excesoDespues)} de reservas sin cubrir.`);
      }
    }
    if (btn) btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      renderPresupuesto();
      actualizarAvisoReservas(app.estado);
      aviso(activo ? 'Presupuesto activado.' : 'Presupuesto desactivado. Anotá gastos sin techo.');
    } catch (err) {
      console.error(err);
      aviso(activo ? 'No se pudo activar el presupuesto.' : 'No se pudo desactivar el presupuesto.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  $('desactivar-presupuesto').addEventListener('click', (e) => alternarPresupuestoActivo(false, e.currentTarget));
  $('activar-presupuesto').addEventListener('click', (e) => alternarPresupuestoActivo(true, e.currentTarget));
  $('presupuesto-total').addEventListener('change', async (e) => {
    const nuevo = Math.max(0, parsearMonto(e.target.value));
    const sim = structuredClone(app.estado);
    sim.settings.presupuesto = nuevo;
    const excesoAntes = reservaTotal(app.estado) > 0 ? excesoReserva(app.estado) : 0;
    const excesoDespues = reservaTotal(sim) > 0 ? excesoReserva(sim) : 0;
    if (excesoDespues > excesoAntes) {
      ponerMonto(e.target, app.estado.settings.presupuesto || 0);
      return aviso(`No se puede aplicar ese presupuesto: quedarían ${gs(excesoDespues)} de reservas sin cubrir. Subí el presupuesto o liberá/convertí reservas.`);
    }
    try {
      await guardar(sim);
      app.estado = sim;
      ponerMonto(e.target, nuevo);
      renderPresupuesto();
      if (excesoDespues > 0) aviso(`Presupuesto actualizado. Todavía faltan ${gs(excesoDespues)} para cubrir las reservas.`);
      else aviso('Presupuesto actualizado.');
    } catch (err) {
      console.error(err);
      ponerMonto(e.target, app.estado.settings.presupuesto || 0);
      aviso('No se pudo guardar el presupuesto.');
    }
  });
  $('crear-presupuesto').addEventListener('click', async () => {
    const btn = $('crear-presupuesto');
    if (btn.disabled) return;
    const categoria = $('presupuesto-nueva-categoria').value;
    const monto = parsearMonto($('presupuesto-nuevo-monto').value);
    if (!categoria) return aviso('Elegí una categoría de gasto.');
    if (!Number.isInteger(monto) || monto <= 0) return aviso('Ingresá un límite mensual mayor a cero.');
    const sim = structuredClone(app.estado);
    sim.settings.presupuestosCategoria ||= {};
    sim.settings.presupuestosCategoria[categoria] = Math.round(monto);
    btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      ponerMonto($('presupuesto-nuevo-monto'), 0);
      renderPresupuesto();
      aviso(`Presupuesto de ${categoria} creado.`);
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el presupuesto por categoría.');
    } finally {
      btn.disabled = !$('presupuesto-nueva-categoria').value;
    }
  });
  $('lista-presupuestos').addEventListener('change', async (e) => {
    const inp = e.target.closest('[data-presupuesto-monto]');
    if (!inp || inp.disabled) return;
    const categoria = inp.dataset.presupuestoMonto;
    if (!categoria) return;
    const monto = parsearMonto(inp.value);
    if (!Number.isInteger(monto) || monto <= 0) {
      renderPresupuesto();
      return aviso('El límite debe ser mayor a cero. Usá Quitar si no querés presupuesto para esa categoría.');
    }
    const sim = structuredClone(app.estado);
    sim.settings.presupuestosCategoria ||= {};
    if (Math.round(Number(sim.settings.presupuestosCategoria[categoria] || 0)) === Math.round(monto)) {
      ponerMonto(inp, monto);
      return;
    }
    sim.settings.presupuestosCategoria[categoria] = Math.round(monto);
    inp.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      renderPresupuesto();
      aviso(`Límite de ${categoria} actualizado.`);
    } catch (err) {
      console.error(err);
      renderPresupuesto();
      aviso('No se pudo guardar el presupuesto por categoría.');
    } finally {
      if (inp.isConnected) inp.disabled = false;
    }
  });
  $('lista-presupuestos').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-presupuesto-quitar]');
    if (!btn || btn.disabled) return;
    const categoria = btn.dataset.presupuestoQuitar;
    if (!categoria) return;
    if (!(await confirmar({ titulo: 'Quitar presupuesto', mensaje: `¿Quitar el presupuesto de "${categoria}"?`, textoOk: 'Quitar', peligro: true }))) return;
    const sim = structuredClone(app.estado);
    if (sim.settings.presupuestosCategoria) delete sim.settings.presupuestosCategoria[categoria];
    btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      renderPresupuesto();
      aviso('Presupuesto quitado.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo quitar el presupuesto.');
    } finally {
      if (btn.isConnected) btn.disabled = false;
    }
  });

  /* Ajustes */
  const guardarNombreApp = debounce(async () => {
    try { await guardar(); } catch (err) { console.error(err); }
  }, 400);
  $('aj-nombre').addEventListener('input', (e) => {
    app.estado.settings.nombre = e.target.value.slice(0, 28);
    aplicarApariencia(app.estado);
    guardarNombreApp();
  });
  $('aj-nombre').addEventListener('change', async (e) => {
    app.estado.settings.nombre = e.target.value.trim().slice(0, 28) || 'Mis gastos';
    e.target.value = app.estado.settings.nombre;
    aplicarApariencia(app.estado);
    try { await guardar(); } catch (err) { console.error(err); }
  });
  $('aj-usuario').addEventListener('change', async (e) => {
    const usuario = e.target.value.trim().slice(0, 28);
    e.target.value = usuario;
    const sim = structuredClone(app.estado);
    sim.settings.usuario = usuario;
    try {
      await guardar(sim);
      app.estado = sim;
      aviso(usuario ? `Listo, te vamos a llamar ${usuario}.` : 'Nombre quitado.');
    } catch (err) {
      console.error(err);
      aviso('No se pudo guardar el nombre.');
    } finally { sincronizarAjustes(); }
  });
  $('aj-ingreso').addEventListener('change', async (e) => {
    const ingreso = Math.max(0, parsearMonto(e.target.value));
    ponerMonto(e.target, ingreso);
    const sim = structuredClone(app.estado);
    sim.settings.ingresoMensual = ingreso;
    const excesoAntes = reservaTotal(app.estado) > 0 ? excesoReserva(app.estado) : 0;
    const excesoDespues = reservaTotal(sim) > 0 ? excesoReserva(sim) : 0;
    if (excesoDespues > excesoAntes) {
      ponerMonto(e.target, app.estado.settings.ingresoMensual || 0);
      return aviso(`No se puede aplicar ese ingreso: quedarían ${gs(excesoDespues)} de reservas sin cubrir.`);
    }
    try {
      await guardar(sim);
      app.estado = sim;
      ponerMonto(e.target, ingreso);
      aviso('Ingreso mensual actualizado.');
    } catch (err) {
      console.error(err);
      ponerMonto(e.target, app.estado.settings.ingresoMensual || 0);
      aviso('No se pudo guardar el ingreso.');
    }
  });
  $('cerrar-primeros-pasos').addEventListener('click', async () => {
    const sim = structuredClone(app.estado);
    sim.settings.guiaCerrada = true;
    try {
      await guardar(sim);
      app.estado = sim;
      renderPanel();
    } catch (err) {
      console.error(err);
      aviso('No se pudo cerrar la guía.');
    }
  });
  $('guia-crear-fijo').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (btn.disabled) return;
    const sim = structuredClone(app.estado);
    sim.settings.guiaCerrada = true;
    btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      mostrarVista('fijos');
      abrirNuevoFijo();
    } catch (err) {
      console.error(err);
      aviso('No se pudo abrir el formulario de gasto fijo.');
    } finally {
      btn.disabled = false;
    }
  });
  $('btn-guia-inicial').addEventListener('click', () => {
    mostrarOnboarding((resultado) => {
      aplicarApariencia(app.estado);
      sincronizarAjustes();
      if (resultado?.accion === 'fijo') {
        mostrarVista('fijos');
        abrirNuevoFijo();
      } else {
        mostrarVista(app.vistaActual);
      }
    });
  });
  document.querySelectorAll('#opciones-modo button').forEach((b) => b.addEventListener('click', async () => {
    app.estado.settings.modo = b.dataset.modo; aplicarApariencia(app.estado);
    try { await guardar(); } catch (err) { console.error(err); }
  }));
  pintarPaletas();
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.addEventListener('click', async () => {
    app.estado.settings.paleta = b.dataset.paleta; aplicarApariencia(app.estado);
    try { await guardar(); } catch (err) { console.error(err); }
  }));
  const guardarAcento = debounce(async () => {
    try { await guardar(); } catch (err) { console.error(err); }
  }, 400);
  $('aj-acento').addEventListener('input', (e) => {
    app.estado.settings.acento = e.target.value;
    aplicarApariencia(app.estado);
    guardarAcento();
  });
  $('aj-acento').addEventListener('change', async () => {
    try { await guardar(); } catch (err) { console.error(err); }
  });
  $('aj-icono').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    app.estado.settings.icono = await reducirImagen(archivo, 128); aplicarApariencia(app.estado);
    try { await guardar(); } catch (err) { console.error(err); }
    e.target.value = '';
  });
  $('quitar-icono').addEventListener('click', async () => {
    app.estado.settings.icono = null; aplicarApariencia(app.estado);
    try { await guardar(); } catch (err) { console.error(err); }
  });
  $('cat-nueva').addEventListener('click', async () => {
    const btn = $('cat-nueva');
    if (btn.disabled) return;
    const nombre = String($('cat-nuevo-nombre').value || '').trim();
    const tipo = $('cat-nuevo-tipo').value;
    if (!nombre) return aviso('Ingresá un nombre.');
    const sim = structuredClone(app.estado);
    const cat = crearCategoria(sim, nombre, tipo);
    if (!cat) return aviso('Ya existe una categoría con ese nombre o no se pudo crear.');
    btn.disabled = true;
    try {
      await guardar(sim);
      app.estado = sim;
      renderizarCategoriasAdmin(); sincronizarAjustes(); llenarCategorias();
      aviso(`Categoría "${cat.nombre}" creada.`);
      $('cat-nuevo-nombre').value = '';
    } catch (err) {
      console.error(err);
      aviso('No se pudo crear la categoría.');
    } finally { btn.disabled = false; }
  });

  $('activar-clave').addEventListener('click', async () => {
    const btn = $('activar-clave');
    if (btn.disabled) return;
    const pass = $('aj-clave').value;
    if (pass.length < 4) return aviso('Usá al menos 4 caracteres.');
    btn.disabled = true;
    const prevEstado = app.estado;
    const prevClave = app.claveActiva;
    const prevSalt = app.saltActivo;
    try {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const clave = await derivarClave(pass, salt);
      const nuevo = structuredClone(prevEstado);
      nuevo.settings.pin = { activo: true };
      app.estado = nuevo;
      app.claveActiva = clave;
      app.saltActivo = Array.from(salt);
      await guardar();
      $('aj-clave').value = '';
      aviso('Contraseña activa. Tus datos quedaron cifrados en este dispositivo.');
    } catch (err) {
      console.error(err);
      app.estado = prevEstado;
      app.claveActiva = prevClave;
      app.saltActivo = prevSalt;
      aviso('No se pudo activar la contraseña. Intentá de nuevo.');
    } finally { btn.disabled = false; }
  });
  $('desactivar-clave').addEventListener('click', async () => {
    const btn = $('desactivar-clave');
    if (btn.disabled) return;
    if (!app.estado.settings.pin && !app.claveActiva) return aviso('La contraseña no está activa.');
    if (!app.claveActiva || !app.saltActivo) return aviso('Primero desbloqueá la app con tu contraseña.');
    const pass = await promptModal({
      titulo: 'Contraseña actual',
      mensaje: 'Ingresá tu contraseña actual para desactivar el cifrado:',
      tipo: 'password',
      textoOk: 'Continuar',
    });
    if (pass == null) return;
    btn.disabled = true;
    const prevEstado = app.estado;
    const prevClave = app.claveActiva;
    const prevSalt = app.saltActivo;
    try {
      const clave = await derivarClave(pass, new Uint8Array(app.saltActivo));
      const registro = await leerRegistro();
      let datos = null;
      try { datos = await deserializar(registro, clave); } catch { datos = null; }
      if (!datos) return aviso('Contraseña incorrecta. El cifrado sigue activo.');
      if (!(await confirmar({ titulo: 'Desactivar contraseña', mensaje: '¿Desactivar la contraseña? Los datos se guardarán sin cifrar en este dispositivo.', textoOk: 'Desactivar', peligro: true }))) return;
      const nuevo = structuredClone(app.estado);
      nuevo.settings.pin = null;
      app.estado = nuevo;
      app.claveActiva = null;
      app.saltActivo = null;
      await guardar();
      aviso('Contraseña desactivada.');
    } catch (err) {
      console.error(err);
      app.estado = prevEstado;
      app.claveActiva = prevClave;
      app.saltActivo = prevSalt;
      aviso('No se pudo desactivar la contraseña. Intentá de nuevo.');
    } finally { btn.disabled = false; }
  });
  $('form-desbloqueo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await desbloquear($('pin-entrada').value);
      $('bloqueo').classList.add('oculto');
      $('pin-entrada').value = ''; $('pin-error').classList.add('oculto');
      alTerminarDesbloqueo();
    } catch {
      app.claveActiva = null;
      $('pin-error').classList.remove('oculto');
    } finally { btn.disabled = false; }
  });

  $('apoyo-compartir').addEventListener('click', () => {
    compartirApp(app.estado).catch((err) => {
      console.error(err);
      aviso('No se pudo compartir el enlace.');
    });
  });
  $('apoyo-agradecer').addEventListener('click', () => agradecerApoyo());
  $('exportar-json').addEventListener('click', exportarJSON);
  $('exportar-csv').addEventListener('click', exportarCSV);
  $('importar-disparar').addEventListener('click', () => $('importar-archivo').click());
  $('importar-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0]; if (!archivo) return;
    try {
      const datos = JSON.parse(await archivo.text());
      if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw new Error('Formato inválido');
      const sim = structuredClone(app.estado);
      const vistos = new Set(sim.movimientos.map((m) => m.id));
      let agregados = 0;
      let invalidos = 0;
      (Array.isArray(datos.movimientos) ? datos.movimientos : []).forEach((raw) => {
        const m = validarMovimientoImportado(raw);
        if (!m) { invalidos++; return; }
        if (vistos.has(m.id)) return;
        sim.movimientos.push(m); vistos.add(m.id); agregados++;
      });
      const rvistos = new Set(sim.recurrentes.map((r) => r.id));
      let recAgregados = 0;
      let recInvalidos = 0;
      (Array.isArray(datos.recurrentes) ? datos.recurrentes : []).forEach((raw) => {
        const r = validarRecurrenteImportado(raw);
        if (!r) { recInvalidos++; return; }
        if (rvistos.has(r.id)) return;
        sim.recurrentes.push(r); rvistos.add(r.id); recAgregados++;
      });
      if (Array.isArray(datos.categorias) && datos.categorias.length) {
        sim.categorias = fusionarCategorias(sim.categorias, datos.categorias);
      }
      const fusion = fusionarAhorros(sim, datos);
      const candidato = fusion.estado;
      const huerfanas = fusion.huerfanas.length;
      const rotas = fusion.transferenciasRotas.length;
      const exceso = excesoReserva(candidato);
      await guardar(candidato);
      app.estado = candidato;
      llenarCategorias();
      mostrarVista(app.vistaActual);
      let msg = `Importados ${agregados} movimientos nuevos.`;
      if (recAgregados) msg += ` ${recAgregados} fijo(s) nuevo(s).`;
      if (invalidos + recInvalidos) msg += ` ${invalidos + recInvalidos} registro(s) inválido(s) ignorado(s).`;
      if (huerfanas) msg += ` ${huerfanas} operación(es) de ahorro huérfanas no se incorporaron.`;
      if (rotas) msg += ` ${rotas} transferencia(s) inconsistente(s) no se incorporaron.`;
      if (fusion.invalidosAhorro) msg += ` ${fusion.invalidosAhorro} registro(s) de ahorro inválido(s) ignorado(s).`;
      if (reservaTotal(candidato) > 0 && exceso > 0) msg += ` Atención: hay ${gs(exceso)} de reservas sin cubrir (inconsistencia a resolver).`;
      aviso(msg);
    } catch (err) {
      console.error(err);
      aviso('El archivo no es una copia válida.');
    }
    e.target.value = '';
  });
  $('borrar-todo').addEventListener('click', async () => {
    if (app.dbLecturaFallida) return aviso('No se pueden borrar los datos: falló la lectura inicial. Recargá la página.');
    if (!(await confirmar({ titulo: 'Borrar todos los datos', mensaje: '¿Borrar todos los movimientos, fijos y ajustes de este dispositivo? No se puede deshacer.', textoOk: 'Borrar todo', peligro: true }))) return;
    const btn = $('borrar-todo');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      app.estado = estadoInicial(); app.claveActiva = null; app.saltActivo = null;
      app.metaSeleccionada = null; app.mostrarResolver = null;
      await escribirRegistro(null);
      aplicarApariencia(app.estado);
      actualizarAvisoReservas(app.estado);
      ['panel-alta', 'panel-fijo', 'panel-meta', 'panel-detalle-meta', 'revision-ticket'].forEach((id) => $(id)?.classList.add('oculto'));
      if (!document.querySelector('.modal-fondo:not(.oculto)')) document.documentElement.classList.remove('con-modal');
      llenarCategorias(); sincronizarAjustes(); mostrarVista('panel'); aviso('Datos borrados.');
    } catch (err) {
      console.error(err);
      aviso('No se pudieron borrar los datos.');
    } finally { btn.disabled = false; }
  });
  enlazarCategoriasAdmin();
  enlazarAhorros();
  actualizarBotonAvisos();

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (app.estado.settings.modo === 'sistema') aplicarApariencia(app.estado);
  });
}
