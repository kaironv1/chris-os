"""Version 2.6, seit 2.35 mit Klappzeilen auf allen Seiten statt Kacheln auf Heute: alles startet zu, ein Tipp klappt auf und
wieder zu, die Wahl gilt für die Sitzung und übersteht ein Neuladen; der Inhalt entsteht erst beim Aufklappen.
Check-in: jede Angabe speichert sofort, auch nach dem Neuladen; morgens fragt Heute nach dem Befinden von gestern (K15, K91).
Dazu Gerät und Startgewicht je Übung im Gym-Plan (K8) und ähnliche Marken angleichen (K5).
Handy und PC, hell und dunkel, ohne Konsolenfehler."""
import asyncio, datetime, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from playwright.async_api import async_playwright
from run import setup, URL

SHOT = pathlib.Path(__file__).resolve().parent


async def folds(pg):
    return await pg.evaluate("[...document.querySelectorAll('[data-fold]')].map(f => ({ k: f.dataset.fold, open: f.querySelector('.fold-head').getAttribute('aria-expanded') === 'true', shown: !f.querySelector('.fold-body').hidden, len: f.querySelector('.fold-body').textContent.trim().length, state: (f.querySelector('.fold-state') || {}).textContent || '' }))")


async def row(pg, k):
    return next(r for r in await folds(pg) if r['k'] == k)


async def toggle(pg, k):
    await pg.click(f'button.fold-head[data-k="{k}"]')
    await pg.wait_for_timeout(150)


async def go(pg, h):
    await pg.evaluate(f"location.hash='{h}'"); await pg.wait_for_timeout(350)


