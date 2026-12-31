/* Push reminders, server side (2.34). Knows only when to ring: the delivery address the browser made up for this device, the
   times, the time zone and the key pair the device signs with. The message is empty, the text stays on the device. Nothing is
   stored in a database: each time is one Vercel Schedule that carries the address. Pure logic with the services passed in,
   so tests/push_test.js runs it without a network. */
import { createHash, createPrivateKey, sign } from 'node:crypto';

export const NS = 'push', TOPIC = 'push';
export const LEAD = 15;        // minutes: Vercel starts a run up to 15 minutes late on the free plan, so it is asked for early
export const MAX_TIMES = 16, MAX_DEVICES = 4;
export const KEEP_DAYS = 120;  // an app that was not opened for this long stops ringing (it renews itself every 30 days)
const NEAR = 45000;            // wake up shortly before the time, then wait inside the function for the exact minute
const SUBJECT = 'https://chris-os-phi.vercel.app';
// Push services of the browsers; nothing else is ever called
const HOSTS = [/^([a-z0-9-]+\.)*googleapis\.com$/, /^([a-z0-9-]+\.)*google\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/];

const hash = s => createHash('sha256').update(String(s)).digest('hex').slice(0, 16);
const b64u = b => Buffer.from(b).toString('base64url');
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const no = (err, status = 400) => reply({ ok: false, err }, status);
export const validTime = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
const mins = t => (+t.slice(0, 2)) * 60 + (+t.slice(3, 5));
export function cronFor(t) { const m = (mins(t) - LEAD + 1440) % 1440; return (m % 60) + ' ' + Math.floor(m / 60) + ' * * *'; }

export function validEndpoint(e) {
  if (typeof e !== 'string' || e.length > 1500) return false;
  try { const u = new URL(e); return u.protocol === 'https:' && !u.port && !u.username && HOSTS.some(r => r.test(u.hostname)); } catch { return false; }
}
// Seconds until a time comes round next, by the clock of its time zone
const until = (t, tz, ms) => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(ms).forEach(x => { p[x.type] = +x.value; }); return (mins(t) * 60 - p.hour * 3600 - p.minute * 60 - p.second + 86400) % 86400; };
const validKey = k => !!k && ['x', 'y', 'd'].every(f => typeof k[f] === 'string' && /^[\w-]{43}$/.test(k[f]));
const validTz = tz => { try { new Intl.DateTimeFormat('de', { timeZone: tz }); return typeof tz === 'string' && tz.length < 64; } catch { return false; } };

// ---------- Ringing: an empty push, signed with the key pair of the device (VAPID, RFC 8292) ----------
export function vapid(endpoint, k, now) {
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 6 * 3600, sub: SUBJECT }));
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: k.x, y: k.y, d: k.d }, format: 'jwk' });
  const sig = sign('sha256', Buffer.from(head + '.' + body), { key, dsaEncoding: 'ieee-p1363' });
  const pub = Buffer.concat([Buffer.from([4]), Buffer.from(k.x, 'base64url'), Buffer.from(k.y, 'base64url')]);
  return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + b64u(pub);
}
// How long the push service keeps it for a phone that is switched off: until midnight, at most six hours
export const ttlOf = t => t ? Math.min(6 * 3600, (1440 - mins(t)) * 60) : 60;
export async function ring(p, { fetch, now }) {
  const r = await fetch(p.e, { method: 'POST', headers: { TTL: String(ttlOf(p.t)), Urgency: 'high', Topic: 'rm' + (p.t || 'test').replace(':', ''), Authorization: vapid(p.e, p.k, now()) } });
  return r.status;
}

// ---------- /api/push: a device registers its times, asks for a test or signs off ----------
async function names(sched) {
  const out = []; let cursor;
  do { const page = await sched.list({ namespace: NS, limit: 100, cursor }); out.push(...page.data.map(x => x.name)); cursor = page.cursor || undefined; } while (cursor && out.length < 500);
  return out;
}
const drop = async (sched, L) => { for (const name of L) { try { await sched.delete({ name, namespace: NS }); } catch (e) { if (e.code !== 'not_found') throw e; } } };

