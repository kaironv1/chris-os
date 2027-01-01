"""Version 2.23. Training bei 360 px: Erholungskarte auf der Figur (vorne und hinten, 13 Muskeln, Farben nach Belastung
der letzten 7 Tage, Liste mit „frisch etwa …“), Hinweis im Plan, wenn Hauptmuskeln noch stark belastet sind, „Auslassen“
öffnet die Muskelwahl mit diesen Muskeln; Bestwert schon beim Abhaken (meiste Wiederholungen, schwerstes Gewicht),
Pokal am Satz, Abhaken zurücknehmen entfernt ihn; gespeichertes Training hat eine Endzeit. Ohne Konsolenfehler."""
import asyncio, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, pick_plan, URL

W = 360
SHOTS = pathlib.Path('/tmp/v223')

# Plan A gestern vor 20 Stunden mit je 3 Sätzen (Hauptmuskeln stark belastet), Plan B vor 6 Tagen (nur noch frisch)
PREP = """(() => { const S = window.HaltungDebug.state, E = window.HaltungDebug.E, t = E.today();
  S.training.active = null; delete S.coach.tuneKeep;
  const A = S.training.plans.find(p => p.id === 'A'), B = S.training.plans.find(p => p.id === 'B');
  const three = kg => [{ kg, reps: 8, done: true }, { kg, reps: 8, done: true }, { kg, reps: 8, done: true }];
  S.training.sessions = [
    { id: 'old1', date: E.addDays(t, -6), plan: 'B', name: B.name, minutes: 50, secs: 3000, end: Date.now() - 6 * 864e5,
      entries: B.items.map(it => ({ ex: it.ex, sets: [{ kg: 5, reps: 8, done: true }, { kg: 5, reps: 8, done: true }] })) },
    { id: 'y1', date: E.iso(new Date(Date.now() - 20 * 3600e3)), plan: 'A', name: A.name, minutes: 55, secs: 3300, end: Date.now() - 20 * 3600e3,
      entries: A.items.map(it => ({ ex: it.ex, sets: three(20) })) }];
  localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""


async def wide(pg, what):
    o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, (what, o)


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
        await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
        await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector('.plan-card')
        # 1. Erholungskarte, seit 2.38 unter „Pläne und Trainer“
        assert await pg.locator('[data-fold="rec"]').count() == 0; await pg.click('a.go-row[href="#/training/trainer"]'); await pg.wait_for_selector('[data-fold="rec"]')
        if not await pg.locator('[data-fold="rec"].open').count():
            await pg.click('button.fold-head[data-k="rec"]'); await pg.wait_for_selector('.rec-figs')
        assert await pg.locator('.rec-figs svg.mus-fig').count() == 2
        ms = await pg.evaluate("[...new Set([...document.querySelectorAll('.rec-figs .mus')].map(g => g.dataset.m))].sort()")
        assert len(ms) == 13, ms
        heavy = await pg.evaluate("[...document.querySelectorAll('.rec-figs .mus path')].filter(p => p.getAttribute('fill') === 'var(--rec2)').length")
        assert heavy > 0, heavy
        txt = await pg.inner_text('[data-fold="rec"]')
        assert 'Stark belastet:' in txt and 'Frisch ' in txt and 'Wie du dich fühlst' in txt, txt
        assert 'Quad' not in txt
        await pg.locator('.rec-figs .mus[data-m="brust"] path').first.click(); await pg.wait_for_timeout(100)
        assert 'Brust:' in await pg.inner_text('#toast'), await pg.inner_text('#toast')
        await wide(pg, 'Erholungskarte')
        await pg.locator('[data-fold="rec"]').screenshot(path=str(SHOTS / 'erholung.png'))
        # 2. Hinweis im Plan A, Auslassen öffnet die Muskelwahl
        await pg.click('.page-up'); await pg.wait_for_selector('.plan-card')
        await pick_plan(pg, 'A'); hint = pg.locator('.plan-card[data-plan="A"] .rec-hint')
        assert await hint.count() == 1, 'kein Hinweis bei Plan A'
        assert 'Noch stark belastet' in await hint.inner_text()
        ks = (await hint.locator('[data-a="rec.off"]').get_attribute('data-m')).split(',')
        assert ks and all(k for k in ks)
        await hint.locator('[data-a="rec.off"]').click(); await pg.wait_for_selector('#dlg .tune-list')
        for k in ks:
            assert await pg.locator(f'#dlg [data-a="tune.set"][data-k="{k}"][data-v="off"][aria-pressed="true"]').count() == 1, k
        await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); await pg.wait_for_timeout(100)
        await wide(pg, 'Plan mit Hinweis')
        # 3. Bestwert beim Abhaken (Plan B, vor 6 Tagen 5 kg × 8)
        await pick_plan(pg, 'B'); await pg.click('[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.exb')
        time0 = await pg.evaluate("(() => { const a = window.HaltungDebug.state.training.active; return window.HaltungDebug.state.training.exercises[a.entries[0].ex].type === 'time'; })()")
        assert not time0
        await pg.fill('#ex-0 [data-i="set.kg"][data-s="0"]', '5'); await pg.fill('#ex-0 [data-i="set.reps"][data-s="0"]', '10')
        await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(150)
        t = await pg.inner_text('#toast')
        assert 'Neuer Bestwert' in t and 'meiste Wiederholungen' in t and 'bisher 8' in t, t
        assert await pg.locator('#toast.pr:not(.hidden)').count() == 1
        assert await pg.locator('#ex-0 .set-pr').count() == 1
        await pg.screenshot(path=str(SHOTS / 'bestwert.png'))
        await pg.fill('#ex-0 [data-i="set.kg"][data-s="1"]', '7.5'); await pg.fill('#ex-0 [data-i="set.reps"][data-s="1"]', '6')
        await pg.click('#ex-0 [data-a="set.done"][data-s="1"]'); await pg.wait_for_timeout(150)
        t = await pg.inner_text('#toast'); assert 'schwerstes Gewicht' in t and 'bisher 5' in t, t
        assert await pg.locator('#ex-0 .set-pr').count() == 2
        # gleiche Werte wie Satz 1: kein neuer Bestwert
        if await pg.locator('#ex-0 [data-a="set.done"][data-s="2"]').count():
            await pg.fill('#ex-0 [data-i="set.kg"][data-s="2"]', '5'); await pg.fill('#ex-0 [data-i="set.reps"][data-s="2"]', '9')
            await pg.click('#ex-0 [data-a="set.done"][data-s="2"]'); await pg.wait_for_timeout(150)
            assert await pg.locator('#ex-0 .set-pr').count() == 2
        # Abhaken zurücknehmen entfernt den Pokal
        if await pg.locator('#ex-0.folded').count():
            await pg.click('#ex-0 [data-a="ex.unfold"]'); await pg.wait_for_timeout(100)
        await pg.click('#ex-0 [data-a="set.done"][data-s="1"]'); await pg.wait_for_timeout(120)
        assert await pg.locator('#ex-0 .set-pr').count() == 1
        await wide(pg, 'Training mit Bestwert')
        # 4. Beenden: Endzeit gespeichert
        await pg.click('.session-head [data-a="session.finish"]'); await pg.wait_for_selector('.sum-head')
        s = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")
        last = s['training']['sessions'][-1]
        assert isinstance(last.get('end'), (int, float)) and last['end'] > 0, last
        await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); await pg.wait_for_timeout(100)
        # 5. Dunkel: Karte zeichnet ohne Fehler
        await pg.evaluate("location.hash = '#/einstellungen'"); await pg.wait_for_selector('[data-a="about.tap"]')
        about = await pg.inner_text('[data-a="about.tap"]')
        assert 'Zuletzt neu: ' in about, about
        assert not errs, errs
        await b.close()
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=True)
        await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
        await pg.evaluate(PREP); await pg.evaluate("location.hash = '#/training/trainer'"); await pg.reload(); await pg.wait_for_selector('[data-fold="rec"]')
        if not await pg.locator('[data-fold="rec"].open').count():
            await pg.click('button.fold-head[data-k="rec"]'); await pg.wait_for_selector('.rec-figs')
        await pg.locator('[data-fold="rec"]').screenshot(path=str(SHOTS / 'erholung-dunkel.png'))
        assert not errs, errs
        await b.close()
    print('v223: alles grün')

asyncio.run(main())
