export const CATEGORIAS = ['Alimentos', 'Limpieza', 'Transporte', 'Salud', 'Hogar', 'Tecnología', 'Educación', 'Suscripciones', 'Otro'];
export const INGRESOS = ['Sueldo', 'Venta', 'Otro ingreso'];
export const FRECUENCIAS = {
  semanal: 52 / 12, quincenal: 26 / 12, mensual: 1, bimestral: 1 / 2,
  trimestral: 1 / 3, semestral: 1 / 6, anual: 1 / 12,
};
export const MESES_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const REGLAS = [
  [/netflix|spotify|gimnasio|youtube|disney|hbo|icloud|suscripcion/i, 'Suscripciones'],
  [/superseis|el real|coto|sta\.? elena|ganadera|yeruti|tupi|mercado|abasto|panaderia|heladera|tomate|leche|arroz/i, 'Alimentos'],
  [/farmacia|medico|clinica|hospital|remedio|laboratorio/i, 'Salud'],
  [/taxi|uber|bolt|combustible|gasolina|pasaje|colectivo|estacionamiento|peaje/i, 'Transporte'],
  [/bristol|nissei|chacomer|electromax|inverfin|electronico|celular|tv/i, 'Tecnología'],
  [/limpieza|detergente|jabon|desinfectante|papel higienico/i, 'Limpieza'],
  [/alquiler|luz|agua|internet|gas|condominio/i, 'Hogar'],
  [/curso|escuela|universidad|libro|matricula/i, 'Educación'],
];
export const PALETAS = {
  quixotic: '#0E8A47',
  petroleo: '#0F4C5C',
  grafito: '#2F3E46',
  vino: '#7A3040',
  personalizada: null,
};

export function hoyISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function hoyISOde(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
export function mesDe(iso) { return String(iso || '').slice(0, 7); }
export function nombreMes(iso) {
  const [a, m] = String(iso).split('-').map(Number);
  return new Intl.DateTimeFormat('es-PY', { month: 'long', year: 'numeric' }).format(new Date(a, m - 1, 1));
}
export function mesAnterior(iso) {
  const [a, m] = String(iso).split('-').map(Number);
  const d = new Date(a, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function sugerirCategoria(texto) {
  const t = String(texto || '');
  for (const [rx, cat] of REGLAS) if (rx.test(t)) return cat;
  return 'Alimentos';
}
export function uuid() { return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`; }

export function estadoInicial() {
  return {
    settings: {
      nombre: 'Mis gastos', modo: 'claro', paleta: 'quixotic', acento: '#0E8A47',
      icono: null, presupuesto: 0, presupuestosCategoria: {}, pin: null,
    },
    movimientos: [],
    recurrentes: [],
  };
}
export function normalizarEstado(datos) {
  const base = estadoInicial();
  if (!datos || typeof datos !== 'object') return base;
  return {
    settings: { ...base.settings, ...(datos.settings || {}) },
    movimientos: Array.isArray(datos.movimientos) ? datos.movimientos : [],
    recurrentes: Array.isArray(datos.recurrentes) ? datos.recurrentes : [],
  };
}

export function movsDelMes(estado, mes) {
  return estado.movimientos.filter((m) => mesDe(m.fecha) === mes)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
}
export const sumaTipo = (lista, tipo) => lista.filter((m) => m.tipo === tipo).reduce((a, m) => a + Number(m.monto || 0), 0);
export function monthlyAmount(r) {
  const monto = Number(r.monto || 0);
  if (r.frecuencia === 'cada_x_dias') return monto * 30 / Math.max(1, Number(r.cadaXdias || 30));
  return monto * (FRECUENCIAS[r.frecuencia] ?? 1);
}
export function comprometidoMes(estado) {
  // Si el fijo ya fue pagado este mes, se usa el monto real; si no, la estimación mensual.
  // Así nunca se descuenta dos veces cuando hay auto-post o pago confirmado.
  const mes = hoyISO().slice(0, 7);
  return estado.recurrentes.filter((r) => r.activo && r.tipo !== 'ingreso')
    .reduce((a, r) => {
      const pago = estado.movimientos.find((m) => m.recurrenteId === r.id && mesDe(m.fecha) === mes);
      return a + (pago ? Number(pago.monto) : monthlyAmount(r));
    }, 0);
}
export function diaDePago(r, anio, mes) {
  const ultimo = new Date(anio, mes, 0).getDate();
  return r.diaPago === -1 ? ultimo : Math.min(Math.max(1, Number(r.diaPago || 1)), ultimo);
}
export function estadoFijoEnDia(estado, r, iso) {
  const [a, m, d] = iso.split('-').map(Number);
  if (diaDePago(r, a, m) !== d) return null;
  const pagado = estado.movimientos.some((mv) => mv.recurrenteId === r.id && mesDe(mv.fecha) === iso.slice(0, 7));
  if (pagado) return 'pagado';
  return iso < hoyISO() ? 'vencido' : 'proximo';
}

export function autoPostFijos(estado) {
  const mes = hoyISO().slice(0, 7);
  let cambios = 0;
  estado.recurrentes.filter((r) => r.activo && r.autoPost && r.tipo !== 'variable')
    .forEach((r) => {
      const ya = estado.movimientos.some((m) => m.recurrenteId === r.id && mesDe(m.fecha) === mes);
      if (ya) return;
      const dia = diaDePago(r, Number(mes.slice(0, 4)), Number(mes.slice(5, 7)));
      if (dia > Number(hoyISO().slice(8, 10))) return;
      estado.movimientos.push({
        id: uuid(), tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto',
        monto: Math.round(Number(r.monto)), fecha: `${mes}-${String(dia).padStart(2, '0')}`,
        comercio: r.comercio || r.nombre, categoria: r.categoria, notas: 'Auto-post de fijo',
        origen: 'recurrente', recurrenteId: r.id, confianza: 'confirmado',
      });
      cambios++;
    });
  return cambios;
}
export function detectarDuplicado(estado, m) {
  const mismaCantidad = (x) => Math.abs(Number(x.monto) - Number(m.monto)) <= Math.max(1000, Number(m.monto) * 0.01);
  const mismoComercio = (x) => String(x.comercio || '').trim().toLowerCase() === String(m.comercio || '').trim().toLowerCase();
  return estado.movimientos.some((x) => x.id !== m.id && mismoComercio(x) && mismaCantidad(x) &&
    Math.abs((new Date(x.fecha) - new Date(m.fecha)) / 86400000) <= (x.origen === 'recurrente' ? 3 : 0));
}
export function agregarMovimiento(estado, m) {
  const mov = {
    id: uuid(), fecha: hoyISO(), comercio: '', categoria: 'Alimentos', notas: '',
    origen: 'manual', confianza: 'confirmado', ...m, monto: Math.round(Number(m.monto)),
  };
  estado.movimientos.push(mov);
  return mov;
}
