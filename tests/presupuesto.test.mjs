import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoInicial, normalizarEstado, crearCategoria, renombrarCategoria,
  resumenPresupuestosCategoria, recordatoriosFijos, validarRecurrenteImportado,
  usaPresupuesto, balanceDelMes, presupuestoMensual, disponibleActual,
} from '../js/calculos.js';
import { formatearMiles, parsearMonto, etiquetaAviso } from '../js/ui.js';

function estadoConCategorias() {
  const e = estadoInicial();
  e.movimientos = [];
  e.recurrentes = [];
  return e;
}

test('formatearMiles y parsearMonto manejan puntos, ceros y límites', () => {
  assert.equal(formatearMiles('100000'), '100.000');
  assert.equal(formatearMiles('0001000'), '1.000');
  assert.equal(formatearMiles(''), '');
  assert.equal(formatearMiles('abc'), '');
  assert.equal(formatearMiles('1234567890123'), '123.456.789.012');
  assert.equal(parsearMonto('100.000'), 100000);
  assert.equal(parsearMonto('Gs 1.250.000'), 1250000);
  assert.equal(parsearMonto('₲ 1.250.000'), 1250000);
  assert.equal(parsearMonto(''), 0);
  assert.equal(parsearMonto('0'), 0);
  assert.equal(parsearMonto(12500.4), 12500);
  assert.equal(etiquetaAviso(-1), 'Sin aviso');
  assert.equal(etiquetaAviso(0), 'El mismo día');
  assert.equal(etiquetaAviso(1), '1 día antes');
  assert.equal(etiquetaAviso(3), '3 días antes');
  assert.equal(etiquetaAviso(undefined), 'Sin aviso');
});

test('normalizarEstado asegura settings.presupuestosCategoria como mapa', () => {
  const e = normalizarEstado({ settings: { presupuestosCategoria: ['Alimentos'] } });
  assert.deepEqual(e.settings.presupuestosCategoria, {});
  const e2 = normalizarEstado({ settings: { presupuestosCategoria: { Alimentos: 500000 } } });
  assert.equal(e2.settings.presupuestosCategoria.Alimentos, 500000);
  const e3 = estadoInicial();
  assert.deepEqual(e3.settings.presupuestosCategoria, {});
});

test('renombrarCategoria migra la clave del presupuesto por categoría', () => {
  const e = estadoConCategorias();
  const cat = crearCategoria(e, 'Delivery', 'gasto');
  e.settings.presupuestosCategoria[cat.nombre] = 250000;
  const r = renombrarCategoria(e, cat.id, 'Comida a domicilio');
  assert.equal(r.error, undefined);
  assert.equal(r.estado.settings.presupuestosCategoria['Comida a domicilio'], 250000);
  assert.equal(r.estado.settings.presupuestosCategoria.Delivery, undefined);
  assert.equal(e.settings.presupuestosCategoria.Delivery, 250000, 'no debe mutar el estado original');
});

test('resumenPresupuestosCategoria calcula gastado, restante, progreso y exceso', () => {
  const e = estadoConCategorias();
  e.settings.presupuestosCategoria = { Alimentos: 100000, Transporte: 50000, Otro: 0 };
  e.movimientos = [
    { id: 'm1', tipo: 'gasto', monto: 40000, fecha: '2026-12-10', categoria: 'Alimentos' },
    { id: 'm2', tipo: 'gasto', monto: 15000, fecha: '2026-12-11', categoria: 'Alimentos' },
    { id: 'm3', tipo: 'gasto', monto: 70000, fecha: '2026-12-12', categoria: 'Transporte' },
    { id: 'm4', tipo: 'ingreso', monto: 999999, fecha: '2026-12-01', categoria: 'Alimentos' },
    { id: 'm5', tipo: 'gasto', monto: 99999, fecha: '2026-11-30', categoria: 'Alimentos' },
  ];
  const filas = resumenPresupuestosCategoria(e, '2026-12');
  assert.deepEqual(filas.map((f) => f.nombre), ['Alimentos', 'Transporte']);
  const ali = filas[0];
  assert.equal(ali.limite, 100000);
  assert.equal(ali.gastado, 55000);
  assert.equal(ali.restante, 45000);
  assert.equal(ali.excedido, false);
  assert.equal(ali.exceso, 0);
  assert.equal(Math.round(ali.progreso), 55);
  assert.equal(ali.activa, true);
  const trans = filas[1];
  assert.equal(trans.gastado, 70000);
  assert.equal(trans.restante, -20000);
  assert.equal(trans.excedido, true);
  assert.equal(trans.exceso, 20000);
  assert.equal(trans.progreso, 100);
});

