"""Version 2.31. Schwerpunkt Haltung und Muskelaufbau, 60 zu 40, bei 360 px: Anzeige auf der Trainer-Seite für Pläne und
die letzten vier Wochen, Vorschläge zuerst für die Haltung mit dem kleinsten Schritt und Rückgängig, schiefer Plan bis ins
Gleichgewicht, Anteil im Plan-Editor, „Zählt für“ an der Übung, eigene Übung nach Muskel, Zeitwahl, KI mit Schwerpunkt und
Wirkung je Vorschlag, Zusammenfassung nach dem Training. Hell und dunkel, ohne Konsolenfehler."""
import asyncio, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL
from v230 import PREP, W, H, st, fits, go, close

SHOTS = pathlib.Path('/tmp/v231')
G = 'window.HaltungDebug.Gym'
S = 'window.HaltungDebug.state'
TODAY = 'window.HaltungDebug.E.today()'


async def share(pg, what='plan'):
    return await pg.evaluate(f"{G}.balance({S}, {TODAY}).{what}.share")


async def fresh(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=H, mobile=True, dark=dark)
    await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
    await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector('.plan-card')
    return b, ctx, pg, errs


async def shot(pg, sel, name):
    await pg.locator(sel).first.screenshot(path=str(SHOTS / (name + '.png')))


async def anzeige(pg, name):
    """Zahlen, Balken, Ziel und Tabelle stimmen mit der Rechnung überein."""
    await go(pg, '#/training/trainer', '#coach-focus')
    assert 'Schwerpunkt Haltung und Muskelaufbau, 60 zu 40' in await pg.inner_text('.page-sub')
    rows = pg.locator('#coach-focus .foc-row'); assert await rows.count() == 2
    for i, what in enumerate(['plan', 'done']):
        want = f"{round(await share(pg, what) * 100)} % Haltung"
        assert want in await rows.nth(i).inner_text(), (what, want, await rows.nth(i).inner_text())
        r = await rows.nth(i).evaluate("e => { const f = e.querySelector('.foc-fill').getBoundingClientRect(), h = e.querySelector('.foc-h').getBoundingClientRect(), g = e.querySelector('.foc-goal').getBoundingClientRect(); return [h.width / f.width, (g.left + g.width / 2 - f.left) / f.width]; }")
        assert abs(r[0] - await share(pg, what)) < 0.02 and abs(r[1] - 0.6) < 0.01, ('Balken und Ziel', what, r)
    t = await pg.inner_text('#coach-focus'); assert 'passt' in t and 'treffen das Ziel' in t and 'Ziel 60 %' in t and 'Letzte 4 Wochen, 4 Trainings' in t, t
    await pg.click('#coach-focus .table-view summary'); assert await pg.locator('#coach-focus tbody tr').count() == 2
    await fits(pg, 'Trainer ' + name); await pg.click('#coach-focus .table-view summary')
    first = await pg.eval_on_selector_all('.vol-row .vol-l', 'els => els.slice(0, 5).map(e => e.textContent)')
    assert all('Haltung' in x for x in first), ('Haltungsmuskeln stehen oben', first)
    need = await pg.inner_text('#view'); assert '3× pro Woche: Haltungsroutine oder Dehnen' in need and 'Wie verbessert Training die Haltung?' in need
    assert await pg.locator('.checklist .check.on svg').count() >= 1 and await pg.locator('.checklist .check.on').first.evaluate("e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'"), 'Haken bei erledigten Punkten sichtbar'
    await shot(pg, '#coach-focus', 'schwerpunkt-' + name)


