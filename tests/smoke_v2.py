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
    dialogos_nativos = []
    page.on("dialog", lambda d: (dialogos_nativos.append(d.message), d.accept()))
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
    assert page.is_checked("#onb-presupuesto-activo")
    page.uncheck("#onb-presupuesto-activo")
    assert page.is_hidden("#onb-presupuesto-campo")
    page.check("#onb-presupuesto-activo")
    assert page.is_visible("#onb-presupuesto-campo")
    assert page.input_value("#onb-presupuesto") == "800.000", page.input_value("#onb-presupuesto")
    page.click("#onb-siguiente")
    page.click("#onb-siguiente")
    assert page.is_visible('[data-onb-paso="3"]')
    assert "metas de ahorro" in page.inner_text('[data-onb-paso="3"]').lower()
    assert page.inner_text("#onb-siguiente").lower() == "listo"
    page.click("#onb-siguiente")
    page.wait_for_selector("#onboarding", state="hidden")
    assert page.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      const s = reg.datos.settings;
      return s.usuario === 'Ana' && s.ingresoMensual === 1000000 && s.presupuesto === 800000 && s.presupuestoActivo === true && s.onboarding === true;
    }""")
    print("OK onboarding 4 pasos: nombre + ingreso formateado + presupuesto sugerido 80% (opcional) + metas + se guarda")

    # Inicio limpio: sin botones repetidos y con Primeros pasos que se puede cerrar
    page.wait_for_selector("#vista-panel:not(.oculto)")
    assert page.is_visible("#panel-guia")
    guia_texto = page.inner_text("#panel-guia").lower()
    assert "botón naranja" in guia_texto and "egreso" in guia_texto and "ingreso" in guia_texto, guia_texto
    assert page.locator('#panel-guia button:has-text("Cargar")').count() == 0
    assert page.is_visible("#guia-crear-fijo") and "gasto fijo" in page.inner_text("#guia-crear-fijo").lower()
    assert page.locator("#vista-panel >> text=Ver presupuesto").count() == 0
    assert page.locator("#vista-panel >> text=Ver gastos fijos").count() == 0
    assert page.locator("#vista-panel h2", has_text="Ingresos").count() == 1
    page.click("#cerrar-primeros-pasos")
    page.wait_for_selector("#panel-guia", state="hidden")
    assert page.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      return reg.datos.settings.guiaCerrada === true;
    }""")
    print("OK Inicio limpio (sin accesos repetidos, 'Ingresos') y Primeros pasos cerrable y persistente")

    # 6 lugares en la barra: Presupuesto y Gastos fijos separados; Ajustes en la cabecera
    for vista in ["panel", "movimientos", "presupuesto", "fijos", "ahorros"]:
        page.click(f'.barra-inferior [data-vista="{vista}"]')
        assert page.is_visible(f"#vista-{vista}"), vista
        if vista == "presupuesto":
            assert page.is_visible("#presupuesto-ir-fijos") and page.is_hidden("#aj-presupuesto")
        if vista == "fijos":
            assert page.is_visible("#nuevo-fijo") and page.is_visible("#lista-recurrentes")
            assert page.locator("#vista-fijos .presupuesto-explica").count() == 0
        if vista == "ahorros":
            # La explicacion vive en el icono de ayuda global (modal), no en una tarjeta fija.
            assert page.locator("#ayuda-metas").count() == 0
            page.click('[data-ayuda="ahorros"]')
            page.wait_for_selector(".modal-caja")
            assert "meta de ahorro" in page.inner_text(".modal-caja").lower()
            page.click(".modal-caja [data-modal-ok]")
            page.wait_for_selector(".modal-caja", state="detached")
    page.click("#abrir-ajustes")
    assert page.is_visible("#vista-ajustes")
    assert page.is_visible("#apoyo-proyecto")
    assert "apoyá el proyecto" in page.inner_text("#apoyo-proyecto").lower()
    datos_apoyo = page.inner_text("#apoyo-metodos")
    for dato in ["813467643", "81-3467643", "Jhoan Ramirez", "7007909", "+595961751338"]:
        assert dato in datos_apoyo, (dato, datos_apoyo)
    assert "otros bancos" in datos_apoyo
    assert page.get_attribute("#apoyo-github", "href") == "https://github.com/CuDev73/misgastospy"
    print("OK 6 lugares + Presupuesto y Gastos fijos separados + Ajustes en cabecera + ayuda global + apoyo por transferencia")

    # Navegacion inferior: 6 lugares, "+" central 48x48 pixel-art, iconos 22px y etiquetas VT323 16px
    nav = page.evaluate("""() => {
      const bar = document.querySelector('.barra-inferior');
      const items = [...bar.querySelectorAll('.nav-item')];
      const mas = bar.querySelector('.nav-mas');
      const csMas = getComputedStyle(mas);
      const item = items.find(x => x.dataset.vista === 'panel');
      const ico = item.querySelector('.icono-pixel');
      return {
        cantidad: items.length,
        etiquetas: items.map(x => x.textContent.trim()).filter(Boolean),
        mas: [Math.round(mas.getBoundingClientRect().width), Math.round(mas.getBoundingClientRect().height), csMas.borderRadius, csMas.backgroundColor, csMas.borderTopWidth],
        icono: Math.round(ico.getBoundingClientRect().width),
        etiqueta: getComputedStyle(item).fontSize,
        familia: getComputedStyle(item).fontFamily,
        alto: item.getBoundingClientRect().height,
      };
    }""")
    assert nav["cantidad"] == 6, nav
    assert nav["etiquetas"] == ["Inicio", "Movimientos", "Anotar", "Presupuesto", "Fijos", "Ahorros"], nav
    assert nav["mas"] == [48, 48, "0px", "rgb(232, 93, 4)", "3px"], nav["mas"]
    assert nav["icono"] == 22 and nav["etiqueta"] == "16px" and "VT323" in nav["familia"] and nav["alto"] >= 44, nav
    print("OK barra inferior 6 lugares + boton central pixel-art 48px naranja")

    # Alta manual: boton + -> selector Egreso/Ingreso -> modal de alta con formato de miles en vivo
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click("#nav-nuevo")
    page.wait_for_selector(".modal-caja")
    assert "¿qué querés anotar?" in page.inner_text(".modal-caja").lower()
    assert page.locator(".modal-caja [data-nuevo-tipo]").count() == 2
    page.click('.modal-caja [data-nuevo-tipo="gasto"]')
    page.wait_for_selector("#panel-alta:not(.oculto)")
    assert page.input_value("#m-tipo") == "gasto"
    page.fill("#m-monto", "12500")
    assert page.input_value("#m-monto") == "12.500", page.input_value("#m-monto")
    page.fill("#m-comercio", "Superseis")
    assert page.input_value("#m-categoria") == "Alimentos"
    page.click("#guardar-manual")
    page.wait_for_selector("#vista-panel", state="visible")
    assert "Gs 12.500" in page.inner_text("#kpi-gastado"), page.inner_text("#kpi-gastado")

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

    # Fijo en su propia vista, con auto-post, categoria inline y recordatorio configurable
    page.click('.barra-inferior [data-vista="fijos"]')
    assert page.is_visible("#vista-fijos")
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
    page.eval_on_selector("#f-crear-categoria", "el => el.scrollIntoView({ block: 'center' })")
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
    assert "3 días antes" in page.inner_text("#lista-recurrentes").lower()
    print("OK fijo con categoria inline, recordatorio configurable y auto-post")

    # Presupuesto como apartado propio: techo total + presupuesto por categoria
    page.click('.barra-inferior [data-vista="presupuesto"]')
    assert page.is_visible("#vista-presupuesto")
    assert page.locator("#vista-presupuesto .presupuesto-explica").count() == 0
    assert page.is_hidden("#presupuesto-desactivado")
    assert page.is_visible("#desactivar-presupuesto")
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
    assert "Gastado Gs 12.500 de Gs 20.000" in page.inner_text("#lista-presupuestos")
    assert "Asignado: Gs 20.000" in page.inner_text("#presupuesto-asignado")
    # editar limite inline con formato en vivo
    edit = page.locator('#lista-presupuestos [data-presupuesto-monto="Alimentos"]')
    assert edit.input_value() == "20.000"
    page.fill('#lista-presupuestos [data-presupuesto-monto="Alimentos"]', "30000")
    assert edit.input_value() == "30.000"
    edit.dispatch_event("change")
    page.wait_for_selector("#lista-presupuestos >> text=de Gs 30.000")
    # quitar presupuesto por categoria (confirmacion con modal propio, no confirm nativo)
    page.click('#lista-presupuestos [data-presupuesto-quitar="Alimentos"]')
    page.wait_for_selector(".modal-caja")
    page.click(".modal-caja [data-modal-ok]")
    page.wait_for_selector("text=Presupuesto quitado.")
    page.wait_for_selector(".modal-caja", state="detached")
    assert "Todavía no creaste presupuestos por categoría" in page.inner_text("#lista-presupuestos")
    # volver a crearlo para probar el resumen
    page.select_option("#presupuesto-nueva-categoria", "Alimentos")
    page.fill("#presupuesto-nuevo-monto", "20000")
    page.click("#crear-presupuesto")
    page.wait_for_selector("#lista-presupuestos >> text=Alimentos")
    assert "Gs 300.000" in page.inner_text("#presupuesto-resumen-efectivo")
    assert "Gs 250.000" in page.inner_text("#presupuesto-resumen-fijos")
    assert "Gs 12.500" in page.inner_text("#presupuesto-resumen-variable")
    assert "Gs 37.500" in page.inner_text("#presupuesto-resumen-disponible")
    print("OK Presupuesto propio: techo total, resumen del mes y presupuestos por categoria (crear/editar/quitar)")

    # Presupuesto opcional: desactivarlo oculta el techo y en Inicio muestra el balance real
    page.click("#desactivar-presupuesto")
    page.wait_for_selector("#presupuesto-desactivado:not(.oculto)")
    assert page.is_hidden("#contenido-presupuesto")
    assert page.is_hidden("#desactivar-presupuesto")
    assert page.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      return reg.datos.settings.presupuestoActivo === false;
    }""")
    page.click('.barra-inferior [data-vista="panel"]')
    assert page.inner_text("#kpi-podes-titulo").strip().lower() == "balance del mes"
    detalle_balance = page.inner_text("#kpi-podes-detalle")
    assert "Ingresos Gs 0 − gastos Gs 12.500" in detalle_balance, detalle_balance
    assert "Gs -12.500" in page.inner_text("#kpi-podes-gastar"), page.inner_text("#kpi-podes-gastar")
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click('#tabs-mov [data-tab-mov="resumen"]')
    proyeccion = page.inner_text("#proyeccion-resumen")
    assert "Configurá un presupuesto" not in proyeccion and "saldo estimado" in proyeccion.lower(), proyeccion
    page.click('.barra-inferior [data-vista="presupuesto"]')
    page.click("#activar-presupuesto")
    page.wait_for_selector("#contenido-presupuesto:not(.oculto)")
    assert page.is_hidden("#presupuesto-desactivado")
    assert page.is_visible("#desactivar-presupuesto")
    assert "Gs 37.500" in page.inner_text("#presupuesto-resumen-disponible")
    print("OK presupuesto opcional: desactivar/activar y balance real del mes en Inicio")

    # Inicio muestra los fijos del mes y el disponible con ellos descontados
    page.click('.barra-inferior [data-vista="panel"]')
    assert "Gs 250.000" in page.inner_text("#kpi-fijos"), page.inner_text("#kpi-fijos")
    assert "1 fijo activo" in page.inner_text("#kpi-fijos-detalle").lower(), page.inner_text("#kpi-fijos-detalle")
    assert "Gs 37.500" in page.inner_text("#kpi-podes-gastar"), page.inner_text("#kpi-podes-gastar")
    print("OK Inicio muestra fijos del mes y 'Disponible' descuenta fijos y gastos")

    # Sin duplicados al recargar
    page.reload(wait_until="networkidle")
    n = page.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      return reg.datos.movimientos.length;
    }""")
    assert n == 2, f"esperaba 2 movimientos sin duplicar auto-post, hubo {n}"
    assert "Gs 37.500" in page.inner_text("#kpi-podes-gastar")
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

    # Selector del boton +: Egreso (rojo) o Ingreso (verde); luego el modal con tipo preseleccionado
    page.click("#nav-nuevo")
    page.wait_for_selector(".modal-caja")
    color_egreso = page.evaluate("getComputedStyle(document.querySelector('.opcion-nuevo.egreso')).borderLeftColor")
    color_ingreso = page.evaluate("getComputedStyle(document.querySelector('.opcion-nuevo.ingreso')).borderLeftColor")
    assert color_egreso == "rgb(189, 47, 37)" and color_ingreso == "rgb(35, 122, 59)", (color_egreso, color_ingreso)
    page.click('.modal-caja [data-nuevo-tipo="ingreso"]')
    page.wait_for_selector("#panel-alta:not(.oculto)")
    assert page.input_value("#m-tipo") == "ingreso"
    assert "ingreso" in page.inner_text("#titulo-alta").lower()
    cat_ingreso = page.locator("#m-categoria option").all_inner_texts()
    assert cat_ingreso == ["Sueldo", "Venta", "Otro ingreso"], cat_ingreso
    color_ingreso_sel = page.evaluate("getComputedStyle(document.querySelector('#selector-tipo .ingreso')).color")
    assert color_ingreso_sel == "rgb(35, 122, 59)", color_ingreso_sel
    page.click("#selector-tipo [data-tipo='gasto']")
    cat_egreso = page.locator("#m-categoria option").all_inner_texts()
    assert "Alimentos" in cat_egreso and "Sueldo" not in cat_egreso, cat_egreso
    color_egreso_sel = page.evaluate("getComputedStyle(document.querySelector('#selector-tipo .egreso')).color")
    assert color_egreso_sel == "rgb(189, 47, 37)", color_egreso_sel
    page.click("#selector-tipo [data-tipo='ingreso']")
    page.fill("#m-monto", "50000")
    assert page.input_value("#m-monto") == "50.000"
    page.fill("#m-comercio", "Sueldo")
    page.fill("#m-fecha", page.evaluate("new Date().toISOString().slice(0, 10)"))
    page.click("#guardar-manual")
    page.wait_for_selector("#vista-panel", state="visible")
    assert "Gs 50.000" in page.inner_text("#kpi-ingresos"), page.inner_text("#kpi-ingresos")
    print("OK boton + -> selector Egreso/Ingreso -> modal con tipo preseleccionado + categorias propias + guardar ingreso")

    # Estetica pixel-art cálida: bordes 2px, recta (radios 0px), sombras duras, sin gradientes,
    # fuentes locales legibles (Inter para textos/controles, Press Start 2P títulos, VT323 números)
    # y monto grande de 36px.
    estilo = page.evaluate("""() => {
      const cs = (sel) => getComputedStyle(document.querySelector(sel));
      const card = cs('.card'), input = cs('.input'), btn = cs('.btn-primario');
      const visibles = [...document.querySelectorAll('body *')].filter(e => e.offsetParent !== null);
      return {
        card: [card.borderTopWidth, card.borderTopStyle, card.borderRadius],
        cardSombra: card.boxShadow,
        input: [input.borderTopWidth, input.borderTopStyle, input.borderRadius],
        btn: [btn.borderTopWidth, btn.borderTopStyle, btn.borderRadius],
        monto: cs('.monto-grande').fontSize,
        gradientes: visibles.filter(e => getComputedStyle(e).backgroundImage !== 'none').length,
        sombras: visibles.filter(e => getComputedStyle(e).boxShadow !== 'none').length,
        fuentesListas: [
          document.fonts.check('16px "Inter"'),
          document.fonts.check('16px "Press Start 2P"'),
          document.fonts.check('16px "VT323"'),
        ],
        bodyFuente: cs('body').fontFamily,
        radii: [...new Set(visibles.map(e => getComputedStyle(e).borderRadius))],
      };
    }""")
    assert estilo["card"] == ["2px", "solid", "0px"], estilo["card"]
    assert "4px 4px 0px" in estilo["cardSombra"], estilo["cardSombra"]
    assert estilo["input"] == ["2px", "solid", "0px"], estilo["input"]
    assert estilo["btn"] == ["2px", "solid", "0px"], estilo["btn"]
    assert estilo["monto"] == "36px", estilo["monto"]
    assert estilo["gradientes"] == 0 and estilo["sombras"] > 0, estilo
    assert all(estilo["fuentesListas"]), estilo["fuentesListas"]
    assert "Inter" in estilo["bodyFuente"], estilo["bodyFuente"]
    assert "Pixelify" not in estilo["bodyFuente"], estilo["bodyFuente"]
    assert estilo["radii"] == ["0px"], estilo["radii"]
    tabular = page.evaluate("getComputedStyle(document.querySelector('#kpi-gastado')).fontVariantNumeric")
    assert "tabular-nums" in tabular, tabular
    print("OK estetica pixel-art: bordes 2px, recta, sombras duras, fuentes locales legibles, monto 36px, tabular-nums")

    # Personalizacion
    page.click("#alternar-modo")
    assert page.get_attribute("html", "data-modo") == "oscuro"
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--ok').trim().toLowerCase()") == "#a6e86b"
    page.click('#abrir-ajustes')
    paletas_texto = page.inner_text("#opciones-paleta").lower()
    for nombre_paleta in ["naranja", "verde azulado", "café", "vino", "personalizada"]:
        assert nombre_paleta in paletas_texto, (nombre_paleta, paletas_texto)
    assert page.get_attribute('.paleta[data-paleta="quixotic"]', "aria-label") == "Paleta Naranja"
    assert page.locator('#opciones-paleta .paleta-nombre').count() == 5
    page.click('.paleta[data-paleta="vino"]')
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--brand').trim().toLowerCase()") == "#c46e6f"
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
    assert "Gs 37.500" in page.inner_text("#kpi-podes-gastar"), f"tras desbloquear: {page.inner_text('#kpi-podes-gastar')}"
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
    page.click('#abrir-ajustes')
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
    assert "Gs 37.500" in page.inner_text("#kpi-podes-gastar")
    print("OK offline: Service Worker sirve app shell y IndexedDB conserva datos")
    ctx.set_offline(False)

    # Alerta de duplicado por monto+fecha+comercio
    page.click('.barra-inferior [data-vista="movimientos"]')
    page.click("#nav-nuevo")
    page.wait_for_selector(".modal-caja")
    page.click('.modal-caja [data-nuevo-tipo="gasto"]')
    page.wait_for_selector("#panel-alta:not(.oculto)")
    page.fill("#m-monto", "12500")
    page.fill("#m-comercio", "Superseis")
    page.click("#guardar-manual")
    page.wait_for_selector("text=coincide con un fijo auto-posteado")
    print("OK alerta de duplicado por monto+fecha+comercio")

    # Crear gasto fijo desde onboarding y desde Primeros pasos (contexto limpio)
    ctx2 = browser.new_context(viewport={"width": 390, "height": 844})
    page2 = ctx2.new_page()
    errores2 = []
    page2.on("pageerror", lambda e: errores2.append(f"pageerror: {e}"))
    page2.on("console", lambda m: errores2.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
    page2.goto(URL, wait_until="networkidle")
    page2.wait_for_selector("#onboarding:not(.oculto)")
    page2.click("#onb-siguiente")
    page2.click("#onb-siguiente")
    assert page2.is_visible("#onb-crear-fijo")
    page2.click("#onb-crear-fijo")
    page2.wait_for_selector("#panel-fijo:not(.oculto)")
    assert page2.is_visible("#vista-fijos")
    assert "nuevo gasto fijo" in page2.inner_text("#titulo-fijo").lower()
    page2.click("#cerrar-fijo")
    page2.click('.barra-inferior [data-vista="panel"]')
    assert page2.is_visible("#panel-guia")
    page2.click("#guia-crear-fijo")
    page2.wait_for_selector("#panel-fijo:not(.oculto)")
    assert page2.is_visible("#vista-fijos")
    assert "nuevo gasto fijo" in page2.inner_text("#titulo-fijo").lower()
    assert page2.evaluate("""async () => {
      const db = await new Promise(r=>{const q=indexedDB.open('gastos-local',1);q.onsuccess=()=>r(q.result)});
      const reg = await new Promise(r=>{const q=db.transaction('estado','readonly').objectStore('estado').get('principal');q.onsuccess=()=>r(q.result)});
      return reg.datos.settings.onboarding === true && reg.datos.settings.guiaCerrada === true;
    }""")
    assert not errores2, errores2
    ctx2.close()
    print("OK crear gasto fijo desde onboarding y desde Primeros pasos")

    print("ERRORES DE CONSOLA:", errores if errores else "ninguno")
    assert not errores, errores
    assert not dialogos_nativos, dialogos_nativos
    browser.close()
print("VERIFICACION PASO 2: exit 0")
