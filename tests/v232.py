"""Version 2.32. Dehnen und Mobilität bei 360 px (K84 bis K86). Abends steht auf Heute ein Vorschlag mit Begründung, kürzer
kurz vor der Bettzeit, „Heute nicht“ mit Rückgängig, nichts am Tag, nach dem Dehnen, bei erreichtem Wochenziel, bei Warnung
„Arzt“ und während eines Trainings. Der Timer lässt vor jeder Übung und Seite Zeit zum Umlagern, hält den Bildschirm an,
sagt Übung, Seite, Ende und Wechsel an und trägt nur ein, was gehalten wurde; Überspringen zählt nicht. Verlassen, Hintergrund
und Neuladen halten an, zwei Stunden später steht der Rest im Verlauf. Leichter, Tauschen, Zwickt, 15 Sekunden mehr. Im Büro
stumm. Einheit zusammenstellen, Minuten je Zone, Schwerpunkte, alle Übungen. Hinweis nach dem Training. Experiment erkennt den
Abend. Web-Build: Der Timer öffnet ohne Fingerabdruck, alles andere sperrt. Hell, dunkel und am Laptop, ohne Konsolenfehler."""
import asyncio, datetime, json, pathlib, re, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, pick_plan, URL
from serve_web import serve
from v225 import OVER

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/v232')
W, H = 360, 780
at = lambda h, m=0, d=30: datetime.datetime(2026, 12, d, h, m)
D = 'window.HaltungDebug'
# Stimmen, Bildschirmsperre und Vibration zum Mithören
STUB = """(() => {
  window.__say = []; window.__vib = 0; window.__wake = { on: 0, n: 0 };
  window.__voices = [{ lang: 'en-US', name: 'Englisch', localService: true }, { lang: 'de-DE', name: 'Netz', localService: false }, { lang: 'de_DE', name: 'Gerät', localService: true }];
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, getVoices: () => window.__voices, speak(u) { window.__say.push([u.text, u.lang, (u.voice || {}).name || '']); if (u.onstart) u.onstart(); }, cancel() {} } });
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wake.on++; window.__wake.n++; return { addEventListener() {}, release: async () => { window.__wake.on--; } }; } } });
  navigator.vibrate = () => { window.__vib++; return true; };
})()"""


async def st(pg, what=''):
    return json.loads(await pg.evaluate(f"JSON.stringify({D}.state{what}) || 'null'"))


async def go(pg, h, sel, wait=120):
    await pg.evaluate(f"location.hash = '{h}'"); await pg.wait_for_selector(sel); await pg.wait_for_timeout(wait)


async def fits(pg, what, w=W):
    o = await pg.evaluate(OVER, w)
    assert o['sw'] <= w + 1 and not o['bad'] and not o['tight'], (what, o)


async def shot(pg, name, full=False):
    await pg.screenshot(path=str(SHOTS / (name + '.png')), full_page=full)


async def said(pg):
    L = await pg.evaluate('window.__say.splice(0)'); assert all(x[1] == 'de-DE' and x[2] == 'Gerät' for x in L), L
    return [x[0] for x in L]


async def fresh(p, when, dark=False, w=W, h=H, mobile=True, hash='#/heute', prep=''):
    b, ctx, pg, errs = await setup(p, w=w, h=h, mobile=mobile, dark=dark)
    await pg.add_init_script(STUB); await pg.clock.install(time=when)
    await pg.goto(URL + hash); await pg.wait_for_selector('#view .page')
    if prep:
        await change(pg, prep)
    return b, pg, errs


async def change(pg, js):
    """Daten ändern und neu zeichnen."""
    await pg.evaluate(f"(() => {{ const S = {D}.state, E = {D}.E, H = {D}.H, t = E.today(); {js}; localStorage.setItem('haltung.v1', JSON.stringify(S)); {D}.render(); }})()"); await pg.wait_for_timeout(100)


async def run(pg, s):
    """Uhr in kleinen Schritten vorstellen: der Timer rechnet höchstens 1,5 Sekunden je Schritt an."""
    for _ in range(int(s)):
        await pg.clock.run_for(1000)


async def clock(pg):
    m, s = (await pg.inner_text('[data-pl-time]')).split(':'); return int(m) * 60 + int(s)


DEHN = '[data-row="stretch"]'


