"""Version 2.34. Erinnerungen als Push im Web-Build bei 360 px: Zeile auf Heute nur am Handy, Einschalten mit Schlüssel vom
Gerät, Anmeldung beim Server und Testnachricht; der Server erfährt nur Adresse, Zeitzone und Uhrzeiten. Der Service Worker setzt
den Text zusammen, nennt fällige Pflege, „Erledigt“ hakt ab, auch wenn die App zu ist. Zeiten und Texte ändern, löschen,
Rückgängig; die Pflege folgt der Uhrzeit. Fehler werden erklärt. Ausschalten, entzogene Erlaubnis und Zurücksetzen melden ab.
Der Tipp auf das Pausenende führt weiter ins Training. Seit 2.36.1: Tägliche Erinnerungen haben den Knopf „Eingenommen“ (oder
„Erledigt“), auch bei geschlossener App; ein Tipp auf die Nachricht führt zur passenden Zeile auf Heute. Hell, dunkel, ohne Konsolenfehler. Server-Logik: tests/push_test.js."""
import asyncio, datetime, functools, http.server, json, pathlib, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, fixture, env_routes, UNFOLD
from serve_web import Handler, rules
from v225 import OVER

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path('/tmp/v234')
PORT, W = 8798, 360
ORG = f'http://localhost:{PORT}'
D = 'window.HaltungDebug'
PHONE = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'
CARD = '[data-row="push"]'  # die Zeile auf Heute, bis 2.34 eine Karte
CALLS, ANSWER = [], {'status': 200, 'body': {'ok': True, 'n': 2}}


class Api(Handler):
    """Der Web-Build wie bei Vercel, dazu /api/push, das nur mitschreibt."""
    def do_POST(self):
        assert self.path == '/api/push', self.path
        CALLS.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        out = json.dumps(ANSWER['body']).encode()
        self.send_response(ANSWER['status']); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(out))); self.end_headers(); self.wfile.write(out)


# Zustelladresse nachgestellt (der Testbrowser hat keinen Push-Dienst); die Nachricht selbst kommt echt über die Entwicklerschnittstelle
STUB = """(() => { const K = '__sub', get = () => { const v = localStorage.getItem(K); return v ? mk(JSON.parse(v)) : null; };
  const b = a => Uint8Array.from(a).buffer;
  const mk = o => ({ endpoint: o.e, options: { applicationServerKey: b(o.k) }, unsubscribe: async () => { localStorage.removeItem(K); return true; } });
  PushManager.prototype.subscribe = async function (o) { if (window.__noPush) throw new DOMException('weg', 'AbortError'); const n = +(localStorage.getItem('__n') || 0) + 1; localStorage.setItem('__n', n); localStorage.setItem(K, JSON.stringify({ e: 'https://fcm.googleapis.com/fcm/send/geraet-' + n, k: [...o.applicationServerKey] })); return get(); };
  PushManager.prototype.getSubscription = async () => get(); })()"""


async def until(fn, what, sec=12):
    for _ in range(int(sec * 20)):
        v = await fn()
        if v:
            return v
        await asyncio.sleep(.05)
    raise AssertionError('Zeitüberschreitung: ' + what)


