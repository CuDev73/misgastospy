import { $, esc, aviso, abrirModal, promptModal } from './ui.js';
import { icono } from './iconos.js';

/**
 * Configuración de la sección «Apoyá el proyecto».
 * Solo transferencia directa: cada dato se muestra con su botón de copiar.
 */
export const APOYO = {
  mensaje: 'Mis gastos es gratuito y sin publicidad. Si te sirve, podés colaborar con una transferencia directa.',
  medios: [
    { titulo: 'Banco Familiar · Cuenta', dato: '813467643', nota: 'Para transferencias desde otros bancos', numero: true },
    { titulo: 'Banco Familiar · Desde Familiar', dato: '81-3467643', nota: 'Transferencia entre cuentas Familiar', numero: true },
    { titulo: 'Titular', dato: 'Jhoan Ramirez', nota: 'Jhoan Ramirez Orden Lorena Villalba' },
    { titulo: 'Cédula de identidad', dato: '7007909', nota: 'CI del titular', numero: true },
    { titulo: 'Alias Eko', dato: '7007909', nota: 'Billetera Eko', numero: true },
    { titulo: 'Teléfono', dato: '+595961751338', nota: 'Consultas por transferencias', numero: true },
  ],
};

async function copiarTexto(texto, mensajeOk) {
  try {
    await navigator.clipboard.writeText(texto);
    aviso(mensajeOk);
    return true;
  } catch {
    await promptModal({
      titulo: 'Copiá este dato',
      mensaje: 'Tu navegador no permitió copiar automáticamente. Copialo a mano:',
      valor: texto,
      soloLectura: true,
      textoOk: 'Aceptar',
      textoCancelar: 'Cerrar',
    });
    return false;
  }
}

export function agradecerApoyo() {
  const modal = abrirModal({
    titulo: '¡Gracias!',
    html: `<div class="ayuda-contenido">
      <div class="apoyo-gracias">${icono('corazon')}<span>Gracias por bancar Mis gastos. Tu apoyo ayuda a que siga gratuita y sin anuncios.</span></div>
      <p>Los cambios y mejoras se publican en la web de GitHub. Podés ver las novedades en <strong>cudev73.github.io/misgastospy</strong>.</p>
    </div>`,
    acciones: `<a class="btn btn-secundario" href="https://cudev73.github.io/misgastospy/" target="_blank" rel="noopener">${icono('arriba')} Ver en GitHub</a>
      <button class="btn btn-primario" type="button" data-modal-ok>Listo</button>`,
  });
  modal.el.querySelector('[data-modal-ok]').addEventListener('click', () => modal.cerrar());
}

export function renderApoyo() {
  const mensaje = $('apoyo-mensaje');
  if (mensaje && APOYO.mensaje) mensaje.textContent = APOYO.mensaje;
  const cont = $('apoyo-metodos');
  if (!cont) return;
  const medios = (Array.isArray(APOYO.medios) ? APOYO.medios : []).filter((m) => m && m.dato);
  if (!medios.length) {
    cont.innerHTML = '<p class="texto-small">Todavía no hay datos de transferencia publicados. Podés ayudar compartiendo la app.</p>';
    cont.onclick = null;
    return;
  }
  cont.innerHTML = medios.map((m, i) => {
    const titulo = `<strong class="apoyo-titulo">${esc(m.titulo || 'Transferencia')}</strong>`;
    const nota = m.nota ? `<span class="texto-small">${esc(m.nota)}</span>` : '';
    const claseDato = m.numero ? 'apoyo-dato apoyo-numero' : 'apoyo-dato';
    return `<div class="apoyo-metodo">
      ${titulo}${nota}
      <div class="apoyo-dato-fila">
        <span class="${claseDato}">${esc(m.dato)}</span>
        <button class="btn btn-secundario btn-copiar" type="button" data-copiar-apoyo="${i}" aria-label="Copiar ${esc(m.titulo || 'dato')}">${icono('copiar')} Copiar</button>
      </div>
    </div>`;
  }).join('');
  cont.onclick = async (e) => {
    const btn = e.target.closest('[data-copiar-apoyo]');
    if (!btn) return;
    const medio = medios[Number(btn.dataset.copiarApoyo)];
    if (!medio?.dato) return;
    await copiarTexto(medio.dato, 'Dato copiado. ¡Gracias por colaborar!');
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
  await copiarTexto(url, 'Enlace copiado para compartir. ¡Gracias!');
}
