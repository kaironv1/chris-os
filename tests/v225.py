"""Version 2.25 (Wartung) bei 360 px, hell und dunkel.
1. Outfit mit langen Marken (mit und ohne Leerzeichen): Figur mit Teile-Liste, Teile-Kacheln, Kachel auf Heute und
   Kleiderschrank ragen nicht heraus, lange Marken brechen in ihrer Zeile um.
2. Beendetes Experiment mit Ergebnis (wie in v29, hier bei 360 px und mit langer eigener Regel und Erwartung), mit Fazit
   und unter „Frühere Experimente“.
3. Trainer mit KI-Vorschlägen (lange Begründungen, ein langes Wort in der Antwort) und Wochenplan der KI über sieben Tage
   mit langen Namen: vor und nach dem Übernehmen; die Zutaten der KI erkennt die App auch vegan.
4. Ernährung: „vegane Bratwurst, Kaffee mit Hafermilch“ landet als vegane Bratwurst im Protokoll, nichts bleibt unerkannt.
5. Raum, Ausgangslage: Nach „Anlegen“ bleibt die Ausgangslage offen; was im Abschnitt steht, ohne das Feld zu verlassen,
   übersteht einen Neuaufbau und wird gespeichert, wenn der Raum nach einer Minute im Hintergrund zugeht; ein halb
   getippter neuer Abschnitt bleibt beim Neuaufbau stehen. Im Check-in des Raums bleibt ein Chip neben dem leeren Feld
   „andere“ gewählt, und die Notiz bleibt bei ihrem Tag, auch nach dem Zugehen. Nichts davon im Klartext im Speicher.
Ohne Konsolenfehler."""
import asyncio, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL

W = 360
SHOTS = pathlib.Path('/tmp/v225')
ST = 'window.HaltungDebug.state'

# Elemente, die über den Rand ragen (außer in Bereichen, die selbst seitlich scrollen oder abschneiden), und Textzeilen,
# deren Inhalt breiter ist als ihr Platz, auch in abschneidenden Bereichen wie der Outfit-Tafel (ein langes Wort ohne
# Umbruch ragt sonst in den Knopf daneben)
OVER = r"""((W) => {
  const doc = document.documentElement, bad = [], tight = [];
  const inside = (el, re) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (re.test(getComputedStyle(p).overflowX)) return true; } return false; };
  const name = el => el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className).slice(0, 28);
  document.querySelectorAll('#view *, #dlg *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (!r.width || inside(el, /auto|scroll/)) return;
    if ((r.right > W + 1 || r.left < -1) && !inside(el, /hidden|clip/)) bad.push(name(el) + ' ' + Math.round(r.left) + '-' + Math.round(r.right));
    const cs = getComputedStyle(el);
    const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (text && cs.display !== 'inline' && cs.overflowX === 'visible' && el.scrollWidth > el.clientWidth + 1 && !(el instanceof SVGElement)) tight.push(name(el) + ' ' + el.scrollWidth + '>' + el.clientWidth);
  });
  return { sw: doc.scrollWidth, iw: window.innerWidth, bad: bad.slice(0, 8), tight: tight.slice(0, 8) };
})"""


async def fits(pg, what):
    o = await pg.evaluate(OVER, W)
    assert o['sw'] <= W + 1 and not o['bad'] and not o['tight'], (what, o)


def real_errors(errs):
    return [e for e in errs if 'Failed to load resource' not in e]


