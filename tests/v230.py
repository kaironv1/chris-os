"""Version 2.30. Training bei 360 px: Zeit für heute kürzt oder verlängert den Plan, ohne ihn zu ändern; fixierter Kopf mit
Fortschritt, jede Kachel beginnt nach einem Sprung genau an seiner Linie; nach jedem Satz ein Vorschlag für den nächsten
aus der angegebenen Reserve (auch in der Pausenleiste, ohne 15-Sekunden-Knöpfe), eigenes Gewicht rechnet um; fertige
Übungen und Aufwärmen auf und zu, auch nach dem Neuladen; keine Supersätze, außer eingeschaltet; besetztes Gerät später
machen oder tauschen, neue Geräte dazu und in einen Plan; Pläne bearbeiten, anlegen, kopieren, löschen; Training ohne
Plan; Muskelzonen in der Zusammenfassung. Hell und dunkel, ohne Konsolenfehler."""
import asyncio, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, pick_plan, URL
from v225 import OVER

W, H = 360, 780
SHOTS = pathlib.Path('/tmp/v230')

# Erfundener Verlauf: je zwei Trainings mit Plan A und B, Reserve je Satz
PREP = """(() => { const S = window.HaltungDebug.state, E = window.HaltungDebug.E, t = E.today();
  S.training.active = null; S.coach.restAsked = true; delete S.coach.time; delete S.coach.warmShut; delete S.coach.tuneKeep;
  const A = S.training.plans.find(p => p.id === 'A'), B = S.training.plans.find(p => p.id === 'B');
  const mk = (it, r) => { const ex = S.training.exercises[it.ex], time = ex.type === 'time'; return { ex: it.ex, rir: r, sets: [0, 1, 2].slice(0, ex.sets).map(i => Object.assign({ kg: time ? 0 : ex.start, reps: time ? 30 : ex.repMin + 2 - i, done: true }, time ? { res: 10 } : { rir: r })) }; };
  S.training.sessions = [[12, 'A', 2], [9, 'B', 2], [6, 'A', 1], [4, 'B', 1]].map(([d, p, r]) => ({ id: 'old' + d, date: E.addDays(t, -d), plan: p, name: p === 'A' ? A.name : B.name, minutes: 58, secs: 3480, end: Date.now() - d * 864e5, entries: (p === 'A' ? A : B).items.map(it => mk(it, r)) }));
  localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""


async def st(pg):
    return await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")


async def fits(pg, what):
    o = await pg.evaluate(OVER, W)
    assert o['sw'] <= W + 1 and not o['bad'] and not o['tight'], (what, o)


async def shot(pg, name):
    await pg.screenshot(path=str(SHOTS / (name + '.png')))


async def go(pg, h, sel, wait=150):
    await pg.evaluate(f"location.hash = '{h}'"); await pg.wait_for_selector(sel); await pg.wait_for_timeout(wait)


async def gap(pg, ei):
    """Abstand zwischen Unterkante des Kopfes und Oberkante der Kachel."""
    return await pg.evaluate(f"document.getElementById('ex-{ei}').getBoundingClientRect().top - document.getElementById('sx-head').getBoundingClientRect().bottom")


async def settle(pg):
    y = None
    for _ in range(40):
        await pg.wait_for_timeout(100)
        n = await pg.evaluate('window.scrollY')
        if n == y:
            return
        y = n


async def close(pg):
    await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); await pg.wait_for_timeout(120)


async def fresh(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=H, mobile=True, dark=dark)
    await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
    await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector('.plan-card')
    return b, ctx, pg, errs


async def zeit(pg):
    """Zeit für heute: Karte, Dosis, Start; der Plan bleibt, wie er ist."""
    before = (await st(pg))['training']['plans']
    await pick_plan(pg, 'A'); card = pg.locator('.plan-card[data-plan="A"]'); mins = lambda t: int(re.search(r'heute (\d+) Minuten', t).group(1))
    assert 'etwa' in await card.locator('.plan-time').inner_text() and await card.locator('.off-today').count() == 0
    n0 = await card.locator('.ex-list li').count()
    await pg.click('.time-chips [data-a="time.set"][data-v="45"]'); await pg.wait_for_timeout(120)
    t = await card.locator('.plan-time').inner_text(); assert 30 <= mins(t) <= 45 and 'Fällt weg' in await card.locator('.plan-diff').inner_text(), t
    off = await card.locator('.off-today').count(); assert off >= 1 and 'heute nicht' in await card.locator('.off-today').first.inner_text()
    await fits(pg, 'Plan mit 45 Minuten'); await shot(pg, 'plan45')
    # Eigene Minuten, dann mehr Zeit: zusätzliche Sätze
    await pg.fill('.time-chips [data-c="time.own"]', '25'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(120)
    t25 = await card.locator('.plan-time').inner_text(); assert mins(t25) <= 25, t25
    await pg.click('.time-chips [data-a="time.set"][data-v="90"]'); await pg.wait_for_timeout(120)
    assert 'Mehr Sätze' in await card.locator('.plan-diff').inner_text() and await card.locator('.off-today').count() == 0
    await pg.click('.time-chips [data-a="time.set"][data-v="45"]'); await pg.wait_for_timeout(120)
    await pg.click('[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.exb')
    s = await st(pg); a = s['training']['active']
    assert a['limit'] == 45 and len(a['entries']) == n0 - off, (len(a['entries']), n0, off)
    assert s['training']['plans'] == before, 'Plan unverändert'
    assert all(not e['ss'] for e in a['entries']), 'keine Supersätze'
    # Nur für heute: mit altem Datum gilt wieder der Plan
    await pg.evaluate("(() => { const S = window.HaltungDebug.state; S.training.active = null; S.coach.time.d = '2020-01-01'; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
    await pg.reload(); await go(pg, '#/training', '.plan-card')
    assert await pg.get_attribute('.time-chips [data-v="0"]', 'aria-pressed') == 'true'


async def kopf(pg):
    """Fixierter Kopf und Kacheln an der Linie."""
    await pick_plan(pg, 'B'); await pg.click('[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.exb')
    n = await pg.locator('.exb').count(); assert n >= 8 and await pg.locator('#sx-head .sx-chip').count() == n
    await fits(pg, 'Training'); await shot(pg, 'training')
    for y in (0, 400, 1500, 99999):
        await pg.evaluate(f'window.scrollTo(0, {y})'); await pg.wait_for_timeout(60)
        r = await pg.evaluate("(() => { const h = document.getElementById('sx-head').getBoundingClientRect(), t = document.querySelector('.sx-track').getBoundingClientRect(); return [h.top, h.bottom, t.top, t.bottom]; })()")
        assert abs(r[0]) < 1 and r[1] <= 137 and 0 < r[2] < r[3] <= r[1], (y, r)
    for ei in [3, 0, n - 1, 5]:
        await pg.click(f'[data-a="ex.goto"][data-e="{ei}"]'); await settle(pg)
        g = await gap(pg, ei); assert abs(g) <= 1, ('Kachel an der Linie', ei, g)
    w = await pg.evaluate("(() => { const h = document.getElementById('sx-head').getBoundingClientRect(), c = document.getElementById('ex-5').getBoundingClientRect(); return [h.left - c.left, h.right - c.right]; })()")
    assert abs(w[0]) < 1 and abs(w[1]) < 1, ('gleich breit wie die Linie', w)


async def aufwaermen(pg):
    """Einmal zugeklappt bleibt das Aufwärmen zu: nach einem Satz, nach dem Neuladen, im nächsten Training."""
    assert await pg.locator('.warm-box .checklist').count() == 1
    await pg.click('.warm-box [data-a="warm"] >> nth=0'); await pg.wait_for_timeout(80)
    assert await pg.locator('.warm-box .checklist').count() == 1 and re.search(r'1 von \d', await pg.inner_text('.warm-box'))
    await pg.click('[data-a="warm.fold"]'); await pg.wait_for_timeout(80)
    assert await pg.locator('.warm-box .checklist').count() == 0
    await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(120)
    assert await pg.locator('.warm-box .checklist').count() == 0, 'bleibt zu nach einem Satz'
    await pg.reload(); await pg.wait_for_selector('.exb')
    assert await pg.locator('.warm-box .checklist').count() == 0, 'bleibt zu nach dem Neuladen'
    await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(120)


async def saetze(pg):
    """Vorschlag für den nächsten Satz nach der Reserve, eigenes Gewicht, Pausenleiste."""
    ex = "window.HaltungDebug.state.training.active.entries[0]"
    kg = await pg.evaluate(f"{ex}.sets[0].kg")
    box = await pg.inner_text('#nx-0'); assert box.startswith('Satz 1') and 'Letztes Mal' in box, box
    await pg.fill('#ex-0 [data-i="set.reps"][data-s="0"]', '10')
    await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(150)
    assert await pg.locator('#nx-0.ask').count() == 1 and 'Tipp deine Reserve an' in await pg.inner_text('#nx-0')
    want = {}
    for v in (0, 1, 2, 3, 4):
        await pg.click(f'#ex-0 [data-a="ex.rir"][data-s="0"][data-v="{v}"]'); await pg.wait_for_timeout(120)
        want[v] = await pg.evaluate("(() => { const n = window.HaltungDebug.Gym.nextSet(window.HaltungDebug.state, window.HaltungDebug.state.training.active, 0); return [n.kg, n.reps]; })()")
        ph = await pg.get_attribute('#ex-0 [data-i="set.reps"][data-s="1"]', 'placeholder')
        val = await pg.input_value('#ex-0 [data-i="set.kg"][data-s="1"]')
        assert int(ph) == want[v][1] and float(val) == want[v][0], (v, ph, val, want[v])
        t = await pg.inner_text('#nx-0'); assert t.startswith('Satz 2') and f'× {want[v][1]}' in t, t
        assert f'× {want[v][1]}' in await pg.inner_text('#rest .rest-next'), 'Pausenleiste zeigt den nächsten Satz'
    r = [want[v][1] for v in (0, 1, 2, 3)]
    assert r == sorted(r) and r[0] < 10 <= r[2] and r[3] > 10, ('mehr Reserve, mehr Wiederholungen', want)
    assert want[4][0] > kg, ('zu leicht heißt schwerer', want)
    assert await pg.locator('#rest button').count() == 1 and '15 s' not in await pg.inner_text('#rest')
    await fits(pg, 'Vorschlag'); await shot(pg, 'vorschlag')
    # Eigenes Gewicht: Vorschlag rechnet um, das Feld behält den Fokus, die Sätze danach ziehen mit
    await pg.click('#ex-0 [data-a="ex.rir"][data-s="0"][data-v="2"]'); await pg.wait_for_timeout(100)
    await pg.fill('#ex-0 [data-i="set.kg"][data-s="1"]', str(kg + 10)); await pg.wait_for_timeout(80)
    t = await pg.inner_text('#nx-0'); assert 'umgerechnet' in t, t
    less = int(await pg.get_attribute('#ex-0 [data-i="set.reps"][data-s="1"]', 'placeholder')); assert less < want[2][1], less
    assert await pg.evaluate("document.activeElement.dataset.i") == 'set.kg'
    assert float(await pg.input_value('#ex-0 [data-i="set.kg"][data-s="2"]')) == kg + 10
    # Abhaken ohne Eingabe übernimmt den Vorschlag
    await pg.click('#ex-0 [data-a="set.done"][data-s="1"]'); await pg.wait_for_timeout(150)
    s1 = await pg.evaluate(f"{ex}.sets[1]"); assert s1['reps'] == less and s1['kg'] == kg + 10, s1
    # Zwicken: leichter
    await pg.click('#ex-0 [data-a="ex.pain"]'); await pg.wait_for_timeout(120)
    assert float(await pg.input_value('#ex-0 [data-i="set.kg"][data-s="2"]')) < kg + 10 and 'Es zwickt' in await pg.inner_text('#nx-0')
    await pg.click('#ex-0 [data-a="ex.pain"]'); await pg.wait_for_timeout(100)


async def klappen(pg):
    """Fertige Übung klappt zu, die nächste beginnt an der Linie; auf und zu, so oft man will, auch nach dem Neuladen."""
    await pg.click('#ex-0 [data-a="set.done"][data-s="2"]'); await pg.wait_for_timeout(120)
    assert await pg.locator('#ex-0.folded').count() == 0
    await pg.click('#ex-0 [data-a="ex.rir"][data-s="2"][data-v="1"]'); await settle(pg)
    assert await pg.locator('#ex-0.folded').count() == 1
    g = await gap(pg, 1); assert abs(g) <= 1, ('nächste Übung an der Linie', g)
    await shot(pg, 'naechste')
    for _ in range(3):
        await pg.click('#ex-0 [data-a="ex.unfold"]'); await settle(pg)
        assert await pg.locator('#ex-0.folded').count() == 0 and await pg.locator('#ex-0 [data-a="set.done"]').count() == 3
        g = await gap(pg, 0); assert abs(g) <= 1, ('aufgeklappt an der Linie', g)
        await pg.click('#ex-0 [data-a="ex.close"]'); await pg.wait_for_timeout(120)
        assert await pg.locator('#ex-0.folded').count() == 1
    await pg.click('#ex-0 [data-a="ex.unfold"]'); await pg.wait_for_timeout(120)
    await pg.reload(); await pg.wait_for_selector('.exb'); assert await pg.locator('#ex-0.folded').count() == 0, 'offen nach dem Neuladen'
    await pg.click('#ex-0 [data-a="ex.close"]'); await pg.wait_for_timeout(100)
    # Auch eine offene Übung lässt sich zuklappen
    await pg.click('#ex-4 [data-a="ex.close"]'); await pg.wait_for_timeout(100)
    assert await pg.locator('#ex-4.folded.open-sets').count() == 1 and '0 von' in await pg.inner_text('#ex-4')
    await pg.click('#ex-4 [data-a="ex.unfold"]'); await pg.wait_for_timeout(100)


async def geraete(pg):
    """Besetzt: später machen; tauschen behält gemachte Sätze; neues Gerät dazu und in den Plan."""
    ids = "window.HaltungDebug.state.training.active.entries.map(e => e.ex)"
    a0 = await pg.evaluate(ids)
    await pg.click('#ex-1 [data-a="gear.open"]'); await pg.wait_for_selector('.gear-later'); await fits(pg, 'Gerät wechseln'); await shot(pg, 'geraet')
    await pg.click('[data-a="gear.later"]'); await settle(pg)
    a1 = await pg.evaluate(ids); assert a1[1] == a0[2] and a1[2] == a0[1] and sorted(a1) == sorted(a0), (a0, a1)
    g = await gap(pg, 1); assert abs(g) <= 1, g
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(120); assert await pg.evaluate(ids) == a0
    # Tausch mitten in der Übung: der gemachte Satz bleibt beim alten Gerät
    await pg.click('#ex-1 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(120)
    await pg.click('#ex-1 [data-a="gear.open"]'); await pg.wait_for_selector('#dlg [data-a="gear.all"]'); await pg.click('[data-a="gear.all"]'); await pg.wait_for_selector('#pick-list')
    await fits(pg, 'Auswahl im Training'); await shot(pg, 'auswahl')
    await pg.click('#dlg [data-a="pick.kind"][data-v="maschine"]'); await pg.wait_for_timeout(80)
    subs = await pg.eval_on_selector_all('#pick-list .pick-sub', 'els => els.map(e => e.textContent)')
    assert len(subs) >= 6 and all(x.startswith('Maschine') and 'Oberer Rücken' in x for x in subs), subs[:3]
    await pg.fill('#pick-q', 'high row'); await pg.wait_for_timeout(80)
    await pg.click('#pick-list [data-a="pick.do"]'); await pg.wait_for_timeout(200)
    e = await pg.evaluate("window.HaltungDebug.state.training.active.entries.slice(1, 3)")
    assert e[0]['ex'] == a0[1] and len(e[0]['sets']) == 1 and e[1]['ex'] == 'g_highrow_pl' and len(e[1]['sets']) == 2 and e[1]['orig'] == a0[1], e
    assert await pg.locator('#ex-1.folded').count() == 1 and 'heute statt' in await pg.inner_text('#ex-2')
    await fits(pg, 'Getauschtes Gerät')
    # In den Plan: statt der alten Übung
    await pg.click('#ex-2 [data-a="keep.open"]'); await pg.wait_for_selector('[data-a="keep.do"]'); await fits(pg, 'In einen Plan')
    await pg.click('[data-a="keep.do"][data-plan="B"] >> nth=0'); await pg.wait_for_timeout(150)
    items = [x['ex'] for x in (await st(pg))['training']['plans'][1]['items']]; assert 'g_highrow_pl' in items and a0[1] not in items, items
    assert await pg.locator('#ex-2 [data-a="keep.open"]').count() == 0
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(120)
    assert a0[1] in [x['ex'] for x in (await st(pg))['training']['plans'][1]['items']]
    # Ganz anderes Gerät ans Ende
    n = await pg.locator('.exb').count()
    await pg.click('[data-a="gear.add"]'); await pg.wait_for_selector('#pick-list'); await pg.fill('#pick-q', 'landmine'); await pg.wait_for_timeout(80)
    await pg.click('#pick-list [data-a="pick.do"] >> nth=0'); await settle(pg)
    assert await pg.locator('.exb').count() == n + 1 and abs(await gap(pg, n)) <= 1
    await pg.click(f'#ex-{n} [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(120)
    await pg.fill(f'#ex-{n} [data-i="set.kg"][data-s="1"]', '12.5'); await pg.wait_for_timeout(50)


async def ende(pg):
    """Zusammenfassung mit Muskelzonen, neu ausprobierten Geräten; versehentlich beendet geht es weiter."""
    await pg.click('#sx-head [data-a="session.finish"]'); await pg.wait_for_selector('.sum-head')
    assert await pg.locator('#dlg .sum-rec svg.mus-fig').count() == 2
    heavy = await pg.evaluate("[...document.querySelectorAll('#dlg .mus path')].filter(p => p.getAttribute('fill') === 'var(--rec2)').length"); assert heavy > 0
    t = await pg.inner_text('#dlg'); assert 'Deine Muskeln nach dem Training' in t and 'Stark belastet:' in t and 'Neu ausprobiert' in t and 'Landmine' in t, t
    await fits(pg, 'Zusammenfassung'); await shot(pg, 'zusammenfassung')
    await pg.locator('#dlg .mus[data-m="gesaess"] path').first.click(); await pg.wait_for_timeout(120)
    assert 'Gesäß: stark belastet' in await pg.inner_text('#toast') and await pg.locator('#dlg #toast').count() == 1, 'Hinweis liegt im Dialog'
    n = len((await st(pg))['training']['sessions'])
    await pg.click('[data-a="session.resume"]'); await pg.wait_for_selector('.exb')
    s = await st(pg); assert s['training']['active'] and len(s['training']['sessions']) == n - 1 and await pg.locator('#toast').evaluate("t => t.parentElement === document.body")
    await pg.click('.sx-end [data-a="session.finish"]'); await pg.wait_for_selector('.sum-head')
    s = await st(pg); assert not s['training']['active'] and len(s['training']['sessions']) == n
    last = s['training']['sessions'][-1]; assert all(set(x) <= {'kg', 'reps', 'done', 'rir', 'res', 'hr'} for e in last['entries'] for x in e['sets']), last
    await close(pg)
    # Aus dem Verlauf: ein altes Training zeigt die Zonen von damals, ohne „frisch heute Abend“
    await go(pg, '#/training/verlauf', '[data-a="summary.open"]'); await pg.click('[data-a="summary.open"][data-id="old6"]'); await pg.wait_for_selector('.sum-rec')
    assert 'Stark belastet' in await pg.inner_text('.sum-rec') and 'Frisch spätestens' not in await pg.inner_text('.sum-rec') and await pg.locator('[data-a="session.resume"]').count() == 0
    await close(pg)
    # Das Aufwärmen war zugeklappt: im nächsten Training startet es zu
    await go(pg, '#/training', '.plan-card'); await pick_plan(pg, 'A'); await pg.click('[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.exb')
    assert await pg.locator('.warm-box .checklist').count() == 0
    await pg.click('[data-a="warm.fold"]'); await pg.wait_for_timeout(80); assert await pg.locator('.warm-box .checklist').count() == 1
    await pg.click('.sx-end [data-a="session.discard"]'); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_selector('.plan-card')


async def plaene(pg):
    """Pläne bearbeiten: Name, Sätze, Reihenfolge, herausnehmen, dazu, Supersätze, Kopie, neu, löschen, Wechsel."""
    P = "window.HaltungDebug.state.training.plans"
    await pick_plan(pg, 'A'); await pg.click('[data-a="plan.edit"][data-plan="A"]'); await pg.wait_for_selector('.pe-list'); await fits(pg, 'Plan bearbeiten'); await shot(pg, 'editor')
    await pg.fill('#dlg [data-c="plan.name"]', 'Ganzkörper Montag'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(80)
    ids = await pg.evaluate(f"{P}[0].items.map(i => i.ex)")
    s0 = await pg.evaluate(f"window.HaltungDebug.state.training.exercises['{ids[0]}'].sets")
    await pg.click('#dlg [data-a="plan.sets"][data-i="0"][data-v="1"]'); await pg.wait_for_timeout(80)
    assert await pg.evaluate(f"window.HaltungDebug.Gym.setsOf(window.HaltungDebug.state, {P}[0].items[0])") == s0 + 1
    await pg.click('#dlg [data-a="plan.move"][data-i="0"][data-v="1"]'); await pg.wait_for_timeout(80)
    assert (await pg.evaluate(f"{P}[0].items.map(i => i.ex)"))[:2] == [ids[1], ids[0]]
    await pg.click('#dlg [data-a="plan.drop"][data-i="2"]'); await pg.wait_for_timeout(80)
    assert ids[2] not in await pg.evaluate(f"{P}[0].items.map(i => i.ex)")
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(100)
    assert (await pg.evaluate(f"{P}[0].items.map(i => i.ex)"))[2] == ids[2] and await pg.locator('#dlg .pe-row').count() == len(ids), 'Rückgängig im Dialog'
    # Übung dazu und Übung anpassen führen in den Editor zurück
    await pg.click('#dlg [data-a="plan.add"]'); await pg.wait_for_selector('#pick-list'); await pg.fill('#pick-q', 'gürtel'); await pg.wait_for_timeout(80)
    await pg.click('#pick-list [data-a="pick.do"]'); await pg.wait_for_timeout(120)
    assert await pg.locator('#dlg .pe-row').count() == len(ids) + 1 and 'Belt Squat' in await pg.inner_text('.pe-list')
    await pg.click(f'#dlg .pe-name >> nth={len(ids)}'); await pg.wait_for_selector('#ex-form'); await pg.fill('#ex-form [name="start"]', '50'); await pg.click('[data-a="ex.save"]'); await pg.wait_for_timeout(120)
    assert await pg.locator('#dlg .pe-row').count() == len(ids) + 1 and (await st(pg))['training']['exercises']['g_beltsquat']['start'] == 50
    # Supersätze einschalten: Plan zeigt sie wieder, aus ist die Vorgabe
    assert not await pg.is_checked('#dlg [data-c="plan.ss"]')
    await pg.check('#dlg [data-c="plan.ss"]'); await close(pg); assert await pg.locator('.plan-card .tag.denim:has-text("Supersatz")').count() >= 2
    await pg.click('[data-a="plan.edit"][data-plan="A"]'); await pg.uncheck('#dlg [data-c="plan.ss"]'); await pg.wait_for_timeout(80)
    # Kopie: eigene Satzzahlen, nicht im Wechsel
    await pg.click('#dlg [data-a="plan.copy"]'); await pg.wait_for_timeout(120)
    cid = await pg.get_attribute('#dlg [data-pe]', 'data-pe'); assert cid == 'C', cid
    await pg.click('#dlg [data-a="plan.sets"][data-i="0"][data-v="-1"]'); await pg.wait_for_timeout(80)
    a, c = await pg.evaluate(f"[{P}[0], {P}.find(p => p.id === 'C')].map(p => window.HaltungDebug.Gym.setsOf(window.HaltungDebug.state, p.items[0]))"); assert c == a - 1, (a, c)
    assert await pg.evaluate("window.HaltungDebug.E.rotation(window.HaltungDebug.state).map(p => p.id).join()") == 'A,B'
    await pg.check('#dlg [data-c="plan.turn"]'); await pg.wait_for_timeout(80)
    assert await pg.evaluate("window.HaltungDebug.E.rotation(window.HaltungDebug.state).map(p => p.id).join()") == 'A,B,C'
    await pg.click('#dlg [data-a="plan.delete"]'); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_timeout(120)
    assert await pg.evaluate(f"{P}.map(p => p.id).join()") == 'A,B' and await pg.locator('#dlg[open]').count() == 0
    # Neuer Plan: gleiche Muskeln, andere Geräte
    if not await pg.locator('[data-a="plan.new"]').count(): await pg.click('.hero-acts [data-k="pick"]')
    await pg.click('[data-a="plan.new"]'); await pg.wait_for_selector('#np-form'); await fits(pg, 'Neuer Plan')
    await pg.select_option('#np-form [name="from"]', 'alt:B'); await pg.click('[data-a="plan.create"]'); await pg.wait_for_selector('.pe-list')
    new, old = await pg.evaluate(f"[{P}[2].items.map(i => i.ex), [...{P}[0].items, ...{P}[1].items].map(i => i.ex)]")
    assert len(new) >= 6 and not set(new) & set(old), (new, old)
    await fits(pg, 'Plan mit anderen Geräten'); await close(pg)
    await fits(pg, 'Drei Pläne zur Wahl')
    assert await pg.locator('.plan-card').count() == 1 and await pg.locator('.plan-pick [data-a="plan.pick"]').count() == 2


async def ohne_plan(pg):
    """Training ohne Plan: leer starten, Gerät wählen, eigene Übung anlegen, als Plan speichern."""
    if not await pg.locator('[data-a="free.start"]').count(): await pg.click('.hero-acts [data-k="pick"]')
    await pg.click('[data-a="free.start"]'); await pg.wait_for_selector('.sx-add'); await fits(pg, 'Leeres Training')
    assert 'Wähl dein erstes Gerät' in await pg.inner_text('#view') and 'Noch kein Gerät gewählt' in await pg.inner_text('#sx-head')
    await pg.click('[data-a="gear.add"]'); await pg.wait_for_selector('#pick-list'); await pg.click('[data-a="pick.custom"]'); await pg.wait_for_selector('#cu-form')
    await pg.fill('#cu-form [name="name"]', 'Neues Gerät am Fenster'); await pg.click('[data-a="custom.save"]'); await pg.wait_for_selector('#ex-0')
    await pg.fill('#ex-0 [data-i="set.kg"][data-s="0"]', '20'); await pg.fill('#ex-0 [data-i="set.reps"][data-s="0"]', '12'); await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(100)
    await pg.click('#ex-0 [data-a="ex.rir"][data-v="2"]'); await pg.wait_for_timeout(100)
    await pg.click('#ex-0 [data-a="set.done"][data-s="1"]'); await pg.wait_for_timeout(100)
    await pg.click('#sx-head [data-a="session.finish"]'); await pg.wait_for_selector('.sum-head')
    await pg.click('[data-a="free.keep"]'); await pg.wait_for_selector('.pe-list'); assert 'Neues Gerät am Fenster' in await pg.inner_text('.pe-list')
    await pg.fill('#dlg [data-c="plan.name"]', 'Fensterplan'); await pg.keyboard.press('Tab'); await close(pg)
    s = await st(pg); p = s['training']['plans'][-1]; assert p['name'] == 'Fensterplan' and p.get('extra') and len(p['items']) == 1, p


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        b, ctx, pg, errs = await fresh(p)
        await zeit(pg); await kopf(pg); await aufwaermen(pg); await saetze(pg); await klappen(pg); await geraete(pg); await ende(pg); await plaene(pg); await ohne_plan(pg)
        await go(pg, '#/einstellungen', '[data-a="about.tap"]')
        about = await pg.inner_text('[data-a="about.tap"]'); assert 'Zuletzt neu: ' in about, about
        assert not errs, errs
        await b.close()
        # Dunkel: Darstellung und Platz
        b, ctx, pg, errs = await fresh(p, dark=True)
        await pick_plan(pg, 'A'); await pg.click('.time-chips [data-a="time.set"][data-v="60"]'); await pg.wait_for_timeout(100); await shot(pg, 'plan-dunkel')
        await pg.click('[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.exb')
        await pg.click('[data-a="ex.goto"][data-e="0"]'); await settle(pg)
        await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.click('#ex-0 [data-a="ex.rir"][data-v="4"]'); await pg.wait_for_timeout(200)
        await fits(pg, 'Training, dunkel'); await shot(pg, 'training-dunkel')
        await pg.click('#sx-head [data-a="session.finish"]'); await pg.wait_for_selector('.sum-rec'); await shot(pg, 'zusammenfassung-dunkel')
        assert not errs, errs
        await b.close()
    print('v230: alles grün')

if __name__ == "__main__":
    asyncio.run(main())
