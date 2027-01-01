"""Version 2.38. Vier Bereiche (K89 Etappe 2), bei 360 px hell und dunkel und am PC: ein Menü mit Heute, Training, Körper und Outfit, die
Einstellungen hinter dem Zeichen oben auf Heute. Jede alte Adresse führt an ihren neuen Ort, beim Öffnen, beim Antippen und aus einer
Nachricht, ohne einen Schritt mehr im Verlauf des Browsers; jede Unterseite führt mit einem Tipp zurück. Körper zeigt die letzten vier
Wochen, Verlauf eine Zeitachse und höchstens drei Sätze, Arzt alles an einem Ort. Nichts verloren: Jede Funktion von 2.37 ist noch da,
und kein Eintrag ändert sich. Ohne Konsolenfehler."""
import asyncio, functools, http.server, json, pathlib, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import v234
from run import async_playwright, URL
from dichte import COUNT, PAGES
from serve_web import rules
from v235 import D, H, VIEL, W, at, change, fits, fresh, go, iso, st, tap

ROOT, SHOTS = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path('/tmp/v238')
MENU = ['Heute', 'Training', 'Körper', 'Outfit']
# Alte Adresse: neue, Titel, Zeile, die dort aufgeht, Punkt im Menü
ALT = {
    'gesundheit': ('koerper/tag', 'Tageseintrag', '', 'Körper'), 'gesundheit/verlauf': ('koerper/verlauf', 'Verlauf', '', 'Körper'), 'gesundheit/muster': ('koerper/verlauf', 'Verlauf', '', 'Körper'),
    'gesundheit/aerzte': ('koerper/arzt', 'Arzt', '', 'Körper'), 'gesundheit/medikamente': ('koerper/arzt', 'Arzt', 'medikamente', 'Körper'), 'gesundheit/bericht': ('koerper/arzt', 'Arzt', 'bericht', 'Körper'),
    'gesundheit/experimente': ('koerper/experimente', 'Experimente', '', 'Körper'), 'pflege': ('koerper/pflege', 'Pflege', '', 'Körper'), 'pflege/einkauf': ('koerper/pflege', 'Pflege', 'einkauf', 'Körper'),
    'training/ernaehrung': ('koerper/essen', 'Essen', '', 'Körper'), 'training/fortschritt': ('training/verlauf', 'Verlauf', 'fortschritt', 'Training'), 'outfit/listen': ('outfit/looks', 'Schrank', '', 'Outfit'),
    # Diese heißen noch so
    'training': ('training', 'Training', '', 'Training'), 'training/verlauf': ('training/verlauf', 'Verlauf', '', 'Training'), 'training/trainer': ('training/trainer', 'Pläne und Trainer', '', 'Training'),
    'training/zuhause': ('training/zuhause', 'Dehnen', '', 'Training'), 'outfit': ('outfit', 'Outfit', '', 'Outfit'), 'outfit/schrank': ('outfit/schrank', 'Schrank', '', 'Outfit'), 'outfit/looks': ('outfit/looks', 'Schrank', '', 'Outfit'),
    'outfit/reisen': ('outfit/reisen', 'Reisen', '', 'Outfit'), 'outfit/analyse': ('outfit/analyse', 'Analyse', '', 'Outfit'), 'outfit/inspiration': ('outfit/inspiration', 'Inspiration', '', 'Outfit'),
    'outfit/einkauf': ('outfit/einkauf', 'Einkauf', '', 'Outfit'), 'einstellungen': ('einstellungen', 'Einstellungen', '', 'Heute')}
