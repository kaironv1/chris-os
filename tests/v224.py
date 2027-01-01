"""Version 2.24 bei 360 px, hell und dunkel.
1. Live-Puls (K76) mit nachgebautem Bluetooth: „Puls verbinden“ im Training, Puls neben der Uhr, Spitze je Satz
   (sofort und 15 s nach dem Abhaken mit Nachlauf), Puls in der Pausenleiste mit dem Wert am Satzende, Verbindung weg
   und von selbst wieder da, „Puls bis …“ in der zugeklappten Übung, Schnitt und Spitze in der Zusammenfassung und im
   Verlauf, nach dem Beenden getrennt.
2. Google Health (K75) mit nachgebauter API: Zugriff prüfen ohne Anmeldung, Client-ID prüfen, Sprung zu Google mit den
   richtigen Angaben, Rückkehr mit Zugang, Testbericht mit allen Schritten, Schlaf nur in leere Tage, „Aus Google
   Health“ und „Laut Google Health … Übernehmen“ im Check-in, eigener Wert löscht die Herkunft, Testbericht ohne Werte,
   CORS blockiert, Abbruch bei Google, falscher state. Ohne Konsolenfehler außer den erwarteten Netzmeldungen."""
import asyncio, datetime, json, pathlib, re, sys
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, setup, URL

W = 360
SHOTS = pathlib.Path('/tmp/v224')
ID = '123456789012-abcdefghij0123456789klmnop.apps.googleusercontent.com'
T = datetime.date.today()
D = lambda k: (T - datetime.timedelta(days=k)).isoformat()

BT = """(() => {
  class Chr extends EventTarget { constructor() { super(); this.value = null; } async startNotifications() { window.__hrNotif = true; return this; } async stopNotifications() { window.__hrNotif = false; return this; } }
  const chr = new Chr();
  const svc = { getCharacteristic: async n => { if (n !== 'heart_rate_measurement') throw new Error('nope'); return chr; } };
  const dev = new EventTarget(); dev.id = 'dev-1'; dev.name = 'Pulsband X';
  dev.gatt = { connected: false, async connect() { window.__hrConnects = (window.__hrConnects || 0) + 1; if (window.__hrFail) throw Object.assign(new Error('x'), { name: 'NetworkError' }); this.connected = true; return { getPrimaryService: async n => { if (n !== 'heart_rate') throw new Error('nope'); return svc; } }; },
    disconnect() { this.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); } };
  const bt = { getAvailability: async () => true, requestDevice: async o => { window.__hrReq = o; if (window.__hrCancel) throw Object.assign(new Error('c'), { name: 'NotFoundError' }); return dev; } };
  Object.defineProperty(navigator, 'bluetooth', { value: bt, configurable: true });
  window.__hrSend = bpm => { chr.value = new DataView(Uint8Array.from([0x06, bpm]).buffer); chr.dispatchEvent(new Event('characteristicvaluechanged')); };
  window.__hrDrop = () => { dev.gatt.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')); };
  window.__hrConnected = () => dev.gatt.connected;
})()"""

PREP_TRAIN = """(() => { const S = window.HaltungDebug.state; S.training.active = null; S.training.sessions = []; delete S.coach.tuneKeep;
  localStorage.setItem('haltung.v1', JSON.stringify(S)); })()"""

PREP_GH = """((t, y) => { const S = window.HaltungDebug.state;
  S.health.days[t] = { sym: {}, meas: [], f: {} };
  S.health.days[y] = { sym: {}, meas: [], f: {}, sleepH: 7, mood: 4 };
  delete S.settings.gh; localStorage.removeItem('chrisos.gh');
  localStorage.setItem('haltung.v1', JSON.stringify(S)); })"""


