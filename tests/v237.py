"""Version 2.37. Die große Figur zum Drehen, bei 360 px hell und dunkel und am PC: zuerst steht die flache Figur da, im Hintergrund
rechnet die App, dann dreht sie sich mit dem Finger, per Knopf und per Taste, zwei Finger vergrößern. Antippen öffnet das Teil, die
Ansicht bleibt dabei stehen. Beim zweiten Öffnen kommt sie aus dem Speicher; nach fünf Figuren geht die älteste, mit den Fotos gehen
alle. Mit erfundenen Fotos trägt sie die Fotos. Als Web-App läuft alles unter der Sicherheitsregel und ohne Netz. Ohne WebGL 2 oder
wenn die Datei fehlt, bleibt die flache Figur. Ohne Konsolenfehler. Einzelne Teile: python3 tests/v237.py dreht"""
import asyncio, io, json, math, pathlib, sys, time, zipfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from PIL import Image
from run import GL, async_playwright, env_routes, fixture, setup, URL
from v235 import D, VIEL, at, change, fits, tap

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/v237'); SHOTS.mkdir(exist_ok=True)
F3, V = f'{D}.figur', f'{D}.figur.view.view'
AN = "!!document.querySelector('.figz-stage.on')"
KEYS = "(async () => { const d = await new Promise(r => { const q = indexedDB.open('chrisos-figur', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => r(q.result); }); const k = await new Promise(r => { const q = d.transaction('f').objectStore('f').getAllKeys(); q.onsuccess = () => r(q.result); }); d.close(); return k; })()"
text = lambda pg, s: pg.inner_text(s)
view = lambda pg: pg.evaluate(f'(() => {{ const v = {V}; return {{ yaw: v.yaw, pitch: v.pitch, zoom: v.zoom, x: v.x, y: v.y, mark: v.mark, dark: v.dark }}; }})()')
real = lambda errs: [e for e in errs if 'GPU stall due to ReadPixels' not in e and 'GL Driver Message' not in e]


async def until(pg, expr, s=60):  # ohne wait_for_function: das prüft per eval und scheitert an der Sicherheitsregel
    t0 = time.time()
    while not await pg.evaluate(expr):
        assert time.time() - t0 < s, 'Zeitüberschreitung: ' + expr
        await asyncio.sleep(.08)
    return time.time() - t0


async def ruhe(pg): await until(pg, f'!{F3}.view.busy()', 20)


async def auf(p, dark=False, w=360, h=760, mobile=True, prep=VIEL, args=GL, dpr=2, still=False):
    b, ctx, pg, errs = await setup(p, w=w, h=h, mobile=mobile, dark=dark, unfold=False, args=args, dpr=dpr)
    if still: await pg.emulate_media(reduced_motion='reduce', color_scheme='dark' if dark else 'light')
    await pg.goto(URL + '#/heute'); await pg.wait_for_selector('#view .page'); await change(pg, prep); await pg.reload(); await pg.wait_for_selector('.day-fit'); await pg.wait_for_timeout(250); return b, ctx, pg, errs


async def bild(pg, name):  # Bildschirmfoto der Bühne, als Bild, wenn sie ganz eingeblendet ist
    await until(pg, "getComputedStyle(document.querySelector('.figz-3d')).opacity === '1'", 5); d = await pg.locator('.figz-stage').screenshot(path=str(SHOTS / f'{name}.png')); return Image.open(io.BytesIO(d)).convert('RGB')


def farben(im, box):  # mittlere Farbe in einem Ausschnitt (Anteile der Breite und Höhe)
    w, h = im.size; c = im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h))); q = list(c.get_flattened_data() if hasattr(c, 'get_flattened_data') else c.getdata()); return [sum(p[i] for p in q) / len(q) for i in range(3)], q


