"""Version 2.40. Chris OS denkt voraus (K97): Abends steht „Morgen“ bereit, mit Abfahrt, Kälte, Tasche und Outfit, und die Erinnerung am Abend
bekommt eine zweite Zeile. Erkältungswelle und Zeit zum Rausgehen stehen nur da, wenn sie etwas zu sagen haben. Eine Zeile trägt alles ein und
antwortet; jeder Eintrag lässt sich restlos zurücknehmen. Aufkleber tun dasselbe, einmal je Berührung, auch ohne Fingerabdruck, dann ohne Daten
zu zeigen. Zwei Fenster überschreiben sich nicht. 360 px hell und dunkel, PC, Web-Build, erfundene Daten, ohne Konsolenfehler.
Logik ohne Browser: tests/ahead_test.js, wave_test.js, weather_test.js, line_test.js, push_test.js."""
import asyncio, datetime, functools, http.server, json, pathlib, re, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import v234
from run import async_playwright, env_routes, fixture, setup, wave_file, URL
from serve_web import rules
from v235 import D, TAG, at, change, fits, fresh, go, iso, rows, st, tap, VIEL
from v225 import OVER

ROOT, SHOTS = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path('/tmp/v240')
WT = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag']
JS = lambda d: (d.weekday() + 1) % 7  # Wochentag wie in der App: 0 ist Sonntag
mo = lambda n: TAG + datetime.timedelta(days=n)
# Morgen Büro, mit Weg, Tasche und Training nach Plan
BUERO = VIEL + f"S.settings.week[{JS(mo(1))}] = 'buero'; S.settings.week[{JS(mo(0))}] = 'ho'; S.settings.way = {{ go: '06:45', by: 'auto' }}; S.settings.bag = ['Laptop']; S.coach.profile.trainDays = [{JS(mo(1))}];"
text = lambda pg, s='#view': pg.inner_text(s)
shot = lambda pg, n, dark=False: pg.screenshot(path=str(SHOTS / (n + ('-dunkel' if dark else '') + '.png')))


async def wetter(pg, temp=-2, rain=0, sun=None):
    """Eigenes Wetter: temp am Vormittag, Regen mittags, sun: Viertelstunden mit Sonne als (von, bis) in Minuten, heute und morgen."""
    w = fixture(temp, rain); d0 = TAG
    if sun:
        T, S = [], []
        for k in range(3):
            for q in range(96): T.append(f'{d0 + datetime.timedelta(days=k)}T{q // 4:02d}:{q % 4 * 15:02d}'); S.append(900 if sun[0] < q * 15 <= sun[1] else 0)
        w['minutely_15'] = {'time': T, 'sunshine_duration': S, 'precipitation': [0] * len(T)}
    async def wx(route):
        if 'past_days=' in route.request.url: await route.fallback(); return
        await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(w))
    await pg.context.route('https://api.open-meteo.com/**', wx); await pg.evaluate("localStorage.removeItem('haltung.wetter')"); await pg.reload(); await pg.wait_for_selector('#view .page'); await pg.wait_for_timeout(250)


async def morgen(p, dark):
    """Abends unter Heute, dahinter die Seite: Art des Tages, Weg, Tasche, Outfit, „Liegt alles bereit“."""
    b, pg, errs = await fresh(p, at(20, 40), dark, prep=BUERO); await wetter(pg)
    t = await text(pg, '[data-row="ahead"]'); assert 'Morgen, 6:45 Uhr los' in t and 'Mitnehmen: Sporttasche und Laptop' in t, t; await fits(pg, 'Heute am Abend'); assert (await rows(pg))[-1] == 'stretch', 'der Ausblick steht zuletzt'
    await tap(pg, '[data-row="ahead"]', 200); assert await pg.evaluate('location.hash') == '#/heute/morgen' and await text(pg, 'h1') == 'Morgen'; await fits(pg, 'Morgen'); await shot(pg, 'morgen', dark)
    way, bag = await text(pg, '[data-row="way"]'), await text(pg, '[data-row="bag"]'); assert 'Losfahren um 6:45' in way and '−' in way and 'gefühlt' in way and 'Scheiben kratzen' in way, way; assert 'Sporttasche und Laptop' in bag and 'Essen' not in bag, bag
    assert await pg.get_attribute('.ahead .seg [data-v="buero"]', 'aria-pressed') == 'true' and await pg.locator('.ahead .day-fig svg').count() == 1
    # Der Weg: Zeit, Verkehrsmittel, eigene Dinge; mit der Bahn kratzt niemand Scheiben
    await tap(pg, '[data-row="way"] .day-act', 150); await fits(pg, 'Weg'); await pg.fill('#way-form [name="go"]', '07:10'); await pg.select_option('#way-form [name="by"]', 'bahn'); await pg.fill('#way-form [name="bag"]', 'laptop, Hausausweis, Laptop'); await tap(pg, '[data-a="ahead.waySave"]', 150)
    assert await st(pg, '.settings.way') == {'go': '07:10', 'by': 'bahn'} and await st(pg, '.settings.bag') == ['Laptop', 'Hausausweis']; way = await text(pg, '[data-row="way"]'); assert 'Losgehen um 7:10' in way and 'kratzen' not in way, way
    # Einmal anders: Homeoffice gilt nur für diesen Tag, zurück gilt wieder die Woche
    await tap(pg, '.ahead .seg [data-v="ho"]', 150); assert await st(pg, '.settings.days') == {iso(1): 'ho'} and await pg.locator('[data-row="way"]').count() == 0 and '°' in await text(pg, '.ahead'); await fits(pg, 'Homeoffice'); await tap(pg, '.ahead .seg [data-v="buero"]', 150); assert await st(pg, '.settings.days') == {}
    # Alles bereit: die Zeile auf Heute verschwindet und steht unter Erledigt, der Haken lässt sich zurücknehmen
    await tap(pg, '[data-a="ahead.ready"]', 150); assert list(await st(pg, '.ready')) == [iso(1)] and await pg.get_attribute('[data-a="ahead.ready"]', 'aria-pressed') == 'true'; await tap(pg, '.page-up', 200); assert await pg.locator('[data-row="ahead"]').count() == 0
    await tap(pg, '[data-a="fold"][data-k="done"]'); assert 'Morgen liegt bereit' in await text(pg, '[data-row="done"]'); await tap(pg, '[data-row="done"] [data-a="ahead.ready"]'); assert await st(pg, '.ready') == {} and await pg.locator('[data-row="ahead"]').count() == 1
    await go(pg, '#/einstellungen/ich'); await tap(pg, '[data-a="fold"][data-k="me-week"]'); assert 'los um 7:10 Uhr, Bahn oder Bus, in die Tasche: Laptop, Hausausweis' in await text(pg); await fits(pg, 'Woche und Orte')
    # Nach Mitternacht ist es der Tag, der gleich beginnt; am Vormittag steht nichts davon auf Heute
    await pg.clock.set_fixed_time(at(0, 30) + datetime.timedelta(days=1)); await go(pg, '#/heute/morgen'); assert await text(pg, 'h1') == 'Heute früh' and 'Losgehen um 7:10' in await text(pg); await pg.clock.set_fixed_time(at(9) + datetime.timedelta(days=1)); await go(pg, '#/heute'); assert await pg.locator('[data-row="ahead"]').count() == 0
    assert not errs, errs; await b.close()