async def abend(p):
    """Zeile „Dehnen“ auf Heute (bis 2.34 eine Karte): wann sie kommt, was sie sagt, Kürzer, Anderes, Heute nicht, Erledigt."""
    b, pg, errs = await fresh(p, at(21)); da = lambda: pg.locator(DEHN).count()
    t = await pg.inner_text(DEHN)
    assert '10 Minuten, Hüftbeuger und Brust' in t and 'Dein Krafttraining bringt beide kaum in die Länge.' in t and 'nicht gedehnt' in t and 'Starten' in t, t
    await fits(pg, 'Heute mit Vorschlag'); await shot(pg, 'heute')
    for want, noch in (('5', 'Kürzer'), ('3', 'Länger'), ('10', 'Kürzer')):
        await pg.click(DEHN + ' [data-a="mob.less"]'); t = await pg.inner_text(DEHN); assert f'{want} Minuten, ' in t and noch in t, (want, t)
    # Anderes: Zone dazu, andere Übungen, gleich aus dem Fenster starten
    await pg.click(DEHN + ' [data-a="mob.other"]'); await pg.wait_for_selector('#mob-dlg'); await fits(pg, 'Anderes')
    assert await pg.locator('#mob-dlg [data-a="st.zone"][aria-pressed="true"]').all_inner_texts() == ['Hüftbeuger', 'Brust']
    await pg.click('#mob-dlg [data-a="st.zone"][data-v="nacken"]'); await pg.click('#mob-dlg [data-a="st.zone"][data-v="brust"]'); await pg.click('#mob-dlg [data-a="st.zone"][data-v="hueft"]'); await pg.wait_for_timeout(60)
    names = await pg.locator('#mob-dlg .mob-strip li').all_inner_texts(); assert any('Nacken seitlich' in x for x in names) and not any('Hüftbeuger' in x for x in names), names
    await pg.click('#mob-dlg [data-a="st.other"]'); assert await pg.locator('#mob-dlg .mob-strip li').all_inner_texts() != names; await fits(pg, 'Anderes, Nacken'); await shot(pg, 'anderes')
    await pg.click('#mob-dlg .mob-back'); assert await pg.locator('#mob-dlg [data-a="st.zone"][aria-pressed="true"]').all_inner_texts() == ['Hüftbeuger', 'Brust']
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(80)
    # Heute nicht, mit Rückgängig; gilt auch nach Mitternacht noch für diesen Abend, am nächsten Tag nicht mehr
    await pg.click(DEHN + ' [data-a="mob.hide"]'); await pg.wait_for_timeout(60); assert await da() == 0
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(60); assert await da() == 1
    await pg.click(DEHN + ' [data-a="mob.hide"]'); await pg.clock.set_system_time(at(0, 30, 31)); await pg.evaluate(f'{D}.render()'); assert await da() == 0
    await pg.clock.set_system_time(at(18, 5, 31)); await pg.evaluate(f'{D}.render()'); assert await da() == 1
    # Ohne Timer gedehnt: der Kreis trägt die vorgeschlagene Einheit ein, Rückgängig nimmt sie wieder heraus
    n = len(await st(pg, '.training.routineLog')); await pg.click(DEHN + ' .day-tick'); await pg.wait_for_timeout(60); L = await st(pg, '.training.routineLog')
    assert await da() == 0 and len(L) == n + 1 and L[-1]['kind'] == 'abend' and L[-1]['z']['hueft'] == [90, 90] and 9 <= L[-1]['min'] <= 11, L[-1]
    await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_timeout(60); assert await da() == 1 and len(await st(pg, '.training.routineLog')) == n
    # Kurz vor der Bettzeit von selbst kürzer
    await change(pg, "S.health.profile.bed = '23:00'"); await pg.clock.set_system_time(at(22, 50, 31)); await pg.evaluate(f'{D}.render()')
    t = await pg.inner_text(DEHN); assert '5 Minuten, ' in t and 'Kurz vor deiner Bettzeit reichen 5 Minuten.' in t, t
    # Tagsüber steht nichts davon auf Heute
    await pg.clock.set_system_time(at(14, 0, 31)); await pg.evaluate(f'{D}.render()'); assert await da() == 0; await fits(pg, 'Heute am Tag')
    # Wann nichts kommt
    await pg.clock.set_system_time(at(20, 0, 31)); keep = json.dumps(await st(pg))
    for what, js in {'schon gedehnt': "S.training.routineLog.push({ date: t, id: 'dehnen', kind: 'abend', min: 10, z: { hueft: [90, 90] } })",
                     'Wochenziel erreicht': "for (let i = 0; i < S.settings.goals.routine; i++) S.training.routineLog.push({ date: E.weekStart(t), id: 'dehnen', min: 10 })",
                     'kein Wochenziel': "S.settings.goals.routine = 0",
                     'Warnung Arzt': "S.health.days[t] = { sym: { atemnot: 2 } }",
                     'im Training': "S.training.active = { id: 'x', plan: 'A', name: 'A', date: t, start: Date.now(), warm: {}, entries: [] }"}.items():
        await change(pg, js); assert await da() == 0, what
        await change(pg, f"Object.keys(S).forEach(k => delete S[k]); Object.assign(S, {keep})"); assert await da() == 1, what
    # Läuft das Experiment „Abends 10 Minuten dehnen“, kommt der Vorschlag jeden Abend, bis der Tag erfüllt ist, und bleibt bei zehn Minuten
    await change(pg, "for (let i = 0; i < S.settings.goals.routine; i++) S.training.routineLog.push({ date: E.weekStart(t), id: 'dehnen', min: 10 }); S.health.exps.push({ id: 'x1', tpl: 'dehnen', rule: 'Abends 10 Minuten dehnen', at: null, free: false, when: 'abend', measures: ['sleepQ'], days: 14, start: t, end: E.addDays(t, 13), stopped: null, log: {} })")
    t = await pg.inner_text(DEHN); assert 'Zählt für dein Experiment.' in t and '10 Minuten, ' in t, t; await pg.clock.set_system_time(at(22, 50, 31)); await pg.evaluate(f'{D}.render()'); assert '10 Minuten, ' in await pg.inner_text(DEHN)
    await change(pg, "S.training.routineLog.push({ date: t, id: 'dehnen', kind: 'abend', min: 10 })"); assert await da() == 0
    await pg.clock.set_system_time(at(20, 0, 31)); await change(pg, f"Object.keys(S).forEach(k => delete S[k]); Object.assign(S, {keep})")
    # Was wehtut, bleibt aus; bei Schonung nur sanft
    await change(pg, "S.health.days[t] = { sym: { 'bm:schulter_l': 2 } }"); t = await pg.inner_text(DEHN); assert 'Brust bleibt heute aus, weil es dort wehtut.' in t and 'Hüftbeuger und Brustwirbelsäule' in t, t; await fits(pg, 'Heute, Schulter tut weh')
    assert not errs, errs; await b.close()


