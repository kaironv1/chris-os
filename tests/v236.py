"""Version 2.36. Die Startseite nach Wunsch, bei 360 px hell und dunkel: volles Datum; Wetter mit jetzt, gefühlt, Spanne, Regen mit
Uhrzeit, Wind und Sonne, an Bürotagen zwei Orte nebeneinander, abends das von morgen; Ortssuche über Gemeinde und Kreis; die kurze
Abfrage steht immer da, lässt sich ändern und zurücknehmen und bleibt nach dem Neuladen (vor 11 Uhr gelten Energie, Stress und Befinden
für gestern); Beschwerden erst nach einem Tipp; drei Trainingszeilen mit dem Programm, das ansteht, hier und unter Training; kein Essen
auf Heute; die Figur öffnet sich groß, ein Teil zeigt Fotos und Details, Schließen führt zurück. Ohne Konsolenfehler."""
import asyncio, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, fixture, URL
from v235 import D, H, TAG, VIEL, W, WD, at, change, fits, fresh, go, iso, rows, st, tap

SHOTS = pathlib.Path('/tmp/v236')
MON = 'Januar Februar März April Mai Juni Juli August September Oktober November Dezember'.split()
DATUM = f'{TAG.day}. {MON[TAG.month - 1]} {TAG.year}'
# Heute und morgen als Büro (True) oder Homeoffice; der Testplan fürs Büro liegt an einem anderen Ort und ist zwei Grad kälter
plan = lambda heute, morgen: f"S.settings.week[E.weekday(t)] = '{'buero' if heute else 'ho'}'; S.settings.week[E.weekday(E.addDays(t, 1))] = '{'buero' if morgen else 'ho'}';"
CK = ['sleepH', 'sleepQ', 'energy', 'stress', 'breath', 'mood']
text = lambda pg, s: pg.inner_text(s)
cell = lambda k, v: f'[data-ck="{k}"] [data-v="{v}"]'


async def wx(pg):  # je Ort: Name, Grad, Zeilen
    return await pg.eval_on_selector_all('.wx-p', "L => L.map(p => [(p.querySelector('.wx-n') || {}).textContent || '', (p.querySelector('.wx-t') || {}).textContent || '', [...p.querySelectorAll('li')].map(l => l.textContent)])")


async def order(pg):  # Reihenfolge der Teile auf der Seite
    return await pg.eval_on_selector_all('.day-head, .day-fit, .ck, .day-due, .day-train', "L => L.map(e => e.className.split(' ').pop())")