async def abreise(p):
    """Geht morgen eine Reise los, zählt der Koffer; unterwegs gibt es keinen Weg ins Büro. Ohne Uhrzeit fragt die Seite danach. Am Feiertag ist frei."""
    b, pg, errs = await fresh(p, at(20), prep=BUERO + "S.trips = [{ id: 'r1', kind: 'urlaub', title: 'Testreise', from: E.addDays(t, 1), to: E.addDays(t, 4), packed: {}, extra: [], loc: null, name: 'Testreise' }];")
    await go(pg, '#/heute/morgen'); t = await text(pg); assert 'Packliste' in t and await pg.locator('[data-row="way"], .ahead .seg').count() == 0, t; await fits(pg, 'Abreise')
    await change(pg, "S.trips = []; S.settings.way = null; S.settings.bag = []; S.coach.profile.trainDays = [(new Date().getDay() + 3) % 7]"); assert 'Schirm' in await text(pg, '[data-row="bag"]'), 'Regen auf dem Rückweg'; await wetter(pg, 4); assert 'Wann musst du los?' in await text(pg, '[data-row="way"]') and 'Eintragen' in await text(pg, '[data-row="bag"]')
    assert await pg.evaluate(f"(() => {{ const E = {D}.E, S = {{ settings: {{ week: {{ 4: 'buero' }}, home: {{ reg: 'mitte' }} }} }}; return [E.dayType(S, '2027-05-27'), E.holidayOf(S, '2027-05-27'), E.dayType(S, '2027-06-03')]; }})()") == ['frei', 'Fronleichnam', 'buero']
    assert not errs, errs; await b.close()


async def raus(p, dark):
    """Eine Zeile unter dem Wetter, nur wenn sich eine Zeit abhebt; nie am Bürotag, abschaltbar."""
    b, pg, errs = await fresh(p, at(9, 15), dark, prep=BUERO); await wetter(pg, 5, sun=(12 * 60 + 30, 14 * 60)); t = await text(pg, '.wx-out'); assert t.startswith('Raus von 12:30 bis 14 Uhr, Sonne') or t.startswith('Raus von 12:30 bis 14:00 Uhr, Sonne'), t; await fits(pg, 'Raus-Zeile'); await shot(pg, 'raus', dark)
    await change(pg, f"S.settings.days = {{ [t]: 'buero' }}"); assert await pg.locator('.wx-out').count() == 0; await change(pg, "S.settings.days = {}; S.settings.areas = Object.assign(S.settings.areas || {}, { raus: false })"); assert await pg.locator('.wx-out').count() == 0
    await change(pg, 'S.settings.areas.raus = true'); assert await pg.locator('.wx-out').count() == 1; await wetter(pg, 5, sun=(8 * 60, 17 * 60)); assert await pg.locator('.wx-out').count() == 0 or 'Sonne' in await text(pg, '.wx-out'); assert not errs, errs; await b.close()


async def welle(p, dark):
    """Hohe Welle: eine Zeile auf Heute, bis die Seite gelesen ist; Kurve mit Tabelle, zwei Dinge, Region, Quelle. Niedrig: nur die Zeile unter Verlauf."""
    b, pg, errs = await fresh(p, at(10), dark); assert await pg.locator('.env-line:has-text("Erkältungswelle")').count() == 0, 'niedrig: still'; await go(pg, '#/koerper/verlauf'); assert await pg.locator('a.go-row[href="#/koerper/welle"]').count() == 1
    async def hoch(route): await route.fulfill(status=200, content_type='text/plain', headers={'Access-Control-Allow-Origin': '*'}, body=wave_file(None, 12500))
    await pg.context.route('https://raw.githubusercontent.com/**', hoch); await pg.evaluate("localStorage.removeItem('chrisos.welle')"); await pg.goto('about:blank'); await pg.goto(URL + '#/heute'); await pg.wait_for_selector('.env-line:has-text("Erkältungswelle")'); await fits(pg, 'Heute mit Welle')
    await tap(pg, '.env-line a[href="#/koerper/welle"]', 300); assert await pg.locator('.chart svg .wave-band').count() == 1 and await pg.locator('.table-view tbody tr').count() > 10 and await pg.locator('.wave-do > *').count() == 2; await fits(pg, 'Welle'); await shot(pg, 'welle', dark); t = await text(pg); assert 'Robert Koch-Institut' in t and 'CC BY 4.0' in t and 'ersetz' in t, t
    await tap(pg, '[data-a="fold"][data-k="wv-reg"]'); await tap(pg, '[data-a="wave.region"][data-k="sued"]', 150); assert await st(pg, '.settings.region') == 'sued'; await go(pg, '#/heute'); assert await pg.locator('.env-line:has-text("Erkältungswelle")').count() == 0, 'gelesen'
    await change(pg, "S.settings.areas = Object.assign(S.settings.areas || {}, { welle: false })"); await go(pg, '#/koerper/verlauf'); assert await pg.locator('a[href="#/koerper/welle"]').count() == 0; await go(pg, '#/koerper/welle'); assert await text(pg, 'h1') == 'Körper'; assert not errs, errs; await b.close()