# Wohin „Zurück“ auf jeder Unterseite führt
UP = {'training/zuhause': 'training', 'training/verlauf': 'training', 'training/trainer': 'training', 'koerper/verlauf': 'koerper', 'koerper/tag': 'koerper/verlauf', 'koerper/essen': 'koerper', 'koerper/pflege': 'koerper',
      'koerper/arzt': 'koerper', 'koerper/experimente': 'koerper', 'outfit/schrank': 'outfit', 'outfit/looks': 'outfit', 'outfit/reisen': 'outfit', 'outfit/analyse': 'outfit/schrank', 'outfit/inspiration': 'outfit/schrank',
      'outfit/einkauf': 'outfit/schrank', 'einstellungen': 'heute', **{'einstellungen/' + k: 'einstellungen' for k in ('erinnerungen', 'bereiche', 'ich', 'google', 'daten', 'app')}}
ALLES = "S.settings.areas = { exp: true, inspiration: true, einkauf: true };"
GYM = "const P0 = S.training.plans.find(p => p.items.length); S.training.sessions = [9, 2].map(k => ({ id: 's' + k, date: E.addDays(t, -k), start: E.parse(E.addDays(t, -k)).getTime() + 64800000, minutes: 55, plan: P0.id, name: P0.name, entries: P0.items.slice(0, 5).map(it => ({ ex: it.ex, rir: 2, sets: [1, 2, 3].map(() => ({ kg: 30, reps: 10, done: true })) })) }));"
# Wörter, Tippflächen und Kästen auf dem ersten Bildschirm (390 x 844). Auf Training stehen seine drei Trainings aus 2.36, jedes mit „Starten“; Heute prüfen v235 und v236
BUDGET = {'training': (64, 16, 5), 'koerper': (45, 12, 5), 'outfit': (45, 12, 5), 'einstellungen': (70, 12, 5)}
HOCH = {'outfit/schrank', 'outfit/looks', 'outfit/analyse', 'outfit/inspiration'}  # höher als zwei Bildschirme, bis Etappe 3 sie neu ordnet
wo = lambda pg: pg.evaluate("location.hash")
title = lambda pg: pg.inner_text('#view h1')
nav = lambda pg, s='.tabbar': pg.eval_on_selector_all(s + ' [aria-current="page"]', 'L => L.map(e => e.textContent.trim()).join()')
offen = lambda pg, k: pg.evaluate("""k => { const f = document.querySelector(`[data-fold="${k}"]`), r = f && f.getBoundingClientRect(); return !!f && f.classList.contains('open') && r.top > -2 && r.top < innerHeight * 0.75; }""", k)
# Vier Wochen mit bekannten Werten: Schlaf 7,5 h, an vier Tagen Kopfschmerzen nach 5,5 h; Gewicht jede Woche
WOCHEN = """S.health.days = {}; for (let k = 27; k >= 0; k--) { const bad = [3, 9, 16, 23].includes(k); S.health.days[E.addDays(t, -k)] = { sym: bad ? { kopf: 1 } : {}, none: !bad, meas: [], f: {}, sleepH: bad ? 5.5 : 7.5, mood: 4, energy: 3, stress: 2, t: Date.now() }; }
  S.training.bodyweight = [[24, 74], [17, 74.4], [10, 74.1], [3, 74.6]].map(([k, kg]) => ({ date: E.addDays(t, -k), kg })); S.settings.proteinGoal = 130; S.nutrition.log = { [t]: [{ id: 'n1', name: 'Skyr', amt: '250 g', g: 250, p: 28, kcal: 160, slot: 'morgen', time: '08:10' }] };
  S.health.vorsorge.forEach(v => { v.last = E.addDays(t, -20); }); S.health.vorsorge.find(v => v.id === 'zahn').last = E.addDays(t, -700); S.health.followups = []; S.health.appts = []; S.health.meds = [];
  S.grooming.tasks.forEach(x => { S.grooming.last[x.id] = t; }); delete S.settings.areas;"""