async def dreht(p, dark=False):
    b, ctx, pg, errs = await auf(p, dark); tag = '-dunkel' if dark else ''
    lage = "['.figz-stage', '.figz-parts', '.figz-top'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })"
    await pg.click('.day-fit'); await pg.wait_for_selector('.figz .fig'); assert not await pg.evaluate(AN) and await pg.is_visible('.figz .fig') and not await pg.is_visible('.figz-turn'); L = await pg.evaluate(lage)
    await until(pg, "document.querySelector('.figz-bar') || " + AN); bar = await pg.evaluate("(() => { const b = document.querySelector('.figz-bar'); return b && [b.getAttribute('role'), +b.getAttribute('aria-valuenow')]; })()"); assert bar is None or bar[0] == 'progressbar' and 0 <= bar[1] <= 100, bar
    s = await until(pg, AN); print('  gerechnet in', await pg.evaluate(f'{F3}.last.ms'), 'ms'); assert await pg.evaluate(f'{F3}.last.from') == 'gerechnet' and await pg.evaluate(f'{F3}.last.tris') > 60000
    # Bild an derselben Stelle, flache Figur weg, Balken weg, Beschreibung bleibt vorlesbar
    assert await pg.evaluate(lage) == L and not await pg.is_visible('.figz .fig') and await pg.locator('.figz-bar').count() == 0; a = await pg.get_attribute('.figz-3d', 'aria-label'); assert a.startswith('Figur mit ') and a.endswith(', zum Drehen'), a
    k = await pg.evaluate("(() => { const r = document.querySelector('.figz-turn').getBoundingClientRect(); return [r.width, r.height]; })()"); assert min(k) >= 44 and await pg.is_visible('.figz-turn'), k; await fits(pg, 'Figur zum Drehen')
    await ruhe(pg); v = await view(pg); assert abs(v['yaw'] + .44) < .01 and v['zoom'] == 1 and v['dark'] == int(dark), v; vorn = await bild(pg, 'vorn' + tag)
    # Die Figur steht im Bild: Mitte bedeckt, Rand leer
    rand = farben(vorn, (0, 0, .06, .3))[0]; mitte = farben(vorn, (.42, .3, .58, .5))[0]; assert max(abs(x - y) for x, y in zip(rand, mitte)) > 25, (rand, mitte)
    # Ziehen dreht und läuft aus, senkrecht neigt es nur ein wenig
    r = await pg.evaluate("(() => { const r = document.querySelector('.figz-3d').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()"); await pg.mouse.move(*r); await pg.mouse.down(); await pg.mouse.move(r[0] + 60, r[1], steps=5); await pg.mouse.move(r[0] + 120, r[1] + 30, steps=5); m = await view(pg); await pg.mouse.up(); await ruhe(pg); n = await view(pg)
    assert m['yaw'] - v['yaw'] > .9 and n['yaw'] >= m['yaw'] and -.03 <= n['pitch'] <= .71 and n['pitch'] > v['pitch'], (v, m, n)
    # Knopf: jedes Mal ein Viertel weiter
    for i in (1, 2): await pg.click('.figz-turn'); await ruhe(pg); assert abs((await view(pg))['yaw'] - n['yaw'] - i * math.pi / 2) < .01
    # Tasten
    await pg.focus('.figz-3d'); y = (await view(pg))['yaw']; await pg.keyboard.press('ArrowRight'); await ruhe(pg); assert abs((await view(pg))['yaw'] - y - .35) < .01; await pg.keyboard.press('+'); await ruhe(pg); assert abs((await view(pg))['zoom'] - 1.35) < .01; await pg.keyboard.press('Home'); await ruhe(pg); v = await view(pg); assert abs(v['yaw']) < .01 and v['zoom'] == 1 and v['x'] == 0, v
    # Zwei Finger vergrößern bis höchstens sechsfach, kleiner als ganz geht nicht
    zwei = "(d0, d1) => { const c = document.querySelector('.figz-3d'), r = c.getBoundingClientRect(), X = r.left + r.width / 2, Y = r.top + r.height * .3, f = (t, id, x) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: Y, bubbles: true, button: 0 })); f('pointerdown', 21, X - d0); f('pointerdown', 22, X + d0); f('pointermove', 21, X - d1); f('pointermove', 22, X + d1); f('pointerup', 21, X - d1); f('pointerup', 22, X + d1); }"
    await pg.evaluate(f'({zwei})(30, 75)'); await ruhe(pg); v = await view(pg); assert 2.3 < v['zoom'] < 2.7 and v['y'] > 5, v; await bild(pg, 'nah' + tag); await pg.evaluate(f'({zwei})(10, 160)'); assert (await view(pg))['zoom'] == 6; await pg.evaluate(f'({zwei})(160, 5)'); v = await view(pg); assert v['zoom'] == 1 and v['x'] == 0 and v['y'] == 0, v
    # Antippen: die Hose öffnet die Hose, Schließen führt zurück zur selben Ansicht; neben der Figur passiert nichts
    hose = await pg.evaluate(f"(() => {{ const i = {F3}.job.spec.bottom.id; return {D}.state.wardrobe.items.find(x => x.id === i).label; }})()"); box = await pg.evaluate("(() => { const r = document.querySelector('.figz-3d').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    await pg.mouse.click(box[0] + box[2] / 2 + box[3] * .045, box[1] + box[3] * .66); await pg.wait_for_selector('#dlg[open]'); assert (await text(pg, '#dlg h2')).lower() == hose.lower(), (await text(pg, '#dlg h2'), hose); await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); assert await pg.evaluate(AN) and abs((await view(pg))['yaw']) < .01
    await pg.mouse.click(box[0] + 12, box[1] + 40); await pg.wait_for_timeout(300); assert await pg.locator('#dlg[open]').count() == 0
    # Neuzeichnen der Seite dahinter lässt Bild und Ansicht stehen
    await pg.click('.figz-turn'); await ruhe(pg); y = (await view(pg))['yaw']; await pg.evaluate("document.querySelector('.figz-3d').probe = 1"); await pg.evaluate(f'{D}.render()'); await pg.wait_for_timeout(200); assert await pg.evaluate(AN) and await pg.evaluate("document.querySelector('.figz-stage .figz-3d').probe") == 1 and abs((await view(pg))['yaw'] - y) < .01
    # Andere Farbe: neu gerechnet, die Ansicht bleibt; Hell und Dunkel wechselt im Bild mit
    await pg.evaluate(f"(() => {{ const i = {F3}.job.spec.bottom.id; {D}.state.wardrobe.items.find(x => x.id === i).hex = '#A33A2E'; {D}.render(); }})()"); assert not await pg.evaluate(AN) and await pg.is_visible('.figz .fig'); await until(pg, AN); await ruhe(pg); assert abs((await view(pg))['yaw'] - y) < .01; im = await bild(pg, 'rot' + tag); q = farben(im, (.4, .55, .6, .8))[1]; assert sum(1 for r_, g_, b_ in q if r_ > g_ + 35 and r_ > b_ + 35) > len(q) * .2, 'rote Hose'
    await pg.evaluate("document.documentElement.dataset.theme = '%s'" % ('light' if dark else 'dark')); await pg.wait_for_timeout(200); assert (await view(pg))['dark'] == int(not dark)
    # Verliert das Gerät die Grafik (Handy im Hintergrund), kommt die Figur von selbst zurück
    await until(pg, f'(async () => (await {KEYS}).filter(k => k.startsWith("f:")).length === 2)()'); await pg.evaluate(f"void {F3}.view.gl.getExtension('WEBGL_lose_context').loseContext()"); await until(pg, '!(' + AN + ')', 5); assert await pg.is_visible('.figz .fig'); await until(pg, AN, 20); assert await pg.evaluate(f'{F3}.last.from') == 'gemerkt'
    # Zweites Öffnen: aus dem Speicher
    await pg.click('[data-a="figz.close"]'); assert await pg.locator('.figz-3d').count() == 0 and await pg.evaluate(f'{F3}.view === null'); await pg.click('.day-fit'); s = await until(pg, AN); assert await pg.evaluate(f'{F3}.last.from') == 'gemerkt'; print('  aus dem Speicher in', await pg.evaluate(f'{F3}.last.ms'), 'ms')
    im2 = await bild(pg, 'gemerkt' + tag); await pg.keyboard.press('Escape'); await pg.wait_for_selector('.figz', state='detached'); assert await pg.evaluate(f'{F3}.view === null'); assert not real(errs), errs; await b.close()


async def dunkel(p): await dreht(p, True)


async def speicher(p):
    """Höchstens fünf Figuren, zuletzt gesehene bleiben; verlustfrei; alles Löschen nimmt sie mit. Ohne Bewegung dreht sie sich nicht von selbst."""
    b, ctx, pg, errs = await auf(p, still=True); await pg.click('.day-fit'); await until(pg, AN); assert abs((await view(pg))['yaw'] + .44) < .001; await pg.click('.figz-turn'); await pg.wait_for_timeout(120); assert abs((await view(pg))['yaw'] + .44 - math.pi / 2) < .001, 'ohne Bewegung sofort'
    await until(pg, f'(async () => (await {KEYS}).filter(k => k.startsWith("f:")).length === 1)()'); klein = "(i) => ({ parts: [{ slot: 't0', id: 'a' + i, mat: { hex: '#112233' }, V: new Uint8Array(28).fill(i).buffer, I: new Uint16Array([0, 1, 2]), naht: 0 }], maps: [{ w: 64, h: 32, D: Uint8Array.from({ length: 8192 }, (_, k) => (k * 7 + i) % 256) }], tiles: { webe: { D: new Uint8Array(16).fill(i), N: 2 } } })"
    r = await pg.evaluate(f"""(async () => {{ const R = {klein}, B = Buehne3D, F = Figur3D.FASSUNG; for (let i = 1; i <= 4; i++) await B.merken(F + '|probe' + i, R(i)); await B.holen(F + '|probe1'); await B.merken(F + '|probe5', R(5)); await B.merken((F - 1) + '|alt', R(6)); await B.merken(F + '|probe6', R(7));
      const g = await B.holen(F + '|probe1'), w = R(1); return {{ gleich: g.maps[0].D.every((v, i) => v === w.maps[0].D[i]) && new Uint8Array(g.parts[0].V)[5] === 1 && g.parts[0].I[2] === 2 && g.tiles.webe.D.length > 0, fehlt: await B.holen(F + '|gibtsnicht') }}; }})()"""); assert r == {'gleich': True, 'fehlt': None}, r
    K = await pg.evaluate(KEYS); k = [x[4:] for x in K if x.startswith('f:')]; assert sorted(k) == ['probe1', 'probe3', 'probe4', 'probe5', 'probe6'], k
    # Stoffkacheln liegen nur einmal da, für alle Figuren; fehlt eine, rechnet die App sie neu
    fa = await pg.evaluate('Figur3D.FASSUNG'); k = [x[2:] for x in K if x.startswith('k:')]; assert k.count(f'{fa}|webe') == 1 and len(k) == len(set(k)) < 9 and all(x.startswith(f'{fa}|') for x in k), k
    r = await pg.evaluate("(async () => { const db = await new Promise(r => { const q = indexedDB.open('chrisos-figur', 1); q.onsuccess = () => r(q.result); }); await new Promise(r => { const t = db.transaction('f', 'readwrite'); t.objectStore('f').delete('k:' + Figur3D.FASSUNG + '|webe'); t.oncomplete = r; }); db.close(); const g = await Buehne3D.holen(Figur3D.FASSUNG + '|probe1'); return [g.tiles.webe.N, g.tiles.webe.D.length]; })()"); assert r == [512, 512 * 512 * 4], r
    # Alles zurücksetzen (Test-Build: Startdaten) löscht auch die Figuren
    await pg.click('[data-a="figz.close"]'); await pg.evaluate("sessionStorage.setItem('chrisos.open', JSON.stringify({ '*': true })); location.hash = '#/einstellungen/daten'"); await pg.reload(); await pg.click('[data-a="reset"]'); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_timeout(900); n = await pg.evaluate("indexedDB.databases().then(L => L.filter(d => d.name === 'chrisos-figur').length)"); assert n == 0, 'Figuren gelöscht'; assert not real(errs), errs; await b.close()


def paket(name):
    """Freisteller-Datei mit erfundenen Fotos aus dev/figur-3d/foto.py, deckungsgleich mit der flachen Figur"""
    sys.path.insert(0, str(ROOT / 'dev' / 'figur-3d')); import foto; from v227 import TMP
    F = {'01': 'overshirt', '02': 'overshirt', '03': 'ringel', '04': 'ringel', '05': 'overshirt', '06': 'jeans', '07': 'jeans', '08': 'shorts', '09': 'overshirt', '10': 'overshirt'}; W = {k: foto.webp(k) for k in {*F.values(), 'overshirt-offen'}}
    with zipfile.ZipFile(TMP / name, 'w') as z:
        z.writestr('figur/index.json', json.dumps({'format': 'chrisos-figur', 'version': 1, 'teile': {i: foto.FOTOS[k][0] for i, k in F.items()}}))
        for i, k in F.items(): z.writestr(f'figur/{i}.webp', W[k])
        for i in ('01', '02', '09'): z.writestr(f'figur/{i}o.webp', W['overshirt-offen'])
    return str(TMP / name)


async def fotos(p):
    """Erfundene Fotos an der Figur: vorn das Foto, hinten derselbe Stoff; die Jacke kommt auf Wunsch dazu."""
    import v227
    from v227 import close, go as goto, imp, make, read
    b, ctx, pg, errs = await setup(p, w=360, h=800, mobile=True, args=GL, dpr=2); await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_selector('[data-a="ks.pick"]'); await imp(pg, make('paket.zip')); await pg.click('[data-a="ks.use"]'); await close(pg); await goto(pg, 'outfit'); await read(pg, paket('frei3d.zip')); await pg.wait_for_selector('text=10 Teile aus'); await close(pg)
    await goto(pg, 'heute'); await pg.wait_for_selector('.day-fit'); await pg.click('.day-fit'); await pg.wait_for_selector('.figz image.fig-photo[href^="blob:"]'); await until(pg, AN, 90); await ruhe(pg); spec = await pg.evaluate(f'{F3}.job.spec'); ph = [t['ph']['key'] for t in spec['tops'] + [spec['bottom']] if t.get('ph')]; print('  Fotos', ph, await pg.evaluate(f'{F3}.last.ms'), 'ms'); assert len(ph) >= 2 and await pg.evaluate(f'{F3}.job.fotos.length') == len(ph)
    await pg.focus('.figz-3d'); await pg.keyboard.press('Home'); await ruhe(pg); vorn = await bild(pg, 'foto-vorn'); await pg.click('.figz-turn'); await ruhe(pg); await pg.click('.figz-turn'); await ruhe(pg); hinten = await bild(pg, 'foto-hinten')
    # Brust vorn und Rücken: beide zeigen den Stoff des Fotos (Karo orange und blau oder Ringel hell und dunkel), nicht die Farbe aus dem Schrank
    for n, im in (('vorn', vorn), ('hinten', hinten)):
        q = farben(im, (.4, .26, .6, .44))[1]; hell = [sum(x) for x in q]; assert max(hell) - min(hell) > 150, (n, max(hell), min(hell))
    a, h = farben(vorn, (.4, .3, .6, .44))[0], farben(hinten, (.4, .3, .6, .44))[0]; assert max(abs(x - y) for x, y in zip(a, h)) < 40, ('vorn und hinten passen zusammen', a, h)
    if await pg.locator('.figz-coat').count():
        t = await text(pg, '.figz-coat'); await tap(pg, '.figz-coat'); assert not await pg.evaluate(AN) and await text(pg, '.figz-coat') != t; await until(pg, AN, 90); s2 = await pg.evaluate(f'{F3}.job.spec'); assert bool(s2.get('outer')) != bool(spec.get('outer')); await bild(pg, 'foto-jacke'); await tap(pg, '.figz-coat'); await until(pg, AN, 60); assert await pg.evaluate(f'{F3}.last.from') == 'gemerkt'
    # Neue Freisteller: die alten Figuren verschwinden
    await pg.wait_for_timeout(900); await pg.click('[data-a="figz.close"]'); await goto(pg, 'outfit'); await read(pg, paket('frei3d.zip')); await pg.wait_for_selector('text=10 Teile aus'); assert await pg.evaluate("indexedDB.databases().then(L => L.filter(d => d.name === 'chrisos-figur').length)") == 0; assert not [e for e in v227.real_errors(errs) if e in real(errs)], errs; await b.close()


async def web(p):
    """Web-Build unter der Sicherheitsregel: eigene Datei als Skript und als Worker, nichts gesperrt, danach ohne Netz."""
    from serve_web import serve
    async def wx(route): await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(fixture(7.5, 60)))
    srv = serve(ROOT / 'dist' / 'web', 8771); b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=GL); ctx = await b.new_context(viewport={'width': 360, 'height': 760}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='de-DE'); await ctx.add_init_script("window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));"); await ctx.route('https://api.open-meteo.com/**', wx); await env_routes(ctx); pg = await ctx.new_page(); errs, geladen = [], []
    pg.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e))); ctx.on('request', lambda r: geladen.append(r.url))
    try:
        await pg.goto('http://localhost:8771/'); await pg.wait_for_selector('body'); zustand = await stand(p)
        await pg.evaluate("s => localStorage.setItem(s[0], s[1])", zustand); await pg.reload(); await pg.wait_for_selector('.day-fit')
        await until(pg, "navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))"); await pg.reload(); await pg.wait_for_selector('.day-fit'); assert await pg.evaluate("typeof Buehne3D") == 'undefined', 'lädt erst beim Öffnen'
        await pg.click('.day-fit'); await until(pg, AN, 90); assert await pg.evaluate(f'{F3}.last.from') == 'gerechnet', await pg.evaluate(f'{F3}.last'); print('  im Web-Build in', await pg.evaluate(f'{F3}.last.ms'), 'ms'); await pg.wait_for_timeout(1500); await pg.click('[data-a="figz.close"]')
        await ctx.set_offline(True); await pg.reload(); await pg.wait_for_selector('.day-fit'); await pg.click('.day-fit'); await until(pg, AN, 90); assert await pg.evaluate(f'{F3}.last.from') == 'gemerkt'
        # Auch eine neue Figur entsteht ohne Netz
        await pg.evaluate(f"(() => {{ const i = {F3}.job.spec.bottom.id; {D}.state.wardrobe.items.find(x => x.id === i).hex = '#77502A'; {D}.render(); }})()"); await until(pg, AN, 90); assert await pg.evaluate(f'{F3}.last.from') == 'gerechnet'; assert await pg.evaluate('window.__csp.length') == 0, await pg.evaluate('window.__csp'); fremd = [u for u in geladen if not u.startswith(('http://localhost:8771/', 'blob:', 'data:', 'https://api.open-meteo.com', 'https://air-quality-api.open-meteo.com', 'https://archive-api.open-meteo.com', 'https://geocoding-api.open-meteo.com', 'https://raw.githubusercontent.com/robert-koch-institut/'))]; assert not fremd, fremd
        assert not [e for e in real(errs) if 'ERR_INTERNET_DISCONNECTED' not in e and 'Failed to fetch' not in e], errs
    finally: await b.close(); srv.shutdown()