class Phone:
    def __init__(self, b): self.b = b

    async def open(self, dark=False, perm=True, ua=PHONE, prep='', phone=True):
        CALLS.clear(); ANSWER.update(status=200, body={'ok': True, 'n': 2})
        self.ctx = await self.b.new_context(viewport={'width': W if phone else 1280, 'height': 780}, is_mobile=phone, has_touch=phone, color_scheme='dark' if dark else 'light', user_agent=ua, locale='de-DE')
        if perm:
            await self.ctx.grant_permissions(['notifications'], origin=ORG)
        async def wx(r): await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(fixture(4.5, 60)))
        await self.ctx.route('https://api.open-meteo.com/**', wx); await env_routes(self.ctx); await self.ctx.add_init_script(STUB); await self.ctx.add_init_script(UNFOLD)
        self.errs, self.regs = [], {}
        self.pg = await self.page()
        await self.pg.goto(ORG + '/'); await self.pg.wait_for_selector('#welcome')
        seed = json.loads((ROOT / 'tests/fixtures/test-seed.json').read_text(encoding='utf-8')); seed.setdefault('meta', {})['dismissed'] = {'welcome': True, 'careStart': True}
        await self.pg.evaluate("s => localStorage.setItem('haltung.v1', JSON.stringify(s))", seed)
        await self.pg.reload(); await self.pg.wait_for_selector('.shell')
        await self.state('E.initGrooming(S, t); ' + prep)
        return self

    async def page(self):
        pg = await self.ctx.new_page()
        pg.on('console', lambda m: self.errs.append(m.text) if m.type in ('error', 'warning') and 'Failed to load resource' not in m.text else None); pg.on('pageerror', lambda e: self.errs.append(str(e)))
        cdp = self.cdp = await self.ctx.new_cdp_session(pg)
        cdp.on('ServiceWorker.workerRegistrationUpdated', lambda e: self.regs.update({r['scopeURL']: r['registrationId'] for r in e['registrations'] if not r['isDeleted']}))
        await cdp.send('ServiceWorker.enable'); return pg

    async def state(self, js):
        """Zustand ändern und speichern wie die App."""
        await self.pg.evaluate("(() => { const S = %s.state, E = %s.E, t = E.today(); %s; localStorage.setItem('haltung.v1', JSON.stringify(S)); %s.render(); })()" % (D, D, js, D))

    async def push(self, n=None, neu=True):
        """Eine leere Nachricht zustellen und auf die Anzeige warten; liefert [Kennung, Titel, Text, Knöpfe]. neu: als hätte diese Zeit noch nicht geklingelt."""
        if neu:
            await self.pg.evaluate("window.Remind.kv('last', () => null)")
        await self.pg.evaluate("navigator.serviceWorker.ready.then(r => r.getNotifications()).then(L => L.forEach(x => x.close()))"); await asyncio.sleep(.15)
        await self.cdp.send('ServiceWorker.deliverPushMessage', {'origin': ORG, 'registrationId': self.regs[ORG + '/'], 'data': ''})
        if n == 0:
            await asyncio.sleep(1); return await self.shown()
        async def got():
            L = await self.shown(); return L if len(L) >= (n or 1) else None
        return await until(got, 'Nachricht')

    async def shown(self):
        return await self.pg.evaluate("navigator.serviceWorker.ready.then(r => r.getNotifications()).then(L => L.map(n => [n.tag, n.title, n.body, n.actions.map(a => a.title)]))")

    async def click(self, tag, action=''):
        await self.ctx.service_workers[-1].evaluate("async ([tag, action]) => { const n = (await registration.getNotifications({ tag }))[0]; self.dispatchEvent(new NotificationEvent('notificationclick', { notification: n, action })); }", [tag, action])

    async def kv(self, key):
        return await self.pg.evaluate("k => window.Remind.kv(k)", key)

    async def on(self, sel='#rm-panel [data-a="rm.on"]'):
        """Einschalten und die Testnachricht zustellen, sobald die App danach fragt."""
        CALLS.clear(); await self.pg.click(sel)
        async def asked(): return any(c['a'] == 'test' for c in CALLS)
        await until(asked, 'Testnachricht angefragt'); await self.cdp.send('ServiceWorker.deliverPushMessage', {'origin': ORG, 'registrationId': self.regs[ORG + '/'], 'data': ''})
        await until(lambda: self.pg.evaluate("(JSON.parse(localStorage.getItem('chrisos.push') || '{}').on === true) && /Erinnerungen sind an/.test(document.getElementById('toast').textContent)"), 'eingeschaltet')

    async def fits(self, what):
        o = await self.pg.evaluate(OVER, W); assert o['sw'] <= W + 1 and not o['bad'] and not o['tight'], (what, o)

    async def shot(self, name): await self.pg.screenshot(path=str(SHOTS / (name + '.png')), full_page=True)

    async def done(self):
        assert not self.errs, self.errs; await self.ctx.close()