export async function api(request, { sched, send, fetch, now, log }) {
  if (request.method === 'GET') { // for maintenance: how much is registered goes to the log, which only the owner of the project can read
    try { const all = await names(sched); log('stand', all.length, 'Zeiten', new Set(all.map(n => n.split('.').slice(0, 2).join('.'))).size, 'Geräte'); } catch (e) { log('fehler', e && (e.code || e.message)); }
    return reply({ ok: true });
  }
  if (request.method !== 'POST') return no('methode', 405);
  const origin = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try { if (!origin || new URL(origin).host !== host) return no('herkunft', 403); } catch { return no('herkunft', 403); }
  let b;
  try { const text = await request.text(); if (text.length > 6000) return no('zu gross', 413); b = JSON.parse(text); } catch { return no('format'); }
  if (!b || typeof b.key !== 'string' || !/^[\w-]{20,100}$/.test(b.key) || !validEndpoint(b.e)) return no('angaben');
  // Names are owner.device.number. Whoever registers first owns the reminders; every other device needs the same key,
  // which travels in the backup. So nobody who finds the address can use up the quota.
  const owner = hash(b.key), dev = hash(b.e), pre = owner + '.' + dev + '.';
  try {
    const all = await names(sched);
    if (all.some(n => !n.startsWith(owner + '.'))) return no('belegt', 403);
    const mine = all.filter(n => n.startsWith(pre));
    if (b.a === 'off') { await drop(sched, mine); log('aus', mine.length); return reply({ ok: true, n: 0 }); }
    if (!validKey(b.k)) return no('angaben');
    if (b.a === 'test') {
      if (!mine.length) return no('unbekannt', 409);
      const status = await ring({ e: b.e, k: b.k }, { fetch, now });
      log('test', status);
      return status >= 200 && status < 300 ? reply({ ok: true }) : no('zustellung ' + status, 502);
    }
    if (b.a !== 'set') return no('angaben');
    const T = Array.isArray(b.times) ? [...new Set(b.times)].sort() : null;
    if (!T || T.length > MAX_TIMES || !T.every(validTime) || !validTz(b.tz)) return no('angaben');
    // The address of this device changed (new installation, new permission): the old one goes
    const old = validEndpoint(b.old) && b.old !== b.e ? owner + '.' + hash(b.old) + '.' : null;
    const others = new Set(all.filter(n => !n.startsWith(pre) && !(old && n.startsWith(old))).map(n => n.split('.')[1]));
    if (others.size >= MAX_DEVICES) return no('voll', 409);
    for (let i = 0; i < T.length; i++) {
      const name = pre + i, s = { name, namespace: NS, expression: { type: 'cron', cron: cronFor(T[i]) }, timezone: b.tz, payload: { e: b.e, k: { x: b.k.x, y: b.k.y, d: b.k.d }, t: T[i], at: now() } };
      if (mine.includes(name)) await sched.update(s);
      else try { await sched.create({ ...s, target: { topic: TOPIC } }); } catch (e) { if (e.code !== 'schedule_already_exists') throw e; await sched.update(s); }
      // Due within the next quarter of an hour: today's start of the schedule is over, so this one goes straight into the queue
      const ms = now(), sec = until(T[i], b.tz, ms), due = ms - ms % 1000 + sec * 1000;
      if (sec > 0 && sec <= LEAD * 60 + 60) await send(TOPIC, { name, namespace: NS, scheduledAt: new Date(due - LEAD * 60000).toISOString(), payload: s.payload }, { delaySeconds: Math.max(0, Math.round(sec - NEAR / 2000)), idempotencyKey: pre + T[i] + '.' + Math.round(due / 60000) });
    }
    await drop(sched, mine.filter(n => +n.slice(pre.length) >= T.length).concat(old ? all.filter(n => n.startsWith(old)) : []));
    log('an', T.length);
    return reply({ ok: true, n: T.length });
  } catch (e) {
    log('fehler', e && (e.code || e.message));
    return no('server' + (e && e.code ? ' ' + e.code : ''), 502);
  }
}

// ---------- Queue consumer: called by Vercel when a time comes near ----------
export class Early extends Error { constructor(seconds) { super('zu früh'); this.seconds = seconds; } }
export async function deliver(msg, { sched, fetch, now, sleep, log }) {
  const p = (msg && msg.payload) || {}, pre = String((msg && msg.name) || '').split('.').slice(0, 2).join('.') + '.';
  if (!validEndpoint(p.e) || !validKey(p.k)) { log('leer'); return 'leer'; }
  const gone = async () => drop(sched, (await names(sched)).filter(n => n.startsWith(pre)));
  if (now() - (p.at || 0) > KEEP_DAYS * 864e5) { await gone(); log('lange nicht geöffnet'); return 'alt'; }
  const wait = Date.parse(msg.scheduledAt) + LEAD * 60000 - now();
  if (wait > NEAR) throw new Early(Math.max(1, Math.round((wait - NEAR / 2) / 1000)));
  if (wait > 0) await sleep(wait);
  const status = await ring(p, { fetch, now });
  log('erinnerung', p.t, status, Math.round((now() - Date.parse(msg.scheduledAt)) / 1000 - LEAD * 60) + ' s');
  if (status === 404 || status === 410) { await gone(); return 'weg'; } // app removed or permission withdrawn
  if (status === 429 || status >= 500) throw new Error('Zustellung ' + status);
  return status >= 200 && status < 300 ? 'ok' : 'abgelehnt';
}
// Come back shortly before the time; a push service that is down is asked again every minute, six times
export const retry = (error, meta) => error instanceof Early ? { afterSeconds: error.seconds } : meta.deliveryCount > 8 ? { acknowledge: true } : { afterSeconds: 60 };
