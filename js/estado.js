import { leerRegistro, escribirRegistro } from './db.js';
import { derivarClave, serializar, deserializar } from './cifrado.js';
import { normalizarEstado } from './calculos.js';

export const app = {
  estado: null,
  claveActiva: null,
  saltActivo: null,
  vistaActual: 'panel',
  filtroMov: 'todos',
  movTab: 'lista',
  ritmo: 'mensual',
  esIngreso: false,
  escanerQR: null,
  qrEnMarcha: false,
  qrActual: null,
  ocrActual: null,
};

export async function guardar(nuevoEstado) {
  const estado = nuevoEstado === undefined ? app.estado : nuevoEstado;
  await escribirRegistro(await serializar(estado, app.claveActiva, app.saltActivo || []));
}

export async function cargarEstado() {
  const registro = await leerRegistro();
  if (registro?.cifrado) {
    app.saltActivo = registro.salt || null;
    app.estado = normalizarEstado(null);
    return { requiereClave: true };
  }
  app.estado = normalizarEstado(await deserializar(registro, null));
  return { requiereClave: false };
}

export async function desbloquear(password) {
  if (!app.saltActivo) throw new Error('Sin salt');
  app.claveActiva = await derivarClave(password, new Uint8Array(app.saltActivo));
  const datos = await deserializar(await leerRegistro(), app.claveActiva);
  if (!datos) throw new Error('Sin datos');
  app.estado = normalizarEstado(datos);
  return app.estado;
}