# Lange Marken: eine mit Leerzeichen, eine ohne (bricht nur mit overflow-wrap), dazu ein langer Name
BRANDS = """(() => { const S = window.HaltungDebug.state;
  S.wardrobe.items.forEach((it, i) => { it.brand = i % 2 ? 'Maison Margiela Replica Collection Herren' : 'Abercrombieundfitchoriginalsherren'; if (i % 5 === 0) it.label = it.label + ' mit sehr langer Beschreibung'; });
  S.settings.outfitView = 'figur';
  localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""

# Ein abgeschlossenes Experiment über 14 Tage bis vorgestern, an 11 Tagen eingehalten (Werte wie in v29), mit langer
# eigener Regel und Erwartung; dazu ein früheres Experiment für „Frühere Experimente“
EXP = """(() => {
  const S = window.HaltungDebug.state, E = window.HaltungDebug.E, t = E.today(), T0 = E.addDays(t, -15), at = k => E.addDays(T0, k);
  const D = S.health.days = {};
  const qB = [3, 2, 3, 4, 3, 3, 2, 3, 3, 4, 3, 3, 3, 2], hB = [6.5, 6, 7, 6.5, 6.5, 7, 6, 6.5, 6.5, 7, 6, 6.5, 6.5, 6.5], eB = [3, 3, 4, 2, 3, 3, 3, 4, 2, 3, 3, 3, 4, 3];
  for (let i = 0; i < 14; i++) D[at(i - 13)] = { sym: {}, meas: [], f: {}, none: true, t: Date.now(), sleepQ: qB[i], sleepH: hB[i], energy: eB[i], mood: 3 };
  const rule = 'Abends nach dem Abendessen keine Bildschirme mehr und stattdessen ein Buch lesen';
  const ex = { id: 'k1', tpl: null, rule, at: null, free: true, when: 'abend', measures: ['sleepQ', 'sleepH', 'energy', 'mood'], expect: 'Ich schlafe schneller ein und wache morgens ausgeruhter und mit mehr Energie auf.', days: 14, start: T0, end: at(13), stopped: null, log: {}, verdict: null, created: Date.now() };
  const no = [2, 6, 10], qK = [4, 4, 3, 4, 5, 4, 4, 4, 3, 4, 4], hK = [7.5, 7, 7.5, 8, 7, 7.5, 7, 7.5, 7, 7.5, 8];
  let ki = 0;
  for (let k = 0; k < 14; k++) {
    const miss = no.includes(k); ex.log[at(k)] = !miss;
    const x = miss ? { sleepQ: 3, sleepH: 6.5, energy: 3, mood: 3 } : { sleepQ: qK[ki], sleepH: hK[ki], energy: eB[ki], mood: 4 };
    if (!miss) ki++;
    D[at(k + 1)] = Object.assign({ sym: {}, meas: [], f: {}, none: true, t: Date.now() }, x);
  }
  const old = { id: 'k0', tpl: 'kaffee', rule: 'Kein Kaffee nach 14 Uhr', at: '14:00', free: false, when: 'abend', measures: ['sleepQ'], expect: '', days: 7, start: E.addDays(T0, -40), end: E.addDays(T0, -34), stopped: null, log: {}, verdict: 'gleich', created: Date.now() - 864e5 * 40 };
  S.health.exps = [ex, old];
  localStorage.setItem('haltung.v1', JSON.stringify(S));
})()"""

# Antwort der KI: drei Vorschläge mit langen Begründungen, ein langes Wort, ein Wochenplan über sieben Tage
DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
WEEK = {'tage': [{'tag': d, 'mahlzeiten': [
    {'zeit': '07:30', 'name': 'Overnight Oats mit Skyr, Beeren, Walnüssen und einem Löffel Erdnussbutter', 'zutaten': '60 g Haferflocken, 250 g Skyr, 100 g Beeren, 15 g Walnüsse, 1 EL Erdnussbutter'},
    {'zeit': '12:30', 'name': 'Linsen-Bolognese mit Vollkornspaghetti und geriebenem Bergkäse', 'zutaten': '80 g Vollkornnudeln, 200 g Linsen, 150 g Tomatensoße, 20 g Bergkäse'},
    {'zeit': '16:30', 'name': 'Proteinshake', 'zutaten': '30 g Proteinpulver, 300 ml Hafermilch'},
    {'zeit': '19:00', 'name': 'Vegane Bratwurst mit Kartoffelpüree und Sauerkraut nach Omas Art', 'zutaten': '2 vegane Bratwürste, 250 g Kartoffelpüree, 150 g Sauerkraut'}]} for d in DAYS],
    'tipps': ['Sonntags die Linsen-Bolognese für Montag und Dienstag vorkochen und in zwei Dosen abfüllen.', 'Overnight Oats am Vorabend in ein Schraubglas schichten.']}
ANSWER = ('Gern. **Drei Ideen** für deinen Plan, dazu ein Wochenplan. Ein Wort zum Merken: Bauchmuskeltrainingsgeräteeinstellungshinweis.\n'
          '```json\n' + json.dumps({'aenderungen': [
              {'typ': 'pause', 'uebung': 'legext', 'sekunden': 90, 'grund': 'Beim Beinstrecker sind deine letzten Sätze deutlich schwächer als die ersten; neunzig Sekunden Pause geben den Oberschenkeln mehr Zeit zum Erholen, ohne das Training stark zu verlängern.'},
              {'typ': 'saetze', 'uebung': 'legext', 'anzahl': 4, 'grund': 'Für die Oberschenkelvorderseite kommst du aktuell auf weniger als zehn harte Sätze pro Woche.'},
              {'typ': 'wdh', 'uebung': 'legext', 'min': 10, 'max': 15, 'grund': 'Kleine Übungen vertragen mehr Wiederholungen.'}],
              'wochenplan': WEEK}, ensure_ascii=False) + '\n```')


async def outfit_part(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=dark)
    await pg.goto(URL + '#/outfit'); await pg.wait_for_selector('.fig-stage')
    await pg.evaluate(BRANDS); await pg.reload(); await pg.wait_for_selector('.fig-stage')
    metas = await pg.eval_on_selector_all('.fig-meta', 'els => els.map(e => e.textContent)')
    assert any('Abercrombieundfitchoriginalsherren' in m for m in metas) or any('Maison Margiela' in m for m in metas), metas
    await fits(pg, 'Figur mit langen Marken' + (' dunkel' if dark else ''))
    await pg.screenshot(path=str(SHOTS / f'figur{"-dunkel" if dark else ""}.png'), full_page=True)
    if not dark:
        await pg.click('[data-a="o.view"][data-v="teile"]'); await pg.wait_for_timeout(150)
        await fits(pg, 'Teile-Kacheln mit langen Marken')
        await pg.click('[data-a="o.view"][data-v="figur"]'); await pg.wait_for_timeout(150)
        await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_timeout(300)
        await fits(pg, 'Kleiderschrank mit langen Marken')
        await pg.goto(URL + '#/heute'); await pg.wait_for_selector('.day-list'); await pg.wait_for_timeout(200)
        await fits(pg, 'Heute mit langen Marken')
    assert not real_errors(errs), errs
    await b.close()


async def exp_part(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=dark)
    await pg.goto(URL + '#/gesundheit/experimente'); await pg.wait_for_selector('#view')
    await pg.evaluate(EXP); await pg.reload(); await pg.wait_for_selector('.exp-done')
    txt = await pg.inner_text('.exp-done')
    assert 'keine Bildschirme' in txt and 'ausgeruhter' in txt, txt
    await fits(pg, 'Beendetes Experiment' + (' dunkel' if dark else ''))
    await pg.click('.exp-done .table-view summary'); await pg.wait_for_timeout(100)
    await fits(pg, 'Beendetes Experiment mit Tabelle')
    await pg.screenshot(path=str(SHOTS / f'experiment{"-dunkel" if dark else ""}.png'), full_page=True)
    if not dark:
        await pg.click('.exp-done button[data-a="exp.verdict"][data-v="besser"]'); await pg.wait_for_timeout(150)
        assert (await pg.evaluate(f"{ST}.health.exps[0].verdict")) == 'besser'
        await fits(pg, 'Beendetes Experiment mit Fazit')
        old = pg.locator('details:has-text("Frühere Experimente") > summary')
        if await old.count():
            await old.first.click(); await pg.wait_for_timeout(150)
            await fits(pg, 'Frühere Experimente aufgeklappt')
    assert not real_errors(errs), errs
    await b.close()


async def coach_part(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=dark)
    await pg.goto(URL + '#/training/trainer'); await pg.wait_for_selector('#coach-ai')
    await pg.click('#coach-ai [data-a="ai.paste"]'); await pg.wait_for_selector('#ai-ans')
    await pg.fill('#ai-ans', ANSWER); await pg.click('[data-a="ai.pasteDo"]'); await pg.wait_for_timeout(300)
    props = await pg.eval_on_selector_all('#coach-ai .ai-props .ctip-t', 'els => els.map(e => e.textContent)')
    assert len(props) == 3, props
    assert await pg.locator('#coach-ai [data-a="ai.weekUse"]').count() == 1
    await fits(pg, 'Trainer mit KI-Vorschlägen' + (' dunkel' if dark else ''))
    # Das lange Wort in der Antwort bricht in der Sprechblase um, statt sie seitlich scrollen zu lassen
    sw = await pg.evaluate("(() => { const c = document.querySelector('#coach-ai .ai-chat'); return [c.scrollWidth, c.clientWidth]; })()")
    assert sw[0] <= sw[1] + 1, sw
    await pg.locator('#coach-ai').screenshot(path=str(SHOTS / f'ki-vorschlaege{"-dunkel" if dark else ""}.png'))
    await pg.click('#coach-ai [data-a="ai.weekUse"]'); await pg.wait_for_timeout(250)
    s = await pg.evaluate(ST)
    assert s['coach']['week']['src'] == 'ki' and len(s['coach']['week']['days']) == 7
    ab = s['coach']['week']['days'][0]['items'][3]
    assert ab['p'] >= 30, ab  # zwei vegane Bratwürste zählen mit dem Eiweiß der veganen Bratwurst
    assert 'unter Körper, Essen' in await pg.inner_text('#toast'); await fits(pg, 'Trainer nach dem Übernehmen' + (' dunkel' if dark else ''))
    await pg.evaluate("location.hash = '#/koerper/essen'"); await pg.wait_for_selector('#coach-food'); await pg.wait_for_timeout(150); await fits(pg, 'Essen mit Wochenplan der KI' + (' dunkel' if dark else ''))
    await pg.locator('#coach-food').screenshot(path=str(SHOTS / f'ki-wochenplan{"-dunkel" if dark else ""}.png'))
    if not dark:
        for v in ('week.day',):
            btns = pg.locator(f'#coach-food [data-a="{v}"]')
            for i in range(await btns.count()):
                await btns.nth(i).click(); await pg.wait_for_timeout(60)
                await fits(pg, f'Wochenplan der KI, Tag {i + 1}')
        how = pg.locator('#coach-food details > summary')
        for i in range(await how.count()):
            await how.nth(i).click(); await pg.wait_for_timeout(60)
        await fits(pg, 'Wochenplan der KI mit Einkaufsliste und Vorbereiten')
    assert not real_errors(errs), errs
    await b.close()


async def food_part(p):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
    await pg.goto(URL + '#/training/ernaehrung'); await pg.wait_for_selector('#view')
    inp = pg.locator('#view textarea, #view input[type="text"]').first
    await inp.fill('vegane Bratwurst, Kaffee mit Hafermilch'); await pg.wait_for_timeout(250)
    prev = await pg.inner_text('#view')
    assert 'nicht erkannt' not in prev, prev
    assert 'vegane Bratwurst' in prev or 'Vegane Bratwurst' in prev, prev
    # Die Versionszeile nennt die letzte sichtbare Neuerung (seit 2.34 nur noch diese)
    await pg.goto(URL + '#/einstellungen'); await pg.wait_for_selector('[data-a="about.tap"]')
    about = await pg.inner_text('[data-a="about.tap"]')
    assert 'Zuletzt neu: ' in about, about
    assert not real_errors(errs), errs
    await b.close()


PASS = 'neun stille boote am steg'
VIS = "Object.defineProperty(document, 'hidden', { value: %s, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))"


async def taps(pg, n=7):
    el = pg.locator('[data-a="about.tap"]'); await el.scroll_into_view_if_needed()
    for _ in range(n):
        await el.click(); await pg.wait_for_timeout(40)


async def vault_part(p):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
    await pg.clock.install()
    await pg.goto(URL + '#/einstellungen'); await pg.wait_for_timeout(800)
    await taps(pg); await pg.wait_for_selector('#vt-setup')
    await pg.fill('#vt-setup input[name="p1"]', PASS); await pg.fill('#vt-setup input[name="p2"]', PASS)
    await pg.click('button[data-a="vt.setup"]'); await pg.wait_for_selector('.vt-tabs', timeout=20000)
    await pg.click('.vt-tabs a[data-k="chronik"]'); await pg.wait_for_timeout(200)
    sec_open = "document.querySelector('details.vt-sections').open"
    assert await pg.evaluate(sec_open), 'ohne Abschnitte offen'
    await pg.fill('#vt-sec', 'Grundzustand'); await pg.click('[data-a="vt.section.new"]'); await pg.wait_for_timeout(200)
    assert await pg.evaluate(sec_open), 'nach dem Anlegen bleibt die Ausgangslage offen'
    assert await pg.locator('textarea[data-c="vt.section"]').count() == 1 and await pg.input_value('#vt-sec') == ''
    ta = pg.locator('textarea[data-c="vt.section"]')
    await ta.fill('Erste Zeile der Ausgangslage')
    await pg.fill('#vt-sec', 'Halb getippt'); await ta.focus()
    await pg.evaluate("window.HaltungDebug.render()"); await pg.wait_for_timeout(150)
    assert await ta.input_value() == 'Erste Zeile der Ausgangslage', 'übersteht den Neuaufbau'
    assert await pg.input_value('#vt-sec') == 'Halb getippt' and await pg.evaluate(sec_open)
    await fits(pg, 'Ausgangslage im Raum')
    # Weiterschreiben, ohne das Feld zu verlassen, dann eine Minute in einer anderen App: zu, aber gespeichert
    await ta.fill('Zweite Fassung, ohne das Feld zu verlassen')
    await pg.evaluate(VIS % 'true'); await pg.clock.run_for(61000); await pg.wait_for_timeout(150)
    await pg.evaluate(VIS % 'false'); await pg.wait_for_timeout(400)
    assert await pg.locator('.vt-tabs').count() == 0, 'nach einer Minute zu'
    raw = await pg.evaluate("localStorage.getItem('haltung.v1')")
    assert 'Zweite Fassung' not in raw and 'Grundzustand' not in raw and PASS not in raw
    await taps(pg); await pg.wait_for_selector('#vt-unlock')
    await pg.fill('#vt-unlock input[name="p"]', PASS); await pg.click('button[data-a="vt.unlock"]'); await pg.wait_for_selector('.vt-tabs', timeout=20000)
    await pg.click('.vt-tabs a[data-k="chronik"]'); await pg.wait_for_timeout(200)
    if not await pg.evaluate(sec_open):
        await pg.click('details.vt-sections > summary'); await pg.wait_for_timeout(100)
    assert await pg.locator('textarea[data-c="vt.section"]').input_value() == 'Zweite Fassung, ohne das Feld zu verlassen'
    assert await pg.input_value('#vt-sec') == '', 'ein neuer Besuch beginnt ohne halben Titel'
    # Check-in: ein Chip neben dem leeren Feld „andere“ bleibt gewählt; die Notiz bleibt beim Tag, für den sie getippt
    # wurde, und übersteht Neuaufbau und das Zugehen nach einer Minute
    await pg.click('.vt-tabs a[data-k="checkin"]'); await pg.wait_for_timeout(200)
    await pg.click('[data-a="vt.ci.set"][data-k="sport"][data-v="30"]'); await pg.wait_for_timeout(150)
    assert await pg.get_attribute('[data-a="vt.ci.set"][data-k="sport"][data-v="30"]', 'aria-pressed') == 'true', 'Chip bleibt gewählt'
    note = pg.locator('textarea[data-c="vt.ci.text"][data-k="note"]')
    await note.fill('Notiz für heute')
    await pg.evaluate("window.HaltungDebug.render()"); await pg.wait_for_timeout(150)
    assert await note.input_value() == 'Notiz für heute'
    assert await pg.get_attribute('[data-a="vt.ci.set"][data-k="sport"][data-v="30"]', 'aria-pressed') == 'true'
    await note.fill('Notiz für heute, länger')
    await pg.click('[data-a="vt.ci.day"][data-v="1"]'); await pg.wait_for_timeout(200)
    assert await note.input_value() == '', 'gestern hat keine Notiz'
    await pg.click('[data-a="vt.ci.day"][data-v="0"]'); await pg.wait_for_timeout(200)
    assert await note.input_value() == 'Notiz für heute, länger'
    await note.fill('Notiz, ohne das Feld zu verlassen')
    await pg.evaluate(VIS % 'true'); await pg.clock.run_for(61000); await pg.wait_for_timeout(150)
    await pg.evaluate(VIS % 'false'); await pg.wait_for_timeout(400)
    assert await pg.locator('.vt-tabs').count() == 0
    await taps(pg); await pg.wait_for_selector('#vt-unlock')
    await pg.fill('#vt-unlock input[name="p"]', PASS); await pg.click('button[data-a="vt.unlock"]'); await pg.wait_for_selector('.vt-tabs', timeout=20000)
    await pg.click('.vt-tabs a[data-k="checkin"]'); await pg.wait_for_timeout(200)
    assert await note.input_value() == 'Notiz, ohne das Feld zu verlassen'
    assert await pg.get_attribute('[data-a="vt.ci.set"][data-k="sport"][data-v="30"]', 'aria-pressed') == 'true'
    await fits(pg, 'Check-in im Raum')
    assert not real_errors(errs), errs
    await b.close()


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        await outfit_part(p)
        await outfit_part(p, dark=True)
        await exp_part(p)
        await exp_part(p, dark=True)
        await coach_part(p)
        await coach_part(p, dark=True)
        await food_part(p)
        await vault_part(p)
    print('v225: alles grün')

if __name__ == '__main__':
    asyncio.run(main())
