"""Version 2.35. Heute und Ruhe bei 360 px (K89 Etappe 1, K90 bis K92): Heute zeigt morgens Wetter, Figur und höchstens fünf
Punkte, abends Dehnen und das Outfit für morgen; alles mit einem Tipp erledigt und zurückgenommen. „Alles gut?“, danach das
Befinden (morgens von gestern). Medikamente zum Abhaken. Keine Zahlen im Menü. Ausgeschaltete Bereiche verschwinden samt Adresse
und kommen mit allen Einträgen zurück. Jede Seite: die Hauptsache oben, wenig Wörter, nichts ragt heraus, zu und aufgeklappt,
hell und dunkel, Handy und PC. Web-Build: Medikamente und Arzttermine als Nachricht, „Genommen“ hakt ab, Namen auf Wunsch
verdeckt, der Server erfährt nur Uhrzeiten. Ohne Konsolenfehler."""
import asyncio, datetime, functools, http.server, json, pathlib, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import v234
from run import async_playwright, setup, URL, UNFOLD
from dichte import COUNT, PAGES
from serve_web import rules
from v225 import OVER

ROOT, SHOTS = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path('/tmp/v235')
W, H = 360, 780
D = 'window.HaltungDebug'
TAG = datetime.date.today()
WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
at = lambda h, m=0: datetime.datetime.combine(TAG, datetime.time(h, m))
iso = lambda n: (TAG + datetime.timedelta(days=n)).isoformat()
# Ein Tag, an dem viel ansteht: Pflege, Medikamente, Vorsorge, Folgepunkt, Rückblick fällt je nach Wochentag dazu
VIEL = """E.initGrooming(S, t); Object.assign(S.meta.dismissed = S.meta.dismissed || {}, { welcome: true, careStart: true });
  S.grooming.tasks.filter(x => x.slot === 'rhythmus' || x.slot === 'vorsorge').forEach(x => { x.every = Math.max(3, x.every); x.weekend = false; S.grooming.last[x.id] = E.addDays(t, -1); }); S.grooming.last.bart = E.addDays(t, -4); S.grooming.last.naegel = E.addDays(t, -9);
  S.health.days = {}; S.training.sessions = []; S.training.routineLog = [];
  S.health.meds = [{ id: 'm-a', name: 'Testmittel', dose: '2 Stück', times: ['07:00', '19:00'], start: E.addDays(t, -2), end: E.addDays(t, 5), stopped: null, note: 'zum Essen' }];
  S.health.vorsorge.find(v => v.id === 'zahn').last = '2025-01-10'; S.health.followups = [{ id: 'f1', doc: '', by: E.addDays(t, 2), text: 'Befund abholen' }];"""


async def st(pg, what=''): return json.loads(await pg.evaluate(f"JSON.stringify({D}.state{what} ?? null)"))


async def change(pg, js):
    await pg.evaluate(f"(() => {{ const S = {D}.state, E = {D}.E, t = E.today(); {js}; localStorage.setItem('haltung.v1', JSON.stringify(S)); {D}.render(); }})()"); await pg.wait_for_timeout(80)


async def go(pg, h, sel='#view .page', wait=150):
    await pg.evaluate(f"location.hash = '{h}'"); await pg.wait_for_selector(sel); await pg.wait_for_timeout(wait)


async def tap(pg, sel, wait=80): await pg.click(sel); await pg.wait_for_timeout(wait)


async def rows(pg): return await pg.eval_on_selector_all('.day-row', "L => L.map(e => e.dataset.row || 'mehr')")


async def fits(pg, what, w=W):
    o = await pg.evaluate(OVER, w); assert o['sw'] <= w + 1 and not o['bad'] and not o['tight'], (what, o)


async def fresh(p, when, dark=False, w=W, h=H, mobile=True, prep=VIEL, hash='#/heute'):
    b, ctx, pg, errs = await setup(p, w=w, h=h, mobile=mobile, dark=dark, unfold=False)
    await pg.clock.install(time=when); await pg.goto(URL + hash); await pg.wait_for_selector('#view .page'); await change(pg, prep); await pg.reload(); await pg.wait_for_selector('#view .page'); await pg.wait_for_timeout(250)
    return b, pg, errs


