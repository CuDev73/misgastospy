import { leerRegistro, escribirRegistro } from './db.js';
import { derivarClave, serializar, deserializar } from './cifrado.js';
import { normalizarEstado } from './calculos.js';
import { actualizarAvisoReservas } from './ui.js';

export const app = {
  estado: null,
  claveActiva: null,
  saltActivo: null,
  dbLecturaFallida: false,
  vistaActual: 'panel',
  subvistaPresupuesto: 'presupuesto',
  filtroMov: 'todos',
  movTab: 'lista',
  ritmo: 'mensual',
  esIngreso: false,
  escanerQR: null,
  qrEnMarcha: false,
  qrActual: null,
  ocrActual: null,
  metaSeleccionada: null,
  mostrarResolver: null,
};

export async function guardar(nuevoEstado) {
  if (app.dbLecturaFallida) {
    throw new Error('No se guarda: falló la lectura inicial de los datos para evitar sobrescribirlos.');
  }
  const estado = nuevoEstado === undefined ? app.estado : nuevoEstado;
  await escribirRegistro(await serializar(estado, app.claveActiva, app.saltActivo || []));
  actualizarAvisoReservas(estado);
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
  const clave = await derivarClave(password, new Uint8Array(app.saltActivo));
  try {
    const datos = await deserializar(await leerRegistro(), clave);
    if (!datos) throw new Error('Sin datos');
    app.claveActiva = clave;
    app.estado = normalizarEstado(datos);
    return app.estado;
  } catch (err) {
    app.claveActiva = null;
    throw err;
  }
}
