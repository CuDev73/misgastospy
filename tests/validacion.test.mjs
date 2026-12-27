import test from 'node:test';
import assert from 'node:assert/strict';
import { aNumero, buscarMontos, detectarTotal, detectarFecha, detectarIva, extraerItems } from '../ocr.js';

const TICKET_COHERENTE = [
  'SUPERSEIS',
  'RUC 80012345-7',
  '12/12/2026',
  'TOMATE 1KG        3.500',
  'SALSA DE TOMATE   4.500',
  'KETCHUP           5.000',
  'SUBTOTAL         13.000',
  'IVA 10%           1.300',
  'TOTAL            14.300',
].join('\n');

const TICKET_CON_ERROR = [
  'EL REAL',
  '25/12/2026',
  'ARROZ 1KG        9.500',
  'LECHE 1L         3.200',
  'IVA 10%          1.270',
  'TOTAL           18.000',
].join('\n');

test('aNumero interpreta miles con punto y decimales con coma', () => {
  assert.equal(aNumero('1.250.000'), 1250000);
  assert.equal(aNumero('14.300'), 14300);
  assert.equal(aNumero('3500'), 3500);
  assert.equal(aNumero('1.250,50'), 1250.5);
});

test('buscarMontos extrae importes y descarta RUC', () => {
  const montos = buscarMontos(TICKET_COHERENTE);
  assert.ok(montos.includes(14300));
  assert.ok(montos.includes(3500));
});

test('detectarTotal toma el importe junto a TOTAL', () => {
  assert.equal(detectarTotal(TICKET_COHERENTE.split('\n')), 14300);
  assert.equal(detectarTotal(TICKET_CON_ERROR.split('\n')), 18000);
});

test('detectarFecha convierte DD/MM/AAAA a ISO', () => {
  assert.equal(detectarFecha(TICKET_COHERENTE), '2026-12-12');
  assert.equal(detectarFecha(TICKET_CON_ERROR), '2026-12-25');
});

test('extraerItems ignora subtotal, IVA y total; suma solo productos', () => {
  const { items, suma } = extraerItems(TICKET_COHERENTE.split('\n'));
  assert.equal(items.length, 3);
  assert.equal(suma, 13000);
  assert.equal(detectarIva(TICKET_COHERENTE.split('\n')), 1300);
  assert.equal(suma + detectarIva(TICKET_COHERENTE.split('\n')), 14300);
});

test('validacion aritmetica marca coherencia y disonancia sin inventar montos', () => {
  const evaluar = (texto) => {
    const lineas = texto.split('\n');
    const { suma } = extraerItems(lineas);
    const iva = detectarIva(lineas);
    const esperada = suma == null ? null : suma + iva;
    const total = detectarTotal(lineas);
    const ok = esperada != null && total != null && Math.abs(esperada - total) <= Math.max(50, total * 0.01);
    return { esperada, total, ok };
  };
  assert.deepEqual(evaluar(TICKET_COHERENTE), { esperada: 14300, total: 14300, ok: true });
  assert.deepEqual(evaluar(TICKET_CON_ERROR), { esperada: 13970, total: 18000, ok: false });
});
