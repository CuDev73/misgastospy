import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aNumero, buscarMontos, detectarTotal, detectarFecha, detectarComercio,
  detectarIva, extraerItems, evaluarCoherenciaTicket, preprocesarPixeles,
  candidatosTotal,
} from '../js/ocr.js';

// Ticket paraguayo realista: precios con IVA incluido, códigos de barras,
// cantidad x precio en otra línea y descuento.
const SUPERSEIS = [
  'SUPERSEIS S.A.',
  'RUC: 80012345-7',
  'Timbrado N° 12345678',
  'Fecha de emisión: 12/12/2026',
  'CODIGO DESCRIPCION CANT PRECIO TOTAL',
  '7790001234567 TOMATE 1KG 3.500',
  'LECHE 1L 3.200',
  'COCA COLA 2L',
  '2 x 8.500 17.000',
  'JABON LUX 3.500',
  'DESCUENTO -2.000',
  'SUBTOTAL 28.000',
  'IVA 10% 2.545',
  'TOTAL A PAGAR 25.200',
  'EFECTIVO 30.000',
  'VUELTO 4.800',
].join('\n');

const BIGGIE = [
  'BIGGIE EXPRESS',
  'RUC 80099999-1',
  'Timbrado 7654321 Fecha Emisión 03/11/2026',
  'ARROZ DON PEDRO 5KG 32.000',
  'ACEITE 900 ML 12.500',
  'POLLO 2,350 KG x 18.000 42.300',
  'GRAVADA 10% 86.800',
  'IVA 10% 7.891',
  'TOTAL 86.800',
].join('\n');

const PETROBRAS = [
  'PETROBRAS',
  'ESTACION DE SERVICIO',
  'TEL: 021-123456',
  'Timbrado 12345678',
  'Vigencia 31/12/2030',
  'Fecha: 25/12/2026 08:15',
  'NAFTA SUPER 10,234 L x 7.500 76.755',
  'IVA 10% 6.978',
  'TOTAL A PAGAR Gs. 76.755',
].join('\n');

const FARMACENTER = [
  'FARMACENTER',
  'RUC 80011111-2',
  'Fecha emisión 01/12/2026',
  'IBUPROFENO 400MG 15.000',
  'PARACETAMOL 500MG 8.500',
  'SUBTOTAL 23.500',
  'IVA 10% 2.136',
  'TOTAL 23.500',
  'TARJETA 23.500',
].join('\n');

test('aNumero interpreta miles con punto, decimales con coma y quita Gs', () => {
  assert.equal(aNumero('1.250.000'), 1250000);
  assert.equal(aNumero('14.300'), 14300);
  assert.equal(aNumero('3500'), 3500);
  assert.equal(aNumero('1.250,50'), 1250.5);
  assert.equal(aNumero('50.000,00'), 50000);
  assert.equal(aNumero('-2.000'), -2000);
  assert.equal(aNumero('Gs. 76.755'), 76755);
});

test('buscarMontos ignora códigos de barras largos, RUC y fechas', () => {
  assert.deepEqual(buscarMontos('7790001234567 TOMATE 1KG 3.500'), [3500]);
  assert.deepEqual(buscarMontos('RUC: 80012345-7'), []);
  assert.deepEqual(buscarMontos('Fecha 12/12/2026 08:15'), []);
  assert.deepEqual(buscarMontos('TOTAL Gs. 50.000,00'), [50000]);
});

test('detectarTotal ignora total IVA, subtotal y pagos; prefiere total a pagar', () => {
  const lineas = SUPERSEIS.split('\n');
  assert.equal(detectarTotal(lineas), 25200);
  assert.equal(detectarTotal(BIGGIE.split('\n')), 86800);
  assert.equal(detectarTotal(PETROBRAS.split('\n')), 76755);
  assert.equal(detectarTotal(FARMACENTER.split('\n')), 23500);
  assert.equal(detectarTotal(['SUBTOTAL 10.000', 'IVA 10% 909', 'TOTAL IVA 909', 'TOTAL A PAGAR 10.000']), 10000);
  assert.equal(detectarTotal(['TOTAL ARTICULOS 5', 'TOTAL 12.000']), 12000);
});

test('detectarIva usa IVA incluido y suma tasas 5% y 10%', () => {
  assert.equal(detectarIva(SUPERSEIS.split('\n')), 2545);
  assert.equal(detectarIva(PETROBRAS.split('\n')), 6978);
  assert.equal(detectarIva(['IVA 5% 500', 'IVA 10% 1.000']), 1500);
  assert.equal(detectarIva(['IVA 5% 500', 'IVA 10% 1.000', 'TOTAL IVA 1.500']), 1500);
});

test('detectarFecha lee timbrado y fecha emisión en la misma línea', () => {
  assert.equal(detectarFecha(SUPERSEIS), '2026-12-12');
  assert.equal(detectarFecha(BIGGIE), '2026-11-03');
  assert.equal(detectarFecha(PETROBRAS), '2026-12-25');
  assert.equal(detectarFecha('Timbrado 12345678\nVigencia 31/12/2030'), null);
  assert.equal(detectarFecha('Timbrado 12345678 Fecha 05/04/2025'), '2025-04-05');
});

