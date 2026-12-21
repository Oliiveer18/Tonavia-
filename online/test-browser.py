"""Prueba de dos sesiones web aisladas. Requiere Playwright + Chromium."""
import os, shutil, sys
from playwright.sync_api import sync_playwright
base=sys.argv[1]
with sync_playwright() as p:
    path=os.environ.get('CHROMIUM_PATH') or shutil.which('chromium')
    browser=p.chromium.launch(executable_path=path, args=['--no-sandbox'])
    a=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    b=browser.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    oli=a.new_page();lali=b.new_page()
    errors=[]
    for page in [oli,lali]:
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: print('console:',m.text,flush=True) if m.type=='error' else None)
        page.on('requestfailed',lambda r: print('failed:',r.url.split('#')[0],r.failure,flush=True))
    def enter(page,key,role):
        page.goto(base+'#acceso='+key*64,wait_until='domcontentloaded')
        try: page.wait_for_function(f'window.__juego && __juego.S.me === "{role}" && G.online.canPlay()',timeout=25000)
        except Exception:
            print('Error UI:',page.locator('body').inner_text()[:1000],errors,flush=True)
            raise
    enter(oli,'a','oli');enter(lali,'b','lali')
    oli.wait_for_function('!__juego.est.jugadores.lali.onlineAusente && __juego.est.jugadores.lali.remoto',timeout=15000)
    lali.wait_for_function('!__juego.est.jugadores.oli.onlineAusente && __juego.est.jugadores.oli.remoto',timeout=15000)
    assert oli.evaluate('__juego.est.semilla')==lali.evaluate('__juego.est.semilla')
    # Mover desde las teclas reales. Si el primer camino bloquea, fixture de posición en zona libre.
    oli.evaluate('Object.assign(__juego.est.jugadores.oli,{x:8*16+8,y:28*16+14})')
    lali.wait_for_function('Math.abs(__juego.est.jugadores.oli.x-(8*16+8))<2',timeout=15000)
    lali.evaluate('Object.assign(__juego.est.jugadores.lali,{x:20*16+8,y:26*16+14})')
    oli.wait_for_function('Math.abs(__juego.est.jugadores.lali.x-(20*16+8))<2',timeout=15000)
    # Distintos mapas simultáneos, sin arrastrar al compañero.
    oli.evaluate("__juego.motor.aplicar(__juego.est,{j:'oli',t:'colocar',mapa:'casa_de_oli',ancla:'entrada',dir:'down'})")
    lali.wait_for_function("__juego.est.jugadores.oli.mapa==='casa_de_oli'",timeout=15000)
    assert lali.evaluate("__juego.est.jugadores.lali.mapa==='albanota'")
    oli.evaluate("__juego.motor.aplicar(__juego.est,{j:'oli',t:'colocar',mapa:'albanota',ancla:'inicio',dir:'down'})")
    lali.wait_for_function("__juego.est.jugadores.oli.mapa==='albanota'",timeout=15000)
    oli.wait_for_function("G.agentes.red.rol(__juego.est)==='anfitrion'",timeout=15000)
    lali.wait_for_function("G.agentes.red.rol(__juego.est)==='invitado'",timeout=15000)
    oli.evaluate('__juego.est.jugadores.oli.brillos=321')
    lali.evaluate('__juego.est.jugadores.lali.brillos=654')
    oli.wait_for_timeout(6500)
    assert oli.evaluate("!localStorage.getItem('criaturas_partida')")
    assert lali.evaluate("!localStorage.getItem('criaturas_partida')")
    oli.reload(wait_until='domcontentloaded')
    oli.wait_for_function('window.__juego && G.online.canPlay()',timeout=25000)
    assert oli.evaluate('__juego.est.jugadores.oli.brillos')==321
    lali.wait_for_function('!__juego.est.jugadores.oli.onlineAusente',timeout=15000)
    lali.reload(wait_until='domcontentloaded')
    lali.wait_for_function('window.__juego && G.online.canPlay()',timeout=25000)
    assert lali.evaluate('__juego.est.jugadores.lali.brillos')==654
    a.close()
    lali.wait_for_function('__juego.est.jugadores.oli.onlineAusente && G.online.canPlay()',timeout=15000)
    assert not errors, errors
    b.close();browser.close()
    print('Dos navegadores Chromium móviles: conexión, mismo mundo, posiciones bidireccionales, guardado de ambos, recarga y continuar solo OK')
