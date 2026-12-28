import test from 'node:test';
import assert from 'node:assert/strict';
import {
  derivarCategoriasIniciales, estadoInicial, normalizarEstado,
  obtenerCategorias, todasCategorias, crearCategoria, guardarCategoria,
  eliminarCategoria, contarReferencias, renombrarCategoria, fusionarCategorias,
} from '../js/calculos.js';

const ESTADO_VACIO = () => estadoInicial();

test('derivarCategoriasIniciales devuelve las sugerencias separadas por tipo', () => {
  const cats = derivarCategoriasIniciales();
  assert.equal(cats.filter((c) => c.tipo === 'gasto').length, 9);
  assert.equal(cats.filter((c) => c.tipo === 'ingreso').length, 3);
  assert.ok(cats.every((c) => c.activo === true));
  assert.ok(cats.every((c) => c.icono === null && c.color === null));
});

test('estadoInicial incluye categorias iniciales', () => {
  const e = estadoInicial();
  assert.ok(Array.isArray(e.categorias));
  assert.equal(e.categorias.length, 12);
});

test('normalizarEstado migra respaldos viejos sin categorias', () => {
  const e = normalizarEstado({ settings: {}, movimientos: [], recurrentes: [] });
  assert.equal(e.categorias.length, 12);
  const e2 = normalizarEstado({ settings: {}, movimientos: [], recurrentes: [], categorias: [{ id: 'x', nombre: 'X', tipo: 'gasto', activo: true }] });
  assert.equal(e2.categorias.length, 1);
});

test('crearCategoria crea una categoría nueva con id único', () => {
  const e = ESTADO_VACIO();
  const cat = crearCategoria(e, 'Servicios', 'gasto');
  assert.ok(cat);
  assert.equal(cat.nombre, 'Servicios');
  assert.equal(cat.tipo, 'gasto');
  assert.equal(cat.activo, true);
  assert.ok(cat.id);
  assert.ok(e.categorias.some((c) => c.id === cat.id));
});

test('crearCategoria rechaza nombre vacío, tipo inválido y duplicados', () => {
  const e = ESTADO_VACIO();
  assert.equal(crearCategoria(e, '', 'gasto'), null);
  assert.equal(crearCategoria(e, '   ', 'gasto'), null);
  assert.equal(crearCategoria(e, 'Alimentos', 'gasto'), null); // duplicado
  assert.equal(crearCategoria(e, 'X', 'otro'), null);
  assert.equal(crearCategoria(e, 'Otro ingreso', 'ingreso'), null); // duplicado (ingreso)
});

test('obtenerCategorias filtra por tipo y activo', () => {
  const e = ESTADO_VACIO();
  const cat = crearCategoria(e, 'Servicios', 'gasto');
  cat.activo = false;
  const gastos = obtenerCategorias(e, 'gasto');
  assert.ok(!gastos.some((c) => c.id === cat.id));
  assert.ok(gastos.some((c) => c.nombre === 'Alimentos'));
  const ingresos = obtenerCategorias(e, 'ingreso');
  assert.equal(ingresos.length, 3);
});

test('contarReferencias cuenta movimientos y recurrentes por nombre', () => {
  const e = ESTADO_VACIO();
  e.movimientos.push({ id: 'a', fecha: '2026-01-01', tipo: 'gasto', monto: 1, comercio: 'x', categoria: 'Alimentos', origen: 'manual' });
  e.recurrentes.push({ id: 'r1', nombre: 'Netflix', tipo: 'suscripcion', monto: 1000, categoria: 'Suscripciones', frecuencia: 'mensual', diaPago: 5, activo: true });
  const catAlimentos = e.categorias.find((c) => c.nombre === 'Alimentos');
  const catSus = e.categorias.find((c) => c.nombre === 'Suscripciones');
  assert.equal(contarReferencias(e, catAlimentos), 1);
  assert.equal(contarReferencias(e, catSus), 1);
  const catHogar = e.categorias.find((c) => c.nombre === 'Hogar');
  assert.equal(contarReferencias(e, catHogar), 0);
});