async def stand(p):  # Zustand der Test-App als Eintrag für den Web-Build
    b, ctx, pg, errs = await setup(p, w=360, h=760, mobile=True, unfold=False); await pg.goto(URL + '#/heute'); await pg.wait_for_selector('#view .page'); await change(pg, VIEL); k = await pg.evaluate("(() => { const k = Object.keys(localStorage).find(k => { try { return !!JSON.parse(localStorage[k]).wardrobe; } catch (e) { return false; } }); return [k, localStorage[k]]; })()"); await b.close(); return k


async def ohne(p):
    """Ohne WebGL 2 und wenn die Datei fehlt: die flache Figur bleibt, antippbar, ohne Meldung und ohne unnötiges Rechnen."""
    b, ctx, pg, errs = await auf(p, args=()); await pg.click('.day-fit'); await pg.wait_for_timeout(1200); assert not await pg.evaluate(AN) and await pg.is_visible('.figz .fig') and not await pg.is_visible('.figz-turn') and await pg.locator('.figz-bar').count() == 0 and await pg.evaluate(f'{F3}.view') is None
    pt = await pg.evaluate("(() => { const s = document.querySelector('.figz .fig'), m = s.getScreenCTM(); return [m.a * 58 + m.e, m.d * 150 + m.f]; })()"); await pg.mouse.click(*pt); await pg.wait_for_selector('#dlg[open]'); assert not errs, errs; await b.close()
    b, ctx, pg, errs = await auf(p); await pg.evaluate("document.getElementById('figur3d-js').textContent = 'throw new Error(\"kaputt\")'"); await pg.click('.day-fit'); await pg.wait_for_timeout(900); assert not await pg.evaluate(AN) and await pg.is_visible('.figz .fig'); await b.close()
    # Ohne Worker rechnet die Seite selbst
    b, ctx, pg, errs = await auf(p); await pg.evaluate("void (window.Worker = function () { throw new Error('gesperrt'); })"); await pg.click('.day-fit'); await until(pg, AN, 90); assert await pg.evaluate(f'{F3}.last.from') == 'seite'; await pg.click('[data-a="figz.close"]'); assert not real(errs), errs
    # Schließen mitten im Rechnen bricht ab, danach geht alles wieder
    await pg.reload(); await pg.wait_for_selector('.day-fit'); await pg.click('.day-fit'); await pg.wait_for_timeout(700); await pg.click('[data-a="figz.close"]'); await pg.wait_for_timeout(400); assert await pg.evaluate(f'{F3}.job') is None; await pg.click('.day-fit'); await until(pg, AN, 90); assert not real(errs), errs; await b.close()


async def pc(p):
    b, ctx, pg, errs = await auf(p, w=1280, h=860, mobile=False, dpr=1); await pg.click('.day-fit'); await until(pg, AN); await ruhe(pg); await fits(pg, 'Figur am PC', 1280); await pg.mouse.move(640, 400); await pg.mouse.wheel(0, -300); await until(pg, f'{V}.zoom > 1.4', 5); await pg.focus('.figz-3d'); await pg.keyboard.press('Home'); await ruhe(pg); await pg.screenshot(path=str(SHOTS / 'pc.png')); await pg.evaluate("location.hash = '#/outfit'"); await pg.wait_for_selector('.figz', state='detached'); await pg.wait_for_selector('.fig-big'); await pg.click('.fig-big'); await until(pg, AN); assert await pg.evaluate(f'{F3}.last.from') == 'gemerkt'; assert not real(errs), errs; await b.close()


async def main():
    alle = {f.__name__: f for f in (dreht, dunkel, speicher, fotos, web, ohne, pc)}
    async with async_playwright() as p:
        for n in sys.argv[1:] or alle: print(n); await alle[n](p)
    print('OK')


if __name__ == '__main__': asyncio.run(main())
