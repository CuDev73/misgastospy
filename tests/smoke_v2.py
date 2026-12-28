import os
from playwright.sync_api import sync_playwright

URL = os.environ.get("URL_SMOKE", "http://127.0.0.1:8080")
errores = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(accept_downloads=True, viewport={"width": 390, "height": 844})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
    page.on("console", lambda m: errores.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page.on("dialog", lambda d: d.accept())
    page.goto(URL, wait_until="networkidle")

    # Presentacion inicial (onboarding): nombre, ingreso y presupuesto sugerido
    page.wait_for_selector("#onboarding:not(.oculto)")
    assert page.locator("#onboarding .onb-punto").count() == 4
    assert page.locator("#onboarding .onboarding-paso").count() == 4
    page.click("#onb-siguiente")
    page.fill("#onb-nombre", "Ana")
    page.fill("#onb-ingreso", "1000000")
    assert page.input_value("#onb-ingreso") == "1.000.000", page.input_value("#onb-ingreso")
    assert page.input_value("#onb-presupuesto") == "800.000", page.input_value("#onb-presupuesto")
    assert "80 %" in page.inner_text("#onb-presupuesto-ayuda")
    page.click("#onb-siguiente")
    page.click("#onb-siguiente")
    assert page.is_visible('[data-onb-paso="3"]')
    assert "Metas de ahorro" in page.inner_text('[data-onb-paso="3"]')
    assert page.inner_text("#onb-siguiente") == "Listo"
    page.click("#onb-siguiente")
    page.wait_for_selector("#onboarding", state="hidden")
    assert page.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      const s = reg.datos.settings;
      return s.usuario === 'Ana' && s.ingresoMensual === 1000000 && s.presupuesto === 800000 && s.onboarding === true;
    }""")
    print("OK onboarding 4 pasos: nombre + ingreso formateado + presupuesto sugerido 80% + metas + se guarda")

    # 5 secciones: Presupuesto incluye Pestana Presupuesto y Gastos fijos
    for vista in ["panel", "movimientos", "presupuesto", "ahorros", "ajustes"]:
        page.click(f'.barra-inferior [data-vista="{vista}"]')
        assert page.is_visible(f"#vista-{vista}"), vista
        if vista == "presupuesto":
            assert page.is_visible("#subvista-presupuesto") and page.is_hidden("#subvista-fijos")
            assert page.is_hidden("#aj-presupuesto")
        if vista == "ahorros":
            assert page.is_visible("#ayuda-metas")
            assert "¿Qué es una meta de ahorro?" in page.inner_text("#ayuda-metas")
        if vista == "ajustes":
            assert page.is_visible("#apoyo-proyecto")
            assert "Apoyá el proyecto" in page.inner_text("#apoyo-proyecto")
            assert "compartiendo" in page.inner_text("#apoyo-metodos")
            assert page.get_attribute("#apoyo-github", "href") == "https://github.com/CuDev73/misgastospy"
    print("OK 5 secciones + Presupuesto propio + explicacion de metas + apoyo al proyecto")

    # Navegacion inferior: 6 lugares, "+" central 44x44 recto verde suave, iconos 20px y etiquetas 11px
    nav = page.evaluate("""() => {
      const bar = document.querySelector('.barra-inferior');
      const items = [...bar.querySelectorAll('.nav-item')];
      const mas = bar.querySelector('.nav-mas');
      const csMas = getComputedStyle(mas);
      const item = items.find(x => x.dataset.vista === 'panel');
      const svg = item.querySelector('svg');
      return {
        cantidad: items.length,
        etiquetas: items.map(x => x.textContent.trim()).filter(Boolean),
        mas: [mas.getBoundingClientRect().width, mas.getBoundingClientRect().height, csMas.borderRadius, csMas.backgroundColor, csMas.borderTopWidth],
        icono: svg.getBoundingClientRect().width,
        etiqueta: getComputedStyle(item).fontSize,
        alto: item.getBoundingClientRect().height,
      };
    }""")
    assert nav["cantidad"] == 6, nav
    assert nav["etiquetas"] == ["Inicio", "Movimientos", "Presupuesto", "Ahorros", "Ajustes"], nav
    assert nav["mas"] == [44, 44, "0px", "rgb(226, 241, 233)", "1px"], nav["mas"]
    assert nav["icono"] == 20 and nav["etiqueta"] == "11px" and nav["alto"] >= 44, nav
    print("OK barra inferior 6 lugares + boton central 44px recto verde suave")

    # Alta manual desde el boton central con formato de miles en vivo
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click("#nav-nuevo")
    page.fill("#m-monto", "12500")
    assert page.input_value("#m-monto") == "12.500", page.input_value("#m-monto")
    page.fill("#m-comercio", "Superseis")
    assert page.input_value("#m-categoria") == "Alimentos"
    page.click("#guardar-manual")
    page.wait_for_selector("#vista-panel", state="visible")
    assert "₲ 12.500" in page.inner_text("#kpi-gastado"), page.inner_text("#kpi-gastado")

    # Inicio: disponible, fijos del mes, gastado, ingresado y ultimos movimientos
    inicio = page.evaluate("""() => ({
      visible: ['kpi-podes-gastar', 'kpi-fijos', 'kpi-gastado', 'kpi-ingresos', 'historial-reciente'].every(id => !!document.getElementById(id)?.offsetParent),
      grafico: !!document.getElementById('grafico-barras')?.closest('#vista-panel'),
      comparacion: !!document.getElementById('kpi-comparacion')?.closest('#vista-panel'),
      filas: document.querySelectorAll('#historial-reciente tbody tr').length,
    })""")
    assert inicio == {"visible": True, "grafico": False, "comparacion": False, "filas": 1}, inicio
    assert "Sin gastos fijos activos" in page.inner_text("#kpi-fijos-detalle")
    print("OK alta manual + categoria por reglas + formato en vivo; Inicio con resumen de fijos y ultimos movimientos")

    # Grafico y comparacion viven en la pestana Resumen de Movimientos
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click('#tabs-mov [data-tab-mov="resumen"]')
    assert page.is_visible("#mov-resumen"), "Resumen debe verse dentro de Movimientos"
    assert "mes anterior" in page.inner_text("#kpi-comparacion")
    assert page.locator("#grafico-barras .barra").count() == 6
    assert page.locator("#serie-area path").count() >= 1
    page.click('#tabs-mov [data-tab-mov="lista"]')
    assert page.is_visible("#mov-lista") and "Superseis" in page.inner_text("#tabla-movimientos")
    print("OK pestana Resumen en Movimientos con comparacion, grafico y saldo proyectado")

    # Fijo con auto-post, categoria inline y recordatorio configurable
    page.click('.barra-inferior [data-vista="presupuesto"]')
    page.click('#tabs-presupuesto [data-subpresupuesto="fijos"]')
    assert page.is_visible("#subvista-fijos")
    page.click("#nuevo-fijo")
    hoy = page.evaluate("new Date().getDate()")
    page.fill("#f-nombre", "Alquiler")
    page.fill("#f-monto", "250000")
    assert page.input_value("#f-monto") == "250.000", page.input_value("#f-monto")
    page.fill("#f-dia", str(hoy))
    page.select_option("#f-tipo", "fijo")
    # crear categoria personalizada desde el formulario
    page.click("#f-toggle-categoria")
    assert page.is_visible("#f-nueva-categoria-fila")
    page.fill("#f-nueva-categoria-nombre", "Servicios")
    page.click("#f-crear-categoria")
    page.wait_for_selector("text=Categoría \"Servicios\" creada.")
    assert page.input_value("#f-categoria") == "Servicios", page.input_value("#f-categoria")
    assert page.is_hidden("#f-nueva-categoria-fila")
    # recordatorio configurable: 3 dias antes
    page.select_option("#f-aviso", "3")
    page.check("#f-autopost")
    page.click("#guardar-fijo")
    page.wait_for_selector("#lista-recurrentes >> text=Alquiler")
    assert "Servicios" in page.inner_text("#lista-recurrentes")
    assert "3 días antes" in page.inner_text("#lista-recurrentes")
    print("OK fijo con categoria inline, recordatorio configurable y auto-post")

    # Presupuesto como apartado propio: techo total + presupuesto por categoria
    page.click('#tabs-presupuesto [data-subpresupuesto="presupuesto"]')
    assert page.is_visible("#subvista-presupuesto")
    page.fill("#presupuesto-total", "300000")
    assert page.input_value("#presupuesto-total") == "300.000", page.input_value("#presupuesto-total")
    page.locator("#presupuesto-total").dispatch_event("change")
    page.wait_for_selector("text=Presupuesto actualizado.")
    assert page.input_value("#presupuesto-total") == "300.000"
    assert page.locator("#presupuesto-nueva-categoria option[value='Alimentos']").count() == 1
    page.select_option("#presupuesto-nueva-categoria", "Alimentos")
    page.fill("#presupuesto-nuevo-monto", "20000")
    assert page.input_value("#presupuesto-nuevo-monto") == "20.000"
    page.click("#crear-presupuesto")
    page.wait_for_selector("#lista-presupuestos >> text=Alimentos")
    assert "Gastado ₲ 12.500 de ₲ 20.000" in page.inner_text("#lista-presupuestos")
    assert "Asignado: ₲ 20.000" in page.inner_text("#presupuesto-asignado")
    # editar limite inline con formato en vivo
    edit = page.locator('#lista-presupuestos [data-presupuesto-monto="Alimentos"]')
    assert edit.input_value() == "20.000"
    page.fill('#lista-presupuestos [data-presupuesto-monto="Alimentos"]', "30000")
    assert edit.input_value() == "30.000"
    edit.dispatch_event("change")
    page.wait_for_selector("#lista-presupuestos >> text=de ₲ 30.000")
    # quitar presupuesto por categoria
    page.click('#lista-presupuestos [data-presupuesto-quitar="Alimentos"]')
    page.wait_for_selector("text=Presupuesto quitado.")
    assert "Todavía no creaste presupuestos por categoría" in page.inner_text("#lista-presupuestos")
    # volver a crearlo para probar el resumen
    page.select_option("#presupuesto-nueva-categoria", "Alimentos")
    page.fill("#presupuesto-nuevo-monto", "20000")
    page.click("#crear-presupuesto")
    page.wait_for_selector("#lista-presupuestos >> text=Alimentos")
    assert "₲ 300.000" in page.inner_text("#presupuesto-resumen-efectivo")
    assert "₲ 250.000" in page.inner_text("#presupuesto-resumen-fijos")
    assert "₲ 12.500" in page.inner_text("#presupuesto-resumen-variable")
    assert "₲ 37.500" in page.inner_text("#presupuesto-resumen-disponible")
    print("OK Presupuesto propio: techo total, resumen del mes y presupuestos por categoria (crear/editar/quitar)")

    # Inicio muestra los fijos del mes y el disponible con ellos descontados
    page.click('.barra-inferior [data-vista="panel"]')
    assert "₲ 250.000" in page.inner_text("#kpi-fijos"), page.inner_text("#kpi-fijos")
    assert "1 fijo activo" in page.inner_text("#kpi-fijos-detalle"), page.inner_text("#kpi-fijos-detalle")
    assert "₲ 37.500" in page.inner_text("#kpi-podes-gastar"), page.inner_text("#kpi-podes-gastar")
    print("OK Inicio muestra fijos del mes y 'Disponible' descuenta fijos y gastos")

    # Sin duplicados al recargar
    page.reload(wait_until="networkidle")
    n = page.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      return reg.datos.movimientos.length;
    }""")
    assert n == 2, f"esperaba 2 movimientos sin duplicar auto-post, hubo {n}"
    assert "₲ 37.500" in page.inner_text("#kpi-podes-gastar")
    print("OK auto-post idempotente (sin duplicados tras recarga)")

    # Filtros y busqueda
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click('#filtros-mov [data-filtro="ingreso"]')
    assert "No hay movimientos" in page.inner_text("#tabla-movimientos")
    page.click('#filtros-mov [data-filtro="todos"]')
    page.fill("#buscar-mov", "Superseis")
    assert "Superseis" in page.inner_text("#tabla-movimientos")
    assert "Alquiler" not in page.inner_text("#tabla-movimientos")
    print("OK filtros y busqueda")

    # Selector Egreso/Ingreso: por defecto Egreso, categorias propias y colores
    page.click("#nav-nuevo")
    assert page.get_attribute("#selector-tipo [data-tipo='gasto']", "class").find("activa") >= 0
    assert page.get_attribute("#m-tipo", "value") == "gasto"
    cat_egreso = page.locator("#m-categoria option").all_inner_texts()
    assert "Alimentos" in cat_egreso and "Sueldo" not in cat_egreso, cat_egreso
    color_egreso = page.evaluate("getComputedStyle(document.querySelector('#selector-tipo .egreso')).color")
    page.click("#selector-tipo [data-tipo='ingreso']")
    cat_ingreso = page.locator("#m-categoria option").all_inner_texts()
    assert cat_ingreso == ["Sueldo", "Venta", "Otro ingreso"], cat_ingreso
    color_ingreso = page.evaluate("getComputedStyle(document.querySelector('#selector-tipo .ingreso')).color")
    assert color_egreso == "rgb(163, 45, 45)" and color_ingreso == "rgb(59, 109, 17)", (color_egreso, color_ingreso)
    page.fill("#m-monto", "50000")
    assert page.input_value("#m-monto") == "50.000"
    page.fill("#m-comercio", "Sueldo")
    page.fill("#m-fecha", page.evaluate("new Date().toISOString().slice(0, 10)"))
    page.click("#guardar-manual")
    page.wait_for_selector("#vista-panel", state="visible")
    assert "₲ 50.000" in page.inner_text("#kpi-ingresos"), page.inner_text("#kpi-ingresos")
    print("OK selector Egreso (rojo, por defecto) / Ingreso (verde) + categorias de ingreso + guardar ingreso")

    # Estetica: plana, bordes 1px, recta (radios 0px), Inter 400/500, 20px monto grande, tabular-nums
    estilo = page.evaluate("""() => {
      const cs = (sel) => getComputedStyle(document.querySelector(sel));
      const card = cs('.card'), input = cs('.input'), btn = cs('.btn-primario');
      const visibles = [...document.querySelectorAll('body *')].filter(e => e.offsetParent !== null);
      return {
        card: [card.borderTopWidth, card.borderTopStyle, card.borderRadius, card.boxShadow],
        input: [input.borderTopWidth, input.borderTopStyle, input.borderRadius],
        btn: [btn.borderTopWidth, btn.borderTopStyle, btn.borderRadius],
        monto: cs('.monto-grande').fontSize,
        pesos: [...new Set(visibles.map(e => getComputedStyle(e).fontWeight))].sort(),
        gradientes: visibles.filter(e => getComputedStyle(e).backgroundImage !== 'none').length,
        sombras: visibles.filter(e => getComputedStyle(e).boxShadow !== 'none').length,
      };
    }""")
    assert estilo["card"] == ["1px", "solid", "0px", "none"], estilo["card"]
    assert estilo["input"] == ["1px", "solid", "0px"], estilo["input"]
    assert estilo["btn"] == ["1px", "solid", "0px"], estilo["btn"]
    assert estilo["monto"] == "20px", estilo["monto"]
    assert set(estilo["pesos"]) <= {"400", "500"}, estilo["pesos"]
    assert estilo["gradientes"] == 0 and estilo["sombras"] == 0, estilo
    tabular = page.evaluate("getComputedStyle(document.querySelector('#kpi-gastado')).fontVariantNumeric")
    assert "tabular-nums" in tabular, tabular
    print("OK estetica: plano, bordes 1px, recta (radios 0px), pesos 400/500, monto 20px, sin sombras/gradientes, tabular-nums")

    # Personalizacion
    page.click("#alternar-modo")
    assert page.get_attribute("html", "data-modo") == "oscuro"
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--ok').trim().toLowerCase()") == "#c0dd97"
    page.click('.barra-inferior [data-vista="ajustes"]')
    page.click('.paleta[data-paleta="vino"]')
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()") == "#7A3040"
    page.fill("#aj-nombre", "Control")
    assert page.title() == "Control"
    print("OK modo oscuro + paleta + nombre")

    # Export JSON y CSV (antes de cifrar y despues)
    with page.expect_download() as j:
        page.click("#exportar-json")
    assert "recurrentes" in open(j.value.path(), encoding="utf-8").read()
    with page.expect_download() as c:
        page.click("#exportar-csv")
    assert "12500" in open(c.value.path(), encoding="utf-8-sig").read()
    print("OK exportar JSON y CSV")

    # Cifrado y bloqueo
    page.fill("#aj-clave", "1234")
    page.click("#activar-clave")
    page.wait_for_selector("text=Contraseña activa")
    page.reload(wait_until="networkidle")
    assert page.is_visible("#bloqueo")
    page.fill("#pin-entrada", "9999")
    page.click('#form-desbloqueo button[type=submit]')
    page.wait_for_selector("#pin-error", state="visible", timeout=10000)
    page.fill("#pin-entrada", "1234")
    page.click('#form-desbloqueo button[type=submit]')
    page.wait_for_selector("#bloqueo", state="hidden", timeout=10000)
    assert "₲ 37.500" in page.inner_text("#kpi-podes-gastar"), f"tras desbloquear: {page.inner_text('#kpi-podes-gastar')}"
    print("OK cifrado + rechaza clave incorrecta + abre con correcta + persiste")

    # Registro: el salt NO esta dentro del blob cifrado
    meta = page.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      return {cifrado: reg.cifrado, saltLen: reg.salt?.length, ivLen: reg.iv?.length, datosEsArray: Array.isArray(reg.datos)};
    }""")
    assert meta == {"cifrado": True, "saltLen": 16, "ivLen": 12, "datosEsArray": True}, meta
    print("OK salt en metadatos (16 bytes), IV 12 bytes, blob cifrado")

    # Importar JSON (sin duplicar ids existentes)
    page.click('.barra-inferior [data-vista="ajustes"]')
    with page.expect_download() as j2:
        page.click("#exportar-json")
    ruta_json = j2.value.path()
    page.set_input_files("#importar-archivo", ruta_json)
    page.wait_for_selector("text=Importados 0 movimientos nuevos")
    print("OK importar JSON sin duplicar")

    # Offline real con Service Worker
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_timeout(800)
    ctx.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    assert page.is_visible("#bloqueo"), "offline debe servir el app shell cacheado"
    page.fill("#pin-entrada", "1234")
    page.click('#form-desbloqueo button[type=submit]')
    page.wait_for_selector("#bloqueo", state="hidden", timeout=10000)
    assert "₲ 37.500" in page.inner_text("#kpi-podes-gastar")
    print("OK offline: Service Worker sirve app shell y IndexedDB conserva datos")
    ctx.set_offline(False)

    # Alerta de duplicado por monto+fecha+comercio
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click("#nav-nuevo")
    page.fill("#m-monto", "12500")
    page.fill("#m-comercio", "Superseis")
    page.click("#guardar-manual")
    page.wait_for_selector("text=coincide con un fijo auto-posteado")
    print("OK alerta de duplicado por monto+fecha+comercio")

    print("ERRORES DE CONSOLA:", errores if errores else "ninguno")
    assert not errores, errores
    browser.close()
print("VERIFICACION PASO 2: exit 0")
