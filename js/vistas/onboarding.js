import { $, esc, aviso, parsearMonto, ponerMonto, gs } from '../ui.js';
import { app, guardar } from '../estado.js';
import { ICONO_SVG } from '../apariencia.js';

let paso = 0;
let alTerminar = null;
let inicializado = false;
let presupuestoTocado = false;
let accionAlCerrar = null;

function pintarPaso() {
  document.querySelectorAll('#onboarding .onboarding-paso').forEach((el) => {
    el.classList.toggle('oculto', Number(el.dataset.onbPaso) !== paso);
  });
  document.querySelectorAll('#onboarding .onb-punto').forEach((el, i) => el.classList.toggle('activo', i === paso));
  const atras = $('onb-atras');
  if (atras) atras.classList.toggle('oculto', paso === 0);
  const siguiente = $('onb-siguiente');
  if (siguiente) siguiente.textContent = paso === 0 ? 'Empezar' : (paso === 3 ? 'Listo' : 'Continuar');
}

function actualizarSugerencia() {
  const ingreso = parsearMonto($('onb-ingreso').value);
  const sugerido = ingreso > 0 ? Math.round((ingreso * 0.8) / 1000) * 1000 : 0;
  const activo = $('onb-presupuesto-activo')?.checked !== false;
  $('onb-presupuesto-campo')?.classList.toggle('oculto', !activo);
  if (activo && !presupuestoTocado) ponerMonto($('onb-presupuesto'), sugerido);
  $('onb-presupuesto-ayuda').textContent = ingreso > 0
    ? `Sugerencia: 80 % de tu ingreso = ${gs(sugerido)}. Podés cambiarlo.`
    : 'Si cargás tu ingreso, te proponemos destinar el 80 % a gastos.';
}

function cargarCampos() {
  const s = app.estado.settings || {};
  $('onb-nombre').value = s.usuario || '';
  ponerMonto($('onb-ingreso'), s.ingresoMensual || 0);
  ponerMonto($('onb-presupuesto'), s.presupuesto || 0);
  if ($('onb-presupuesto-activo')) $('onb-presupuesto-activo').checked = s.presupuestoActivo !== false;
  presupuestoTocado = Number(s.presupuesto || 0) > 0;
  actualizarSugerencia();
  const icono = $('onb-icono');
  if (icono) icono.innerHTML = s.icono ? `<img src="${esc(s.icono)}" alt="Ícono de la app" />` : ICONO_SVG;
}

async function cerrar(omitir) {
  const btn = $('onb-siguiente');
  if (btn.disabled) return;
  const s = structuredClone(app.estado);
  if (!omitir) {
    s.settings.usuario = $('onb-nombre').value.trim().slice(0, 28);
    s.settings.ingresoMensual = Math.max(0, parsearMonto($('onb-ingreso').value));
    s.settings.presupuesto = Math.max(0, parsearMonto($('onb-presupuesto').value));
    s.settings.presupuestoActivo = $('onb-presupuesto-activo')?.checked !== false;
  }
  s.settings.onboarding = true;
  btn.disabled = true;
  $('onb-omitir').disabled = true;
  $('onb-atras').disabled = true;
  try {
    await guardar(s);
    app.estado = s;
  } catch (err) {
    console.error(err);
    return aviso('No se pudo guardar. Probá de nuevo.');
  } finally {
    btn.disabled = false;
    $('onb-omitir').disabled = false;
    $('onb-atras').disabled = false;
  }
  $('onboarding').classList.add('oculto');
  document.body.classList.remove('con-onboarding');
  const cb = alTerminar;
  const accion = accionAlCerrar;
  alTerminar = null;
  accionAlCerrar = null;
  if (cb) cb({ omitido: omitir, accion });
  if (!omitir && accion !== 'fijo') aviso('¡Listo! Ya podés empezar.');
}

function inicializar() {
  if (inicializado) return;
  inicializado = true;
  $('onb-siguiente').addEventListener('click', () => {
    if (paso < 3) {
      paso += 1;
      pintarPaso();
      if (paso === 1) $('onb-nombre').focus();
      return;
    }
    cerrar(false);
  });
  $('onb-atras').addEventListener('click', () => {
    if (paso > 0) { paso -= 1; pintarPaso(); }
  });
  $('onb-omitir').addEventListener('click', () => cerrar(true));
  $('onb-ingreso').addEventListener('input', actualizarSugerencia);
  $('onb-presupuesto-activo').addEventListener('change', () => {
    if ($('onb-presupuesto-activo').checked) presupuestoTocado = false;
    actualizarSugerencia();
  });
  $('onb-presupuesto').addEventListener('input', () => { presupuestoTocado = true; });
  $('onb-crear-fijo').addEventListener('click', () => {
    accionAlCerrar = 'fijo';
    cerrar(false);
  });
  $('onb-nombre').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (paso === 1) $('onb-siguiente').click(); }
  });
}

export function mostrarOnboarding(cb) {
  if (!$('onboarding')) return;
  inicializar();
  alTerminar = typeof cb === 'function' ? cb : null;
  accionAlCerrar = null;
  paso = 0;
  cargarCampos();
  pintarPaso();
  $('onboarding').classList.remove('oculto');
  document.body.classList.add('con-onboarding');
}