async def morgens(p, dark):
    b, pg, errs = await fresh(p, at(7, 30), dark); tag = '-dunkel' if dark else ''
    assert await pg.inner_text('.page-title') == WD[TAG.weekday()] and 'Grad' in await pg.inner_text('.page-sub')
    assert await pg.evaluate("document.querySelector('.day-fit .fig') && document.querySelector('.day-fit').compareDocumentPosition(document.querySelector('.day-list')) === Node.DOCUMENT_POSITION_FOLLOWING"), 'die Figur steht über den Punkten'
    L = await rows(pg); assert L[-2:] == ['mehr', 'food'], L; assert len([k for k in L if k not in ('food', 'done', 'mehr')]) <= 5, L
    assert 'med-m-a-07:00' in L and 'care-bart' in L and 'checkin' in L and 'stretch' not in L and 'med-m-a-19:00' not in L, L
    assert await pg.locator('#view p:not(.page-sub):not(.day-alert)').count() == 0, 'keine Absätze'
    assert (await pg.inner_text('.tabbar')).split() == ['Heute', 'Training', 'Gesundheit', 'Pflege', 'Outfit', 'Mehr'] and await pg.locator('[data-badge], .badge').count() == 0, 'keine Zahlen im Menü'
    await fits(pg, 'Heute morgens'); await pg.screenshot(path=str(SHOTS / f'morgens{tag}.png'), full_page=True)
    # Medikament: Uhrzeit und Menge stehen dabei, ein Tipp hakt ab, in „Ansehen“ geht es zurück
    assert '7:00 Uhr, 2 Stück' in await pg.inner_text('[data-row^="med-"]'); await tap(pg, '[data-row^="med-"] .day-tick'); assert (await st(pg, '.health.intake'))[iso(0)]['m-a']['07:00'] and 'med-m-a-07:00' not in await rows(pg)
    assert '1 erledigt' in await pg.inner_text('[data-row="done"]'); await tap(pg, '[data-row="done"] .day-act'); assert 'Testmittel 07:00' in await pg.inner_text('.day-done'); await fits(pg, 'Erledigtes'); await tap(pg, '.day-done .day-tick'); assert 'med-m-a-07:00' in await rows(pg)
    # Pflege: abhaken; der Name klappt auf, was man dazu braucht
    await tap(pg, '[data-row="care-bart"] .day-name'); assert await pg.locator('[data-row="care-bart"] .how-text').count() == 1 and 'Diesmal auslassen' in await pg.inner_text('[data-row="care-bart"]'); await fits(pg, 'Pflege aufgeklappt')
    await tap(pg, '[data-row="care-bart"] .day-tick'); assert (await st(pg, '.grooming.last'))['bart'] == iso(0) and 'care-bart' not in await rows(pg)
    # K91: „Alles gut?“ mit einem Tipp, dann das Befinden von gestern; beides mit Rückgängig
    assert 'Alles gut?' in await pg.inner_text('[data-row="checkin"]'); await tap(pg, '[data-row="checkin"] .day-tick'); x = (await st(pg, '.health.days'))[iso(0)]; assert x['none'] is True and not x['sym'], x
    assert 'Befinden gestern' in await pg.inner_text('[data-row="mood"]') and await pg.locator('.day-scale button').count() == 5; await fits(pg, 'Befinden')
    await tap(pg, '#toast [data-a="toast.undo"]'); assert 'checkin' in await rows(pg) and 'mood' not in await rows(pg); await tap(pg, '[data-row="checkin"] .day-tick')
    await tap(pg, '.day-scale [data-v="4"]'); assert (await st(pg, '.health.days'))[iso(-1)]['mood'] == 4 and 'mood' not in await rows(pg) and 'Befinden gestern: 4 von 5' in await pg.inner_text('#toast')
    await tap(pg, '#toast [data-a="toast.undo"]'); assert 'mood' in await rows(pg); await tap(pg, '[data-row="mood"] .day-act'); assert await pg.locator('#fold-checkin .tzseg').count() == 1, '„Mehr“ öffnet den ganzen Check-in'; await fits(pg, 'Check-in offen')
    await tap(pg, '#fold-checkin [data-a="hc.sym"][data-k="kopf"]'); await tap(pg, '[data-row="checkin"] .day-act'); assert 'checkin' not in await rows(pg) and 'mood' in await rows(pg), 'mit Beschwerden erledigt, das Befinden bleibt offen'
    # Mittags fragt es nach heute
    await pg.clock.set_system_time(at(13)); await pg.evaluate(f'{D}.render()'); assert 'Befinden heute' in await pg.inner_text('[data-row="mood"]'); await tap(pg, '.day-scale [data-v="5"]'); assert (await st(pg, '.health.days'))[iso(0)]['mood'] == 5
    # Outfit: die Figur führt zur Seite, „Ziehe ich an“ nimmt sie von Heute
    await tap(pg, '.day-fit'); await pg.wait_for_selector('.board [data-a="wear"]'); await fits(pg, 'Outfit'); await tap(pg, '.board [data-a="wear"]'); await go(pg, '#/heute'); assert await pg.locator('.day-fit').count() == 0 and await pg.locator('[data-row="done"]').count() == 1
    assert not errs, errs; await b.close()


