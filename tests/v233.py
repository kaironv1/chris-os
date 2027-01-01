"""Version 2.33. Beweglichkeits-Check und Aufwärmen bei 360 px (K84, Etappe 2). Der Check fragt sieben Stellen mit je drei
Bildern ab, sagt sie an, lässt sich unterbrechen, zurückblättern und überspringen, lässt aus, was wehtut, und wählt danach nur
die Schwerpunkte; eine eigene Wahl bleibt. Die Abendkarte fragt danach, „Später“ gilt zwei Wochen. Nach sechs Wochen zeigt der
nächste Check, was sich geändert hat. Das Aufwärmen passt zu den Übungen des Tages, läuft mit Figur und Timer, im Gym stumm,
und hakt im Training ab, was gemacht wurde; bei wenig Zeit drei Minuten; davor steht bei der ersten großen Übung ein leichter
Satz. Der Trainer schlägt für eine enge Stelle Kraft über die volle Länge vor. Rückblick und Minuten je Zone zeigen Check und
Verspannung. Web-Build: Aufwärmen im Training öffnet ohne Fingerabdruck, der Check nicht. Hell, dunkel und am Laptop, ohne
Konsolenfehler."""
import asyncio, datetime, json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, pick_plan
from serve_web import serve
from v232 import D, H, W, at, change, clock, fits, fresh, go, run, said, st
import v232

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/v233'); v232.SHOTS = SHOTS
shot = v232.shot
CLEAR = "S.health.exps = []; S.training.routineLog = []; S.training.sessions = []"


DEHN = '[data-row="stretch"]'  # die Zeile „Dehnen“ auf Heute, bis 2.34 eine Karte


async def tap(pg, sel, wait=50):
    await pg.click(sel); await pg.wait_for_timeout(wait)


async def answer(pg, vals):
    """Antworten der Reihe nach antippen, None überspringt."""
    for v in vals:
        await tap(pg, '[data-a="chk.skip"]' if v is None else f'[data-a="chk.set"][data-v="{v}"]', 25)


async def karte(p):
    """Die Abendkarte fragt nach dem Check; „Später“ gilt zwei Wochen, auch rückgängig; nicht bei Schonung."""
    b, pg, errs = await fresh(p, at(21), prep=CLEAR)
    t = await pg.inner_text('.mob-ask'); assert 'Wo bist du wirklich eng?' in t and 'Check, 4 Minuten' in t, t; await fits(pg, 'Karte mit Frage'); await pg.locator(DEHN).screenshot(path=str(SHOTS / 'karte.png'))
    await tap(pg, '.mob-ask [data-a="chk.later"]'); assert await pg.locator('.mob-ask').count() == 0 and await pg.locator(DEHN).count() == 1 and 'In zwei Wochen' in await pg.inner_text('#toast')
    await tap(pg, '#toast [data-a="toast.undo"]'); assert await pg.locator('.mob-ask').count() == 1; await tap(pg, '.mob-ask [data-a="chk.later"]')
    for tag, da in ((12, 0), (13, 1)):
        await pg.clock.set_system_time(at(21, 0, 30) if tag == 0 else at(21, 0, 30).replace(year=2027, month=1, day=tag)); await pg.evaluate(f'{D}.render()'); assert await pg.locator(DEHN).count() == 1 and await pg.locator('.mob-ask').count() == da, tag
    await change(pg, "S.health.days[t] = { sym: { fieber: 2, glieder: 2, husten: 2 } }"); assert await pg.locator('.mob-ask').count() == 0, 'bei Schonung keine Frage'
    await change(pg, 'delete S.health.days[t]'); await tap(pg, '.mob-ask a'); await pg.wait_for_selector('.chk-intro')
    assert not errs, errs; await b.close()


