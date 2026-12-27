import test from 'node:test';
import assert from 'node:assert/strict';
import { hexATexto, parsearQRKuDE } from '../js/qr.js';

// URL real de un KuDE de muestra (XML de SIFEN, con &amp; como aparece en el XML)
const REAL_XML = 'https://ekuatia.set.gov.py/consultas/qr?nVersion=150&amp;Id=01004500920001001000044412023101012371729480&amp;dFeEmiDE=323032332d31302d31305431363a34373a3231&amp;dRucRec=1847534&amp;dTotGralOpe=60000.00000000&amp;dTotIVA=5455.00000000&amp;cItems=1&amp;DigestValue=6a547a395453316b4970717562612f56416a4b6a694d734f77615647727a435a76356c43304f7139305a6f3d&amp;IdCSC=0001&amp;cHashQR=9f21202d8a14aa5b8da8caa1208ab1a4d254082ef446cf0c72e9b9da442dc43c';
// URL real de scraping a e-Kuatia
const REAL_SCRAPING = 'https://ekuatia.set.gov.py/consultas/qr?nVersion=150&Id=01800319702001005008254822024103013609116639&dFeEmiDE=323032342d31302d33305430303a30303a3030&dRucRec=80022259&dTotGralOpe=591000&dTotIVA=53727&cItems=3&DigestValue=7838303173777a3855384e496d6b526d6b314c6a6d5070656a5551354c4445566273764c736d697a2f36553d&IdCSC=1&cHashQR=4b5c56ba7b9a253567c30e96621f744227cd7178a39650f24dbd9db57f05e4d5';

test('hexATexto decodifica la fecha ASCII en hexadecimal', () => {
  assert.equal(hexATexto('323032332d31302d31305431363a34373a3231'), '2023-10-10T16:47:21');
  assert.equal(hexATexto('zz'), null);
});

test('parsea una URL real de KuDE con &amp; y total decimal', () => {
  const qr = parsearQRKuDE(REAL_XML);
  assert.equal(qr.cdc, '01004500920001001000044412023101012371729480');
  assert.equal(qr.fecha, '2023-10-10');
  assert.equal(qr.ruc, '1847534');
  assert.equal(qr.rucReceptor, '1847534');
  assert.equal(qr.rucEmisor, '00450092-0');
  assert.equal(qr.total, 60000);
  assert.equal(qr.totalIva, 5455);
  assert.equal(qr.items, 1);
});

test('parsea una segunda URL real de e-Kuatia', () => {
  const qr = parsearQRKuDE(REAL_SCRAPING);
  assert.equal(qr.cdc, '01800319702001005008254822024103013609116639');
  assert.equal(qr.fecha, '2024-10-30');
  assert.equal(qr.rucReceptor, '80022259');
  assert.equal(qr.rucEmisor, '80031970-2');
  assert.equal(qr.total, 591000);
  assert.equal(qr.totalIva, 53727);
});

test('si dFeEmiDE es inválida usa la fecha del CDC', () => {
  const url = 'https://ekuatia.set.gov.py/consultas/qr?nVersion=150&Id=01004500920001001000044412023101012371729480&dFeEmiDE=00&dTotGralOpe=1000';
  const qr = parsearQRKuDE(url);
  assert.equal(qr.fecha, '2023-10-10');
  assert.equal(qr.ruc, '00450092-0');
});

test('rechaza textos que no son URL KuDE', () => {
  assert.equal(parsearQRKuDE('hola'), null);
  assert.equal(parsearQRKuDE('https://example.com/consultas/qr?Id=' + '1'.repeat(44)), null);
  assert.equal(parsearQRKuDE('https://ekuatia.set.gov.py/consultas/qr?Id=123'), null);
  assert.equal(parsearQRKuDE('https://ekuatia.set.gov.py/consultas/qr?Id=' + '1'.repeat(44) + '&dTotGralOpe=abc'), null);
});
