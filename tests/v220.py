"""Version 2.20. Offenes zur Gesundheit, seit 2.35 als Zeilen auf Heute statt Box und Zahl im Menü: jede Dosis auch
auslassen (mit Rückgängig), alles abarbeiten. Pflege: diesmal auslassen (mit Rückgängig) oder ausschalten; ausgeschaltet
nicht im Kalender-Dialog, wieder einschalten. Training: Muskeln
anpassen mit Auslassen, Mehr und neuer Übung, der Plan bleibt; alles ausgelassen sperrt den Start. 360 px,
ohne Konsolenfehler."""
import asyncio, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, pick_plan, URL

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


async def open_rows(pg):
    """Offenes zur Gesundheit auf Heute: Vorsorge, Folgepunkte, Medikamente (seit 2.35 als Zeilen statt Box und Menü-Zahl)"""
    return await pg.eval_on_selector_all('.day-row[data-row]', "els => els.map(e => e.dataset.row).filter(k => /^(vs|fu|med)-/.test(k))")


async def has_care(pg, k):
    return await pg.locator(f'.day-row[data-row="care-{k}"]').count() == 1


async def wide(pg):
    o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, o


async def main():
    async with async_playwright() as p:
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
        await pg.goto(URL + '#/heute'); await pg.wait_for_selector('.day-list')
        await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector('.day-list')
        assert await pg.locator('[data-badge]').count() == 0, 'keine Zahlen mehr im Menü'
        # 1. Heute: jeder offene Punkt eine Zeile, Einnahmen einzeln
        L = await open_rows(pg); n = len(L)
        assert n >= 2 and any(k.startswith('med-') for k in L), L
        await wide(pg)
        # Auslassen mit Rückgängig
        await pg.click('.day-row [data-a="med.skip"]'); await pg.wait_for_timeout(150)
        assert len(await open_rows(pg)) == n - 1, await open_rows(pg)
        s = await st(pg); assert any(s['health']['medSkip'].values()) and not any(s['health']['intake'].values())
        await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150)
        assert await open_rows(pg) == L
        await pg.click('.day-row [data-a="med.skip"]'); await pg.wait_for_timeout(150)
        assert 'ausgelassen' in await pg.inner_text('.day-done')
        # alles abarbeiten
        for _ in range(12):
            if not await open_rows(pg): break
            await pg.locator('.day-row[data-row^="vs-"] [data-a="vs.done"], .day-row[data-row^="fu-"] [data-a="fu.done"], .day-row[data-row^="med-"] [data-a="med.take"]').first.click(); await pg.wait_for_timeout(150)
        assert await open_rows(pg) == []
        # 2. Pflege: diesmal auslassen, nicht mehr erinnern, wieder erinnern
        assert await has_care(pg, 'bart')
        await pg.click('[data-row="care-bart"] [data-a="care.skip"]'); await pg.wait_for_timeout(150)
        assert not await has_care(pg, 'bart')
        s = await st(pg); assert s['grooming']['skip'].get('bart') and s['grooming']['last']['bart'] != s['grooming']['skip']['bart']
        await pg.evaluate("location.hash = '#/pflege'"); await pg.wait_for_timeout(250)
        assert 'ausgelassen heute' in await pg.inner_text('#view'); await wide(pg)
        await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150)
        await pg.evaluate("location.hash = '#/heute'"); await pg.wait_for_timeout(250)
        assert await has_care(pg, 'bart')
        await pg.click('[data-row="care-bart"] [data-a="care.off"]'); await pg.wait_for_timeout(150)
        assert not await has_care(pg, 'bart')
        assert any(t.get('off') for t in (await st(pg))['grooming']['tasks'] if t['id'] == 'bart')
        await pg.evaluate("location.hash = '#/pflege'"); await pg.wait_for_timeout(250)
        assert await pg.inner_text('[data-fold="care-off"] .fold-state') == '1'
        await pg.click('[data-a="care.icsOpen"]'); await pg.wait_for_selector('#care-ics')
        assert await pg.locator('#care-ics input[value="bart"]').count() == 0
        await pg.click('#dlg [data-a="dlg.close"] >> nth=0'); await pg.wait_for_timeout(150)
        await pg.click('[data-a="care.on"][data-id="bart"]'); await pg.wait_for_timeout(150)
        assert await pg.locator('[data-fold="care-off"]').count() == 0
        await pg.evaluate("location.hash = '#/heute'"); await pg.wait_for_timeout(250)
        assert await has_care(pg, 'bart')
        # 3. Muskeln anpassen (Plan B)
        await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('.plan-card')
        before = (await st(pg))['training']['plans'][1]['items']
        await pick_plan(pg, 'B'); await pg.click('[data-a="tune.open"][data-plan="B"]'); await pg.wait_for_selector('#tune-prev')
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
        await pick_plan(pg, 'A'); await pg.click('[data-a="tune.open"][data-plan="A"]'); await pg.wait_for_selector('#tune-prev')
        ks = await pg.eval_on_selector_all('#dlg [data-a="tune.set"][data-v="off"]', "els => els.map(e => e.dataset.k)")
        assert len(ks) == 13, ks
        for k in ks:
            await pg.click(f'#dlg [data-a="tune.set"][data-k="{k}"][data-v="off"]'); await pg.wait_for_timeout(40)
        assert await pg.is_disabled('#dlg [data-a="tune.go"]')
        assert 'Es bleibt keine Übung übrig' in await pg.inner_text('#tune-prev')
        await pg.click('#dlg [data-a="dlg.close"] >> nth=0')
        await pg.evaluate("location.hash = '#/einstellungen'"); await pg.wait_for_selector('[data-a="about.tap"]')
        about = await pg.inner_text('[data-a="about.tap"]')
        assert 'Zuletzt neu: ' in about, about
        assert not errs, errs
        await b.close()
    print('v220: alles grün')

asyncio.run(main())