async def check(p, dark):
    """Einmal ganz durch: Bilder, Seiten, Ansage, zurück, unterbrechen, Ergebnis, Schwerpunkte, Anzeige überall."""
    b, pg, errs = await fresh(p, at(20), dark=dark, hash='#/training/zuhause', prep=CLEAR); tag = '-dunkel' if dark else ''
    assert 'Genauer wird es mit dem Beweglichkeits-Check.' in await pg.inner_text('#mob-zones') and 'Sieben kurze Tests' in await pg.inner_text('#mob-check')
    await tap(pg, '#mob-check [data-a="chk.open"]'); await pg.wait_for_selector('.chk-intro'); assert await pg.locator('.chk-strip li').count() == 7 and await pg.evaluate('window.__wake.on') == 0; await fits(pg, 'Einführung'); await shot(pg, 'einfuehrung' + tag, True)
    await tap(pg, '[data-a="chk.start"]'); assert await pg.evaluate('window.__wake.on') == 1, 'Bildschirm bleibt an'
    assert await pg.inner_text('.mob-top .num') == 'Test 1 von 7' and await pg.inner_text('.pl-name') == 'Arme an die Wand' and await pg.inner_text('.mob-side') == 'Wand' and await pg.is_disabled('[data-a="chk.back"]')
    L = await said(pg); assert len(L) == 1 and L[0].startswith('Arme an die Wand. Rücken an die Wand.') and L[0].endswith('Was berührt die Wand?'), L
    a = await pg.inner_html('.mob-stage svg'); await pg.clock.run_for(1600); assert a != await pg.inner_html('.mob-stage svg'), 'die Figur zeigt die Bewegung'
    names, seen = [], set()
    # Jede Frage: drei verschiedene Bilder, Text ohne Überlauf; danach „frei“ antippen, bis zur zweiten Seite der Wade
    for i in range(3):
        pics = await pg.eval_on_selector_all('.chk-a svg', 'L => L.map(e => e.innerHTML)'); assert len(set(pics)) == 3, (i, 'drei Bilder'); names.append(await pg.inner_text('.pl-name')); seen.add(pics[0])
        await fits(pg, f'Test {i}'); await answer(pg, [0 if i else 1])
    assert names == ['Arme an die Wand', 'Knie zur Wand', 'Knie zur Wand'] and len(seen) == 3, 'zweite Seite gespiegelt'
    L = await said(pg); assert L[0].startswith('Knie zur Wand. Linker Fuß vorn.') and L[1] == 'Andere Seite. Rechter Fuß vorn.' and L[2].startswith('Zum Boden greifen.'), L
    # Zurück zeigt die alte Antwort, ändern geht; Seite neu laden und später weiter: alles noch da
    await tap(pg, '[data-a="chk.back"]'); assert await pg.inner_text('.mob-side') == 'Rechter Fuß vorn' and await pg.get_attribute('.chk-a [data-v="0"]', 'aria-pressed') == 'true'; await answer(pg, [1])
    await pg.reload(); await pg.wait_for_selector('.chk-a'); assert await pg.inner_text('.pl-name') == 'Zum Boden greifen'; await said(pg)
    await tap(pg, '[data-a="chk.pause"]'); await pg.wait_for_selector('#mob-check'); t = await pg.inner_text('#mob-check'); assert 'Angefangen: 2 von 7 Tests.' in t and 'Weitermachen' in t and await pg.evaluate('window.__wake.on') == 0, t; await fits(pg, 'angefangen')
    await tap(pg, '[data-a="chk.drop"]'); assert 'Angefangen' not in await pg.inner_text('#mob-check'); await tap(pg, '#toast [data-a="toast.undo"]'); await tap(pg, '#mob-check a.btn'); await pg.wait_for_selector('.chk-a')
    # Ansage aus und wieder an, gilt auch fürs Dehnen
    await tap(pg, '[data-a="mob.voice"]'); assert (await st(pg, '.mob.prefs'))['voice'] is False; await said(pg); await answer(pg, [0]); assert not await said(pg); await tap(pg, '[data-a="mob.voice"]'); assert (await said(pg))[0].startswith('Im Sitzen drehen. Nach links drehen.')
    rest = [2, 1, 0, 1, 1, 2, 1, 0]
    for i, v in enumerate(rest):
        await fits(pg, f'Test später {i}'); names.append(await pg.inner_text('.pl-name'))
        if i in (0, 4, 6):
            await pg.clock.run_for(1500); await shot(pg, f'test-{i}{tag}')
        await answer(pg, [v])
    assert list(dict.fromkeys(names[3:])) == ['Im Sitzen drehen', 'Über die Schulter schauen', 'Knöchel aufs Knie', 'Ein Knie zur Brust']
    await pg.wait_for_selector('.chk-res'); assert await said(pg) and await pg.evaluate('window.__wake.on') == 0
    c = (await st(pg, '.mob')); assert c['checks'] == [{'date': '2026-12-30', 'a': {'brust': [1], 'wade': [0, 1], 'beinrueck': [0], 'bws': [2, 1], 'nacken': [0, 1], 'gesaess': [1, 2], 'hueft': [1, 0]}}] and c['draft'] is None, c
    assert c['focus'] == {'zones': ['bws', 'hueft'], 'from': '2026-12-30', 'own': False}, c['focus']
    t = await pg.inner_text('.chk-res'); assert 'links eng' in t and 'Brustwirbelsäule und Hüftbeuger' in t and 'bis zum 10.2.' in t and 'nicht geprüft' in t and '..' not in t and '%' not in t and 'Punkte' not in t, t
    await fits(pg, 'Ergebnis'); await shot(pg, 'ergebnis' + tag, True)
    # Danach überall: Kasten, Zonen mit Tabelle, Schwerpunkte, Abendkarte mit Begründung und ohne Frage
    await tap(pg, '[data-a="chk.done"]'); await pg.wait_for_selector('#mob-check'); t = await pg.inner_text('#mob-check'); assert 'Eng: Brustwirbelsäule links und Gesäß rechts.' in t and 'Frei: Beinrückseite.' in t and await pg.inner_text('[data-fold="mob-check"] .fold-state') == 'zuletzt 30.12.' and 'Der nächste lohnt sich ab dem 10.2.' in t, t
    t = await pg.inner_text('#mob-zones'); assert 'Beim Check links eng, rechts etwas eng' in t and 'Beim Check deine engsten Stellen, die dein Krafttraining noch nicht versorgt.' in t, t
    await tap(pg, '#mob-zones .table-view summary'); assert await pg.locator('#mob-zones thead th').all_inner_texts() == ['Zone', 'Links', 'Rechts', 'Kraftsätze', 'Check'] and 'eng' in await pg.inner_text('#mob-zones tbody tr >> nth=0'); await fits(pg, 'Zonen mit Check'); await pg.locator('#mob-zones').screenshot(path=str(SHOTS / f'zonen{tag}.png'))
    await tap(pg, '[data-a="mob.focus"]'); assert 'Beim Check links eng, rechts etwas eng' in await pg.inner_text('.zn-pick'); await fits(pg, 'Schwerpunkte mit Check'); await pg.keyboard.press('Escape')
    await go(pg, '#/heute', DEHN); t = await pg.inner_text(DEHN); assert 'Brustwirbelsäule und Hüftbeuger' in t and 'Beim Check am 30.12. waren beide nicht ganz frei, und dein Krafttraining bringt sie kaum in die Länge.' in t and 'Wo bist du' not in t, t; await fits(pg, 'Karte nach dem Check'); await shot(pg, 'heute' + tag)
    # „Ergebnis ansehen“ zeigt es wieder; Weggehen schließt es; „Jetzt dehnen“ startet
    await go(pg, '#/training/zuhause', '#mob-check'); await tap(pg, '[data-a="chk.show"]'); await pg.wait_for_selector('.chk-res'); await go(pg, '#/heute', DEHN); await go(pg, '#/training/check', '.chk-intro'); assert await pg.locator('[data-a="chk.show"]').count() == 1
    await tap(pg, '[data-a="chk.show"]'); await tap(pg, '.chk-res [data-a="mob.quick"]'); await pg.wait_for_selector('.pl-time'); assert (await st(pg, '.mob.active'))['zones'][:2] in (['bws', 'hueft'], ['hueft', 'bws'])
    assert not errs, errs; await b.close()


