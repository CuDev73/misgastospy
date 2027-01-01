import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aNumero, buscarMontos, detectarTotal, detectarFecha, detectarIva,
  extraerItems, evaluarCoherenciaTicket, preprocesarPixeles,
} from '../js/ocr.js';
import {
  fechaISOValida, validarMovimientoImportado, validarRecurrenteImportado, normalizarEstado, estadoInicial,
} from '../js/calculos.js';

// En Paraguay el precio de góndola ya incluye IVA: la suma de ítems debe dar el total.
const TICKET_COHERENTE = [
  'SUPERSEIS',
  'RUC 80012345-7',
  'Fecha de emisión: 12/12/2026',
  'TOMATE 1KG        3.500',
  'SALSA DE TOMATE   4.500',
  'KETCHUP           5.000',
  'SUBTOTAL         13.000',
  'IVA 10% (incluido) 1.182',
  'TOTAL            13.000',
].join('\n');

const TICKET_CON_ERROR = [
  'EL REAL',
  'Fecha: 25/12/2026',
  'ARROZ 1KG        9.500',
  'LECHE 1L         3.200',
  'IVA 10%          1.155',
  'TOTAL           18.000',
].join('\n');

function evaluar(texto) {
  const lineas = texto.split('\n');
  const { suma } = extraerItems(lineas);
  const iva = detectarIva(lineas);
  const total = detectarTotal(lineas);
  const { sumaEsperada } = evaluarCoherenciaTicket({ suma, iva, total });
  const ok = sumaEsperada != null && total != null && Math.abs(sumaEsperada - total) <= Math.max(50, total * 0.01);
  return { esperada: sumaEsperada, total, ok };
}

test('aNumero interpreta miles con punto y decimales con coma', () => {
  assert.equal(aNumero('1.250.000'), 1250000);
  assert.equal(aNumero('14.300'), 14300);
  assert.equal(aNumero('3500'), 3500);
  assert.equal(aNumero('1.250,50'), 1250.5);
  assert.equal(aNumero('50.000,00'), 50000);
});

test('buscarMontos extrae importes y descarta RUC y códigos de barras', () => {
  const montos = buscarMontos(TICKET_COHERENTE);
  assert.ok(montos.includes(13000));
  assert.ok(montos.includes(3500));
  assert.deepEqual(buscarMontos('7790001234567 TOMATE 3.500'), [3500]);
  assert.deepEqual(buscarMontos('RUC 80012345-7'), []);
});

test('detectarTotal toma el importe junto a TOTAL e ignora SUBTOTAL e IVA', () => {
  assert.equal(detectarTotal(TICKET_COHERENTE.split('\n')), 13000);
  assert.equal(detectarTotal(TICKET_CON_ERROR.split('\n')), 18000);
  assert.equal(detectarTotal(['SUBTOTAL 10.000', 'TOTAL IVA 909', 'TOTAL A PAGAR 10.000']), 10000);
});

test('detectarFecha convierte DD/MM/AAAA a ISO', () => {
  assert.equal(detectarFecha(TICKET_COHERENTE), '2026-12-12');
  assert.equal(detectarFecha(TICKET_CON_ERROR), '2026-12-25');
});

test('extraerItems ignora subtotal, IVA y total; suma solo productos', () => {
  const { items, suma } = extraerItems(TICKET_COHERENTE.split('\n'));
  assert.equal(items.length, 3);
  assert.equal(suma, 13000);
  assert.equal(detectarIva(TICKET_COHERENTE.split('\n')), 1182);
  // IVA incluido: no se vuelve a sumar.
  assert.equal(suma, 13000);
});

test('validacion aritmetica marca coherencia y disonancia sin inventar montos', () => {
  assert.deepEqual(evaluar(TICKET_COHERENTE), { esperada: 13000, total: 13000, ok: true });
  assert.deepEqual(evaluar(TICKET_CON_ERROR), { esperada: 12700, total: 18000, ok: false });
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
  assert.equal(detectarFecha('Timbrado 12345678 Fecha de emisión 02/03/2026'), '2026-03-02');
});

test('fechaISOValida rechaza fechas imposibles y formatos raros', () => {
  assert.equal(fechaISOValida('2026-12-27'), true);
  assert.equal(fechaISOValida('2024-02-29'), true);
  assert.equal(fechaISOValida('2025-02-29'), false);
  assert.equal(fechaISOValida('2026-13-01'), false);
  assert.equal(fechaISOValida('27/12/2026'), false);
  assert.equal(fechaISOValida(null), false);
});

