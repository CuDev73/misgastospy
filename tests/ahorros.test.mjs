import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoInicial, normalizarEstado,
  saldoMeta, progresoMeta, restanteMeta, reservaTotal, disponibleActual, disponibleReal, excesoReserva,
  presupuestoMensual,
  crearMeta, registrarOperacion, transferirAhorro, convertirModoMeta,
  cambiarEstadoMeta, liberarSaldoParaArchivar, fusionarAhorros,
  resumenAhorros,
} from '../js/calculos.js';

function baseEstado() {
  const e = estadoInicial();
  e.settings.presupuesto = 2000000;
  e.movimientos = [];
  e.recurrentes = [];
  return e;
}

function agregarMovimientoManual(e, { tipo='gasto', monto=0, fecha='2026-12-01', recurrenteId=null }) {
  e.movimientos.push({ id: `m-${Math.random()}`, tipo, monto, fecha, comercio:'x', categoria:'Otro', origen:'manual', recurrenteId });
}

test('normalizarEstado agrega colecciones de ahorro vacías para respaldos viejos', () => {
  const e = normalizarEstado({ settings: {}, movimientos: [], recurrentes: [], categorias: [] });
  assert.deepEqual(e.metasAhorro, []);
  assert.deepEqual(e.operacionesAhorro, []);
  assert.deepEqual(e.eventosAhorro, []);
});

test('estadoInicial incluye colecciones de ahorro', () => {
  const e = estadoInicial();
  assert.ok(Array.isArray(e.metasAhorro));
  assert.ok(Array.isArray(e.operacionesAhorro));
  assert.ok(Array.isArray(e.eventosAhorro));
});

test('saldo/progreso/restante y tope visual al 100%', () => {
  const e = baseEstado();
  const r = crearMeta(e, { nombre: 'Viaje', objetivo: 100000, modo: 'seguimiento' });
  assert.equal(r.error, undefined);
  let est = r.estado;
  const id = r.meta.id;
  est = registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 50000, fecha: '2026-12-01' }).estado;
  assert.equal(saldoMeta(est, id), 50000);
  assert.equal(progresoMeta(est, est.metasAhorro[0]), 50);
  assert.equal(restanteMeta(est, est.metasAhorro[0]), 50000);
  est = registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 80000, fecha: '2026-12-02' }).estado;
  assert.equal(saldoMeta(est, id), 130000);
  assert.equal(progresoMeta(est, est.metasAhorro[0]), 100); // tope visual
  assert.equal(restanteMeta(est, est.metasAhorro[0]), 0);
});

test('ejemplo de la spec: DisponibleReal = DisponibleActual - ReservaTotal (seguimiento no afecta)', () => {
  const e = baseEstado();
  // sin movimientos/fijos => DisponibleActual = 2.000.000
  const r1 = crearMeta(e, { nombre: 'Seguimiento', objetivo: 1000000, modo: 'seguimiento', montoInicial: 500000 });
  assert.equal(r1.error, undefined);
  let est = r1.estado;
  const r2 = crearMeta(est, { nombre: 'Reservado', objetivo: 1000000, modo: 'reservado', montoInicial: 300000 });
  assert.equal(r2.error, undefined);
  est = r2.estado;
  assert.equal(disponibleActual(est), 2000000);
  assert.equal(reservaTotal(est), 300000);
  assert.equal(disponibleReal(est), 1700000);
  assert.equal(excesoReserva(est), 0);
});

test('meta reservada no puede exceder disponible (monto inicial)', () => {
  const e = baseEstado();
  e.settings.presupuesto = 100000;
  const r = crearMeta(e, { nombre: 'Grande', objetivo: 500000, modo: 'reservado', montoInicial: 150000 });
  assert.ok(r.error);
});