async def ablauf(p):
    """Eine ganze Einheit: Umlagern, Ansage, Bildschirm an, Eintrag, Abschluss."""
    b, pg, errs = await fresh(p, at(21))
    await pg.click(DEHN + ' [data-a="mob.go"]'); await pg.wait_for_selector('.player'); await pg.wait_for_timeout(50)
    assert await pg.inner_text('.pl-name') == 'Brustdehnung im Türrahmen' and await pg.inner_text('.mob-side') == 'Linker Unterarm am Rahmen' and await pg.inner_text('[data-pl-word]') == 'Gleich geht’s los' and await clock(pg) == 12
    assert await pg.evaluate('window.__wake.on') == 1, 'Bildschirm bleibt an'; assert not await pg.evaluate(f"{D}.state.training.active")
    a = await pg.evaluate("document.querySelector('.mob-stage svg').innerHTML"); await run(pg, 2); assert a != await pg.evaluate("document.querySelector('.mob-stage svg').innerHTML"), 'Figur bewegt sich'
    await fits(pg, 'Timer, Umlagern'); await shot(pg, 'umlagern')
    await run(pg, 11); assert await pg.inner_text('[data-pl-word]') == 'Halten' and 43 <= await clock(pg) <= 45; await fits(pg, 'Timer, Halten'); await shot(pg, 'halten')
    assert await said(pg) == ['Brustdehnung im Türrahmen. Linker Unterarm am Rahmen. Ellbogen auf Schulterhöhe, Oberkörper sanft wegdrehen.']
    left = await pg.get_attribute('.mob-stage svg', 'data-flip'); await run(pg, 46)
    assert await pg.inner_text('.mob-side') == 'Rechter Unterarm am Rahmen' and await pg.inner_text('[data-pl-word]') == 'Umlagern' and await pg.get_attribute('.mob-stage svg', 'data-flip') != left, 'andere Seite, Figur gespiegelt'
    assert await said(pg) == ['Noch 10 Sekunden.', 'Seite wechseln. Rechter Unterarm am Rahmen. '] and await pg.evaluate('window.__vib') >= 2
    # Weggehen hält an, Zurückkommen läuft erst auf „Weiter“ weiter
    await run(pg, 15); held = (await st(pg, '.mob.active'))['held']['brust']; assert abs(held[0] - 45) < 0.5 and 5 < held[1] < 12, held
    await go(pg, '#/heute', DEHN); assert await pg.evaluate('window.__wake.on') == 0; await run(pg, 30); assert (await st(pg, '.mob.active'))['held']['brust'] == held, 'zählt nicht weiter'
    assert 'angefangen, 1 Minute gehalten' in await pg.inner_text(DEHN) and 'Fortsetzen' in await pg.inner_text(DEHN); await fits(pg, 'Heute, angefangen'); await shot(pg, 'angefangen')
    await pg.click(DEHN + ' a.day-act'); await pg.wait_for_selector('.player'); assert 'Weiter' in await pg.inner_text('.pl-main')
    # Neu laden: alles noch da; Handy weggelegt hält ebenfalls an
    before = await clock(pg); await pg.reload(); await pg.wait_for_selector('.player'); assert await clock(pg) == before
    await pg.click('.pl-main'); await run(pg, 3); assert await clock(pg) < before
    await pg.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))"); stop = await clock(pg); await run(pg, 5); assert await clock(pg) == stop and 'Weiter' in await pg.inner_text('.pl-main')
    await pg.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(50); await said(pg); await pg.click('.pl-main')
    for _ in range(700):
        if await pg.query_selector('.done-card'):
            break
        await pg.clock.run_for(1000)
    lines = await said(pg); assert lines[0].startswith('Seite wechseln.') or lines[0].startswith('Noch 10'), lines[0]
    assert 'Zweite Runde. Linker Unterarm am Rahmen. ' in lines and any(x.startswith('Nächste Übung: Hüftbeuger im Halbkniestand. Linkes Knie am Boden.') for x in lines) and any('Becken heben' in x for x in lines) and lines[-1] == 'Geschafft. Schlaf gut.', lines
    assert await pg.evaluate('window.__wake.on') == 0
    e = (await st(pg, '.training.routineLog'))[-1]; assert e['date'] == '2026-12-30' and e['id'] == 'dehnen' and e['kind'] == 'abend' and 9 <= e['min'] <= 11 and e['z'] == {'brust': [90, 90], 'hueft': [90, 90]} and 88 <= e['k'] <= 92, e
    assert (await st(pg, '.mob'))['active'] is None and (await st(pg, '.mob.focus'))['zones'] == ['hueft', 'brust']
    t = await pg.inner_text('.done-card'); assert 'Geschafft' in t and 'Hüftbeuger: 1,5 Minuten je Seite' in t and 'Kräftigen: 1,5 Minuten' in t and 'Diese Woche 1 von 3.' in t, t; await fits(pg, 'Abschluss')
    await pg.click('[data-a="mob.feel"][data-v="locker"]'); await pg.wait_for_timeout(50); assert 'Beim nächsten Mal kommt bei Brust und Hüftbeuger die nächste Stufe.' in await pg.inner_text('.done-card') and (await st(pg, '.mob.level')) == {'brust': 2, 'hueft': 2}; await fits(pg, 'Abschluss mit Antwort'); await shot(pg, 'fertig')
    await pg.click('[data-a="mob.feel"][data-v="passt"]'); await pg.wait_for_timeout(50); lv = await st(pg, '.mob.level'); assert not [k for k, v in lv.items() if v == 2], ('umentschieden', lv); assert (await st(pg, '.training.routineLog'))[-1]['feel'] == 'passt'
    # Heute, Verlauf, Experiment
    await go(pg, '#/heute', '.day-done'); assert await pg.locator(DEHN).count() == 0 and re.search(r'Dehnen, \d+ Minuten', await pg.inner_text('.day-done'))
    await go(pg, '#/training/verlauf', '.checklist'); assert '10 Min., Brust, Hüftbeuger' in await pg.inner_text('.checklist li >> nth=0'); await fits(pg, 'Verlauf')
    assert not errs, errs; await b.close()