async def go(ph, h, sel):
    await ph.pg.evaluate(f"location.hash = '{h}'"); await ph.pg.wait_for_selector(sel); await ph.pg.wait_for_timeout(120)


async def karte(b, dark):
    tag = '-dunkel' if dark else ''
    ph = await Phone(b).open(dark=dark); pg = ph.pg
    card = ' '.join((await pg.inner_text(CARD)).split()); assert all(x in card for x in ('Erinnerungen aufs Handy', '6:00 Vitamin D und Kreatin', '21:00 Magnesium', '6:00 Pflege, wenn etwas ansteht', '21:00 Arzttermine vom nächsten Tag', 'Medikamente zu ihrer Uhrzeit')), card
    await ph.fits('Heute mit Karte'); await ph.shot('heute' + tag)
    assert not CALLS, 'ohne Einschalten erfährt der Server nichts'
    await ph.on(CARD + ' [data-a="rm.on"]'); await pg.wait_for_selector(CARD, state='detached')
    c = CALLS[0]; assert [x['a'] for x in CALLS] == ['set', 'test'] and set(c) == {'a', 'key', 'k', 'e', 'tz', 'times'} and c['times'] == ['06:00', '21:00'] and set(c['k']) == {'x', 'y', 'd'} and len(c['key']) >= 32, c
    allc = json.dumps(CALLS); assert not any(w in allc for w in ('Vitamin', 'Magnesium', 'Bart', 'Pflege', 'grooming')), 'nur Adresse, Zeitzone und Uhrzeiten'
    n = await ph.shown(); assert n[0][:2] == ['rm-test', 'Erinnerungen kommen an'] and n[0][2].startswith('Die nächste kommt '), n
    plan = await ph.kv('plan'); assert [x['text'] for x in plan['list']] == ['Vitamin D und Kreatin', 'Magnesium'] and plan['care']['tasks'] and set(plan['care']['tasks'][0]) == {'id', 'n', 'd', 'e', 'w'}, plan
    assert await pg.evaluate(f"{D}.state.remind.key") == c['key'], 'der Schlüssel wandert mit dem Backup, damit ein zweites Gerät dazu darf'
    await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); t = await pg.inner_text('#rm-panel'); assert t.startswith('Die nächste kommt') and 'Test senden' in t, t
    await go(ph, '#/einstellungen', 'a.go-row[href="#/einstellungen/erinnerungen"]'); assert await pg.inner_text('a.go-row[href="#/einstellungen/erinnerungen"] .fold-state') == 'an'; await go(ph, '#/einstellungen/erinnerungen', '#rm-panel')
    await ph.fits('Einstellungen'); await pg.locator('#rm-panel').screenshot(path=str(SHOTS / ('panel' + tag + '.png')))
    await pg.click('#rm-panel [data-a="rm.edit"]'); await ph.fits('Dialog'); assert await pg.evaluate("new Set([...document.querySelectorAll('#dlg .sheet-foot .btn')].map(e => e.offsetTop)).size") == 1, 'Knöpfe in einer Zeile'; await ph.shot('dialog' + tag); await pg.keyboard.press('Escape')
    await go(ph, '#/einstellungen', '[data-a="about.tap"]'); about = await pg.inner_text('[data-a="about.tap"]'); assert 'Version 2.' in about and 'Zuletzt neu: ' in about and 'Davor' not in about and len(about) < 420, 'nur noch die letzte Neuerung'
    assert await ph.push(0, neu=False) == [], 'was heute schon war, klingelt nach dem Einschalten nicht nach'
    # Neuer Start: nichts Neues für den Server, solange alles stimmt
    CALLS.clear(); await pg.reload(); await pg.wait_for_selector('.shell'); await pg.wait_for_timeout(900); assert not CALLS, CALLS
    # Andere Adresse als beim letzten Mal: neu anmelden, die alte abmelden
    old = c['e']; await pg.evaluate("localStorage.removeItem('__sub')"); await pg.reload(); await pg.wait_for_selector('.shell')
    async def again(): return CALLS and CALLS[-1]
    c = await until(again, 'neu angemeldet'); assert c['a'] == 'set' and c['old'] == old and c['e'] != old, c
    await ph.done()


