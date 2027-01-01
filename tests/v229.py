"""Version 2.29: Fotos an der Figur und Fotos bildschirmfüllend, mit erfundenen Daten.
1. Freisteller: ohne Kleiderschrank abgelehnt, fremde Nummern und kaputte Bilder bleiben weg, die Figur trägt die Bilder, Antippen wählt das Teil.
2. Jacke zu- und wegschalten, Look an der Figur, Ansicht bleibt gemerkt.
3. Großansicht: Vergrößern, Doppeltipp, Wischen, Tasten, Schließen; der Dialog darunter bleibt offen.
4. Export und Backup bringen die Freisteller mit. 360 px hell und dunkel ohne Überlauf."""
import asyncio, io, json, sys, zipfile
from v227 import HERE, KEYS, TMP, URL, W, async_playwright, close, fits, go, imp, make, read, real_errors, setup
from PIL import Image, ImageDraw


def webp(box, col):
    im = Image.new('RGBA', (200, 400), (0, 0, 0, 0)); ImageDraw.Draw(im).rectangle(box, fill=col); b = io.BytesIO(); im.save(b, 'WEBP'); return b.getvalue()


def cuts(name, teile=None, fmt='chrisos-figur'):
    kinds = teile or {**{i: 'lang' for i in ('01', '02', '05', '09', '10')}, '03': 'kurz', '04': 'kurz', '06': 'hose', '07': 'hose', '08': 'shorts', '99': 'lang', '11': 'lang'}
    with zipfile.ZipFile(TMP / name, 'w') as z:
        z.writestr('figur/index.json', json.dumps({'format': fmt, 'version': 1, 'teile': kinds}))
        for i, k in kinds.items():
            z.writestr(f'figur/{i}.webp', b'kein Bild, nur Text darin' if i == '11' else webp((66, 168, 134, 380) if k in ('hose', 'shorts') else (54, 84, 146, 210), (40, 60, 110, 255)))
        z.writestr('figur/02o.webp', webp((54, 84, 80, 210), (90, 90, 40, 255)))
    return str(TMP / name)


