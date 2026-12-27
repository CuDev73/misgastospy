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
      nombre: 'Mis gastos', modo: 'claro', paleta: 'quixotic', acento: '#0E8A47',
      icono: null, presupuesto: 0, presupuestosCategoria: {}, pin: null,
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
  return {
    settings: { ...base.settings, ...(datos.settings || {}) },
    movimientos: Array.isArray(datos.movimientos) ? datos.movimientos : [],
    recurrentes: Array.isArray(datos.recurrentes) ? datos.recurrentes : [],
    categorias: Array.isArray(datos.categorias) ? datos.categorias : base.categorias,
    metasAhorro: Array.isArray(datos.metasAhorro) ? datos.metasAhorro : [],
    operacionesAhorro: Array.isArray(datos.operacionesAhorro) ? datos.operacionesAhorro : [],
    eventosAhorro: Array.isArray(datos.eventosAhorro) ? datos.eventosAhorro : [],
  };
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
export function crearCategoria(estado, nombre, tipo) {
  const n = String(nombre || '').trim();
  if (!n || !['gasto', 'ingreso'].includes(tipo)) return null;
  if (todasCategorias(estado).some((c) => c.nombre === n)) return null;
  const cat = { id: uuid(), nombre: n, tipo, activo: true, icono: null, color: null };
  (estado.categorias || (estado.categorias = [])).push(cat);
  return cat;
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

export function disponibleActual(estado, mes = hoyISO().slice(0, 7)) {
  const presupuesto = Number(estado.settings?.presupuesto || 0);
  const comprometido = comprometidoMes(estado);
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
  const meta = {
    id: uuid(), nombre, objetivo,
    modo: datos.modo,
    icono: datos.icono || null,
    color: datos.color || null,
    fechaObjetivo: datos.fechaObjetivo || null,
    descripcion: String(datos.descripcion || '').trim(),
    estado: 'activa',
    creadoEn: ahora,
    actualizadoEn: ahora,
  };
  base.metasAhorro.push(meta);
  if (montoInicial > 0) {
    base.operacionesAhorro.push({
      id: uuid(), metaId: meta.id, tipo: 'aporte', monto: Math.round(montoInicial),
      fecha: datos.fechaInicial || ahora, descripcion: 'Aporte inicial', creadoEn: ahora,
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
    creadoEn: hoyISO(),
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
  const retiro = { id: uuid(), metaId: origen.id, tipo: 'retiro', monto: Math.round(monto), fecha, descripcion: String(datos.descripcion || 'Transferencia de ahorro'), creadoEn: ahora, referencia };
  const aporte = { id: uuid(), metaId: destino.id, tipo: 'aporte', monto: Math.round(monto), fecha, descripcion: String(datos.descripcion || 'Transferencia de ahorro'), creadoEn: ahora, referencia };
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
    saldoAfectado, fecha: datos.fecha || hoyISO(),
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
    fecha, descripcion: 'Resolución de saldo para archivar', creadoEn: fecha, esResolucion: true,
  };
  base.operacionesAhorro.push(op);
  meta.actualizadoEn = fecha;
  return { estado: base, operacion: op };
}

export function validarImportacionAhorros(datos, estadoActual) {
  const metas = Array.isArray(datos?.metasAhorro) ? datos.metasAhorro : [];
  const ops = Array.isArray(datos?.operacionesAhorro) ? datos.operacionesAhorro : [];
  const eventos = Array.isArray(datos?.eventosAhorro) ? datos.eventosAhorro : [];
  const idsMetas = new Set([...(estadoActual.metasAhorro || []).map((m) => m.id), ...metas.map((m) => m.id)]);
  const huerfanas = ops.filter((o) => !idsMetas.has(o.metaId));
  // consistencia de transferencias: si una op tiene referencia, su par debe existir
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
    if (tipos !== 'aporte,retiro' || montos.size !== 1) transferenciasRotas.push(ref);
  }
  return { metas, ops, eventos, huerfanas, transferenciasRotas };
}

export function fusionarAhorros(estadoActual, datos) {
  const base = clonarEstado(estadoActual);
  asegurarColecciones(base);
  const { metas, ops, eventos, huerfanas, transferenciasRotas } = validarImportacionAhorros(datos, base);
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
  return { estado: base, huerfanas, transferenciasRotas };
}