async def heute(p, dark):
    b, pg, errs = await fresh(p, at(7, 30), dark, prep=VIEL + plan(True, False)); tag = '-dunkel' if dark else ''
    # Datum vollständig, zwei Orte nebeneinander mit denselben Zeilen auf gleicher Höhe
    assert (await text(pg, '.page-title'), await text(pg, '.day-head .page-sub')) == (WD[TAG.weekday()], DATUM); L = await wx(pg)
    assert L == [['Musterstadt', '8°', ['Bewölkt, gefühlt 4°', '4° bis 12°', 'Regen 11 bis 16 Uhr, 60 %', 'Wind 14 km/h, Böen 45']], ['Beispieldorf', '6°', ['Bewölkt, gefühlt 2°', '2° bis 10°', 'Regen 11 bis 16 Uhr, 60 %', 'Wind 14 km/h, Böen 45']]], L
    assert await text(pg, '.wx-one') == 'Sonne 8:24 bis 16:31' and await order(pg) == ['day-head', 'day-fit', 'ck', 'day-due', 'day-train'], await order(pg)
    y = await pg.eval_on_selector_all('.wx-l li', 'L => L.map(e => Math.round(e.getBoundingClientRect().top))'); assert y[:4] == y[4:], y
    # Kein Essen, keine Frage „Alles gut?“, höchstens fünf fällige Punkte und „weitere“, drei Trainings
    R = await rows(pg); assert 'food' not in R and R[-3:] == ['training', 'home', 'stretch'] and len(R) - 3 <= 6 and 'med-m-a-07:00' in R, R; assert await pg.locator('.nf-in').count() == 0 and 'Eiweiß' not in await text(pg, '#view')
    # Die Abfrage: sechs Zeilen in seiner Reihenfolge, nichts vorbelegt, jedes Feld groß genug für den Daumen
    assert await pg.eval_on_selector_all('[data-ck]', 'L => L.map(e => e.dataset.ck)') == CK and await pg.locator('.ck [aria-pressed="true"]').count() == 0
    assert (await pg.eval_on_selector_all('.ck-l', "L => L.map(e => e.innerText.replace('\\n', ' '))")) == ['Schlaf', 'Schlafqualität', 'Energie gestern', 'Stress gestern', 'Atem', 'Befinden gestern']
    box = await pg.eval_on_selector_all('.ck-t button', 'L => L.map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; })'); assert len(box) == 26 and min(w for w, _ in box) >= 41 and min(h for _, h in box) >= 44, (min(box), len(box))
    assert await pg.locator('.schip, .tzseg, .none-chip').count() == 0, 'Beschwerden erst nach einem Tipp'
    await fits(pg, 'Heute'); await pg.screenshot(path=str(SHOTS / f'heute{tag}.png'), full_page=True)
    # Schlaf in halben Stunden, von 7 aus; das Feld in der Mitte übernimmt oder löscht
    h = lambda: text(pg, '.ck-h'); assert await h() == '7 h'; await tap(pg, '.ck-h'); assert (await st(pg, '.health.days'))[iso(0)]['sleepH'] == 7
    await tap(pg, cell('sleepH', '0.5')); assert await h() == '7,5 h' and await pg.get_attribute('.ck-h', 'aria-pressed') == 'true'; await tap(pg, cell('sleepH', '-0.5')); await tap(pg, cell('sleepH', '-0.5')); assert await h() == '6,5 h'
    await tap(pg, '.ck-h'); assert (await st(pg, '.health.days'))[iso(0)]['sleepH'] is None and await pg.get_attribute('.ck-h', 'aria-pressed') == 'false'; await tap(pg, cell('sleepH', '0.5')); assert await h() == '7,5 h', 'aus leer beginnt plus bei 7,5'
    # Die anderen fünf; das Wort sagt, was die Zahl heißt; nichts verschiebt sich dabei
    y0 = await pg.evaluate("document.querySelector('.ck-feel').getBoundingClientRect().top + scrollY")
    for k, v in (('sleepQ', 4), ('energy', 2), ('stress', 1), ('mood', 5)): await tap(pg, cell(k, v))
    assert (await pg.eval_on_selector_all('.ck-w', 'L => L.map(e => e.textContent)')) == ['gut', 'gestern wenig', 'gestern ruhig', 'gestern sehr gut'] and abs(await pg.evaluate("document.querySelector('.ck-feel').getBoundingClientRect().top + scrollY") - y0) < 2
    await tap(pg, cell('breath', 1)); assert await pg.locator('.hunger .chip').count() == 1; await tap(pg, '.hunger .chip')
    X = await st(pg, '.health.days'); a, g = X[iso(0)], X[iso(-1)]
    assert (a['sleepH'], a['sleepQ'], a['breath'], a['f'].get('nuechtern')) == (7.5, 4, 1, True) and all(a.get(k) is None for k in ('energy', 'stress', 'mood')) and (g['energy'], g['stress'], g['mood']) == (2, 1, 5), (a, g)
    await fits(pg, 'Abfrage ausgefüllt'); await pg.reload(); await pg.wait_for_selector('.ck'); assert await pg.locator('.ck [aria-pressed="true"]').count() == 7, 'bleibt nach dem Neuladen (sechs Werte und der Hunger)'
    await tap(pg, cell('stress', 1)); assert (await st(pg, '.health.days'))[iso(-1)]['stress'] is None; await tap(pg, cell('stress', 4)); assert await text(pg, '#ck-stress .ck-w') == 'gestern hoch', 'änderbar'
    # „Spürst du was?“: der Kreis heißt nein, ein zweiter Tipp nimmt es zurück; der Name öffnet Tageszeit und Beschwerden
    F = '.ck-feel '; await tap(pg, F + '.day-tick'); x = (await st(pg, '.health.days'))[iso(0)]; assert x['none'] is True and not x['sym'] and 'Keine Beschwerden' in await text(pg, F) and await pg.locator('.schip').count() == 0
    await tap(pg, F + '.day-tick'); assert not (await st(pg, '.health.days'))[iso(0)]['none'] and 'Keine Beschwerden' not in await text(pg, F)
    await tap(pg, F + '.day-name'); assert await pg.locator('.schip').count() >= 9 and await pg.locator('.tzseg button').count() == 5; assert len(set(await pg.eval_on_selector_all('.tzseg button', 'L => L.map(e => Math.round(e.getBoundingClientRect().top))'))) == 1, 'Tageszeiten in einer Zeile'
    await fits(pg, 'Beschwerden offen'); await tap(pg, F + '[data-a="hc.sym"][data-k="hals_kratzen"]'); await pg.locator('.ck').screenshot(path=str(SHOTS / f'beschwerden{tag}.png'))
    await tap(pg, F + '.day-name'); assert 'Halskratzen leicht' in await text(pg, F) and await pg.locator(F + '.day-tick').count() == 0 and await pg.locator('.schip').count() == 0, 'zu, der Stand in Worten'; assert 'Achtung' in await text(pg, '.day-alert'); assert 'lieber locker' in await text(pg, '[data-row="training"]')
    # Mittags gilt alles für heute; der Regen läuft schon
    await pg.clock.set_system_time(at(13, 5)); await pg.evaluate(f'{D}.render()'); assert 'gestern' not in await text(pg, '.ck') and await pg.locator('[data-ck="mood"] [aria-pressed="true"]').count() == 0; await tap(pg, cell('mood', 3)); assert (await st(pg, '.health.days'))[iso(0)]['mood'] == 3
    assert (await wx(pg))[0][2][2] == 'Regen bis 16 Uhr, 60 %', await wx(pg)
    # Erledigtes: Abfrage und Training stehen nur in ihren eigenen Zeilen
    await tap(pg, '[data-row^="med-"] .day-tick'); assert '1 erledigt' in await text(pg, '[data-row="done"]')
    assert not errs, errs; await b.close()


