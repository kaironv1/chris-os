/* Chris OS, Service Worker: hält die App offline bereit. Persönliche Daten liegen nie im Cache, nur der App-Code. */
const VERSION = '@@VERSION@@';
const CACHE = 'chrisos-' + VERSION;
const SHELL = ['./', './index.html', './figur3d.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/icon.svg', './icons/favicon-32.png', './icons/badge-96.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('chrisos-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Wetter von Open-Meteo geht direkt ins Netz
  if (req.mode === 'navigate') { e.respondWith(caches.match('./index.html').then(r => r || fetch(req))); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
// ---------- Erinnerungen als Push (2.34, Medikamente und Arzttermine seit 2.35) ----------
// Die Nachricht vom Server ist leer. Was sie sagt, setzt remind.js hier auf dem Gerät aus dem Plan zusammen, den die App in
// IndexedDB ablegt (chrisos-push: plan, inbox, last, test, dev). Abgehaktes wartet in „inbox“, bis die App offen ist.
/*@@REMIND@@*/
/*@@AHEAD@@*/
const RM = self.Remind, AH = self.Ahead;
const rmTell = async m => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(c => c.postMessage(m));
// Der Ausblick auf morgen (2.40): Wetter für beide Orte von jetzt, höchstens sechs Sekunden lang; ohne Netz gilt der letzte Stand aus der App
async function rmAhead(plan, now, last) {
  const x = RM.ahead(plan, now, last); if (!x) return null;
  const get = async p => {
    if (!p) return null;
    const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
    try { const r = await fetch(AH.url(p), { signal: c.signal }); return r.ok ? await r.json() : null; } catch (e) { return null; } finally { clearTimeout(t); }
  };
  const [home, office] = await Promise.all([get(plan.ahead.home), x.k === 'buero' ? get(plan.ahead.office) : null]);
  return AH.line(x, (home && AH.look(home, office, x)) || x.last, RM.iso(now));
}
async function rmPush() {
  const at = Date.now(); let list = null, test = false, plan = null, dev = null, now = new Date(at);
  try {
    plan = await RM.kv('plan'); dev = await RM.kv('dev'); const asked = await RM.kv('test'), last = await RM.kv('last');
    now = RM.local(now, dev && dev.body.tz); const slot = plan ? RM.key(plan, now) : '';
    test = !!asked && Math.abs(at - asked) < 120000;
    if (!test && slot && last && last.slot >= slot) return rmTimes(plan, dev, now); // schon gezeigt: eben verschoben, gelöscht oder doppelt zugestellt
    list = test ? [RM.hello(plan, now)] : plan ? RM.compose(plan, now, last && last.slot, await rmAhead(plan, now, last && last.slot).catch(() => null)) : null;
    if (test) await RM.kv('test', () => null);
    else await RM.kv('last', () => ({ at, slot }));
  } catch (e) { /* Speicher gesperrt: dann der allgemeine Hinweis */ }
  if (!list) list = [{ tag: 'rm', title: 'Erinnerung', body: 'Öffne Chris OS, dort steht, was ansteht.', url: '' }];
  if (!list.length) list = [RM.idle(plan, now)]; // nur ohne tägliche Erinnerung zu dieser Zeit: Chrome verlangt, dass jede Nachricht etwas zeigt
  // Dasselbe Medikament ist wieder dran: Die ältere Nachricht verschwindet, damit nie zwei Einnahmen nebeneinander stehen
  const again = list.flatMap(n => (n.meds || []).map(RM.medOf));
  if (again.length) (await self.registration.getNotifications()).forEach(o => { const m = (o.data || {}).meds; if (m && m.every(x => again.includes(RM.medOf(x)))) o.close(); });
  for (const n of list) await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, renotify: !n.quiet, silent: !!n.quiet, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', lang: 'de', data: { url: n.url, ids: n.ids || null, meds: n.meds || null, rem: n.rem || null }, actions: (n.act ? [{ action: 'done', title: n.act }] : []).concat(n.more ? [{ action: 'more', title: n.more }] : []) });
  await rmTell({ type: 'rm-push', test });
  if (!test) await rmTimes(plan, dev, now);
}
// Medikamente und Termine klingeln nur, solange sie anstehen: Nach jeder Nachricht bekommt der Server die Uhrzeiten bis zum
// nächsten Tag, wenn sie sich geändert haben. Ohne Netz holt das die nächste Nachricht oder die App nach
async function rmTimes(plan, dev, now) {
  if (!plan || !dev || !dev.body) return;
  const times = RM.times(plan, now); if (times.join() === (dev.body.times || []).join()) return;
  try {
    const r = await fetch('./api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ a: 'set' }, dev.body, { times })) });
    if (r.ok) await RM.kv('dev', d => d && d.body && d.body.e === dev.body.e ? Object.assign(d, { body: Object.assign(d.body, { times }) }) : undefined);
  } catch (e) { /* kein Netz */ }
}
async function rmDone(d) {
  const day = RM.iso(new Date());
  await RM.kv('inbox', L => (L || []).concat([d.rem ? { rem: d.rem, at: Date.now() } : d.meds ? { meds: d.meds, at: Date.now() } : { ids: d.ids, day }]));
  await RM.kv('plan', p => p ? (d.rem ? RM.tick(p, d.rem) : d.meds ? RM.take(p, d.meds) : RM.settle(p, d.ids, day)) : undefined);
  await rmTell({ type: 'rm-inbox' });
}
// d: worum es in der Nachricht geht. Die App liest es beim Öffnen und zeigt genau diese Zeile (2.36.1)
async function rmOpen(url, d) {
  if (d && (d.rem || d.meds)) await RM.kv('show', () => ({ rem: d.rem, meds: d.meds, at: Date.now() })).catch(() => {});
  const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(x => 'focus' in x);
  if (!c) return self.clients.openWindow('./' + (url || ''));
  if (url) c.postMessage({ type: 'rm-go', url });
  return c.focus();
}
self.addEventListener('push', e => e.waitUntil(rmPush()));
// Chrome hat die Adresse erneuert: mit demselben Schlüssel neu anmelden und dem Server Bescheid geben
self.addEventListener('pushsubscriptionchange', e => e.waitUntil((async () => {
  const d = await RM.kv('dev'); if (!d) return;
  const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: d.pub });
  await fetch('./api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ a: 'set', e: sub.endpoint, old: d.body.e }, { key: d.body.key, k: d.body.k, tz: d.body.tz, times: d.body.times })) });
})().catch(() => {})));
// Ein Tipp holt die App nach vorne: Pausenende aus dem Training (2.17) und Erinnerungen; „Eingenommen“ und „Erledigt“ haken ab, ohne sie zu öffnen
self.addEventListener('notificationclick', e => {
  const n = e.notification, d = n.data || {}; n.close();
  if (e.action === 'done' && (d.ids || d.meds || d.rem)) { e.waitUntil(rmDone(d)); return; }
  e.waitUntil(rmOpen(n.tag === 'chrisos-rest' ? '#/training/session' : d.url, d));
});