async def abends(p, dark):
    b, pg, errs = await fresh(p, at(19, 30), dark); tag = '-dunkel' if dark else ''
    assert await pg.inner_text('.page-title') == WD[TAG.weekday()] + 'abend' and await pg.locator('.page-sub').count() == 0
    L = await rows(pg); assert 'stretch' in L and 'med-m-a-07:00' in L and 'med-m-a-19:00' in L and not [k for k in L if k.startswith(('vs-', 'fu-'))], L
    assert await pg.evaluate("document.querySelector('.day-list').compareDocumentPosition(document.querySelector('.day-fit')) === Node.DOCUMENT_POSITION_FOLLOWING") and (await pg.inner_text('.day-fit')).startswith('Morgen'), 'das Outfit für morgen steht unten'
    await fits(pg, 'Heute abends'); await pg.screenshot(path=str(SHOTS / f'abends{tag}.png'), full_page=True)
    # Was tagsüber zu tun ist, wartet hinter „weitere“
    await tap(pg, '.day-rest'); L = await rows(pg); assert 'vs-zahn' in L and 'fu-f1' in L and 'mehr' not in L, L; await fits(pg, 'alles offen')
    # Spät am Abend kein Training mehr, die Figur führt zum Outfit für morgen
    await pg.clock.set_system_time(at(21, 30)); await pg.evaluate(f'{D}.render()'); assert 'training' not in await rows(pg); await tap(pg, '.day-fit'); await pg.wait_for_selector('.board'); assert (await pg.inner_text('.fit-s')).startswith('Morgen')
    assert not errs, errs; await b.close()


