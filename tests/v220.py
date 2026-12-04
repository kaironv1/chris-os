"""Version 2.20. Gesundheit: oben „Noch offen“, genau das, was die Zahl im Menü zählt, jede Dosis auch auslassen
(mit Rückgängig); alles abgearbeitet, dann keine Box und keine Zahl. Pflege: Erinnerung verwerfen, diesmal auslassen
(mit Rückgängig) oder ausschalten; ausgeschaltet nicht im Kalender-Dialog, wieder einschalten. Training: Muskeln
anpassen mit Auslassen, Mehr und neuer Übung, der Plan bleibt; alles ausgelassen sperrt den Start. 360 px,
ohne Konsolenfehler."""
import asyncio, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL

W = 360

PREP = """(() => { const S = window.HaltungDebug.state, E = window.HaltungDebug.E, t = E.today();
  S.health.meds = [{ id: 'm-test', name: 'Testtablette', dose: '1 Stück', times: ['00:00'], start: E.addDays(t, -1), end: E.addDays(t, 5), stopped: null, note: '' }];
  S.health.medSkip = {}; S.health.intake = {};
  S.health.followups = [{ id: 'f1', doc: '', by: E.addDays(t, 2), text: 'Befund abholen' }];
  S.grooming.tasks.filter(x => x.slot === 'rhythmus').forEach(x => { S.grooming.last[x.id] = t; });
  S.grooming.last.bart = E.addDays(t, -3); S.grooming.skip = {};
  S.training.sessions = []; S.training.active = null;
  localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""


async def st(pg):
    return await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")


async def badge(pg, k):
    return await pg.evaluate(f"(() => {{ const b = document.querySelector('[data-badge=\"{k}\"]'); return b && !b.classList.contains('hidden') ? +b.textContent : 0; }})()")


async def wide(pg):
    o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, o


async def main():
    async with async_playwright() as p:
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
        await pg.goto(URL + '#/gesundheit'); await pg.wait_for_selector('.page-title')
        await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector('#health-open')
        # 1. Box gleich Menü-Zahl
        n = await pg.locator('#health-open li').count()
        assert n >= 2 and n == await badge(pg, 'gesundheit'), (n, await badge(pg, 'gesundheit'))
        assert f'Das zählt die {n} im Menü' in await pg.inner_text('#health-open')
        await wide(pg)
        for sub in ('verlauf', 'medikamente'):
            await pg.evaluate(f"location.hash = '#/gesundheit/{sub}'"); await pg.wait_for_timeout(250)
            assert await pg.locator('#health-open').count() == 1, sub
        # Auslassen mit Rückgängig
        await pg.click('#health-open [data-a="med.skip"]'); await pg.wait_for_timeout(150)
        assert await pg.locator('#health-open li').count() == n - 1 and await badge(pg, 'gesundheit') == n - 1
        s = await st(pg); assert any(s['health']['medSkip'].values()) and not any(s['health']['intake'].values())
        await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150)
        assert await pg.locator('#health-open li').count() == n
        await pg.click('#health-open [data-a="med.skip"]'); await pg.wait_for_timeout(150)
        # alles abarbeiten
        for _ in range(10):
            if await pg.locator('#health-open').count() == 0: break
            btn = pg.locator('#health-open [data-a="vs.done"], #health-open [data-a="fu.done"], #health-open [data-a="med.take"]').first
            await btn.click(); await pg.wait_for_timeout(150)
        assert await pg.locator('#health-open').count() == 0 and await badge(pg, 'gesundheit') == 0
        # 2. Pflege: verwerfen
        await pg.evaluate("location.hash = '#/pflege'"); await pg.wait_for_timeout(250)
        assert await badge(pg, 'pflege') == 1
        await pg.click('[data-a="care.drop"][data-id="bart"]'); await pg.wait_for_selector('#dlg [data-a="care.skip"]')
        await pg.click('#dlg [data-a="care.skip"]'); await pg.wait_for_timeout(150)
        assert await badge(pg, 'pflege') == 0 and await pg.locator('[data-a="care.drop"][data-id="bart"]').count() == 0
        s = await st(pg); assert s['grooming']['skip'].get('bart') and s['grooming']['last']['bart'] != s['grooming']['skip']['bart']
        assert 'ausgelassen heute' in await pg.inner_text('#view')
        await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150)
        assert await badge(pg, 'pflege') == 1
        await wide(pg)
        await pg.click('[data-a="care.drop"][data-id="bart"]'); await pg.wait_for_selector('#dlg [data-a="care.off"]')
        await pg.click('#dlg [data-a="care.off"]'); await pg.wait_for_timeout(150)
        assert await badge(pg, 'pflege') == 0
        assert 'Ausgeschaltet (1)' in await pg.inner_text('.care-off summary')
        assert (await st(pg))['grooming']['tasks'][0].get('off') or any(t.get('off') for t in (await st(pg))['grooming']['tasks'] if t['id'] == 'bart')
        await pg.click('[data-a="care.icsOpen"]'); await pg.wait_for_selector('#care-ics')
        assert await pg.locator('#care-ics input[value="bart"]').count() == 0
        await pg.click('#dlg [data-a="dlg.close"] >> nth=0'); await pg.wait_for_timeout(150)
        await pg.click('.care-off summary'); await pg.click('[data-a="care.on"][data-id="bart"]'); await pg.wait_for_timeout(150)
        assert await badge(pg, 'pflege') == 1 and await pg.locator('.care-off').count() == 0
        # 3. Muskeln anpassen (Plan B)
        await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('.plan-card')
        before = (await st(pg))['training']['plans'][1]['items']
        await pg.click('[data-a="tune.open"][data-plan="B"]'); await pg.wait_for_selector('#tune-prev')
        await pg.click('#dlg [data-a="tune.set"][data-k="bizeps"][data-v="off"]'); await pg.wait_for_timeout(100)
        await pg.click('#dlg [data-a="tune.set"][data-k="brust"][data-v="more"]'); await pg.wait_for_timeout(100)
        await pg.click('#dlg [data-a="tune.set"][data-k="hschulter"][data-v="more"]'); await pg.wait_for_timeout(100)
        prev = await pg.inner_text('#tune-prev')
        assert 'neu dazu' in prev and 'ein Satz mehr' in prev and 'Fällt heute weg: Bizeps' in prev, prev
        dw = await pg.evaluate("document.querySelector('#dlg').scrollWidth <= document.querySelector('#dlg').clientWidth + 1"); assert dw
        await pg.click('#dlg [data-a="tune.go"]'); await pg.wait_for_selector('.exb')
        a = (await st(pg))['training']['active']
        exs = [e['ex'] for e in a['entries']]
        assert 'bicep' not in exs and 'chestpress' in exs, exs
        assert a['tune'] == {'off': ['bizeps'], 'focus': ['brust', 'hschulter']}, a['tune']
        rf = [e for e in a['entries'] if e['ex'] == 'revfly'][0]; tr = [e for e in a['entries'] if e['ex'] == 'tricep'][0]
        ex = await pg.evaluate("window.HaltungDebug.state.training.exercises.revfly.sets")
        assert len(rf['sets']) == ex + 1 and not tr['ss'], (len(rf['sets']), tr)
        assert 'Heute ohne Bizeps; mehr Brust, Hintere Schulter' in await pg.inner_text('.tune-line') or 'Heute ohne Bizeps; mehr Brust' in await pg.inner_text('.tune-line')
        assert (await st(pg))['training']['plans'][1]['items'] == before, 'Plan unverändert'
        await wide(pg)
        await pg.evaluate("(() => { const S = window.HaltungDebug.state; S.training.active = null; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
        await pg.reload(); await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('.plan-card')
        await pg.click('[data-a="tune.open"][data-plan="A"]'); await pg.wait_for_selector('#tune-prev')
        ks = await pg.eval_on_selector_all('#dlg [data-a="tune.set"][data-v="off"]', "els => els.map(e => e.dataset.k)")
        assert len(ks) == 13, ks
        for k in ks:
            await pg.click(f'#dlg [data-a="tune.set"][data-k="{k}"][data-v="off"]'); await pg.wait_for_timeout(40)
        assert await pg.is_disabled('#dlg [data-a="tune.go"]')
        assert 'Es bleibt keine Übung übrig' in await pg.inner_text('#tune-prev')
        await pg.click('#dlg [data-a="dlg.close"] >> nth=0')
        await pg.evaluate("location.hash = '#/einstellungen'"); await pg.wait_for_selector('[data-a="about.tap"]')
        about = await pg.inner_text('[data-a="about.tap"]')
        assert 'Version 2.20' in about and 'Pflege-Erinnerungen verwirfst du einzeln' in about, about
        assert not errs, errs
        await b.close()
    print('v220: alles grün')

asyncio.run(main())