async def menue(p, dark):
    b, pg, errs = await fresh(p, at(9), dark); tag = '-dunkel' if dark else ''
    assert (await pg.inner_text('.tabbar')).split() == MENU and await pg.locator('.rail').is_hidden()
    box = await pg.eval_on_selector_all('.tabbar a', 'L => L.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), e.scrollWidth <= e.clientWidth]; })'); assert len({x[0] for x in box}) <= 2 and min(x[1] for x in box) >= 48 and all(x[2] for x in box), box
    for n in MENU:
        await pg.click(f'.tabbar a:text-is("{n}")'); await pg.wait_for_timeout(120); assert await nav(pg) == n and (n == 'Heute' or await title(pg) == n) and await pg.locator('.page-up').count() == 0, n
    # Die Einstellungen: ein Zeichen oben rechts auf Heute, groß genug für den Daumen; dort bleibt Heute markiert, ein Tipp führt zurück
    await pg.click('.tabbar a >> nth=0'); await pg.wait_for_selector('.day-set'); r = await pg.evaluate("(() => { const e = document.querySelector('.day-set'), r = e.getBoundingClientRect(); return [r.width, r.height, r.right, r.top, e.getAttribute('aria-label')]; })()")
    assert min(r[:2]) >= 44 and r[2] <= W and r[3] < 60 and r[4] == 'Einstellungen', r
    await tap(pg, '.day-set', 150); assert (await wo(pg), await title(pg), await nav(pg), await pg.inner_text('.page-up')) == ('#/einstellungen', 'Einstellungen', 'Heute', 'Heute')
    await fits(pg, 'Einstellungen'); await pg.screenshot(path=str(SHOTS / f'einstellungen{tag}.png')); await tap(pg, '.page-up', 150); assert await wo(pg) == '#/heute'
    assert not errs, errs; await b.close()


async def adressen(p):
    b, pg, errs = await fresh(p, at(9), prep=VIEL + ALLES + GYM); leer = "sessionStorage.removeItem('chrisos.open')"
    for h, (neu, t, zeile, punkt) in ALT.items():
        # Beim Öffnen, wie aus dem Kalender oder einer Nachricht bei geschlossener App
        await pg.evaluate(leer); await pg.goto('about:blank'); await pg.goto(URL + '#/' + h); await pg.wait_for_selector('#view .page'); await pg.wait_for_timeout(150)
        assert (await wo(pg), await title(pg), await nav(pg)) == ('#/' + neu, t, punkt), (h, await wo(pg), await title(pg)); assert not zeile or await offen(pg, zeile), (h, 'Zeile zu oder nicht zu sehen')
        # Beim Antippen in der offenen App: dieselbe Seite, und ein Schritt zurück ist ein Schritt zurück
        await pg.evaluate(leer); await go(pg, '#/heute'); await go(pg, '#/' + h); assert (await wo(pg), await title(pg)) == ('#/' + neu, t) and (not zeile or await offen(pg, zeile)), (h, 'angetippt'); await pg.go_back(); await pg.wait_for_timeout(120); assert await wo(pg) == '#/heute', (h, 'zurück')
    # Mit einer Zeile als drittem Teil, ein Vertipper und ein Bereich, der aus ist
    await go(pg, '#/koerper/verlauf/gewicht'); assert await wo(pg) == '#/koerper/verlauf' and await offen(pg, 'gewicht'); await go(pg, '#/gibtsnicht'); assert await nav(pg) == 'Heute'; await go(pg, '#/gesundheit/gibtsnicht'); assert await title(pg) == 'Tageseintrag'
    await change(pg, 'S.settings.areas = {}'); await go(pg, '#/gesundheit/experimente'); assert await title(pg) == 'Körper'; await go(pg, '#/outfit/inspiration'); assert await title(pg) == 'Outfit'
    assert not errs, errs; await b.close()