NOW = "const p = n => String(n).padStart(2, '0'), d = new Date(), hm = p(d.getHours()) + ':' + p(d.getMinutes());"


async def zustellen(b):
    """Text und Abhaken, mit offener und mit geschlossener App."""
    ph = await Phone(b).open(prep="S.grooming.tasks.forEach(x => { S.grooming.last[x.id] = t; }); S.grooming.last.bart = E.addDays(t, -3); S.grooming.last.naegel = E.addDays(t, -9)"); pg = ph.pg
    await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); await ph.on()
    await ph.state(NOW + "S.remind.list[0].t = hm; S.remind.care.t = hm; S.remind.list[1].t = hm === '00:00' ? '00:01' : '00:00'")
    await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await go(ph, '#/pflege', '[data-a="care.done"]'); await pg.click('[data-a="care.done"][data-id="peeling"]')
    async def ready(): p = await ph.kv('plan'); return p['care']['t'] != '06:00' and p
    await until(ready, 'Plan gespeichert')
    L = await ph.push(2); care = next(x for x in L if x[0] == 'rm-care'); assert care[1] == 'Heute pflegen' and care[2] == 'Fingernägel kürzen und feilen und Bart auf 3-Tage-Länge trimmen' and care[3] == ['Alles erledigt'], L
    assert next(x for x in L if x[0] == 'rm-morgens')[1:] == ['Vitamin D und Kreatin', '', ['Eingenommen']], L
    assert await ph.push(0, neu=False) == [], 'jede Zeit klingelt einmal, auch wenn die Nachricht doppelt kommt oder die Erinnerung eben verschoben wurde'
    # Tipp auf die Nachricht öffnet Pflege; „Erledigt“ hakt ab, ohne die Seite zu wechseln
    await ph.push(2); await go(ph, '#/heute', '.day-list'); await ph.click('rm-care'); await until(lambda: pg.evaluate("location.hash === '#/koerper/pflege'"), 'Pflege geöffnet')
    await ph.push(2); await go(ph, '#/heute', '.day-list'); await ph.click('rm-care', 'done')
    await until(lambda: pg.evaluate(f"(() => {{ const S = {D}.state, t = {D}.E.today(); return S.grooming.last.bart === t && S.grooming.last.naegel === t; }})()"), 'abgehakt')
    assert '2 Pflege-Punkte erledigt' in await pg.inner_text('#toast') and await pg.evaluate('location.hash') == '#/heute' and await ph.kv('inbox') is None
    assert [x[0] for x in await ph.push(1)] == ['rm-morgens'], 'nichts mehr fällig'
    assert 'Zuletzt angekommen: heute' in (await go(ph, '#/einstellungen/erinnerungen', '#rm-panel') or await pg.inner_text('#rm-panel'))
    # Zeit umstellen: Plan und Server ziehen nach, die Pflege folgt. Danach App zu: abhaken wartet bis zum nächsten Öffnen
    await ph.state("S.grooming.last.bart = E.addDays(t, -4)"); CALLS.clear(); await pg.click('#rm-panel [data-a="rm.new"]'); await pg.fill('#rm-form [name="text"]', 'Tee'); await pg.fill('#rm-form [name="t"]', '09:45'); await pg.click('[data-a="rm.save"]')
    async def told(): return CALLS and CALLS[-1]
    c = await until(told, 'Server kennt die neue Zeit'); assert c['a'] == 'set' and '09:45' in c['times'] and len(c['times']) == 3, c
    await pg.evaluate("window.Remind.kv('last', () => null)")
    other = await ph.page(); await other.goto('about:blank'); sw = ph.ctx.service_workers[-1]; await pg.close()
    await ph.cdp.send('ServiceWorker.deliverPushMessage', {'origin': ORG, 'registrationId': ph.regs[ORG + '/'], 'data': ''})
    await until(lambda: sw.evaluate("registration.getNotifications({ tag: 'rm-care' }).then(L => L.length === 1 && L[0].actions[0].title === 'Erledigt')"), 'Nachricht bei geschlossener App')
    await ph.click('rm-care', 'done'); await until(lambda: sw.evaluate("Remind.kv('inbox').then(L => !!L && L.length === 1)"), 'gemerkt')
    ph.pg = pg = await ph.page(); await pg.goto(ORG + '/'); await pg.wait_for_selector('.shell'); await until(lambda: pg.evaluate(f"{D}.state.grooming.last.bart === {D}.E.today()"), 'beim Öffnen übernommen'); assert 'Bart auf 3-Tage-Länge trimmen erledigt' in await pg.inner_text('#toast')
    # Nur noch die Pflege und nichts fällig: eine stille Nachricht, denn ganz ohne Anzeige meldet Chrome „im Hintergrund aktualisiert“
    await go(ph, '#/einstellungen/erinnerungen', '#rm-panel')
    while await pg.locator('#rm-panel [data-a="rm.edit"]').count():
        await pg.locator('#rm-panel [data-a="rm.edit"]').first.click(); await pg.click('[data-a="rm.del"]')
    await ph.state("S.grooming.tasks.forEach(x => { S.grooming.last[x.id] = t; })"); await pg.click('[data-a="rm.careOpen"]'); await pg.locator('#dlg [data-a="rm.care"]').first.click()
    async def empty(): p = await ph.kv('plan'); return not p['list'] and not [x for x in p['care']['tasks'] if x['d'] <= datetime.date.today().isoformat()]
    await until(empty, 'nur Pflege, nichts fällig'); assert await ph.push(1) == [['rm-care', 'Heute ist nichts zu pflegen', '', []]] and await pg.evaluate("navigator.serviceWorker.ready.then(r => r.getNotifications()).then(L => L[0].silent)")
    # Pausenende aus dem Training führt weiter ins Training
    await pg.evaluate("navigator.serviceWorker.ready.then(r => r.showNotification('Pause vorbei', { tag: 'chrisos-rest' }))"); await ph.click('chrisos-rest'); await until(lambda: pg.evaluate("location.hash === '#/training/session'"), 'Training')
    await ph.done()