async def aendern(p):
    """Zurück und weiter, 15 Sekunden mehr, leichter, tauschen, zwickt; Überspringen zählt nicht; Rest nach zwei Stunden."""
    b, pg, errs = await fresh(p, at(21), hash='#/training/zuhause')
    await pg.click('[data-a="st.min"][data-v="10"]'); await pg.click('[data-a="st.start"]'); await pg.wait_for_selector('.player')
    await pg.click('[data-a="pl.next"]'); assert await pg.inner_text('[data-pl-word]') == 'Halten'; await run(pg, 20); c = await clock(pg); await pg.click('[data-a="mob.plus"]'); assert abs(await clock(pg) - c - 15) <= 1
    await pg.click('[data-a="mob.easy"]'); await pg.wait_for_timeout(50); assert 'Leichter: Ellbogen etwas tiefer' in await pg.inner_text('.pl-cue') and 20 < await clock(pg), 'die Zeit läuft weiter'
    await pg.click('[data-a="pl.prev"]'); assert await pg.inner_text('[data-pl-word]') in ('Umlagern', 'Gleich geht’s los')
    await pg.click('[data-a="mob.swap"]'); await pg.wait_for_timeout(50); assert await pg.inner_text('.pl-name') == 'Auf der Handtuchrolle'; held = (await st(pg, '.mob.active'))['held']; assert 18 < held['brust'][0] < 23, held
    await fits(pg, 'nach dem Tauschen')
    await said(pg); await pg.click('.pl-main'); await run(pg, 1); await pg.click('.pl-main'); await run(pg, 1); assert [x for x in await said(pg) if 'Auf der Handtuchrolle' in x], 'nach der Pause noch einmal angesagt'
    # Zwickt: Übung weg, Zone für heute aus, spätere Übungen der Zone auch
    n = await pg.locator('.pl-list li').count(); await pg.click('[data-a="mob.ouch"]'); await pg.wait_for_timeout(50); t = await pg.inner_text('#toast'); assert 'Brust bleibt für heute raus.' in t and 'ärztlich' in t, t
    assert await pg.locator('.pl-list li').count() == n - 1 and (await st(pg, '.mob.out')) == {'brust': '2026-12-30'}
    await pg.click('.pl-list [data-v="1"]'); assert await pg.inner_text('.pl-name') == 'Hüftbeuger im Halbkniestand'
    # Alles überspringen: nur die gut 20 Sekunden waren gehalten, das ist keine Einheit
    for _ in range(40):
        if await pg.query_selector('.done-card'):
            break
        await pg.click('[data-a="pl.next"]'); await pg.wait_for_timeout(15)
    assert 'Nichts eingetragen' in await pg.inner_text('.done-card') and not await st(pg, '.training.routineLog'); await fits(pg, 'Nichts eingetragen')
    # Früher beenden: eingetragen wird, was gehalten wurde
    await go(pg, '#/training/zuhause', '#mob-build'); assert 'Brust bleibt heute aus' in await pg.inner_text('#mob-build'); await change(pg, 'S.mob.out = {}')
    await pg.click('[data-a="st.min"][data-v="3"]'); await pg.click('[data-a="st.start"]'); await pg.wait_for_selector('.player'); await run(pg, 12 + 45 + 5 + 31); await pg.click('[data-a="pl.stop"]'); await pg.wait_for_selector('.done-card')
    e = (await st(pg, '.training.routineLog'))[-1]; z = e['z']['hueft']; assert z[0] == 45 and 28 <= z[1] <= 32 and e['min'] == 2 and 'k' not in e, e
    await pg.click('[data-a="mob.undo"]'); await pg.wait_for_selector('#mob-build'); assert not await st(pg, '.training.routineLog'), 'zurückgenommen'
    # Liegen gelassen: nach zwei Stunden steht im Verlauf, was gehalten wurde
    await pg.click('[data-a="st.start"]'); await pg.wait_for_selector('.player'); await run(pg, 12 + 45 + 5 + 40); await pg.reload(); await pg.wait_for_selector('.player'); assert not await st(pg, '.training.routineLog')
    await pg.clock.set_system_time(at(23, 30)); await pg.reload(); await pg.wait_for_selector('#toast.show, #toast:not(:empty)'); L = await st(pg, '.training.routineLog'); assert len(L) == 1 and L[0]['date'] == '2026-12-30' and L[0]['z']['hueft'][0] == 45 and (await st(pg, '.mob.active')) is None, L
    # Nur eintragen
    await go(pg, '#/training/zuhause', '[data-a="pl.preset"][data-k="haltung"]'); await pg.click('[data-a="pl.preset"][data-k="haltung"]'); await pg.wait_for_selector('.player'); assert 'Los geht’s' in await pg.inner_text('.pl-main') and await pg.evaluate('window.__wake.on') == 0; await fits(pg, 'Haltungsroutine')
    await pg.click('[data-a="pl.log"]'); await pg.wait_for_selector('.done-card'); assert (await st(pg, '.training.routineLog'))[-1]['id'] == 'haltung'
    # Abhaken ohne Timer: nur das Angehakte zählt für die Zonen, ohne Haken alles
    await go(pg, '#/training/zuhause', '[data-a="routine.open"]'); await pg.click('[data-a="routine.open"]'); await pg.click('#routine-list li:has-text("Hüftbeuger") .check'); await pg.click('#routine-list li:has-text("Glute Bridge") .check'); await pg.click('[data-a="routine.save"]'); await pg.wait_for_timeout(60)
    e = (await st(pg, '.training.routineLog'))[-1]; assert e['id'] == 'haltung' and e['z'] == {'hueft': [30, 30]} and e['k'] == 48, e
    await pg.click('[data-a="routine.open"]'); await pg.click('[data-a="routine.save"]'); await pg.wait_for_timeout(60); e = (await st(pg, '.training.routineLog'))[-1]; assert e['z'] == {'hueft': [30, 30], 'brust': [30, 30]} and e['min'] >= 5, e
    # Einträge von früher haben keine Zonen: Die App sagt das, statt „nicht gedehnt“ zu behaupten
    await change(pg, "S.training.routineLog = [{ date: E.addDays(t, -2), id: 'dehnen', kind: 'abend', min: 10 }]"); await go(pg, '#/training/zuhause', '#mob-zones'); assert 'Eine Einheit aus den letzten 7 Tagen fehlt hier' in await pg.inner_text('#mob-zones')
    await go(pg, '#/heute', DEHN); assert 'nicht gedehnt' not in await pg.inner_text(DEHN)
    assert not errs, errs; await b.close()