test('aporte reservado que excede disponible falla y no muta el original', () => {
  const e = baseEstado();
  e.settings.presupuesto = 100000;
  const r = crearMeta(e, { nombre: 'R', objetivo: 500000, modo: 'reservado', montoInicial: 80000 });
  let est = r.estado;
  const r2 = registrarOperacion(est, { metaId: r.meta.id, tipo: 'aporte', monto: 30000, fecha: '2026-12-01' });
  assert.ok(r2.error);
  assert.equal(saldoMeta(est, r.meta.id), 80000); // original intacto
});

test('validaciones: monto 0/negativo/no entero, retiro > saldo, meta no activa', () => {
  const e = baseEstado();
  const r = crearMeta(e, { nombre: 'V', objetivo: 100000, modo: 'seguimiento', montoInicial: 50000 });
  let est = r.estado;
  const id = r.meta.id;
  assert.ok(registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 0, fecha: '2026-12-01' }).error);
  assert.ok(registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: -1, fecha: '2026-12-01' }).error);
  assert.ok(registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 1000.5, fecha: '2026-12-01' }).error);
  assert.ok(registrarOperacion(est, { metaId: id, tipo: 'retiro', monto: 80000, fecha: '2026-12-01' }).error);

  const pausada = cambiarEstadoMeta(est, id, 'pausada').estado;
  assert.ok(registrarOperacion(pausada, { metaId: id, tipo: 'aporte', monto: 1000, fecha: '2026-12-01' }).error);
});

test('dos operaciones idénticas son legítimas (sin dedupe por contenido)', () => {
  const e = baseEstado();
  const r = crearMeta(e, { nombre: 'V', objetivo: 100000, modo: 'seguimiento' });
  let est = r.estado;
  const id = r.meta.id;
  const a = registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 10000, fecha: '2026-12-01', descripcion: 'igual' });
  est = a.estado;
  const b = registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 10000, fecha: '2026-12-01', descripcion: 'igual' });
  est = b.estado;
  assert.equal(saldoMeta(est, id), 20000);
  assert.equal(est.operacionesAhorro.length, 2);
  assert.notEqual(est.operacionesAhorro[0].id, est.operacionesAhorro[1].id);
});

test('conversión seguimiento -> reservado valida disponible y registra evento', () => {
  const e = baseEstado();
  e.settings.presupuesto = 100000;
  const r = crearMeta(e, { nombre: 'S', objetivo: 200000, modo: 'seguimiento', montoInicial: 80000 });
  let est = r.estado;
  const id = r.meta.id;
  const conv = convertirModoMeta(est, { metaId: id, modoNuevo: 'reservado', fecha: '2026-12-02', descripcion: 'test' });
  assert.equal(conv.error, undefined);
  est = conv.estado;
  assert.equal(est.metasAhorro[0].modo, 'reservado');
  assert.equal(est.eventosAhorro.length, 1);
  assert.equal(est.eventosAhorro[0].modoAnterior, 'seguimiento');
  assert.equal(est.eventosAhorro[0].modoNuevo, 'reservado');
  assert.equal(est.eventosAhorro[0].saldoAfectado, 80000);
  // no disponible suficiente
  const e2 = baseEstado();
  e2.settings.presupuesto = 50000;
  const r2 = crearMeta(e2, { nombre: 'S2', objetivo: 200000, modo: 'seguimiento', montoInicial: 80000 });
  const conv2 = convertirModoMeta(r2.estado, { metaId: r2.meta.id, modoNuevo: 'reservado', fecha: '2026-12-02' });
  assert.ok(conv2.error);
});

test('conversión reservado -> seguimiento libera la reserva', () => {
  const e = baseEstado();
  e.settings.presupuesto = 100000;
  const r = crearMeta(e, { nombre: 'R', objetivo: 200000, modo: 'reservado', montoInicial: 80000 });
  let est = r.estado;
  assert.equal(disponibleReal(est), 20000);
  const conv = convertirModoMeta(est, { metaId: r.meta.id, modoNuevo: 'seguimiento', fecha: '2026-12-02' });
  est = conv.estado;
  assert.equal(reservaTotal(est), 0);
  assert.equal(disponibleReal(est), 100000);
  assert.equal(est.eventosAhorro[0].modoAnterior, 'reservado');
});