async def abends(p, dark):
    b, pg, errs = await fresh(p, at(19, 30), dark, prep=VIEL + plan(False, True)); tag = '-dunkel' if dark else ''; mor = WD[(TAG.weekday() + 1) % 7]
    assert await text(pg, '.page-title') == WD[TAG.weekday()] and await text(pg, '.day-head .page-sub >> nth=0') == DATUM and await text(pg, '.wx-now') == 'Jetzt 8°, gefühlt 4°, bewölkt' and await text(pg, '.wx-day') == 'Morgen, ' + mor
    L = await wx(pg); assert L[0][:2] == ['Musterstadt', '3° bis 11°'] and L[1][:2] == ['Beispieldorf', '1° bis 9°'] and L[0][2] == ['Bewölkt, gefühlt 6°', '', 'Regen 11 bis 16 Uhr, 60 %', 'Wind bis 22 km/h, Böen 45'], L
    assert await order(pg) == ['day-head', 'ck', 'day-due', 'day-train', 'day-fit'] and (await text(pg, '.day-fit')).startswith('Morgen') and '°' not in await text(pg, '.day-fit'); await fits(pg, 'abends'); await pg.screenshot(path=str(SHOTS / f'abends{tag}.png'), full_page=True)
    # Dehnen: der Name zeigt die Begründung, kürzer geht, „Schon gemacht“ trägt es ein und die Zeile bleibt mit Haken stehen
    Z = '[data-row="stretch"]'; assert '10 Minuten, ' in await text(pg, Z); await tap(pg, Z + ' .day-name'); await tap(pg, Z + ' [data-a="mob.less"]'); assert '5 Minuten, ' in await text(pg, Z); await fits(pg, 'Dehnen offen')
    await tap(pg, Z + ' [data-a="day.stretch"]'); assert 'erledigt' in await text(pg, Z) and await pg.locator(Z + ' i.on').count() == 1 and await pg.locator(Z + ' .day-act').count() == 0 and len(await st(pg, '.training.routineLog')) == 1
    # Ein Ort: alles untereinander, die Sonne als letzte Zeile
    await change(pg, plan(False, False)); L = await wx(pg); assert len(L) == 1 and L[0][0] == '' and L[0][2][-1] == 'Sonne 8:24 bis 16:31' and await pg.locator('.wx-one').count() == 0; await fits(pg, 'ein Ort')
    await pg.clock.set_system_time(at(12)); await pg.evaluate(f'{D}.render()'); L = await wx(pg); assert L == [['', '10°', ['Regen, gefühlt 7°', '4° bis 12°', 'Regen bis 16 Uhr, 60 %', 'Wind 16 km/h, Böen 45', 'Sonne 8:24 bis 16:31']]], ('der gemessene Wert ist nicht von jetzt, also gilt die Vorhersage der Stunde', L); await fits(pg, 'ein Ort mittags')
    assert not errs, errs; await b.close()


# Erfundene Orte: Der Dienst kennt nur den Namen, nicht die Gemeinde
ORT = lambda i, name, a4, a3, lat, lon, a1='Hessen', land='Deutschland': {'id': i, 'name': name, 'latitude': lat, 'longitude': lon, 'country': land, 'admin1': a1, 'admin3': a3, 'admin4': a4}
ORTE = [ORT(100 + i, 'Beispielheim', f'Gemeinde {i}', f'Kreis {i}', 48 + i / 4, 10 + i / 5, 'Bayern') for i in range(11)] + [ORT(2, 'Beispielheim', 'Mustergrund', 'Muster-Tal-Kreis', 51.2888, 10.3734), ORT(3, 'Beispielheim', 'Tirolien', None, 47.3, 11.4, 'Tirol', 'Österreich')]