async def buero(p):
    """Im Büro stumm, nur Vibration; Ansage dort auf Wunsch. Ohne Stimme auf dem Gerät ein klarer Hinweis, nie eine aus dem Netz."""
    b, pg, errs = await fresh(p, at(11), hash='#/training/zuhause')
    await pg.click('[data-a="pl.preset"][data-k="buero"]'); await pg.wait_for_selector('.player'); assert await pg.get_attribute('[data-a="mob.voice"]', 'aria-pressed') == 'false'
    await pg.evaluate(f'{D}.state.settings.sound = false'); await pg.click('.pl-main'); await run(pg, 60); assert not await said(pg) and await pg.evaluate('window.__vib') >= 2, 'stumm, aber spürbar, auch ohne Ton in der Pause'; await fits(pg, 'Büro-Pause'); await shot(pg, 'buero')
    await pg.click('[data-a="mob.voice"]'); assert await said(pg) == ['Ansage an.']; await run(pg, 40); assert await said(pg); assert (await st(pg, '.mob.prefs')) == {}, 'gilt nur hier'
    for _ in range(200):
        if await pg.query_selector('.done-card'):
            break
        await pg.clock.run_for(1000)
    e = (await st(pg, '.training.routineLog'))[-1]; assert e['id'] == 'buero' and e['kind'] == 'buero' and 2 <= e['min'] <= 4 and e['z'], e
    await go(pg, '#/training/zuhause', '#mob-build'); await said(pg); await pg.click('[data-a="mob.test"]'); assert (await said(pg))[0].startswith('So klingt die Ansage.')
    await pg.evaluate("window.__voices = window.__voices.slice(0, 2)"); await pg.click('[data-a="mob.test"]'); assert 'nur Stimmen aus dem Netz' in await pg.inner_text('#toast') and not await said(pg)
    await pg.evaluate("window.__voices = window.__voices.slice(0, 1)"); await pg.click('[data-a="mob.test"]'); assert 'keine deutsche Stimme' in await pg.inner_text('#toast') and not await said(pg)
    await pg.click('.mob-set [data-a="mob.voice"]'); assert (await st(pg, '.mob.prefs'))['voice'] is False and 'Ansage aus' in await pg.inner_text('.mob-set') and await pg.inner_text('[data-fold="mob-set"] .fold-state') == 'aus'
    await pg.click('[data-a="mob.gap"]'); assert (await st(pg, '.mob.prefs'))['gap'] == 'lang'; await pg.click('[data-a="st.start"]'); await pg.wait_for_selector('.player'); assert await clock(pg) == 22, 'mehr Zeit zum Umlagern'
    assert not errs, errs; await b.close()


