import { $, esc, pintarIconos } from './ui.js';
import { PALETAS, NOMBRES_PALETA } from './calculos.js';
import { icono } from './iconos.js';

export const ICONO_SVG = icono('ahorros');

const ACENTO_DEFECTO = '#e85d04';

function hexRgb(hex) {
  const c = String(hex || ACENTO_DEFECTO).replace('#', '');
  return c.length === 6 ? [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)) : [232, 93, 4];
}
function rgbHex(rgb) { return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function mezclar(a, b, t) {
  const x = hexRgb(a), y = hexRgb(b);
  return rgbHex(x.map((v, i) => v * (1 - t) + y[i] * t));
}

export function pintarPaletas() {
  const cont = $('opciones-paleta');
  if (!cont) return;
  cont.innerHTML = Object.entries(PALETAS).map(([p, color]) => {
    const nombre = NOMBRES_PALETA[p] || p;
    return `
    <button class="paleta ${p === 'personalizada' ? 'paleta-personalizada' : ''}" data-paleta="${p}" type="button" title="${esc(nombre)}" aria-label="Paleta ${esc(nombre)}">
      ${color
        ? `<span class="paleta-color" style="background:${color}"></span>`
        : '<span class="paleta-color paleta-mezcla"><i style="background:#e85d04"></i><i style="background:#f0a500"></i><i style="background:#237a3b"></i><i style="background:#bd2f25"></i></span>'}
      <span class="paleta-nombre">${esc(nombre)}</span>
    </button>`;
  }).join('');
}

export function aplicarApariencia(estado) {
  const s = estado.settings;
  const modo = s.modo === 'sistema' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro') : s.modo;
  const oscuro = modo === 'oscuro';
  document.documentElement.dataset.modo = modo;

  const base = s.paleta === 'personalizada' ? (s.acento || ACENTO_DEFECTO) : (PALETAS[s.paleta] || PALETAS.quixotic);
  // En modo oscuro aclaramos el acento elegido para que contraste sobre la superficie cálida oscura.
  const brand = oscuro ? mezclar(base, '#fff3d6', 0.34) : base;
  const superficie = oscuro ? '#342318' : '#fff8e4';
  const root = document.documentElement.style;
  root.setProperty('--brand', brand);
  root.setProperty('--brand-hover', oscuro ? mezclar(brand, '#ffffff', 0.18) : mezclar(brand, '#000000', 0.1));
  root.setProperty('--brand-dark', oscuro ? mezclar(brand, '#ffffff', 0.55) : mezclar(brand, '#000000', 0.3));
  root.setProperty('--brand-soft', mezclar(brand, superficie, oscuro ? 0.68 : 0.82));
  root.setProperty('--brand-soft-2', mezclar(brand, superficie, oscuro ? 0.48 : 0.62));
  root.setProperty('--sobre-brand', oscuro ? '#2a1608' : '#fff8e7');
  $('theme-color')?.setAttribute('content', oscuro ? '#20150f' : brand);

  document.title = s.nombre || 'Mis gastos';
  $('nombre-app').textContent = s.nombre || 'Mis gastos';
  $('bloqueo-titulo').textContent = s.nombre || 'Mis gastos';
  $('fecha-hoy').textContent = new Intl.DateTimeFormat('es-PY', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const iconoHtml = s.icono ? `<img src="${esc(s.icono)}" alt="Ícono de la app" />` : ICONO_SVG;
  $('icono-app').innerHTML = iconoHtml;
  $('vista-icono').innerHTML = iconoHtml;
  $('bloqueo-icono').innerHTML = iconoHtml;
  if ($('onb-icono')) $('onb-icono').innerHTML = iconoHtml;
  const btnModo = $('alternar-modo');
  if (btnModo) {
    btnModo.innerHTML = icono(oscuro ? 'sol' : 'luna');
    btnModo.setAttribute('aria-label', oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
  }
  document.querySelectorAll('#opciones-modo button').forEach((b) => b.classList.toggle('activa', b.dataset.modo === s.modo));
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.classList.toggle('activa', b.dataset.paleta === s.paleta));
  $('campo-acento').classList.toggle('oculto', s.paleta !== 'personalizada');
  $('aj-acento').value = s.acento || ACENTO_DEFECTO;
  pintarIconos();
}