# ---------- Eine Zeile für alles ----------
AUF = '.line-open'
leer = "(() => { const weg = v => { if (Array.isArray(v)) return v.map(weg); if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(k => { const x = weg(v[k]); if (x == null || x === false || (typeof x === 'object' && !Object.keys(x).length)) return; o[k] = x; }); return o; } return v; }; const S = JSON.parse(JSON.stringify(%s.state)); delete S.meta.changedAt; Object.values(S.health.days).forEach(d => { delete d.t; }); delete (S.grooming || {}).was; return weg(S); })()" % D


async def zeile(pg, t, enter=True):
    if not await pg.locator('#line-in').count() or not await pg.locator('#dlg[open]').count(): await pg.click(AUF); await pg.wait_for_selector('#line-in')
    await pg.fill('#line-in', t); await pg.wait_for_timeout(40)
    if enter: await pg.keyboard.press('Enter'); await pg.wait_for_timeout(90)


async def eintragen(p):
    """Viele Sätze: Jeder ändert genau sein Stück, schließt das Fenster, und „Rückgängig“ stellt den Zustand restlos wieder her."""
    b, pg, errs = await fresh(p, at(14, 30), prep=BUERO + "S.training.bodyweight = [{ date: E.addDays(t, -5), kg: 74.4 }]; S.wardrobe.wear = [{ date: t, items: ['k55', 'k42', 'weisse-sneaker'], key: 'x', occasion: 'smart' }]; S.wardrobe.items.find(i => i.id === 'k38').laundry = true; S.health.days[t] = { sym: { husten: 2 }, meas: [], f: {}, sleepH: 6 };")
    G = lambda js: pg.evaluate(f"(() => {{ const S = {D}.state, E = {D}.E, t = E.today(), g = E.addDays(t, -1), m = E.addDays(t, 1); return {js}; }})()")
    FALL = [('74,1 kg', "S.training.bodyweight.slice(-1)[0].kg === 74.1 && S.training.bodyweight.length === 2"), ('gestern 7,5 Stunden geschlafen', "S.health.days[g].sleepH === 7.5"), ('Energie 4, Stress 2', "S.health.days[t].energy === 4 && S.health.days[t].stress === 2"), ('Atem frisch', "S.health.days[t].breath === 0"), ('Fieber 38,7', "S.health.days[t].temp === 38.7 && S.health.days[t].sym.fieber === 2"),
            ('Halskratzen stark', "S.health.days[t].sym.hals_kratzen === 3 && S.health.days[t].sym.husten === 2"), ('heute Morgen Kopfschmerzen', "S.health.days[t].tz.morgen.sym.kopf === 1 && S.health.days[t].sym.kopf === 1"), ('seit gestern Halsschmerzen', "S.health.days[g].sym.hals_schmerz === 1 && S.health.days[t].sym.hals_schmerz === 1"), ('kein Husten mehr', "!S.health.days[t].sym.husten && S.health.days[t].none"), ('keine Beschwerden', "S.health.days[t].none && !S.health.days[t].sym.husten"), ('rechtes Knie tut weh', "S.health.days[t].sym['bm:knie_r'] === 1"),
            ('Nasenspülung', "S.health.days[t].meas.includes('nase_extra')"), ('Zahnseide vergessen', "S.health.days[t].f.skip_floss"), ('Magnesium', "S.remind.done[t].abends > 1"), ('Testmittel genommen', "S.health.intake[t]['m-a']['19:00'] || S.health.intake[t]['m-a']['07:00']"), ('Bart getrimmt', "S.grooming.last.bart === t"), ('2 Kaffee und Brot mit Käse', "S.nutrition.log[t].length === 3 && S.nutrition.log[t].every(e => e.slot === 'mittag' && e.time === '14:30' && !('fuzzy' in e))"), ('gestern Abend Pizza', "S.nutrition.log[g][0].slot === 'abend' && S.nutrition.log[g][0].time === '19:00'"),
            ('Outfit in die Wäsche', "S.wardrobe.items.find(i => i.id === 'k55').laundry && !S.wardrobe.items.find(i => i.id === 'k42').laundry"), ('Wäsche fertig', "!S.wardrobe.items.some(i => i.laundry)"), ('5 km in 28 Minuten gelaufen', "S.training.runs.slice(-1)[0].km === 5 && S.training.runs.slice(-1)[0].min === 28"), ('10 Minuten gedehnt', "S.training.routineLog.slice(-1)[0].min === 10"), ('morgen Homeoffice', "S.settings.days[m] === 'ho'"), ('morgen 8 Uhr Hausarzt Blutabnahme', "S.health.appts.slice(-1)[0].time === '08:00' && S.health.appts.slice(-1)[0].date === m && S.health.appts.slice(-1)[0].reason === 'Blutabnahme'"), ('Notiz: Waschmaschine piept', "S.health.days[t].note === 'Waschmaschine piept'"),
            ('Espresso, 74,2 kg und Halskratzen', "S.nutrition.log[t].length === 1 && S.training.bodyweight.length === 2 && S.health.days[t].sym.hals_kratzen === 1"), ('Zahnschmerzen stark', "S.health.days[t].sym['c:Zahnschmerzen'] === 3"), ('schlecht geschlafen, 5 Stunden', "S.health.days[t].sleepH === 5 && S.health.days[t].sleepQ === 2"), ('gestern Kopfschmerzen, heute weg', "S.health.days[g].sym.kopf === 1 && !S.health.days[t].sym.kopf && S.health.days[t].sym.husten === 2"),
            ('Frühstück Müsli, Mittag: Salat', "S.nutrition.log[t].map(e => e.slot).join() === 'frueh,mittag'"), ('fit', "S.health.days[t].energy === 4"), ('Halskratzen seit gestern Abend', "S.health.days[g].tz.abend.sym.hals_kratzen === 1 && S.health.days[t].sym.hals_kratzen === 1 && !S.health.days[t].tz"), ('nächste Woche Urlaub', "Object.values(S.settings.days).every(v => v === 'frei') && Object.keys(S.settings.days).every(d => d > t)"), ('Hausarzt übermorgen 8:30', "S.health.appts.slice(-1)[0].time === '08:30' && S.health.appts.slice(-1)[0].date === E.addDays(t, 2)")]
    vor = await pg.evaluate(leer)
    for t, wahr in FALL:
        await zeile(pg, t, False); assert not await pg.is_disabled('#line-ok'), (t, await text(pg, '#line-prev')); await fits(pg, t); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(90)
        assert await pg.locator('#dlg[open]').count() == 0 and await G(f'!!({wahr})'), t; say = await text(pg, '#toast'); assert 'eingetragen' in say and 'Rückgängig' in say, (t, say)
        gespeichert = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))"); assert gespeichert == await st(pg), t
        await tap(pg, '#toast [data-a="toast.undo"]', 90); nach = await pg.evaluate(leer); assert nach == vor, (t, [(k, nach.get(k), vor.get(k)) for k in set(nach) | set(vor) if nach.get(k) != vor.get(k)])
    # Schon Eingetragenes wird nicht doppelt gezählt
    for _ in range(2): await zeile(pg, 'Magnesium')
    assert len(await st(pg, f'.remind.done["{iso(0)}"]')) == 1; assert not errs, errs; await b.close()


