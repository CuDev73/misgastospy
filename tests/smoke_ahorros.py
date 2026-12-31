import os
from playwright.sync_api import sync_playwright

URL = os.environ.get("URL_SMOKE", "http://127.0.0.1:8080")
errores = []
dialogos = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
    page.on("console", lambda m: errores.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("dialog", lambda d: (dialogos.append(d.message), d.dismiss()))
    page.goto(URL, wait_until="networkidle")
    page.wait_for_selector("#onboarding:not(.oculto)")
    page.click("#onb-omitir")
    page.wait_for_selector("#onboarding", state="hidden")

    # Ayuda global de Ahorros con modal propio
    page.click('.barra-inferior [data-vista="ahorros"]')
    page.click('[data-ayuda="ahorros"]')
    page.wait_for_selector(".modal-caja")
    assert "meta de ahorro" in page.inner_text(".modal-caja").lower()
    page.click(".modal-caja [data-modal-ok]")
    page.wait_for_selector(".modal-caja", state="detached")

    # Presupuesto para poder reservar
    page.click('.barra-inferior [data-vista="presupuesto"]')
    page.fill("#presupuesto-total", "100000")
    page.locator("#presupuesto-total").dispatch_event("change")
    page.wait_for_selector("text=Presupuesto actualizado.")
    page.click('.barra-inferior [data-vista="ahorros"]')

    # Nueva meta
    page.click("#nueva-meta")
    page.fill("#meta-nombre", "Viaje")
    page.fill("#meta-objetivo", "100000")
    page.click("#guardar-meta")
    page.wait_for_selector(".meta-card")

    # Aportar desde la tarjeta con modal propio (monto + fecha de hoy + nota)
    page.click("[data-meta-aportar]")
    page.wait_for_selector("#meta-modal-monto")
    assert "hoy" in page.inner_text(".modal-caja").lower()
    page.fill("#meta-modal-monto", "20000")
    assert page.input_value("#meta-modal-monto") == "20.000"
    page.fill("#meta-modal-desc", "primer aporte")
    page.click(".modal-acciones [data-modal-ok]")
    page.wait_for_selector(".modal-caja", state="detached")
    assert "Gs 20.000" in page.inner_text(".meta-card"), page.inner_text(".meta-card")

    # Retirar desde la tarjeta
    page.click("[data-meta-retirar]")
    page.wait_for_selector("#meta-modal-monto")
    page.fill("#meta-modal-monto", "5000")
    page.click(".modal-acciones [data-modal-ok]")
    page.wait_for_selector(".modal-caja", state="detached")
    assert "Gs 15.000" in page.inner_text(".meta-card"), page.inner_text(".meta-card")

    # Ver / Editar: acciones de edición con iconos
    page.click("[data-meta-ver]")
    page.wait_for_selector("#panel-detalle-meta:not(.oculto)")
    page.click("#meta-editar")
    page.wait_for_selector("#panel-meta:not(.oculto)")
    assert page.is_visible("#meta-acciones-edicion")
    page.click("#meta-edit-pausar")
    page.wait_for_selector("text=Meta pausada.")
    assert 'data-icono="reactivar"' in page.inner_html("#meta-edit-pausar")
    page.click("#meta-edit-pausar")
    page.wait_for_selector("text=Meta reactivada.")

    # Convertir a reservado con confirmación por modal propio
    page.click("#meta-edit-convertir")
    page.wait_for_selector(".modal-caja")
    page.click(".modal-acciones [data-modal-ok]")
    page.wait_for_selector("text=Modo cambiado a reservado.")
    page.wait_for_selector(".modal-caja", state="detached")

    # Reservado con saldo: archivar y eliminar deben proteger el saldo
    page.click("#meta-edit-archivar")
    page.wait_for_timeout(150)
    assert "saldo reservado" in page.inner_text("#aviso").lower(), page.inner_text("#aviso")
    page.click("#meta-edit-eliminar")
    page.wait_for_selector(".modal-caja")
    page.click(".modal-acciones [data-modal-ok]")
    page.wait_for_selector(".modal-caja", state="detached")
    page.wait_for_timeout(150)
    assert "no se puede eliminar" in page.inner_text("#aviso").lower(), page.inner_text("#aviso")

    # Liberar saldo desde el detalle y eliminar la meta
    page.click("#cerrar-meta")
    page.wait_for_timeout(100)
    page.click("#meta-liberar")
    page.wait_for_selector(".modal-caja")
    page.click(".modal-acciones [data-modal-ok]")
    page.wait_for_selector("text=Saldo liberado")
    page.wait_for_selector(".modal-caja", state="detached")
    page.wait_for_timeout(150)
    page.click("#meta-editar")
    page.wait_for_selector("#panel-meta:not(.oculto)")
    page.click("#meta-edit-eliminar")
    page.wait_for_selector(".modal-caja")
    page.click(".modal-acciones [data-modal-ok]")
    page.wait_for_selector("text=Meta eliminada.")
    assert page.locator(".meta-card").count() == 0

    # Accesos de Presupuesto: crear fijo directo desde la tarjeta de acceso
    page.click('.barra-inferior [data-vista="presupuesto"]')
    page.click("#presupuesto-ir-fijos-nuevo")
    page.wait_for_selector("#panel-fijo:not(.oculto)")
    assert page.is_visible("#vista-fijos")
    assert page.is_hidden("#vista-presupuesto")
    assert page.is_visible("#nuevo-fijo")

    # Apoyo: datos completos por transferencia y agradecimiento con aviso de GitHub
    page.click('#abrir-ajustes')
    texto = page.inner_text("#apoyo-metodos")
    for dato in ["Banco Familiar", "813467643", "81-3467643", "Jhoan Ramirez", "7007909", "+595961751338"]:
        assert dato.lower() in texto.lower(), (dato, texto)
    page.click("#apoyo-agradecer")
    page.wait_for_selector(".modal-caja")
    assert "gracias" in page.inner_text(".modal-caja").lower()
    assert "github" in page.inner_text(".modal-caja").lower()
    page.click("[data-modal-ok]")
    page.wait_for_selector(".modal-caja", state="detached")

    assert not errores, errores
    assert not dialogos, dialogos
    browser.close()
print("OK Ahorros (tarjetas, aportar/retirar, editar con iconos, eliminar protegido) + ayuda + accesos + apoyo")
