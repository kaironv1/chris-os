  // ---------- Heute (2.35) – inserted into app.js at build time ----------
  // Shows only what is due now. In the morning: the weather in one line, the outfit as a small figure, a few rows to tick off. From
  // 18:00 on: stretching, what is still open and the outfit for tomorrow. What is done goes into one line at the end.
  // A row has a circle to tick or an icon, a name and at most one action. Where there is more to it, the name opens the row in place.
  const TD_MAX = 5; // rows shown at once, besides food and what is done
  const tdEvening = () => new Date().getHours() >= 18;
  const tdNum = n => (n < 0 ? 'minus ' : '') + Math.abs(n);
  function degs(lo, hi) { const a = Math.round(lo), b = Math.round(hi); return (a === b ? tdNum(a) : tdNum(a) + ' bis ' + tdNum(b)) + ' Grad'; }
  // When it gets wet, in words: the hours with 40 % or more, today from now on
  function wetText(d) {
    const h0 = WX && WX.home && WX.home.hourly, w = h0 ? E.dayWeather(WX.home, d) : null; if (!w) return '';
    const from = d === E.today() ? new Date().getHours() : 6, P = h0.precipitation_probability || [], L = [];
    h0.time.forEach((t, i) => { const h = +t.slice(11, 13); if (t.slice(0, 10) === d && h >= from && h <= 22 && P[i] >= 40) L.push([h, P[i]]); });
    if (!L.length) return '';
    const a = L[0][0], z = L[L.length - 1][0], k = E.WMO(w.code).k, sure = Math.max(...L.map(x => x[1])) >= 60;
    const when = a >= 18 ? 'abends ' : a <= from + 1 && z >= 18 ? '' : z >= 18 || z - a >= 4 ? (a >= 11 && a <= 13 ? 'ab Mittag ' : 'ab ' + a + ' Uhr ') : a < 11 ? 'morgens ' : a < 14 ? 'mittags ' : 'nachmittags ';
    return when + (sure ? '' : 'vielleicht ') + (k === 'snow' ? 'Schnee' : k === 'storm' ? 'Gewitter' : 'Regen');
  }
  function tdWeather(d) {
    const c = ctxFor(d);
    if (c.src === 'manuell') return tdNum(Math.round(c.tOut)) + ' Grad, selbst gesetzt';
    if (c.src !== 'wetter') return !S.settings.home ? '' : ui.wxError ? 'Wetter gerade nicht erreichbar' : 'Wetter wird geladen';
    const uv = c.home.uv != null ? Math.round(c.home.uv) : 0;
    return [degs(c.home.tMin, c.home.tMax), wetText(d), uv >= 3 && new Date().getHours() < 17 ? 'Sonnenschutz, UV-Index ' + uv : ''].filter(Boolean).join(', ');
  }
  // Early warning, pollen and air only when they have something to say, one line each
  function tdAlerts(d) {
    const w = H.warning(S, d), out = [], x = S.env && S.env.days[d];
    if (w.level === 'arzt') out.push(['wp-stop', 'alert', `<b>Bitte ärztlich abklären:</b> ${esc(w.red.join(', '))}. Bei Atemnot, Brustschmerz oder sehr hohem Fieber sofort die Praxis oder 116 117 anrufen, im Notfall 112. <a href="#/gesundheit/muster">Mehr dazu</a>`]);
    else if (w.level !== 'ruhig') out.push(['wp-' + WARN_CLS[w.level], 'alert', `<b>${esc(H.LEVEL[w.level])}:</b> ${esc(warnReasons(w).slice(0, 2).join(', '))}. <a href="#/gesundheit/muster">Was jetzt hilft</a>`]);
    if (x && EV && !tdEvening()) {
      const sel = EV.sel(S), P = EV.pollen(x, sel), b = EV.aqiBand(x.aq);
      const air = [P && P.max >= 2 ? 'Pollen: ' + EV.polText(x, 2, sel) : '', b && b.i >= 3 ? 'Luft ' + b.l : ''].filter(Boolean);
      if (air.length) out.push(['env-line', 'free', esc(air.join(', '))]);
    }
    return out.map(([c, i, t]) => `<p class="day-alert ${c}">${ic(i)}<span>${t}</span></p>`).join('');
  }

  // ---------- Outfit: the figure and one sentence; a tap leads to the page ----------
  const fitNames = o => { const L = [o.outer, ...o.tops.slice().reverse(), o.bottom, o.shoes].filter(Boolean).map(i => capF(i.label)); if (!o.outer && o.outerHint) L.unshift(o.outerHint); return L.length > 1 ? L.slice(0, -1).join(', ') + ' und ' + L[L.length - 1] : L.join(''); };
  // A coat would hide the photographed pieces, so they are shown without it
  const fitFig = (o, label) => FIG ? FIG.svg(o.outer && o.tops.some(t => ksCut(t, {})) ? Object.assign({}, o, { outer: null, outerHint: null }) : o, { photo: ksCut, label }) : '';
  function tdFit(d) {
    const tom = d !== E.today(), tl = areaOn('reisen') ? TR.todayLine(S, d) : null, trip = tl && tl.st === 'unterwegs' ? tripPlan(tl.t).p.days.find(y => y.date === d) : null;
    const o = trip && trip.o ? trip.o : suggestionFor(d).res.fav; if (!o) return '';
    const w = tom && WX && WX.home ? E.dayWeather(WX.home, d) : null, head = tom ? 'Morgen' + (w ? ', ' + degs(w.tMin, w.tMax) : '') : trip ? 'Aus dem Koffer' : '';
    return `<a class="day-fit" href="#/outfit${trip ? '/reisen' : ''}" data-a="day.fit" data-v="${trip ? 'reise' : tom ? 'morgen' : 'heute'}" data-id="${trip ? esc(tl.t.id) : ''}"><span class="day-fig">${fitFig(o, 'Figur im Outfit für ' + (tom ? 'morgen' : 'heute'))}</span><span class="day-fit-t">${head ? `<span class="day-fit-h">${esc(head)}</span>` : ''}<span class="day-fit-n">${esc(fitNames(o))}</span></span></a>`;
  }

  // ---------- Rows ----------
  const tdTick = (a, data, label, on) => `<button class="day-tick" data-a="${a}" ${data} aria-pressed="${!!on}" aria-label="${esc(label)}"><i>${ic('check')}</i></button>`;
  const tdIcon = k => `<span class="day-ic" aria-hidden="true">${ic(k)}</span>`;
  const tdAct = (a, label, data) => `<button class="day-act" data-a="${a}"${data ? ' ' + data : ''}>${label}</button>`;
  const tdLink = (href, label) => `<a class="day-act" href="${href}">${label}</a>`;
  // o: { id, lead, name (HTML), sub (HTML), href, act, more: () => HTML of the open row, body: HTML that always stands below }
  function tdRow(o) {
    const k = 'row:' + o.id, open = !!o.more && foldOpen(k), t = `${o.name}${o.sub ? `<span class="day-s">${o.sub}</span>` : ''}`;
    const name = o.more ? `<button class="day-name" data-a="fold" data-k="${esc(k)}" aria-expanded="${open}">${t}</button>` : o.href ? `<a class="day-name" href="${o.href}">${t}</a>` : `<span class="day-name">${t}</span>`;
    const below = (o.body || '') + (open ? o.more() : '');
    return `<li class="day-row" data-row="${esc(o.id)}"${o.note ? ` data-note="${o.note}"` : ''}><div class="day-line">${o.lead}${name}${o.act || ''}</div>${below ? `<div class="day-more">${below}</div>` : ''}</li>`;
  }
  const howHtml = t => `${t.how ? `<p class="how-text">${esc(t.how)}</p>` : ''}${t.with ? `<p class="how-with">Womit: ${esc(t.with)}</p>` : ''}`;
  function tdCare(x, d) {
    const t = x.t, late = -x.d.diff;
    return tdRow({ id: 'care-' + t.id, lead: tdTick('care.done', `data-id="${t.id}" data-d="${d}"`, t.name + ' erledigt'), name: esc(t.name), sub: late > 1 ? 'seit ' + late + ' Tagen fällig' : '',
      more: () => `${howHtml(t)}<div class="row wrap day-opts"><button class="btn sm quiet" data-a="care.skip" data-id="${t.id}">Diesmal auslassen</button><button class="btn sm quiet" data-a="care.off" data-id="${t.id}">Nicht mehr erinnern</button></div>` });
  }
  const tdMed = (x, d) => tdRow({ id: 'med-' + x.m.id + '-' + x.t, lead: tdTick('med.take', `data-id="${x.m.id}" data-t="${x.t}" data-d="${d}"`, x.m.name + ' um ' + x.t + ' genommen'), name: esc(x.m.name), sub: esc([RM.show(x.t) + ' Uhr', x.m.dose].filter(Boolean).join(', ')),
    more: () => `${x.m.note ? `<p class="how-text">${esc(capF(x.m.note))}</p>` : ''}<div class="row wrap day-opts"><button class="btn sm quiet" data-a="med.skip" data-id="${x.m.id}" data-t="${x.t}" data-d="${d}">Heute auslassen</button><a class="btn sm quiet" href="#/gesundheit/medikamente">Medikamente</a></div>` });
  // Check-in (K91): „Alles gut?“ with one tap, then the mood, in the morning looking back on yesterday (K15). „Eintragen“ opens the rest
  function tdCheckin(d) {
    const x = hday(d), early = new Date().getHours() < 11, md = early ? E.addDays(d, -1) : d, mx = hday(md);
    if (foldOpen('checkin')) return tdRow({ id: 'checkin', lead: tdIcon('health'), name: 'Wie geht’s dir?', act: tdAct('day.checkin', 'Fertig'), body: `<div class="fold-body" id="fold-checkin">${checkinBody(d)}</div>` });
    if (!H.parts(x).length) return tdRow({ id: 'checkin', lead: tdTick('day.good', `data-d="${d}"`, 'Alles gut, keine Beschwerden'), name: 'Alles gut?', act: tdAct('day.checkin', 'Eintragen') });
    if (mx && mx.mood != null) return '';
    const l = early ? 'Befinden gestern' : 'Befinden heute';
    return tdRow({ id: 'mood', lead: tdIcon('health'), name: l, act: tdAct('day.checkin', 'Mehr'),
      body: `<div class="day-scale" role="group" aria-label="${l}: 1 schlecht bis 5 sehr gut">${[1, 2, 3, 4, 5].map(n => `<button data-a="day.mood" data-d="${md}" data-v="${n}" aria-label="${n} von 5${n === 1 ? ', schlecht' : n === 5 ? ', sehr gut' : ''}">${n}</button>`).join('')}<span>schlecht</span><span>sehr gut</span></div>` });
  }
  // Training while the goal of the week is open: on the planned days (or when one was missed), without planned days not right after a
  // training; not late in the evening
  function tdTraining(d) {
    const act = S.training.active, w = H.warning(S, d).level;
    if (act) return tdRow({ id: 'session', lead: tdIcon('training'), name: esc(act.name), sub: 'läuft seit ' + minText(Math.round((Date.now() - act.start) / 60000)), href: '#/training/session', act: tdLink('#/training/session', 'Fortsetzen') });
    const g = (S.settings.goals || {}).gym || 0, n = E.weekCounts(S, d).gym, wd = (E.weekday(d) + 6) % 7, on = x => S.training.sessions.some(s => !s.imported && s.date === x), days = (GY.profile(S).trainDays || []).map(i => (i + 6) % 7);
    if (w === 'schonen' || w === 'arzt' || on(d) || n >= g || new Date().getHours() >= 21) return '';
    if (days.length ? !days.includes(wd) && days.filter(i => i < wd).length <= n : on(E.addDays(d, -1)) && 7 - wd > g - n) return '';
    const np = S.training.plans.find(p => p.id === E.nextPlan(S)); if (!np || !np.items.length) return '';
    return tdRow({ id: 'training', lead: tdIcon('training'), name: esc(np.name), sub: w === 'achtung' ? 'heute lieber locker' : '', href: '#/training', act: tdAct('session.start', 'Starten', `data-plan="${esc(np.id)}"`) });
  }
  function tdStretch() {
    const a = mobLive() && mobLive().art !== 'warm' ? mobLive() : null, now = new Date(), day = MB.dayOf(now);
    if (a) return tdRow({ id: 'stretch', lead: tdIcon('stretch'), name: 'Dehnen', sub: 'angefangen, ' + minText(Math.round((a.work || 0) / 60)) + ' gehalten', href: '#/training/dehnen', act: tdLink('#/training/dehnen', 'Fortsetzen') });
    if (!MB.isEvening(now) || S.training.active || !mobDue(day) || H.warning(S, E.today()).level === 'arzt') return '';
    const { P, min, late } = mobOffer(); if (!P.items.length) return '';
    return tdRow({ id: 'stretch', lead: tdTick('day.stretch', '', 'Dehnen erledigt'), name: 'Dehnen', sub: esc(P.min + ' Minuten, ' + mobNames(P)), act: tdAct('mob.go', 'Starten'),
      more: () => `<p class="small ink2">${esc(MB.reason(S, day, P))}${late ? ' Kurz vor deiner Bettzeit reichen ' + P.min + ' Minuten.' : ''}${mobGentle() ? ' Heute nur sanft, ohne Kräftigen.' : ''}${mobExp(day) && P.min >= 8 ? ' Zählt für dein Experiment.' : ''}</p>
        <div class="row wrap day-opts"><button class="btn sm quiet" data-a="mob.less">${min > 3 ? 'Kürzer' : 'Länger'}</button><button class="btn sm quiet" data-a="mob.other">Anderes</button><button class="btn sm quiet" data-a="mob.hide" data-d="${day}">Heute nicht</button></div>${checkAsk(day)}` });
  }
  // One check-up at a time, unless an appointment for it is planned already
  function tdDoctor(d) {
    const up = S.health.appts.filter(a => !a.done && a.date >= d), out = [];
    up.filter(a => a.date <= E.addDays(d, 1)).sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1).forEach(a => { const x = docById(a.doc) || { title: 'Arzt', name: '' };
      out.push([1, tdRow({ id: 'appt-' + a.id, lead: tdIcon('doc'), name: esc(x.title) + ' ' + E.fmtRel(a.date) + (a.time ? ' um ' + esc(RM.show(a.time)) : ''), sub: esc([x.name, a.reason].filter(Boolean).join(', ')), href: '#/gesundheit/aerzte' })]); });
    fuOpen(d).slice(0, 1).forEach(f => out.push([5, tdRow({ id: 'fu-' + f.id, lead: tdTick('fu.done', `data-id="${f.id}"`, f.text + ' erledigt'), name: esc(f.text), sub: f.by < d ? 'offen seit ' + E.fmtDate(f.by) : 'bis ' + E.fmtDate(f.by) })]));
    const v = vsOpen(d).filter(x => !up.some(a => a.vs === x.v.id))[0];
    if (v) out.push([5, tdRow({ id: 'vs-' + v.v.id, lead: tdIcon('cal'), name: esc(v.v.name), sub: 'fällig seit ' + E.fmtDate(v.du.date), act: tdLink('#/gesundheit/aerzte', 'Planen'),
      more: () => `<div class="row wrap day-opts"><button class="btn sm quiet" data-a="vs.snooze" data-id="${v.v.id}">In vier Wochen wieder</button><button class="btn sm quiet" data-a="vs.done" data-id="${v.v.id}">Schon erledigt</button></div>` })]);
    return out;
  }
  function tdTrip(x) {
    const { t, st, inDays } = x, pr = TR.progress(t, tripPlan(t).G), away = st === 'unterwegs';
    return tdRow({ id: 'trip', lead: tdIcon('ext'), name: away ? 'Unterwegs: ' + esc(TR.title(t)) : esc(TR.title(t)) + ' ' + (inDays === 0 ? 'heute' : inDays === 1 ? 'morgen' : 'in ' + inDays + ' Tagen'), sub: away ? 'bis ' + E.fmtShort(t.to) : pr.done + ' von ' + pr.total + ' gepackt', act: tdAct('trip.open', away ? 'Reise' : 'Packliste', `data-id="${t.id}"`) });
  }
  // Notes about the device: storage nearly full, backup, second device, reminders not switched on yet
  function tdNotes() {
    const m = S.meta, r = m.restored, full = Math.round(lsUsed() / LS_MAX * 100), save1 = tdAct('backup.export', 'Backup speichern');
    if (full >= 85) return [[0, tdRow({ id: 'note', note: 'storage', lead: tdIcon('alert'), name: 'Speicher fast voll', sub: 'zu ' + full + ' % belegt', act: save1 })]];
    const out = [], main = DEV_NAME[mainDevice()], age = E.diffDays(m.lastBackup || m.setup || E.today(), E.today());
    if (r && !isMain()) {
      if (unsaved()) out.push([4, tdRow({ id: 'note', note: 'device', lead: tdIcon('alert'), name: 'Änderungen fehlen am ' + main, sub: 'zuletzt ' + stamp(m.changedAt), act: save1 })]);
      else if (r.exported && E.diffDays(dayOf(r.exported), E.today()) >= 1) out.push([4, tdRow({ id: 'note', note: 'device', lead: tdIcon('info'), name: (devOf(r.from) && r.from !== DEVICE ? 'Daten vom ' + DEV_NAME[r.from] : 'Datenstand'), sub: 'Stand: ' + stamp(r.exported), act: `<label class="day-act">Backup einspielen<input type="file" accept=".json,application/json" data-c="backup.import" class="sr"></label>` })]);
    } else if (age >= 14 && (!m.changedAt || unsaved())) out.push([4, tdRow({ id: 'note', note: 'backup', lead: tdIcon('download'), name: m.lastBackup ? 'Letztes Backup vor ' + age + ' Tagen' : 'Noch kein Backup', act: tdAct('backup.export', 'Speichern') })]);
    if (rmCan() && isMain() && !rmDev().on && !m.dismissed.push) out.push([1, tdRow({ id: 'push', lead: tdIcon('bell'), name: 'Erinnerungen aufs Handy', sub: rm.err ? `<span class="rm-err">${esc(rm.err)}</span>` : '', act: rm.busy ? '<span class="day-meta">Einen Moment …</span>' : tdAct('rm.on', 'Einschalten'),
      more: () => `<ul class="rm-list">${rmLines(S.remind).map(([t, y]) => `<li><span class="num">${t}</span>${esc(y)}</li>`).join('')}</ul><div class="row wrap day-opts"><a class="btn sm quiet" href="#/einstellungen">Zeiten ändern</a><button class="btn sm quiet" data-a="dismiss" data-k="push">Nicht mehr zeigen</button></div>` })]);
    return out;
  }
  // Everything open, each with its weight: when there is more than fits, the lightest wait behind „weitere“
  function tdRows(d) {
    const h = new Date().getHours(), soon = pad2(Math.min(23, h + 2)) + ':' + (h > 21 ? '59' : pad2(new Date().getMinutes())), R = [], add = (p, x) => { if (x) R.push([p, x]); };
    if (S.training.active) add(0, tdTraining(d));
    if (mobLive() && mobLive().art !== 'warm') add(0, tdStretch());
    medsDue(d).filter(x => !x.done && x.t <= soon).forEach(x => add(1, tdMed(x, d)));
    const doc = tdDoctor(d), notes = tdNotes();
    doc.filter(x => x[0] < 2).concat(notes.filter(x => !x[0])).forEach(x => add(...x));
    E.dueList(S, d).forEach((x, i) => add(i < 2 ? 2 : 6, tdCare(x, d)));
    add(1, tdCheckin(d));
    if (!S.training.active) add(2, tdTraining(d));
    if (!(mobLive() && mobLive().art !== 'warm')) add(1, tdStretch());
    const trip = areaOn('reisen') ? TR.todayLine(S, d) : null; if (trip) add(trip.st === 'unterwegs' || trip.inDays < 2 ? 1 : 3, tdTrip(trip));
    doc.filter(x => x[0] >= 2).concat(notes.filter(x => x[0])).forEach(x => add(...x));
    if (areaOn('rueckblick')) { add(3, monthToday(d)); add(3, reviewToday(d)); }
    // In the evening what needs a surgery to be open waits as well
    const L = R.map((x, i) => [x[0], i]).filter(x => !tdEvening() || x[0] < 5), few = L.length <= TD_MAX + (L.length === R.length ? 1 : 0);
    if (foldOpen('rest') || (few && L.length === R.length)) return R.map(x => x[1]).join('');
    const keep = new Set(L.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, TD_MAX).map(x => x[1])), n = R.length - keep.size;
    return R.filter((x, i) => keep.has(i)).map(x => x[1]).join('') + `<li class="day-row"><div class="day-line"><button class="day-name day-rest" data-a="fold" data-k="rest" aria-expanded="false">${n === 1 ? 'Noch ein Punkt' : n + ' weitere'}</button></div></li>`;
  }
  function tdFood(d) {
    const g = protTotal(d), goal = S.settings.proteinGoal || 0, open = foldOpen('food'), meta = !goal || (!g && !tdEvening()) ? '' : g >= goal ? 'Eiweiß geschafft' : 'noch ' + (goal - g) + ' g Eiweiß';
    return `<li class="day-row" data-row="food"><div class="day-line"><button class="day-open" data-a="day.food" aria-expanded="${open}">${tdIcon('plus')}<span class="day-name">Essen eintragen</span>${meta ? `<span class="day-meta">${meta}</span>` : ''}</button></div>${open ? `<div class="day-more">${foodBox(d, 'heute')}<a class="link-btn small" href="#/training/ernaehrung">Alles von heute</a></div>` : ''}</li>`;
  }
  // What is done today, each with the way back where there is one
  function tdDone(d) {
    const x = hday(d) || {}, L = [], day = MB.dayOf(new Date()), P = H.parts(x);
    if (wornOn(d)) L.push(['wear.undo', `data-d="${d}"`, 'Outfit getragen', '#/outfit']);
    medsDue(d).filter(y => y.done).forEach(y => L.push(['med.take', `data-id="${y.m.id}" data-t="${y.t}" data-d="${d}"`, y.m.name + ' ' + y.t + (y.skip ? ', ausgelassen' : ''), '#/gesundheit/medikamente']));
    S.grooming.tasks.filter(t => S.grooming.last[t.id] === d).forEach(t => L.push([((S.grooming.was || {})[t.id] || {}).d === d ? 'care.undo' : '', `data-id="${t.id}"`, t.name, '#/pflege']));
    if (P.length) L.push(['day.checkin', '', P.every(p => p.none) ? 'Keine Beschwerden' : P.map(p => (p.k === 'ganz' ? '' : tzLabel(p.k) + ': ') + H.entryText(p)).join('. '), '#/gesundheit']);
    if (x.mood != null) L.push(['day.checkin', '', 'Befinden ' + x.mood + ' von 5', '#/gesundheit']);
    S.training.sessions.filter(s => !s.imported && s.date === d).forEach(s => L.push(['', '', s.name, '#/training/verlauf']));
    S.training.runs.filter(r => r.date === d).forEach(r => L.push(['', '', 'Laufen, ' + minText(+r.min), '#/training/verlauf']));
    MB.doneOn(S, day).forEach(r => L.push(['', '', 'Dehnen' + (r.min ? ', ' + minText(r.min) : ''), '#/training/zuhause']));
    return L;
  }
  function tdDoneRow(d) {
    const L = tdDone(d); if (!L.length) return '';
    const open = foldOpen('done');
    return `<li class="day-row" data-row="done"><div class="day-line"><span class="day-meta day-n">${L.length} erledigt</span><button class="day-act" data-a="fold" data-k="done" aria-expanded="${open}">${open ? 'Zuklappen' : 'Ansehen'}</button></div>${open ? `<ul class="day-done">${L.map(([a, data, n, href]) => `<li>${a ? tdTick(a, data, a === 'day.checkin' ? n + ', ändern' : n + ', zurücknehmen', true) : `<span class="day-tick" aria-hidden="true"><i class="on">${ic('check')}</i></span>`}<a class="day-name" href="${href}">${esc(n)}</a></li>`).join('')}</ul>` : ''}</li>`;
  }

  function viewHeute() {
    const d = E.today(), eve = tdEvening(), wd = E.WD_LONG[E.weekday(d)], sub = eve ? '' : tdWeather(d);
    return `<div class="page day"><header class="page-head"><div><h1 class="page-title" title="${esc(E.fmtLong(d))}">${wd}${eve ? 'abend' : ''}</h1>${sub ? `<p class="page-sub">${esc(sub)}</p>` : ''}${tdAlerts(d)}</div></header>
      ${eve || wornOn(d) ? '' : tdFit(d)}
      <ul class="day-list">${tdRows(d)}${tdFood(d)}${tdDoneRow(d)}</ul>
      ${eve ? tdFit(E.addDays(d, 1)) : ''}</div>`;
  }

  const foldSet = (k, on) => { foldOpen(k); ui.open[k] = !!on; try { sessionStorage.setItem(FOLD_KEY, JSON.stringify(ui.open)); } catch (e) { /* storage blocked */ } };
  Object.assign(A, {
    'day.fit': el => { const v = el.dataset.v; if (v === 'reise') ui.tripSel = el.dataset.id; else ui.oday = v; location.hash = v === 'reise' ? '#/outfit/reisen' : '#/outfit'; },
    'day.good': el => { const d = el.dataset.d, x = hEdit(d), e = H.tzEntry(x, 'ganz'); e.sym = {}; e.none = true; H.syncDay(x); save(); render(); toast('Heute keine Beschwerden', () => { const y = hEdit(d), f = H.tzEntry(y, 'ganz'); f.none = false; H.syncDay(y); }); },
    'day.mood': el => { const d = el.dataset.d, x = hEdit(d), was = x.mood; x.mood = +el.dataset.v; save(); render(); toast((d === E.today() ? 'Befinden heute: ' : 'Befinden gestern: ') + x.mood + ' von 5', () => { hEdit(d).mood = was == null ? null : was; }); },
    'day.checkin': () => { foldSet('checkin', !foldOpen('checkin')); render(); const r = foldOpen('checkin') && document.querySelector('[data-row="checkin"]'); if (r) r.scrollIntoView({ block: 'nearest' }); },
    'day.food': () => { foldSet('food', !foldOpen('food')); render(); const f = foldOpen('food') && document.querySelector('[data-row="food"] .nf-in'); if (f) f.focus(); },
    // Stretched without the timer: the session offered counts as done
    'day.stretch': () => {
      const { P } = mobOffer(), day = MB.dayOf(new Date()), e = MB.entry(mobWhole({ art: 'halten', kind: 'abend', date: day, items: P.items, held: {}, did: {}, work: 0, kraft: 0, act: 0 })); if (!e) return;
      const L = S.training.routineLog; L.push(e); save(); render(); toast('Dehnen eingetragen: ' + minText(e.min), () => { const i = L.indexOf(e); if (i >= 0) L.splice(i, 1); });
    }
  });
