"""Version 2.22. Training bei 360 px: Trainingszeit läuft sekundengenau im Kopf, Übungs-Chips mit Stand, Verlauf je Gerät
(Linie für Gewicht oder Wiederholungen, Tabelle aller Trainings), fertige Übung bleibt für die Reserve offen und klappt
nach der Antwort zu, „Nicht machen“ mit Rückgängig, Aufklappen, am Ende die Zusammenfassung mit Vergleich, Bestwert,
ausgelassener Übung und Zielen; Zusammenfassung später aus dem Verlauf. Ohne Konsolenfehler."""
import asyncio, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, pick_plan, URL

W = 360

PREP = """(() => { const S = window.HaltungDebug.state, E = window.HaltungDebug.E, t = E.today();
  S.training.active = null; delete S.coach.tuneKeep;
  const B = S.training.plans.find(p => p.id === 'B');
  S.training.sessions = [{ id: 'old1', date: E.addDays(t, -7), plan: 'B', name: B.name, minutes: 50, secs: 3000,
    entries: B.items.map(it => ({ ex: it.ex, sets: [{ kg: 5, reps: 8, done: true }, { kg: 5, reps: 8, done: true }] })) }];
  localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""


async def st(pg):
    return await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")


async def wide(pg, what):
    o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, (what, o)


async def dlg_wide(pg, what):
    ok = await pg.evaluate("(() => { const d = document.querySelector('#dlg .sheet-inner'); return [...d.querySelectorAll('*')].every(n => n.closest('.hist-wrap, .sx-chips') || n.getBoundingClientRect().right <= d.getBoundingClientRect().right + 1); })()")
    assert ok, what


async def main():
    async with async_playwright() as p:
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
        await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
        await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector('.plan-card')
        await pick_plan(pg, 'B'); await pg.click('[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.exb')
        # 1. Trainingszeit und Übersicht
        c1 = await pg.inner_text('[data-sclock]'); assert re.fullmatch(r'\d+:\d\d', c1), c1
        await pg.wait_for_timeout(2100)
        c2 = await pg.inner_text('[data-sclock]'); assert c2 != c1, (c1, c2)
        n = await pg.locator('.sx-chip').count(); assert n == await pg.locator('.exb').count() and n >= 3
        assert await pg.locator('.sx-chip.next').count() == 1
        assert 'noch etwa' in await pg.inner_text('#sx-bar')  # seit 2.30 statt „Letztes Mal 50 min“
        await wide(pg, 'Training')
        # 2. Verlauf eines Geräts
        ex0 = await pg.evaluate("window.HaltungDebug.state.training.active.entries[0].ex")
        await pg.click('#ex-0 [data-a="hist.open"]'); await pg.wait_for_selector('#hist-chart')
        assert await pg.locator('#hist-chart svg').count() == 1
        assert await pg.locator('.hist-tbl tbody tr').count() == 1
        assert '5 × 8, 5 × 8' in await pg.inner_text('.hist-tbl')
        if await pg.locator('#dlg [data-a="hist.m"]').count():
            await pg.click('#dlg [data-a="hist.m"][data-v="reps"]'); await pg.wait_for_timeout(100)
            assert 'Wiederholungen im schwersten Satz' in await pg.inner_text('#dlg')
            assert await pg.locator('#hist-chart svg').count() == 1
        await dlg_wide(pg, 'Verlauf')
        await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); await pg.wait_for_timeout(100)
        # 3. Erste Übung fertig: bleibt offen für die Reserve, klappt nach der Antwort zu
        sets = await pg.locator('#ex-0 [data-a="set.done"]').count()
        for i in range(sets):
            await pg.click(f'#ex-0 [data-a="set.done"][data-s="{i}"]'); await pg.wait_for_timeout(80)
        assert await pg.locator('#ex-0.folded').count() == 0 and await pg.locator('#ex-0 .exb-next').count() == 1
        ans = pg.locator(f'#ex-0 [data-a="ex.rir"][data-s="{sets - 1}"], #ex-0 [data-a="ex.res"][data-s="{sets - 1}"]').first
        await ans.click(); await pg.wait_for_timeout(200)
        assert await pg.locator('#ex-0.folded').count() == 1
        assert await pg.locator('.sx-chip.fin').count() == 1
        assert ' × ' in await pg.inner_text('#ex-0') or ' s' in await pg.inner_text('#ex-0')
        # Aufklappen und wieder zu
        await pg.click('#ex-0 [data-a="ex.unfold"]'); await pg.wait_for_timeout(100)
        assert await pg.locator('#ex-0.folded').count() == 0 and await pg.locator('#ex-0 [data-a="set.done"]').count() == sets
        await pg.click('[data-a="ex.goto"][data-e="1"]'); await pg.wait_for_timeout(100)
        # 4. Zweite Übung nicht machen, Rückgängig, wieder nicht machen
        await pg.click('#ex-1 [data-a="ex.skip"]'); await pg.wait_for_timeout(120)
        assert await pg.locator('#ex-1.folded.skipped').count() == 1 and 'Heute nicht gemacht' in await pg.inner_text('#ex-1')
        await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(120)
        assert await pg.locator('#ex-1.folded').count() == 0
        await pg.click('#ex-1 [data-a="ex.skip"]'); await pg.wait_for_timeout(120)
        assert await pg.locator('.sx-chip.skip').count() == 1
        await wide(pg, 'Training mit gefalteten Übungen')
        # 5. Beenden: Zusammenfassung
        await pg.click('.session-head [data-a="session.finish"]'); await pg.wait_for_selector('.sum-head')
        txt = await pg.inner_text('#dlg')
        for w in ('Training geschafft', 'Trainingszeit', 'Bewegtes Gewicht', 'Im Vergleich', 'Letztes Mal', 'Heute nicht gemacht', 'Fürs nächste Training', 'Diese Woche'):
            assert w in txt, (w, txt)
        assert 'Neue Bestwerte' in txt or 'Stärker als letztes Mal' in txt, txt
        await dlg_wide(pg, 'Zusammenfassung')
        s = await st(pg); last = s['training']['sessions'][-1]
        assert last['secs'] >= 60 and last.get('skipped') and len(last['entries']) == 1, last
        assert last['entries'][0]['ex'] == ex0
        await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); await pg.wait_for_timeout(100)
        # 6. Später aus dem Verlauf
        await pg.evaluate("location.hash = '#/training/verlauf'"); await pg.wait_for_selector('[data-a="summary.open"]')
        await pg.click(f'[data-a="summary.open"][data-id="{last["id"]}"]'); await pg.wait_for_selector('.sum-head')
        await pg.click('#dlg .sheet-foot [data-a="dlg.close"]')
        # 7. Verlauf auch aus dem Stift im Plan
        await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('.plan-card')
        pen = pg.locator('.plan-card [data-a="ex.edit"], .plan-card [data-plan][data-i]').first
        if await pen.count():
            await pen.click(); await pg.wait_for_selector('#dlg [data-a="hist.open"]')
            await pg.click('#dlg [data-a="hist.open"]'); await pg.wait_for_selector('#dlg .sheet-title')
            assert 'Verlauf' in await pg.inner_text('#dlg .sheet-title')
        # Über diese App
        await pg.evaluate("location.hash = '#/einstellungen'"); await pg.wait_for_selector('[data-a="about.tap"]')
        about = await pg.inner_text('[data-a="about.tap"]')
        assert 'Zuletzt neu: ' in about, about
        assert not errs, errs
        await b.close()
    print('v222: alles grün')

asyncio.run(main())