async def bereiche(p):
    """K90: Experimente, Inspiration und Einkaufslisten sind aus, bis man sie einschaltet; was eingetragen war, ist noch da."""
    prep = VIEL + "; delete S.settings.areas; S.health.exps = [window.Exp.create({ tpl: 'kaffee', days: 14, start: 'heute' }, S.health.profile, E.addDays(t, -3), 'x1')]; S.health.exps[0].log[E.addDays(t, -2)] = true; S.trips = [{ id: 't1', name: 'Städtetrip', loc: null, kind: 'privat', from: E.addDays(t, 1), to: E.addDays(t, 4), occ: {}, wx: null, packed: {}, extra: [], created: Date.now() }]"
    b, pg, errs = await fresh(p, at(9), prep=prep); tabs = lambda: pg.eval_on_selector_all('nav.tabs a', 'L => L.map(e => e.textContent)')
    assert 'trip' in await rows(pg)
    for h, weg in (('#/gesundheit', 'Experimente'), ('#/outfit', 'Inspiration'), ('#/outfit', 'Einkauf')):
        await go(pg, h); T = await tabs(); assert weg not in T and len(T) >= 4, (h, T)
    await go(pg, '#/pflege'); assert await tabs() == [], 'ein Reiter allein braucht keine Leiste'
    for h in ('#/gesundheit/experimente', '#/outfit/inspiration', '#/outfit/einkauf', '#/pflege/einkauf'):
        await go(pg, h); assert await pg.locator('.exp-card, .exp-start, .idea, .shop-list, [data-prod]').count() == 0, h; await fits(pg, h)
    await go(pg, '#/gesundheit'); assert await pg.locator('.exp-row').count() == 0, 'keine Frage zum Experiment'
    await go(pg, '#/einstellungen'); assert await pg.inner_text('[data-fold="set-areas"] .fold-state') == '3 ausgeschaltet'; await tap(pg, 'button.fold-head[data-k="set-areas"]'); await fits(pg, 'Bereiche'); await pg.screenshot(path=str(SHOTS / 'bereiche.png'))
    sw = lambda k: pg.locator(f'[data-a="area"][data-k="{k}"]')
    assert {k: await sw(k).get_attribute('aria-checked') for k in ('exp', 'inspiration', 'einkauf', 'reisen', 'rueckblick', 'erholung', 'ki', 'puls', 'google', 'analyse')} == {'exp': 'false', 'inspiration': 'false', 'einkauf': 'false', 'reisen': 'true', 'rueckblick': 'true', 'erholung': 'true', 'ki': 'true', 'puls': 'true', 'google': 'true', 'analyse': 'true'}
    for k in ('exp', 'inspiration', 'einkauf'): await sw(k).click(); await pg.wait_for_timeout(60)
    assert await pg.inner_text('[data-fold="set-areas"] .fold-state') == 'alle an'
    await go(pg, '#/gesundheit/experimente', '.exp-card'); assert 'Experimente' in await tabs() and (await st(pg, '.health.exps[0].log')) == {iso(-2): True}, 'nichts verloren'
    await go(pg, '#/outfit'); T = await tabs(); assert 'Inspiration' in T and 'Einkauf' in T, T; await go(pg, '#/pflege'); assert await tabs() == ['Erinnerungen', 'Einkaufsliste']
    # Auch alles andere lässt sich ausschalten: Reisen verschwinden von Heute und aus dem Outfit
    await go(pg, '#/einstellungen'); await sw('reisen').click(); await pg.wait_for_timeout(60); await go(pg, '#/heute'); assert 'trip' not in await rows(pg); await go(pg, '#/outfit'); assert 'Reisen' not in await tabs() and len(await st(pg, '.trips')) == 1
    assert not errs, errs; await b.close()


# Wörter und Tippflächen auf dem ersten Bildschirm (390 x 844), wie tests/dichte.py zählt; mit etwas Luft über dem Stand von 2.35
BUDGET = {'heute': (55, 22), 'training': (60, 24), 'training/trainer': (75, 26), 'training/zuhause': (65, 32), 'training/ernaehrung': (50, 31), 'gesundheit': (50, 43), 'pflege': (90, 28), 'outfit': (45, 20), 'einstellungen': (65, 20)}


