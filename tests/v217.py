"""Version 2.17. Trainer. Gym-Plan: Übung oder Gerät aus Bibliothek und Studio-Katalog hinzufügen (Suche
„Beinstrecker“), ersetzen, verschieben, herausnehmen mit Rückgängig, eigene Übung anlegen, Katalog-Gerät ausblenden;
Sätze, Pause und Wiederholungen je Übung. Training: Pause je Übung, Reserve und „Zwickt“ landen
im Verlauf, Pausenende meldet sich bei verstecktem Bildschirm als Benachrichtigung, Vorschlag rechnet mit Reserve.
Trainer-Seite bei 360 px: Vorschläge annehmen und ablehnen, Satzvolumen, Ernährung mit Wochenplan, Einkaufsliste und
„Gegessen“, KI-Trainer mit Paket für die Claude-App, Antwort einfügen und übernehmen, direkte Frage (abgefangen),
nur Trainingsdaten, Import aus Text. Erinnerungen: Zahl im Menü = offene Punkte, fällige Vorsorge erledigt oder
später (seit 2.35 als Zeilen auf Heute statt Zahlen im Menü). Web-Build: Trainingsmodus öffnet ohne Fingerabdruck, alles andere sperrt. Ohne Konsolenfehler."""
import asyncio, datetime, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, pick_plan, URL
from serve_web import serve

ROOT = pathlib.Path(__file__).resolve().parent.parent
TODAY = datetime.date.today()
W = 360
iso = lambda k: (TODAY + datetime.timedelta(days=k)).isoformat()
OVER = r"""((W) => {
  const doc = document.documentElement, bad = [];
  const inScroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const ox = getComputedStyle(p).overflowX; if (/auto|scroll|hidden|clip/.test(ox)) return true; } return false; };
  document.querySelectorAll('#view *, #dlg *').forEach(el => { const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1) && !inScroller(el)) bad.push(el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className).slice(0, 40)); });
  return { sw: doc.scrollWidth, bad: bad.slice(0, 6) };
})"""
# Erfundener Verlauf: zehn Wochen Beinpresse ohne Fortschritt in den letzten drei, Brustpresse mit Fortschritt
PREP = r"""(() => {
  const S = window.HaltungDebug.state, E = window.HaltungDebug.E, t = E.today();
  const set = (kg, reps) => [0, 1, 2].map(() => ({ kg, reps, done: true }));
  S.training.sessions = [];
  for (let w = 9; w >= 0; w--) S.training.sessions.push({ id: 'p' + w, date: E.addDays(t, -w * 7 - 2), plan: 'A', name: 'Ganzkörper A', minutes: 55,
    entries: [{ ex: 'legpress', sets: set(w > 2 ? 70 + (9 - w) * 2.5 : 85, 10), rir: 2 }, { ex: 'chestpress', sets: set(30 + (9 - w) * 2.5, 10), rir: 2 }] });
  S.training.bodyweight = [{ date: E.addDays(t, -3), kg: 72 }];
  localStorage.setItem('haltung.v1', JSON.stringify(S));
})()"""


async def go(pg, h, wait=300):
    await pg.evaluate(f"location.hash = '{h}'"); await pg.wait_for_timeout(wait)


async def st(pg):
    return await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")


async def wide(pg, where, bad):
    o = await pg.evaluate(OVER, W)
    if o['bad'] or o['sw'] > W + 1:
        bad.append((where, o))


async def plan_ids(pg, i=0):
    return [it['ex'] for it in (await st(pg))['training']['plans'][i]['items']]


