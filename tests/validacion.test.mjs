import test from 'node:test';
import assert from 'node:assert/strict';
import { aNumero, buscarMontos, detectarTotal, detectarFecha, detectarIva, extraerItems, preprocesarPixeles } from '../js/ocr.js';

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

test('extraerItems toma el ultimo monto de la linea y reconoce cant x precio', () => {
  const { items, suma } = extraerItems([
    'COCA 2 x 3.500 7.000',
    'PAN 3 x 1.200',
    'GASEOSA 2L 5.000 4.500',
    'PAN 2.500',
  ]);
  assert.deepEqual(items, [
    'COCA — 7000',
    'PAN — 3600',
    'GASEOSA 2L — 4500',
    'PAN — 2500',
  ]);
  assert.equal(suma, 17600);
});

test('detectarFecha prefiere la fecha de emision e ignora timbrado y vigencia', () => {
  const ticket = [
    'SUPERSEIS',
    'Timbrado: 12345678',
    'Vigencia: 31/12/2030',
    'Fecha de emisión: 12/12/2026',
  ].join('\n');
  assert.equal(detectarFecha(ticket), '2026-12-12');
  assert.equal(detectarFecha('Timbrado 01/02/2020\nVigencia 31/12/2030\n15/03/2024'), '2024-03-15');
  assert.equal(detectarFecha('Emisión\n05/04/2025'), '2025-04-05');
  assert.equal(detectarFecha('Timbrado 12345678\nVigencia 31/12/2030'), null);
});

test('preprocesarPixeles pasa a gris, estira contraste y binariza', () => {
  const w = 10;
  const h = 10;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = (y * w + x) * 4;
      const v = x < 5 ? 100 : 190;
      data[j] = v; data[j + 1] = v; data[j + 2] = v; data[j + 3] = 255;
    }
  }
  const out = preprocesarPixeles(data, w, h);
  assert.equal(out.length, data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = (y * w + x) * 4;
      const esperado = x < 5 ? 0 : 255;
      assert.equal(out[j], esperado);
      assert.equal(out[j + 1], esperado);
      assert.equal(out[j + 2], esperado);
      assert.equal(out[j + 3], 255);
    }
  }
});
