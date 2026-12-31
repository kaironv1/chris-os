/* Reminders as push messages (2.34). The server only knows when to ring: the times and the delivery address of the device.
   Its message is empty; what it says is put together here, on the device, from the plan the app leaves in IndexedDB.
   Used by the app and by the service worker (embedded there at build time). Pure logic, also runs in Node. */
(function (root) {
  'use strict';
  const MAX = 6;    // reminders with a text; each time is one schedule on the server
  const EARLY = 3;  // minutes: a push that rings a little early still belongs to its time
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const valid = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
  const mins = t => (+t.slice(0, 2)) * 60 + (+t.slice(3, 5));
  const show = t => String(+t.slice(0, 2)) + t.slice(2);

  // Suggestion for a device without reminders; nothing rings before it is switched on there
  const suggestion = () => ({ list: [{ id: 'morgens', t: '06:00', text: 'Vitamin D und Kreatin' }, { id: 'abends', t: '21:00', text: 'Magnesium' }], care: { on: true, t: '06:00' } });
  function ensure(st) {
    const r = st.remind = st.remind || suggestion();
    r.list = (Array.isArray(r.list) ? r.list : []).filter(x => x && x.id && valid(x.t) && String(x.text || '').trim()).slice(0, MAX);
    r.care = r.care || { on: true, t: '06:00' };
    if (!valid(r.care.t)) r.care.t = '06:00';
    return r;
  }
  // All times something can ring at, in order. The care hint rides along with a daily reminder: a push must show
  // something, and on days without care there would be nothing to show.
  const times = r => [...new Set(((r && r.list) || []).map(x => x.t).concat(r && r.care && r.care.on ? [r.care.t] : []))].filter(valid).sort();

  // Care: tasks as { id, n: name, d: due from, e: every n days, w: on weekends }
  const weekend = d => { while (parse(d).getDay() !== 6 && parse(d).getDay() !== 0) d = addDays(d, 1); return d; };
  const nextDue = (x, done) => x.w ? weekend(addDays(done, x.e - 1)) : addDays(done, x.e);
  const plan = (r, tasks) => ({ v: 1, list: r.list.map(x => ({ id: x.id, t: x.t, text: x.text })), care: { on: !!r.care.on, t: r.care.t, tasks: (tasks || []).filter(x => x.d) } });
  const due = (p, day) => p && p.care && p.care.on ? (p.care.tasks || []).filter(x => x.d <= day).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0) : [];
  // Ticked off on the notification: the rhythm starts anew from that day, as in the app
  function settle(p, ids, day) { ((p && p.care && p.care.tasks) || []).forEach(x => { if (ids.includes(x.id)) x.d = nextDue(x, day); }); return p; }

  function names(L) {
    const a = L.map(x => x.n);
    if (a.length === 1) return a[0];
    if (a.length <= 3) return a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];
    return a.slice(0, 3).join(', ') + ' und ' + (a.length - 3) + (a.length === 4 ? ' weiteres' : ' weitere');
  }
  // The time a push stands for: the latest one that has begun; shortly after midnight still the last one of yesterday
  function slot(p, now) {
    const T = times(p); if (!T.length) return null;
    const m = now.getHours() * 60 + now.getMinutes() + EARLY, t = T.filter(x => mins(x) <= m).pop();
    return t ? { t, day: iso(now) } : { t: T[T.length - 1], day: addDays(iso(now), -1) };
  }
  // Each time rings once. A reminder moved or deleted minutes before may still ring at its old time, a message may come twice:
  // then its slot has been shown already and there is nothing to say.
  const key = (p, now) => { const s = slot(p, now); return s ? s.day + ' ' + s.t : ''; };
  // The clock of the time zone the times were registered in; on a journey the phone may already be in another one
  const local = (d, tz) => { try { return tz ? new Date(d.toLocaleString('en-US', { timeZone: tz })) : d; } catch (e) { return d; } };
  // What to show for a push: [{ tag, title, body, url, ids, act }]
  function compose(p, now) {
    const s = slot(p, now); if (!s) return [];
    const out = [];
    if (p.care && p.care.on && p.care.t === s.t) {
      const L = due(p, s.day);
      if (L.length) {
        const late = L.length === 1 ? diff(L[0].d, s.day) : 0;
        out.push({ tag: 'rm-care', title: 'Heute pflegen', body: names(L) + (late > 0 ? ', seit ' + (late === 1 ? 'gestern' : late + ' Tagen') + ' fällig' : ''), url: '#/pflege', ids: L.map(x => x.id), act: L.length === 1 ? 'Erledigt' : 'Alles erledigt' });
      }
    }
    ((p && p.list) || []).filter(x => x.t === s.t).forEach(x => out.push({ tag: 'rm-' + x.id, title: x.text, body: '', url: '' }));
    return out;
  }
  // The next one that has something to say: { t, day, text }; care alone may be weeks away
  function next(p, now) {
    const T = times(p), today = iso(now), m = now.getHours() * 60 + now.getMinutes();
    for (let i = 0; i <= 120 && T.length; i++) {
      const day = addDays(today, i);
      for (const t of T) {
        if (!i && mins(t) <= m) continue;
        const a = ((p && p.list) || []).filter(x => x.t === t).map(x => x.text);
        if (p.care && p.care.on && p.care.t === t && due(p, day).length) a.push('Pflege');
        if (a.length) return { t, day, text: a.join(', ') };
      }
    }
    return null;
  }
  const when = (x, now) => { const n = diff(iso(now), x.day); return (n === 0 ? 'heute' : n === 1 ? 'morgen' : 'am ' + parse(x.day).getDate() + '.' + (parse(x.day).getMonth() + 1) + '.') + ' um ' + show(x.t); };
  function hello(p, now) {
    const x = p ? next(p, now) : null;
    return { tag: 'rm-test', title: 'Erinnerungen kommen an', body: x ? 'Die nächste kommt ' + when(x, now) + ': ' + x.text + '.' : '', url: '' };
  }

  // Small store shared by app and service worker (IndexedDB chrisos-push): plan, inbox, last (what rang), test, dev. fn gets the value
  // and returns the new one (undefined: leave it, null: delete), all in one transaction.
  const open = () => new Promise((res, rej) => { const r = indexedDB.open('chrisos-push', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function kv(key, fn) {
    const db = await open();
    try {
      return await new Promise((res, rej) => {
        const t = db.transaction('kv', fn ? 'readwrite' : 'readonly'), st = t.objectStore('kv'), q = st.get(key); let out;
        q.onsuccess = () => { out = q.result; if (fn) { const v = fn(out); if (v === null) st.delete(key); else if (v !== undefined) { st.put(v, key); out = v; } } };
        t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error);
      });
    } finally { db.close(); }
  }

  const api = { kv, iso, MAX, EARLY, valid, mins, show, suggestion, ensure, times, nextDue, plan, due, settle, slot, key, local, compose, next, when, hello };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Remind = api;
})(typeof window !== 'undefined' ? window : globalThis);
