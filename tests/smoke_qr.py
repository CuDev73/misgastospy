import os
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = os.environ.get("URL_SMOKE", "http://127.0.0.1:8080")
RAIZ = Path(__file__).resolve().parent.parent
QR = str(RAIZ / "tests" / "fixtures" / "qr-kude.png")
CDC = "01004500920001001000044412023101012371729480"
errores = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
    page.on("console", lambda m: errores.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.goto(URL, wait_until="networkidle")
    page.wait_for_selector("#onboarding:not(.oculto)")
    page.click("#onb-omitir")
    page.wait_for_selector("#onboarding", state="hidden")
    tiene_detector = page.evaluate("'BarcodeDetector' in globalThis")
    print("BarcodeDetector nativo:", tiene_detector)

    # Decodificar foto del QR (BarcodeDetector si existe; si no, jsQR local)
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click("#mov-escanear")
    page.set_input_files("#qr-archivo", QR)
    page.wait_for_selector("#qr-crudo", state="visible", timeout=8000)
    crudo = page.inner_text("#qr-crudo")
    assert "nVersion=150" in crudo and f"Id={CDC}" in crudo, crudo
    info = page.inner_text("#ticket-cdc")
    assert CDC in info and "2023-10-10" in info and "1847534" in info and "00450092-0" in info and "Gs 60.000" in info, info
    assert page.input_value("#t-total") == "60.000"
    assert page.input_value("#t-fecha") == "2023-10-10"
    assert page.is_visible("#revision-ticket")
    src_jsqr = page.evaluate("document.querySelector('script[src*=\"jsqr\"]')?.src || ''")
    assert "vendor/jsqr.min.js" in src_jsqr and "jsdelivr" not in src_jsqr, src_jsqr
    print("OK foto QR decodificada + parseo KuDE + texto crudo + jsQR local:", src_jsqr)

    # Escaneo en vivo cada 200ms con camara simulada (canvas.captureStream)
    page.evaluate("""async () => {
      const img = new Image();
      img.src = './tests/fixtures/qr-kude.png';
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 900; c.height = 900;
      const ctx = c.getContext('2d');
      const pintar = () => {
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 900, 900);
        ctx.drawImage(img, 174, 174, 552, 552);
      };
      pintar();
      const stream = c.captureStream(10);
      navigator.mediaDevices.getUserMedia = async () => stream;
    }""")
    page.evaluate("document.querySelector('#qr-crudo').classList.add('oculto')")
    page.click("#qr-camara")
    page.wait_for_selector("#qr-crudo", state="visible", timeout=8000)
    crudo_vivo = page.inner_text("#qr-crudo")
    assert f"Id={CDC}" in crudo_vivo, crudo_vivo
    assert page.input_value("#t-total") == "60.000"
    assert page.is_hidden("#qr-en-vivo"), "la camara debe detenerse al detectar"
    print("OK QR en vivo detectado, parseado y camara detenida")

    # Offline: el vendor jsqr y qr.js deben venir del Service Worker
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_timeout(600)
    ctx.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click("#mov-escanear")
    page.set_input_files("#qr-archivo", QR)
    page.wait_for_selector("#qr-crudo", state="visible", timeout=8000)
    assert CDC in page.inner_text("#qr-crudo")
    print("OK QR offline con jsqr.min.js cacheado por Service Worker")
    ctx.set_offline(False)

    print("ERRORES DE CONSOLA:", errores if errores else "ninguno")
    assert not errores, errores
    browser.close()
print("VERIFICACION QR: exit 0")