async def vorschlaege(pg):
    """Zuerst die Haltung, dann der Aufbau; Übung in den richtigen Plan, ein Satz mehr, jeweils mit Rückgängig."""
    tips = await pg.eval_on_selector_all('#coach-tips .ctip-t', 'els => els.map(e => e.textContent)')
    i, j = tips.index('Unterer Rücken: wenig Sätze für die Haltung'), tips.index('Brust: wenig Sätze'); assert i < j, tips
    before = (await st(pg))['training']['plans']
    await pg.click('.ctip:has-text("Unterer Rücken") [data-a="coach.accept"]'); await pg.wait_for_timeout(150)
    s = await st(pg); assert s['training']['plans'][0]['items'][-1]['ex'] == 'g_backext_m' and s['training']['exercises']['g_backext_m']['estimate']
    assert 'Rückenstrecker-Maschine zu Ganzkörper A hinzugefügt. Startgewicht prüfen.' in await pg.inner_text('#toast')
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150); assert (await st(pg))['training']['plans'] == before
    await pg.click('.ctip:has-text("Unterer Rücken") [data-a="coach.accept"]'); await pg.wait_for_timeout(150)
    c = pg.locator('.ctip:has-text("Rumpf: wenig Sätze")'); assert 'Pallof Press, ein Satz mehr' in await c.inner_text(), await c.inner_text()
    await c.locator('[data-a="coach.accept"]').click(); await pg.wait_for_timeout(150)
    assert (await st(pg))['training']['exercises']['pallof']['sets'] == 3 and 'ein Satz mehr' in await pg.inner_text('#toast')
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150); assert (await st(pg))['training']['exercises']['pallof']['sets'] == 2


async def schief(pg, name):
    """Ohne Haltungsübungen meldet sich der Trainer; wer annimmt, kommt ins Gleichgewicht."""
    await pg.evaluate(f"(() => {{ const S = {S}, X = S.training.exercises; S.training.plans.forEach(p => {{ if (p.id !== 'home') p.items = p.items.filter(it => !['facepull', 'pallof', 'revfly', 'backext', 'plank', 'g_backext_m'].includes(it.ex)); }}); localStorage.setItem('haltung.v1', JSON.stringify(S)); }})()")
    await pg.reload(); await go(pg, '#/training/trainer', '#coach-focus')
    t = await pg.inner_text('#coach-focus'); assert 'anpassen' in t and 'Die Haltung kommt in deinen Plänen zu kurz' in t and 'unter „Vorschläge“' in t, t
    assert (await pg.inner_text('#coach-tips .ctip-t >> nth=0')) == 'Mehr Haltung im Plan'
    await fits(pg, 'Schiefer Plan ' + name); await shot(pg, '#coach-focus', 'schief-' + name); await shot(pg, '#coach-tips', 'schief-tipps-' + name)
    n = 0
    while await pg.locator('.ctip-focus').count() and n < 12:
        await pg.click('.ctip-focus [data-a="coach.accept"]'); await pg.wait_for_timeout(120); n += 1
    assert 1 <= n < 12 and await share(pg) >= 0.55 and 'passt' in await pg.inner_text('#coach-focus .sec-meta'), (n, await share(pg))


