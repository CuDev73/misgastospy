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
            return { data: { text: 'SUPERSEIS S.A.\\nRUC: 80012345-7\\nTimbrado 12345678 Fecha de emisión: 12/12/2026\\n7790001234567 TOMATE 1KG 3.500\\nCOCA COLA 2L\\n2 x 1.000 2.000\\nIVA 10% (incluido) 500\\nTOTAL A PAGAR 5.500\\nEFECTIVO 10.000\\nVUELTO 4.500' } };
          },
          terminate: async () => {},
        }),
      };
      const { procesarTicket } = await import('./js/ocr.js');
      const r = await procesarTicket(c, () => {});
      return { params, dims, r };
    }""")
    assert res["params"]["tessedit_pageseg_mode"] == "6", res["params"]
    assert res["params"]["preserve_interword_spaces"] == "1", res["params"]
    assert res["dims"] == {"w": 1600, "h": 1200, "esCanvas": True}, res["dims"]
    r = res["r"]
    assert r["comercio"] == "SUPERSEIS S.A.", r["comercio"]
    assert r["fecha"] == "2026-12-12", r["fecha"]
    assert r["total"] == 5500, r["total"]
    assert r["iva"] == 500, r["iva"]
    assert r["sumaCalculada"] == 5500, r["sumaCalculada"]
    # IVA incluido en Paraguay: la suma de ítems ya contiene el IVA.
    assert r["sumaEsperada"] == 5500, r["sumaEsperada"]
    assert r["modoIva"] == "incluido", r["modoIva"]
    assert r["items"] == ["TOMATE 1KG — 3500", "COCA COLA 2L — 2000"], r["items"]
    print("OK OCR: canvas 800->1600 en gris con contraste (sin binarizar), items 2 lineas, total a pagar, IVA incluido")

    print("ERRORES DE CONSOLA:", errores if errores else "ninguno")
    assert not errores, errores
    browser.close()
print("VERIFICACION OCR: exit 0")