def sleep_pt(end_day, minutes, nap=False):
    d = datetime.date.fromisoformat(end_day)
    return {'name': 'users/me/dataTypes/sleep/dataPoints/' + end_day + ('n' if nap else ''), 'sleep': {
        'interval': {'startTime': (d - datetime.timedelta(days=1)).isoformat() + 'T22:15:00Z', 'endTime': end_day + ('T13:20:00Z' if nap else 'T05:40:00Z'),
                     'endUtcOffset': '3600s', 'civilEndTime': {'date': {'year': d.year, 'month': d.month, 'day': d.day}, 'time': {'hours': 6, 'minutes': 40}}},
        'type': 'STAGES', 'metadata': {'mainSleep': not nap, 'nap': nap},
        'summary': {'minutesAsleep': str(minutes), 'minutesAwake': '31', 'minutesInSleepPeriod': str(minutes + 31)}}}


def ymd(k):
    d = T - datetime.timedelta(days=k)
    return {'year': d.year, 'month': d.month, 'day': d.day}


API = {
    'sleep': {'dataPoints': [sleep_pt(D(0), 432), sleep_pt(D(0), 45, nap=True), sleep_pt(D(1), 365), sleep_pt(D(2), 300)]},
    'daily-resting-heart-rate': {'dataPoints': [{'dailyRestingHeartRate': {'date': ymd(0), 'beatsPerMinute': '57'}}, {'dailyRestingHeartRate': {'date': ymd(1), 'beatsPerMinute': '59'}}]},
    'daily-heart-rate-variability': {'dataPoints': [{'dailyHeartRateVariability': {'date': ymd(0), 'averageHeartRateVariabilityMilliseconds': 41.37}}]},
}


async def wide(pg, what):
    o = await pg.evaluate("document.documentElement.scrollWidth"); assert o <= W + 1, (what, o)


def real_errors(errs):
    """Erwartete Netzmeldungen der nachgebauten API (401 beim Prüfen, CORS-Sperre im Gegentest) zählen nicht."""
    return [e for e in errs if not any(x in e for x in ('status of 401', 'CORS policy', 'net::ERR_FAILED', 'Failed to load resource'))]


async def api_routes(ctx, cors=True, log=None):
    async def h(route):
        req = route.request
        if not cors:  # Playwright prüft CORS bei abgefangenen Antworten nicht; eine Sperre sieht im Browser so aus
            await route.abort('failed'); return
        hdr = {'Access-Control-Allow-Origin': '*'}
        if req.method == 'OPTIONS':
            await route.fulfill(status=204, headers=dict(hdr, **{'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET'})); return
        if log is not None:
            log.append((req.url, req.headers.get('authorization')))
        u = urlparse(req.url)
        auth = req.headers.get('authorization', '')
        if auth == 'Bearer probe':
            await route.fulfill(status=401, content_type='application/json', headers=hdr, body=json.dumps({'error': {'code': 401, 'message': 'Request had invalid authentication credentials.', 'status': 'UNAUTHENTICATED'}})); return
        if u.path.endswith('/identity'):
            await route.fulfill(status=200, content_type='application/json', headers=hdr, body=json.dumps({'name': 'users/me/identity', 'healthUserId': '42'})); return
        kind = u.path.split('/dataTypes/')[1].split('/')[0]
        await route.fulfill(status=200, content_type='application/json', headers=hdr, body=json.dumps(API.get(kind, {'dataPoints': []})))
    await ctx.route('https://health.googleapis.com/**', h)


