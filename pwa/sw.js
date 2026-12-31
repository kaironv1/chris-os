/* Chris OS, Service Worker: hält die App offline bereit. Persönliche Daten liegen nie im Cache, nur der App-Code. */
const VERSION = '@@VERSION@@';
const CACHE = 'chrisos-' + VERSION;
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/icon.svg', './icons/favicon-32.png', './icons/badge-96.png'];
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
// ---------- Erinnerungen als Push (2.34) ----------
// Die Nachricht vom Server ist leer. Was sie sagt, setzt remind.js hier auf dem Gerät aus dem Plan zusammen, den die App in
// IndexedDB ablegt (chrisos-push: plan, inbox, last, test, dev). Abgehaktes wartet in „inbox“, bis die App offen ist.
/*@@REMIND@@*/
const RM = self.Remind;
const rmTell = async m => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).forEach(c => c.postMessage(m));
async function rmPush() {
  const at = Date.now(); let list = null, test = false;
  try {
    const plan = await RM.kv('plan'), asked = await RM.kv('test'), dev = await RM.kv('dev'), last = await RM.kv('last');
    const now = RM.local(new Date(at), dev && dev.body.tz), slot = plan ? RM.key(plan, now) : '';
    test = !!asked && Math.abs(at - asked) < 120000;
    if (!test && slot && last && last.slot === slot) return; // schon gezeigt: eben verschoben, gelöscht oder doppelt zugestellt
    list = test ? [RM.hello(plan, now)] : plan ? RM.compose(plan, now) : null;
    if (test) await RM.kv('test', () => null);
    else await RM.kv('last', () => ({ at, slot }));
  } catch (e) { /* Speicher gesperrt: dann der allgemeine Hinweis */ }
  if (!list) list = [{ tag: 'rm', title: 'Erinnerung', body: 'Öffne Chris OS, dort steht, was ansteht.', url: '' }];
  if (!list.length) list = [{ tag: 'rm-care', title: 'Heute ist nichts zu pflegen', body: '', url: '', quiet: true }]; // nur ohne tägliche Erinnerung zu dieser Zeit: Chrome verlangt, dass jede Nachricht etwas zeigt
  for (const n of list) await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, renotify: !n.quiet, silent: !!n.quiet, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', lang: 'de', data: { url: n.url, ids: n.ids || null }, actions: n.act ? [{ action: 'done', title: n.act }] : [] });
  await rmTell({ type: 'rm-push', test });
}
async function rmDone(ids) {
  const day = RM.iso(new Date());
  await RM.kv('inbox', L => (L || []).concat([{ ids, day }]));
  await RM.kv('plan', p => p ? RM.settle(p, ids, day) : undefined);
  await rmTell({ type: 'rm-inbox' });
}
async function rmOpen(url) {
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
// Ein Tipp holt die App nach vorne: Pausenende aus dem Training (2.17) und Erinnerungen; „Erledigt“ hakt ab, ohne sie zu öffnen
self.addEventListener('notificationclick', e => {
  const n = e.notification, d = n.data || {}; n.close();
  if (e.action === 'done' && d.ids) { e.waitUntil(rmDone(d.ids)); return; }
  e.waitUntil(rmOpen(n.tag === 'chrisos-rest' ? '#/training/session' : d.url));
});