async def orte(p):
    """Bürotag ohne Büro-Ort: Die Zeile öffnet die Suche. Gemeinde und Kreis zählen mit, der Nächste steht oben; ohne Netz sagt sie es."""
    b, pg, errs = await fresh(p, at(9), prep=VIEL + plan(True, True) + 'S.settings.office = null;'); asked = []; netz = {'da': True}
    async def geo(route):
        q = re.search(r'[?&]name=([^&]*)', route.request.url); from_de = 'countryCode=DE' in route.request.url
        name = __import__('urllib.parse', fromlist=['x']).unquote(q[1]); asked.append(name)
        if not netz['da']: await route.abort(); return
        L = [o for o in ORTE if o['name'].lower().startswith(name.lower()) and (not from_de or o['country'] == 'Deutschland')]
        await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'results': L} if L else {'generationtime_ms': 0.1}))
    await pg.context.route('https://geocoding-api.open-meteo.com/**', geo)
    assert len(await wx(pg)) == 1 and await text(pg, '.wx-set') == 'Büro-Ort fürs Wetter eintragen'; await fits(pg, 'ohne Büro-Ort'); await tap(pg, '.wx-set'); assert 'Büro-Ort' in await text(pg, '.sheet-title')
    async def suche(q): await pg.fill('#loc-q', q); await pg.press('#loc-q', 'Enter'); await pg.wait_for_function("!/Suche …/.test(document.querySelector('#loc-res').textContent)"); await pg.wait_for_timeout(60); return await pg.eval_on_selector_all('.loc-list li', "L => L.map(e => [e.querySelector('.check-name').textContent, e.querySelector('.check-meta').textContent])")
    L = await suche('Beispielheim'); assert len(L) == 8 and L[0] == ['Beispielheim', 'Mustergrund, Muster-Tal-Kreis, Hessen, 61\u00a0km Luftlinie'], L[0]; assert 'Alle 13 zeigen' in await text(pg, '#loc-res') and 'Gemeinde oder den Kreis' in await text(pg, '#loc-res'); await fits(pg, 'Ortsliste')
    await pg.locator('#dlg').screenshot(path=str(SHOTS / 'ortssuche.png')); await tap(pg, '[data-a="loc.all"]'); assert await pg.locator('.loc-list li').count() == 13 and 'Tirol, Österreich' in await text(pg, '.loc-list li:last-child')
    for q in ('Mustergrund Beispielheim', 'Beispielheim Mustergrund', 'Beispielheim im Mustergrund', 'Beispielheim Muster-Tal'): assert await suche(q) == [['Beispielheim', 'Mustergrund, Muster-Tal-Kreis, Hessen, 61\u00a0km Luftlinie']], q
    assert len(await suche('Beispielheim Nirgendwo')) == 8 and 'Zusammen passt das zu keinem Ort' in await text(pg, '#loc-res'); assert await suche('Nirgendwo') == [] and 'Kein Ort gefunden' in await text(pg, '#loc-res')
    netz['da'] = False; assert await suche('Beispielheim') == [] and 'braucht eine Internetverbindung' in await text(pg, '#loc-res'); netz['da'] = True
    await suche('Mustergrund Beispielheim'); await tap(pg, '[data-a="loc.pick"]', 400); assert await st(pg, '.settings.office') == {'name': 'Beispielheim (Mustergrund)', 'lat': 51.2888, 'lon': 10.3734}
    L = await wx(pg); assert [x[0] for x in L] == ['Musterstadt', 'Beispielheim'] and L[1][1] == '6°' and await pg.locator('.wx-set').count() == 0, L; await fits(pg, 'zwei Orte'); await pg.screenshot(path=str(SHOTS / 'buero.png'))
    # Dieselbe Suche für Reisen, dort die ganze Welt
    await go(pg, '#/outfit/reisen'); await tap(pg, '[data-a="trip.new"]'); await pg.fill('#trip-q', 'Beispielheim Tirol'); await pg.press('#trip-q', 'Enter'); await pg.wait_for_selector('#trip-res [data-a="trip.loc"]'); await tap(pg, '#trip-res [data-a="trip.loc"]'); assert 'Gewählt: Beispielheim (Tirol), Österreich' in await text(pg, '#trip-res')
    assert not [e for e in errs if 'ERR_FAILED' not in e], errs; await b.close()