async def zurueck(p):
    b, pg, errs = await fresh(p, at(9), prep=VIEL + ALLES); assert set(UP) | {'heute', 'training', 'koerper', 'outfit'} == set(PAGES), set(PAGES) ^ set(UP)
    for h, up in UP.items():
        await go(pg, '#/' + h); assert await pg.locator('.page-up').count() == 1 and await pg.locator('#view h1').count() == 1, h; r = await pg.evaluate("document.querySelector('.page-up').getBoundingClientRect().height"); assert r >= 44, (h, r); await tap(pg, '.page-up', 150); assert await wo(pg) == '#/' + up, (h, await wo(pg))
    # Der Weg zurück auf der Seite und der vom Handy führen nicht im Kreis: nach „Körper“ geht es weiter zurück zu Heute, nicht wieder in den Verlauf
    await go(pg, '#/heute'); await pg.click('.tabbar a:text-is("Körper")'); await pg.click('.trend a >> nth=0'); await pg.wait_for_timeout(150); assert await wo(pg) == '#/koerper/verlauf'; await tap(pg, '.page-up', 150); assert await wo(pg) == '#/koerper'; await pg.go_back(); await pg.wait_for_timeout(150); assert await wo(pg) == '#/heute', await wo(pg)
    # Wer direkt auf der Unterseite landet, kommt trotzdem eine Ebene höher
    await pg.goto('about:blank'); await pg.goto(URL + '#/einstellungen/daten'); await pg.wait_for_selector('.page-up'); await tap(pg, '.page-up', 150); assert await wo(pg) == '#/einstellungen'; await tap(pg, '.page-up', 150); assert await wo(pg) == '#/heute'
    # Eine offene Reise liegt noch eine Ebene tiefer: erst zur Liste, dann zu Outfit
    await change(pg, "S.trips = [{ id: 't1', name: 'Städtetrip', loc: null, kind: 'privat', from: E.addDays(t, 3), to: E.addDays(t, 5), occ: {}, wx: null, packed: {}, extra: [], created: Date.now() }]"); await go(pg, '#/outfit/reisen'); await tap(pg, '[data-a="trip.open"]', 150); assert await title(pg) == 'Städtetrip'
    await tap(pg, '.page-up', 150); assert await title(pg) == 'Reisen' and await wo(pg) == '#/outfit/reisen'; await tap(pg, '.page-up', 150); assert await wo(pg) == '#/outfit'
    assert not errs, errs; await b.close()


async def seiten(p, dark):
    """Jede Seite zu und mit allen Zeilen offen: nichts ragt heraus, höchstens ein gefüllter Knopf vorn, Budget und Höhe."""
    w, h = (W, H) if dark else (390, 844); b, pg, errs = await fresh(p, at(12), dark, w=w, h=h, prep="E.initGrooming(S, t); Object.assign(S.meta.dismissed = S.meta.dismissed || {}, { welcome: true, careStart: true, push: true });" + ALLES); V = {}
    for r in PAGES:
        await go(pg, '#/' + r, wait=250); await pg.evaluate('window.scrollTo(0, 0)'); await fits(pg, r + ', zu', w); v = V[r] = await pg.evaluate(COUNT)
        n = await pg.evaluate("[...document.querySelectorAll('#view .btn:not(.quiet):not(.ghost):not(:disabled)')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.top < innerHeight - 60 && e.checkVisibility(); }).length"); assert n <= 1, (r, n, 'gefüllte Knöpfe')
        if not dark:
            assert r not in BUDGET or all(x <= y for x, y in zip(v, BUDGET[r])), (r, v, BUDGET[r]); assert r in HOCH or v[3] <= 2, (r, v[3], 'höher als zwei Bildschirme')
    await pg.evaluate("sessionStorage.setItem('chrisos.open', JSON.stringify({ '*': true }))"); await pg.reload(); await pg.wait_for_selector('#view .page')
    for r in PAGES: await go(pg, '#/' + r, wait=250); await fits(pg, r + ', offen', w)
    assert not errs, errs; await b.close()