async def schmerz(p):
    """Was heute wehtut, wird nicht getestet; „Tut weh“ beendet den Test und sperrt die Stelle für heute; Überspringen lässt aus."""
    b, pg, errs = await fresh(p, at(20), hash='#/training/check', prep=CLEAR + "; S.health.days[t] = { sym: { 'bm:knie_l': 2 } }")
    t = await pg.inner_text('.chk-intro'); assert 'Wade, Gesäß und Hüftbeuger bleiben heute aus, weil dir etwas wehtut.' in t and await pg.locator('.chk-strip li.off').count() == 3, t; await fits(pg, 'Einführung mit Schmerz')
    await change(pg, 'delete S.health.days[t]'); await tap(pg, '[data-a="chk.start"]'); await answer(pg, [0, 1])
    assert await pg.inner_text('.mob-side') == 'Rechter Fuß vorn'; await tap(pg, '[data-a="chk.ouch"]'); assert 'Wade bleibt für heute raus.' in await pg.inner_text('#toast') and await pg.inner_text('.pl-name') == 'Zum Boden greifen' and await pg.inner_text('.mob-top .num') == 'Test 2 von 6'
    d = await st(pg, '.mob'); assert d['out'] == {'wade': '2026-12-30'} and 'wade' not in d['draft']['a'], d
    await answer(pg, [None]); assert await pg.inner_text('.pl-name') == 'Im Sitzen drehen'; await answer(pg, [None]); assert await pg.inner_text('.pl-name') == 'Über die Schulter schauen', 'links überspringen lässt den ganzen Test aus'
    await answer(pg, [1, None]); assert await pg.inner_text('.pl-name') == 'Knöchel aufs Knie'; await answer(pg, [None, None]); await pg.wait_for_selector('.chk-res')
    c = await st(pg, '.mob.checks'); assert c == [{'date': '2026-12-30', 'a': {'brust': [0], 'nacken': [1, None]}}], c; t = await pg.inner_text('.chk-res'); assert t.count('nicht getestet') == 5 and 'links etwas eng' in t, t; await fits(pg, 'Ergebnis mit Lücken'); await shot(pg, 'luecken', True)
    # Am selben Tag noch einmal ergänzt; ohne jede Antwort kein Ergebnis
    await go(pg, '#/training/check', '.page'); await tap(pg, '[data-a="chk.done"]') if await pg.query_selector('[data-a="chk.done"]') else None; await go(pg, '#/training/zuhause', '#mob-check'); await tap(pg, '#mob-check [data-a="chk.open"]'); await tap(pg, '[data-a="chk.start"]'); n = await pg.inner_text('.mob-top .num'); assert n == 'Test 1 von 6', n
    await answer(pg, [None] * 6); await pg.wait_for_selector('#mob-check'); assert 'Ohne Antwort' in await pg.inner_text('#toast') and await st(pg, '.mob.checks') == c
    assert not errs, errs; await b.close()