test('eliminarCategoria protege las que tienen referencias', () => {
  const e = ESTADO_VACIO();
  e.movimientos.push({ id: 'a', fecha: '2026-01-01', tipo: 'gasto', monto: 1, comercio: 'x', categoria: 'Alimentos', origen: 'manual' });
  const catAlimentos = e.categorias.find((c) => c.nombre === 'Alimentos');
  assert.equal(eliminarCategoria(e, catAlimentos), false);
  const catHogar = e.categorias.find((c) => c.nombre === 'Hogar');
  assert.equal(eliminarCategoria(e, catHogar), true);
  assert.ok(!e.categorias.some((c) => c.id === catHogar.id));
});

test('renombrarCategoria actualiza movimientos, fijos y presupuesto por categoría sin mutar el original', () => {
  const e = ESTADO_VACIO();
  e.movimientos.push({ id: 'm1', fecha: '2026-01-01', tipo: 'gasto', monto: 100, comercio: 'X', categoria: 'Alimentos', origen: 'manual' });
  e.recurrentes.push({ id: 'r1', nombre: 'Comida', tipo: 'variable', monto: 100, categoria: 'Alimentos', frecuencia: 'mensual', diaPago: 5, activo: true });
  e.settings.presupuestosCategoria = { Alimentos: 500000, Hogar: 100000 };
  const cat = e.categorias.find((c) => c.nombre === 'Alimentos');
  const r = renombrarCategoria(e, cat.id, 'Comida diaria');
  assert.equal(r.error, undefined);
  assert.equal(r.categoria.nombre, 'Comida diaria');
  assert.equal(e.categorias.find((c) => c.id === cat.id).nombre, 'Alimentos'); // original intacto
  assert.equal(r.estado.movimientos[0].categoria, 'Comida diaria');
  assert.equal(r.estado.recurrentes[0].categoria, 'Comida diaria');
  assert.deepEqual(r.estado.settings.presupuestosCategoria, { 'Comida diaria': 500000, Hogar: 100000 });
});

test('renombrarCategoria rechaza vacío o duplicado (sin distinguir mayúsculas)', () => {
  const e = ESTADO_VACIO();
  const cat = e.categorias.find((c) => c.nombre === 'Alimentos');
  assert.ok(renombrarCategoria(e, cat.id, '  ').error);
  assert.ok(renombrarCategoria(e, cat.id, 'hogar').error);
  assert.ok(renombrarCategoria(e, 'no-existe', 'X').error);
  assert.equal(renombrarCategoria(e, cat.id, 'Alimentos').estado, e);
});

test('fusionarCategorias incorpora categorías nuevas sin duplicar ids ni nombres', () => {
  const e = ESTADO_VACIO();
  const res = fusionarCategorias(e.categorias, [
    { id: 'nueva', nombre: 'Mascotas', tipo: 'gasto', activo: true },
    { id: 'otra', nombre: 'alimentos', tipo: 'gasto', activo: true }, // nombre duplicado
    { id: 'cat-Hogar', nombre: 'Casa', tipo: 'gasto', activo: true }, // id duplicado
    { id: 'mala', nombre: 'Mala', tipo: 'invalido', activo: true },
    null,
  ]);
  assert.equal(res.length, e.categorias.length + 1);
  assert.ok(res.some((c) => c.nombre === 'Mascotas' && c.tipo === 'gasto'));
  assert.ok(!res.some((c) => c.nombre === 'Mala'));
});

test('guardarCategoria hace upsert por id', () => {
  const e = ESTADO_VACIO();
  const cat = e.categorias[0];
  cat.nombre = 'Alimentos editado';
  guardarCategoria(e, cat);
  assert.equal(e.categorias[0].nombre, 'Alimentos editado');
  const nueva = crearCategoria(e, 'Servicios', 'gasto');
  guardarCategoria(e, nueva);
  assert.ok(e.categorias.some((c) => c.id === nueva.id));
});
