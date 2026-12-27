import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const leer = (rel) => readFileSync(join(RAIZ, rel), 'utf8');
const listar = (dir) => readdirSync(join(RAIZ, dir)).flatMap((n) => {
  const rel = `${dir}/${n}`;
  return statSync(join(RAIZ, rel)).isDirectory() ? listar(rel) : [rel];
});
const shell = () => [...leer('sw.js').matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);

test('sw.js cachea todo el shell modular, estilos y assets', () => {
  const enShell = new Set(shell());
  const requeridos = [
    ...listar('js'), ...listar('css'), ...listar('assets'), ...listar('vendor'),
    'index.html', 'manifest.webmanifest',
  ];
  for (const r of requeridos) assert.ok(enShell.has(r), `falta en SHELL de sw.js: ${r}`);
});

test('cada import relativo de los módulos existe y está en el shell', () => {
  const enShell = new Set(shell());
  for (const archivo of listar('js')) {
    const src = leer(archivo);
    for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.\.?\/[^'"]+)['"]/g)) {
      const destino = relative(RAIZ, resolve(RAIZ, dirname(archivo), m[1])).replaceAll('\\', '/');
      assert.ok(existsSync(join(RAIZ, destino)), `${archivo} importa ${m[1]}, que no existe`);
      assert.ok(enShell.has(destino), `${archivo} importa ${destino}, que no está en SHELL`);
    }
  }
});

test('index.html y css apuntan a módulos y assets existentes sin app.js ni design/', () => {
  const html = leer('index.html');
  for (const ref of ['./js/main.js', './css/tokens.css', './css/styles.css', './assets/icon.svg', './manifest.webmanifest']) {
    assert.ok(html.includes(ref), `index.html no referencia ${ref}`);
  }
  assert.ok(!html.includes('./app.js'), 'index.html no debe cargar el viejo app.js');
  assert.ok(!existsSync(join(RAIZ, 'app.js')), 'app.js debe estar dividido en js/');
  assert.ok(!existsSync(join(RAIZ, 'design')), 'design/ debe estar eliminado');
  assert.ok(leer('css/tokens.css').includes("../assets/fonts/Inter-Variable.woff2"));
  assert.ok(existsSync(join(RAIZ, 'assets/fonts/Inter-Variable.woff2')));
  assert.ok(existsSync(join(RAIZ, 'vendor/jsqr.min.js')));
  assert.ok(leer('manifest.webmanifest').includes('./assets/icon.svg'));
});