async def wetter(p):
    """Was es nicht gibt, fehlt einfach: kein Netz, Gespeichertes von vor 2.36, nur ein Ort erreichbar, anderer Wohnort, Grad selbst gesetzt."""
    b, ctx, pg, errs = await setup(p, w=W, h=H, mobile=True, unfold=False); netz = {'art': 'neu'}
    async def wetterdienst(route):
        u = route.request.url
        if 'past_days' in u: await route.fallback(); return
        if netz['art'] == 'weg' or (netz['art'] == 'halb' and 'latitude=51.27' in u): await route.abort(); return
        await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(fixture(7.5, 60, old=netz['art'] == 'alt')))
    await ctx.route('https://api.open-meteo.com/**', wetterdienst); await pg.clock.install(time=at(9)); netz['art'] = 'weg'
    await pg.goto(URL + '#/heute'); await pg.wait_for_selector('.wx'); await change(pg, VIEL + plan(True, False)); await pg.reload(); await pg.wait_for_function("/nicht erreichbar/.test((document.querySelector('.wx') || {}).textContent || '')"); await fits(pg, 'ohne Netz')
    netz['art'] = 'halb'; await pg.reload(); await pg.wait_for_selector('.wx-p'); L = await wx(pg); assert L[0][1] == '8°' and L[1][:2] == ['Beispieldorf', ''] and 'gerade nicht erreichbar' in await text(pg, '.wx.two .wx-p:last-child'), L; await fits(pg, 'Büro nicht erreichbar')
    # Gespeichertes ohne die neuen Felder: Es bleibt stehen, bis neue Werte da sind; danach fragt die App sofort nach
    await pg.evaluate("w => localStorage.setItem('haltung.wetter', JSON.stringify(w))", {'at': int(at(8, 50).timestamp() * 1000), 'hk': '51.31,9.5', 'ok': '51.27,10.3', 'home': fixture(7.5, 60, old=True), 'office': fixture(5.5, 60, old=True)})
    netz['art'] = 'weg'; await pg.reload(); await pg.wait_for_selector('.wx-p'); L = await wx(pg); assert L[0][1:] == ['8°', ['Regen, gefühlt 4°', '4° bis 12°', 'Regen 11 bis 16 Uhr, 60 %', '']] and await pg.locator('.wx-one').count() == 0, L; await fits(pg, 'alte Werte')
    netz['art'] = 'neu'; await pg.reload(); await pg.wait_for_selector('.wx-one'); assert 'Wind 14 km/h' in (await wx(pg))[0][2][3]
    # Selbst gesetzte Grad gelten fürs Outfit, das Wetter bleibt zu sehen; ein anderer Wohnort zeigt nie das alte Wetter
    await change(pg, 'S.wardrobe.tempOverride[t] = -3'); assert 'Fürs Outfit zählen minus 3 Grad, selbst gesetzt.' in await text(pg, '.wx') and len(await wx(pg)) == 2; await fits(pg, 'selbst gesetzt')
    await change(pg, "S.settings.home = { name: 'Anderswo', lat: 51.5, lon: 9.9 }"); assert 'Wetter wird geladen' in await text(pg, '.wx') and await pg.locator('.wx-p').count() == 0
    await change(pg, 'S.settings.home = null; S.wardrobe.tempOverride = {}'); assert await text(pg, '.wx-set') == 'Wohnort fürs Wetter eintragen'; await tap(pg, '.wx-set'); assert 'Wohnort' in await text(pg, '.sheet-title')
    # Nachts klar: der Mond, nicht „Sonnig“
    await pg.keyboard.press('Escape'); w = fixture(7.5, 5); w['current'].update(weather_code=0, is_day=0); await pg.evaluate("w => localStorage.setItem('haltung.wetter', JSON.stringify(w))", {'v': 3, 'at': int(at(9).timestamp() * 1000), 'hk': '51.31,9.5', 'ok': '51.27,10.3', 'home': w, 'office': w})
    await change(pg, "S.settings.home = { name: 'Musterstadt', lat: 51.31, lon: 9.5 }"); await pg.reload(); await pg.wait_for_selector('.wx-p'); L = await wx(pg); assert L[0][2][0].startswith('Klar') and L[0][2][2] == 'Trocken', L
    w['current'].update(is_day=1); await pg.evaluate("w => localStorage.setItem('haltung.wetter', JSON.stringify(w))", {'v': 3, 'at': int(at(9).timestamp() * 1000), 'hk': '51.31,9.5', 'ok': '51.27,10.3', 'home': w, 'office': w}); await pg.reload(); await pg.wait_for_selector('.wx-p'); assert (await wx(pg))[0][2][0].startswith('Sonnig')
    assert not [e for e in errs if 'ERR_FAILED' not in e], errs; await b.close()