async def wieder(p):
    """Nach sechs Wochen: die Karte fragt wieder, das Ergebnis zeigt ganze Stufen als Veränderung; die eigene Wahl bleibt."""
    prep = CLEAR + "; S.mob.checks = [{ date: E.addDays(t, -42), a: { hueft: [2, 2], bws: [1, 1], brust: [0], nacken: [0, 0] } }]; S.mob.focus = { zones: ['nacken', 'wade'], from: E.addDays(t, -20), own: true }"
    b, pg, errs = await fresh(p, at(21), prep=prep); assert 'Sechs Wochen seit dem Check' in await pg.inner_text('.mob-ask'); await fits(pg, 'Karte nach sechs Wochen')
    await go(pg, '#/training/zuhause', '#mob-check'); assert 'Neuer Check, 4 Minuten' in await pg.inner_text('#mob-check'); await tap(pg, '#mob-check [data-a="chk.open"]'); await tap(pg, '[data-a="chk.start"]')
    await answer(pg, [1, None, None, 1, 2, 0, 0, None, 1, 2]); await pg.wait_for_selector('.chk-res'); t = await pg.inner_text('.chk-res')
    assert 'Eine Stufe besser als beim letzten Mal.' in t and 'links vorher eng' in t and 'rechts vorher etwas eng' in t and 'vorher frei' in t, t; await fits(pg, 'Ergebnis mit Veränderung'); await shot(pg, 'veraenderung', True)
    assert 'Selbst gewählt: Nacken und Wade' in t and 'Nach dem Check wären es' in t and (await st(pg, '.mob.focus'))['zones'] == ['nacken', 'wade'], t
    await tap(pg, '[data-a="chk.take"]'); f = await st(pg, '.mob.focus'); assert f['own'] is False and f['zones'] == ['hueft', 'bws'], f; assert 'Selbst gewählt' not in await pg.inner_text('.chk-res')
    await tap(pg, '[data-a="chk.done"]'); await pg.wait_for_selector('#mob-check'); assert 'Besser als davor: Hüftbeuger links etwas eng statt eng.' in await pg.inner_text('#mob-check')
    assert not errs, errs; await b.close()