test('transferencia normal mueve saldo entre metas reservadas activas y conserva ReservaTotal', () => {
  const e = baseEstado();
  e.settings.presupuesto = 500000;
  let est = crearMeta(e, { nombre: 'A', objetivo: 300000, modo: 'reservado', montoInicial: 100000 }).estado;
  const idA = est.metasAhorro[0].id;
  est = crearMeta(est, { nombre: 'B', objetivo: 300000, modo: 'reservado', montoInicial: 50000 }).estado;
  const idB = est.metasAhorro.find((m) => m.nombre === 'B').id;
  const antes = reservaTotal(est);
  const t = transferirAhorro(est, { origenId: idA, destinoId: idB, monto: 40000, fecha: '2026-12-01' });
  assert.equal(t.error, undefined);
  est = t.estado;
  assert.equal(saldoMeta(est, idA), 60000);
  assert.equal(saldoMeta(est, idB), 90000);
  assert.equal(reservaTotal(est), antes);
  assert.equal(t.retiro.referencia, t.aporte.referencia);
});

test('transferencia rechaza origen seguimiento y destino no activo/no reservado', () => {
  const e = baseEstado();
  e.settings.presupuesto = 500000;
  let est = crearMeta(e, { nombre: 'Seg', objetivo: 300000, modo: 'seguimiento', montoInicial: 100000 }).estado;
  const idSeg = est.metasAhorro[0].id;
  est = crearMeta(est, { nombre: 'Res', objetivo: 300000, modo: 'reservado', montoInicial: 50000 }).estado;
  const idRes = est.metasAhorro.find((m) => m.nombre === 'Res').id;
  assert.ok(transferirAhorro(est, { origenId: idSeg, destinoId: idRes, monto: 10000 }).error);
  // destino pausado
  const pausada = cambiarEstadoMeta(est, idRes, 'pausada').estado;
  const est2 = crearMeta(pausada, { nombre: 'Res2', objetivo: 300000, modo: 'reservado', montoInicial: 10000 }).estado;
  const idRes2 = est2.metasAhorro.find((m) => m.nombre === 'Res2').id;
  assert.ok(transferirAhorro(est2, { origenId: idRes2, destinoId: idRes, monto: 1000 }).error);
});

test('transferencia de resolución permite origen pausada/completada pero no archivada', () => {
  const e = baseEstado();
  e.settings.presupuesto = 500000;
  let est = crearMeta(e, { nombre: 'Origen', objetivo: 300000, modo: 'reservado', montoInicial: 100000 }).estado;
  const idO = est.metasAhorro[0].id;
  est = crearMeta(est, { nombre: 'Destino', objetivo: 300000, modo: 'reservado' }).estado;
  const idD = est.metasAhorro.find((m) => m.nombre === 'Destino').id;
  est = cambiarEstadoMeta(est, idO, 'pausada').estado;
  const t = transferirAhorro(est, { origenId: idO, destinoId: idD, monto: 100000, esResolucion: true });
  assert.equal(t.error, undefined);
  est = t.estado;
  assert.equal(saldoMeta(est, idO), 0);
  assert.equal(saldoMeta(est, idD), 100000);
  assert.equal(est.metasAhorro.find((m) => m.id === idO).estado, 'pausada'); // no reactivada
  // archivada no
  est = cambiarEstadoMeta(est, idD, 'completada').estado;
  // no transferir DESDE archivada (forzamos estado)
  const estArch = structuredClone(est);
  estArch.metasAhorro.find((m) => m.id === idD).estado = 'archivada';
  assert.ok(transferirAhorro(estArch, { origenId: idD, destinoId: idO, monto: 1, esResolucion: true }).error);
});