async def zeile_fenster(p, dark):
    """Das Feld auf Heute, Beispiele, Vorschau beim Tippen, Rückfragen zum Antippen, Unbekanntes, Antworten mit Figur, Seiten."""
    b, pg, errs = await fresh(p, at(14, 30), dark, prep=BUERO + "S.wardrobe.wear = [{ date: E.addDays(t, -3), items: ['k55', 'k42', 'weisse-sneaker'], key: 'x', occasion: 'smart' }]; for (let i = 3; i < 40; i++) S.health.days[E.addDays(t, -i)] = { sym: {}, meas: [], f: {}, none: true }; [20, 19, 18, 17].forEach(i => { S.health.days[E.addDays(t, -i)] = { sym: { hals_schmerz: 2, husten: 2 }, meas: [], f: {} }; });")
    assert await pg.evaluate("document.querySelector('.line-open').getBoundingClientRect().bottom") < 220, 'das Feld steht oben'; await tap(pg, AUF, 150); assert await pg.evaluate("document.activeElement.id") == 'line-in' and await pg.locator('.line-try .chip').count() >= 5 and await pg.is_disabled('#line-ok'); await fits(pg, 'leer'); await shot(pg, 'zeile', dark)
    oben = await pg.evaluate("document.querySelector('#dlg').getBoundingClientRect().top"); assert oben < 40, 'über der Tastatur'; await tap(pg, '.line-try .chip:has-text("Halskratzen stark")'); assert await pg.input_value('#line-in') == 'Halskratzen stark' and 'stark' in await text(pg, '#line-prev')
    # Rückfragen: Stärke und Seite zum Antippen, das Wort landet hinter seinem Stück
    await zeile(pg, 'Halskratzen und Kaffee', False); await tap(pg, '.line-pick .chip:has-text("mittel")'); assert await pg.input_value('#line-in') == 'Halskratzen mittel und Kaffee' and await pg.evaluate("document.activeElement.id") == 'line-in'
    await zeile(pg, 'Knie tut weh', False); assert await pg.is_disabled('#line-ok') and 'links oder rechts' in await text(pg, '#line-prev'); await pg.keyboard.press('Enter'); assert await pg.locator('#dlg[open]').count() == 1, 'offen, bis die Seite feststeht'; await tap(pg, '.line-pick .chip:has-text("rechts")'); assert not await pg.is_disabled('#line-ok') and 'Knie rechts' in await text(pg, '#line-prev')
    await zeile(pg, 'morgen Halskratzen', False); assert await pg.is_disabled('#line-ok') and 'geht nur bis heute' in await text(pg, '#line-prev')
    # Ein Bild der Seite im Hintergrund stört das Tippen nicht
    await zeile(pg, '74,3 kg und Xylofon', False); await pg.evaluate(f'{D}.render()'); assert await pg.input_value('#line-in') == '74,3 kg und Xylofon'; await fits(pg, 'Vorschau'); await shot(pg, 'zeile-vorschau', dark)
    await pg.keyboard.press('Enter'); await pg.wait_for_timeout(120); assert await pg.input_value('#line-in') == 'Xylofon' and (await st(pg, '.training.bodyweight'))[-1]['kg'] == 74.3, 'Erkanntes ist eingetragen, der Rest bleibt stehen'; await tap(pg, '[data-a="line.note"]', 120); assert (await st(pg, f'.health.days["{iso(0)}"]'))['note'] == 'Xylofon' and await pg.locator('#dlg[open]').count() == 0
    # Neben anderem wird Unbekanntes eine Notiz in derselben Zeile; „erkältet“ fragt nach; Hilfe zeigt Beispiele
    await zeile(pg, 'Espresso, Xylofon spielen', False); await tap(pg, '[data-a="line.note"]', 120); L = await text(pg, '#line-prev'); assert await pg.locator('#dlg[open]').count() == 1 and 'Espresso' in L and 'Notiz zum Tag' in L and 'nicht erkannt' not in L, L; await fits(pg, 'Notiz in der Zeile'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(120); assert await pg.locator('#dlg[open]').count() == 0 and (await st(pg, f'.health.days["{iso(0)}"]'))['note'].endswith('Xylofon spielen') and (await st(pg, f'.nutrition.log["{iso(0)}"]'))[-1]['name'] == 'Espresso'
    # „Als Lebensmittel“ kommt zur Zeile zurück, nichts davon geht verloren
    await zeile(pg, 'Espresso, Xylofonium', False); await tap(pg, '[data-a="line.food"]', 150); assert await pg.input_value('#fd-form [name=name]') == 'Xylofonium'; await tap(pg, '.sheet-foot [data-a="dlg.close"]', 120); assert await pg.input_value('#line-in') == 'Espresso, Xylofonium' and 'nicht erkannt' in await text(pg, '#line-prev'); await tap(pg, '[data-a="line.food"]', 150); await pg.fill('#fd-form [name=kcal]', '200'); await pg.fill('#fd-form [name=p]', '12'); await tap(pg, '[data-a="nf.saveFood"]', 150)
    L = await text(pg, '#line-prev'); assert 'Xylofonium' in L and '12 g Eiweiß' in L and 'nicht erkannt' not in L, L; await pg.keyboard.press('Enter'); await pg.wait_for_timeout(120); assert await pg.locator('#dlg[open]').count() == 0 and [e['name'] for e in (await st(pg, f'.nutrition.log["{iso(0)}"]'))[-2:]] == ['Espresso', 'Xylofonium']
    await zeile(pg, 'Bin erkältet', False); assert await pg.is_disabled('#line-ok') and 'was spürst du' in await text(pg, '#line-prev'); await fits(pg, 'Rückfrage'); await tap(pg, '.line-pick .chip:has-text("Schnupfen")'); assert not await pg.is_disabled('#line-ok') and 'Laufende Nase' in await text(pg, '#line-prev'); await zeile(pg, 'Was kannst du?', False); assert await pg.locator('.line-try .chip').count() >= 5 and await pg.locator('#line-ok').is_hidden()
    # Was nur die App weiß: Sonne, Grad von jetzt, Training, Wochenplan, Tasche, Büro
    async def frage(t): await zeile(pg, t, False); return [await text(pg, '.line-big'), await text(pg, '.line-sub') if await pg.locator('.line-sub').count() else '']
    assert await frage('Wann geht die Sonne unter?') == ['Um 16:31 Uhr', 'Heute, Aufgang um 8:24 Uhr']; x = await frage('Wie warm ist es?'); assert re.match(r'^−?\d+°(, gefühlt −?\d+°)?$', x[0]) and ' bis ' in x[1], x
    x = await frage('Soll ich heute trainieren?'); assert x == ['Heute lieber schonen', x[1]] or 'Steht als Nächstes an' in x[1], x; assert (await frage('Was soll ich essen?'))[0] == 'Noch kein Wochenplan'; x = await frage('Muss ich morgen ins Büro?'); assert x[0] == 'Ja, morgen ist Büro', x; assert 'Laptop' in (await frage('Was muss ich morgen mitnehmen?'))[0]; await fits(pg, 'Tasche'); await pg.keyboard.press('Escape')
    await change(pg, 'S.coach.week = window.HaltungDebug.Gym.weekPlan(S, E.weekStart(t))'); x = await frage('Was koche ich heute?'); assert x[0] and x[0] != 'Noch kein Wochenplan' and 'g Eiweiß' in x[1], x; await fits(pg, 'Essen'); await pg.keyboard.press('Escape')
    # Fragen: die Antwort steht sofort da, mit Figur, ohne „Eintragen“; „Ansehen“ führt hin und schließt
    d = mo(-3).day; await zeile(pg, f'Was hatte ich am {d}. an?', False); t = await text(pg, '#line-prev'); assert 'Hemd hellblau, Jeans jeansblau und Sneaker weiß' in t and await pg.locator('.line-a .day-fig svg').count() == 1 and await pg.locator('#line-ok').is_hidden(), t; await fits(pg, 'Antwort'); await shot(pg, 'zeile-antwort', dark)
    vor = await pg.evaluate(leer); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(80); assert await pg.evaluate(leer) == vor; await zeile(pg, 'Wann war ich zuletzt erkältet?', False); assert 'Zuletzt' in await text(pg, '.line-big') and 'krank' in await text(pg, '.line-big'); await tap(pg, '[data-a="line.to"]', 250); assert await pg.evaluate('location.hash') == '#/koerper/verlauf' and await pg.locator('#dlg[open]').count() == 0
    await go(pg, '#/heute'); await zeile(pg, 'Warum ist der Himmel blau?', False); assert 'noch keine Antwort' in await text(pg, '#line-prev'); await zeile(pg, 'Backup'); assert await pg.evaluate('location.hash') == '#/einstellungen/daten', 'ein Seitenname führt mit Enter hin'
    await go(pg, '#/heute'); await zeile(pg, 'hellbrauner Pullover', False); await tap(pg, '[data-a="line.piece"]', 150); assert await pg.locator('.piece-dl').count() == 1; await pg.keyboard.press('Escape'); await zeile(pg, 'Erkältungswelle', False); assert await pg.locator('.line-go').count() == 1; await pg.keyboard.press('Escape'); await change(pg, "S.settings.areas = Object.assign(S.settings.areas || {}, { welle: false })"); await zeile(pg, 'Erkältungswelle', False); assert await pg.locator('.line-go').count() == 0, 'Ausgeschaltetes wird nicht angeboten'; await pg.keyboard.press('Escape'); await change(pg, "S.settings.areas.zeile = false"); assert await pg.locator(AUF).count() == 0
    assert not errs, errs; await b.close()


async def pc(p):
    """Am PC öffnet der Schrägstrich die Zeile von jeder Seite aus, aber nicht beim Tippen."""
    b, pg, errs = await fresh(p, at(20, 15), w=1280, h=860, mobile=False, prep=BUERO); await wetter(pg); await fits(pg, 'Heute', 1280); await go(pg, '#/koerper/essen'); await pg.keyboard.press('/'); await pg.wait_for_selector('#line-in'); assert await pg.input_value('#line-in') == ''; await pg.keyboard.type('Espresso'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(120)
    assert len(await st(pg, f'.nutrition.log["{iso(0)}"]')) == 1 and await pg.evaluate('location.hash') == '#/koerper/essen'; await pg.click('.nf-in'); await pg.keyboard.type('1/2 Banane'); assert await pg.locator('#dlg[open]').count() == 0
    for r in ('heute/morgen', 'koerper/welle', 'einstellungen/aufkleber'): await go(pg, '#/' + r, wait=350); await fits(pg, r, 1280); await shot(pg, 'pc-' + r.replace('/', '-'))
    assert not errs, errs; await b.close()


# ---------- Aufkleber ----------
TAGS = "S.tags = [{ id: 'kaffee222222', name: 'Kaffeemaschine', act: 'line', v: 'Espresso' }, { id: 'vitamin22222', name: 'Vitamindose', act: 'line', v: 'Vitamin D und Kreatin' }, { id: 'bad222222222', name: 'Badspiegel', act: 'care', v: '' }, { id: 'tasche222222', name: 'Sporttasche', act: 'gym', v: '' }, { id: 'korb22222222', name: 'Wäschekorb', act: 'line', v: 'Outfit in die Wäsche' }, { id: 'seite2222222', name: 'Kühlschrank', act: 'page', v: '#/koerper/essen' }, { id: 'matte2222222', name: 'Yogamatte', act: 'stretch', v: '' }];"
NFC = "window.__nfc = []; window.NDEFReader = class { async write(m, o) { if (window.__fehler) throw new DOMException('x', window.__fehler); window.__nfc.push(m.records[0]); } async scan() {} };"
dran = lambda pg, id: pg.evaluate(f"location.hash = '#/tipp/{id}'")


async def aufkleber(p, dark):
    """Seite in den Einstellungen, anlegen und ändern; dranhalten trägt einmal ein, zeigt den Rückweg und führt weiter."""
    b, pg, errs = await fresh(p, at(7, 12), dark, prep=BUERO); await go(pg, '#/einstellungen/aufkleber'); assert await pg.locator('.tag-intro').count() == 1 and await pg.locator('.line-try .chip').count() == 6; await fits(pg, 'Aufkleber leer'); assert await st(pg, '.tags') is None, 'Ansehen ändert nichts'
    await tap(pg, '.line-try .chip:has-text("Kaffeemaschine")', 150); assert await pg.input_value('#tag-form [name="v"]') == 'Espresso' and '1 Tasse' in await text(pg, '#tag-prev'); await fits(pg, 'Fenster'); await shot(pg, 'aufkleber-neu', dark); await pg.fill('#tag-form [name="v"]', 'Blabla'); assert 'kann ein Aufkleber nicht' in await text(pg, '#tag-prev'); await tap(pg, '[data-a="tag.save"]'); assert await st(pg, '.tags') is None
    await pg.fill('#tag-form [name="v"]', '2 Espresso'); await tap(pg, '[data-a="tag.save"]', 150); T = await st(pg, '.tags'); assert len(T) == 1 and T[0]['v'] == '2 Espresso' and len(T[0]['id']) == 12 and await pg.locator('.line-try .chip').count() == 6, T
    await change(pg, TAGS); await fits(pg, 'Aufkleber'); await shot(pg, 'aufkleber', dark); n = lambda: st(pg, f'.nutrition.log["{iso(0)}"]')
    # Dranhalten: einmal eingetragen, die Adresse ist weg; noch in der Nähe zählt nicht doppelt; neu laden wiederholt nichts
    await dran(pg, 'kaffee222222'); await pg.wait_for_selector('.stk'); assert await text(pg, 'h1') == 'Espresso' and 'Kaffeemaschine, eingetragen um 7:12 Uhr' in await text(pg) and await pg.evaluate('location.hash') == '#/tipp'; await fits(pg, 'Bestätigung'); await shot(pg, 'aufkleber-ok', dark); assert len(await n()) == 1
    await dran(pg, 'kaffee222222'); await pg.wait_for_timeout(120); assert len(await n()) == 1, 'zweimal kurz nacheinander zählt einmal'; await pg.clock.fast_forward(20000); await dran(pg, 'kaffee222222'); await pg.wait_for_timeout(120); assert len(await n()) == 2; await tap(pg, '[data-a="tag.undo"]', 120); assert len(await n()) == 1 and 'Zurückgenommen' in await text(pg); await pg.reload(); await pg.wait_for_selector('.day-head'); assert len(await n()) == 1 and await pg.evaluate('location.hash') == '#/heute'
    await dran(pg, 'vitamin22222'); await pg.wait_for_selector('.stk'); assert (await st(pg, f'.remind.done["{iso(0)}"]')).keys() == {'morgens'}; await pg.clock.fast_forward(60000); await dran(pg, 'vitamin22222'); await pg.wait_for_timeout(120); t = await text(pg); assert 'Schon eingetragen' in t and '7:12 Uhr' in t and await pg.locator('[data-a="tag.undo"]').count() == 0, t
    await dran(pg, 'bad222222222'); await pg.wait_for_timeout(120); assert (await st(pg, '.grooming.last.bart')) == iso(0); await tap(pg, '[data-a="tag.undo"]', 120); assert (await st(pg, '.grooming.last.bart')) == iso(-4)
    await dran(pg, 'korb22222222'); await pg.wait_for_timeout(120); assert 'Kein Outfit eingetragen' in await text(pg, 'h1'); await dran(pg, 'seite2222222'); await pg.wait_for_timeout(150); assert await pg.evaluate('location.hash') == '#/koerper/essen'
    await dran(pg, 'tasche222222'); await pg.wait_for_timeout(250); assert await pg.evaluate('location.hash') == '#/training/session' and await st(pg, '.training.active.plan'); await change(pg, 'S.training.active = null'); await dran(pg, 'matte2222222'); await pg.wait_for_timeout(300); assert await pg.evaluate('location.hash') == '#/training/dehnen'; await change(pg, 'S.mob.active = null')
    # Unbekannt, etwa von einem anderen Gerät: belegen mit derselben Adresse
    await dran(pg, 'x%22%3E%3Cb%3E'); await pg.wait_for_timeout(120); assert await pg.evaluate('location.hash') == '#/heute'; await dran(pg, 'fremd2222222'); await pg.wait_for_timeout(150); assert 'Neuer Aufkleber' in await text(pg, 'h1'); await fits(pg, 'unbekannt'); await tap(pg, '[data-a="tag.take"]', 150); await pg.fill('#tag-form [name="name"]', 'Küche'); await pg.select_option('#tag-form [name="act"]', 'page'); await pg.wait_for_timeout(80); await pg.select_option('#tag-form [name="v"]', '#/outfit'); await fits(pg, 'Seite'); await tap(pg, '[data-a="tag.save"]', 200)
    T = (await st(pg, '.tags'))[-1]; assert [T['id'], T['name'], T['act'], T['v']] == ['fremd2222222', 'Küche', 'page', '#/outfit'] and await pg.evaluate('location.hash') == '#/einstellungen/aufkleber', T
    await tap(pg, '[data-a="tag.edit"][data-id="fremd2222222"]', 150); await tap(pg, '[data-a="tag.del"]', 120); assert len(await st(pg, '.tags')) == 7; await tap(pg, '#toast [data-a="toast.undo"]'); assert len(await st(pg, '.tags')) == 8; assert not errs, errs; await b.close()


class Netz(v234.Api): pass


async def web(p):
    """Web-Build: die zweite Zeile der Nachricht am Abend, NFC beschreiben, die Sperre und zwei Fenster."""
    P = v234; srv = http.server.ThreadingHTTPServer(('127.0.0.1', P.PORT), functools.partial(P.Api, directory=str(ROOT / 'dist' / 'web'), rules=rules(ROOT / 'dist' / 'web'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    try: await nachricht(b); await beschreiben(b); await gesperrt(b); await fenster(b)
    finally: await b.close(); srv.shutdown()


async def nachricht(b):
    P = v234; n = datetime.datetime.now(); jetzt = f'{n.hour:02d}:{n.minute:02d}'; abend = jetzt if jetzt >= '17:00' else '23:59'; d = TAG + datetime.timedelta(days=1)
    ph = await P.Phone(b).open(prep=f"S.settings.week[{JS(d)}] = 'buero'; S.settings.way = {{ go: '06:45', by: 'auto' }}; S.settings.bag = ['Laptop'];"); pg = ph.pg; await P.go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); assert 'als zweite Zeile um 21:00' in await text(pg, '#rm-panel'); await ph.on()
    plan = await ph.kv('plan'); A = plan['ahead']; assert A['t'] == '21:00' and len(A['days']) == 4 and A['days'][1]['k'] == 'buero' and A['days'][1]['go'] == '06:45' and A['days'][1]['bag'][-1] == 'Laptop' and A['days'][1]['last'], A; assert 'Laptop' not in json.dumps(P.CALLS) and '06:45' not in json.dumps(P.CALLS), 'der Server erfährt nichts davon'
    # Was der Service Worker abends sagt: Wetter von jetzt, ohne Netz das letzte aus der App; gefragt wird ohne zu warten
    W = ph.ctx.service_workers[-1]; line = "async ([d, kalt]) => { const r = await Remind.kv('plan'); self.fetch = kalt == null ? async () => { throw new Error('offline'); } : async u => new Response(JSON.stringify(kalt), { status: 200 }); const x = await rmAhead(r, new Date(d + 'T21:00:00'), ''); return x && x.h + ': ' + x.b; }"
    jetzt_line = await W.evaluate(line, [iso(0), fixture(-6, 0)]); assert jetzt_line.startswith('Morgen Büro, 6:45 los: −') and 'Scheiben kratzen' in jetzt_line and jetzt_line.endswith('und Laptop.'), jetzt_line
    alt = await W.evaluate(line, [iso(0), None]); assert alt.startswith('Morgen Büro, 6:45 los: ') and alt != jetzt_line and 'Laptop' in alt, alt
    # Die Nachricht selbst, zugestellt zur Uhrzeit von jetzt: nur am Abend möglich, sonst prüft push_test.js die Zusammensetzung
    if jetzt >= '17:05':
        await ph.state(f"S.remind.list.find(x => x.id === 'abends').t = '{jetzt}'"); await pg.evaluate("window.HaltungDebug.render()"); await pg.click('#rm-panel [data-a="rm.flag"][data-k="names"]'); await pg.click('#rm-panel [data-a="rm.flag"][data-k="names"]'); await pg.wait_for_timeout(1900)
        L = await ph.push(1); N = next(x for x in L if x[0] == 'rm-abends'); assert N[2].startswith('Morgen ') and N[3] == ['Eingenommen', 'Morgen ansehen'], L; await ph.click('rm-abends')
        async def da(): return await pg.evaluate('location.hash') == '#/heute/morgen' and await pg.locator('.day-row.point[data-row="rem-abends"]').count() == 1
        await P.until(da, 'Seite Morgen mit der Erinnerung')
    await P.go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); await pg.click('#rm-panel [data-a="rm.flag"][data-k="ahead"]'); await pg.wait_for_timeout(1900); assert (await ph.kv('plan'))['ahead'] is None; await ph.fits('Erinnerungen'); await ph.done()


async def beschreiben(b):
    P = v234; ph = await P.Phone(b).open(prep=TAGS); pg = ph.pg; await ph.ctx.add_init_script(NFC); await ph.state('S.tags = []'); await P.go(ph, '#/einstellungen', 'a.go-row'); AUF_ROW = 'a.go-row[href="#/einstellungen/aufkleber"]'; assert await pg.locator(AUF_ROW).count() == 0, 'ohne NFC und ohne Aufkleber keine Zeile'
    await pg.reload(); await pg.wait_for_selector(AUF_ROW); await ph.state(TAGS); await P.go(ph, '#/einstellungen/aufkleber', '.tag-list')
    await pg.click('[data-a="tag.edit"][data-id="kaffee222222"]'); await pg.wait_for_selector('[data-a="tag.write"]'); await pg.evaluate("window.__fehler = 'NotReadableError'"); await pg.click('[data-a="tag.write"]'); await pg.wait_for_selector('.stk-hold .off'); assert 'NFC ist am Handy ausgeschaltet' in await text(pg, '#dlg'); await ph.fits('NFC aus')
    await pg.evaluate("window.__fehler = ''"); await pg.click('[data-a="tag.write"]'); await pg.wait_for_function("document.querySelector('.stk-hold p')?.textContent.startsWith('Fertig')"); R = await pg.evaluate('window.__nfc'); assert R == [{'recordType': 'url', 'data': P.ORG + '/#/tipp/kaffee222222'}] and len(R[0]['data']) < 130, R; await ph.fits('NFC fertig'); await ph.shot('nfc')
    # Liegt er noch am Handy, öffnet Android ihn sofort: dann nur die Bestätigung, kein Eintrag
    await pg.click('#dlg [data-a="dlg.close"]:has-text("Fertig")'); await dran(pg, 'kaffee222222'); await pg.wait_for_selector('.stk'); assert 'Der Aufkleber geht' in await text(pg) and not await pg.evaluate(f"({D}.state.nutrition.log || {{}})[{D}.E.today()]"); await ph.done()


async def gesperrt(b):
    """Mit Fingerabdruck-Sperre: der Aufkleber trägt ein und zeigt nur, was auf ihm steht; alles andere fragt."""
    P = v234; zu = "document.documentElement.classList.contains('is-locked')"; ph = await P.Phone(b).open(prep=TAGS + "S.health.days = {};"); pg = ph.pg
    await pg.evaluate("localStorage.setItem('chrisos.lock', JSON.stringify({ id: 'AAAA', at: '2026-01-01' }))"); log = f"({D}.state.nutrition.log[{D}.E.today()] || []).length"
    async def kalt(h): await pg.goto('about:blank'); await pg.goto(P.ORG + '/' + h); await pg.wait_for_selector('.shell', state='attached'); await pg.wait_for_timeout(700)
    await kalt('#/tipp/kaffee222222'); assert not await pg.evaluate(zu) and await pg.evaluate('Lock.limited()') and await pg.evaluate(log) == 1; t = await text(pg); assert 'Espresso' in t and 'Kaffeemaschine' in t and 'Eiweiß' not in t, t
    await pg.click('.stk a[href="#/heute"]'); await pg.wait_for_timeout(300); assert await pg.evaluate(zu), 'der Weg nach Heute fragt nach dem Fingerabdruck'
    # Schon gesperrt und dann drangehalten: die Abfrage verschwindet, eingetragen wird trotzdem
    await pg.evaluate(f"{D}.state.tags.forEach(t => {{ t.last = 0; }})"); await dran(pg, 'kaffee222222'); await pg.wait_for_timeout(300); assert not await pg.evaluate(zu) and await pg.evaluate(log) == 2; await pg.evaluate("location.hash = '#/koerper/tag'"); await pg.wait_for_timeout(300); assert await pg.evaluate(zu)
    await kalt('#/tipp/bad222222222'); t = await text(pg); assert not await pg.evaluate(zu) and ('Pflege abgehakt' in t or 'Schon erledigt' in t) and 'Bart' not in t, t
    for h in ('#/tipp/seite2222222', '#/tipp/fremd2222222', '#/heute'): await kalt(h); assert await pg.evaluate(zu), h
    await kalt('#/tipp/matte2222222'); assert not await pg.evaluate(zu) and await pg.evaluate('location.hash') == '#/training/dehnen'; await ph.state('S.mob.active = null')
    await kalt('#/tipp/tasche222222'); assert not await pg.evaluate(zu) and await pg.evaluate('location.hash') == '#/training/session'; await pg.evaluate("location.hash = '#/heute'"); await pg.wait_for_timeout(300); assert await pg.evaluate(zu); ph.errs[:] = [e for e in ph.errs if 'credential' not in e.lower()]; await ph.done()


async def fenster(b):
    """Der Aufkleber geht in einem eigenen Tab auf, während die App im Hintergrund offen ist: beide Einträge bleiben."""
    P = v234; ph = await P.Phone(b).open(prep=TAGS + "S.meta.changedAt = null;"); pg = ph.pg; await pg.reload(); await pg.wait_for_selector('.shell'); zwei = await ph.ctx.new_page(); await zwei.goto(P.ORG + '/#/tipp/kaffee222222'); await zwei.wait_for_selector('.stk'); await pg.wait_for_timeout(300)
    log = f"({D}.state.nutrition.log[{D}.E.today()] || []).map(e => e.name)"; assert await pg.evaluate(log) == ['Espresso'], 'das erste Fenster hat es übernommen'; await pg.bring_to_front(); await pg.click('.line-open'); await pg.fill('#line-in', 'Skyr'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
    assert await zwei.evaluate(log) == ['Espresso', 'Skyr'] and [e['name'] for e in (await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).nutrition.log"))[iso(0)]] == ['Espresso', 'Skyr']
    # Auch ohne das Ereignis (eingefrorenes Fenster): vor dem nächsten Tipp wird der neuere Stand geholt
    await pg.evaluate("window.addEventListener('storage', e => e.stopImmediatePropagation(), true)"); await zwei.bring_to_front(); await dran(zwei, 'vitamin22222'); await zwei.wait_for_timeout(200); await pg.bring_to_front(); await pg.click('.line-open'); await pg.fill('#line-in', 'Apfel'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
    S = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))"); assert [e['name'] for e in S['nutrition']['log'][iso(0)]] == ['Espresso', 'Skyr', 'Apfel'] and 'morgens' in S['remind']['done'][iso(0)]; await ph.done()


TEILE = {'morgen': morgen, 'abreise': abreise, 'raus': raus, 'welle': welle, 'eintragen': eintragen, 'zeile': zeile_fenster, 'pc': pc, 'aufkleber': aufkleber, 'web': web}
ZWEI = {'morgen', 'raus', 'welle', 'zeile', 'aufkleber'}


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        for k in sys.argv[1:] or TEILE:
            for dark in ((False, True) if k in ZWEI else (None,)): await (TEILE[k](p) if dark is None else TEILE[k](p, dark))
            print('ok', k, flush=True)
    print('Version 2.40: alle Tests bestanden, keine Konsolenfehler')


if __name__ == '__main__':
    asyncio.run(main())