async def zuhause(p, dark):
    """Einheit zusammenstellen, Minuten je Zone mit Tabelle, Schwerpunkte, alle Übungen mit Figur."""
    prep = "S.training.routineLog = [{ date: t, id: 'dehnen', kind: 'abend', min: 10, z: { hueft: [90, 90], brust: [150, 90] } }, { date: E.addDays(t, -3), id: 'dehnen', kind: 'abend', min: 10, z: { hueft: [180, 180], wade: [45, 45] } }, { date: E.addDays(t, -9), id: 'dehnen', min: 10, z: { nacken: [300, 300] } }]"
    b, pg, errs = await fresh(p, at(9), dark=dark, hash='#/training/zuhause', prep=prep); tag = '-dunkel' if dark else ''
    row = lambda k: pg.locator('.zn-row', has_text=k).first
    assert '4,5 min' in await row('Hüftbeuger').inner_text() and '2 min' in await row('Brust und vordere').inner_text() and '0 min' in await row('Nacken').inner_text() and 'Schwerpunkt' in await row('Hüftbeuger').inner_text()
    assert await row('Gesäß').evaluate("e => e.classList.contains('off')") and 'Über Krafttraining versorgt' in await row('Gesäß').inner_text()
    r = await row('Hüftbeuger').evaluate("e => { const b = e.querySelector('.zn-bar').getBoundingClientRect(), i = e.querySelector('.zn-bar i').getBoundingClientRect(), v = e.querySelector('.vol-band').getBoundingClientRect(); return [i.width / b.width, (v.left - b.left) / b.width, v.width / b.width]; }")
    assert abs(r[0] - 4.5 / 12) < 0.01 and abs(r[1] - 4 / 12) < 0.01 and abs(r[2] - 6 / 12) < 0.01, ('Balken und Band', r)
    await pg.click('#mob-zones .table-view summary'); assert '4:30' in await pg.inner_text('#mob-zones tbody tr >> nth=0') and await pg.locator('#mob-zones tbody tr').count() == 7; await fits(pg, 'Minuten je Zone')
    await pg.click('#mob-zones .know >> nth=0'); assert 'Ingram' in await pg.inner_text('#mob-zones .know >> nth=0'); await fits(pg, 'Wissen'); await pg.locator('#mob-zones').screenshot(path=str(SHOTS / f'zonen{tag}.png'))
    for art, has in (('bewegen', 'Weltbeste Dehnung'), ('buero', 'Hüftbeuger in Schrittstellung'), ('halten', 'Hüftbeuger im Halbkniestand')):
        await pg.click(f'#mob-build [data-a="st.art"][data-v="{art}"]'); await pg.wait_for_timeout(40); assert has in (await pg.inner_text('#mob-build .mob-strip')).replace('\u00ad', ''), art
        for m in await pg.locator('#mob-build [data-a="st.min"]').all_inner_texts():
            await pg.click(f'#mob-build [data-a="st.min"][data-v="{m}"]'); await pg.wait_for_timeout(20); got = int(re.search(r'Starten, (\d+) Min', await pg.inner_text('#mob-build [data-a="st.start"]')).group(1)); assert abs(got - int(m)) <= 1, (art, m, got); await fits(pg, f'Einheit {art} {m}')
    await pg.locator('#mob-build').screenshot(path=str(SHOTS / f'einheit{tag}.png'))
    # Schwerpunkte: höchstens zwei, gelten danach im Vorschlag
    await pg.click('[data-a="mob.focus"]'); await pg.wait_for_selector('.zn-pick'); await fits(pg, 'Schwerpunkte'); await pg.click('.zn-pick [data-v="nacken"]'); await pg.click('.zn-pick [data-v="wade"]'); assert await pg.locator('.zn-pick [aria-pressed="true"]').count() == 2; await shot(pg, 'schwerpunkte' + tag)
    await pg.click('[data-a="mob.fsave"]'); await pg.wait_for_timeout(80); f = await st(pg, '.mob.focus'); assert f['own'] and f['zones'] == ['nacken', 'wade'] and 'Selbst gewählt am 30.12.' in await pg.inner_text('#mob-zones'), f
    assert await pg.locator('#mob-build [data-a="st.zone"][aria-pressed="true"]').all_inner_texts() == ['Nacken', 'Wade']
    await pg.click('[data-a="mob.focus"]'); await pg.click('[data-a="mob.fauto"]'); await pg.wait_for_timeout(80); assert 'Automatisch gewählt' in await pg.inner_text('#mob-zones')
    # Alle Übungen, Bewegung im Fenster, nur diese starten
    await pg.click('[data-a="mob.lib"]'); await pg.wait_for_selector('#dlg .mob-strip'); assert await pg.locator('#dlg .mob-strip li').count() == 47; await fits(pg, 'Alle Übungen'); await shot(pg, 'alle' + tag)
    for k in ('hueft_sofa', 'buch', 'kurzfuss', 'nackenseite'):
        await pg.click(f'#dlg [data-a="mob.ex"][data-id="{k}"]'); await pg.wait_for_selector('#dlg [data-pose]'); await fits(pg, k); a = await pg.evaluate("document.querySelector('#dlg [data-pose]').innerHTML"); await pg.clock.run_for(1700); assert a != await pg.evaluate("document.querySelector('#dlg [data-pose]').innerHTML"), k + ' bewegt sich'
        if k != 'nackenseite':
            await pg.click('#dlg [data-a="mob.lib"]')
    await pg.click('#dlg [data-a="mob.one"]'); await pg.wait_for_selector('.player'); assert await pg.inner_text('.pl-name') == 'Nacken seitlich' and await pg.locator('.pl-list li').count() == 1; await pg.clock.run_for(1500); await fits(pg, 'nur diese'); await shot(pg, 'timer' + tag)
    assert not errs, errs; await b.close()