async def koerper(p, dark):
    b, pg, errs = await fresh(p, at(10), dark, prep=VIEL + WOCHEN); tag = '-dunkel' if dark else ''; await go(pg, '#/koerper'); Z = lambda: pg.eval_on_selector_all('.trend', "L => L.map(e => [e.querySelector('.fold-title').textContent, e.querySelector('.trend-s').textContent])")
    R = lambda: pg.eval_on_selector_all('.rows .go-row', "L => L.map(e => [e.querySelector('.fold-title').textContent, (e.querySelector('.fold-state') || {}).textContent || ''])")
    assert await Z() == [['Schlaf', 'im Schnitt 7,2 h'], ['Gewicht', '74,6 kg'], ['Beschwerden', 'an 4 Tagen']], await Z(); A = dict(await R()); assert list(A) == ['Essen', 'Pflege', 'Arzt'] and A['Essen'] == '28 von 130 g Eiweiß' and A['Arzt'] == 'Zahnarzt-Kontrolle fällig' and A['Pflege'] == 'Bart in 3 Tagen', A
    # Die Linien: je Nacht ein Punkt, je Tag ein Kreis, gefüllt an Tagen mit Beschwerden; für Vorleser steht dasselbe in Worten da
    assert await pg.evaluate("(document.querySelector('.trend .spark path').getAttribute('d').match(/[ML]/g) || []).length") == 28 and await pg.locator('.dg').count() == 28 and await pg.locator('.dg.on').count() == 4; assert all([await e.get_attribute('aria-label') for e in await pg.query_selector_all('.spark')])
    await fits(pg, 'Körper'); await pg.screenshot(path=str(SHOTS / f'koerper{tag}.png'))
    # Plus am Gewicht trägt ein, ohne die Seite zu wechseln; die drei Zeilen führen in den Verlauf, an ihre Stelle
    await tap(pg, '.trend-add', 150); await pg.fill('#dlg input[type="number"], #dlg input[inputmode="decimal"]', '75.2'); await pg.click('#dlg .btn:not(.quiet):not(.ghost)'); await pg.wait_for_timeout(200); assert (await Z())[1] == ['Gewicht', '75,2 kg'] and await wo(pg) == '#/koerper' and len(await st(pg, '.training.bodyweight')) == 5
    for n, k in (('Schlaf', ''), ('Gewicht', 'gewicht'), ('Beschwerden', 'beschwerden')):
        await pg.evaluate("sessionStorage.removeItem('chrisos.open')"); await go(pg, '#/koerper'); await pg.click(f'.trend a:has(.fold-title:text-is("{n}"))'); await pg.wait_for_timeout(200); assert await wo(pg) == '#/koerper/verlauf' and (not k or await offen(pg, k)), n
    # Ohne Einträge: Worte statt leerer Linien
    await change(pg, "S.health.days = {}; S.training.bodyweight = [];"); await go(pg, '#/koerper'); assert await Z() == [[n, 'noch nichts eingetragen'] for n in ('Schlaf', 'Gewicht', 'Beschwerden')] and await pg.locator('.spark').count() == 0; await fits(pg, 'Körper leer'); await go(pg, '#/koerper/verlauf'); await fits(pg, 'Verlauf leer')
    # Warnzeichen stehen auch hier oben, mit Nummer
    red = await pg.evaluate(f"{D}.H.SYMPTOMS.find(s => s.g === 'Warnzeichen').id"); await change(pg, f"S.health.days[t] = {{ sym: {{ '{red}': 2 }}, meas: [], f: {{}} }}"); await go(pg, '#/koerper'); assert '116 117' in await pg.inner_text('.day-alert') and '112' in await pg.inner_text('.day-alert'); await fits(pg, 'Warnzeichen')
    assert not errs, errs; await b.close()


