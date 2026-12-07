"""Version 2.19. Reserve je Satz: die Frage meint immer den gerade abgehakten Satz, jeder Satz behält seine Antwort,
die nächste Frage startet leer; gespeichert je Satz, die Übung behält die letzte Antwort. Planks (Zeit-Übungen):
Timer je Satz zählt herunter, piept, zählt weiter bis „Stopp“, trägt die Sekunden ein und hakt den Satz ab;
Reserve in Sekunden („+10 s“), der Vorschlag rechnet damit. KI-Check nach sechs Trainings. 360 px, ohne Konsolenfehler."""
import asyncio, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL

W = 360


async def st(pg):
    return await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")


async def main():
    async with async_playwright() as p:
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
        await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
        await pg.evaluate("(() => { const S = window.HaltungDebug.state; S.training.sessions = []; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
        await pg.reload(); await pg.wait_for_selector('.plan-card')
        # 1. Reserve je Satz (Plan A, erste Übung)
        await pg.click('[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.exb')
        assert await pg.locator('#ex-0 .effort').count() == 0
        await pg.click('#ex-0 [data-a="set.done"] >> nth=0'); await pg.wait_for_timeout(150)
        assert 'Reserve in Satz 1?' in await pg.inner_text('#ex-0 .effort')
        await pg.click('#ex-0 [data-a="ex.rir"][data-v="3"]'); await pg.wait_for_timeout(100)
        assert await pg.get_attribute('#ex-0 [data-a="ex.rir"][data-v="3"]', 'aria-pressed') == 'true'
        await pg.click('#ex-0 [data-a="set.done"] >> nth=1'); await pg.wait_for_timeout(150)
        eff = await pg.inner_text('#ex-0 .effort')
        assert 'Reserve in Satz 2?' in eff and 'Bisher Satz 1: 3' in eff, eff
        pressed = await pg.eval_on_selector_all('#ex-0 [data-a="ex.rir"]', "els => els.filter(e => e.getAttribute('aria-pressed') === 'true').length")
        assert pressed == 0, 'Satz 2 startet leer'
        await pg.click('#ex-0 [data-a="ex.rir"][data-v="1"]'); await pg.wait_for_timeout(100)
        s = await st(pg); sets = s['training']['active']['entries'][0]['sets']
        assert sets[0].get('rir') == 3 and sets[1].get('rir') == 1 and sets[2].get('rir') is None, sets
        o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, o
        await pg.click('[data-a="session.finish"] >> nth=0'); await pg.wait_for_timeout(300); await pg.evaluate("(() => { const d = document.querySelector('#dlg'); if (d && d.open) d.close(); })()")  # 2.22: Zusammenfassung schließen
        e0 = (await st(pg))['training']['sessions'][-1]['entries'][0]
        assert e0['rir'] == 1 and [x.get('rir') for x in e0['sets']] == [3, 1], e0
        # 2. Plank mit Timer (Plan B)
        await pg.click('[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.exb')
        pi = await pg.evaluate("window.HaltungDebug.state.training.active.entries.findIndex(e => e.ex === 'plank')")
        ex = f'#ex-{pi}'
        await pg.fill(f'{ex} [data-i="set.reps"] >> nth=0', '5'); await pg.wait_for_timeout(100)
        await pg.click(f'{ex} [data-a="hold.go"] >> nth=0'); await pg.wait_for_timeout(1300)
        t = await pg.inner_text(f'#hold-{pi}-0'); assert t.startswith('0:0'), t
        await pg.wait_for_timeout(5200)
        t = await pg.inner_text(f'#hold-{pi}-0'); assert 'Stopp' in t, t
        assert 'over' in await pg.get_attribute(f'#hold-{pi}-0', 'class')
        o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, o
        await pg.click(f'#hold-{pi}-0'); await pg.wait_for_timeout(200)
        s = await st(pg); p0 = s['training']['active']['entries'][pi]['sets'][0]
        assert p0['done'] and 6 <= p0['reps'] <= 8, p0
        assert not await pg.locator('#rest').evaluate("el => el.classList.contains('hidden')"), 'Pause startet'
        eff = await pg.inner_text(f'{ex} .effort')
        assert 'Wie viel länger wäre in Satz 1 gegangen?' in eff and '+20 s' in eff, eff
        await pg.click(f'{ex} [data-a="ex.res"][data-v="20"]'); await pg.wait_for_timeout(100)
        await pg.click('[data-a="session.finish"] >> nth=0'); await pg.wait_for_timeout(300); await pg.evaluate("(() => { const d = document.querySelector('#dlg'); if (d && d.open) d.close(); })()")  # 2.22: Zusammenfassung schließen
        s = await st(pg); pe = [e for e in s['training']['sessions'][-1]['entries'] if e['ex'] == 'plank'][0]
        assert pe['res'] == 20 and pe['sets'][0]['res'] == 20, pe
        sg = await pg.evaluate("(() => { const D = window.HaltungDebug; return D.E.suggestion(D.state, D.state.training.exercises.plank); })()")
        assert sg['state'] == 'up' and sg['reps'] == min(p0['reps'] + 15, 40) and '20 s mehr' in sg['why'], sg
        # 3. KI-Check: nach sechs Trainings ein Hinweis, nach einem Check weg
        await pg.evaluate("""(() => { const S = window.HaltungDebug.state, E = window.HaltungDebug.E;
          for (let i = 1; i <= 4; i++) S.training.sessions.push({ id: 'k' + i, date: E.addDays(E.today(), -i * 3), plan: 'A', name: 'Ganzkörper A', entries: [{ ex: 'legpress', sets: [{ kg: 80, reps: 10, done: true }] }] });
          localStorage.setItem('haltung.v1', JSON.stringify(S)); })()""")
        await pg.reload(); await pg.evaluate("location.hash = '#/training/trainer'"); await pg.wait_for_timeout(400)
        assert await pg.locator('#coach-tips .ctip:has-text("Zeit für den KI-Check") [data-a="ai.quick"][data-k="plan"]').count() == 1
        await pg.evaluate("(() => { const S = window.HaltungDebug.state; S.coach.ai.lastCheck = window.HaltungDebug.E.today(); localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
        await pg.reload(); await pg.wait_for_timeout(400)
        assert await pg.locator('#coach-tips .ctip:has-text("Zeit für den KI-Check")').count() == 0
        assert 'Wie oft die KI den Plan prüfen lassen?' in await pg.inner_text('#view')
        assert not errs, errs
        await b.close()
    print('v219: alles grün')

asyncio.run(main())