async def aufwaermen(p, dark):
    """Passend zum Plan, mit Figur und Timer, im Gym stumm; zurück im Training ist abgehakt, was gemacht wurde; der leichte Satz."""
    b, pg, errs = await fresh(p, at(17), dark=dark, hash='#/training', prep=CLEAR); tag = '-dunkel' if dark else ''
    L = []
    for k in ('B', 'A'):  # jeder Plan bekommt sein eigenes Aufwärmen
        await pick_plan(pg, k); await tap(pg, f'[data-a="session.start"][data-plan="{k}"]'); await pg.wait_for_selector('.warm-box'); L.append((await pg.inner_text('.warm-list')).replace('\u00ad', '')); await change(pg, 'S.training.active = null'); await go(pg, '#/training', '.plan-card')
    assert L[0] != L[1], 'jeder Plan sein eigenes'
    await tap(pg, '[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.warm-box'); a = await st(pg, '.training.active'); n = len(a['wu']); assert 4 <= n <= 7 and a['wuFor'] and await pg.locator('.warm-list li').count() == n
    t = await pg.inner_text('.warm-box'); assert '4 Minuten' in t and 'Passend zu heute: ' in t and 'Kniebeuge ohne Gewicht' in t, t; await fits(pg, 'Aufwärmen im Training'); await shot(pg, 'training' + tag)
    # Bild antippen zeigt die Bewegung, ohne „Nur diese“
    await tap(pg, '.warm-pic >> nth=0'); await pg.wait_for_selector('#dlg [data-pose]'); assert await pg.locator('#dlg [data-a="mob.one"]').count() == 0; await fits(pg, 'Bild'); await pg.keyboard.press('Escape')
    # Von Hand abhaken, dann mit Timer: nur das Offene
    await tap(pg, '.warm-list .check >> nth=0'); await tap(pg, '[data-a="warm.go"]'); await pg.wait_for_selector('.pl-time'); m = await st(pg, '.mob.active'); assert m['art'] == 'warm' and [i['wi'] for i in m['items']] == list(range(1, n)); assert await pg.get_attribute('[data-a="mob.voice"]', 'aria-pressed') == 'false'
    await run(pg, 14); assert await pg.inner_text('[data-pl-word]') == 'Langsam wiederholen' and not await said(pg) and await pg.locator('[data-a="pl.log"]').count() == 0; await fits(pg, 'Aufwärmen mit Timer'); await shot(pg, 'timer' + tag)
    # Weggehen und fortsetzen; beenden hakt nur ab, was lief
    await go(pg, '#/training/session', '.warm-box'); assert 'Aufwärmen fortsetzen' in await pg.inner_text('.warm-box') and await pg.locator(DEHN).count() == 0; await tap(pg, '.warm-box a.btn'); await pg.wait_for_selector('.pl-time'); await tap(pg, '.pl-main'); await run(pg, 20); await tap(pg, '[data-a="pl.stop"]'); await pg.wait_for_selector('.warm-box')
    a = await st(pg, '.training.active'); assert a['warm'] == {'0': 1, '1': 1} and await st(pg, '.mob.active') is None and not await st(pg, '.training.routineLog'), a['warm']; assert f'2 von {n}' in await pg.inner_text('.warm-box')
    await tap(pg, '[data-a="warm.go"]'); await pg.wait_for_selector('.pl-time')
    for _ in range(400):
        if await pg.query_selector('.warm-box'):
            break
        await pg.clock.run_for(1000)
    a = await st(pg, '.training.active'); assert len(a['warm']) == n and not await st(pg, '.training.routineLog'), a['warm']; t = await pg.inner_text('#toast'); assert t.startswith('Aufgewärmt. Weiter mit Beinpresse') and 'zuerst ein leichter Satz' in t, t
    assert await pg.locator('.warm-list').count() == 0, 'fertig: zugeklappt'; await fits(pg, 'aufgewärmt')
    # Aufwärmsatz: bei der ersten großen Übung für Beine und für den Oberkörper, verschwindet nach dem ersten Satz
    ex = [e['ex'] for e in a['entries']]; have = [i for i in range(len(ex)) if await pg.locator(f'#ex-{i} .exb-warm').count()]; assert len(have) == 2 and have[0] == 0, (ex, have); t = await pg.inner_text('#ex-0 .exb-warm'); assert t.startswith('Aufwärmsatz: 8 × ') and 'zählt nicht mit' in t, t
    await pg.locator('#ex-0').screenshot(path=str(SHOTS / f'aufwaermsatz{tag}.png')); await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(80); assert await pg.locator('#ex-0 .exb-warm').count() == 0 and await pg.locator(f'#ex-{have[1]} .exb-warm').count() == 1
    assert not errs, errs; await b.close()


