export const CATEGORIAS = ['Alimentos', 'Limpieza', 'Transporte', 'Salud', 'Hogar', 'Tecnología', 'Educación', 'Suscripciones', 'Otro'];
export const INGRESOS = ['Sueldo', 'Venta', 'Otro ingreso'];
export const FRECUENCIAS = {
  semanal: 52 / 12, quincenal: 26 / 12, mensual: 1, bimestral: 1 / 2,
  trimestral: 1 / 3, semestral: 1 / 6, anual: 1 / 12,
};
export const MESES_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const REGLAS = [
  [/netflix|spotify|gimnasio|youtube|disney|hbo|max|prime|icloud|crunchyroll|suscripcion|plan\s+movil/i, 'Suscripciones'],
  [/superseis|el real|coto|sta\.? elena|ganadera|yeruti|tupi|biggie|stock|luisito|arete|mercado|abasto|supermercado|despensa|minimarket|autoservicio|panaderia|verduleria|fruteria|carniceria|tomate|leche|arroz|pan\b/i, 'Alimentos'],
  [/farmacia|farmacenter|punto\s*farma|farma|drogueria|medico|clinica|hospital|sanatorio|remedio|laboratorio|odontologo|dentista/i, 'Salud'],
  [/taxi|uber|bolt|muv|combustible|gasolina|nafta|diesel|gnv|petrobras|shell|copetrol|puma|axion|estacion\s+de\s+servicio|gasolinera|pasaje|colectivo|estacionamiento|peaje/i, 'Transporte'],
  [/bristol|nissei|chacomer|electromax|inverfin|electronico|celular|computadora|notebook|tv\b|tigo|claro|personal|entel|vox/i, 'Tecnología'],
  [/limpieza|detergente|jabon|lavandina|desinfectante|papel\s+higienico|escoba|trapo/i, 'Limpieza'],
  [/alquiler|alquileres|luz|ande|agua|essap|internet|gas|condominio|expensas|municipalidad|recoleccion|alumbrado/i, 'Hogar'],
  [/curso|colegio|escuela|instituto|universidad|academia|libro|matricula|capacitacion/i, 'Educación'],
];
// Paletas cálidas de estilo pixel-art. La clave se conserva por compatibilidad
// con los datos guardados; el nombre visible y el color viven acá y en apariencia.js.
export const PALETAS = {
  quixotic: '#e85d04',
  petroleo: '#1d7a6b',
  grafito: '#5b4636',
  vino: '#a52a3a',
  personalizada: null,
};
export const NOMBRES_PALETA = {
  quixotic: 'Naranja',
  petroleo: 'Verde azulado',
  grafito: 'Café',
  vino: 'Vino',
  personalizada: 'Personalizada',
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
  return 'Otro';
}
export function uuid() { return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`; }

// Categorías iniciales: sugerencias (reglas actuales), cada una con id, nombre, tipo
// ('gasto' | 'ingreso'), activo e icono/color (se administran en Ajustes).
export function derivarCategoriasIniciales() {
  return [
    ...CATEGORIAS.map((n) => ({ id: `cat-${n}`, nombre: n, tipo: 'gasto', activo: true, icono: null, color: null })),
    ...INGRESOS.map((n) => ({ id: `cat-${n}`, nombre: n, tipo: 'ingreso', activo: true, icono: null, color: null })),
  ];
}

export function estadoInicial() {
  return {
    settings: {
      nombre: 'Mis gastos', modo: 'claro', paleta: 'quixotic', acento: '#e85d04',
      icono: null, presupuesto: 0, presupuestoActivo: true, presupuestosCategoria: {}, pin: null,
      usuario: '', ingresoMensual: 0, onboarding: false, guiaCerrada: false,
    },
    movimientos: [],
    recurrentes: [],
    categorias: derivarCategoriasIniciales(),
    metasAhorro: [],
    operacionesAhorro: [],
    eventosAhorro: [],
  };
}
export function normalizarEstado(datos) {
  const base = estadoInicial();
  if (!datos || typeof datos !== 'object') return base;
  const settings = { ...base.settings, ...(datos.settings || {}) };
  if (!settings.presupuestosCategoria || typeof settings.presupuestosCategoria !== 'object' || Array.isArray(settings.presupuestosCategoria)) {
    settings.presupuestosCategoria = {};
  }
  settings.presupuestoActivo = settings.presupuestoActivo !== false;
  const estado = {
    settings,
    movimientos: Array.isArray(datos.movimientos) ? datos.movimientos : [],
    recurrentes: Array.isArray(datos.recurrentes) ? datos.recurrentes : [],
    categorias: Array.isArray(datos.categorias) ? datos.categorias : base.categorias,
    metasAhorro: Array.isArray(datos.metasAhorro) ? datos.metasAhorro : [],
    operacionesAhorro: Array.isArray(datos.operacionesAhorro) ? datos.operacionesAhorro : [],
    eventosAhorro: Array.isArray(datos.eventosAhorro) ? datos.eventosAhorro : [],
  };
  if (datos.settings?.onboarding === undefined) {
    // Usuarios con datos de versiones anteriores no ven la presentación inicial.
    const tieneDatos = estado.movimientos.length > 0 || estado.recurrentes.length > 0 ||
      estado.metasAhorro.length > 0 || Number(settings.presupuesto || 0) > 0;
    settings.onboarding = tieneDatos;
  } else {
    settings.onboarding = !!datos.settings.onboarding;
  }
  settings.guiaCerrada = !!settings.guiaCerrada;
  return estado;
}

// --- Categorías personalizables ---

export function todasCategorias(estado) {
  return estado.categorias || [];
}
export function obtenerCategorias(estado, tipo) {
  return todasCategorias(estado).filter((c) => c.activo && c.tipo === tipo);
}
export function contarReferencias(estado, cat) {
  if (!cat) return 0;
  let n = 0;
  n += (estado.movimientos || []).filter((m) => m.categoria === cat.nombre).length;
  n += (estado.recurrentes || []).filter((r) => r.categoria === cat.nombre).length;
  return n;
}
function claveCategoria(nombre) { return String(nombre || '').trim().toLowerCase(); }
export function crearCategoria(estado, nombre, tipo) {
  const n = String(nombre || '').trim();
  if (!n || !['gasto', 'ingreso'].includes(tipo)) return null;
  if (todasCategorias(estado).some((c) => claveCategoria(c.nombre) === claveCategoria(n))) return null;
  const cat = { id: uuid(), nombre: n, tipo, activo: true, icono: null, color: null };
  (estado.categorias || (estado.categorias = [])).push(cat);
  return cat;
}
export function renombrarCategoria(estado, id, nombre) {
  const n = String(nombre || '').trim();
  const actual = (estado.categorias || []).find((c) => c.id === id);
  if (!actual) return { error: 'La categoría no existe.' };
  if (!n) return { error: 'El nombre no puede estar vacío.' };
  if (todasCategorias(estado).some((c) => c.id !== id && claveCategoria(c.nombre) === claveCategoria(n))) {
    return { error: 'Ya existe una categoría con ese nombre.' };
  }
  const anterior = actual.nombre;
  if (anterior === n) return { estado, categoria: actual };
  const base = clonarEstado(estado);
  const cat = base.categorias.find((c) => c.id === id);
  cat.nombre = n;
  (base.movimientos || []).forEach((m) => { if (m.categoria === anterior) m.categoria = n; });
  (base.recurrentes || []).forEach((r) => { if (r.categoria === anterior) r.categoria = n; });
  const pc = base.settings?.presupuestosCategoria;
  if (pc && Object.prototype.hasOwnProperty.call(pc, anterior)) {
    pc[n] = Number(pc[anterior] || 0) || 0;
    delete pc[anterior];
  }
  return { estado: base, categoria: cat };
}
export function fusionarCategorias(actuales, importadas) {
  const res = Array.isArray(actuales) ? actuales.slice() : [];
  const ids = new Set(res.map((c) => c.id));
  const nombres = new Set(res.map((c) => claveCategoria(c?.nombre)));
  (Array.isArray(importadas) ? importadas : []).forEach((c) => {
    if (!c || !c.id || !String(c.nombre || '').trim() || !['gasto', 'ingreso'].includes(c.tipo)) return;
    const clave = claveCategoria(c.nombre);
    if (ids.has(c.id) || nombres.has(clave)) return;
    res.push({ ...c, nombre: String(c.nombre).trim(), activo: c.activo !== false });
    ids.add(c.id);
    nombres.add(clave);
  });
  return res;
}
export function guardarCategoria(estado, cat) {
  if (!cat || !cat.id) return;
  const lista = estado.categorias || (estado.categorias = []);
  const i = lista.findIndex((c) => c.id === cat.id);
  if (i >= 0) lista[i] = cat; else lista.push(cat);
}
export function eliminarCategoria(estado, cat) {
  if (!cat) return false;
  if (contarReferencias(estado, cat) > 0) return false;
  estado.categorias = (estado.categorias || []).filter((c) => c.id !== cat.id);
  return true;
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
const FRECUENCIAS_MESES = { bimestral: 2, trimestral: 3, semestral: 6, anual: 12 };
const FRECUENCIAS_MULTIPLES = new Set(['semanal', 'quincenal', 'cada_x_dias']);

function mesDePagoFijo(r, anio, mes) {
  const periodo = FRECUENCIAS_MESES[r.frecuencia];
  if (!periodo) return true;
  const base = String(r.creadoEn || hoyISO());
  const [a0, m0] = base.split('-').map(Number);
  const diff = (anio - a0) * 12 + (mes - (m0 || 1));
  return ((diff % periodo) + periodo) % periodo === 0;
}

/** Días del mes en que vence un fijo, según su frecuencia (1..31, ordenados). */
export function ocurrenciasFijoMes(r, anio, mes) {
  const ultimo = new Date(anio, mes, 0).getDate();
  const dia = r.diaPago === -1 ? ultimo : Math.min(Math.max(1, Number(r.diaPago || 1)), ultimo);
  if (r.frecuencia === 'semanal') {
    const objetivo = Number(r.diaPago) === 0 ? 7 : Math.min(Math.max(1, Number(r.diaPago || 1)), 7);
    const dias = [];
    for (let d = 1; d <= ultimo; d++) {
      const js = new Date(anio, mes - 1, d).getDay();
      if ((js === 0 ? 7 : js) === objetivo) dias.push(d);
    }
    return dias;
  }
  if (r.frecuencia === 'quincenal') {
    const d1 = Math.min(Math.max(1, Number(r.diaPago || 1)), 15);
    const d2 = d1 + 15;
    return d2 <= ultimo ? [d1, d2] : [d1];
  }
  if (r.frecuencia === 'cada_x_dias') {
    const paso = Math.max(1, Math.round(Number(r.cadaXdias || 30)));
    const inicio = Math.min(Math.max(1, Number(r.diaPago || 1)), ultimo);
    const dias = [];
    for (let d = inicio; d <= ultimo; d += paso) dias.push(d);
    return dias;
  }
  if (!mesDePagoFijo(r, anio, mes)) return [];
  return [dia];
}

export function pagosFijoMes(estado, r, mes) {
  return (estado.movimientos || []).filter((m) => m.recurrenteId === r.id && mesDe(m.fecha) === mes);
}

export function comprometidoMes(estado, mes = hoyISO().slice(0, 7)) {
  // Compromiso efectivo del mes: si ya hay pago, se usa el monto real (sin doble descuento);
  // si no, la estimación mensual. En frecuencias con varios pagos por mes (semanal,
  // quincenal, cada X días) se toma el mayor entre lo estimado y lo ya pagado.
  return estado.recurrentes.filter((r) => r.activo && r.tipo !== 'ingreso')
    .reduce((a, r) => {
      const pagos = pagosFijoMes(estado, r, mes);
      const esperado = monthlyAmount(r);
      if (!pagos.length) return a + esperado;
      if (FRECUENCIAS_MULTIPLES.has(r.frecuencia)) {
        const sumaPagos = pagos.reduce((s2, m) => s2 + Number(m.monto || 0), 0);
        return a + Math.max(esperado, sumaPagos);
      }
      return a + Number(pagos[pagos.length - 1].monto || 0);
    }, 0);
}
export function diaDePago(r, anio, mes) {
  const ultimo = new Date(anio, mes, 0).getDate();
  return r.diaPago === -1 ? ultimo : Math.min(Math.max(1, Number(r.diaPago || 1)), ultimo);
}
export function estadoFijoEnDia(estado, r, iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dias = ocurrenciasFijoMes(r, a, m);
  const idx = dias.indexOf(d);
  if (idx < 0) return null;
  const pagos = pagosFijoMes(estado, r, iso.slice(0, 7)).length;
  if (pagos > idx) return 'pagado';
  return iso < hoyISO() ? 'vencido' : 'proximo';
}

export function autoPostFijos(estado) {
  const hoy = hoyISO();
  const mes = hoy.slice(0, 7);
  const [anio, mesNum] = mes.split('-').map(Number);
  const diaHoy = Number(hoy.slice(8, 10));
  let cambios = 0;
  estado.recurrentes.filter((r) => r.activo && r.autoPost && r.tipo !== 'variable')
    .forEach((r) => {
      const dias = ocurrenciasFijoMes(r, anio, mesNum).filter((d) => d <= diaHoy);
      if (!dias.length) return;
      const pagos = pagosFijoMes(estado, r, mes).length;
      // Auto-post idempotente: una sola vez por vencimiento del mes.
      for (let k = pagos; k < dias.length; k++) {
        const dia = dias[k];
        estado.movimientos.push({
          id: uuid(), tipo: r.tipo === 'ingreso' ? 'ingreso' : 'gasto',
          monto: Math.round(Number(r.monto)), fecha: `${mes}-${String(dia).padStart(2, '0')}`,
          comercio: r.comercio || r.nombre, categoria: r.categoria, notas: 'Auto-post de fijo',
          origen: 'recurrente', recurrenteId: r.id, confianza: 'confirmado',
        });
        cambios++;
      }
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

// ===================== AHORROS =====================

export function esEnteroPositivo(n) {
  return Number.isInteger(n) && n > 0;
}

export function metaPorId(estado, id) {
  return (estado.metasAhorro || []).find((m) => m.id === id) || null;
}

export function operacionesDeMeta(estado, metaId) {
  return (estado.operacionesAhorro || []).filter((o) => o.metaId === metaId);
}

export function saldoMeta(estado, metaId) {
  return operacionesDeMeta(estado, metaId).reduce((acc, o) => {
    if (o.tipo === 'aporte') return acc + Number(o.monto || 0);
    if (o.tipo === 'retiro') return acc - Number(o.monto || 0);
    return acc;
  }, 0);
}

export function progresoMeta(estado, meta) {
  const objetivo = Number(meta?.objetivo || 0);
  if (objetivo <= 0) return 0;
  return Math.min(100, (saldoMeta(estado, meta.id) / objetivo) * 100);
}

export function restanteMeta(estado, meta) {
  const objetivo = Number(meta?.objetivo || 0);
  return Math.max(0, objetivo - saldoMeta(estado, meta.id));
}

export function reservaTotal(estado) {
  return (estado.metasAhorro || [])
    .filter((m) => m.modo === 'reservado')
    .reduce((acc, m) => acc + saldoMeta(estado, m.id), 0);
}

/**
 * El presupuesto mensual es opcional: si la persona lo desactiva, la app
 * registra movimientos sin techo y el balance sale de los movimientos reales.
 */
export function usaPresupuesto(estado) {
  return estado?.settings?.presupuestoActivo !== false;
}

export function balanceDelMes(estado, mes = hoyISO().slice(0, 7)) {
  const movs = movsDelMes(estado, mes);
  return sumaTipo(movs, 'ingreso') - sumaTipo(movs, 'gasto');
}

/**
 * Presupuesto efectivo del mes: el configurado; si está en 0,
 * se usa el ingreso mensual configurado o los ingresos registrados en el mes.
 */
export function presupuestoMensual(estado, mes = hoyISO().slice(0, 7)) {
  if (!usaPresupuesto(estado)) return 0;
  const p = Number(estado.settings?.presupuesto || 0);
  if (p > 0) return p;
  const configurado = Number(estado.settings?.ingresoMensual || 0);
  const delMes = sumaTipo(movsDelMes(estado, mes), 'ingreso');
  return Math.max(configurado, delMes);
}

// --- Presupuestos por categoría (límites mensuales informativos) ---

export function presupuestosCategoriaNormalizados(estado) {
  const raw = estado?.settings?.presupuestosCategoria;
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

export function gastosCategoriaMes(estado, categoria, mes = hoyISO().slice(0, 7)) {
  return sumaTipo(
    movsDelMes(estado, mes).filter((m) => m.tipo === 'gasto' && m.categoria === categoria),
    'gasto',
  );
}

/**
 * Presupuestos por categoría con lo gastado en el mes. Solo devuelve las
 * categorías con un límite mayor a cero, ordenadas como en Ajustes.
 */
export function resumenPresupuestosCategoria(estado, mes = hoyISO().slice(0, 7)) {
  const mapa = presupuestosCategoriaNormalizados(estado);
  const cats = todasCategorias(estado);
  const orden = new Map(cats.map((c, i) => [c.nombre, i]));
  const nombres = Object.keys(mapa)
    .filter((nombre) => Math.round(Number(mapa[nombre]) || 0) > 0)
    .sort((a, b) => (orden.get(a) ?? 9999) - (orden.get(b) ?? 9999) || a.localeCompare(b));
  return nombres.map((nombre) => {
    const limite = Math.round(Number(mapa[nombre]) || 0);
    const gastado = gastosCategoriaMes(estado, nombre, mes);
    const restante = limite - gastado;
    const cat = cats.find((c) => c.nombre === nombre);
    return {
      nombre,
      limite,
      gastado,
      restante,
      progreso: limite > 0 ? Math.min(100, (gastado / limite) * 100) : 0,
      excedido: gastado > limite,
      exceso: Math.max(0, gastado - limite),
      activa: !!cat && cat.activo !== false,
      existe: !!cat,
    };
  });
}

// --- Recordatorios de gastos fijos ---

/**
 * Pagos fijos próximos a vencer según los días de aviso configurados en cada
 * recurrente. Ignora ingresos, fijos pausados, avisos desactivados (-1) y
 * vencimientos ya pagados. Incluye el mes siguiente para avisos cercanos al
 * cambio de mes.
 */
export function recordatoriosFijos(estado, hoy = hoyISO()) {
  if (!fechaISOValida(hoy)) return [];
  const [a0, m0, d0] = hoy.split('-').map(Number);
  const hoyMs = Date.UTC(a0, m0 - 1, d0);
  const resultado = [];
  for (const r of estado.recurrentes || []) {
    if (!r || !r.activo || r.tipo === 'ingreso') continue;
    const avisoDias = Number(r.avisoDias ?? 1);
    if (!Number.isInteger(avisoDias) || avisoDias < 0) continue;
    const mesesAdelante = Math.min(13, Math.ceil(avisoDias / 28) + 1);
    for (let offset = 0; offset <= mesesAdelante; offset++) {
      const base = new Date(a0, m0 - 1 + offset, 1);
      const anio = base.getFullYear();
      const mesNum = base.getMonth() + 1;
      const mes = `${anio}-${String(mesNum).padStart(2, '0')}`;
      const dias = ocurrenciasFijoMes(r, anio, mesNum);
      const pagos = Math.min(dias.length, pagosFijoMes(estado, r, mes).length);
      for (let k = pagos; k < dias.length; k++) {
        const dia = dias[k];
        const fechaMs = Date.UTC(anio, mesNum - 1, dia);
        const diasRestantes = Math.round((fechaMs - hoyMs) / 86400000);
        if (diasRestantes < 0 || diasRestantes > avisoDias) continue;
        resultado.push({
          recurrenteId: r.id,
          nombre: r.nombre,
          monto: Number(r.monto || 0),
          categoria: r.categoria || '',
          fecha: `${mes}-${String(dia).padStart(2, '0')}`,
          diasRestantes,
          avisoDias,
        });
      }
    }
  }
  return resultado.sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.nombre).localeCompare(String(b.nombre)));
}

export function disponibleActual(estado, mes = hoyISO().slice(0, 7)) {
  if (!usaPresupuesto(estado)) return balanceDelMes(estado, mes);
  const presupuesto = presupuestoMensual(estado, mes);
  const comprometido = comprometidoMes(estado, mes);
  const gastosVariables = sumaTipo(movsDelMes(estado, mes).filter((m) => !m.recurrenteId), 'gasto');
  return presupuesto - comprometido - gastosVariables;
}

export function disponibleReal(estado, mes = hoyISO().slice(0, 7)) {
  return disponibleActual(estado, mes) - reservaTotal(estado);
}

export function excesoReserva(estado, mes = hoyISO().slice(0, 7)) {
  return Math.max(0, reservaTotal(estado) - disponibleActual(estado, mes));
}

export function resumenAhorros(estado) {
  const metas = estado.metasAhorro || [];
  const activas = metas.filter((m) => m.estado === 'activa');
  const seguimiento = metas.filter((m) => m.modo === 'seguimiento').reduce((a, m) => a + saldoMeta(estado, m.id), 0);
  const reservado = reservaTotal(estado);
  return { totalSeguimiento: seguimiento, totalReservado: reservado, disponibleReal: disponibleReal(estado), metasActivas: activas.length };
}

function clonarEstado(estado) {
  return structuredClone(estado);
}

function asegurarColecciones(estado) {
  if (!Array.isArray(estado.metasAhorro)) estado.metasAhorro = [];
  if (!Array.isArray(estado.operacionesAhorro)) estado.operacionesAhorro = [];
  if (!Array.isArray(estado.eventosAhorro)) estado.eventosAhorro = [];
}

function nombreMetaUsado(estado, nombre, excluirId = null) {
  const n = String(nombre || '').trim().toLowerCase();
  return (estado.metasAhorro || []).some((m) => m.id !== excluirId && String(m.nombre || '').trim().toLowerCase() === n);
}

export function validarMetaDatos(estado, datos, excluirId = null) {
  const nombre = String(datos?.nombre || '').trim();
  if (!nombre) return 'El nombre de la meta no puede estar vacío.';
  if (nombreMetaUsado(estado, nombre, excluirId)) return 'Ya existe una meta con ese nombre.';
  const objetivo = Number(datos?.objetivo);
  if (!esEnteroPositivo(objetivo)) return 'El objetivo debe ser un entero mayor a cero.';
  if (!['seguimiento', 'reservado'].includes(datos?.modo)) return 'El modo de la meta no es válido.';
  return null;
}

export function crearMeta(estado, datos) {
  const base = clonarEstado(estado);
  asegurarColecciones(base);
  const err = validarMetaDatos(base, datos);
  if (err) return { error: err };
  const nombre = String(datos.nombre || '').trim();
  const objetivo = Math.round(Number(datos.objetivo));
  const montoInicial = datos.montoInicial === '' || datos.montoInicial == null ? 0 : Number(datos.montoInicial);
  if (montoInicial !== 0 && !esEnteroPositivo(montoInicial)) return { error: 'El monto inicial debe ser un entero mayor a cero.' };
  const ahora = hoyISO();
  const sello = new Date().toISOString();
  const meta = {
    id: uuid(), nombre, objetivo,
    modo: datos.modo,
    icono: datos.icono || null,
    color: datos.color || null,
    fechaObjetivo: datos.fechaObjetivo || null,
    descripcion: String(datos.descripcion || '').trim(),
    estado: 'activa',
    creadoEn: sello,
    actualizadoEn: ahora,
  };
  base.metasAhorro.push(meta);
  if (montoInicial > 0) {
    base.operacionesAhorro.push({
      id: uuid(), metaId: meta.id, tipo: 'aporte', monto: Math.round(montoInicial),
      fecha: datos.fechaInicial || ahora, descripcion: 'Aporte inicial', creadoEn: sello,
    });
  }
  if (meta.modo === 'reservado' && excesoReserva(base) > 0) {
    return { error: 'No hay dinero disponible suficiente para reservar ese monto inicial.' };
  }
  return { estado: base, meta };
}

export function puedeOperarMeta(meta) {
  if (!meta) return 'La meta no existe.';
  if (meta.estado !== 'activa') return 'Solo se pueden registrar operaciones en metas activas.';
  return null;
}

export function registrarOperacion(estado, datos) {
  const base = clonarEstado(estado);
  asegurarColecciones(base);
  const meta = metaPorId(base, datos.metaId);
  const errMeta = puedeOperarMeta(meta);
  if (errMeta) return { error: errMeta };
  const monto = Number(datos.monto);
  if (!esEnteroPositivo(monto)) return { error: 'El monto debe ser un entero mayor a cero.' };
  if (!['aporte', 'retiro'].includes(datos.tipo)) return { error: 'Tipo de operación inválido.' };
  if (datos.tipo === 'retiro' && monto > saldoMeta(base, meta.id)) return { error: 'El retiro no puede ser mayor al saldo de la meta.' };
  const op = {
    id: uuid(), metaId: meta.id, tipo: datos.tipo, monto: Math.round(monto),
    fecha: datos.fecha || hoyISO(), descripcion: String(datos.descripcion || '').trim(),
    creadoEn: new Date().toISOString(),
  };
  if (datos.esResolucion) op.esResolucion = true;
  if (datos.referencia) op.referencia = datos.referencia;
  base.operacionesAhorro.push(op);
  meta.actualizadoEn = hoyISO();
  if (meta.modo === 'reservado' && excesoReserva(base) > 0) {
    return { error: 'No hay dinero disponible suficiente para esa reserva.' };
  }
  return { estado: base, operacion: op };
}

export function transferirAhorro(estado, datos) {
  const base = clonarEstado(estado);
  asegurarColecciones(base);
  const origen = metaPorId(base, datos.origenId);
  const destino = metaPorId(base, datos.destinoId);
  if (!origen || !destino) return { error: 'La meta de origen o destino no existe.' };
  if (origen.id === destino.id) return { error: 'La meta destino debe ser distinta del origen.' };
  if (origen.modo !== 'reservado') return { error: 'Solo se puede transferir desde metas en modo reservado.' };
  if (destino.modo !== 'reservado') return { error: 'La meta destino debe estar en modo reservado.' };
  if (destino.estado !== 'activa') return { error: 'La meta destino debe estar activa.' };
  if (origen.estado === 'archivada') return { error: 'No se puede transferir desde una meta archivada.' };
  const esResolucion = !!datos.esResolucion;
  if (!esResolucion && origen.estado !== 'activa') return { error: 'Solo se puede transferir desde metas activas (salvo resolución de saldo al archivar).' };
  const monto = Number(datos.monto);
  if (!esEnteroPositivo(monto)) return { error: 'El monto debe ser un entero mayor a cero.' };
  if (monto > saldoMeta(base, origen.id)) return { error: 'El monto supera el saldo disponible en la meta de origen.' };
  const referencia = datos.referencia || `transfer-${uuid()}`;
  const fecha = datos.fecha || hoyISO();
  const ahora = hoyISO();
  const sello = new Date().toISOString();
  const retiro = { id: uuid(), metaId: origen.id, tipo: 'retiro', monto: Math.round(monto), fecha, descripcion: String(datos.descripcion || 'Transferencia de ahorro'), creadoEn: sello, referencia };
  const aporte = { id: uuid(), metaId: destino.id, tipo: 'aporte', monto: Math.round(monto), fecha, descripcion: String(datos.descripcion || 'Transferencia de ahorro'), creadoEn: sello, referencia };
  if (esResolucion) { retiro.esResolucion = true; aporte.esResolucion = true; }
  base.operacionesAhorro.push(retiro, aporte);
  origen.actualizadoEn = ahora;
  destino.actualizadoEn = ahora;
  // ReservaTotal no cambia (sale de una reservada y entra a otra reservada), pero validamos por seguridad.
  if (excesoReserva(base) > 0) return { error: 'La transferencia dejaría las reservas por encima del disponible.' };
  return { estado: base, retiro, aporte, referencia };
}

export function convertirModoMeta(estado, datos) {
  const base = clonarEstado(estado);
  asegurarColecciones(base);
  const meta = metaPorId(base, datos.metaId);
  if (!meta) return { error: 'La meta no existe.' };
  if (meta.estado === 'archivada') return { error: 'No se puede convertir el modo de una meta archivada.' };
  const modoNuevo = datos.modoNuevo;
  if (!['seguimiento', 'reservado'].includes(modoNuevo)) return { error: 'Modo inválido.' };
  if (meta.modo === modoNuevo) return { error: 'La meta ya está en ese modo.' };
  const saldoAfectado = saldoMeta(base, meta.id);
  const modoAnterior = meta.modo;
  meta.modo = modoNuevo;
  meta.actualizadoEn = hoyISO();
  if (excesoReserva(base) > 0) {
    return { error: 'No hay dinero disponible suficiente para reservar el saldo de esta meta.' };
  }
  const evento = {
    id: uuid(), metaId: meta.id, modoAnterior, modoNuevo,
    saldoAfectado, fecha: datos.fecha || hoyISO(), creadoEn: new Date().toISOString(),
    descripcion: String(datos.descripcion || (modoNuevo === 'reservado' ? 'Conversión a reservado' : 'Conversión a seguimiento')),
  };
  base.eventosAhorro.push(evento);
  return { estado: base, evento, saldoAfectado, disponibleReal: disponibleReal(base) };
}

export function cambiarEstadoMeta(estado, metaId, nuevoEstadoMeta, fecha = hoyISO()) {
  const base = clonarEstado(estado);
  asegurarColecciones(base);
  const meta = metaPorId(base, metaId);
  if (!meta) return { error: 'La meta no existe.' };
  const actual = meta.estado;
  const permitidos = {
    activa: ['pausada', 'completada', 'archivada'],
    pausada: ['activa', 'archivada'],
    completada: ['activa', 'archivada'],
    archivada: [],
  };
  if (!(permitidos[actual] || []).includes(nuevoEstadoMeta)) {
    return { error: 'No se puede cambiar la meta a ese estado.' };
  }
  if (nuevoEstadoMeta === 'archivada') {
    if (meta.modo === 'reservado' && saldoMeta(base, meta.id) > 0) {
      return { error: 'Debés resolver el saldo reservado antes de archivar (liberar o transferir).' };
    }
  }
  meta.estado = nuevoEstadoMeta;
  meta.actualizadoEn = fecha;
  return { estado: base, meta };
}

export function eliminarMeta(estado, metaId) {
  const base = clonarEstado(estado);
  asegurarColecciones(base);
  const meta = metaPorId(base, metaId);
  if (!meta) return { error: 'La meta no existe.' };
  if (meta.modo === 'reservado' && saldoMeta(base, metaId) > 0) {
    return { error: 'No se puede eliminar una meta reservada con saldo. Liberá o transferí el saldo primero.' };
  }
  base.metasAhorro = base.metasAhorro.filter((m) => m.id !== metaId);
  base.operacionesAhorro = base.operacionesAhorro.filter((o) => o.metaId !== metaId);
  base.eventosAhorro = base.eventosAhorro.filter((e) => e.metaId !== metaId);
  return { estado: base };
}

export function liberarSaldoParaArchivar(estado, metaId, fecha = hoyISO()) {
  const base = clonarEstado(estado);
  asegurarColecciones(base);
  const meta = metaPorId(base, metaId);
  if (!meta) return { error: 'La meta no existe.' };
  if (meta.estado === 'archivada') return { error: 'La meta ya está archivada.' };
  if (!['activa', 'pausada', 'completada'].includes(meta.estado)) return { error: 'Estado de meta inválido.' };
  if (meta.modo !== 'reservado') return { error: 'Solo las metas reservadas requieren liberar saldo.' };
  const saldo = saldoMeta(base, meta.id);
  if (saldo <= 0) return { error: 'La meta no tiene saldo reservado para liberar.' };
  const op = {
    id: uuid(), metaId: meta.id, tipo: 'retiro', monto: Math.round(saldo),
    fecha, descripcion: 'Resolución de saldo para archivar', creadoEn: new Date().toISOString(), esResolucion: true,
  };
  base.operacionesAhorro.push(op);
  meta.actualizadoEn = fecha;
  return { estado: base, operacion: op };
}

// --- Validación de datos importados ---
const ORIGENES_MOV = new Set(['manual', 'ticket', 'recurrente']);
const CONFIANZAS_MOV = new Set(['confirmado', 'revisado']);
const TIPOS_RECURRENTE = new Set(['fijo', 'variable', 'suscripcion', 'ingreso']);
const FRECUENCIAS_VALIDAS = new Set([...Object.keys(FRECUENCIAS), 'cada_x_dias']);
const MODOS_META = new Set(['seguimiento', 'reservado']);
const ESTADOS_META = new Set(['activa', 'pausada', 'completada', 'archivada']);

export function fechaISOValida(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(a, m - 1, d);
  return dt.getFullYear() === a && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function validarMovimientoImportado(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  if (typeof m.id !== 'string' || !m.id.trim()) return null;
  const monto = Number(m.monto);
  if (!Number.isInteger(monto) || monto <= 0) return null;
  if (m.tipo !== 'gasto' && m.tipo !== 'ingreso') return null;
  if (!fechaISOValida(m.fecha)) return null;
  if (m.origen !== undefined && !ORIGENES_MOV.has(m.origen)) return null;
  if (m.confianza !== undefined && !CONFIANZAS_MOV.has(m.confianza)) return null;
  if (m.categoria !== undefined && (typeof m.categoria !== 'string' || !m.categoria.trim())) return null;
  if (m.comercio !== undefined && typeof m.comercio !== 'string') return null;
  return {
    ...m,
    id: m.id.trim(),
    monto: Math.round(monto),
    origen: m.origen || 'manual',
    confianza: m.confianza || 'confirmado',
    comercio: typeof m.comercio === 'string' ? m.comercio.trim() : '',
    categoria: typeof m.categoria === 'string' && m.categoria.trim() ? m.categoria.trim() : 'Otro',
    notas: typeof m.notas === 'string' ? m.notas : '',
  };
}

export function validarRecurrenteImportado(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (typeof r.id !== 'string' || !r.id.trim()) return null;
  const nombre = typeof r.nombre === 'string' ? r.nombre.trim() : '';
  if (!nombre) return null;
  const monto = Number(r.monto);
  if (!Number.isInteger(monto) || monto <= 0) return null;
  if (!TIPOS_RECURRENTE.has(r.tipo)) return null;
  if (!FRECUENCIAS_VALIDAS.has(r.frecuencia)) return null;
  const diaPago = Number(r.diaPago);
  if (!Number.isInteger(diaPago)) return null;
  if (r.frecuencia === 'semanal' && (diaPago < 1 || diaPago > 7)) return null;
  if (r.frecuencia === 'quincenal' && (diaPago < 1 || diaPago > 15)) return null;
  if (r.frecuencia === 'cada_x_dias') {
    const cada = Number(r.cadaXdias);
    if (!Number.isInteger(cada) || cada < 1 || diaPago < 1 || diaPago > 31) return null;
  } else if (!(diaPago === -1 || (diaPago >= 1 && diaPago <= 31))) {
    return null;
  }
  let avisoDias = 1;
  if (r.avisoDias !== undefined && r.avisoDias !== null && r.avisoDias !== '') {
    avisoDias = Number(r.avisoDias);
    if (!Number.isInteger(avisoDias) || avisoDias < -1 || avisoDias > 365) return null;
  }
  return {
    ...r,
    id: r.id.trim(),
    nombre,
    monto: Math.round(monto),
    diaPago,
    avisoDias,
    categoria: typeof r.categoria === 'string' && r.categoria.trim() ? r.categoria.trim() : 'Otro',
    comercio: typeof r.comercio === 'string' ? r.comercio.trim() : '',
    notas: typeof r.notas === 'string' ? r.notas : '',
    activo: r.activo !== false,
    autoPost: !!r.autoPost,
  };
}

function metaImportadaValida(m) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !m.id.trim()) return false;
  if (typeof m.nombre !== 'string' || !m.nombre.trim()) return false;
  const objetivo = Number(m.objetivo);
  if (!Number.isInteger(objetivo) || objetivo <= 0) return false;
  return MODOS_META.has(m.modo) && ESTADOS_META.has(m.estado);
}

function operacionImportadaValida(o) {
  if (!o || typeof o !== 'object' || typeof o.id !== 'string' || !o.id.trim()) return false;
  if (typeof o.metaId !== 'string' || !o.metaId.trim()) return false;
  if (o.tipo !== 'aporte' && o.tipo !== 'retiro') return false;
  const monto = Number(o.monto);
  if (!Number.isInteger(monto) || monto <= 0) return false;
  return fechaISOValida(o.fecha);
}

function eventoImportadoValido(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !e.id.trim()) return false;
  if (typeof e.metaId !== 'string' || !e.metaId.trim()) return false;
  if (!MODOS_META.has(e.modoAnterior) || !MODOS_META.has(e.modoNuevo)) return false;
  return Number.isFinite(Number(e.saldoAfectado)) && Number(e.saldoAfectado) >= 0;
}

export function validarImportacionAhorros(datos, estadoActual) {
  const rawMetas = Array.isArray(datos?.metasAhorro) ? datos.metasAhorro : [];
  const rawOps = Array.isArray(datos?.operacionesAhorro) ? datos.operacionesAhorro : [];
  const rawEventos = Array.isArray(datos?.eventosAhorro) ? datos.eventosAhorro : [];
  const metas = rawMetas.filter(metaImportadaValida);
  const ops = rawOps.filter(operacionImportadaValida);
  const eventos = rawEventos.filter(eventoImportadoValido);
  const invalidosAhorro = (rawMetas.length - metas.length) + (rawOps.length - ops.length) + (rawEventos.length - eventos.length);
  const idsMetas = new Set([...(estadoActual.metasAhorro || []).map((m) => m.id), ...metas.map((m) => m.id)]);
  const huerfanas = ops.filter((o) => !idsMetas.has(o.metaId));
  // consistencia de transferencias: si una op tiene referencia, su par debe existir
  // en metas distintas, con un retiro y un aporte del mismo monto.
  const porRef = new Map();
  for (const o of ops) {
    if (!o?.referencia) continue;
    if (!porRef.has(o.referencia)) porRef.set(o.referencia, []);
    porRef.get(o.referencia).push(o);
  }
  const transferenciasRotas = [];
  for (const [ref, grupo] of porRef.entries()) {
    if (grupo.length !== 2) { transferenciasRotas.push(ref); continue; }
    const tipos = grupo.map((x) => x.tipo).sort().join(',');
    const montos = new Set(grupo.map((x) => Number(x.monto)));
    const metasDistintas = grupo[0].metaId !== grupo[1].metaId;
    if (tipos !== 'aporte,retiro' || montos.size !== 1 || !metasDistintas) transferenciasRotas.push(ref);
  }
  return { metas, ops, eventos, huerfanas, transferenciasRotas, invalidosAhorro };
}

export function fusionarAhorros(estadoActual, datos) {
  const base = clonarEstado(estadoActual);
  asegurarColecciones(base);
  const { metas, ops, eventos, huerfanas, transferenciasRotas, invalidosAhorro } = validarImportacionAhorros(datos, base);
  const metasIds = new Set(base.metasAhorro.map((m) => m.id));
  const opsIds = new Set(base.operacionesAhorro.map((o) => o.id));
  const evIds = new Set(base.eventosAhorro.map((e) => e.id));
  metas.forEach((m) => { if (m && m.id && !metasIds.has(m.id)) { base.metasAhorro.push(m); metasIds.add(m.id); } });
  const idsMetasFinal = new Set(base.metasAhorro.map((m) => m.id));
  const opsImportables = [];
  for (const o of ops) {
    if (!o || !o.id || opsIds.has(o.id)) continue;
    if (!idsMetasFinal.has(o.metaId)) continue;
    if (o.referencia && transferenciasRotas.includes(o.referencia)) continue;
    opsImportables.push(o);
    opsIds.add(o.id);
  }
  opsImportables.forEach((o) => { base.operacionesAhorro.push(o); });
  eventos.forEach((e) => { if (e && e.id && !evIds.has(e.id) && idsMetasFinal.has(e.metaId)) { base.eventosAhorro.push(e); evIds.add(e.id); } });
  return { estado: base, huerfanas, transferenciasRotas, invalidosAhorro };
}

