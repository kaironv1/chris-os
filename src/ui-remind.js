  // ---------- Reminders as push messages (2.34, medicines and appointments since 2.35) – inserted into app.js at build time ----------
  // Switching on: permission, a key pair made on this device, the delivery address from the browser's push service, the
  // times to the server (/api/push), then a test message as proof. What it is about stays in IndexedDB for the service worker.
  // localStorage chrisos.push (not in the backup): { on, key, jwk, ep, tz, at }; S.remind (in the backup): list, care, meds, appt, names, key.
  const RM = window.Remind, RM_KEY = 'chrisos.push', RM_RENEW = 30 * 864e5;
  const rm = { busy: '', err: '', timer: null, sent: '', checked: false, wait: null, last: null };
  IC.bell = '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.7a2.2 2.2 0 0 0 4 0"/>';
  const rmCan = () => WEB && 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';
  function rmDev() { try { return JSON.parse(localStorage.getItem(RM_KEY) || 'null') || {}; } catch (e) { return {}; } }
  function rmPut(v) { try { if (v) localStorage.setItem(RM_KEY, JSON.stringify(v)); else localStorage.removeItem(RM_KEY); } catch (e) { /* storage full */ } }
  const rmTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
  const rmB64 = b => btoa(String.fromCharCode.apply(null, Array.from(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rmRaw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  // What the service worker needs to know: care, medicines from yesterday on, coming appointments, doses taken around today
  function rmPlan() {
    const t = E.today(), D = [E.addDays(t, -1), t, E.addDays(t, 1)];
    return RM.plan(S.remind, S.grooming.tasks.filter(x => (x.slot === 'rhythmus' || x.slot === 'vorsorge') && !x.off).map(x => ({ id: x.id, n: x.name, d: E.due(S, x, t).date, e: x.every, w: !!x.weekend })),
      S.health.meds.filter(m => !m.stopped && (!m.end || m.end >= D[0])).map(m => ({ id: m.id, n: m.name, T: m.times.slice(), a: m.start, b: m.end || '' })),
      S.health.appts.filter(a => !a.done && a.date >= t).map(a => { const x = docById(a.doc) || {}; return { id: a.id, d: a.date, h: a.time || '', n: x.title || 'Arzttermin', w: x.name || '' }; }),
      D.flatMap(d => medsDue(d).filter(x => x.done).map(x => d + ' ' + x.m.id + ' ' + x.t)), D.flatMap(d => Object.keys(S.remind.done[d] || {}).map(id => d + ' ' + id)), S.remind.ahead.on ? aheadNext() : null);
  }
  // Daily reminders ticked off (2.36.1): when, or 0 for left out; kept for five weeks
  function remSet(d, id, v) {
    const D = S.remind.done, x = D[d] = D[d] || {}, old = E.addDays(E.today(), -35);
    if (v == null) delete x[id]; else x[id] = v;
    Object.keys(D).forEach(k => { if (k < old) delete D[k]; });
  }
  // The ones to tick off, from their hour until the end of the day; late ones of yesterday stay until four in the morning
  function remDue(d) {
    if (!rmOnHere()) return [];
    const now = new Date(), m = now.getHours() * 60 + now.getMinutes() + RM.EARLY, y = E.addDays(d, -1), L = S.remind.list.slice().sort((a, b) => a.t < b.t ? -1 : 1), todo = day => x => !(x.id in (S.remind.done[day] || {}));
    return (now.getHours() < 4 ? L.filter(x => x.t >= '18:00').filter(todo(y)).map(x => ({ x, d: y })) : []).concat(L.filter(x => RM.mins(x.t) <= m).filter(todo(d)).map(x => ({ x, d })));
  }
  const rmTimesNow = () => RM.times(rmPlan(), new Date());
  async function rmCall(body) {
    let r, j = {};
    try { r = await fetch('./api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { throw new Error('netz'); }
    try { j = await r.json(); } catch (e) { /* no JSON */ }
    if (!r.ok || !j.ok) throw new Error(j.err || 'http ' + r.status);
    return j;
  }
  async function rmWorker() {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(res => setTimeout(res, 10000, null))]);
    if (!reg) throw new Error('sw');
    return reg;
  }
  // Address and times to the server. The key of the owner travels in the backup, so a second device can join in
  async function rmRegister() {
    const dev = rmDev(), reg = await rmWorker();
    dev.key = dev.key || S.remind.key || rmB64(crypto.getRandomValues(new Uint8Array(24)));
    if (S.remind.key !== dev.key) { S.remind.key = dev.key; save(true); }
    if (!dev.jwk) { const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), j = await crypto.subtle.exportKey('jwk', kp.privateKey); dev.jwk = { x: j.x, y: j.y, d: j.d }; }
    const pub = Uint8Array.from([4, ...rmRaw(dev.jwk.x), ...rmRaw(dev.jwk.y)]);
    let sub = await reg.pushManager.getSubscription();
    const has = sub && sub.options && sub.options.applicationServerKey ? rmB64(new Uint8Array(sub.options.applicationServerKey)) : '';
    if (sub && has !== rmB64(pub)) { await sub.unsubscribe(); sub = null; }
    if (!sub) { try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pub }); } catch (e) { throw new Error(e && e.name === 'NotAllowedError' ? 'perm' : 'adresse'); } }
    const body = { key: dev.key, k: dev.jwk, e: sub.endpoint, tz: rmTz(), times: rmTimesNow() };
    await rmCall(Object.assign({ a: 'set' }, body, dev.ep && dev.ep !== body.e ? { old: dev.ep } : {}));
    Object.assign(dev, { ep: body.e, tz: body.tz, at: Date.now() }); delete dev.times;
    rmPut(dev); await RM.kv('dev', () => ({ pub, body }));
  }
  async function rmStore() {
    const js = JSON.stringify(rmPlan()); if (js === rm.sent) return; let late = '';
    await RM.kv('plan', old => { const p = JSON.parse(js); late = RM.fresh(old, p, new Date()); return p; });
    if (late) await RM.kv('last', v => !v || v.slot < late ? { at: v ? v.at : 0, slot: late } : undefined); // put in after its hour: not said again today
    rm.sent = js;
  }
  // Ticked off in the app: its message on the phone goes, too
  async function rmTidy() {
    const reg = await navigator.serviceWorker.getRegistration(), t = E.today(), p = rmPlan(), done = p.meds.done;
    (reg ? await reg.getNotifications() : []).forEach(n => { const d = n.data || {}; if (d.rem ? d.rem.every(x => p.ticks.includes(x)) : d.meds ? d.meds.every(x => done.includes(x)) : d.ids && d.ids.every(id => (S.grooming.last[id] || '') >= t)) n.close(); });
  }
  // A message to this device right now; true once the service worker has shown it
  async function rmTest() {
    const dev = rmDev();
    await RM.kv('test', () => Date.now());
    const seen = new Promise(res => { rm.wait = res; setTimeout(res, 20000, false); });
    await rmCall({ a: 'test', key: dev.key, k: dev.jwk, e: dev.ep });
    const ok = await seen; rm.wait = null;
    if (!ok) throw new Error('still');
  }
  const RM_ERR = {
    perm: () => DEVICE === 'handy' ? 'Benachrichtigungen sind für Chris OS gesperrt. Halte das App-Symbol gedrückt, dann „App-Info“, „Benachrichtigungen“, einschalten. Danach hier noch einmal „Einschalten“.' : 'Benachrichtigungen sind für diese Seite gesperrt. Erlaube sie über das Symbol links in der Adressleiste und versuch es noch einmal.',
    sw: () => 'Die App ist noch nicht fertig eingerichtet. Schließe sie einmal ganz und versuch es noch einmal.',
    adresse: () => 'Google hat keine Zustelladresse vergeben. Prüfe die Internetverbindung und versuch es noch einmal.',
    netz: () => 'Der Server ist gerade nicht erreichbar. Prüfe die Internetverbindung und versuch es noch einmal.',
    belegt: () => 'Die Erinnerungen gehören schon zu einem anderen Gerät. Spiel das Backup von dort hier ein, oder schalte sie dort aus.',
    unbekannt: () => 'Gerade ist keine Uhrzeit angemeldet. Leg eine tägliche Erinnerung an.',
    still: () => 'Angemeldet, aber die Testnachricht ist noch nicht da. Kommt in ein paar Minuten keine, tippe auf „Test senden“.'
  };
  const rmErr = e => { const m = String((e && e.message) || e); return RM_ERR[m] ? RM_ERR[m]() : 'Das hat nicht geklappt (' + m + '). Versuch es später noch einmal.'; };
  const rmNext = () => { const now = new Date(), x = RM.next(rmPlan(), now); return x ? 'Die nächste kommt ' + RM.when(x, now) + ': ' + x.text + '.' : ''; };
  async function rmRun(what, fn) {
    if (rm.busy) return;
    rm.busy = what; rm.err = ''; render();
    try { await fn(); } catch (e) { rm.err = rmErr(e); }
    rm.busy = ''; render();
    if (rm.err && !document.querySelector('.rm-err')) toast(rm.err, null, { ms: 9000 }); // the row on Heute is already gone
  }
  const rmOn = () => rmRun('on', async () => {
    if (await Notification.requestPermission() !== 'granted') throw new Error('perm');
    await rmStore(); await rmRegister();
    rmPut(Object.assign(rmDev(), { on: true })); rm.checked = true;
    await RM.kv('last', v => ({ at: v && v.at, slot: RM.key(rmPlan(), new Date()) })); // what has begun today counts as said
    await rmTest();
    toast('Erinnerungen sind an. ' + rmNext());
  });
  const rmOff = () => rmRun('off', async () => {
    const dev = rmDev();
    try { await rmCall({ a: 'off', key: dev.key, e: dev.ep }); } catch (e) { if (e.message === 'netz') throw e; }
    rmPut(Object.assign(dev, { on: false, ep: '' }));
    S.meta.dismissed.push = true; save(true); // switched off on purpose: Heute does not offer it again
    try { const sub = await (await rmWorker()).pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { /* already gone */ }
    toast('Erinnerungen sind aus.');
  });
  // After every change (a moment later) and once per start: plan for the service worker, times and address for the server
  function rmTouch() { if (!rmCan() || !rmDev().on) return; clearTimeout(rm.timer); rm.timer = setTimeout(rmSync, 1500); }
  async function rmSync() {
    clearTimeout(rm.timer); rm.timer = null;
    const dev = rmDev(); if (!S || !rmCan() || !dev.on || rm.busy) return;
    try {
      await rmStore(); await rmTidy();
      const known = ((await RM.kv('dev')) || {}).body || {}; // the service worker registers new times, too
      let stale = rmTimesNow().join() !== (known.times || []).join() || rmTz() !== dev.tz || Date.now() - dev.at > RM_RENEW;
      if (!rm.checked) {
        if (Notification.permission !== 'granted') { rmPut(Object.assign(dev, { on: false })); render(); return; } // withdrawn in the settings of the phone
        const sub = await (await rmWorker()).pushManager.getSubscription();
        if (!sub || sub.endpoint !== dev.ep) stale = true;
        rm.checked = true;
      }
      if (stale) await rmRegister();
    } catch (e) { rm.checked = false; /* offline: the next start tries again */ }
  }
  // Ticked off on the notification while the app was closed
  async function rmDrain() {
    let box = null;
    try { await RM.kv('inbox', L => { box = L; return L ? null : undefined; }); } catch (e) { return; }
    if (!box || !S) return;
    const done = [], took = [], other = [];
    box.forEach(x => {
      (x.ids || []).forEach(id => {
        const t = S.grooming.tasks.find(y => y.id === id), last = S.grooming.last[id];
        if (!t || (last && last >= x.day)) return;
        careSet(id, x.day); done.push(t.name);
      });
      (x.meds || []).forEach(k => {
        const day = k.slice(0, 10), t = k.slice(-5), m = S.health.meds.find(y => y.id === RM.medOf(k)); if (!m) return;
        const I0 = S.health.intake, D = I0[day] = I0[day] || {}, one = D[m.id] = D[m.id] || {}; if (one[t]) return;
        one[t] = x.at; const skip = ((S.health.medSkip || {})[day] || {})[m.id]; if (skip) delete skip[t]; took.push(m.name);
      });
      (x.rem || []).forEach(k => {
        const day = k.slice(0, 10), y = S.remind.list.find(z => z.id === k.slice(11)); if (!y || (S.remind.done[day] || {})[y.id]) return;
        remSet(day, y.id, x.at); (RM.verb(y.text) === 'Erledigt' ? other : took).push(y.text);
      });
    });
    if (!done.length && !took.length && !other.length) return;
    save(); render(); toast([took.length ? listDe(took) + ' eingenommen' : '', other.length ? listDe(other) + ' erledigt' : '', done.length === 1 ? done[0] + ' erledigt' : done.length ? done.length + ' Pflege-Punkte erledigt' : ''].filter(Boolean).join(', '));
  }
  // A tap on a message leads to the row it is about (2.36.1): marked for a while, with the button to tick it off
  async function rmShow() {
    let x = null;
    try { await RM.kv('show', v => { x = v; return v ? null : undefined; }); } catch (e) { return; }
    if (!x || !S || Date.now() - x.at > 6e5) return;
    ui.point = { at: Date.now(), rows: (x.rem || []).map(k => 'rem-' + k.slice(11)).concat((x.meds || []).map(k => 'med-' + RM.medOf(k) + '-' + k.slice(-5))) };
    if (route().top !== 'heute') { location.hash = '#/heute'; await new Promise(res => setTimeout(res, 60)); }
    render();
    const el = document.querySelector('.day-row.point');
    if (el) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); else { ui.point = null; toast('Schon abgehakt.'); }
  }
  const pointed = id => !!ui.point && Date.now() - ui.point.at < 12e4 && ui.point.rows.includes(id);
  async function rmLast() { try { rm.last = await RM.kv('last'); } catch (e) { rm.last = null; } if (route().top === 'einstellungen' && !ui.vault.on) render(); }
  function rmStart() {
    if (!rmCan()) return;
    navigator.serviceWorker.addEventListener('message', e => {
      const m = e.data || {};
      if (m.type === 'rm-push') { if (m.test && rm.wait) rm.wait(true); rmLast(); }
      if (m.type === 'rm-inbox') rmDrain();
      if (m.type === 'rm-go' && /^#\/[a-z/]+$/.test(m.url || '')) { location.hash = m.url; rmShow(); }
    });
    rmDrain().then(rmShow).then(rmSync);
    if (rmDev().on) rmLast();
  }
  // New start on this device: sign off, forget the address and everything the service worker keeps
  async function rmWipe() {
    if (!rmCan()) return;
    const dev = rmDev(); rmPut(null);
    try { if (dev.ep) await Promise.race([rmCall({ a: 'off', key: dev.key, e: dev.ep }), new Promise(res => setTimeout(res, 3000))]); } catch (e) { /* the server forgets a dead address by itself */ }
    try { const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { /* none */ }
    await new Promise(res => { try { const r = indexedDB.deleteDatabase('chrisos-push'); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch (e) { res(); } });
  }

  // ---------- Views ----------
  const rmLines = r => r.list.map(x => [RM.show(x.t), x.text]).concat(r.care.on ? [[RM.show(r.care.t), 'Pflege, wenn etwas ansteht']] : []).sort((a, b) => a[0].length - b[0].length || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .concat(r.appt.on ? [[RM.show(RM.apptTime(r)), 'Arzttermine vom nächsten Tag']] : [], r.meds.on ? [['', 'Medikamente zu ihrer Uhrzeit']] : []);
  const rmOnHere = () => rmCan() && !!rmDev().on;
  const rmMeds = () => rmOnHere() && S.remind.meds.on; // medicines come as messages: no calendar file needed
  const remindState = () => rmOnHere() ? 'an' : 'aus';
  function remindPanel() {
    const r = S.remind, on = rmOnHere(), last = rm.last && rm.last.at ? ' Zuletzt angekommen: ' + stamp(rm.last.at) + '.' : '';
    const state = !rmCan() ? (WEB ? 'Dieser Browser kann keine Push-Nachrichten empfangen. Am Handy geht es in Chrome.' : 'Geht nur in der Version aus dem Netz, nicht in dieser Datei.') : on ? rmNext() + last : 'Eingeschaltet kommen sie auch, wenn die App zu ist.';
    const btn = !rmCan() ? '' : on ? `<div class="row wrap"><button class="btn sm quiet" data-a="rm.test"${rm.busy ? ' disabled' : ''}>${rm.busy === 'test' ? 'Einen Moment …' : 'Test senden'}</button><button class="btn sm quiet" data-a="rm.off"${rm.busy ? ' disabled' : ''}>Ausschalten</button></div>` : `<button class="btn sm" data-a="rm.on"${rm.busy ? ' disabled' : ''}>${rm.busy ? 'Einen Moment …' : 'Einschalten'}</button>`;
    return `<div class="settings-list" id="rm-panel">
        <div><p class="hint grow">${esc(state.trim())}</p>${btn}</div>
        ${rm.err ? `<div><p class="rm-err">${esc(rm.err)}</p></div>` : ''}
        ${r.list.slice().sort((a, b) => a.t < b.t ? -1 : 1).map(x => `<div class="rm-row"><span class="num">${RM.show(x.t)}</span><span class="lbl grow">${esc(x.text)}</span><button class="icon-btn" data-a="rm.edit" data-id="${esc(x.id)}" aria-label="${esc(x.text)} ändern">${ic('edit')}</button></div>`).join('')}
        <div class="rm-row"><span class="num${r.care.on ? '' : ' muted'}">${r.care.on ? RM.show(r.care.t) : 'aus'}</span><span class="lbl grow">Pflege, wenn etwas ansteht</span><button class="icon-btn" data-a="rm.careOpen" aria-label="Erinnerung an die Pflege ändern">${ic('edit')}</button></div>
        ${r.list.length < RM.MAX ? `<div><button class="btn sm quiet" data-a="rm.new">${ic('plus')}Tägliche Erinnerung</button></div>` : ''}
        ${swRow('rm-meds', 'Medikamente', r.meds.on, 'data-a="rm.flag" data-k="meds"', 'zu ihrer Uhrzeit')}
        ${swRow('rm-appt', 'Arzttermine', r.appt.on, 'data-a="rm.flag" data-k="appt"', 'am Vorabend um ' + RM.show(RM.apptTime(r)))}
        ${swRow('rm-ahead', 'Ausblick auf morgen', r.ahead.on, 'data-a="rm.flag" data-k="ahead"', RM.dusk(r) ? 'als zweite Zeile um ' + RM.show(RM.dusk(r)) : 'braucht eine tägliche Erinnerung ab 17 Uhr')}
        ${swRow('rm-names', 'Namen zeigen', r.names, 'data-a="rm.flag" data-k="names"', 'Ausgeschaltet steht auf dem Sperrbildschirm nur „Medikament“ und „Arzttermin“.')}
        ${RM.times(r).length ? '' : '<div><p class="hint">Ohne tägliche Erinnerung kommen Medikamente und Termine nur an, wenn die App am Tag davor offen war.</p></div>'}
        <div><p class="hint">Der Server kennt nur Uhrzeiten, Zeitzone und die Zustelladresse dieses Geräts. Den Text setzt dein Handy selbst ein. Zugestellt wird über Google, wie bei jeder App.</p></div>
      </div>`;
  }
  function remindDialog(id) {
    const x = S.remind.list.find(y => y.id === id) || { t: '08:00', text: '' };
    ui.rmId = id || null;
    openDialog(`${dlgHead(id ? 'Erinnerung ändern' : 'Neue Erinnerung')}<form class="form-grid" id="rm-form" onsubmit="return false">
      <label class="field full"><span>Woran?</span><input name="text" value="${esc(x.text)}" maxlength="80" placeholder="z. B. Magnesium"${id ? '' : ' autofocus'}></label>
      <label class="field"><span>Jeden Tag um</span><input type="time" name="t" value="${x.t}"></label></form>
      <div class="sheet-foot">${id ? `<button class="btn danger left" data-a="rm.del" data-id="${esc(id)}">${ic('trash')}Löschen</button>` : '<button class="btn quiet" data-a="dlg.close">Abbrechen</button>'}<button class="btn" data-a="rm.save">Speichern</button></div>`);
  }
  function remindCareDialog() {
    const c = S.remind.care, T = [...new Set(S.remind.list.map(x => x.t).concat([c.t]))].sort();
    openDialog(`${dlgHead('Pflege')}<p class="how-text" style="margin-bottom:14px">Kommt nur an Tagen, an denen etwas fällig ist, zusammen mit einer täglichen Erinnerung.</p><div class="schips">${T.map(t => `<button class="chip" data-a="rm.care" data-v="${t}" aria-pressed="${c.on && c.t === t}">${RM.show(t)}</button>`).join('')}<button class="chip" data-a="rm.care" data-v="" aria-pressed="${!c.on}">Nicht erinnern</button></div>`);
  }
  // The care hint rides along with a reminder: it follows when that one moves
  function rmCareFollow(from, to) { const r = S.remind; if (r.care.t === from && !r.list.some(x => x.t === from)) r.care.t = to || (r.list[0] || { t: from }).t; }
  Object.assign(A, {
    'rem.take': el => { const { d, id } = el.dataset; remSet(d, id, id in (S.remind.done[d] || {}) ? null : Date.now()); save(); render(); },
    'rem.skip': el => { const { d, id } = el.dataset, x = S.remind.list.find(y => y.id === id); if (!x) return; remSet(d, id, 0); save(); render(); toast(x.text + ' heute ausgelassen', () => remSet(d, id, null)); },
    'rm.on': () => rmOn(),
    'rm.off': () => rmOff(),
    'rm.test': () => rmRun('test', async () => { await rmStore(); await rmTest(); toast('Die Testnachricht ist da.'); }),
    'rm.new': () => remindDialog(null),
    'rm.edit': el => remindDialog(el.dataset.id),
    'rm.careOpen': () => remindCareDialog(),
    'rm.flag': el => { const r = S.remind, k = el.dataset.k; if (k === 'names') r.names = !r.names; else r[k].on = !r[k].on; save(); render(); },
    'rm.care': el => { const c = S.remind.care, v = el.dataset.v; c.on = !!v; if (RM.valid(v)) c.t = v; save(); closeDialog(); render(); },
    'rm.save': () => {
      const f = new FormData($('#rm-form')), text = String(f.get('text') || '').trim(), t = String(f.get('t') || '').slice(0, 5), r = S.remind;
      if (!text) { toast('Trag ein, woran die App dich erinnern soll.'); return; }
      if (!RM.valid(t)) { toast('Wähl eine Uhrzeit.'); return; }
      const x = r.list.find(y => y.id === ui.rmId);
      if (x) { const was = x.t; Object.assign(x, { text, t }); rmCareFollow(was, t); } else r.list.push({ id: uid('e'), t, text });
      save(); closeDialog(); render();
    },
    'rm.del': el => {
      const r = S.remind, i = r.list.findIndex(y => y.id === el.dataset.id); if (i < 0) return;
      const [x] = r.list.splice(i, 1), care = r.care.t; rmCareFollow(x.t);
      save(); closeDialog(); render(); toast('Erinnerung gelöscht', () => { r.list.splice(i, 0, x); r.care.t = care; });
    }
  });