async def randfaelle(p):
    """Wenig Zeit, ohne Plan, zu Hause mit Ansage, altes Training ohne Liste, Zwickt, Verwerfen, angefangenes Dehnen, enge Wade."""
    b, pg, errs = await fresh(p, at(17), hash='#/training', prep=CLEAR)
    keep = json.dumps(await st(pg)); back = f"Object.keys(S).forEach(k => delete S[k]); Object.assign(S, {keep})"
    await pick_plan(pg, 'A')
    if await pg.locator('[data-a="time.set"][data-v="45"]').count():
        await tap(pg, '[data-a="time.set"][data-v="45"]')
    await tap(pg, '[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.warm-box'); a = await st(pg, '.training.active')
    if a.get('limit') and a['limit'] <= 45:
        assert '3 Minuten' in await pg.inner_text('.warm-box'), 'wenig Zeit, kürzeres Aufwärmen'
    # Zwickt: Übung raus, die anderen bleiben richtig zugeordnet
    await tap(pg, '[data-a="warm.go"]'); await pg.wait_for_selector('.pl-time'); await run(pg, 13); await tap(pg, '[data-a="mob.ouch"]'); await run(pg, 45); await tap(pg, '[data-a="pl.stop"]'); await pg.wait_for_selector('.warm-box'); w = (await st(pg, '.training.active'))['warm']; assert '0' not in w and '1' in w, w
    # Verwerfen mitten im Aufwärmen räumt den Timer weg
    await tap(pg, '[data-a="warm.go"]'); await pg.wait_for_selector('.pl-time'); await go(pg, '#/training/session', '.warm-box'); await change(pg, back); await go(pg, '#/training', '.plan-card')
    await pick_plan(pg, 'A'); await tap(pg, '[data-a="session.start"][data-plan="A"]'); await tap(pg, '[data-a="warm.go"]'); await pg.wait_for_selector('.pl-time'); await go(pg, '#/training/session', '.warm-box'); await tap(pg, '.session-head button[data-a="session.finish"]'); await pg.click('#dlg .btn:has-text("Verwerfen")'); await pg.wait_for_timeout(80); assert await st(pg, '.mob.active') is None and await st(pg, '.training.active') is None
    # Ohne Plan: von allem etwas
    await go(pg, '#/training', '.plan-card')
    if not await pg.locator('[data-a="free.start"]').count(): await tap(pg, '.hero-acts [data-k="pick"]')
    await tap(pg, '[data-a="free.start"]'); await pg.wait_for_timeout(150); await pg.keyboard.press('Escape'); await go(pg, '#/training/session', '.warm-box'); assert 'Für den ganzen Körper' in await pg.inner_text('.warm-box'); await fits(pg, 'ohne Plan'); await change(pg, back)
    # Zu Hause spricht die Ansage
    await go(pg, '#/training', '[data-row="home"]'); await tap(pg, '[data-row="home"] .day-act'); await pg.wait_for_selector('.warm-box'); await said(pg); await tap(pg, '[data-a="warm.go"]'); await pg.wait_for_selector('.pl-time'); assert await pg.get_attribute('[data-a="mob.voice"]', 'aria-pressed') == 'true' and await said(pg); await change(pg, back)
    # Ein Training von vor 2.33 bekommt die neue Liste, alte Haken gelten nicht dafür
    await change(pg, "S.training.active = { id: 'alt', plan: 'A', name: 'Ganzkörper A', date: t, start: Date.now() - 60000, warm: { 0: 1, 3: 1 }, entries: S.training.plans[0].items.map(i => ({ ex: i.ex, orig: i.ex, ss: null, sets: [{ kg: 40, reps: null, done: false }] })) }")
    await go(pg, '#/training/session', '.warm-box'); a = await st(pg, '.training.active'); assert a['wu'] and a['warm'] == {}; await change(pg, back)
    # Angefangenes Dehnen steht im Verlauf, wenn das Aufwärmen startet
    await change(pg, "S.mob.active = { art: 'halten', kind: 'tag', title: 'Brust', date: t, start: Date.now() - 6e5, upd: Date.now() - 5e5, items: [{ ex: 'tuer', n: 2, sec: 45, side: true }], zones: ['brust'], k: 2, ph: 'vor', left: 5, held: { brust: [45, 45] }, did: { tuer: 90 }, work: 90, kraft: 0, act: 110 }")
    await go(pg, '#/training', '[data-a="session.start"]'); await pick_plan(pg, 'A'); await tap(pg, '[data-a="session.start"][data-plan="A"]'); await tap(pg, '[data-a="warm.go"]'); await pg.wait_for_selector('.pl-time'); L = await st(pg, '.training.routineLog'); assert len(L) == 1 and L[0]['z'] == {'brust': [45, 45]}, L; await change(pg, back)
    # Enges Sprunggelenk im Check: das Aufwärmen für die Beine nimmt es mit; Schulter tut weh: nichts für die Schulter
    await change(pg, "S.mob.checks = [{ date: t, a: { wade: [2, 2] } }]"); await go(pg, '#/training', '.plan-card'); await pick_plan(pg, 'A'); await tap(pg, '[data-a="session.start"][data-plan="A"]'); assert 'Knie zur Wand' in await pg.inner_text('.warm-box'); await change(pg, back)
    await change(pg, "S.health.days[t] = { sym: { 'bm:schulter_r': 2 } }"); await go(pg, '#/training', '.plan-card'); await pick_plan(pg, 'A'); await tap(pg, '[data-a="session.start"][data-plan="A"]'); t = await pg.inner_text('.warm-box'); assert 'Armkreisen' not in t and 'Arme öffnen' not in t and await pg.locator('.warm-list li').count() >= 3, t
    assert not errs, errs; await b.close()