async def editor(pg):
    """Der Anteil steht im Plan-Editor und folgt jeder Änderung; „Zählt für“ an der Übung; eigene Übung nach Muskel."""
    await go(pg, '#/training', '.plan-card'); await pg.click('[data-a="plan.edit"][data-plan="A"]'); await pg.wait_for_selector('.pe-foc')
    a = await pg.inner_text('.pe-foc'); assert 'Haltung in diesem Plan' in a and 'in der ganzen Woche. Ziel sind 60 %.' in a, a
    await pg.click('#dlg [data-a="plan.sets"][data-i="0"][data-v="1"]'); await pg.wait_for_timeout(80); await pg.click('#dlg [data-a="plan.sets"][data-i="0"][data-v="1"]'); await pg.wait_for_timeout(80)
    b = await pg.inner_text('.pe-foc'); assert int(b.split(' ')[0]) < int(a.split(' ')[0]), ('mehr Sätze Beinpresse, weniger Haltung', a, b)
    await fits(pg, 'Editor mit Anteil')
    for _ in range(2):
        await pg.click('#dlg [data-a="plan.sets"][data-i="0"][data-v="-1"]'); await pg.wait_for_timeout(60)
    await pg.click('#dlg .pe-name >> nth=0'); await pg.wait_for_selector('#ex-form'); assert await pg.input_value('#ex-form [name="focus"]') == 'aufbau'
    await fits(pg, 'Übung mit „Zählt für“'); await pg.select_option('#ex-form [name="focus"]', 'beides'); await pg.click('[data-a="ex.save"]'); await pg.wait_for_selector('.pe-foc')
    c = await pg.inner_text('.pe-foc'); assert int(c.split(' ')[0]) > int(a.split(' ')[0]), (a, c)
    x = (await st(pg))['training']['exercises']['legpress']; assert x['focus'] == 'beides' and x['focusSet'] is True
    await close(pg); assert await pg.locator('.plan-card:has([data-plan="A"]) .ex-list li >> nth=0').locator('.focus-beides').count() == 1
    # Nur speichern ändert das Ziel nicht
    await pg.click('[data-a="ex.edit"][data-plan="A"][data-i="1"]'); await pg.wait_for_selector('#ex-form'); await pg.click('[data-a="ex.save"]'); await pg.wait_for_timeout(120)
    assert 'focusSet' not in (await st(pg))['training']['exercises']['cablerow']
    # Eigene Übung ohne Auswahl: Der Muskel entscheidet, der Punkt im Plan zeigt es
    await pg.click('[data-a="plan.add"][data-plan="A"]'); await pg.wait_for_selector('#pick-list'); await pg.click('[data-a="pick.custom"]'); await pg.wait_for_selector('#cu-form')
    assert await pg.input_value('#cu-form [name="focus"]') == ''; await fits(pg, 'Eigene Übung')
    await pg.fill('#cu-form [name="name"]', 'Rückenzug am Fenster'); await pg.select_option('#cu-form [name="group"]', 'Oberer Rücken'); await pg.click('[data-a="custom.save"]'); await pg.wait_for_timeout(150)
    li = pg.locator('.plan-card:has([data-plan="A"]) .ex-list li:has-text("Rückenzug am Fenster")'); assert await li.locator('.focus-haltung').count() == 1


async def zeit(pg):
    """Weniger und mehr Zeit halten das Gleichgewicht; der Text sagt es."""
    assert 'zuerst für die Haltung' in await pg.inner_text('.time-panel')
    for pid in ('A', 'B'):
        whole, *got = await pg.evaluate(f"(() => {{ const S = {S}, G = {G}, p = S.training.plans.find(x => x.id === '{pid}'), it = p.items.map(x => Object.assign({{}}, x, {{ ss: null }})); const sh = L => G.split(S, L.map(x => [x.ex, G.setsOf(S, x)])).share; return [sh(it), ...[30, 45, 60, 90].map(m => sh(G.fit(S, it, m, {{ plan: '{pid}' }}).items))]; }})()")
        assert all(v >= min(whole, 0.55) - 0.001 for v in got), (pid, whole, got)


