import { $, esc } from './ui.js';
import { PALETAS } from './calculos.js';

export const ICONO_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M4 7h12"/><path d="M4 12h8"/><path d="M4 17h16"/><path d="M17 8l3 3 3-3" transform="translate(-4 0)"/></svg>`;

function hexRgb(hex) {
  const c = String(hex || '#0E8A47').replace('#', '');
  return c.length === 6 ? [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)) : [14, 138, 71];
}
function rgbHex(rgb) { return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function mezclar(a, b, t) {
  const x = hexRgb(a), y = hexRgb(b);
  return rgbHex(x.map((v, i) => v * (1 - t) + y[i] * t));
}

export function pintarPaletas() {
  $('opciones-paleta').innerHTML = Object.entries(PALETAS).map(([p, color]) => `
    <button class="paleta ${p === 'personalizada' ? 'paleta-personalizada' : ''}" data-paleta="${p}" type="button" title="${esc(p)}" aria-label="Paleta ${esc(p)}">
      ${color ? `<span style="background:${color}"></span>` : '<span class="paleta-mezcla"><i style="background:#3B6D11"></i><i style="background:#A32D2D"></i><i style="background:#854F0B"></i><i style="background:#5F5F5F"></i></span>'}
    </button>`).join('');
}

export function aplicarApariencia(estado) {
  const s = estado.settings;
  const modo = s.modo === 'sistema' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro') : s.modo;
  document.documentElement.dataset.modo = modo;
  const brand = s.paleta === 'personalizada' ? (s.acento || '#0E8A47') : (PALETAS[s.paleta] || PALETAS.quixotic);
  const fondo = modo === 'oscuro' ? '#191919' : '#FFFFFF';
  const root = document.documentElement.style;
  root.setProperty('--brand', brand);
  root.setProperty('--brand-hover', mezclar(brand, modo === 'oscuro' ? '#FFFFFF' : '#000000', 0.15));
  root.setProperty('--brand-dark', modo === 'oscuro' ? mezclar(brand, '#FFFFFF', 0.55) : mezclar(brand, '#000000', 0.25));
  root.setProperty('--brand-soft', mezclar(brand, fondo, modo === 'oscuro' ? 0.8 : 0.88));
  root.setProperty('--brand-soft-2', mezclar(brand, fondo, modo === 'oscuro' ? 0.55 : 0.72));
  root.setProperty('--sobre-brand', '#FFFFFF');
  $('theme-color').setAttribute('content', brand);

  document.title = s.nombre || 'Mis gastos';
  $('nombre-app').textContent = s.nombre || 'Mis gastos';
  $('bloqueo-titulo').textContent = s.nombre || 'Mis gastos';
  $('fecha-hoy').textContent = new Intl.DateTimeFormat('es-PY', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  const iconoHtml = s.icono ? `<img src="${esc(s.icono)}" alt="Ícono de la app" />` : ICONO_SVG;
  $('icono-app').innerHTML = iconoHtml;
  $('vista-icono').innerHTML = iconoHtml;
  $('bloqueo-icono').innerHTML = iconoHtml;
  if ($('onb-icono')) $('onb-icono').innerHTML = iconoHtml;
  $('alternar-modo').innerHTML = modo === 'oscuro'
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`;
  document.querySelectorAll('#opciones-modo button').forEach((b) => b.classList.toggle('activa', b.dataset.modo === s.modo));
  document.querySelectorAll('#opciones-paleta .paleta').forEach((b) => b.classList.toggle('activa', b.dataset.paleta === s.paleta));
  $('campo-acento').classList.toggle('oculto', s.paleta !== 'personalizada');
  $('aj-acento').value = s.acento || '#0E8A47';
}