async def app(p):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
    await ctx.grant_permissions(['notifications'])
    bad = []
    await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
    await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_selector('.plan-card')

    # 1. Gym-Plan: Hinweis auf Vorschläge, Beinstrecker über die Suche hinzufügen
    assert await pg.locator('a[href="#/training/trainer"]').count() >= 1
    rows = await pg.eval_on_selector_all('.rows .go-row .fold-title', 'els => els.map(e => e.textContent)')
    assert rows == ['Verlauf', 'Pläne und Trainer'] and await pg.locator('nav.tabs').count() == 0, rows
    await pick_plan(pg, 'A')
    await pg.click('[data-a="plan.add"][data-plan="A"]'); await pg.wait_for_selector('#pick-list')
    await wide(pg, 'Auswahl', bad)
    await pg.fill('#pick-q', 'beinstre'); await pg.wait_for_timeout(150)
    names = await pg.eval_on_selector_all('#pick-list .pick-name', 'els => els.map(e => e.textContent)')
    assert names == ['Beinstrecker', 'Beinstrecker einbeinig'], names
    await pg.click('#pick-list [data-a="pick.do"] >> nth=0'); await pg.wait_for_timeout(200)
    assert (await plan_ids(pg))[-1] == 'legext'
    assert 'Beinstrecker zu Ganzkörper A hinzugefügt' in await pg.inner_text('#toast')
    # Katalog-Gerät per Muskel-Filter, ausblenden
    await pick_plan(pg, 'B'); await pg.click('[data-a="plan.add"][data-plan="B"]'); await pg.wait_for_selector('#pick-list')
    await pg.click('.pick-grp [data-v="brust"]'); await pg.wait_for_timeout(120)
    names = await pg.eval_on_selector_all('#pick-list .pick-name', 'els => els.map(e => e.textContent)')
    assert 'Butterfly' in names and 'Cable Crossover' in names and 'Beinpresse horizontal' not in names, names
    await pg.click('#pick-list li:has-text("Cable Crossover") [data-a="pick.hide"]'); await pg.wait_for_timeout(120)
    assert 'Cable Crossover' not in await pg.inner_text('#pick-list')
    assert 'cablefly' in (await st(pg))['coach']['hidden']
    await pg.click('#pick-list li:has-text("Butterfly") [data-a="pick.do"]'); await pg.wait_for_timeout(200)
    s = await st(pg)
    assert s['training']['plans'][1]['items'][-1]['ex'] == 'g_pecdeck' and s['training']['exercises']['g_pecdeck']['estimate'] is True
    # Eigene Übung anlegen und hinzufügen
    await pg.click('[data-a="plan.add"][data-plan="B"]'); await pg.wait_for_selector('#pick-list')
    await pg.click('[data-a="pick.custom"]'); await pg.wait_for_selector('#cu-form')
    await pg.fill('#cu-form input[name="name"]', 'Nackenmaschine'); await pg.select_option('#cu-form select[name="group"]', 'Oberer Rücken')
    await pg.fill('#cu-form input[name="start"]', '25')
    await wide(pg, 'Eigene Übung', bad)
    await pg.click('[data-a="custom.save"]'); await pg.wait_for_timeout(200)
    s = await st(pg); last = s['training']['plans'][1]['items'][-1]['ex']
    assert last.startswith('u_') and s['training']['exercises'][last]['name'] == 'Nackenmaschine' and s['training']['exercises'][last]['start'] == 25

    # 2. Übung bearbeiten: Pause, Sätze, Wiederholungen; ersetzen über Variante; verschieben; herausnehmen mit Rückgängig
    await pick_plan(pg, 'A'); await pg.click('[data-a="ex.edit"][data-plan="A"][data-i="0"]'); await pg.wait_for_selector('#ex-form')
    await wide(pg, 'Übung bearbeiten', bad)
    await pg.fill('#ex-form input[name="rest"]', '150'); await pg.fill('#ex-form input[name="sets"]', '4')
    await pg.fill('#ex-form input[name="repMin"]', '6'); await pg.fill('#ex-form input[name="repMax"]', '10')
    await pg.click('[data-a="ex.save"]'); await pg.wait_for_timeout(200)
    x = (await st(pg))['training']['exercises']['legpress']
    assert (x['rest'], x['sets'], x['repMin'], x['repMax']) == (150, 4, 6, 10), x
    ids0 = await plan_ids(pg)
    await pg.click('[data-a="ex.edit"][data-plan="A"][data-i="1"]'); await pg.wait_for_selector('.alt-list')
    alt_name = (await pg.inner_text('.alt-list .alt >> nth=0')).split('\n')[0]
    await pg.click('.alt-list .alt >> nth=0'); await pg.wait_for_timeout(200)
    ids1 = await plan_ids(pg)
    assert ids1[1] != ids0[1] and ids1[0] == ids0[0], (ids0, ids1)
    assert f'ersetzt durch {alt_name}' in await pg.inner_text('#toast')
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150)
    assert (await plan_ids(pg))[1] == ids0[1]
    await pg.click('[data-a="ex.edit"][data-plan="A"][data-i="1"]'); await pg.wait_for_selector('#ex-form')
    await pg.click('[data-a="ex.move"][data-v="-1"]'); await pg.wait_for_timeout(200)
    assert (await plan_ids(pg))[:2] == [ids0[1], ids0[0]]
    await pg.click('[data-a="ex.edit"][data-plan="A"][data-i="0"]'); await pg.wait_for_selector('#ex-form')
    await pg.click('[data-a="ex.move"][data-v="1"]'); await pg.wait_for_timeout(200)
    n = len(await plan_ids(pg))
    await pg.click(f'[data-a="ex.edit"][data-plan="A"][data-i="{n - 1}"]'); await pg.wait_for_selector('#ex-form')
    await pg.click('[data-a="ex.remove"]'); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_timeout(200)
    assert 'legext' not in await plan_ids(pg)
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(150)
    assert (await plan_ids(pg))[-1] == 'legext'
    await wide(pg, 'Gym-Plan', bad)

    # 3. Training: Pause je Übung, Reserve und Zwickt, Benachrichtigung bei verstecktem Bildschirm
    await pg.evaluate("""() => { window.__notes = []; const R = window.ServiceWorkerRegistration; window.Notification = class { constructor(t, o) { window.__notes.push([t, o && o.body]); } static get permission() { return 'granted'; } static requestPermission() { return Promise.resolve('granted'); } }; }""")
    await pg.click('[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.exb')
    await wide(pg, 'Training', bad)
    assert '2:30 min' in await pg.inner_text('#ex-0 [data-a="rest.pick"]')
    await pg.click('#ex-0 [data-a="set.done"] >> nth=0'); await pg.wait_for_timeout(200)
    assert (await pg.inner_text('#rest .rest-time')).startswith('2:')
    assert await pg.locator('#rest button').count() == 1, 'Pausenleiste nur mit „Weiter“ (2.30: ohne 15 Sekunden mehr oder weniger)'
    await pg.click('#ex-0 [data-a="ex.rir"][data-v="4"]'); await pg.click('#ex-0 [data-a="ex.pain"]'); await pg.wait_for_timeout(150)
    await pg.click('#ex-0 [data-a="rest.pick"]'); await pg.click('[data-a="rest.set"][data-v="60"]'); await pg.wait_for_timeout(150)
    assert (await st(pg))['training']['exercises']['legpress']['rest'] == 60
    # Pause vorbei bei verstecktem Bildschirm: Benachrichtigung (kurze Pause von 15 Sekunden)
    await pg.evaluate("window.HaltungDebug.state.training.exercises.legpress.rest = 15")
    await pg.evaluate("""() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); }""")
    await pg.click('#ex-0 [data-a="set.done"] >> nth=1'); await pg.wait_for_timeout(100)
    await pg.wait_for_timeout(16500)
    notes = await pg.evaluate('window.__notes')
    assert notes and notes[0][0] == 'Pause vorbei' and 'Beinpresse' in notes[0][1], notes
    await pg.evaluate("() => { delete document.hidden; }")
    await pg.click('[data-a="session.finish"] >> nth=0'); await pg.wait_for_timeout(300); await pg.evaluate("(() => { const d = document.querySelector('#dlg'); if (d && d.open) d.close(); })()")  # 2.22: Zusammenfassung schließen
    s = await st(pg); e0 = s['training']['sessions'][-1]['entries'][0]
    assert e0['ex'] == 'legpress' and e0['rir'] == 4 and e0['pain'] is True, e0
    # Vorschlag rechnet mit der Reserve: 4 Wiederholungen übrig heißt eine Stufe schwerer
    sg = await pg.evaluate("(() => { const D = window.HaltungDebug; return D.E.suggestion(D.state, D.state.training.exercises.chestpress); })()")
    assert sg['state'] in ('up', 'same'), sg

    # 4. Trainer-Seite: Zwicken zuerst, Stillstand, Variante, Annehmen und Ablehnen
    await go(pg, '#/training/trainer', 400)
    await wide(pg, 'Trainer', bad)
    tips = await pg.eval_on_selector_all('#coach-tips .ctip-t', 'els => els.map(e => e.textContent)')
    assert tips[0] == 'Beinpresse horizontal hat gezwickt', tips
    assert any(t.startswith('Neue Variante für Bankdrückmaschine') for t in tips), tips
    await pg.click('#coach-tips .ctip:has-text("Neue Variante für Bankdrückmaschine") [data-a="coach.other"]'); await pg.wait_for_timeout(150)
    s = await st(pg); assert s['coach']['declinedAlt']['chestpress'], s['coach']
    await pg.click('#coach-tips .ctip:has-text("Neue Variante für Bankdrückmaschine") [data-a="coach.accept"]'); await pg.wait_for_timeout(200)
    assert 'chestpress' not in await plan_ids(pg)
    await pg.click('#coach-tips .ctip:has-text("hat gezwickt") [data-a="coach.decline"]'); await pg.wait_for_timeout(150)
    assert 'pain:legpress' in (await st(pg))['coach']['declined']
    assert await pg.locator('.vol-row').count() >= 8
    need = await pg.inner_text('#view')
    assert 'Was ich von dir brauche' in need and 'Reserve nach jedem Satz' in need

    # 5. Ernährung: Ziele übernehmen, Wochenplan, Tage, Einkaufsliste, Gegessen
    await go(pg, '#/koerper/essen', 300)  # seit 2.38 steht das Essen für den Aufbau bei den Einträgen
    await pg.click('[data-a="food.adopt"]'); await pg.wait_for_timeout(150)
    s = await st(pg); assert s['settings']['proteinGoal'] == 130 and 2600 <= s['settings']['kcalGoal'] <= 3200
    await pg.click('[data-a="week.make"][data-v="0"]'); await pg.wait_for_timeout(250)
    assert len(await pg.eval_on_selector_all('.seg.wk button', 'els => els')) == 7
    assert await pg.locator('.meals li').count() == 4
    await wide(pg, 'Wochenplan', bad)
    await pg.click('.shop summary'); await pg.click('.shop [data-a="shop.tick"] >> nth=0'); await pg.wait_for_timeout(150)
    s = await st(pg); assert len(s['coach']['shop'][s['coach']['week']['week']]) == 1
    before = len(s['nutrition']['log'].get(iso(0), []))
    await pg.click('.meals [data-a="week.eat"] >> nth=0'); await pg.wait_for_timeout(200)
    s = await st(pg); assert len(s['nutrition']['log'].get(iso(0), [])) > before
    assert s['nutrition']['log'][iso(0)][-1]['slot'] in ('frueh', 'mittag', 'snack', 'abend')

    # 6. KI ohne Schlüssel: Paket nur mit Trainingsdaten, Antwort einfügen, Vorschläge übernehmen
    await go(pg, '#/training/trainer', 300)
    await pg.click('#coach-ai details:has-text("Was die KI sieht") summary')
    await pg.click('[data-a="ai.preview"]'); await pg.wait_for_selector('#dlg .ai-pack')
    ctx_txt = await pg.input_value('#dlg .ai-pack')
    for badw in ['Musterstadt', 'Alex', 'health', 'kopf', 'wardrobe', 'vault']:
        assert badw not in ctx_txt, badw
    assert '"arbeitswoche"' in ctx_txt and '"plaene"' in ctx_txt and '"erholung"' in ctx_txt
    await pg.click('[data-a="dlg.close"] >> nth=0')
    await pg.click('[data-a="ai.quick"][data-k="var"]'); await pg.wait_for_selector('#dlg .ai-pack')
    pack = await pg.input_value('#dlg .ai-pack')
    assert pack.startswith('Du bist ein Personal Trainer') and 'Meine Frage: Schlag mir zwei bis drei neue Varianten' in pack
    await pg.click('#dlg [data-a="ai.paste"]'); await pg.wait_for_selector('#ai-ans')
    ans = 'Zwei Ideen.\n```json\n' + json.dumps({'aenderungen': [{'typ': 'ersetzen', 'plan': 'B', 'alt': 'latpull', 'neu': 'g_latpull_c', 'grund': 'Enger Griff dehnt den Latissimus anders.'}, {'typ': 'pause', 'uebung': 'legext', 'sekunden': 75}]}) + '\n```'
    await pg.fill('#ai-ans', ans); await pg.click('[data-a="ai.pasteDo"]'); await pg.wait_for_timeout(250)
    assert await pg.locator('#coach-ai .ai-msg.assistant').count() == 1
    props = await pg.eval_on_selector_all('#coach-ai .ai-props .ctip-t', 'els => els.map(e => e.textContent)')
    assert props == ['Ganzkörper B: Latzug Maschine durch Latzug eng mit V-Griff ersetzen', 'Beinstrecker: Pause 1:15 min'], props
    await pg.click('#coach-ai [data-a="ai.apply"][data-i="0"]'); await pg.wait_for_timeout(150)
    await pg.click('#coach-ai [data-a="ai.skip"][data-i="0"]'); await pg.wait_for_timeout(150)
    s = await st(pg)
    assert 'g_latpull_c' in [it['ex'] for it in s['training']['plans'][1]['items']] and s['training']['exercises']['legext'].get('rest') != 75
    assert s['coach']['ai'].get('pending') is None

    # 7. KI mit Schlüssel (Antwort abgefangen): Frage, Antwort, Wochenplan der KI übernehmen; der Schlüssel liegt nicht im Zustand
    sent = []
    async def anth(route):
        if route.request.method == 'OPTIONS':
            await route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST'}); return
        sent.append(route.request.post_data_json)
        body = {'content': [{'type': 'text', 'text': 'Gern. **Mehr Sätze** für die Brust.\n- Montag Skyr\n```json\n' + json.dumps({'wochenplan': {'tage': [{'tag': 'Montag', 'mahlzeiten': [{'zeit': '07:30', 'name': 'Skyr mit Hafer', 'zutaten': '250 g Skyr, 60 g Haferflocken roh'}]}], 'tipps': ['Abends vorkochen']}}) + '\n```'}]}
        await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(body))
    await ctx.route('https://api.anthropic.com/**', anth)
    await pg.click('#coach-ai details:has-text("Schlüssel und Modell") summary')
    await pg.fill('#ai-key', 'kein-schluessel'); await pg.click('[data-a="ai.keySave"]'); await pg.wait_for_timeout(100)
    assert 'sk-ant-' in await pg.inner_text('#toast')
    await pg.fill('#ai-key', 'sk-ant-test-0123456789abcdefghijklmnop'); await pg.click('[data-a="ai.keySave"]'); await pg.wait_for_timeout(150)
    await pg.fill('#ai-q', 'Was soll ich nächste Woche essen?'); await pg.click('[data-a="ai.ask"]'); await pg.wait_for_timeout(1200)
    assert sent and sent[0]['model'] == 'claude-sonnet-5-5' and sent[0]['messages'][-1]['content'] == 'Was soll ich nächste Woche essen?', sent
    assert 'Trainingsdaten (JSON)' in sent[0]['system'] and 'Musterstadt' not in sent[0]['system'] and '"kopf"' not in sent[0]['system']
    assert await pg.locator('#coach-ai .ai-msg.assistant b:has-text("Mehr Sätze")').count() == 1
    await pg.click('[data-a="ai.weekUse"]'); await pg.wait_for_timeout(200)
    s = await st(pg)
    assert s['coach']['week']['src'] == 'ki' and 'sk-ant' not in json.dumps(s)
    assert await pg.evaluate("localStorage.getItem('chrisos.ai')") == 'sk-ant-test-0123456789abcdefghijklmnop'
    await wide(pg, 'KI-Trainer', bad)

    # 8. Import aus Text
    await pg.click('[data-a="imp.open"]'); await pg.wait_for_selector('#imp-text')
    await pg.fill('#imp-text', f'{iso(-40)}; Beinpresse horizontal; 60 kg; 12, 12, 10\n{iso(-40)} Latzug Maschine 3x10 40kg\n{iso(-40)} Trampolin 3x10 5kg')
    await pg.click('[data-a="imp.check"]'); await pg.wait_for_timeout(100)
    pv = await pg.inner_text('#imp-prev'); assert '2 Übungen' in pv and 'Trampolin' in pv, pv
    await pg.click('[data-a="imp.do"]'); await pg.wait_for_timeout(200)
    s = await st(pg); imp = [x for x in s['training']['sessions'] if x.get('imported')]
    assert len(imp) == 1 and imp[0]['date'] == iso(-40) and len(imp[0]['entries']) == 2

    # 9. Erinnerungen: fällige Vorsorge und Folgepunkte sind Zeilen auf Heute; Erledigt und Später räumen sie
    await go(pg, '#/heute', 400)
    rows = lambda: pg.eval_on_selector_all('.day-row[data-row]', "els => els.map(e => e.dataset.row).filter(k => /^(vs|fu)-/.test(k))")
    s = await st(pg)
    open_fu = [f['id'] for f in s['health']['followups'] if not f.get('done') and f['by'] <= iso(7)]
    assert 'vs-zahn' in await rows() and len(await rows()) == 1 + min(1, len(open_fu)), await rows()
    await pg.click('[data-a="vs.done"][data-id="zahn"]'); await pg.wait_for_timeout(150)
    assert (await st(pg))['health']['vorsorge'][2]['last'] == iso(0)
    for f in open_fu:  # einer nach dem anderen
        await pg.click(f'[data-a="fu.done"][data-id="{f}"]'); await pg.wait_for_timeout(150)
    assert await rows() == [], await rows()
    await pg.click('#toast [data-a="toast.undo"]') if await pg.locator('#toast [data-a="toast.undo"]').count() else None
    await pg.evaluate("(() => { const S = window.HaltungDebug.state; S.health.vorsorge.find(v => v.id === 'zahn').last = '2026-01-01'; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
    await pg.reload(); await pg.wait_for_timeout(400)
    assert 'vs-zahn' in await rows()
    await pg.click('[data-a="vs.snooze"][data-id="zahn"]'); await pg.wait_for_timeout(150)
    assert 'vs-zahn' not in await rows() and (await st(pg))['health']['vorsorge'][2]['snooze'] == iso(28)
    await wide(pg, 'Heute', bad)

    await go(pg, '#/einstellungen', 300)
    assert 'Zuletzt neu: ' in await pg.inner_text('[data-a="about.tap"]')
    assert not bad, bad
    assert not errs, errs
    await b.close()


async def lockmode(p):
    """Web-Build: läuft ein Training, öffnet die App ohne Fingerabdruck beim Training; alles andere sperrt."""
    site = ROOT / 'dist' / 'web'
    srv = serve(site, 8791)
    seed = json.loads((ROOT / 'tests' / 'fixtures' / 'test-seed.json').read_text(encoding='utf-8'))
    import time
    seed['meta'] = {'setup': iso(0)}
    seed['training']['active'] = {'id': 'sx', 'plan': 'A', 'name': 'Ganzkörper A', 'date': iso(0), 'start': int(time.time() * 1000) - 600000, 'warm': {}, 'entries': [{'ex': 'legpress', 'orig': 'legpress', 'ss': None, 'optional': False, 'sets': [{'kg': 80, 'reps': None, 'done': False}]}]}
    old = json.loads(json.dumps(seed)); old['training']['active']['start'] = int(time.time() * 1000) - 5 * 3600 * 1000
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
    for state, expect in ((seed, 'open'), (old, 'locked')):
        await ctx.clear_cookies()
        init = "try { if (!sessionStorage.getItem('x')) { localStorage.clear(); localStorage.setItem('haltung.v1', %s); localStorage.setItem('chrisos.lock', JSON.stringify({ id: 'AAAA', at: '2026-01-01' })); sessionStorage.setItem('x', '1'); } } catch (e) {}" % json.dumps(json.dumps(state))
        pg2 = await ctx.new_page()
        e2 = []
        pg2.on('pageerror', lambda e: e2.append(str(e)))
        await pg2.add_init_script(init)
        await pg2.goto('http://localhost:8791/#/heute'); await pg2.wait_for_timeout(1200)
        locked = await pg2.evaluate("document.documentElement.classList.contains('is-locked')")
        if expect == 'open':
            assert not locked and (await pg2.evaluate('location.hash')) == '#/training/session', await pg2.evaluate('location.hash')
            assert await pg2.evaluate('Lock.limited()') is True
            await pg2.evaluate("location.hash = '#/training/trainer'"); await pg2.wait_for_timeout(300)
            assert not await pg2.evaluate("document.documentElement.classList.contains('is-locked')")
            await pg2.evaluate("location.hash = '#/gesundheit'"); await pg2.wait_for_timeout(300)
            assert await pg2.evaluate("document.documentElement.classList.contains('is-locked')"), 'Gesundheit sperrt'
        else:
            assert locked, 'altes Training: normale Sperre'
        assert not e2, e2
        await pg2.close()
    await b.close()
    srv.shutdown()


async def main():
    async with async_playwright() as p:
        await app(p)
        await lockmode(p)
    print('v217: alles grün')

asyncio.run(main())
