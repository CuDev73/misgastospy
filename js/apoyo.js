import { $, esc, aviso } from './ui.js';

/**
 * Configuración de la sección «Apoyá el proyecto».
 *
 * Para habilitar la colaboración económica, cargá tus datos reales en `medios`.
 * Ejemplos:
 *   { titulo: 'Transferencia o billetera virtual', dato: 'TU.ALIAS', nota: 'Bancos y billeteras de Paraguay' }
 *   { titulo: 'Invitame un café', texto: 'Abrir Ko-fi', url: 'https://ko-fi.com/tu-usuario', nota: 'Pago con tarjeta' }
 *
 * Los medios con `dato` muestran un botón «Copiar»; los que tienen `url`
 * muestran un botón/enlace para abrir la página externa.
 */
export const APOYO = {
  mensaje: 'Mis gastos es gratuito y sin publicidad. Si te sirve, podés colaborar transfiriendo directamente al proyecto.',
  medios: [
    {
      titulo: 'Transferencia Bancaria (Banco Familiar)',
      dato: '813467643',
      nota: 'Titular: Jhoan Ramirez | Ced: 7007909'
    }
  ],
};

export function renderApoyo() {
  const mensaje = $('apoyo-mensaje');
  if (mensaje && APOYO.mensaje) mensaje.textContent = APOYO.mensaje;
  const cont = $('apoyo-metodos');
  if (!cont) return;
  const medios = (Array.isArray(APOYO.medios) ? APOYO.medios : []).filter((m) => m && (m.url || m.dato));
  if (!medios.length) {
    cont.innerHTML = '<p class="texto-small">Todavía no hay medios de pago publicados. Mientras tanto, podés ayudar compartiendo la app o siguiendo el proyecto en GitHub.</p>';
    cont.onclick = null;
    return;
  }
  cont.innerHTML = medios.map((m, i) => {
    const titulo = `<strong>${esc(m.titulo || 'Apoyar el proyecto')}</strong>`;
    const nota = m.nota ? `<span class="texto-small">${esc(m.nota)}</span>` : '';
    if (m.url) {
      return `<div class="apoyo-metodo">
        ${titulo}${nota}
        <div><a class="btn btn-secundario" href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.texto || 'Abrir')}</a></div>
      </div>`;
    }
    return `<div class="apoyo-metodo">
      ${titulo}${nota}
      <div class="apoyo-dato-fila">
        <span class="apoyo-dato">${esc(m.dato)}</span>
        <button class="btn btn-secundario" type="button" data-copiar-apoyo="${i}">Copiar</button>
      </div>
    </div>`;
  }).join('');
  cont.onclick = async (e) => {
    const btn = e.target.closest('[data-copiar-apoyo]');
    if (!btn) return;
    const medio = medios[Number(btn.dataset.copiarApoyo)];
    if (!medio?.dato) return;
    try {
      await navigator.clipboard.writeText(medio.dato);
      aviso('Dato copiado.');
    } catch {
      window.prompt('Copiá este dato:', medio.dato);
    }
  };
}

export async function compartirApp(estado) {
  const url = 'https://cudev73.github.io/misgastospy/';
  const titulo = estado?.settings?.nombre || 'Mis gastos';
  const texto = 'Mis gastos: finanzas personales en guaraníes, sin cuentas y con los datos en tu celular.';
  if (navigator.share) {
    try {
      await navigator.share({ title: titulo, text: texto, url });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    aviso('Enlace copiado para compartir.');
  } catch {
    window.prompt('Copiá este enlace para compartir:', url);
  }
}
