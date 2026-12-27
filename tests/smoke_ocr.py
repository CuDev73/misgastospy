import os
from playwright.sync_api import sync_playwright

URL = os.environ.get("URL_SMOKE", "http://127.0.0.1:8080")
errores = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
    page.on("console", lambda m: errores.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.goto(URL, wait_until="networkidle")

    res = page.evaluate("""async () => {
      const c = document.createElement('canvas');
      c.width = 800; c.height = 600;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 800, 600);
      ctx.fillStyle = '#222'; ctx.font = '40px sans-serif';
      ctx.fillText('SUPERSEIS', 40, 80);
      ctx.fillText('TOMATE 3.500', 40, 180);
      let params = null, dims = null;
      window.Tesseract = {
        PSM: { SINGLE_BLOCK: '6' },
        createWorker: async () => ({
          setParameters: async (p) => { params = p; },
          recognize: async (img) => {
            dims = { w: img.width, h: img.height, esCanvas: img instanceof HTMLCanvasElement };
            return { data: { text: 'SUPERSEIS\\nFecha emisión: 12/12/2026\\nTOMATE 3.500\\n2 x 1.000 2.000\\nIVA 10% 550\\nTOTAL 6.050' } };
          },
          terminate: async () => {},
        }),
      };
      const { procesarTicket } = await import('./js/ocr.js');
      const r = await procesarTicket(c, () => {});
      return { params, dims, r };
    }""")
    assert res["params"] == {"tessedit_pageseg_mode": "6"}, res["params"]
    assert res["dims"] == {"w": 1600, "h": 1200, "esCanvas": True}, res["dims"]
    r = res["r"]
    assert r["fecha"] == "2026-12-12", r["fecha"]
    assert r["total"] == 6050, r["total"]
    assert r["iva"] == 550, r["iva"]
    assert r["sumaCalculada"] == 5500, r["sumaCalculada"]
    assert r["sumaEsperada"] == 6050, r["sumaEsperada"]
    assert r["items"] == ["TOMATE — 3500", "Ítem — 2000"], r["items"]
    print("OK OCR: canvas 800->1600, binarizado, psm 6, items cant x precio, fecha emision, IVA y total")

    print("ERRORES DE CONSOLA:", errores if errores else "ninguno")
    assert not errores, errores
    browser.close()
print("VERIFICACION OCR: exit 0")