async def training(p):
    """Drei Zeilen auf Heute und dieselben Namen unter Training: was ansteht, läuft, erledigt ist; bei Warnung „heute schonen“."""
    b, pg, errs = await fresh(p, at(9)); Z = lambda k: text(pg, f'[data-row="{k}"]'); start = lambda k: pg.locator(f'[data-row="{k}"] .day-act')
    assert re.fullmatch(r'Training im Fitnessstudio\nGanzkörper A, etwa \d+ Minuten\nStarten', await Z('training')), await Z('training'); assert await Z('home') == 'Training zuhause\nHaltung, 30 Minuten\nStarten' and re.fullmatch(r'Dehnen und Mobilität\n10 Minuten, .+ und .+\nStarten', await Z('stretch')), (await Z('home'), await Z('stretch'))
    # Seite Training: das Studio groß, darunter die beiden anderen
    await go(pg, '#/training', '.plan-card'); assert (await text(pg, '.hero-h'), await text(pg, '.plan-name')) == ('Training im Fitnessstudio', 'Ganzkörper A') and await rows(pg) == ['home', 'stretch']; r = await pg.evaluate("document.querySelector('.hero [data-a=\"session.start\"]').getBoundingClientRect().bottom"); assert r < 420, r; await fits(pg, 'Training'); await pg.screenshot(path=str(SHOTS / 'training.png'))
    await tap(pg, '[data-row="home"] .day-name', 200); assert await pg.evaluate('location.hash') == '#/training' and await pg.locator('[data-a="home.start"]').count() == 1; assert await text(pg, '[data-a="home.focus"][aria-pressed="true"]') == 'Haltung'; await fits(pg, 'Zuhause')
    # Dort gewählt gilt heute auch auf der Startseite
    await go(pg, '#/heute'); await tap(pg, '[data-row="home"] .day-name', 200); assert await pg.evaluate('location.hash') == '#/training' and await pg.locator('.home-set').count() == 1, 'von Heute aus aufgeklappt'
    await tap(pg, '[data-a="home.focus"][data-v="unter"]'); await tap(pg, '[data-a="home.min"][data-v="20"]'); assert 'Beine und Rumpf, 20 Minuten' in await Z('home'); await tap(pg, '[data-row="home"] .day-name'); assert await pg.locator('.home-set').count() == 0; await go(pg, '#/heute'); assert 'Beine und Rumpf, 20 Minuten' in await Z('home')
    # Zuhause starten: läuft, steht oben, die anderen warten; nach dem Beenden mit Haken und Zusammenfassung
    await start('home').click(); await pg.wait_for_selector('.session-head'); assert (await st(pg, '.training.active'))['name'] == 'Heimtraining, Beine und Rumpf 20 Min.'
    await pg.clock.run_for(12 * 60000); await go(pg, '#/heute'); assert (await order(pg))[1] == 'day-train' and 'Beine und Rumpf, läuft seit 12 Minuten\nFortsetzen' in await Z('home') and await start('training').count() == 0 and await start('stretch').count() == 0; await fits(pg, 'läuft')
    await go(pg, '#/training', '.hero'); assert (await text(pg, '.hero-h'), await text(pg, '.plan-name')) == ('Training zuhause', 'Beine und Rumpf') and (await rows(pg))[0] == 'training'
    await go(pg, '#/training/session', '.session-head'); await pg.locator('[data-a="set.done"]').first.click(); await pg.click('.session-head [data-a="session.finish"]'); await pg.wait_for_selector('#dlg[open]'); await pg.click('#dlg [data-a="dlg.close"] >> nth=0'); await go(pg, '#/heute')
    assert 'Beine und Rumpf, 12 Minuten, erledigt' in await Z('home') and await pg.locator('[data-row="home"] i.on').count() == 1 and (await order(pg))[-1] == 'day-train'; await tap(pg, '[data-row="home"] .day-act'); assert await pg.locator('#dlg[open]').count() == 1; await pg.keyboard.press('Escape')
    assert await pg.evaluate(f"{D}.Gym.homeNext({D}.state, Date.now() + 9 * 864e5)") == {'focus': 'haltung', 'min': 20}
    # Schonen: kein Starten, Dehnen sanft; bei Warnzeichen auch das nicht
    await change(pg, "S.training.sessions = []; S.health.days[t] = { sym: { fieber: 2, hals_schmerz: 2, glieder: 2 }, meas: [], f: {} }"); assert 'Ganzkörper A, heute schonen' in await Z('training') and 'Haltung, heute schonen' in await Z('home') and await start('training').count() == 0 and await start('home').count() == 0 and 'nur sanft\nStarten' in await Z('stretch'), await Z('stretch'); await fits(pg, 'schonen')
    red = await pg.evaluate(f"{D}.H.SYMPTOMS.find(s => s.g === 'Warnzeichen').id"); await change(pg, f"S.health.days[t] = {{ sym: {{ '{red}': 2 }}, meas: [], f: {{}} }}"); assert '116 117' in await text(pg, '.day-alert') and 'heute schonen' in await Z('stretch') and await start('stretch').count() == 0
    assert not errs, errs; await b.close()