test('detectarComercio ignora RUC, timbrado, teléfono y slogan', () => {
  assert.equal(detectarComercio(SUPERSEIS.split('\n')), 'SUPERSEIS S.A.');
  assert.equal(detectarComercio(BIGGIE.split('\n')), 'BIGGIE EXPRESS');
  assert.equal(detectarComercio(PETROBRAS.split('\n')), 'PETROBRAS');
  assert.equal(detectarComercio(['BIENVENIDO A MONALISA', 'TEL: 021-555', 'RUC 800-1', 'FARMACENTER S.A.', 'Fecha 01/01/2026']), 'FARMACENTER S.A.');
  assert.equal(detectarComercio(['CASA CENTRAL', 'TICKET 123', 'RUC 800123-4']), '');
});

test('extraerItems: descuenta descuento, ignora totales/IVA/vuelto y une ítems de 2 líneas', () => {
  const r = extraerItems(SUPERSEIS.split('\n'));
  assert.equal(r.suma, 25200);
  assert.deepEqual(r.items, [
    'TOMATE 1KG — 3500',
    'LECHE 1L — 3200',
    'COCA COLA 2L — 17000',
    'JABON LUX — 3500',
    'Descuento — -2000',
  ]);
});

test('extraerItems calcula 2 x precio, unidades con decimales y última columna', () => {
  const r = extraerItems(BIGGIE.split('\n'));
  // 32.000 + 12.500 + 42.300 = 86.800
  assert.equal(r.suma, 86800);
  assert.equal(r.items.length, 3);

  const p = extraerItems(PETROBRAS.split('\n'));
  assert.equal(p.suma, 76755);
  assert.equal(p.items.length, 1);

  const f = extraerItems(FARMACENTER.split('\n'));
  assert.equal(f.suma, 23500);
  assert.equal(f.items.length, 2);

  const multi = extraerItems(['PAN 3 x 1.200', 'COCA 2 x 3.500 7.000', 'GASEOSA 2L 5.000 4.500']);
  assert.deepEqual(multi.items, ['PAN — 3600', 'COCA — 7000', 'GASEOSA 2L — 4500']);
  assert.equal(multi.suma, 15100);
});

test('coherencia con IVA incluido: la suma coincide con el total sin sumar IVA', () => {
  const lineas = SUPERSEIS.split('\n');
  const { suma } = extraerItems(lineas);
  const iva = detectarIva(lineas);
  const total = detectarTotal(lineas);
  const ev = evaluarCoherenciaTicket({ suma, iva, total });
  assert.equal(ev.modoIva, 'incluido');
  assert.equal(ev.sumaEsperada, 25200);
  assert.equal(ev.coherente, true);
  // Coherencia en todos los tickets realistas
  for (const t of [BIGGIE, PETROBRAS, FARMACENTER]) {
    const ls = t.split('\n');
    const s = extraerItems(ls).suma;
    const tt = detectarTotal(ls);
    assert.equal(evaluarCoherenciaTicket({ suma: s, iva: detectarIva(ls), total: tt }).coherente, true, `${tt} vs ${s}`);
  }
  // Discrepancia real
  const malo = evaluarCoherenciaTicket({ suma: 13970, iva: 1270, total: 18000 });
  assert.equal(malo.coherente, false);
});

test('preprocesarPixeles pasa a gris con contraste suave sin binarizar', () => {
  const w = 10, h = 10;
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
      assert.equal(out[j], esperado, `x=${x}`);
      assert.equal(out[j + 3], 255);
    }
  }
});


test('detectarTotal tolera errores de OCR y descarta TOTAL de impuestos', () => {
  const lineas = [
    'SUPERMARKET',
    'T0TAL 0B: 0,41',
    'TOTAL 7.24',
    'CASH 7.24',
  ];
  assert.equal(detectarTotal(lineas), 7.24);
  assert.equal(candidatosTotal(lineas)[0].valor, 7.24);
  assert.equal(detectarTotal(['T0TAI A PAGAR 25.200', 'EFECTIVO 30.000']), 25200);
});

test('extraerItems acepta precios decimales chicos y descarta códigos sueltos', () => {
  const lineas = [
    'SUPERMARKET',
    'FISCAL INVOICE',
    'DESCRIPTION VALUE',
    'PANOLINI BABY WIPES 72PC 5,29 T1',
    'PANOLINI BABY WIPES 20PC 1.95 1',
    'TOTAL 7.24',
    'CASH 7.24',
    '00237 gTURA.. =',
  ];
  const r = extraerItems(lineas);
  assert.deepEqual(r.items, ['PANOLINI BABY WIPES 72PC — 5.29', 'PANOLINI BABY WIPES 20PC — 1.95']);
  assert.equal(r.suma, 7.24);
  assert.equal(evaluarCoherenciaTicket({ suma: r.suma, iva: 0, total: 7.24 }).coherente, true);
});