async def seiten(p, dark):
    """Alle Seiten zu und mit allen Zeilen offen: nichts ragt heraus; Hauptseiten bleiben im Budget, die Hauptsache steht oben."""
    b, pg, errs = await fresh(p, at(12), dark, w=390 if not dark else W, h=844 if not dark else H); w = 390 if not dark else W
    for h in PAGES:
        await go(pg, '#/' + h, wait=200); await fits(pg, h + ', zu', w)
        if not dark and h in BUDGET:
            await pg.evaluate('window.scrollTo(0, 0)'); v = await pg.evaluate(COUNT); assert v[0] <= BUDGET[h][0] and v[1] <= BUDGET[h][1], (h, v, BUDGET[h])
    await go(pg, '#/training', '.plan-card'); r = await pg.evaluate("document.querySelector('.hero [data-a=\"session.start\"]').getBoundingClientRect().bottom"); assert r < 420, ('Starten steht oben', r)
    await pg.evaluate(UNFOLD); await pg.reload(); await pg.wait_for_selector('#view .page')
    for h in PAGES: await go(pg, '#/' + h, wait=200); await fits(pg, h + ', offen', w)
    # Fortschritt: eine andere Übung wählen (Auswahlfeld statt Knöpfen)
    await change(pg, "S.training.sessions = [1, 2].map(k => ({ id: 's' + k, date: E.addDays(t, -k * 3), plan: 'A', name: 'A', entries: ['legpress', 'chestpress'].map(ex => ({ ex, sets: [{ kg: 20 + k, reps: 10, done: true }] })) }))"); await go(pg, '#/training/fortschritt', '[data-c="prog"]')
    for ex in ('chestpress', 'legpress'):
        await pg.select_option('[data-c="prog"]', ex); await pg.wait_for_timeout(80); assert await pg.input_value('[data-c="prog"]') == ex and (await pg.evaluate(f"{D}.state.training.exercises['{ex}'].name")) in await pg.get_attribute('.chart[data-id="ex"]', 'aria-label')
    assert not errs, errs; await b.close()


async def pc(p):
    for dark in (False, True):
        b, pg, errs = await fresh(p, at(8), dark, w=1280, h=860, mobile=False)
        for h in ('heute', 'training', 'gesundheit', 'pflege', 'outfit', 'outfit/schrank', 'einstellungen'):
            await go(pg, '#/' + h); await fits(pg, h + ' am PC', 1280); w = await pg.evaluate("document.querySelector('#view .page').getBoundingClientRect().width"); assert w <= 721 or h == 'outfit/schrank', (h, w)
        assert await pg.locator('.rail .badge').count() == 0; await go(pg, '#/heute'); await pg.screenshot(path=str(SHOTS / f'pc{"-dunkel" if dark else ""}.png')); assert not errs, errs; await b.close()


