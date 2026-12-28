import { $, esc, gs, formatearMiles, hoyISO } from '../ui.js';
import { app } from '../estado.js';
import {
  hoyISO as hoy,
} from '../calculos.js';

export async function pedirAccionMeta(titulo) {
  const modal = document.createElement('dialog');
  modal.className = 'modal-accion';
  modal.innerHTML = `
    <div class="card pila">
      <h2 class="texto-h2">${titulo}</h2>
      <div class="campo">
        <label class="texto-small">Monto (Gs)</label>
        <div class="dinero-campo">
          <input id="mod-monto" class="input precio input-dinero" type="text" inputmode="numeric" placeholder="0" />
          <span class="dinero-sufijo">Gs</span>
        </div>
      </div>
      <div class="campo">
        <label class="texto-small">Fecha</label>
        <input id="mod-fecha" class="input" type="date" value="${hoyISO()}" />
      </div>
      <div class="fila-botones">
        <button class="btn btn-secundario" id="mod-cancelar">Cancelar</button>
        <button class="btn btn-primario" id="mod-confirmar">Confirmar</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.showModal();
  
  // Delegación de formato de dinero (asumimos que instalarFormatoDinero ya fue llamado en main.js)
  
  return new Promise((resolve) => {
    modal.querySelector('#mod-cancelar').onclick = () => { modal.close(); modal.remove(); resolve(null); };
    modal.querySelector('#mod-confirmar').onclick = () => {
      const { parsearMonto } = require('../ui.js');
      const monto = parsearMonto(modal.querySelector('#mod-monto').value);
      const fecha = modal.querySelector('#mod-fecha').value;
      modal.close(); modal.remove(); resolve({ monto, fecha });
    };
  });
}