async def abhaken(b, dark):
    """Wunsch vom 31.12. abends: „Eingenommen“ auf der Nachricht, und ein Tipp darauf führt zum passenden Punkt."""
    ph = await Phone(b).open(dark=dark, prep="S.grooming.tasks.forEach(x => { S.grooming.last[x.id] = t; }); S.health.meds = []; S.health.intake = {}"); pg = ph.pg; tag = '-dunkel' if dark else ''; Z = '[data-row="rem-morgens"]'
    heute = lambda: pg.evaluate(f"{D}.state.remind.done[{D}.E.today()] || {{}}")
    assert await pg.locator('[data-row^="rem-"]').count() == 0, 'ohne eingeschaltete Erinnerungen steht nichts auf Heute'
    await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); await ph.on()
    await ph.state(NOW + "S.remind.list[0].t = hm; S.remind.care.on = false; S.remind.list[1] = { id: 'abends', t: hm, text: 'Fenster kippen' }; S.remind.list.push({ id: 'spaet', t: hm > '23:50' ? '23:59' : '23:58', text: 'Magnesium' })"); await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    async def ready(): q = await ph.kv('plan'); return len(q['list']) == 3 and q['care']['on'] is False
    await until(ready, 'Plan gespeichert')
    L = {x[0]: x[1:] for x in await ph.push(2)}; assert L == {'rm-morgens': ['Vitamin D und Kreatin', '', ['Eingenommen']], 'rm-abends': ['Fenster kippen', '', ['Erledigt']]}, L
    # Tipp auf die Nachricht: Heute, genau diese Zeile, im Bild und mit dem Knopf in Worten
    await go(ph, '#/training', '.hero'); await ph.click('rm-morgens'); await pg.wait_for_selector(Z + '.point'); await pg.wait_for_timeout(700)
    assert await pg.evaluate('location.hash') == '#/heute' and await pg.locator('.day-row.point').count() == 1 and await pg.evaluate("z => { const r = document.querySelector(z).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }", Z)
    t = ' '.join((await pg.inner_text(Z)).split()); assert t.startswith('Vitamin D und Kreatin') and 'Uhr' in t and 'Eingenommen' in t, t; r = pg.locator('[data-row="rem-spaet"]'); assert await r.count() == 0 or (datetime.datetime.now().hour < 4 and 'gestern' in await r.inner_text()), 'noch nicht dran, nur nachts die von gestern'; await ph.fits('Zeile zum Abhaken'); await ph.shot('abhaken' + tag)
    await pg.click(Z + ' .day-act'); await pg.wait_for_selector(Z, state='detached'); assert (await heute())['morgens'] > 1e12
    await until(lambda: pg.evaluate("navigator.serviceWorker.ready.then(r => r.getNotifications({ tag: 'rm-morgens' })).then(L => !L.length)"), 'Nachricht verschwindet, wenn in der App abgehakt')
    # Zurücknehmen unter „erledigt“, auslassen, wieder zurück
    await pg.click('.day-done [data-a="rem.take"][data-id="morgens"]'); await pg.wait_for_selector(Z); assert 'morgens' not in await heute()
    await pg.click(Z + ' [data-a="rem.skip"]'); assert (await heute())['morgens'] == 0 and 'ausgelassen' in await pg.inner_text('.day-done'); await pg.click('#toast [data-a="toast.undo"]'); await pg.wait_for_selector(Z)
    # Knopf auf der Nachricht: abgehakt, ohne die Seite zu wechseln; danach kommt sie nicht noch einmal
    await ph.push(2); await go(ph, '#/training', '.hero'); await ph.click('rm-morgens', 'done'); await until(lambda: pg.evaluate(f"!!(({D}.state.remind.done[{D}.E.today()] || {{}}).morgens)"), 'abgehakt')
    assert 'Vitamin D und Kreatin eingenommen' in await pg.inner_text('#toast') and await pg.evaluate('location.hash') == '#/training'; assert [x[0] for x in await ph.push(1)] == ['rm-abends']
    # Schon abgehakt und trotzdem angetippt
    await pg.evaluate("window.Remind.kv('show', () => ({ rem: [%s.E.today() + ' morgens'], at: Date.now() }))" % D); await pg.reload(); await pg.wait_for_selector('.shell'); await until(lambda: pg.evaluate("/Schon abgehakt/.test((document.getElementById('toast') || {}).textContent || '')"), 'Hinweis')
    # App zu: der Knopf merkt sich den Haken, ein Tipp die Zeile; beides gilt beim Öffnen
    await pg.evaluate("window.Remind.kv('last', () => null)"); await ph.state("S.remind.done = {}"); await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    async def leer(): return not (await ph.kv('plan'))['ticks']
    await until(leer, 'Haken weg'); other = await ph.page(); await other.goto('about:blank'); sw = ph.ctx.service_workers[-1]; await pg.close(); await ph.cdp.send('ServiceWorker.deliverPushMessage', {'origin': ORG, 'registrationId': ph.regs[ORG + '/'], 'data': ''})
    await until(lambda: sw.evaluate("registration.getNotifications().then(L => L.filter(n => /morgens|abends/.test(n.tag)).length === 2)"), 'zwei Nachrichten bei geschlossener App')
    await ph.click('rm-abends', 'done'); await until(lambda: sw.evaluate("Remind.kv('inbox').then(L => !!L && L.length === 1)"), 'gemerkt'); await sw.evaluate("Remind.kv('show', () => ({ rem: [Remind.iso(new Date()) + ' morgens'], at: Date.now() }))")
    ph.pg = pg = await ph.page(); await pg.goto(ORG + '/'); await pg.wait_for_selector(Z + '.point'); assert list(await heute()) == ['abends'] and 'Fenster kippen erledigt' in await pg.inner_text('#toast'), await heute()
    # Ein Medikament genauso
    await ph.state(NOW + "S.remind.list[0].t = S.remind.list[1].t = hm; S.health.meds = [{ id: 'm-a', name: 'Testmittel', dose: '1 Stück', times: [hm], start: t, end: null, stopped: null, note: '' }]"); await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    async def med(): return (await ph.kv('plan'))['meds']['L']
    m = (await until(med, 'Medikament im Plan'))[0]; L = await ph.push(2); assert ['Testmittel', 'Eingenommen'] in [[x[1], (x[3] or [''])[0]] for x in L], L
    await ph.click('rm-med-' + m['T'][0].replace(':', '')); sel = f'[data-row="med-m-a-{m["T"][0]}"].point'; await pg.wait_for_selector(sel); await pg.click(sel + ' .day-act'); await pg.wait_for_selector(sel, state='detached'); assert await pg.evaluate(f"!!{D}.state.health.intake[{D}.E.today()]['m-a']")
    await ph.done()