async def verlauf(p, dark):
    b, pg, errs = await fresh(p, at(10), dark, prep=VIEL + WOCHEN); tag = '-dunkel' if dark else ''; await go(pg, '#/koerper/verlauf'); S = lambda: pg.eval_on_selector_all('.seen li', 'L => L.map(e => e.textContent.replace(/\\u00a0/g, " "))')
    # Eine Zeitachse für Schlaf, Beschwerden und Gewicht, darunter höchstens drei Sätze und der Satz, dass es Hinweise sind
    c = await pg.text_content('.tr-axis .chart'); assert all(x in c for x in ('Schlaf', 'Beschwerden', 'Gewicht')), c; L = await S(); assert 1 <= len(L) <= 3 and L[0] == 'Kopfschmerzen: An 4 von 4 Tagen hattest du unter 6,5 h geschlafen, sonst an 0 % der Tage.', L
    assert 'Das sind Hinweise, keine Beweise.' in await pg.inner_text('#view'); await fits(pg, 'Verlauf'); await pg.screenshot(path=str(SHOTS / f'verlauf{tag}.png'))
    for v in ('90', '365', '30'): await tap(pg, f'[data-a="tr.range"][data-v="{v}"]', 250); await fits(pg, 'Verlauf ' + v); assert len(await S()) <= 3 and await pg.get_attribute(f'[data-a="tr.range"][data-v="{v}"]', 'aria-pressed') == 'true'
    # Ein früherer Tag: Tageseintrag, eine Ebene tiefer; der Schritt zurück führt wieder hierher
    await tap(pg, 'a[href="#/koerper/tag"]', 150); assert (await title(pg), await pg.inner_text('.page-up')) == ('Tageseintrag', 'Verlauf'); await fits(pg, 'Tageseintrag')
    for h in ('koerper/verlauf', 'koerper/tag', 'koerper/arzt'): await go(pg, '#/' + h); f = await pg.inner_text('.page-foot'); assert all(x in f for x in ('ersetzen keine ärztliche Beratung', '116 117', '112')), (h, f)
    assert not errs, errs; await b.close()


async def arzt(p, dark):
    b, pg, errs = await fresh(p, at(10), dark, prep=VIEL + WOCHEN + "S.health.record = { allergies: '', conditions: '', supplements: '', notes: '' };"); await go(pg, '#/koerper/arzt'); next_ = lambda: pg.inner_text('.hero')
    # Fällige Vorsorge: „Termin“ öffnet den Dialog mit Arzt und Anlass, danach steht der Termin da und „fällig“ ist weg
    assert 'Zahnarzt' in await next_() and 'fällig seit' in await next_(); await fits(pg, 'Arzt'); await pg.screenshot(path=str(SHOTS / f'arzt{"-dunkel" if dark else ""}.png')); await tap(pg, '[data-a="appt.new"][data-vs="zahn"]', 150)
    assert await pg.input_value('#dlg select[name="doc"]') == 'd-zahn'; await pg.fill('#dlg input[name="date"]', iso(9)); await pg.click('#dlg [data-a="appt.save"]'); await pg.wait_for_timeout(200); a = (await st(pg, '.health.appts'))[0]; assert (a['doc'], a['date'], a['vs']) == ('d-zahn', iso(9), 'zahn') and 'fällig seit' not in await next_(), a
    await go(pg, '#/koerper'); assert 'Zahnarzt' in await pg.inner_text('a.go-row[href="#/koerper/arzt"] .fold-state') and 'fällig' not in await pg.inner_text('a.go-row[href="#/koerper/arzt"] .fold-state')
    # Medikamente und Bericht sind Zeilen derselben Seite; feste Angaben stehen nur unter Einstellungen, Über mich
    await go(pg, '#/koerper/arzt'); await tap(pg, 'button.fold-head[data-k="medikamente"]', 150); assert await pg.locator('[data-a="med.new"]').count() == 1; await tap(pg, 'button.fold-head[data-k="bericht"]', 150); assert await pg.locator('[data-a="rep.open"]').count() == 1 and await pg.locator('[data-c="rec.set"]').count() == 0; await fits(pg, 'Arzt offen')
    await tap(pg, 'a[href="#/einstellungen/ich/me-health"]', 200); assert (await wo(pg), await title(pg)) == ('#/einstellungen/ich', 'Über mich') and await offen(pg, 'me-health') and await pg.eval_on_selector_all('[data-c="rec.set"]', 'L => L.map(e => e.dataset.k)') == ['allergies', 'conditions', 'supplements', 'notes', 'name']; await fits(pg, 'Über mich')
    assert not errs, errs; await b.close()


