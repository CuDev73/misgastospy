import { recordatoriosFijos, hoyISO } from './calculos.js';

const claveDia = (hoy) => `misgastos-recordatorios-${hoy}`;
const claveAviso = (r) => `${r.recurrenteId}|${r.fecha}`;

function vistosHoy(hoy) {
  try {
    const raw = JSON.parse(localStorage.getItem(claveDia(hoy)) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function guardarVistos(hoy, claves) {
  try {
    localStorage.setItem(claveDia(hoy), JSON.stringify([...new Set(claves)]));
  } catch {
    // Sin almacenamiento local: solo se evita romper la app.
  }
}

export function textoRecordatorios(lista) {
  const partes = lista.slice(0, 5).map((r) => {
    const cuando = r.diasRestantes === 0
      ? 'hoy'
      : (r.diasRestantes === 1 ? 'mañana' : `en ${r.diasRestantes} días`);
    return `${r.nombre} (${cuando})`;
  });
  const extra = lista.length > 5 ? ` y ${lista.length - 5} más` : '';
  return `Vencimientos próximos: ${partes.join(', ')}${extra}.`;
}

async function enviarNotificacion(titulo, opciones) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  // En móviles conviene pasar por el Service Worker; en escritorio basta Notification.
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(titulo, { ...opciones, icon: './assets/icon-192.png' });
        return true;
      }
    }
  } catch {
    // Se intenta el constructor clásico abajo.
  }
  try {
    new Notification(titulo, opciones);
    return true;
  } catch {
    return false;
  }
}

/**
 * Muestra los recordatorios de fijos pendientes si hay permiso de
 * notificaciones. Evita repetir el mismo aviso en el mismo día.
 */
export async function revisarRecordatorios(estado, { ignorarVistos = false, confirmarSiNoHay = false } = {}) {
  if (typeof window === 'undefined' || !('Notification' in window)) return [];
  if (Notification.permission !== 'granted') return [];
  const hoy = hoyISO();
  const todos = recordatoriosFijos(estado, hoy);
  const vistos = new Set(ignorarVistos ? [] : vistosHoy(hoy));
  const nuevos = todos.filter((r) => !vistos.has(claveAviso(r)));
  const titulo = estado?.settings?.nombre || 'Mis gastos';
  if (!nuevos.length) {
    if (confirmarSiNoHay) {
      await enviarNotificacion(titulo, {
        body: 'Recordatorios activados. Te avisamos al abrir la app cuando se acerque el pago de un gasto fijo.',
        tag: 'recordatorios-activados',
      });
    }
    return [];
  }
  const enviada = await enviarNotificacion(titulo, {
    body: textoRecordatorios(nuevos),
    tag: `recordatorios-${hoy}`,
  });
  if (enviada) guardarVistos(hoy, [...vistos, ...nuevos.map(claveAviso)]);
  return nuevos;
}

export async function solicitarYProbarRecordatorios(estado) {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, motivo: 'sin-soporte', pendientes: [] };
  }
  let permiso = Notification.permission;
  if (permiso !== 'granted') {
    try {
      permiso = await Notification.requestPermission();
    } catch {
      permiso = 'denied';
    }
  }
  if (permiso !== 'granted') return { ok: false, motivo: 'denegado', pendientes: [] };
  const pendientes = await revisarRecordatorios(estado, { confirmarSiNoHay: true });
  return { ok: true, motivo: '', pendientes };
}