test('liberar saldo para archivar no cambia estado y marca esResolucion', () => {
  const e = baseEstado();
  e.settings.presupuesto = 500000;
  let est = crearMeta(e, { nombre: 'R', objetivo: 300000, modo: 'reservado', montoInicial: 100000 }).estado;
  const id = est.metasAhorro[0].id;
  est = cambiarEstadoMeta(est, id, 'pausada').estado;
  const lib = liberarSaldoParaArchivar(est, id, '2026-12-05');
  assert.equal(lib.error, undefined);
  est = lib.estado;
  assert.equal(saldoMeta(est, id), 0);
  assert.equal(est.metasAhorro[0].estado, 'pausada');
  const op = est.operacionesAhorro.at(-1);
  assert.equal(op.esResolucion, true);
  assert.equal(op.tipo, 'retiro');
  assert.equal(op.monto, 100000);
});

test('no se puede archivar meta reservada con saldo, sí después de resolver', () => {
  const e = baseEstado();
  e.settings.presupuesto = 500000;
  let est = crearMeta(e, { nombre: 'R', objetivo: 300000, modo: 'reservado', montoInicial: 100000 }).estado;
  const id = est.metasAhorro[0].id;
  assert.ok(cambiarEstadoMeta(est, id, 'archivada').error);
  est = liberarSaldoParaArchivar(est, id).estado;
  const ar = cambiarEstadoMeta(est, id, 'archivada');
  assert.equal(ar.error, undefined);
  assert.equal(ar.estado.metasAhorro[0].estado, 'archivada');
});

test('completar es explícito y no bloquea saldo; reabrir permite operar', () => {
  const e = baseEstado();
  let est = crearMeta(e, { nombre: 'C', objetivo: 1000, modo: 'seguimiento', montoInicial: 1000 }).estado;
  const id = est.metasAhorro[0].id;
  assert.equal(est.metasAhorro[0].estado, 'activa'); // no auto-completada
  est = cambiarEstadoMeta(est, id, 'completada').estado;
  assert.ok(registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 100, fecha: '2026-12-01' }).error);
  est = cambiarEstadoMeta(est, id, 'activa').estado; // reabrir
  const op = registrarOperacion(est, { metaId: id, tipo: 'aporte', monto: 100, fecha: '2026-12-01' });
  assert.equal(op.error, undefined);
});

test('fusión de import: no duplica, ignora huérfanas y transferencias rotas', () => {
  const e = baseEstado();
  let est = crearMeta(e, { nombre: 'A', objetivo: 1000, modo: 'seguimiento' }).estado;
  const idA = est.metasAhorro[0].id;
  const datos = {
    metasAhorro: [{ id: idA, nombre: 'A', objetivo: 1000, modo: 'seguimiento', estado: 'activa' }, { id: 'm2', nombre: 'B', objetivo: 1000, modo: 'seguimiento', estado: 'activa' }],
    operacionesAhorro: [
      { id: 'o1', metaId: idA, tipo: 'aporte', monto: 100, fecha: '2026-12-01' },
      { id: 'o1', metaId: idA, tipo: 'aporte', monto: 100, fecha: '2026-12-01' }, // dup
      { id: 'o2', metaId: 'no-existe', tipo: 'aporte', monto: 100, fecha: '2026-12-01' }, // huérfana
      { id: 'o3', metaId: 'm2', tipo: 'aporte', monto: 50, fecha: '2026-12-01', referencia: 't1' }, // transferencia rota (sin par)
    ],
    eventosAhorro: [{ id: 'e1', metaId: idA, modoAnterior: 'seguimiento', modoNuevo: 'reservado', saldoAfectado: 0, fecha: '2026-12-01' }],
  };
  const f = fusionarAhorros(est, datos);
  est = f.estado;
  assert.equal(est.metasAhorro.length, 2);
  assert.equal(est.operacionesAhorro.filter((o) => o.id === 'o1').length, 1);
  assert.equal(f.huerfanas.length, 1);
  assert.equal(f.transferenciasRotas.length, 1);
  assert.ok(!est.operacionesAhorro.some((o) => o.id === 'o3')); // rota no incorporada
  assert.equal(est.eventosAhorro.length, 1);
});