async def einstellungen(p, dark):
    b, pg, errs = await fresh(p, at(10), dark); await go(pg, '#/einstellungen'); L = await pg.eval_on_selector_all('#view .go-row', "L => L.map(e => e.getAttribute('href').split('/').pop())"); assert L == ['erinnerungen', 'bereiche', 'ich', 'google', 'daten', 'app'], L
    for k in L: await go(pg, '#/einstellungen'); await tap(pg, f'a.go-row[href="#/einstellungen/{k}"]', 200); assert await wo(pg) == '#/einstellungen/' + k and await nav(pg) == 'Heute', k; await fits(pg, k)
    await go(pg, '#/einstellungen/app'); await tap(pg, '[data-a="theme"][data-v="dark"]'); assert await pg.evaluate("document.documentElement.dataset.theme") == 'dark'; await tap(pg, '.page-up', 150); assert 'dunkel' in await pg.inner_text('a.go-row[href="#/einstellungen/app"]')
    await go(pg, '#/einstellungen/daten')
    for s, name in (('[data-a="backup.export"]', 'chris-os-backup'), ('[data-a="rep.csv"]', 'gesundheit-')):
        async with pg.expect_download() as dl: await pg.click(s)
        assert (await dl.value).suggested_filename.startswith(name), name
    assert await pg.locator('input[data-c="backup.import"]').count() == 1 and await pg.locator('[data-a="reset"]').count() == 1
    assert not errs, errs; await b.close()


async def schrank(p):
    """Ein Schrank mit Teilen und Looks; lange Listen zeigen zwölf und dann „Alle“."""
    b, pg, errs = await fresh(p, at(10)); await go(pg, '#/outfit'); assert 'Teile' in await pg.inner_text('a.go-row[href="#/outfit/schrank"] .fold-state'); await tap(pg, 'a.go-row[href="#/outfit/schrank"]', 200); n = len(await st(pg, '.wardrobe.items'))
    assert await pg.eval_on_selector_all('nav.tabs a', 'L => L.map(e => e.textContent)') == ['Teile', 'Looks'] and await pg.locator('.wcard').count() == 12 < n; await tap(pg, '[data-a="fold"][data-k="w-all"]', 200); assert await pg.locator('.wcard').count() > 12; await fits(pg, 'alle Teile')
    await tap(pg, 'nav.tabs a:text-is("Looks")', 200); assert await wo(pg) == '#/outfit/looks' and await title(pg) == 'Schrank'; await fits(pg, 'Looks'); await tap(pg, 'a.go-row[href="#/outfit/analyse"]', 200); assert await title(pg) == 'Analyse'
    # Outfit: „Teile tauschen“, „Tag und Anlass“ und „Warum?“ als Textknöpfe, je einer offen zeigt seinen Inhalt
    await go(pg, '#/outfit')
    for k, s in (('fit-parts', '[data-a="o.swap"]'), ('fit-when', '[data-a="occ"], [data-c="occ"], .schips, .seg'), ('fit-why', '.fit-more')): await tap(pg, f'.hero-acts [data-k="{k}"]', 150); assert await pg.get_attribute(f'.hero-acts [data-k="{k}"]', 'aria-expanded') == 'true' and await pg.locator(s).count() >= 1, k; await fits(pg, k)
    assert not errs, errs; await b.close()