async def figur(p, dark):
    b, pg, errs = await fresh(p, at(8), dark, prep=VIEL + "S.wardrobe.items.find(i => i.cat === 'Loafer').notes = 'Mit Schuhspanner';"); tag = '-dunkel' if dark else ''; Zf = 'dialog.figz'
    auf = lambda: pg.evaluate("document.querySelectorAll('dialog[open]').length")
    await tap(pg, '.day-fit', 200); assert await auf() == 1 and await text(pg, '.figz-h') == 'Outfit für heute'; r = await pg.evaluate("(() => { const s = document.querySelector('.figz .fig').getBoundingClientRect(); return [s.width, s.height, s.bottom]; })()"); assert r[1] > 380 and r[2] < H, r
    n = await pg.locator('.figz-parts .chip').count(); assert n >= 4; await fits(pg, 'große Figur'); await pg.screenshot(path=str(SHOTS / f'figur{tag}.png')); assert await pg.evaluate("(() => { const f = document.querySelector('.figz-foot').getBoundingClientRect(); return f.bottom <= innerHeight && f.top > document.querySelector('.figz-parts').getBoundingClientRect().bottom; })()"), 'alles auf einem Bildschirm'
    # Ein Teil an der Figur antippen: seine Einzelheiten; Schließen führt zurück zur Figur
    pt = await pg.evaluate("(() => { const s = document.querySelector('.figz .fig'), m = s.getScreenCTM(); return [m.a * 58 + m.e, m.d * 150 + m.f]; })()"); await pg.mouse.click(*pt); await pg.wait_for_selector('#dlg[open]'); t = await text(pg, '#dlg'); assert re.search('hose|Jeans|Chino', t) and 'Marke' in t and 'Bearbeiten' in t and await auf() == 2, t; await fits(pg, 'Einzelheiten'); await pg.screenshot(path=str(SHOTS / f'teil{tag}.png'))
    await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); assert await auf() == 1 and await pg.is_visible(Zf); await tap(pg, '.figz-parts .chip:last-child'); assert 'Mit Schuhspanner' in await text(pg, '#dlg')
    # Bearbeiten: der Hinweis erscheint über der Figur, sie zeigt den neuen Namen
    await tap(pg, '#dlg [data-a="item.edit"]'); await pg.fill('#item-form [name="label"]', 'Schuhe zum Test'); await tap(pg, '[data-a="item.save"]', 300); assert await auf() == 1 and 'Schuhe zum Test' in await text(pg, '.figz-parts') and await pg.is_visible('#toast') and await pg.evaluate("document.querySelector('.figz').contains(document.querySelector('#toast'))")
    await pg.keyboard.press('Escape'); await pg.wait_for_selector(Zf, state='detached'); assert await pg.evaluate("document.querySelector('#toast').parentElement === document.body"), 'der Hinweis geht nicht mit verloren'
    # „Outfit öffnen“ führt zur Seite, dort öffnet die Ecke dieselbe Ansicht; „Ziehe ich an“ trägt ein
    await tap(pg, '.day-fit'); await tap(pg, '[data-a="fit.page"]', 250); assert await pg.evaluate('location.hash') == '#/outfit' and await auf() == 0; await pg.wait_for_selector('.board .fig-big'); await tap(pg, '.fig-big', 200); assert await pg.locator('[data-a="fit.page"]').count() == 0; await pg.go_back(); await pg.wait_for_selector(Zf, state='detached')
    await go(pg, '#/heute'); await tap(pg, '.day-fit'); await tap(pg, '[data-a="fit.wear"]', 250); assert await auf() == 0 and len(await st(pg, '.wardrobe.wear')) == 1 and 'Als getragen gespeichert' in await text(pg, '#toast') and await pg.locator('.day-fit').count() == 0
    # Abends das Outfit für morgen: seit 2.40 auf der Seite „Morgen“, ansehen, nicht anziehen
    await pg.clock.set_system_time(at(20)); await pg.evaluate(f'{D}.render()'); await tap(pg, '.day-fit', 250); assert await pg.evaluate('location.hash') == '#/heute/morgen'; await tap(pg, '.ahead .day-fit', 200); assert await text(pg, '.figz-h') == 'Outfit für morgen' and await pg.locator('[data-a="fit.wear"]').count() == 0; await tap(pg, '[data-a="fit.page"]', 250); assert (await text(pg, '.fit-s')).startswith('Morgen')
    assert not errs, errs; await b.close()


