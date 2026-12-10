"""Version 2.26: Lippenherpes und „Schnupfen im Anflug“ bei den Beschwerden (Wunsch vom 10.12.), bei 360 px.
1. Heute, „Wie geht’s dir?“: beide stehen bei den Schnellwahl-Chips; „Schnupfen im Anflug“ antippen löst die
   Frühwarnung „Achtung“ aus (Kopfzeile und Hinweis im Check-in), Lippenherpes allein nicht.
2. Gesundheit, Check-in: „Schnupfen im Anflug“ steht unter Infekt, Lippenherpes unter Mund; Stärke per Antippen.
3. Alles passt in 360 px, hell und dunkel; Versionszeile; ohne Konsolenfehler."""
import asyncio, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL

W = 360
SHOTS = pathlib.Path('/tmp/v226')
OVER = r"""((W) => {
  const doc = document.documentElement, bad = [], tight = [];
  const inside = (el, re) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (re.test(getComputedStyle(p).overflowX)) return true; } return false; };
  const name = el => el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className).slice(0, 28);
  document.querySelectorAll('#view *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || inside(el, /auto|scroll/)) return;
    if ((r.right > W + 1 || r.left < -1) && !inside(el, /hidden|clip/)) bad.push(name(el) + ' ' + Math.round(r.left) + '-' + Math.round(r.right));
    const cs = getComputedStyle(el);
    const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (text && cs.display !== 'inline' && cs.overflowX === 'visible' && el.scrollWidth > el.clientWidth + 1 && !(el instanceof SVGElement)) tight.push(name(el) + ' ' + el.scrollWidth + '>' + el.clientWidth);
  });
  return { sw: doc.scrollWidth, bad: bad.slice(0, 8), tight: tight.slice(0, 8) };
})"""
# Ohne Einträge (kein Schlafdefizit, keine Anzeichen): die Frühwarnung steht auf „Alles ruhig“
CLEAN = """(() => { const S = window.HaltungDebug.state; S.health.days = {}; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""
LEVEL = "window.HaltungDebug.H.warning(window.HaltungDebug.state, window.HaltungDebug.E.today()).level"
TODAY = "window.HaltungDebug.state.health.days[window.HaltungDebug.E.today()]"


async def fits(pg, what):
    o = await pg.evaluate(OVER, W)
    assert o['sw'] <= W + 1 and not o['bad'] and not o['tight'], (what, o)


def real_errors(errs):
    return [e for e in errs if 'Failed to load resource' not in e]


async def open_checkin(pg):
    await pg.goto(URL + '#/heute'); await pg.wait_for_selector('.fold-head')
    if not await pg.locator('.schips button[data-k="schnupfen_anflug"]').count():
        await pg.click('[data-fold="checkin"] .fold-head, #fold-checkin .fold-head, .fold-head:has-text("Wie geht")'); await pg.wait_for_timeout(150)
    await pg.wait_for_selector('.schips button[data-k="schnupfen_anflug"]')


async def main_part(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=dark)
    await pg.goto(URL + '#/heute'); await pg.wait_for_selector('.fold-head')
    await pg.evaluate(CLEAN); await pg.reload()
    await open_checkin(pg)
    assert await pg.evaluate(LEVEL) == 'ruhig'
    keys = await pg.eval_on_selector_all('.schips button[data-a="hc.sym"]', 'els => els.map(e => e.dataset.k)')
    assert 'schnupfen_anflug' in keys and 'lippenherpes' in keys, keys
    assert keys.index('schnupfen_anflug') + 1 == keys.index('nase_lauf'), keys
    assert 'Schnupfen im Anflug' in await pg.inner_text('.schips button[data-k="schnupfen_anflug"]')
    await fits(pg, 'Heute mit den neuen Chips' + (' dunkel' if dark else ''))
    if dark:
        await pg.screenshot(path=str(SHOTS / 'heute-dunkel.png'), full_page=True)
        assert not real_errors(errs), errs
        await b.close(); return
    # Lippenherpes allein: eingetragen, aber keine Frühwarnung
    await pg.click('.schips button[data-k="lippenherpes"]'); await pg.wait_for_timeout(200)
    day = await pg.evaluate(TODAY)
    assert day['sym'].get('lippenherpes') == 1, day
    assert await pg.evaluate(LEVEL) == 'ruhig'
    assert await pg.locator('.warn-mini').count() == 0
    # Schnupfen im Anflug: Achtung in der Kopfzeile und im Check-in
    await pg.click('.schips button[data-k="schnupfen_anflug"]'); await pg.wait_for_timeout(200)
    assert await pg.evaluate(LEVEL) == 'achtung'
    pill = await pg.get_attribute('.day-pill.wp', 'title')
    assert pill == 'Frühwarnung: Achtung', pill
    mini = await pg.inner_text('.warn-mini')
    assert 'Achtung' in mini and 'Schnupfen im Anflug leicht' in mini and 'Lippenherpes' not in mini, mini
    await fits(pg, 'Heute mit Achtung')
    await pg.screenshot(path=str(SHOTS / 'heute.png'), full_page=True)
    # Zweimal mehr antippen: stark; noch einmal: wieder aus
    await pg.click('.schips button[data-k="schnupfen_anflug"]'); await pg.wait_for_timeout(120)
    await pg.click('.schips button[data-k="schnupfen_anflug"]'); await pg.wait_for_timeout(120)
    assert (await pg.evaluate(TODAY))['sym'].get('schnupfen_anflug') == 3
    # Gesundheit, Check-in: Gruppen
    await pg.goto(URL + '#/gesundheit'); await pg.wait_for_timeout(300)
    groups = await pg.evaluate("""(() => { const out = {}; document.querySelectorAll('#view h3.mini-h').forEach(h => { const box = h.nextElementSibling; if (box && box.classList.contains('schips')) out[h.textContent.trim()] = [...box.querySelectorAll('button[data-a="hc.sym"]')].map(b => b.dataset.k); }); return out; })()""")
    assert 'schnupfen_anflug' in groups.get('Infekt', []) and 'lippenherpes' in groups.get('Mund', []), groups
    btn = pg.locator('#view .schips button[data-k="lippenherpes"]').first
    assert 'on' in (await btn.get_attribute('class')), 'Lippenherpes von Heute ist auch hier gewählt'
    await fits(pg, 'Gesundheit, Check-in')
    await pg.screenshot(path=str(SHOTS / 'gesundheit.png'), full_page=True)
    # Versionszeile
    await pg.goto(URL + '#/einstellungen'); await pg.wait_for_selector('[data-a="about.tap"]')
    about = await pg.inner_text('[data-a="about.tap"]')
    assert 'Version 2.26' in about and 'Zuletzt neu: Lippenherpes und „Schnupfen im Anflug“ stehen bei den Beschwerden' in about and 'Davor: Im Training zeigt die App deinen Puls' in about, about
    assert not real_errors(errs), errs
    await b.close()


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        await main_part(p)
        await main_part(p, dark=True)
    print('v226: alles grün')

asyncio.run(main())