async def nachrichten(p):
    """K92 im Web-Build, zugestellt an den echten Service Worker; der Push-Dienst ist nachgestellt wie in v234."""
    P, ORG = v234, v234.ORG; site = ROOT / 'dist' / 'web'; SHOTS.mkdir(exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', P.PORT), functools.partial(P.Api, directory=str(site), rules=rules(site))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    prep = P.NOW + """S.grooming.tasks.forEach(x => { S.grooming.last[x.id] = t; }); S.health.intake = {}; S.health.meds = [{ id: 'm-a', name: 'Testmittel', dose: '2 Stück', times: [hm], start: t, end: null, stopped: null, note: '' }, { id: 'm-b', name: 'Zweitmittel', dose: '1 Stück', times: [hm], start: t, end: null, stopped: null, note: '' }];
      S.health.appts.push({ id: 'a-neu', doc: S.health.doctors[0].id, date: E.addDays(t, 1), time: '09:30', reason: 'Geheimer Grund' });"""
    ph = await P.Phone(b).open(prep=prep); pg = ph.pg; hm = (await st(pg, '.health.meds[0].times'))[0]; doc = await st(pg, '.health.doctors[0].title'); zeig = str(int(hm[:2])) + hm[2:]
    await P.go(ph, '#/einstellungen', '#rm-panel'); assert [await pg.get_attribute(f'[data-a="rm.flag"][data-k="{k}"]', 'aria-checked') for k in ('meds', 'appt', 'names')] == ['true'] * 3 and 'am Vorabend um 21:00' in await pg.inner_text('#rm-panel'); await ph.fits('Schalter')
    await pg.locator('#rm-panel').screenshot(path=str(SHOTS / 'erinnerungen.png')); await ph.on()
    c = P.CALLS[0]; assert hm in c['times'] and '21:00' in c['times'], c; assert not any(w in json.dumps(P.CALLS) for w in ('mittel', 'Stück', doc, 'Geheim', 'm-a', 'a-neu')), 'der Server erfährt nur Uhrzeiten'
    L = {x[0]: x[1:] for x in await ph.push(1)}; m = L['rm-med-' + hm.replace(':', '')]; assert m == ['Testmittel und Zweitmittel', f'Medikamente, {zeig} Uhr', ['Alle genommen']], L
    assert not any('Stück' in json.dumps(v, ensure_ascii=False) or 'Geheim' in json.dumps(v) for v in L.values()), 'nie eine Menge, nie der Grund'
    # „Alle genommen“ trägt die Einnahmen ein, ohne die Seite zu wechseln
    await ph.click('rm-med-' + hm.replace(':', ''), 'done'); await P.until(lambda: pg.evaluate(f"(() => {{ const I = {D}.state.health.intake[{D}.E.today()] || {{}}; return !!((I['m-a'] || {{}})['{hm}'] && (I['m-b'] || {{}})['{hm}']); }})()"), 'eingetragen')
    assert 'Testmittel und Zweitmittel genommen' in await pg.inner_text('#toast') and await pg.evaluate('location.hash') == '#/einstellungen'
    # Der Termin am Vorabend, aus demselben Plan
    say = lambda: pg.evaluate("async () => { const p = await window.Remind.kv('plan'), d = new Date(); d.setHours(21, 1, 0, 0); return window.Remind.compose(p, d, '').filter(n => /^rm-appt/.test(n.tag)).map(n => [n.title, n.body]); }")
    assert (await say())[0][0] == f'Morgen um 9:30 Uhr: {doc}', await say()
    # Namen verdecken: Plan und Nachricht zeigen nur noch „Medikament“ und „Arzttermin“
    await tap(pg, '[data-a="rm.flag"][data-k="names"]'); await ph.state('S.health.intake = {}'); await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    async def verdeckt(): q = await ph.kv('plan'); return q['names'] is False and not q['meds']['done']
    await P.until(verdeckt, 'Plan ohne Namen'); assert await say() == [['Morgen um 9:30 Uhr: Arzttermin', '']]
    L = {x[0]: x[1:] for x in await ph.push(1)}; assert L['rm-med-' + hm.replace(':', '')] == ['2 Medikamente', f'{zeig} Uhr', ['Alle genommen']], L
    # In der App abgehakt: die Nachricht am Handy verschwindet von selbst
    await P.go(ph, '#/heute', '[data-row^="med-"]')
    for _ in range(2): await tap(pg, '[data-row^="med-"] .day-tick')
    async def weg(): return not [x for x in await ph.shown() if x[0].startswith('rm-med')]
    await P.until(weg, 'Nachricht geschlossen')
    # Medikamente aus: die Uhrzeit wird abgemeldet, die Zeile auf Heute bleibt
    P.CALLS.clear(); await P.go(ph, '#/einstellungen', '#rm-panel'); await tap(pg, '[data-a="rm.flag"][data-k="meds"]')
    async def ab(): return P.CALLS and P.CALLS[-1]['a'] == 'set' and P.CALLS[-1]
    c = await P.until(ab, 'abgemeldet'); assert c['times'] == ['06:00', '21:00'] if hm not in ('06:00', '21:00') else True, c
    await ph.done(); await b.close(); srv.shutdown()


async def main():
    SHOTS.mkdir(exist_ok=True); only = sys.argv[1:]
    parts = [('morgens', lambda p: morgens(p, False)), ('morgens-dunkel', lambda p: morgens(p, True)), ('abends', lambda p: abends(p, False)), ('abends-dunkel', lambda p: abends(p, True)), ('bereiche', bereiche),
             ('seiten', lambda p: seiten(p, False)), ('seiten-dunkel', lambda p: seiten(p, True)), ('pc', pc), ('nachrichten', nachrichten)]
    async with async_playwright() as p:
        for k, f in parts:
            if not only or k in only: await f(p); print('ok', k, flush=True)
    print('v235: alles grün')


if __name__ == '__main__':
    asyncio.run(main())