async def ki(pg):
    """Die KI bekommt den Schwerpunkt; jeder Vorschlag zeigt, was er mit der Haltung macht."""
    # Zurück zu den Plänen vom Anfang (57 % Haltung), damit ein Tausch unter die Grenze fällt
    await pg.evaluate(f"(() => {{ const S = {S}; S.training.plans[0].items = S.training.plans[0].items.filter(it => !it.ex.startsWith('u_') && it.ex !== 'g_backext_m'); S.training.exercises.legpress.focus = 'aufbau'; localStorage.setItem('haltung.v1', JSON.stringify(S)); }})()")
    await pg.reload(); await go(pg, '#/training/trainer', '#coach-ai'); assert abs(await share(pg) - 25 / 44) < 0.001
    await pg.click('[data-a="ai.quick"][data-k="plan"]'); await pg.wait_for_selector('#dlg .ai-pack')
    pack = await pg.input_value('#dlg .ai-pack')
    for w in ('Der Schwerpunkt steht fest', 'Haltung (60 %)', 'Muskelaufbau (40 %)', '"schwerpunkt"', '"ziel":"Haltung"', 'Trifft er meinen Schwerpunkt'):
        assert w in pack, w
    await pg.click('#dlg [data-a="ai.paste"]'); await pg.wait_for_selector('#ai-ans')
    ans = 'Drei Ideen.\n```json\n' + json.dumps({'aenderungen': [{'typ': 'ersetzen', 'plan': 'A', 'alt': 'cablerow', 'neu': 'g_pecdeck', 'grund': 'Mehr Brust.'}, {'typ': 'hinzufuegen', 'plan': 'B', 'neu': 'g_backext_m', 'grund': 'Mehr Kraft im unteren Rücken.'}, {'typ': 'pause', 'uebung': 'legpress', 'sekunden': 150, 'grund': 'Mehr Erholung.'}]}) + '\n```'
    now = round(await share(pg) * 100)
    await pg.fill('#ai-ans', ans); await pg.click('[data-a="ai.pasteDo"]'); await pg.wait_for_selector('.ai-props')
    P = [await pg.locator('.ai-props .ctip').nth(i).inner_text() for i in range(3)]
    assert f'statt {now} %' in P[0] and 'passt nicht zu deinem Schwerpunkt' in P[0] and await pg.locator('.ai-props .foc-warn').count() == 1, P
    assert 'Haltung danach' in P[1] and 'passt nicht' not in P[1] and 'Haltung danach' not in P[2], P
    await fits(pg, 'KI-Vorschläge mit Wirkung')


async def ende(pg):
    """Zusammenfassung: Sätze für Haltung und Aufbau; das Profil nennt beide Ziele."""
    await pg.click('[data-a="coach.profile"]'); await pg.wait_for_selector('#co-form')
    assert await pg.eval_on_selector_all('#co-form [name="goal"] option', 'els => els.map(e => e.textContent)') == ['Haltung und Muskelaufbau', 'Haltung, Muskeln halten']
    await fits(pg, 'Profil'); await close(pg)
    await go(pg, '#/training', '.plan-card'); await pg.click('[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.exb')
    await pg.evaluate(f"{S}.training.active.entries.forEach((e, i) => e.sets.forEach((x, k) => {{ if (i < 4 && k < 2) {{ x.done = true; x.reps = 10; }} }}))")
    await pg.click('#sx-head [data-a="session.finish"]'); await pg.wait_for_selector('.sum-foc')
    want = await pg.evaluate(f"(() => {{ const s = {S}.training.sessions.slice(-1)[0]; return {G}.split({S}, s.entries.map(e => [e.ex, e.sets.length])); }})()")
    t = await pg.inner_text('.sum-foc'); f = lambda v: str(round(v, 1)).replace('.0', '').replace('.', ',')
    assert t == f"{f(want['h'])} {'Satz' if want['h'] == 1 else 'Sätze'} für die Haltung, {f(want['a'])} für den Aufbau.", (t, want)
    await fits(pg, 'Zusammenfassung'); await close(pg)


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b, ctx, pg, errs = await fresh(p)
        await anzeige(pg, 'hell'); await vorschlaege(pg); await editor(pg); await zeit(pg); await ki(pg); await ende(pg); await schief(pg, 'hell')
        await go(pg, '#/einstellungen', '[data-a="about.tap"]')
        about = await pg.inner_text('[data-a="about.tap"]'); assert 'Version 2.31' in about and 'richtet alles auf Haltung und Muskelaufbau aus' in about, about
        assert not errs, errs
        await b.close()
        b, ctx, pg, errs = await fresh(p, dark=True)
        await anzeige(pg, 'dunkel'); await schief(pg, 'dunkel'); assert not errs, errs
        await b.close()
        # Laptop: Anzeige über beiden Spalten, nichts läuft über
        b, ctx, pg, errs = await setup(p, w=1440, h=900)
        await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card'); await pg.evaluate(PREP); await pg.reload(); await go(pg, '#/training/trainer', '#coach-focus')
        assert await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"); await pg.screenshot(path=str(SHOTS / 'laptop.png')); assert not errs, errs
        await b.close()
    print('v231: alles grün')

if __name__ == "__main__":
    asyncio.run(main())