async def trainer(p):
    """Enge Stelle, zu wenig Kraft in voller Länge: ein Vorschlag; angenommen steht er im Plan, danach acht Wochen Ruhe; rückgängig."""
    b, pg, errs = await fresh(p, at(12), hash='#/training/trainer', prep=CLEAR + "; S.mob.checks = [{ date: E.addDays(t, -2), a: { bws: [2, 1], gesaess: [2, 2] } }]")
    tip = pg.locator('#coach-tips li', has_text='Beweglicher mit Gewichten'); assert await tip.count() == 1; t = await tip.inner_text(); assert 'Brustwirbelsäule' in t and 'am 28.12. links eng, rechts etwas eng.' in t and 'Holzhacker am Kabel statt Pallof Press' in t, t; await fits(pg, 'Vorschlag'); await tip.screenshot(path=str(SHOTS / 'vorschlag.png'))
    items = "S.training.plans.map(p => p.items.map(i => i.ex))"; was = await pg.evaluate(f"(() => {{ const S = {D}.state; return {items}; }})()")
    await tip.locator('[data-a="coach.accept"]').click(); await pg.wait_for_timeout(80); now = await pg.evaluate(f"(() => {{ const S = {D}.state; return {items}; }})()"); assert now != was and any('g_woodchop' in x for x in now) and 'Holzhacker am Kabel statt Pallof Press' in await pg.inner_text('#toast'); assert await pg.locator('#coach-tips li', has_text='Beweglicher mit Gewichten').count() == 0
    await tap(pg, '#toast [data-a="toast.undo"]'); assert await pg.evaluate(f"(() => {{ const S = {D}.state; return {items}; }})()") == was and await tip.count() == 1
    # Was die KI bekommt: weder Check noch Dehnminuten
    cx = await pg.evaluate(f"JSON.stringify(window.Gym.aiContext({D}.state, {D}.E.today(), {{}}))"); assert 'Beweglichkeit' not in cx and 'checks' not in cx and 'dehn' not in cx.lower().replace('dehnung', ''), 'Check bleibt auf dem Gerät'
    assert not errs, errs; await b.close()


async def rueckblick(p):
    """Wochen- und Monatsrückblick auf Heute (4. Januar): Minuten je Zone, Check mit Veränderung, Verspannung; ohne Angaben keine Zeile."""
    prep = CLEAR + """; const ws = E.addDays(E.weekStart(t), -7); S.health.days = {}; for (let i = 0; i < 60; i++) S.health.days[E.addDays(t, -i)] = { mood: 3, energy: 3, sym: i % 3 ? {} : { verspannt: 1 } };
      S.health.days[E.addDays(t, -1)].sym = { 'bm:nacken': 2 };
      S.training.routineLog = [{ date: ws, id: 'dehnen', min: 10, z: { hueft: [180, 180], brust: [90, 90] } }, { date: E.addDays(ws, -3), id: 'dehnen', min: 10, z: { hueft: [60, 60] } }];
      S.mob.checks = [{ date: E.addDays(ws, -42), a: { hueft: [2, 1] } }, { date: ws, a: { hueft: [1, 1] } }]; S.mob.focus = { zones: ['hueft', 'brust'], from: ws, own: true }"""
    when = at(12).replace(year=2027, month=1, day=4); b, pg, errs = await fresh(p, when, prep=prep)
    for name, sel, want in (('Wochenrückblick', '[data-row="review"]', ['Hüftbeuger 3 und Brust 1,5 Minuten je Seite, Ziel sind 4; in der Vorwoche Hüftbeuger 1 und Brust 0.', 'Beweglichkeits-Check am 28.12., besser: Hüftbeuger links etwas eng statt eng.', '„Verspannt“ an 2 von 7 Tagen']),
                       ('Monatsrückblick', '[data-row="review-m"]', ['Im Schnitt je Woche Hüftbeuger 1 und Brust 0,5 Minuten je Seite, Ziel sind 4', 'Beweglichkeits-Check am 28.12.'])):
        sec = pg.locator(sel); assert await sec.count() == 1 and await sec.locator('.rv-list').count() == 1, name
        t = await sec.locator('.rv-list li:has(.rv-k:text-is("Dehnen")) .rv-t').inner_text(); assert all(x in t for x in want), (name, t); await fits(pg, name); await sec.screenshot(path=str(SHOTS / (name.lower().replace('ü', 'ue') + '.png')))
    await change(pg, "S.training.routineLog = []; S.mob.checks = []"); assert await pg.locator('.rv-k:text-is("Dehnen")').count() == 0, 'ohne Angaben keine Zeile'
    await go(pg, '#/training/zuhause', '.mob-tense'); t = await pg.inner_text('.mob-tense'); assert t.startswith('„Verspannt“ steht in den letzten 4 Wochen an ') and 'kein Beweis' in t, t; assert 'Schmerz an 1 Tag in 4 Wochen' in await pg.inner_text('.zn-row:has-text("Nacken")'); await fits(pg, 'Verspannung')
    assert not errs, errs; await b.close()


