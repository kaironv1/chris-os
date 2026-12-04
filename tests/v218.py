"""Version 2.18. Monatsrückblick (K62): am 1. bis 5. eines Monats oben auf Heute ein Rückblick auf den Vormonat,
verglichen mit dem Monat davor (nur wenn es ihn gibt): Schlaf, Beschwerden, Infekte, Training gegen die auf den Monat
umgerechneten Wochenziele, Gewicht, Eiweiß, Outfit; Ausblenden je Monat; am 6. weg; ohne Vormonats-Daten ohne
Vergleich. Dazu die Erholungsdaten für den KI-Trainer (K67). Feste Uhr, erfundene Einträge, 360 px, ohne Konsolenfehler."""
import asyncio, datetime, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL

W = 360
DEC1 = datetime.datetime(2026, 12, 1, 9, 30)
PREP = r"""(() => {
  const S = window.HaltungDebug.state, E = window.HaltungDebug.E;
  S.health.days = {}; S.training.sessions = []; S.training.runs = []; S.training.routineLog = []; S.wardrobe.wear = []; S.nutrition.log = {};
  const day = (d, o) => { S.health.days[d] = Object.assign({ sleepH: 7, sleepQ: 3, energy: 3, sym: {}, t: Date.now() }, o); };
  // Oktober: 10 Tage mit 6,5 h, an 2 Tagen verspannt, 4 Krafttrainings
  for (let i = 1; i <= 10; i++) day('2026-10-' + String(i * 2).padStart(2, '0'), { sleepH: 6.5, sym: i <= 2 ? { verspannt: 1 } : {} });
  ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'].forEach((d, i) => S.training.sessions.push({ id: 'o' + i, date: d, plan: 'A', name: 'Ganzkörper A', entries: [{ ex: 'legpress', sets: [{ kg: 80, reps: 10, done: true }] }] }));
  // November: 20 Tage mit 7,5 h, Erkältung 10. bis 13., 7 Krafttrainings, 3 Läufe, Gewicht 72 auf 72,6, Outfit an 5 Tagen
  for (let i = 1; i <= 20; i++) day('2026-11-' + String(i + 5).padStart(2, '0'), { sleepH: 7.5, sym: i >= 5 && i <= 8 ? { hals_schmerz: 2, nase_lauf: 2 } : {} });
  for (let i = 0; i < 7; i++) S.training.sessions.push({ id: 'n' + i, date: E.addDays('2026-11-02', i * 4), plan: 'A', name: 'Ganzkörper A', entries: [{ ex: 'legpress', sets: [{ kg: 85, reps: 10, done: true }] }] });
  for (let i = 0; i < 3; i++) S.training.runs.push({ id: 'r' + i, date: E.addDays('2026-11-04', i * 7), km: 5, min: 30 });
  S.training.bodyweight = [{ date: '2026-11-02', kg: 72 }, { date: '2026-11-23', kg: 72.6 }];
  for (let i = 0; i < 5; i++) S.wardrobe.wear.push({ date: E.addDays('2026-11-16', i), items: [], key: 'x' + i, occasion: 'smart' });
  localStorage.setItem('haltung.v1', JSON.stringify(S));
})()"""
SEC = 'section.review[aria-label="Monatsrückblick"]'