async def aendern(b):
    """Zeiten und Texte; die Pflege hängt an einer Erinnerung."""
    ph = await Phone(b).open(); pg = ph.pg; await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); st = lambda: pg.evaluate(f"JSON.parse(JSON.stringify({D}.state.remind))")
    rows = lambda: pg.eval_on_selector_all('#rm-panel .rm-row', "L => L.map(e => e.innerText.replace(/\\s+/g, ' ').trim())")
    assert await rows() == ['6:00 Vitamin D und Kreatin', '21:00 Magnesium', '6:00 Pflege, wenn etwas ansteht']
    await pg.click('[data-a="rm.edit"][data-id="morgens"]'); await pg.fill('#rm-form [name="t"]', '06:30'); await pg.click('[data-a="rm.save"]'); assert (await rows())[0] == '6:30 Vitamin D und Kreatin' and (await rows())[2].startswith('6:30'), await rows()
    assert not CALLS, 'ausgeschaltet geht nichts hinaus'
    await pg.click('[data-a="rm.new"]'); await pg.click('[data-a="rm.save"]'); assert 'Trag ein' in await pg.inner_text('#toast'); await pg.fill('#rm-form [name="text"]', 'Ein sehr langer Text, der am schmalen Handy über mehrere Zeilen geht'); await pg.click('[data-a="rm.save"]'); assert len((await st())['list']) == 3; await ph.fits('langer Text')
    await pg.click('[data-a="rm.careOpen"]'); await pg.click('#dlg [data-a="rm.care"][data-v="21:00"]'); assert (await st())['care'] == {'on': True, 't': '21:00'}
    await pg.click('[data-a="rm.edit"][data-id="abends"]'); await pg.click('[data-a="rm.del"]'); s = await st(); assert len(s['list']) == 2 and s['care']['t'] == '06:30', s
    await pg.click('#toast [data-a="toast.undo"]'); s = await st(); assert len(s['list']) == 3 and s['care']['t'] == '21:00', s
    await pg.click('[data-a="rm.careOpen"]'); await pg.click('#dlg [data-a="rm.care"][data-v=""]'); assert (await rows())[-1] == 'aus Pflege, wenn etwas ansteht'
    await ph.done()


