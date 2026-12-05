"""Version 2.21. Beschwerden: Ganztags ist vorgewählt (Heute und Gesundheit), „Keine Beschwerden“ steht als großer Knopf
über den Chips und gilt dann für den ganzen Tag. Training: Muskelwahl für 7 Tage merken, der normale Start-Knopf übernimmt
sie, der Hinweis steht über „Muskelwahl ändern“, „Nur heute“ beendet das Merken, abgelaufene Auswahl verschwindet.
360 px, ohne Konsolenfehler."""
import asyncio, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL

W = 360
FOLD = '[data-fold="checkin"]'

PREP = """(() => { const S = window.HaltungDebug.state; S.health.days = {}; S.training.sessions = []; S.training.active = null;
  delete S.coach.tuneKeep; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""


async def st(pg):
    return await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")


async def pressed(pg, sel):
    return await pg.eval_on_selector_all(sel, 'els => els.filter(e => e.getAttribute("aria-pressed") === "true").map(e => e.dataset.v)')


async def wide(pg):
    o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, o


async def discard(pg):
    await pg.evaluate("(() => { const S = window.HaltungDebug.state; S.training.active = null; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
    await pg.reload(); await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('.plan-card')


async def main():
    async with async_playwright() as p:
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
        await pg.goto(URL + '#/heute'); await pg.wait_for_selector(FOLD)
        await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector(FOLD)
        today = await pg.evaluate("window.HaltungDebug.E.today()")
        # 1. Heute: Ganztags vorgewählt, „Keine Beschwerden“ vor den Chips
        if await pg.locator(f'{FOLD} .tzseg').count() == 0:
            await pg.click(f'{FOLD} .fold-head'); await pg.wait_for_selector(f'{FOLD} .tzseg')
        assert await pressed(pg, f'{FOLD} .tzseg button') == ['ganz']
        order = await pg.evaluate(f"(() => {{ const n = document.querySelector('{FOLD} .none-chip'), c = document.querySelector('{FOLD} .schips'); return !!(n.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); }})()")
        assert order, 'Keine Beschwerden steht vor den Chips'
        h = await pg.evaluate(f"document.querySelector('{FOLD} .none-chip').getBoundingClientRect().height")
        assert h >= 44, h
        await wide(pg)
        await pg.click(f'{FOLD} .none-chip'); await pg.wait_for_timeout(150)
        x = (await st(pg))['health']['days'][today]
        assert x['none'] is True and 'tz' not in x, x
        assert await pg.get_attribute(f'{FOLD} .none-chip', 'aria-pressed') == 'true'
        # 2. Gesundheit: Ganzer Tag vorgewählt, großer Knopf ebenfalls da
        await pg.evaluate("location.hash = '#/gesundheit'"); await pg.wait_for_selector('.tzlist')
        assert await pressed(pg, '.tzlist .tzrow') == ['ganz']
        assert await pg.get_attribute('#view .none-chip', 'aria-pressed') == 'true'
        await wide(pg)
        # 3. Muskeln für 7 Tage merken
        await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('.plan-card')
        await pg.click('[data-a="tune.open"][data-plan="B"]'); await pg.wait_for_selector('#tune-prev')
        assert await pressed(pg, '#dlg .tune-keep button') == ['0']
        await pg.click('#dlg [data-a="tune.set"][data-k="bizeps"][data-v="off"]'); await pg.wait_for_timeout(100)
        await pg.click('#dlg [data-a="tune.keep"][data-v="7"]'); await pg.wait_for_timeout(100)
        assert await pressed(pg, '#dlg .tune-keep button') == ['7']
        assert await pg.get_attribute('#dlg [data-a="tune.set"][data-k="bizeps"][data-v="off"]', 'aria-pressed') == 'true'
        assert 'startet jeder Plan mit dieser Auswahl' in await pg.inner_text('#dlg')
        await pg.click('#dlg [data-a="tune.go"]'); await pg.wait_for_selector('.exb')
        s = await st(pg)
        until = await pg.evaluate(f"window.HaltungDebug.E.addDays('{today}', 6)")
        assert s['coach']['tuneKeep'] == {'off': ['bizeps'], 'focus': [], 'days': 7, 'until': until}, s['coach']['tuneKeep']
        assert s['training']['active']['tune']['until'] == until
        assert 'gemerkt bis' in await pg.inner_text('.tune-line')
        await discard(pg)
        # Hinweis über dem Knopf, normaler Start übernimmt die Auswahl
        assert await pg.locator('.tune-kept').count() >= 1
        assert 'Gemerkt bis' in await pg.inner_text('.tune-kept >> nth=0') and 'ohne Bizeps' in await pg.inner_text('.tune-kept >> nth=0')
        assert 'Muskelwahl ändern' in await pg.inner_text('[data-a="tune.open"][data-plan="B"]')
        await wide(pg)
        await pg.click('[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.exb')
        a = (await st(pg))['training']['active']
        assert 'bicep' not in [e['ex'] for e in a['entries']] and a['tune']['off'] == ['bizeps'], a
        await discard(pg)
        # Dialog übernimmt die gemerkte Wahl; „Nur heute“ beendet das Merken
        await pg.click('[data-a="tune.open"][data-plan="B"]'); await pg.wait_for_selector('#tune-prev')
        assert await pressed(pg, '#dlg .tune-keep button') == ['7']
        assert await pg.get_attribute('#dlg [data-a="tune.set"][data-k="bizeps"][data-v="off"]', 'aria-pressed') == 'true'
        await pg.click('#dlg [data-a="tune.keep"][data-v="0"]'); await pg.wait_for_timeout(100)
        await pg.click('#dlg [data-a="tune.go"]'); await pg.wait_for_selector('.exb')
        assert 'tuneKeep' not in (await st(pg))['coach']
        await discard(pg)
        assert await pg.locator('.tune-kept').count() == 0
        # Abgelaufene Auswahl verschwindet beim Start der App
        await pg.evaluate(f"(() => {{ const S = window.HaltungDebug.state; S.coach.tuneKeep = {{ off: ['brust'], focus: [], days: 7, until: window.HaltungDebug.E.addDays('{today}', -1) }}; localStorage.setItem('haltung.v1', JSON.stringify(S)); }})()")
        await pg.reload(); await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('.plan-card')
        assert await pg.locator('.tune-kept').count() == 0 and 'tuneKeep' not in (await st(pg))['coach']
        # Über diese App
        await pg.evaluate("location.hash = '#/einstellungen'"); await pg.wait_for_selector('[data-a="about.tap"]')
        about = await pg.inner_text('[data-a="about.tap"]')
        assert 'Version 2.21' in about and '7 oder 14 Tage' in about, about
        assert not errs, errs
        await b.close()
    print('v221: alles grün')

asyncio.run(main())