async def training(p):
    """Zusammenfassung nach dem Krafttraining zeigt auf den Abend; „Gleich jetzt“ startet sofort. Alte Zusammenfassungen ohne."""
    b, pg, errs = await fresh(p, at(17), hash='#/training')
    await pick_plan(pg, 'A'); await pg.click('[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.exb'); assert await pg.evaluate('window.__wake.on') == (1 if await st(pg, '.settings.wakeLock') else 0)
    await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(60); await pg.click('.session-head button[data-a="session.finish"]'); await pg.wait_for_selector('#dlg .mob-after')
    t = await pg.inner_text('#dlg .mob-after'); assert 'Vor dem Schlafen: Hüftbeuger und Brust, 10 Minuten.' in t and 'Gleich jetzt' in t, t; await fits(pg, 'Zusammenfassung')
    await pg.click('#dlg [data-a="mob.go"]'); await pg.wait_for_selector('.player'); assert 'Pause' in await pg.inner_text('.pl-main') and not await pg.evaluate("document.querySelector('#dlg').open")
    await pg.click('[data-a="pl.stop"]'); await pg.wait_for_selector('#mob-build'); await pg.clock.set_system_time(at(17, 0, 31)); await go(pg, '#/training/verlauf', '[data-a="summary.open"]'); await pg.click('[data-a="summary.open"]'); await pg.wait_for_selector('#dlg .sum-head'); assert await pg.locator('#dlg .mob-after').count() == 0, 'nur am selben Tag'
    await pg.keyboard.press('Escape'); await go(pg, '#/einstellungen', '[data-a="about.tap"]'); t = await pg.inner_text('[data-a="about.tap"]'); assert 'Zuletzt neu: ' in t
    assert not errs, errs; await b.close()


