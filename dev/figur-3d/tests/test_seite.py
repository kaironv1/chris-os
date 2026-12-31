#!/usr/bin/env python3
"""Musterseite der 3D-Figur am Handy: laden, drehen mit Schwung, vergrößern, antippen, Ansichten, dunkel, ohne Worker, ohne WebGL.
Vorher `python3 dev/figur-3d/build.py`. Bilder nach /tmp/figur3d."""
import asyncio, math, pathlib, sys
from playwright.async_api import async_playwright
root = pathlib.Path(__file__).resolve().parents[3]; page = root / 'dist' / 'figur-3d.html'; out = pathlib.Path('/tmp/figur3d'); out.mkdir(exist_ok=True)
TIP = 'Mit dem Finger drehen, Teile antippen'
GL = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']


async def open_(b, dark=False, size=(384, 780), init=None, dpr=2):
    c = await b.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=dpr, is_mobile=True, has_touch=True, color_scheme='dark' if dark else 'light'); pg = await c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('request', lambda r: errs.append('fremde Adresse ' + r.url) if not r.url.startswith(('file:', 'data:', 'blob:')) else None)
    if init: await pg.add_init_script(init)
    await pg.goto(page.as_uri()); return c, pg, errs


async def ready(pg): await pg.wait_for_function('window.Probe', timeout=90000); await rest(pg)
async def yaw(pg): return await pg.evaluate('Probe.view.yaw')


async def rest(pg):
    for _ in range(200):
        await pg.wait_for_timeout(60)
        if not await pg.evaluate('Probe.busy()'): return await yaw(pg)
    raise AssertionError('Figur kommt nicht zur Ruhe')


async def drag(pg, dx, dy=0, steps=8, y=330):
    s = await pg.context.new_cdp_session(pg); x = 192 - dx / 2; pt = lambda i: [{'x': x + dx * i / steps, 'y': y + dy * i / steps}]
    await s.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt(0)})
    for i in range(1, steps + 1): await s.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pt(i)}); await pg.wait_for_timeout(16)
    await s.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


async def pinch(pg, a, z, y=330, steps=8, shift=0):
    s = await pg.context.new_cdp_session(pg); pt = lambda i: [{'x': 192 - (a + (z - a) * i / steps) / 2, 'y': y + shift * i / steps, 'id': 1}, {'x': 192 + (a + (z - a) * i / steps) / 2, 'y': y + shift * i / steps, 'id': 2}]
    await s.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pt(0)})
    for i in range(1, steps + 1): await s.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pt(i)}); await pg.wait_for_timeout(16)
    await s.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=GL); c, pg, errs = await open_(b)
        assert await pg.is_visible('#wait') and 'Figur wird gebaut' in await pg.inner_text('#wait'); await ready(pg); assert not await pg.is_visible('#wait')
        info = await pg.evaluate('[Probe.times, Probe.tris]'); print('Bauzeit', info); assert abs(await yaw(pg) + 0.44) < 1e-3; await pg.screenshot(path=out / 'hell.png')
        assert await pg.evaluate('document.documentElement.scrollWidth') <= 384
        # Drehen: nach rechts ziehen dreht nach rechts, mit Schwung läuft sie nach
        a = await yaw(pg); await drag(pg, 120); mid = await yaw(pg); end = await rest(pg); assert end > a + 0.9 and end >= mid - 1e-6, (a, mid, end)
        # Ansichten
        for k, w in (('Vorn', 0), ('Seite', -math.pi / 2), ('Hinten', math.pi)):
            await pg.tap(f'#views button:has-text("{k}")'); y = await rest(pg); assert math.cos(y - w) > 0.9999, (k, y); assert await pg.get_attribute(f'#views button:has-text("{k}")', 'aria-pressed') == 'true'; await pg.screenshot(path=out / (k.split()[-1] + '.png'))
        # Antippen: Teil an der Figur und Knopf darunter
        await pg.tap('#views button:has-text("Vorn")'); await rest(pg); box = await pg.locator('#figur').bounding_box(); at = lambda u, v: (box['x'] + box['width'] * u, box['y'] + box['height'] * v)
        for (u, v), want in (((0.5, 0.36), 'T-Shirt, Creme'), ((0.36, 0.38), 'Overshirt, Oliv, offen getragen'), ((0.43, 0.7), 'Jeans, Indigo'), ((0.5, 0.36), 'T-Shirt, Creme'), ((0.03, 0.1), TIP)):
            x, y = at(u, v); await pg.touchscreen.tap(x, y); await pg.wait_for_timeout(250); assert await pg.inner_text('#name') == want, (want, await pg.inner_text('#name')); assert abs(math.cos(await yaw(pg)) - 1) < 1e-3
        await pg.tap('#parts button:has-text("Sneaker")'); assert await pg.inner_text('#name') == 'Sneaker, Weiß' and await pg.get_attribute('#parts button:has-text("Sneaker")', 'aria-pressed') == 'true'; await pg.tap('#parts button:has-text("Sneaker")'); assert await pg.inner_text('#name') == TIP
        # Vergrößern, schieben, zurück
        await pinch(pg, 90, 260, y=230); z = await pg.evaluate('[Probe.view.zoom, Probe.view.x, Probe.view.y]'); assert z[0] > 2.4 and z[2] > 5, z; await rest(pg); await pg.screenshot(path=out / 'nah.png')
        await pinch(pg, 260, 60); z = await pg.evaluate('[Probe.view.zoom, Probe.view.x, Probe.view.y]'); assert z == [1, 0, 0], z
        # Tastatur
        await pg.focus('#figur'); a = await yaw(pg); await pg.keyboard.press('ArrowRight'); assert await rest(pg) > a + 0.3; await pg.keyboard.press('Home'); assert abs(math.cos(await rest(pg)) - 1) < 1e-6
        assert not errs, errs; await c.close(); print('ok hell')
        c, pg, errs = await open_(b, dark=True); await ready(pg); assert await pg.evaluate('Probe.view.dark') == 1; await pg.screenshot(path=out / 'dunkel.png'); assert not errs, errs; await c.close(); print('ok dunkel')
        # Querformat und kleines Handy
        for n, s in (('quer', (780, 360)), ('klein', (320, 568))): c, pg, errs = await open_(b, size=s); await ready(pg); await pg.screenshot(path=out / (n + '.png')); assert await pg.evaluate('document.documentElement.scrollWidth') <= s[0] and not errs, errs; await c.close(); print('ok', n)
        # Ohne Worker baut die Seite selbst, ohne WebGL sagt sie es
        c, pg, errs = await open_(b, init='delete window.Worker;'); await ready(pg); assert not errs, errs; await c.close(); print('ok ohne Worker')
        c, pg, errs = await open_(b, init="HTMLCanvasElement.prototype.getContext = () => null;"); await pg.wait_for_timeout(300); assert 'kein 3D' in await pg.inner_text('#wait') and not errs, errs; await c.close(); print('ok ohne WebGL'); await b.close()

asyncio.run(main())