test('presupuestoMensual usa el presupuesto; si es 0, el ingreso mensual o los ingresos del mes', () => {
  const e = baseEstado();
  e.settings.presupuesto = 0;
  e.settings.ingresoMensual = 0;
  assert.equal(presupuestoMensual(e, '2026-12'), 0);
  e.settings.ingresoMensual = 2500000;
  assert.equal(presupuestoMensual(e, '2026-12'), 2500000);
  assert.equal(disponibleActual(e, '2026-12'), 2500000);
  agregarMovimientoManual(e, { tipo: 'ingreso', monto: 3000000, fecha: '2026-12-01' });
  assert.equal(presupuestoMensual(e, '2026-12'), 3000000);
  e.settings.ingresoMensual = 0;
  assert.equal(presupuestoMensual(e, '2026-12'), 3000000);
  e.settings.presupuesto = 1000000;
  assert.equal(presupuestoMensual(e, '2026-12'), 1000000);
});

test('fusión de import: descarta registros de ahorro con esquema inválido y los cuenta', () => {
  const e = baseEstado();
  const datos = {
    metasAhorro: [{ id: 'm1', nombre: 'A', objetivo: 0, modo: 'seguimiento', estado: 'activa' }], // objetivo inválido
    operacionesAhorro: [{ id: 'o1', metaId: 'm1', tipo: 'aporte', monto: 100, fecha: '2026-13-01' }], // fecha inválida
    eventosAhorro: [{ id: 'e1', metaId: 'm1', modoAnterior: 'seguimiento', modoNuevo: 'otro', saldoAfectado: 0 }],
  };
  const f = fusionarAhorros(e, datos);
  assert.equal(f.invalidosAhorro, 3);
  assert.equal(f.estado.metasAhorro.length, 0);
  assert.equal(f.estado.operacionesAhorro.length, 0);
  assert.equal(f.estado.eventosAhorro.length, 0);
});

test('fusionarAhorros rechaza transferencia entre la misma meta', () => {
  const e = baseEstado();
  const datos = {
    metasAhorro: [{ id: 'm1', nombre: 'A', objetivo: 1000, modo: 'reservado', estado: 'activa' }],
    operacionesAhorro: [
      { id: 'o1', metaId: 'm1', tipo: 'retiro', monto: 100, fecha: '2026-12-01', referencia: 't1' },
      { id: 'o2', metaId: 'm1', tipo: 'aporte', monto: 100, fecha: '2026-12-01', referencia: 't1' },
    ],
  };
  const f = fusionarAhorros(e, datos);
  assert.equal(f.metasAhorro, undefined); // no expone metas sueltas
  assert.equal(f.estado.metasAhorro.length, 1);
  assert.equal(f.operacionesAhorro, undefined);
  assert.equal(f.estado.operacionesAhorro.length, 0);
  assert.deepEqual(f.transferenciasRotas, ['t1']);
});

test('resumenAhorros calcula totales', () => {
  const e = baseEstado();
  e.settings.presupuesto = 500000;
  let est = crearMeta(e, { nombre: 'S', objetivo: 100000, modo: 'seguimiento', montoInicial: 10000 }).estado;
  est = crearMeta(est, { nombre: 'R', objetivo: 100000, modo: 'reservado', montoInicial: 20000 }).estado;
  const r = resumenAhorros(est);
  assert.equal(r.totalSeguimiento, 10000);
  assert.equal(r.totalReservado, 20000);
  assert.equal(r.disponibleReal, 480000);
  assert.equal(r.metasActivas, 2);
});