async def laptop(p):
    for dark in (False, True):
        b, pg, errs = await fresh(p, at(20), dark=dark, w=1440, h=900, mobile=False, hash='#/training/check', prep=CLEAR); t = '-dunkel' if dark else ''
        await pg.wait_for_selector('.chk-intro'); await fits(pg, 'Einführung am Laptop', 1440); await tap(pg, '[data-a="chk.start"]'); await answer(pg, [1, 0]); await pg.clock.run_for(1500); await fits(pg, 'Test am Laptop', 1440); await shot(pg, 'laptop-test' + t)
        await answer(pg, [1, 0, 2, 2, 0, 0, 1, 1, 0, 1]); await pg.wait_for_selector('.chk-res'); await fits(pg, 'Ergebnis am Laptop', 1440); await shot(pg, 'laptop-ergebnis' + t, True)
        await go(pg, '#/training', '.plan-card'); await fits(pg, 'Plan am Laptop', 1440); await pick_plan(pg, 'B'); await tap(pg, '[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.warm-box'); await fits(pg, 'Training am Laptop', 1440); await shot(pg, 'laptop-training' + t)
        # Wer Bewegung im System reduziert hat, sieht im Check die Endstellung
        await go(pg, '#/training/zuhause', '#mob-check'); await pg.emulate_media(reduced_motion='reduce'); await tap(pg, '#mob-check [data-a="chk.open"]'); await tap(pg, '[data-a="chk.start"]'); a = await pg.inner_html('.mob-stage svg'); await pg.clock.run_for(1500); assert a == await pg.inner_html('.mob-stage svg')
        assert not errs, errs; await b.close()
    b, pg, errs = await fresh(p, at(12), hash='#/einstellungen'); assert 'Zuletzt neu: ' in await pg.inner_text('[data-a="about.tap"]'); await b.close()


async def sperre(p):
    """Web-Build unter der Sicherheitsregel: Aufwärmen im laufenden Training öffnet ohne Fingerabdruck, der Check nicht."""
    srv = serve(ROOT / 'dist' / 'web', 8797); today = datetime.date.today().isoformat(); now = int(time.time() * 1000)
    seed = json.loads((ROOT / 'tests' / 'fixtures' / 'test-seed.json').read_text(encoding='utf-8')); seed['meta'] = {'setup': today}
    wu = [{'ex': 'katzekuh', 'n': 1, 'sec': 30, 'side': False}, {'ex': 'kniebeuge', 'n': 1, 'sec': 30, 'side': False}]
    seed['training']['active'] = {'id': 'x1', 'plan': 'A', 'name': 'Ganzkörper A', 'date': today, 'start': now - 240000, 'warm': {}, 'wu': wu, 'wuFor': ['Beine und Hüfte'], 'entries': [{'ex': 'legpress', 'orig': 'legpress', 'ss': None, 'sets': [{'kg': 100, 'reps': None, 'done': False}]}]}
    seed['mob'] = {'active': {'art': 'warm', 'kind': 'warm', 'title': 'Aufwärmen', 'date': today, 'start': now - 200000, 'upd': now - 100000, 'items': [dict(w, wi=i) for i, w in enumerate(wu)], 'zones': [], 'k': 0, 'ph': 'halt', 'left': 12, 'held': {}, 'did': {'katzekuh': 18}, 'work': 18, 'kraft': 0, 'act': 30}}
    b, ctx, pg, errs = await setup(p, w=W, h=H, mobile=True); pg2 = await ctx.new_page(); e2 = []; pg2.on('pageerror', lambda e: e2.append(str(e)))
    await pg2.add_init_script("try { if (!sessionStorage.getItem('x')) { localStorage.clear(); localStorage.setItem('haltung.v1', %s); localStorage.setItem('chrisos.lock', JSON.stringify({ id: 'AAAA', at: '2026-01-01' })); sessionStorage.setItem('x', '1'); } } catch (e) {}" % json.dumps(json.dumps(seed)))
    zu = "document.documentElement.classList.contains('is-locked')"; await pg2.goto('http://localhost:8797/#/training/dehnen'); await pg2.wait_for_timeout(1200)
    assert not await pg2.evaluate(zu) and await pg2.evaluate('Lock.limited()') and await pg2.evaluate('location.hash') == '#/training/dehnen' and await pg2.inner_text('.pl-name') == 'Katze-Kuh'
    await pg2.click('[data-a="pl.stop"]'); await pg2.wait_for_selector('.warm-box'); assert not await pg2.evaluate(zu) and '1 von 2' in await pg2.inner_text('.warm-box'), 'zurück im Training, abgehakt'
    await pg2.evaluate("location.hash = '#/training/check'"); await pg2.wait_for_timeout(300); assert await pg2.evaluate(zu), 'der Check fragt nach dem Fingerabdruck'
    assert not e2, e2; await b.close(); srv.shutdown()


async def main():
    SHOTS.mkdir(exist_ok=True); only = [a for a in sys.argv[1:] if not a.startswith('-')]
    async with async_playwright() as p:
        for f in (karte, schmerz, wieder, randfaelle, trainer, rueckblick, laptop, sperre):
            if not only or f.__name__ in only:
                await f(p); print('ok', f.__name__, flush=True)
        for f in (check, aufwaermen):
            for dark in (False, True):
                if not only or f.__name__ in only:
                    await f(p, dark); print('ok', f.__name__, 'dunkel' if dark else 'hell', flush=True)
    print('v233: alles grün')

if __name__ == '__main__':
    asyncio.run(main())