async def fotos(p):
    """Der fotografierte Kleiderschrank: Fotos an der großen Figur, ein Teil öffnet seine drei Fotos, die Jacke lässt sich dazuschalten."""
    from v227 import close, go as goto, imp, make, read, real_errors, setup as setup27
    from v229 import cuts
    b, ctx, pg, errs = await setup27(p, w=W, h=800, mobile=True); await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_selector('[data-a="ks.pick"]'); await imp(pg, make('paket.zip')); await pg.click('[data-a="ks.use"]'); await close(pg)
    await goto(pg, 'outfit'); await read(pg, cuts('frei.zip')); await pg.wait_for_selector('text=10 Teile aus'); await close(pg); await goto(pg, 'heute'); await pg.wait_for_selector('.day-fit'); await tap(pg, '.day-fit', 200)
    await pg.wait_for_selector('.figz image.fig-photo[href^="blob:"]'); await fits(pg, 'Fotos an der großen Figur')
    if await pg.locator('.figz-coat').count(): await tap(pg, '.figz-coat'); assert await pg.locator('.figz [data-slot="outer"]').count() == 1 and await text(pg, '.figz-coat') == 'Ohne Jacke'; await tap(pg, '.figz-coat'); assert await pg.locator('.figz [data-slot="outer"]').count() == 0
    pt = await pg.evaluate("(() => { const s = document.querySelector('.figz .fig'), m = s.getScreenCTM(); return [m.a * 50 + m.e, m.d * 72 + m.f]; })()"); await pg.mouse.click(*pt); await pg.wait_for_selector('#dlg .ks-photos'); assert await pg.locator('#dlg .ks-photos figure').count() == 3 and 'Musterwerk' in await text(pg, '#dlg')
    await pg.click('#dlg .ks-photos [data-a="ks.view"] >> nth=0'); await pg.wait_for_selector('dialog.zoom'); await pg.keyboard.press('Escape'); await pg.wait_for_selector('dialog.zoom', state='detached'); assert await pg.evaluate("document.querySelector('#dlg').open"); await pg.keyboard.press('Escape'); assert await pg.is_visible('dialog.figz')
    await tap(pg, '.figz-parts .chip >> nth=0'); await pg.wait_for_selector('#dlg[open]'); n = await pg.locator('#dlg [data-a="ks.looks"]').count()
    if n: await pg.click('#dlg [data-a="ks.looks"]'); await pg.wait_for_selector('.figz', state='detached'); assert await pg.evaluate('location.hash') == '#/outfit/looks', 'eine andere Seite schließt die Figur'
    assert not real_errors(errs), errs; await b.close()


async def pc(p):
    for dark in (False, True):
        b, pg, errs = await fresh(p, at(8), dark, w=1280, h=860, mobile=False, prep=VIEL + plan(True, True)); await fits(pg, 'Heute am PC', 1280); w = await pg.evaluate("document.querySelector('.ck-row').getBoundingClientRect().width"); assert w <= 461
        await pg.screenshot(path=str(SHOTS / f'pc{"-dunkel" if dark else ""}.png'), full_page=True); await tap(pg, '.day-fit', 200); await fits(pg, 'Figur am PC', 1280); await pg.screenshot(path=str(SHOTS / f'pc-figur{"-dunkel" if dark else ""}.png')); assert not errs, errs; await b.close()


async def main():
    SHOTS.mkdir(exist_ok=True); only = sys.argv[1:]
    parts = [('heute', lambda p: heute(p, False)), ('heute-dunkel', lambda p: heute(p, True)), ('abends', lambda p: abends(p, False)), ('abends-dunkel', lambda p: abends(p, True)), ('orte', orte), ('wetter', wetter), ('training', training),
             ('figur', lambda p: figur(p, False)), ('figur-dunkel', lambda p: figur(p, True)), ('fotos', fotos), ('pc', pc)]
    async with async_playwright() as p:
        for k, f in parts:
            if not only or k in only: await f(p); print('ok', k, flush=True)
    print('v236: alles grün')


if __name__ == '__main__':
    asyncio.run(main())