test('recordatoriosFijos respeta avisoDias, pagos, pausados, ingresos y ventana', () => {
  const e = estadoConCategorias();
  e.recurrentes = [
    { id: 'r-hoy', nombre: 'Luz', monto: 100000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 28, activo: true, avisoDias: 0, categoria: 'Hogar' },
    { id: 'r-manana', nombre: 'Agua', monto: 50000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 29, activo: true, avisoDias: 1, categoria: 'Hogar' },
    { id: 'r-pasado', nombre: 'Internet', monto: 120000, tipo: 'suscripcion', frecuencia: 'mensual', diaPago: 29, activo: true, avisoDias: 1, categoria: 'Hogar' },
    { id: 'r-despues', nombre: 'Alquiler', monto: 1500000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 30, activo: true, avisoDias: 1, categoria: 'Hogar' },
    { id: 'r-sin', nombre: 'Gimnasio', monto: 200000, tipo: 'suscripcion', frecuencia: 'mensual', diaPago: 28, activo: true, avisoDias: -1, categoria: 'Suscripciones' },
    { id: 'r-pausado', nombre: 'Pausado', monto: 10000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 28, activo: false, avisoDias: 5, categoria: 'Otro' },
    { id: 'r-ingreso', nombre: 'Sueldo', monto: 3000000, tipo: 'ingreso', frecuencia: 'mensual', diaPago: 28, activo: true, avisoDias: 5, categoria: 'Sueldo' },
    { id: 'r-default', nombre: 'Default', monto: 20000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 29, activo: true, categoria: 'Otro' },
  ];
  e.movimientos = [
    { id: 'p1', tipo: 'gasto', monto: 120000, fecha: '2026-12-29', recurrenteId: 'r-pasado', categoria: 'Hogar' },
  ];
  const lista = recordatoriosFijos(e, '2026-12-28');
  const ids = lista.map((r) => r.recurrenteId);
  assert.ok(ids.includes('r-hoy'));
  assert.ok(ids.includes('r-manana'));
  assert.ok(ids.includes('r-default'));
  assert.ok(!ids.includes('r-pasado'), 'un fijo ya pagado no se recuerda');
  assert.ok(!ids.includes('r-despues'), 'fuera de la ventana de aviso');
  assert.ok(!ids.includes('r-sin'), 'sin aviso (-1) no se recuerda');
  assert.ok(!ids.includes('r-pausado'));
  assert.ok(!ids.includes('r-ingreso'));
  const hoy = lista.find((r) => r.recurrenteId === 'r-hoy');
  assert.equal(hoy.diasRestantes, 0);
  assert.equal(hoy.fecha, '2026-12-28');
  const manana = lista.find((r) => r.recurrenteId === 'r-manana');
  assert.equal(manana.diasRestantes, 1);
  assert.equal(manana.fecha, '2026-12-29');
  const def = lista.find((r) => r.recurrenteId === 'r-default');
  assert.equal(def.avisoDias, 1);
  assert.equal(recordatoriosFijos(e, 'fecha-mala').length, 0);
});

test('recordatoriosFijos cruza fin de mes y avisos amplios', () => {
  const e = estadoConCategorias();
  e.recurrentes = [
    { id: 'r1', nombre: 'Mes que viene', monto: 1000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 5, activo: true, avisoDias: 15, categoria: 'Otro' },
    { id: 'r2', nombre: 'Muy lejos', monto: 1000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 20, activo: true, avisoDias: 15, categoria: 'Otro' },
  ];
  const lista = recordatoriosFijos(e, '2026-12-28');
  assert.deepEqual(lista.map((r) => r.recurrenteId), ['r1']);
  assert.equal(lista[0].fecha, '2027-01-05');
  assert.equal(lista[0].diasRestantes, 8);
});

test('validarRecurrenteImportado normaliza avisoDias con default 1', () => {
  const base = { id: 'r1', nombre: 'Alquiler', monto: 1200000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 5, avisoDias: 2 };
  assert.equal(validarRecurrenteImportado(base).avisoDias, 2);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: undefined }).avisoDias, 1);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: -1 }).avisoDias, -1);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: '31' }).avisoDias, 31);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: 'abc' }), null);
});


test('presupuesto opcional: desactivado no hay techo y el disponible es el balance real', () => {
  const e = estadoInicial();
  e.movimientos = [
    { id: 'i1', tipo: 'ingreso', monto: 500000, fecha: '2026-12-01', categoria: 'Sueldo' },
    { id: 'g1', tipo: 'gasto', monto: 120000, fecha: '2026-12-02', categoria: 'Alimentos' },
  ];
  e.settings.presupuesto = 300000;
  assert.equal(usaPresupuesto(e), true);
  assert.equal(presupuestoMensual(e, '2026-12'), 300000);
  assert.equal(balanceDelMes(e, '2026-12'), 380000);
  assert.equal(disponibleActual(e, '2026-12'), 180000);

  e.settings.presupuestoActivo = false;
  assert.equal(usaPresupuesto(e), false);
  assert.equal(presupuestoMensual(e, '2026-12'), 0);
  assert.equal(disponibleActual(e, '2026-12'), 380000);
  const normal = normalizarEstado({ settings: { presupuestoActivo: false } });
  assert.equal(normal.settings.presupuestoActivo, false);
  assert.equal(normalizarEstado({ settings: {} }).settings.presupuestoActivo, true);
  assert.equal(estadoInicial().settings.presupuestoActivo, true);
});
