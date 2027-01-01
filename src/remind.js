/* Reminders as push messages (2.34, medicines and appointments since 2.35, tomorrow as the second line of the evening since 2.40). The server only knows when to ring: the times and
   the delivery address of the device. Its message is empty; what it says is put together here, on the device, from the plan the
   app leaves in IndexedDB. Used by the app and by the service worker (embedded there at build time). Pure logic, also in Node. */
(function (root) {
  'use strict';
  const MAX = 6;    // reminders with a text; each time is one schedule on the server
  const EARLY = 3;  // minutes: a push that rings a little early still belongs to its time
  const LATE = 360; // minutes: a push waits at most six hours for a phone that is switched off (ttlOf on the server)
  const EVENING = '20:00'; // the evening before an appointment, when no daily reminder comes after 17:00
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
    r.meds = r.meds || { on: true }; r.appt = r.appt || { on: true }; r.ahead = r.ahead || { on: true };
    r.names = r.names !== false; // names of medicines and doctors on the lock screen
    r.done = r.done && typeof r.done === 'object' ? r.done : {}; // daily ones ticked off: { day: { id: when, 0 = left out } }
    return r;
  }
  // What the button on a daily reminder says (2.36.1): supplements are taken, everything else is done
  const TAKE = /vitamin|[ck]reatin|magnesium|\bzink\b|\beisen\b|\bselen\b|\bjod\b|omega|[ck]al[cz]ium|folsäure|probioti|protein|eiweiß|kapsel|tablette|pille|tropfen|pulver|medikament|nehmen|\b(b12|d3|k2|q10)\b/i;
  const verb = text => TAKE.test(text) ? 'Eingenommen' : 'Erledigt';
  // Appointments ride along with the last daily reminder of the evening before
  const apptTime = r => ((r && r.list) || []).map(x => x.t).filter(t => valid(t) && t >= '17:00').sort().pop() || EVENING;
  // Tomorrow never rings by itself: it needs a daily reminder after 17:00
  const dusk = r => ((r && r.list) || []).map(x => x.t).filter(t => valid(t) && t >= '17:00').sort().pop() || '';
  const daily = r => ((r && r.list) || []).map(x => x.t).concat(r && r.care && r.care.on ? [r.care.t] : []);
  const uniq = L => [...new Set(L)].filter(valid).sort();
  // Medicines of the plan: { id, n: name, T: times, a: from, b: to }, appointments: { id, d: day, h: time, n: which doctor, w: name }
  const active = (m, day) => m.a <= day && (!m.b || m.b >= day);
  const meds = p => (p && p.meds && p.meds.on && p.meds.L) || [];
  const appts = (p, day) => p && p.appt && p.appt.on ? (p.appt.L || []).filter(a => a.d === addDays(day, 1)).sort((a, b) => a.h < b.h ? -1 : 1) : [];
  const medsAt = (p, day, t) => meds(p).filter(m => active(m, day) && m.T.includes(t));
  // All times with something to say on a day. The care hint rides along with a daily reminder: a push must show something, and on
  // days without care there would be nothing to show
  const timesOn = (p, day) => uniq(daily(p).concat(...meds(p).filter(m => active(m, day)).map(m => m.T), appts(p, day).length ? [p.appt.t] : []));
  // What the server should ring from now on: the daily ones, and the others while they have something to say when they come round
  // next. Worked out anew with every push and whenever the app is open, so a course of tablets starts and ends by itself
  function times(p, now) {
    if (!now) return uniq(daily(p));
    const day = iso(now), m = now.getHours() * 60 + now.getMinutes(), on = d => timesOn(p, d);
    return uniq(daily(p).concat(on(day).filter(t => mins(t) > m), on(addDays(day, 1)).filter(t => mins(t) <= m)));
  }

  // Care: tasks as { id, n: name, d: due from, e: every n days, w: on weekends }
  const weekend = d => { while (parse(d).getDay() !== 6 && parse(d).getDay() !== 0) d = addDays(d, 1); return d; };
  const nextDue = (x, done) => x.w ? weekend(addDays(done, x.e - 1)) : addDays(done, x.e);
  // next: { home, office, days } for the page „Morgen“ in words (ahead.js)
  const plan = (r, tasks, ms, as, done, ticks, next) => ({ v: 2, ahead: next && r.ahead && r.ahead.on && dusk(r) ? Object.assign({ t: dusk(r) }, next) : null, ticks: ticks || [], list: r.list.map(x => ({ id: x.id, t: x.t, text: x.text })), care: { on: !!r.care.on, t: r.care.t, tasks: (tasks || []).filter(x => x.d) },
    names: r.names !== false, meds: { on: !!(r.meds && r.meds.on), L: ms || [], done: done || [] }, appt: { on: !!(r.appt && r.appt.on), t: apptTime(r), L: as || [] } });
  const due = (p, day) => p && p.care && p.care.on ? (p.care.tasks || []).filter(x => x.d <= day).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0) : [];
  // Ticked off on the notification: the rhythm starts anew from that day, as in the app
  function settle(p, ids, day) { ((p && p.care && p.care.tasks) || []).forEach(x => { if (ids.includes(x.id)) x.d = nextDue(x, day); }); return p; }

  // One dose is "day id time"; taken ones are listed in the plan
  const dose = (day, m, t) => day + ' ' + m.id + ' ' + t;
  const open1 = (p, day, t) => medsAt(p, day, t).filter(m => !(p.meds.done || []).includes(dose(day, m, t)));
  const medOf = x => x.slice(11, -6);
  function take(p, doses) { if (p && p.meds) p.meds.done = [...new Set((p.meds.done || []).concat(doses))]; return p; }
  // A daily reminder ticked off is "day id"
  const ticked = (p, day, x) => ((p && p.ticks) || []).includes(day + ' ' + x.id);
  const listAt = (p, t) => ((p && p.list) || []).filter(x => x.t === t);
  function tick(p, keys) { if (p) p.ticks = [...new Set((p.ticks || []).concat(keys))]; return p; }

  function names(L) {
    const a = L.map(x => x.n);
    if (a.length === 1) return a[0];
    if (a.length <= 3) return a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];
    return a.slice(0, 3).join(', ') + ' und ' + (a.length - 3) + (a.length === 4 ? ' weiteres' : ' weitere');
  }
  // The time a push stands for: the latest one that has begun; shortly after midnight still the last one of yesterday
  function slot(p, now) {
    const day = iso(now), m = now.getHours() * 60 + now.getMinutes() + EARLY, t = timesOn(p, day).filter(x => mins(x) <= m).pop();
    if (t) return { t, day };
    const y = addDays(day, -1), T = timesOn(p, y); return T.length ? { t: T[T.length - 1], day: y } : null;
  }
  // Each time rings once. A reminder moved or deleted minutes before may still ring at its old time, a message may come twice:
  // then its slot has been shown already and there is nothing to say.
  const key = (p, now) => { const s = slot(p, now); return s ? s.day + ' ' + s.t : ''; };
  // Everything since the one shown last: two times close together, or a phone that was switched off for a while
  function slots(p, now, last) {
    const s = slot(p, now); if (!s) return [];
    const k = s.day + ' ' + s.t; if (!last) return [s]; if (k <= last) return [];
    const m = now.getHours() * 60 + now.getMinutes();
    return timesOn(p, s.day).filter(t => t <= s.t && s.day + ' ' + t > last && (t === s.t || (s.day === iso(now) && m - mins(t) <= LATE))).map(t => ({ t, day: s.day }));
  }
  // A time put in after its hour has passed counts as said for today
  function fresh(old, p, now) {
    const day = iso(now), m = now.getHours() * 60 + now.getMinutes(), was = old ? timesOn(old, day) : [], L = timesOn(p, day).filter(t => mins(t) <= m && !was.includes(t));
    return old && L.length ? day + ' ' + L.pop() : '';
  }
  // The day a push of the evening looks ahead to, or null: not asked for, everything is ready, or the app has not been open for days
  function ahead(p, now, last) {
    const s = p && p.ahead ? slots(p, now, last).filter(y => y.t === p.ahead.t).pop() : null, d = s ? addDays(s.day, 1) : '';
    return d ? (p.ahead.days || []).find(x => x.d === d && !x.ready && !x.away) || null : null;
  }
  // The clock of the time zone the times were registered in; on a journey the phone may already be in another one
  const local = (d, tz) => { try { return tz ? new Date(d.toLocaleString('en-US', { timeZone: tz })) : d; } catch (e) { return d; } };
  // What to show for a push: [{ tag, title, body, url, act, ids: care, meds: doses, rem: daily ones }]. Never a dose in words, never more
  // than a name. A tap on the message leads to its row, the button ticks it off without opening the app. tomorrow: { h, b }, the line for the
  // last reminder of the evening, it leads to the page „Morgen“, where the reminder itself stands on top
  function compose(p, now, last, tomorrow) {
    const out = [], S = slots(p, now, last), full = p && p.names !== false;
    S.forEach((s, i) => {
      if (p.care && p.care.on && p.care.t === s.t) {
        const L = due(p, s.day);
        if (L.length) {
          const late = L.length === 1 ? diff(L[0].d, s.day) : 0;
          out.push({ tag: 'rm-care', title: 'Heute pflegen', body: names(L) + (late > 0 ? ', seit ' + (late === 1 ? 'gestern' : late + ' Tagen') + ' fällig' : ''), url: '#/koerper/pflege', ids: L.map(x => x.id), act: L.length === 1 ? 'Erledigt' : 'Alles erledigt' });
        }
      }
      // A medicine whose next dose has begun as well is named once, with the later one
      const M = open1(p, s.day, s.t).filter(m => !S.slice(i + 1).some(n => m.T.includes(n.t)));
      if (M.length) out.push({ tag: 'rm-med-' + s.t.replace(':', ''), title: full ? names(M) : M.length === 1 ? 'Medikament' : M.length + ' Medikamente', body: (full ? (M.length === 1 ? 'Medikament, ' : 'Medikamente, ') : '') + show(s.t) + ' Uhr', url: '#/heute', meds: M.map(m => dose(s.day, m, s.t)), act: M.length === 1 ? 'Eingenommen' : 'Alle eingenommen' });
      if (p.appt && p.appt.on && p.appt.t === s.t) appts(p, s.day).forEach(a => out.push({ tag: 'rm-appt-' + a.id, title: 'Morgen' + (a.h ? ' um ' + show(a.h) + ' Uhr' : '') + ': ' + (full ? a.n : 'Arzttermin'), body: full ? a.w || '' : '', url: '#/koerper/arzt' }));
      const line = tomorrow && p.ahead && p.ahead.t === s.t ? tomorrow.h + (tomorrow.b ? ': ' + tomorrow.b : '') : '', R = listAt(p, s.t).filter(x => !ticked(p, s.day, x));
      R.forEach((x, k) => out.push(Object.assign({ tag: 'rm-' + x.id, title: x.text, body: k ? '' : line, url: k || !line ? '#/heute' : '#/heute/morgen', rem: [s.day + ' ' + x.id], act: verb(x.text) }, k || !line ? {} : { more: 'Morgen ansehen' })));
      // Ticked off before it rang: tomorrow comes alone and without a sound
      if (line && !R.length) out.push({ tag: 'rm-ahead', title: tomorrow.h, body: tomorrow.b, url: '#/heute/morgen', quiet: true });
    });
    return out;
  }
  // Nothing to say after all: Chrome wants every push to show something, so this one comes without a sound
  function idle(p, now) {
    const s = slot(p, now), M = s ? medsAt(p, s.day, s.t) : [], L = s ? listAt(p, s.t) : [], a = L.map(x => ({ n: x.text })).concat(p && p.names !== false ? M : []);
    return M.length || L.length ? { tag: M.length ? 'rm-med-' + s.t.replace(':', '') : 'rm-' + L[0].id, title: 'Schon abgehakt', body: a.length ? names(a) + ', ' + show(s.t) + ' Uhr' : '', url: '', quiet: true } : { tag: 'rm-care', title: 'Heute ist nichts zu pflegen', body: '', url: '', quiet: true };
  }
  // The next one that has something to say: { t, day, text }; care alone may be weeks away
  function next(p, now) {
    const today = iso(now), m = now.getHours() * 60 + now.getMinutes(), full = p && p.names !== false;
    for (let i = 0; i <= 120; i++) {
      const day = addDays(today, i);
      for (const t of timesOn(p, day)) {
        if (!i && mins(t) <= m) continue;
        const M = open1(p, day, t), a = listAt(p, t).filter(x => !ticked(p, day, x)).map(x => x.text);
        if (M.length) a.push(full ? names(M) : 'Medikament');
        if (p.appt && p.appt.t === t && appts(p, day).length) a.push('Arzttermin');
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

  // Small store shared by app and service worker (IndexedDB chrisos-push): plan, inbox, last (what rang), show (which message was
  // tapped), test, dev. fn gets the value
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

  const api = { kv, iso, dusk, ahead, MAX, EARLY, valid, mins, show, suggestion, ensure, apptTime, times, timesOn, nextDue, plan, due, settle, take, medOf, slot, key, slots, fresh, local, compose, idle, next, when, hello, verb, tick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Remind = api;
})(typeof window !== 'undefined' ? window : globalThis);