test('validarMovimientoImportado acepta movimientos válidos y descarta inválidos', () => {
  const ok = validarMovimientoImportado({
    id: 'm1', tipo: 'gasto', monto: 12500, fecha: '2026-12-27',
    comercio: '  Superseis ', categoria: 'Alimentos', origen: 'ticket', confianza: 'revisado',
  });
  assert.equal(ok.id, 'm1');
  assert.equal(ok.monto, 12500);
  assert.equal(ok.comercio, 'Superseis');
  assert.equal(ok.origen, 'ticket');
  const minimo = validarMovimientoImportado({ id: 'm2', tipo: 'ingreso', monto: 5000, fecha: '2026-12-27' });
  assert.equal(minimo.origen, 'manual');
  assert.equal(minimo.confianza, 'confirmado');
  assert.equal(minimo.categoria, 'Otro');
  assert.equal(validarMovimientoImportado(null), null);
  assert.equal(validarMovimientoImportado({ id: '', tipo: 'gasto', monto: 100, fecha: '2026-12-27' }), null);
  assert.equal(validarMovimientoImportado({ id: 'x', tipo: 'gasto', monto: -1, fecha: '2026-12-27' }), null);
  assert.equal(validarMovimientoImportado({ id: 'x', tipo: 'gasto', monto: 0, fecha: '2026-12-27' }), null);
  assert.equal(validarMovimientoImportado({ id: 'x', tipo: 'otro', monto: 100, fecha: '2026-12-27' }), null);
  assert.equal(validarMovimientoImportado({ id: 'x', tipo: 'gasto', monto: 100, fecha: '2026-02-30' }), null);
  assert.equal(validarMovimientoImportado({ id: 'x', tipo: 'gasto', monto: 100, fecha: '2026-12-27', origen: 'raro' }), null);
  assert.equal(validarMovimientoImportado({ id: 'x', tipo: 'gasto', monto: 100, fecha: '2026-12-27', confianza: 'rara' }), null);
});

test('validarRecurrenteImportado valida tipo, frecuencia, día y cadaXdias', () => {
  const base = { id: 'r1', nombre: 'Alquiler', monto: 1200000, tipo: 'fijo', frecuencia: 'mensual', diaPago: 5 };
  const ok = validarRecurrenteImportado(base);
  assert.equal(ok.nombre, 'Alquiler');
  assert.equal(ok.activo, true);
  assert.equal(ok.autoPost, false);
  assert.equal(validarRecurrenteImportado({ ...base, tipo: 'raro' }), null);
  assert.equal(validarRecurrenteImportado({ ...base, frecuencia: 'rara' }), null);
  assert.equal(validarRecurrenteImportado({ ...base, diaPago: 0 }), null);
  assert.deepEqual(validarRecurrenteImportado({ ...base, diaPago: -1 }), { ...base, diaPago: -1, avisoDias: 1, categoria: 'Otro', comercio: '', notas: '', activo: true, autoPost: false });
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: -1 }).avisoDias, -1);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: 7 }).avisoDias, 7);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: 1.5 }), null);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: -2 }), null);
  assert.equal(validarRecurrenteImportado({ ...base, avisoDias: 366 }), null);
  assert.equal(validarRecurrenteImportado({ ...base, frecuencia: 'semanal', diaPago: 8 }), null);
  assert.equal(validarRecurrenteImportado({ ...base, frecuencia: 'semanal', diaPago: 7 }).diaPago, 7);
  assert.equal(validarRecurrenteImportado({ ...base, frecuencia: 'quincenal', diaPago: 16 }), null);
  assert.equal(validarRecurrenteImportado({ ...base, frecuencia: 'cada_x_dias', diaPago: 2, cadaXdias: 15 }).cadaXdias, 15);
  assert.equal(validarRecurrenteImportado({ ...base, frecuencia: 'cada_x_dias', diaPago: 2, cadaXdias: 0 }), null);
  assert.equal(validarRecurrenteImportado({ ...base, monto: 10.5 }), null);
  assert.equal(validarRecurrenteImportado({ ...base, monto: 1500000 }).monto, 1500000);
});

test('normalizarEstado migra onboarding: usuarios nuevos lo ven, con datos no', () => {
  assert.equal(estadoInicial().settings.onboarding, false);
  assert.equal(normalizarEstado({ settings: {}, movimientos: [], recurrentes: [] }).settings.onboarding, false);
  assert.equal(normalizarEstado({ settings: {}, movimientos: [], recurrentes: [], presupuesto: 0 }).settings.onboarding, false);
  const conDatos = normalizarEstado({ settings: { presupuesto: 300000 }, movimientos: [], recurrentes: [] });
  assert.equal(conDatos.settings.onboarding, true);
  const explicito = normalizarEstado({ settings: { onboarding: false }, movimientos: [{ id: 'm', fecha: '2026-01-01', tipo: 'gasto', monto: 1 }], recurrentes: [] });
  assert.equal(explicito.settings.onboarding, false);
});

test('preprocesarPixeles pasa a gris y estira contraste sin binarizar', () => {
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