async def main():
    async with async_playwright() as p:
        # 1. Handy, alle Seiten: jede Klappzeile startet zu, ihr Inhalt ist noch gar nicht gebaut
        b, ctx, pg, errs = await setup(p, 390, 844, mobile=True, unfold=False)
        await pg.goto(URL); await pg.wait_for_selector('.day-list')
        assert await pg.locator('[data-fold]').count() == 0, 'Heute kommt ohne Kacheln aus'
        seen = 0
        for h in ('gesundheit', 'gesundheit/verlauf', 'gesundheit/muster', 'gesundheit/aerzte', 'gesundheit/medikamente', 'gesundheit/bericht', 'pflege', 'outfit', 'training/zuhause', 'training/ernaehrung', 'training/trainer', 'training/fortschritt', 'einstellungen/ich'):
            await pg.evaluate("sessionStorage.removeItem('chrisos.open')"); await pg.reload(); await pg.wait_for_selector('.shell'); await go(pg, '#/' + h); st = await folds(pg); seen += len(st)
            # Seit 2.38 sind drei dieser Seiten Zeilen einer größeren: Ihre alte Adresse klappt die Zeile auf
            auf = {'gesundheit/medikamente': 'medikamente', 'gesundheit/bericht': 'bericht', 'training/fortschritt': 'fortschritt'}.get(h); assert [r['k'] for r in st if r['open']] == ([auf] if auf else []), (h, st); st = [r for r in st if r['k'] != auf]
            assert all(not r['open'] and not r['shown'] and not r['len'] for r in st), (h, st)
            assert await pg.evaluate('document.documentElement.scrollWidth') <= 390, h + ' ragt seitlich heraus'
        assert seen >= 40, seen
        # 2. Check-in: Schlaf aufklappen und antippen, sofort gespeichert, der Stand steht in der Zeile
        await go(pg, '#/gesundheit'); await toggle(pg, 'hc-sleep')
        r = await row(pg, 'hc-sleep'); assert r['open'] and r['shown'] and r['len'], r
        assert await pg.evaluate("document.activeElement.dataset.k") == 'hc-sleep', 'Fokus bleibt auf dem Kopf'
        await pg.click('[data-fold="hc-sleep"] button[data-a="hc.set"][data-k="sleepH"][data-v="7"]'); await pg.wait_for_timeout(150)
        stored = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).health.days[window.HaltungDebug.E.today()].sleepH")
        assert stored == 7 and (await row(pg, 'hc-sleep'))['state'] == '7 h', stored
        await pg.click('#view button[data-a="hc.sym"] >> nth=1'); await pg.wait_for_timeout(150)
        await pg.screenshot(path=str(SHOT / 'k_handy_checkin.png'), full_page=True)
        # 3. Neu laden: Daten und offene Zeile bleiben (Sitzung), zuklappen räumt den Inhalt weg
        await pg.reload(); await pg.wait_for_selector('[data-fold="hc-sleep"]')
        assert (await row(pg, 'hc-sleep'))['open'], 'aufgeklappt bleibt in der Sitzung'
        assert await pg.get_attribute('[data-fold="hc-sleep"] button[data-k="sleepH"][data-v="7"]', 'aria-pressed') == 'true'
        assert [r['k'] for r in await folds(pg) if r['open']] == ['hc-sleep'], 'nur die eine'
        await toggle(pg, 'hc-sleep'); r = await row(pg, 'hc-sleep')
        assert not r['open'] and not r['len'] and r['state'] == '7 h', r
        # 4. Dieselbe Eingabe auf Heute: die Beschwerde steht in Worten bei „Spürst du was?“, der Schlaf in der Abfrage (2.36)
        await go(pg, '#/heute')
        assert 'leicht' in await pg.inner_text('.ck-feel') and await pg.locator('.schip').count() == 0, await pg.inner_text('.ck-feel')
        assert await pg.inner_text('.ck-h') == '7 h' and await pg.get_attribute('.ck-h', 'aria-pressed') == 'true'
        await b.close(); assert not errs, errs
        print('Klappzeilen: zu, auf, gemerkt, wieder zu')

        # 5. Neue Sitzung: wieder alles zu; PC hell und dunkel
        for dark in (False, True):
            b, ctx, pg, errs = await setup(p, 1440, 900, dark=dark, unfold=False)
            await pg.goto(URL + '#/gesundheit'); await pg.wait_for_selector('[data-fold]')
            assert not any(r['open'] for r in await folds(pg)), 'neue Sitzung startet zu'
            await toggle(pg, 'hc-map'); await toggle(pg, 'hc-vals')
            await pg.screenshot(path=str(SHOT / f'k_pc_offen{"_dunkel" if dark else ""}.png'))
            await b.close(); assert not errs, errs
        print('PC hell und dunkel ok')

        # 6. Morgens gilt das Befinden für gestern; der Wert landet beim gestrigen Tag
        b, ctx, pg, errs = await setup(p, 390, 844, mobile=True, unfold=False)
        now = datetime.datetime.now()
        await pg.clock.set_fixed_time(now.replace(hour=8, minute=30, second=0, microsecond=0))
        await pg.goto(URL); await pg.wait_for_selector('.day-list')
        await pg.evaluate("(() => { const S = window.HaltungDebug.state, E = window.HaltungDebug.E; delete S.health.days[E.today()]; const y = S.health.days[E.addDays(E.today(), -1)]; if (y) { y.mood = null; y.t = 0; } window.HaltungDebug.render(); })()")
        await pg.click('[data-a="day.good"]'); await pg.wait_for_timeout(150)
        assert await pg.inner_text('#ck-mood') == 'Befinden\ngestern'
        await pg.click('[data-ck="mood"] [data-v="4"]'); await pg.wait_for_timeout(150)
        got = await pg.evaluate("(() => { const S = JSON.parse(localStorage.getItem('haltung.v1')), E = window.HaltungDebug.E, D = S.health.days; return [D[E.addDays(E.today(), -1)].mood, D[E.today()].mood == null, D[E.today()].none]; })()")
        assert got == [4, True, True] and await pg.inner_text('#ck-mood') == 'Befinden\ngestern gut', got
        await b.close(); assert not errs, errs
        print('Morgens: Befinden gestern', got)

        # 7. Gym-Plan: Gerät und Startgewicht selbst eintragen (K8)
        b, ctx, pg, errs = await setup(p, 390, 844, mobile=True, unfold=False)
        await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
        assert await pg.locator('.ex-list').count() == 0, 'Übungen mit Zahlen erst auf Wunsch'
        await pg.click('.plan-card button.plan-ex'); await pg.wait_for_selector('.plan-card .ex-list')
        est = await pg.evaluate("Object.values(window.HaltungDebug.state.training.exercises).filter(e => e.estimate && e.type !== 'time').map(e => e.id)")
        ids = await pg.evaluate("[...document.querySelectorAll('.plan-card [data-a=\"ex.edit\"]')].map(b => b.dataset.id)")
        exid = next(i for i in ids if i in est)
        li = pg.locator(f'.plan-card li:has([data-a="ex.edit"][data-id="{exid}"])').first
        assert await li.locator('.ex-next.guess').count() == 1
        await li.locator('[data-a="ex.edit"]').click()
        await pg.wait_for_selector('#dlg[open] #ex-form')
        assert 'Noch geschätzt' in await pg.inner_text('#dlg')
        await pg.fill('#ex-form input[name="where"]', '711 #23')
        await pg.fill('#ex-form input[name="start"]', '42.5')
        await pg.screenshot(path=str(SHOT / 'k_uebung.png'))
        await pg.click('#dlg [data-a="ex.save"]'); await pg.wait_for_timeout(200)
        ex = await pg.evaluate(f"JSON.parse(localStorage.getItem('haltung.v1')).training.exercises['{exid}']")
        assert ex['where'] == '711 #23' and ex['start'] == 42.5 and not ex['estimate'], ex
        li = pg.locator(f'.plan-card li:has([data-a="ex.edit"][data-id="{exid}"])').first
        assert '711 #23' in await li.inner_text() and await li.locator('.ex-next.guess').count() == 0
        assert await pg.evaluate('document.documentElement.scrollWidth') <= 390
        await b.close()
        assert not errs, errs
        print('Übung angepasst:', ex['name'], ex['where'], ex['start'])

        # 8. Kleiderschrank: ähnliche Marken angleichen oder als verschieden markieren (K5)
        b, ctx, pg, errs = await setup(p, 390, 844, mobile=True, unfold=False)
        await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_selector('.shelves'); await pg.click('[data-a="fold"][data-k="w-todo"]')  # seit 2.39 unter „Zu klären“
        assert await pg.locator('.brand-row').count() == 0, 'ohne Varianten kein Hinweis'
        await pg.evaluate("""(() => { const W = window.HaltungDebug.state.wardrobe.items.filter(i => i.brand);
          W[0].brand = 'Nordwerk'; W[1].brand = 'Nordwerk'; W[2].brand = 'nordwerks'; W[3].brand = 'Ost Wind'; W[4].brand = 'Ostwind';
          window.HaltungDebug.render(); })()""")
        rows = pg.locator('.brand-row')
        assert await rows.count() == 2, await rows.count()
        t = await rows.nth(0).inner_text()
        assert re.search(r'„Nordwerk“ \(\d+ Teile\) und „nordwerks“ \(1 Teil\)', t), t
        await pg.screenshot(path=str(SHOT / 'k_marken.png'))
        await rows.nth(0).locator('button', has_text='Alle als „Nordwerk“').click(); await pg.wait_for_timeout(200)
        n = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).wardrobe.items.filter(i => i.brand === 'Nordwerk').length")
        left = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).wardrobe.items.filter(i => i.brand === 'nordwerks').length")
        assert n >= 3 and left == 0, (n, left)
        assert 'angeglichen' in await pg.inner_text('#toast')
        await pg.locator('.brand-row button', has_text='Sind verschiedene').click(); await pg.wait_for_timeout(200)
        assert await pg.locator('.brand-row').count() == 0
        assert await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).meta.dismissed['brand:ostwind']") is True
        assert await pg.evaluate('document.documentElement.scrollWidth') <= 390
        await b.close()
        assert not errs, errs
        print('Marken angeglichen und Ausnahme gemerkt')
        print('Version 2.6: alle Tests bestanden, keine Konsolenfehler')

asyncio.run(main())