async def nichts_verloren(p):
    """Jede Aktion, die es auf den 25 Seiten von 2.37 gab, gibt es auf den neuen; und wer nur blättert, ändert keinen Eintrag."""
    want = json.loads((ROOT / 'tests/fixtures/aktionen-2.37.json').read_text(encoding='utf-8')); b, pg, errs = await fresh(p, at(13, 5), w=390, h=844, prep=VIEL + WOCHEN + ALLES + want['daten'])
    await pg.evaluate("sessionStorage.setItem('chrisos.open', JSON.stringify({ '*': true }))"); await pg.reload(); await pg.wait_for_selector('#view .page'); vorher = {k: v for k, v in (await st(pg)).items() if k != 'meta'}; have = set()
    for r in PAGES:
        await go(pg, '#/' + r, wait=250)
        have |= set(await pg.evaluate("[...document.querySelectorAll('#view [data-a], #view [data-c], #view [data-i]')].flatMap(e => ['a', 'c', 'i'].filter(k => e.dataset[k]).map(k => k + ':' + e.dataset[k]))"))
    fehlt = sorted(set(want['aktionen']) - have); assert not fehlt, fehlt; nachher = {k: v for k, v in (await st(pg)).items() if k != 'meta'}; assert nachher == vorher, [k for k in nachher if nachher[k] != vorher.get(k)]
    assert not errs, errs; await b.close()


async def pc(p):
    b, pg, errs = await fresh(p, at(9), w=1280, h=860, mobile=False); assert await pg.locator('.tabbar').is_hidden() and await pg.eval_on_selector_all('.rail .nav-item', 'L => L.map(e => e.textContent)') == MENU
    for n in MENU[1:]: await pg.click(f'.rail .nav-item:has-text("{n}")'); await pg.wait_for_timeout(150); assert await nav(pg, '.rail') == n and await title(pg) == n; await fits(pg, n, 1280)
    await pg.click('.rail .nav-item >> nth=0'); await pg.click('.day-set'); await pg.wait_for_timeout(150); assert await title(pg) == 'Einstellungen' and await nav(pg, '.rail') == 'Heute'; await pg.screenshot(path=str(SHOTS / 'pc.png')); assert not errs, errs; await b.close()


async def nachricht(p):
    """Eine Nachricht, die noch vor der neuen Version kam, trägt die alte Adresse: Ein Tipp führt zur Pflege, zum Arzt und zu Heute."""
    P = v234; srv = http.server.ThreadingHTTPServer(('127.0.0.1', P.PORT), functools.partial(P.Api, directory=str(ROOT / 'dist' / 'web'), rules=rules(ROOT / 'dist' / 'web'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); ph = await P.Phone(b).open(); pg = ph.pg; await pg.evaluate("sessionStorage.removeItem('chrisos.open')")
    for tag, alt, neu, t in (('rm-care', '#/pflege', '#/koerper/pflege', 'Pflege'), ('rm-appt-x', '#/gesundheit/aerzte', '#/koerper/arzt', 'Arzt'), ('rm-alt', '#/gesundheit/medikamente', '#/koerper/arzt', 'Arzt')):
        await P.go(ph, '#/heute', '.day-set'); await pg.evaluate("([tag, url]) => navigator.serviceWorker.ready.then(r => r.showNotification('Erinnerung', { tag, data: { url } }))", [tag, alt]); await ph.click(tag)
        async def da(): return await wo(pg) == neu and await title(pg) == t
        await P.until(da, alt)
    await ph.done(); await b.close(); srv.shutdown()


TEILE = {'menue': menue, 'adressen': adressen, 'zurueck': zurueck, 'seiten': seiten, 'koerper': koerper, 'verlauf': verlauf, 'arzt': arzt, 'einstellungen': einstellungen, 'schrank': schrank, 'nichts_verloren': nichts_verloren, 'pc': pc, 'nachricht': nachricht}
ZWEI = {'menue', 'seiten', 'koerper', 'verlauf', 'arzt', 'einstellungen'}


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        for k in sys.argv[1:] or TEILE:
            for dark in ((False, True) if k in ZWEI else (None,)): await (TEILE[k](p) if dark is None else TEILE[k](p, dark))
            print('ok', k, flush=True)
    print('Version 2.38: alle Tests bestanden, keine Konsolenfehler')


if __name__ == '__main__':
    asyncio.run(main())