async def pulse_part(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=dark)
    await ctx.add_init_script(BT)
    await pg.goto(URL + '#/training'); await pg.wait_for_selector('.plan-card')
    await pg.evaluate(PREP_TRAIN); await pg.reload(); await pg.wait_for_selector('.plan-card')
    await pg.click('[data-a="session.start"][data-plan="A"]'); await pg.wait_for_selector('.exb')
    # 1. Verbinden
    tool = pg.locator('#pulse-tool')
    assert 'Puls verbinden' in await tool.inner_text(), await tool.inner_text()
    assert await pg.locator('.sx-hr.hidden').count() == 1
    await pg.click('#pulse-tool [data-a="hr.connect"]'); await pg.wait_for_timeout(150)
    req = await pg.evaluate('window.__hrReq')
    assert req == {'filters': [{'services': ['heart_rate']}]}, req
    assert 'Pulsband X' in await tool.inner_text() and 'warte auf den Puls' in await tool.inner_text(), await tool.inner_text()
    await pg.evaluate('__hrSend(95)'); await pg.wait_for_timeout(80)
    assert await pg.locator('.sx-hr:not(.hidden) b').inner_text() == '95'
    assert 'Puls 95' in await pg.locator('#pulse-tool').inner_text()
    if dark:  # dunkel nur die Darstellung: Kopf und Werkzeugzeile
        await pg.locator('.session-head').screenshot(path=str(SHOTS / 'puls-kopf-dunkel.png'))
        await pg.locator('#pulse-tool').screenshot(path=str(SHOTS / 'puls-zeile-dunkel.png'))
        await wide(pg, 'Training mit Puls, dunkel')
        assert not real_errors(errs), errs
        await b.close(); return
    await pg.locator('.session-head').screenshot(path=str(SHOTS / 'puls-kopf.png'))
    # 2. Satz abhaken: Spitze aus dem Fenster, Pausenleiste mit Puls und Satzende
    for v in (118, 131, 150, 146):
        await pg.evaluate(f'__hrSend({v})'); await pg.wait_for_timeout(60)
    await pg.fill('#ex-0 [data-i="set.kg"][data-s="0"]', '20'); await pg.fill('#ex-0 [data-i="set.reps"][data-s="0"]', '10')
    await pg.click('#ex-0 [data-a="set.done"][data-s="0"]'); await pg.wait_for_timeout(150)
    st = await pg.evaluate("window.HaltungDebug.state.training.active.entries[0].sets[0]")
    assert st['hr'] == 150 and st['at'] > 0, st
    await pg.evaluate('__hrSend(158)'); await pg.wait_for_timeout(80)
    rest = (await pg.locator('#rest .rest-hr').inner_text()).replace('\u00a0', ' ')  # geschützte Leerzeichen
    assert rest == 'Puls 158, Satzende 150', rest
    await pg.evaluate('__hrSend(141)'); await pg.wait_for_timeout(2100)
    rest = (await pg.locator('#rest .rest-hr').inner_text()).replace('\u00a0', ' ')
    assert rest == 'Puls 141, Satzende 150', rest
    await pg.locator('#rest').screenshot(path=str(SHOTS / 'puls-pause.png'))
    box = await pg.evaluate("(() => { const e = document.querySelector('#rest').getBoundingClientRect(); return [e.left, e.right, Math.max(...[...document.querySelectorAll('#rest .btn')].map(x => x.getBoundingClientRect().right))]; })()")
    assert box[0] >= 0 and box[1] <= W and box[2] <= box[1] + 0.5, ('Pausenleiste', box)
    await wide(pg, 'Training mit Puls')
    # 3. Verbindung weg: Hinweis, von selbst wieder verbunden
    await pg.evaluate('__hrDrop()'); await pg.wait_for_timeout(100)
    t = await pg.locator('#pulse-tool').inner_text()
    assert 'Verbindung zu Pulsband X weg' in t and 'verbinde neu' in t, t
    await pg.wait_for_timeout(1900)
    assert 'verbunden' in await pg.locator('#pulse-tool').inner_text()
    assert await pg.evaluate('window.__hrConnects') == 2
    for i in range(10):
        await pg.evaluate(f'__hrSend({128 + i})'); await pg.wait_for_timeout(100)
    # 4. Nach 15 s zählt der Nachlauf: 158 wurde kurz nach dem Abhaken erreicht
    await pg.wait_for_timeout(max(0, 15600 - 4400))
    s = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).training.active.entries[0].sets[0]")
    assert s['hr'] == 158, s
    # 5. Übung fertig: zugeklappte Zeile nennt den Puls
    n = await pg.locator('#ex-0 [data-a="set.done"]').count()
    for si in range(1, n):
        await pg.evaluate(f'__hrSend({150 + si})'); await pg.wait_for_timeout(50)
        await pg.click(f'#ex-0 [data-a="set.done"][data-s="{si}"]'); await pg.wait_for_timeout(120)
    if await pg.locator('#ex-0 [data-a="ex.fold"]').count():
        await pg.click('#ex-0 [data-a="ex.fold"]'); await pg.wait_for_timeout(120)
    ft = await pg.locator('#ex-0.folded').inner_text()
    assert 'Puls bis 158' in ft, ft
    # 6. Beenden: Schnitt und Spitze, getrennt (mehr als 30 s Puls nachgebildet)
    await pg.evaluate("""(() => { const a = window.HaltungDebug.state.training.active, R = window.HeartRate; const t0 = a.hr.last;
      for (let i = 1; i <= 60; i++) a.hr = R.add(a.hr, t0 + i * 1000, 120 + (i % 7), a.start); })()""")
    await pg.click('.session-head [data-a="session.finish"]'); await pg.wait_for_selector('.sum-head')
    sm = await pg.locator('.sum-hr').inner_text()
    assert 'Im Schnitt' in sm and 'Spitze 158' in sm, sm
    last = (await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))"))['training']['sessions'][-1]
    assert last['hr']['max'] == 158 and 95 <= last['hr']['avg'] <= 160 and isinstance(last['hr']['m'], list), last['hr']
    assert last['entries'][0]['sets'][0]['hr'] == 158, last['entries'][0]['sets'][0]
    assert 'at' not in last['entries'][0]['sets'][0], 'Zeitpunkt bleibt nicht im gespeicherten Training'
    assert not await pg.evaluate('window.__hrConnected()') and not await pg.evaluate('window.__hrNotif')
    await pg.locator('#dlg').screenshot(path=str(SHOTS / 'puls-zusammenfassung.png'))
    await pg.click('#dlg .sheet-foot [data-a="dlg.close"]'); await pg.wait_for_timeout(100)
    await pg.evaluate("location.hash = '#/training/verlauf'"); await pg.wait_for_timeout(250)
    if await pg.locator('.check-meta:has-text("Puls im Schnitt")').count() == 0:
        hist = await pg.evaluate("[...document.querySelectorAll('[data-sub],[href*=\"verlauf\"]')].map(a => a.getAttribute('href')).join(' ')")
        raise AssertionError('Verlauf ohne Puls: ' + hist)
    # 7. Neues Training: dasselbe Gerät ohne Liste; antwortet es nicht, Hinweis, und der nächste Tipp öffnet die Liste
    await pg.evaluate("location.hash = '#/training'"); await pg.wait_for_selector('[data-a="session.start"][data-plan="B"]')
    await pg.click('[data-a="session.start"][data-plan="B"]'); await pg.wait_for_selector('.exb')
    assert 'Puls verbinden' in await pg.locator('#pulse-tool').inner_text()
    await pg.evaluate('window.__hrFail = true; window.__hrReq = null'); await pg.click('#pulse-tool [data-a="hr.connect"]'); await pg.wait_for_timeout(200)
    assert await pg.evaluate('window.__hrReq') is None, 'ohne Liste versucht'
    assert 'Teilen der Herzfrequenz' in await pg.inner_text('#toast'), await pg.inner_text('#toast')
    assert 'Puls verbinden' in await pg.locator('#pulse-tool').inner_text()
    await pg.evaluate('window.__hrFail = false; window.__hrCancel = true'); await pg.click('#pulse-tool [data-a="hr.connect"]'); await pg.wait_for_timeout(150)
    assert await pg.evaluate('window.__hrReq') is not None, 'Liste geöffnet'
    assert 'Puls verbinden' in await pg.locator('#pulse-tool').inner_text()
    await wide(pg, 'Training ohne Puls')
    assert not real_errors(errs), errs
    await b.close()