async def laptop(p):
    for dark in (False, True):
        b, pg, errs = await fresh(p, at(21), dark=dark, w=1440, h=900, mobile=False); t = '-dunkel' if dark else ''
        await pg.wait_for_selector(DEHN); await fits(pg, 'Heute am Laptop', 1440); await shot(pg, 'laptop-heute' + t)
        await go(pg, '#/training/zuhause', '#mob-build'); await fits(pg, 'Zuhause am Laptop', 1440); await shot(pg, 'laptop-zuhause' + t)
        await pg.click('[data-a="st.start"]'); await pg.wait_for_selector('.player'); await run(pg, 3); await fits(pg, 'Timer am Laptop', 1440)
        # Wer Bewegung im System reduziert hat, sieht die Endstellung ohne Animation
        await pg.emulate_media(reduced_motion='reduce'); await pg.clock.run_for(200); a = await pg.evaluate("document.querySelector('.mob-stage svg').innerHTML"); await pg.clock.run_for(1500); assert a == await pg.evaluate("document.querySelector('.mob-stage svg').innerHTML")
        await shot(pg, 'laptop-timer' + t)
        assert not errs, errs; await b.close()


async def sperre(p):
    """Web-Build: Läuft eine Einheit, öffnet die App nach der Wartezeit ohne Fingerabdruck beim Timer, alles andere sperrt."""
    srv = serve(ROOT / 'dist' / 'web', 8796); today = datetime.date.today().isoformat(); now = int(time.time() * 1000)
    seed = json.loads((ROOT / 'tests' / 'fixtures' / 'test-seed.json').read_text(encoding='utf-8')); seed['meta'] = {'setup': today}
    seed['mob'] = {'active': {'art': 'halten', 'kind': 'abend', 'title': 'Hüftbeuger', 'date': today, 'start': now - 300000, 'upd': now - 120000, 'items': [{'ex': 'hueftbeuger', 'n': 2, 'sec': 45, 'side': True}], 'zones': ['hueft'], 'k': 1, 'ph': 'halt', 'left': 20, 'held': {'hueft': [45, 25]}, 'did': {'hueftbeuger': 70}, 'work': 70, 'kraft': 0, 'act': 90}}
    old = json.loads(json.dumps(seed)); old['mob']['active']['start'] = now - 90 * 60000
    b, ctx, pg, errs = await setup(p, w=W, h=H, mobile=True)
    for state, offen in ((seed, True), (old, False)):
        pg2 = await ctx.new_page(); e2 = []; pg2.on('pageerror', lambda e: e2.append(str(e)))
        await pg2.add_init_script("try { if (!sessionStorage.getItem('x')) { localStorage.clear(); localStorage.setItem('haltung.v1', %s); localStorage.setItem('chrisos.lock', JSON.stringify({ id: 'AAAA', at: '2026-01-01' })); sessionStorage.setItem('x', '1'); } } catch (e) {}" % json.dumps(json.dumps(state)))
        await pg2.goto('http://localhost:8796/#/heute'); await pg2.wait_for_timeout(1200); zu = "document.documentElement.classList.contains('is-locked')"
        if offen:
            assert not await pg2.evaluate(zu) and await pg2.evaluate('location.hash') == '#/training/dehnen' and await pg2.evaluate('Lock.limited()') and await pg2.inner_text('.mob-side') == 'Rechtes Knie am Boden'
            await pg2.click('.pl-main'); await pg2.wait_for_timeout(400); await pg2.click('[data-a="pl.stop"]'); await pg2.wait_for_selector('.done-card'); assert not await pg2.evaluate(zu), 'der Abschluss gehört dazu'
            await pg2.evaluate("location.hash = '#/training/trainer'"); await pg2.wait_for_timeout(300); assert await pg2.evaluate(zu), 'ohne Krafttraining öffnet nur der Timer'
        else:
            assert await pg2.evaluate(zu), 'nach einer Stunde normale Sperre'
        assert not e2, e2; await pg2.close()
    await b.close(); srv.shutdown()


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        for f in (abend, ablauf, aendern, buero, training, laptop, sperre):
            await f(p); print('ok', f.__name__, flush=True)
        for dark in (False, True):
            await zuhause(p, dark); print('ok zuhause', 'dunkel' if dark else 'hell', flush=True)
    print('v232: alles grün')

if __name__ == '__main__':
    asyncio.run(main())