async def fehler(b):
    ph = await Phone(b).open(); pg = ph.pg; await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); err = lambda: pg.inner_text('#rm-panel .rm-err')
    for status, body, want in ((403, {'ok': False, 'err': 'belegt'}, 'gehören schon zu einem anderen Gerät'), (502, {'ok': False, 'err': 'server rate_limited'}, 'Das hat nicht geklappt (server rate_limited)')):
        ANSWER.update(status=status, body=body); await pg.click('#rm-panel [data-a="rm.on"]'); await until(lambda: pg.evaluate("w => ((document.querySelector('#rm-panel .rm-err') || {}).textContent || '').includes(w)", want), want)
        assert not await pg.evaluate("JSON.parse(localStorage.getItem('chrisos.push') || '{}').on"), 'bleibt aus'; await ph.fits(want)
    await pg.evaluate('window.__noPush = 1; localStorage.removeItem("__sub")'); await pg.click('#rm-panel [data-a="rm.on"]'); await until(lambda: pg.evaluate("/keine Zustelladresse/.test((document.querySelector('#rm-panel .rm-err') || {}).textContent || '')"), 'keine Adresse')
    await pg.evaluate('window.__noPush = 0'); ANSWER.update(status=200, body={'ok': True}); await ph.on(); assert await pg.locator('#rm-panel .rm-err').count() == 0
    # Testnachricht bleibt aus: angemeldet, aber mit Hinweis; auf Heute als Meldung, weil die Karte dann schon weg ist
    await pg.evaluate("localStorage.removeItem('chrisos.push')"); await go(ph, '#/heute', CARD); await pg.evaluate("(() => { const o = window.setTimeout; window.setTimeout = (f, ms, ...a) => o(f, ms === 20000 ? 300 : ms, ...a); })()")
    await pg.click(CARD + ' [data-a="rm.on"]'); await until(lambda: pg.evaluate("/Testnachricht ist noch nicht da/.test(document.getElementById('toast').textContent)"), 'Hinweis auf fehlende Testnachricht'); assert await pg.locator(CARD).count() == 0
    await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); assert 'Testnachricht ist noch nicht da' in await err(); await ph.fits('Hinweis')
    # Ausschalten meldet ab und fragt auf Heute nicht wieder
    CALLS.clear(); await pg.click('#rm-panel [data-a="rm.off"]'); await until(lambda: pg.evaluate("/sind aus/.test(document.getElementById('toast').textContent)"), 'aus'); assert [c['a'] for c in CALLS] == ['off'] and await pg.evaluate("localStorage.getItem('__sub')") is None
    await go(ph, '#/heute', '.day-list'); assert await pg.locator(CARD).count() == 0
    # Erlaubnis entzogen: Die App merkt es beim nächsten Start und bietet es wieder an
    await ph.state("delete S.meta.dismissed.push"); await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); await ph.on(); await ph.ctx.clear_permissions(); await pg.evaluate("location.hash = '#/heute'"); await pg.reload(); await pg.wait_for_selector(CARD)
    await ph.ctx.grant_permissions(['notifications'], origin=ORG); await go(ph, '#/einstellungen/erinnerungen', '#rm-panel'); await ph.on()
    # Alles zurücksetzen: abgemeldet, nichts bleibt liegen
    await go(ph, '#/einstellungen/daten', '[data-a="reset"]'); CALLS.clear(); await pg.click('[data-a="reset"]'); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_selector('#welcome'); assert CALLS[0]['a'] == 'off' and await pg.evaluate("localStorage.getItem('chrisos.push')") is None and not await ph.kv('plan')
    await ph.done()
    # Gesperrt am Handy: Hilfe statt stummem Knopf. Am PC fragt Heute nicht
    ph = await Phone(b).open(perm=False); pg = ph.pg; await pg.click(CARD + ' [data-a="rm.on"]'); await until(lambda: pg.evaluate("/sind für Chris OS gesperrt/.test((document.querySelector('[data-row=push]') || {}).textContent || '')"), 'gesperrt'); assert not CALLS; await ph.fits('gesperrt'); await ph.done()
    ph = await Phone(b).open(ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', phone=False); assert await ph.pg.locator(CARD).count() == 0; await go(ph, '#/einstellungen/erinnerungen', '#rm-panel [data-a="rm.on"]'); await ph.done()


async def main():
    SHOTS.mkdir(exist_ok=True); site = ROOT / 'dist' / 'web'
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Api, directory=str(site), rules=rules(site))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    parts = {'karte': lambda b: karte(b, False), 'dunkel': lambda b: karte(b, True), 'zustellen': zustellen, 'abhaken': lambda b: abhaken(b, False), 'abhaken-dunkel': lambda b: abhaken(b, True), 'aendern': aendern, 'fehler': fehler}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for k in (sys.argv[1:] or parts):
            await parts[k](b); print(k, 'ok', flush=True)
        await b.close()
    srv.shutdown(); print('v234 in Ordnung, errors []')


if __name__ == '__main__':
    asyncio.run(main())