async def main_part(p, dark):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=dark); pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e)))
    c = cuts('frei.zip')
    await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_selector('[data-a="ks.pick"]')
    await read(pg, c); await pg.wait_for_selector('text=Lies zuerst das ZIP'); await close(pg)
    await imp(pg, make('paket.zip')); await pg.click('[data-a="ks.use"]'); await close(pg)
    await go(pg, 'outfit'); await pg.wait_for_selector('.pb'); assert not await pg.locator('.fig-photo').count()
    await read(pg, cuts('fremd.zip', fmt='anders')); await pg.wait_for_selector('text=passt in dieser Datei kein Teil'); await close(pg)
    await read(pg, c); await pg.wait_for_selector('text=10 Teile aus'); assert '2 Teile passten nicht' in await pg.inner_text('#dlg'); await fits(pg, 'Ergebnis'); await close(pg)
    await pg.wait_for_selector('image.fig-photo[href^="blob:"]'); await fits(pg, 'Figur')
    n = await pg.locator('.fig-photo').count(); assert n >= 2, n
    # Antippen am Oberkörper trifft das Oberteil, an den Beinen die Hose
    slot = "([x, y]) => { const s = document.querySelector('.fig-stage .fig'); s.scrollIntoView({ block: 'center' }); const m = s.getScreenCTM(), e = document.elementFromPoint(m.a * x + m.e, m.d * y + m.f).closest('.fig-part'); return e && e.dataset.slot; }"
    assert (await pg.evaluate(slot, [50, 70]))[0] == 't' and await pg.evaluate(slot, [59, 120]) == 'bottom'
    if await pg.locator('[data-a="fig.coat"]').count():
        assert not await pg.locator('.fig-part[data-slot="outer"]').count(); await pg.click('[data-a="fig.coat"]'); await pg.wait_for_selector('.fig-part[data-slot="outer"]'); await fits(pg, 'Mit Jacke'); await pg.click('[data-a="fig.coat"]')
    await pg.screenshot(path=str(TMP / f'figur29{"-dunkel" if dark else ""}.png'))
    # Großansicht
    Z = "document.querySelector('dialog.zoom')"; k = lambda: pg.evaluate(f'+{Z}.dataset.k'); cap = lambda: pg.inner_text('.zoom-cap')
    await pg.click('.fig-pic >> nth=0'); await pg.wait_for_selector('.zoom img[src^="blob:"]'); one = await cap(); assert f'1 von {n}' in one, one
    await pg.click('[data-z="groesser"]'); assert await k() == 1.6
    await pg.click('[data-z="kleiner"]'); assert await k() == 1
    for _ in range(2): await pg.mouse.click(W / 2, 400)
    assert await k() == 2.5
    for _ in range(2): await pg.mouse.click(W / 2, 400)
    assert await k() == 1
    await pg.mouse.move(280, 400); await pg.mouse.down(); await pg.mouse.move(180, 402, steps=4); await pg.mouse.up(); assert f'2 von {n}' in await cap()
    await pg.keyboard.press('ArrowLeft'); assert await cap() == one
    # Zwei Finger
    await pg.evaluate("(() => { const s = document.querySelector('.zoom-stage'), f = (t, id, x) => s.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: 400, bubbles: true, button: 0 })); f('pointerdown', 11, 150); f('pointerdown', 12, 210); f('pointermove', 11, 120); f('pointermove', 12, 240); f('pointerup', 11, 120); f('pointerup', 12, 240); })()")
    assert await k() == 2, await k()
    await pg.click('[data-z="zu"]'); await pg.wait_for_selector('.zoom', state='detached')
    # Fotos: Bild vergrößert, Name wählt
    await pg.click('[data-a="o.view"][data-v="fotos"]'); await pg.click('.pb-pic >> nth=0'); await pg.wait_for_selector('.zoom'); await pg.keyboard.press('Escape'); await fits(pg, 'Fotos')
    await pg.reload(); await pg.wait_for_selector('.pb'); await pg.click('[data-a="o.view"][data-v="figur"]'); await pg.wait_for_selector('.fig-photo[href]')
    # Look: offen getragen nimmt das offene Bild; Foto schließen lässt den Look offen
    await go(pg, 'outfit/looks'); await pg.click('[data-a="lk.mode"][data-v=""]'); await pg.wait_for_selector('.lk .fig image[href]'); await fits(pg, 'Looks an der Figur'); await pg.click('[data-a="lk.open"][data-id="O002"]'); await pg.wait_for_selector('.lk-fig image[href]'); await fits(pg, 'Look')
    assert await pg.eval_on_selector_all('.lk-fig image', 'e => e.map(x => x.dataset.ks)') == ['kf:07', 'kf:03', 'kf:02o']
    await pg.click('#dlg .fig-pic >> nth=0'); await pg.wait_for_selector('.zoom'); await pg.keyboard.press('Escape'); assert await pg.evaluate("document.querySelector('#dlg').open")
    await pg.click('#dlg [data-a="ks.item"] >> nth=0'); await pg.click('.ks-photos [data-a="ks.view"] >> nth=1'); assert 'Marke und Größe' in await cap(); await pg.keyboard.press('Escape'); await close(pg)
    assert not real_errors(errs), errs
    if dark: await b.close(); return
    # Export und Backup
    F = f'[...{KEYS}].filter(k => k.startsWith("kf:")).sort().join()'; want = await pg.evaluate(F)
    await go(pg, 'outfit/schrank'); await pg.click('[data-a="ks.data"]'); assert 'Teile an der Figur: 10' in await pg.inner_text('#dlg')
    async with pg.expect_download() as dl: await pg.click('[data-a="ks.export"]')
    ex = TMP / 'export29.zip'; await (await dl.value).save_as(ex); await close(pg)
    await go(pg, 'einstellungen/daten')
    async with pg.expect_download() as dl: await pg.click('[data-a="backup.export"]')
    bk = TMP / 'backup29.json'; await (await dl.value).save_as(bk); await b.close()
    for how in ('export', 'backup'):
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True); await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_selector('[data-a="ks.pick"]')
        if how == 'export': await imp(pg, str(ex))
        else:
            await go(pg, 'einstellungen/daten'); await pg.wait_for_timeout(600); await pg.set_input_files('[data-c="backup.import"]', str(bk)); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_selector('text=Backup geladen')
        assert await pg.evaluate(F) == want, how; assert not real_errors(errs), errs; await b.close()


async def main():
    async with async_playwright() as p: await main_part(p, False); await main_part(p, True)
    print('v229 in Ordnung, errors []')

if __name__ == '__main__': asyncio.run(main())