async def main():
    async with async_playwright() as p:
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True)
        await pg.clock.set_fixed_time(DEC1)
        await pg.goto(URL + '#/heute'); await pg.wait_for_timeout(500)
        await pg.evaluate(PREP); await pg.reload(); await pg.wait_for_timeout(500)
        assert await pg.locator(SEC).count() == 1
        assert await pg.locator('section.review[aria-label="Wochenrückblick"]').count() == 1, 'Dienstag: Wochenrückblick bleibt'
        head = await pg.inner_text(SEC)
        assert 'Rückblick auf den November' in head and 'Kraft 7 von etwa 9' in head and '1 Infekt' in head, head
        await pg.click(SEC + ' .fold-head'); await pg.wait_for_timeout(200)
        keys = await pg.eval_on_selector_all(SEC + ' .rv-k', 'els => els.map(e => e.textContent)')
        assert keys == ['Schlaf', 'Beschwerden', 'Infekte', 'Training', 'Gewicht', 'Eiweiß', 'Outfit'], keys
        txt = {k: v for k, v in zip(keys, await pg.eval_on_selector_all(SEC + ' .rv-t', 'els => els.map(e => e.textContent)'))}
        assert txt['Schlaf'].startswith('Im Schnitt 7,5 h in 20 Nächten, 1 Stunde mehr als im Vormonat'), txt['Schlaf']
        assert 'An 4 von 20 eingetragenen Tagen, im Vormonat an 2 von 10' in txt['Beschwerden'], txt['Beschwerden']
        assert txt['Infekte'].startswith('10.11. bis 13.11.: ') and txt['Infekte'].endswith('im Vormonat keiner.'), txt['Infekte']
        assert txt['Training'].startswith('Kraft 7 von 9, Laufen 3 von 4') and 'im Vormonat Kraft 4' in txt['Training'], txt['Training']
        assert txt['Gewicht'] == '72 kg am 2.11., 72,6 kg am 23.11. (plus 0,6 kg).', txt['Gewicht']
        assert txt['Outfit'] == 'An 5 Tagen ein Outfit als getragen markiert.', txt['Outfit']
        assert 'verglichen mit dem Oktober' in await pg.inner_text(SEC)
        o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, o
        # Erholungsdaten für den KI-Trainer (K67): Schlaf und Frühwarnung, an
        s = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")
        assert s['coach']['ai']['share']['health'] is True
        await pg.evaluate("location.hash = '#/training/trainer'"); await pg.wait_for_timeout(300)
        await pg.click('#coach-ai details:has-text("Was die KI sieht") summary'); await pg.click('[data-a="ai.preview"]'); await pg.wait_for_selector('#dlg .ai-pack')
        c = json.loads(await pg.input_value('#dlg .ai-pack'))
        assert c['erholung']['fruehwarnung_heute'] in ('Alles ruhig', 'Achtung', 'Schonen', 'Arzt fragen') and [x['stunden'] for x in c['erholung']['schlaf_letzte_14_naechte']] == [7.5] * 8, c['erholung']
        assert 'hals' not in json.dumps(c) and 'kopf' not in json.dumps(c)
        await pg.click('#dlg [data-a="dlg.close"]')
        await pg.click('#coach-ai input[data-k="health"]'); await pg.wait_for_timeout(100)
        await pg.click('[data-a="ai.preview"]'); await pg.wait_for_selector('#dlg .ai-pack')
        assert 'erholung' not in json.loads(await pg.input_value('#dlg .ai-pack'))
        await pg.click('#dlg [data-a="dlg.close"]')
        # Ausblenden gilt für den Monat
        await pg.evaluate("location.hash = '#/heute'"); await pg.wait_for_timeout(300)
        await pg.click(SEC + ' [data-a="dismiss"]'); await pg.wait_for_timeout(200)
        assert await pg.locator(SEC).count() == 0
        s = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))")
        assert s['meta']['dismissed'].get('review:m:2026-11')
        # Am 5. noch da (ohne Ausblenden), am 6. weg
        await pg.evaluate("(() => { const S = JSON.parse(localStorage.getItem('haltung.v1')); delete S.meta.dismissed['review:m:2026-11']; localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
        await pg.clock.set_fixed_time(datetime.datetime(2026, 12, 5, 20, 0)); await pg.reload(); await pg.wait_for_timeout(400)
        assert await pg.locator(SEC).count() == 1
        await pg.clock.set_fixed_time(datetime.datetime(2026, 12, 6, 8, 0)); await pg.reload(); await pg.wait_for_timeout(400)
        assert await pg.locator(SEC).count() == 0
        # Januar: Dezember ohne Einträge, also kein Rückblick; Oktober ohne Vormonat: ohne Vergleich
        await pg.clock.set_fixed_time(datetime.datetime(2027, 1, 2, 8, 0)); await pg.reload(); await pg.wait_for_timeout(400)
        assert await pg.locator(SEC).count() == 0
        await pg.clock.set_fixed_time(datetime.datetime(2026, 11, 3, 8, 0)); await pg.reload(); await pg.wait_for_timeout(400)
        t = await pg.inner_text(SEC)
        assert 'Rückblick auf den Oktober' in t
        await pg.click(SEC + ' .fold-head'); await pg.wait_for_timeout(200)
        t = await pg.inner_text(SEC)
        assert 'Vormonat' not in t and 'verglichen' not in t, t
        await pg.evaluate("location.hash = '#/einstellungen'"); await pg.wait_for_timeout(300)
        assert 'der Monatsrückblick, die ersten fünf Tage' in await pg.inner_text('[data-a="about.tap"]')
        assert not errs, errs
        await b.close()
    print('v218: alles grün')

asyncio.run(main())