async def gh_part(p, dark=False):
    b, ctx, pg, errs = await setup(p, w=W, h=860, mobile=True, dark=dark)
    seen = []
    await api_routes(ctx, cors=True, log=seen)
    auth = []

    async def google(route):
        auth.append(route.request.url)
        await route.fulfill(status=200, content_type='text/html', body='<!doctype html><title>Google</title><p>Anmelden</p>')
    await ctx.route('https://accounts.google.com/**', google)
    await pg.goto(URL + '#/einstellungen/google'); await pg.wait_for_selector('#gh-box')
    await pg.evaluate(PREP_GH + f"('{D(0)}', '{D(1)}')"); await pg.reload(); await pg.wait_for_selector('#gh-box')
    box = pg.locator('#gh-box')
    await pg.click('.page-up'); await pg.wait_for_selector('a.go-row[href="#/einstellungen/google"]'); assert await pg.inner_text('a.go-row[href="#/einstellungen/google"] .fold-state') == 'im Test'
    await pg.click('a.go-row[href="#/einstellungen/google"]'); await pg.wait_for_selector('#gh-box')
    # 1. Zugriff prüfen ohne Anmeldung
    await pg.click('[data-a="gh.probe"]'); await pg.wait_for_timeout(300)
    assert 'Klappt' in await pg.locator('#gh-probe').inner_text(), await pg.locator('#gh-probe').inner_text()
    assert seen and seen[-1][1] == 'Bearer probe', seen
    # 2. Client-ID prüfen und speichern
    await pg.fill('#gh-id', 'sk-ant-falsch'); await pg.dispatch_event('#gh-id', 'change'); await pg.wait_for_timeout(80)
    assert 'Client-ID' in await pg.inner_text('#toast')
    await pg.fill('#gh-id', ID); await pg.dispatch_event('#gh-id', 'change'); await pg.wait_for_timeout(80)
    assert 'gespeichert' in await pg.inner_text('#toast')
    await wide(pg, 'Einstellungen Google Health')
    await box.screenshot(path=str(SHOTS / ('gh-einrichten' + ('-dunkel' if dark else '') + '.png')))
    if dark:
        assert not real_errors(errs), errs
        await b.close(); return
    # 3. Verbinden: Sprung zu Google mit Client-ID, Zugang im Browser, nur Lesen, Zustimmung, state
    await pg.click('[data-a="gh.test"]'); await pg.wait_for_url('https://accounts.google.com/**')
    q = parse_qs(urlparse(auth[-1]).query)
    assert q['client_id'] == [ID] and q['response_type'] == ['token'] and q['prompt'] == ['consent'], q
    assert 'googlehealth.sleep.readonly' in q['scope'][0] and 'health_metrics_and_measurements.readonly' in q['scope'][0] and 'write' not in q['scope'][0], q
    assert q['redirect_uri'][0].startswith('file:'), q['redirect_uri']
    state = q['state'][0]; assert len(state) == 32
    # 4. Rückkehr mit Zugang: Test läuft, alles grün, Schlaf nur in leere Tage
    scope = 'https://www.googleapis.com/auth/googlehealth.sleep.readonly%20https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly'
    await pg.goto(URL + f'#access_token=ya29.test-token&token_type=Bearer&expires_in=3599&scope={scope}&state={state}')
    await pg.wait_for_selector('#gh-rep'); await pg.wait_for_timeout(150)
    assert await pg.evaluate('location.hash') == '#/einstellungen/google'
    steps = await pg.eval_on_selector_all('#gh-rep .gh-steps li', 'els => els.map(e => e.className + ": " + e.textContent)')
    assert len(steps) == 6 and all(s.startswith('ok') for s in steps), steps
    rep = await pg.inner_text('#gh-rep')
    assert '2 Nächte neu eingetragen' in rep and 'an einem Tag bleibt dein eigener Eintrag' in rep and '3 Nächte' in rep, rep
    assert 'Test bestanden' in await pg.inner_text('#toast'), await pg.inner_text('#toast')
    auths = {a for (_, a) in seen[1:]}
    assert auths == {'Bearer ya29.test-token'}, auths
    days = (await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))"))['health']['days']
    assert days[D(0)]['sleepH'] == 7.2 and days[D(0)]['sleepGh'] is True and days[D(0)]['gh']['rhr'] == 57 and days[D(0)]['gh']['hrv'] == 41.4, days[D(0)]
    assert days[D(1)]['sleepH'] == 7 and 'sleepGh' not in days[D(1)] and days[D(1)]['gh']['sleepH'] == 6.1, days[D(1)]
    assert days[D(2)]['sleepH'] == 5.0 and days[D(2)]['sleepGh'] is True
    loc = await pg.evaluate("JSON.parse(localStorage.getItem('chrisos.gh'))")
    assert loc['tok'] == 'ya29.test-token' and 'flow' not in loc, loc
    s = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).settings.gh")
    assert s['clientId'] == ID and s['lastSync'] == D(0) and isinstance(s['last']['same'], bool) and 'tok' not in json.dumps(s), s  # gleiches Fenster: bei Datei-Adressen im Test nicht verlässlich
    await box.screenshot(path=str(SHOTS / 'gh-bericht.png'))
    await wide(pg, 'Testbericht')
    # 5. Testbericht kopieren: nur Schritte und Feldnamen, keine Werte
    await pg.click('[data-a="gh.copy"]'); await pg.wait_for_selector('#dlg textarea')
    txt = await pg.input_value('#dlg textarea')
    assert 'Zugriff aus dem Browser: ok' in txt and 'Felder: interval, metadata, summary, type' in txt and 'Gleiches Fenster nach Google: ' in txt, txt
    werte = re.sub(r'\d{1,2}:\d{2}', '', txt)  # ohne Uhrzeit: um 21:57 stünde sonst zufällig der Ruhepuls darin
    assert '7,2' not in werte and '7.2' not in werte and '432' not in werte and '57' not in werte, txt
    await pg.click('#dlg [data-a="dlg.close"]'); await pg.wait_for_timeout(80)
    # 6. Check-in: Herkunft heute, Wert von Google gestern mit Übernehmen, eigener Wert löscht die Herkunft
    await pg.evaluate("location.hash = '#/heute'"); await pg.wait_for_selector('.gh-src')
    src = await pg.locator('.gh-src').first.inner_text()
    assert 'Aus Google Health' in src and ' bis ' in src, src
    await pg.evaluate("location.hash = '#/gesundheit'"); await pg.wait_for_selector('[data-a="hc.day"][data-v="-1"]')
    await pg.click('[data-a="hc.day"][data-v="-1"]'); await pg.wait_for_timeout(150)
    line = pg.locator('.gh-src:has([data-a="gh.use"])')
    assert 'Laut Google Health 6,1 h' in await line.inner_text(), await line.inner_text()
    await line.locator('[data-a="gh.use"]').click(); await pg.wait_for_timeout(120)
    y = (await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))"))['health']['days'][D(1)]
    assert y['sleepH'] == 6.1 and y['sleepGh'] is True, y
    await wide(pg, 'Check-in mit Google Health')
    await pg.click('[data-a="hc.day"][data-v="0"]'); await pg.wait_for_timeout(120)
    await pg.click(f'[data-a="hc.set"][data-d="{D(0)}"][data-k="sleepH"][data-v="8"]'); await pg.wait_for_timeout(120)
    x = (await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1'))"))['health']['days'][D(0)]
    assert x['sleepH'] == 8 and 'sleepGh' not in x and x['gh']['sleepH'] == 7.2, x
    # 7. CORS blockiert: mit gültigem Zugang läuft der Test sofort, Bericht nennt die Sperre
    await ctx.unroute('https://health.googleapis.com/**')
    await api_routes(ctx, cors=False)
    await pg.evaluate("location.hash = '#/einstellungen/google'"); await pg.wait_for_selector('#gh-box')
    await pg.click('[data-a="gh.test"]'); await pg.wait_for_timeout(600)
    steps = await pg.eval_on_selector_all('#gh-rep .gh-steps li', 'els => els.map(e => e.className + ": " + e.textContent)')
    assert len(steps) == 2 and steps[0].startswith('ok') and steps[1].startswith('bad') and 'CORS' in steps[1], steps
    # 8. Abbruch bei Google und falscher state
    await pg.evaluate("(() => { const L = JSON.parse(localStorage.getItem('chrisos.gh')); L.flow = { state: 's-1', mode: 'test', prompt: 'consent', route: '#/einstellungen', at: Date.now() }; localStorage.setItem('chrisos.gh', JSON.stringify(L)); })()")
    await pg.goto('about:blank')  # nur ein anderer Hash lädt die Seite nicht neu
    await pg.goto(URL + '#error=access_denied&state=s-1'); await pg.wait_for_selector('#gh-rep'); await pg.wait_for_timeout(100)
    t = await pg.inner_text('#gh-rep')
    assert 'abgebrochen' in t and 'Testnutzer' in t, t
    await pg.evaluate("(() => { const L = JSON.parse(localStorage.getItem('chrisos.gh')); L.flow = { state: 's-2', mode: 'test', route: '#/einstellungen', at: Date.now() }; delete L.tok; localStorage.setItem('chrisos.gh', JSON.stringify(L)); })()")
    await pg.goto('about:blank')  # nur ein anderer Hash lädt die Seite nicht neu
    await pg.goto(URL + '#access_token=boese&expires_in=3599&state=falsch'); await pg.wait_for_selector('#gh-rep'); await pg.wait_for_timeout(100)
    assert 'passte nicht' in await pg.inner_text('#gh-rep')
    assert 'tok' not in await pg.evaluate("JSON.parse(localStorage.getItem('chrisos.gh'))"), 'fremder Zugang nicht übernommen'
    # 9. Holen ohne Zugang springt still zu Google (prompt=none)
    n0 = len(auth)
    await pg.evaluate("location.hash = '#/heute'"); await pg.wait_for_timeout(100)
    await pg.evaluate(f"(() => {{ const S = window.HaltungDebug.state; delete S.health.days['{D(0)}'].sleepH; window.HaltungDebug.render(); }})()")
    await pg.wait_for_selector('.gh-src [data-a="gh.sync"]')
    await pg.click('.gh-src [data-a="gh.sync"]'); await pg.wait_for_url('https://accounts.google.com/**')
    q = parse_qs(urlparse(auth[-1]).query)
    assert len(auth) == n0 + 1 and q['prompt'] == ['none'], q
    # 10. Entfernen
    await pg.goto(URL + '#/einstellungen/google'); await pg.wait_for_selector('#gh-box')
    await pg.click('[data-a="gh.remove"]'); await pg.click('#dlg [data-a="confirm.ok"]'); await pg.wait_for_timeout(120)
    s = await pg.evaluate("JSON.parse(localStorage.getItem('haltung.v1')).settings.gh")
    assert 'clientId' not in s and 'last' not in s, s
    await pg.click('.page-up'); about = await pg.inner_text('[data-a="about.tap"]')
    assert 'Zuletzt neu: ' in about, about
    assert not real_errors(errs), errs
    await b.close()


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        await pulse_part(p)
        await gh_part(p)
        await pulse_part(p, dark=True)
        await gh_part(p, dark=True)
    print('v224: alles grün')

asyncio.run(main())
