  // ---------- Heute (2.35, 2.36) – inserted into app.js at build time ----------
  // From the top: the full date, the field for everything (ui-line.js) and the weather, warnings, the outfit as a small figure (a tap shows it large), the short check-in, what
  // is due today, the three ways to train, what is done. Check-in and training always stay and can be changed (wish of 31.12.); of what
  // is due, only five rows show. From 18:00 on the weather is that of tomorrow, and what tomorrow asks for comes at the end (ui-ahead.js).
  // A row has a circle to tick or an icon, a name and at most one action. Where there is more to it, the name opens the row in place.
  const TD_MAX = 5; // rows of what is due shown at once
  const tdEvening = () => new Date().getHours() >= 18;
  const tdNum = n => (n < 0 ? 'minus ' : '') + Math.abs(n);
  function degs(lo, hi) { const a = Math.round(lo), b = Math.round(hi); return (a === b ? tdNum(a) : tdNum(a) + ' bis ' + tdNum(b)) + ' Grad'; }

  // ---------- Weather (2.36): now, the range of the day, when it gets wet, wind and sun. On office days home and office side by side ----------
  const wxKey = p => (p ? p.lat + ',' + p.lon : '');
  const sky = (c, night) => (c === 0 && !night ? 'Sonnig' : E.WMO(c).t);
  const skyIc = (c, night) => { const k = E.WMO(c).k; return ic(night && k === 'sun' ? 'moon' : night && k === 'suncloud' ? 'cloud' : k); };
  // One place: icon and degrees large, then always the same lines in the same order, so they stand side by side in two columns
  function wxPlace(w, x, nw, name, sun) {
    const code = nw && nw.code != null ? nw.code : x.code, night = !!(nw && nw.night), aw = nw ? null : E.dayWeather(w, x.d), felt = nw ? nw.a : aw ? aw.aDay : null, wind = nw && nw.wind != null ? nw.wind : null;
    const L = [[sky(code, night), felt != null ? 'gefühlt ' + WT.deg(felt) : ''].filter(Boolean).join(', '), nw ? WT.span(x.lo, x.hi) : '', WT.wetText(x), wind != null ? WT.windText(wind, x.gust) : WT.windText(x.wind, x.gust, true)].concat(sun || []);
    return `<div class="wx-p">${name ? `<h2 class="wx-n">${esc(name)}</h2>` : ''}<p class="wx-t">${skyIc(code, night)}<span class="num">${esc(nw && nw.t != null ? WT.deg(nw.t) : WT.span(x.lo, x.hi))}</span></p><ul class="wx-l">${L.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  }
  const wxNone = (name, t) => `<div class="wx-p">${name ? `<h2 class="wx-n">${esc(name)}</h2>` : ''}<p class="wx-l">${t}</p></div>`;
  function tdWeather(d) {
    const eve = tdEvening(), day = eve ? E.addDays(d, 1) : d, t = new Date(), from = eve ? 6 : t.getHours(), hs = S.settings.home, os = S.settings.office, ov = S.wardrobe.tempOverride[day];
    const own = ov != null && ov !== '' ? `<p class="wx-one">Fürs Outfit zählen ${tdNum(Math.round(+ov))} Grad, selbst gesetzt.</p>` : '';
    if (!hs) return `<section class="wx" aria-label="Wetter"><button class="link-btn wx-set" data-a="loc.open" data-k="home">Wohnort fürs Wetter eintragen</button>${own}</section>`;
    const at = d2 => (WX && WX.hk === wxKey(hs) ? WT.day(WX.home, d2, d2 === d ? t.getHours() : from) : null), x = at(day);
    if (!x) return `<section class="wx" aria-label="Wetter"><p class="wx-one">${ui.wxError ? 'Wetter gerade nicht erreichbar' : 'Wetter wird geladen'}</p>${own}</section>`;
    const office = E.dayType(S, day) === 'buero', two = office && !!os, now = WT.now(WX.home, WX.at, t), y = two && WX.ok === wxKey(os) ? WT.day(WX.office, day, from) : null;
    const ol = `Büro${office && !os ? '-Ort fürs Wetter eintragen' : ''}`, bright = eve || t.getHours() < 17, uv = bright ? WT.uvText(Math.max(x.uv || 0, (y && y.uv) || 0)) : '', sun = [WT.sunText(x.sun), uv].filter(Boolean).join(', ');
    const tn = eve && now && now.t != null ? at(d) : null, line = tn ? ['Jetzt ' + WT.deg(now.t), now.a != null ? 'gefühlt ' + WT.deg(now.a) : '', now.code != null ? sky(now.code, now.night).replace(/^./, c => c.toLowerCase()) : '', tn.wet.length ? WT.wetText(tn) : ''].filter(Boolean).join(', ') : '';
    return `${line ? `<p class="page-sub wx-now">${esc(line)}</p>` : ''}<section class="wx${two ? ' two' : ''}" aria-label="Wetter ${eve ? 'morgen' : 'heute'}">${eve ? `<h2 class="wx-day">Morgen, ${E.WD_LONG[E.weekday(day)]}</h2>` : ''}
      <div class="wx-c">${wxPlace(WX.home, x, eve ? null : now, two ? WT.short(hs.name) : '', two ? '' : sun)}${two ? (y ? wxPlace(WX.office, y, eve ? null : WT.now(WX.office, WX.at, t), WT.short(os.name)) : wxNone(WT.short(os.name), 'Wetter gerade nicht erreichbar')) : ''}</div>
      ${two && sun ? `<p class="wx-one">${esc(sun)}</p>` : ''}${tdOut(day)}${own}${office && !os ? `<button class="link-btn wx-set" data-a="loc.open" data-k="office">${ol}</button>` : ''}</section>`;
  }
  // The best time to go outside (2.40): around noon when he works at home, all day when he is off, never on office days. Only when it
  // stands out from the rest of the day, not while travelling and not while he should rest
  function outOf(day) {
    const k = E.dayType(S, day), t = new Date(), tl = areaOn('reisen') ? TR.todayLine(S, day) : null;
    if (!areaOn('raus') || k === 'buero' || !S.settings.home || !WX || WX.hk !== wxKey(S.settings.home) || (tl && tl.st === 'unterwegs') || /schonen|arzt/.test(H.warning(S, E.today()).level)) return null;
    return WT.outside(WX.home, day, Object.assign({ now: day === E.today() ? t.getHours() * 60 + t.getMinutes() : 0 }, k === 'ho' ? { lo: 660, hi: 930 } : { lo: 480, hi: 1230 }));
  }
  function tdOut(day) { const x = outOf(day); return x ? `<p class="wx-out">${ic(x.why === 'sonne' ? 'sun' : 'free')}<span>${esc(WT.outText(x))}</span></p>` : ''; }
  // Early warning, pollen and air only when they have something to say, one line each
  const alertLine = (c, i, t) => `<p class="day-alert ${c}">${ic(i)}<span>${t}</span></p>`;
  function warnLine(d) {
    const w = H.warning(S, d); if (w.level === 'ruhig') return '';
    return w.level === 'arzt' ? alertLine('wp-stop', 'alert', `<b>Bitte ärztlich abklären:</b> ${esc(w.red.join(', '))}. Bei Atemnot, Brustschmerz oder sehr hohem Fieber sofort die Praxis oder 116 117 anrufen, im Notfall 112. <a href="#/koerper/verlauf">Mehr dazu</a>`)
      : alertLine('wp-' + WARN_CLS[w.level], 'alert', `<b>${esc(H.LEVEL[w.level])}:</b> ${esc(warnReasons(w).slice(0, 2).join(', '))}. <a href="#/koerper/verlauf">Was jetzt hilft</a>`);
  }
  function tdAlerts(d) {
    const x = S.env && S.env.days[d]; let air = [];
    if (x && EV && !tdEvening()) {
      const sel = EV.sel(S), P = EV.pollen(x, sel), b = EV.aqiBand(x.aq);
      air = [P && P.max >= 2 ? 'Pollen: ' + EV.polText(x, 2, sel) : '', b && b.i >= 3 ? 'Luft ' + b.l : ''].filter(Boolean);
    }
    return warnLine(d) + waveLine(d) + (air.length ? alertLine('env-line', 'free', esc(air.join(', '))) : '');
  }

  // ---------- Outfit: the figure and one sentence; a tap shows it large (ui-figure.js) ----------
  const fitNames = o => { const L = [o.outer, ...o.tops.slice().reverse(), o.bottom, o.shoes].filter(Boolean).map(i => capF(i.label)); if (!o.outer && o.outerHint) L.unshift(o.outerHint); return L.length > 1 ? L.slice(0, -1).join(', ') + ' und ' + L[L.length - 1] : L.join(''); };
  // A coat would hide the photographed pieces, so they are shown without it
  const fitCoat = o => !!(o.outer || o.outerHint) && o.tops.some(t => ksCut(t, {})), fitBare = o => Object.assign({}, o, { outer: null, outerHint: null });
  const fitFig = (o, label) => FIG ? FIG.svg(fitCoat(o) ? fitBare(o) : o, { photo: ksCut, label }) : '';
  // What he wears on a day: on a trip from the suitcase, otherwise the suggestion
  function dayFit(d) {
    const tl = areaOn('reisen') ? TR.todayLine(S, d) : null, trip = tl && tl.st === 'unterwegs' ? tripPlan(tl.t).p.days.find(y => y.date === d) : null;
    return trip && trip.o ? { o: trip.o, trip: tl.t.id } : { o: suggestionFor(d).res.fav, trip: '' };
  }
  function tdFit(d) {
    const { o, trip } = dayFit(d), head = trip ? 'Aus dem Koffer' : ''; if (!o) return '';
    return `<button class="day-fit" data-a="fit.zoom" data-d="${d}" aria-haspopup="dialog"><span class="day-fig">${fitFig(o, 'Figur im Outfit für heute, groß zeigen')}</span><span class="day-fit-t">${head ? `<span class="day-fit-h">${esc(head)}</span>` : ''}<span class="day-fit-n">${esc(fitNames(o))}</span></span></button>`;
  }

  // ---------- Rows ----------
  const tdTick = (a, data, label, on) => `<button class="day-tick" data-a="${a}" ${data} aria-pressed="${!!on}" aria-label="${esc(label)}"><i>${ic('check')}</i></button>`;
  const tdIcon = k => `<span class="day-ic" aria-hidden="true">${ic(k)}</span>`;
  const tdAct = (a, label, data) => `<button class="day-act" data-a="${a}"${data ? ' ' + data : ''}>${label}</button>`;
  const tdLink = (href, label) => `<a class="day-act" href="${href}">${label}</a>`;
  // o: { id, lead, name (HTML), sub (HTML), href, tap: attributes for the link, act, more: () => HTML of the open row, body: HTML that always stands below }
  function tdRow(o) {
    const k = 'row:' + o.id, open = !!o.more && foldOpen(k), t = `${o.name}${o.sub ? `<span class="day-s">${o.sub}</span>` : ''}`;
    const name = o.more ? `<button class="day-name" data-a="fold" data-k="${esc(k)}" aria-expanded="${open}">${t}</button>` : o.href ? `<a class="day-name" href="${o.href}"${o.tap ? ' ' + o.tap : ''}>${t}</a>` : `<span class="day-name">${t}</span>`;
    const below = (o.body || '') + (open ? o.more() : '');
    return `<li class="day-row${pointed(o.id) ? ' point' : ''}" data-row="${esc(o.id)}"${o.note ? ` data-note="${o.note}"` : ''}><div class="day-line">${o.lead}${name}${o.act || ''}</div>${below ? `<div class="day-more">${below}</div>` : ''}</li>`;
  }
  const howHtml = t => `${t.how ? `<p class="how-text">${esc(t.how)}</p>` : ''}${t.with ? `<p class="how-with">Womit: ${esc(t.with)}</p>` : ''}`;
  function tdCare(x, d) {
    const t = x.t, late = -x.d.diff;
    return tdRow({ id: 'care-' + t.id, lead: tdTick('care.done', `data-id="${t.id}" data-d="${d}"`, t.name + ' erledigt'), name: esc(t.name), sub: late > 1 ? 'seit ' + late + ' Tagen fällig' : '',
      more: () => `${howHtml(t)}<div class="row wrap day-opts"><button class="btn sm quiet" data-a="care.skip" data-id="${t.id}">Diesmal auslassen</button><button class="btn sm quiet" data-a="care.off" data-id="${t.id}">Nicht mehr erinnern</button></div>` });
  }
  // Coming from a message the row says in words what the circle does
  const tdTook = (id, a, data, word) => pointed(id) ? tdAct(a, word, data) : '';
  const tdMed = (x, d) => tdRow({ id: 'med-' + x.m.id + '-' + x.t, lead: tdTick('med.take', `data-id="${x.m.id}" data-t="${x.t}" data-d="${d}"`, x.m.name + ' um ' + x.t + ' eingenommen'), name: esc(x.m.name), sub: esc([(d < E.today() ? 'gestern, ' : '') + RM.show(x.t) + ' Uhr', x.m.dose].filter(Boolean).join(', ')),
    act: tdTook('med-' + x.m.id + '-' + x.t, 'med.take', `data-id="${x.m.id}" data-t="${x.t}" data-d="${d}"`, 'Eingenommen'),
    more: () => `${x.m.note ? `<p class="how-text">${esc(capF(x.m.note))}</p>` : ''}<div class="row wrap day-opts"><button class="btn sm quiet" data-a="med.skip" data-id="${x.m.id}" data-t="${x.t}" data-d="${d}">Heute auslassen</button><a class="btn sm quiet" href="#/koerper/arzt/medikamente">Medikamente</a></div>` });

  // A daily reminder: „Vitamin D und Kreatin“, „Magnesium“ (2.36.1)
  const tdRem = ({ x, d }) => { const data = `data-id="${esc(x.id)}" data-d="${d}"`, word = RM.verb(x.text); return tdRow({ id: 'rem-' + x.id, lead: tdTick('rem.take', data, x.text + ' ' + word.toLowerCase()), name: esc(x.text), sub: (d < E.today() ? 'gestern, ' : '') + RM.show(x.t) + ' Uhr', act: tdTook('rem-' + x.id, 'rem.take', data, word),
    more: () => `<div class="row wrap day-opts"><button class="btn sm quiet" data-a="rem.skip" ${data}>Heute auslassen</button><button class="btn sm quiet" data-a="rm.edit" data-id="${esc(x.id)}">Erinnerung ändern</button></div>` }); };

  // ---------- „Wie geht’s dir?“ (wish of 31.12., before that K91): six values with one tap each, always there; tapping a chosen one takes it back ----------
  // The word for the number says which end is which. Sleep and breath are about today; before 11:00 energy, stress and mood look back
  // on yesterday (K15), which stands next to them
  const CK_WORD = { sleepQ: ['unruhig', 'eher unruhig', 'mittel', 'gut', 'erholsam'], energy: ['leer', 'wenig', 'mittel', 'gut', 'voll da'], stress: ['ruhig', 'wenig', 'mittel', 'hoch', 'sehr hoch'], mood: ['schlecht', 'mäßig', 'mittel', 'gut', 'sehr gut'] };
  const CK_SLEEP = 7; // where the hours start while nothing is entered (or at the value from Google Health)
  const ckRow = (k, label, note, cells, below, cls) => `<div class="ck-row" data-ck="${k}"><span class="ck-l" id="ck-${k}">${label}${note ? `<span class="ck-w">${esc(note)}</span>` : ''}</span><div class="ck-t${cls ? ' ' + cls : ''}" role="group" aria-labelledby="ck-${k}">${cells}</div>${below ? `<div class="ck-b">${below}</div>` : ''}</div>`;
  function ckScale(k, label, d, when) {
    const v = (hday(d) || {})[k], W = CK_WORD[k];
    return ckRow(k, label, [when, v != null ? W[v - 1] : ''].filter(Boolean).join(' '), W.map((w, i) => `<button data-a="hc.set" data-d="${d}" data-k="${k}" data-v="${i + 1}" aria-pressed="${v === i + 1}" aria-label="${i + 1} von 5, ${w}">${i + 1}</button>`).join(''));
  }
  function tdCheck(d) {
    const x = hday(d) || { sym: {}, meas: [], f: {} }, early = new Date().getHours() < 11, md = early ? E.addDays(d, -1) : d, when = early ? 'gestern' : '';
    const set = x.sleepH != null, h = set ? x.sleepH : x.gh && x.gh.sleepH != null ? x.gh.sleepH : CK_SLEEP, step = (v, l, i) => `<button data-a="hc.step" data-d="${d}" data-k="sleepH" data-v="${v}" aria-label="${l}">${ic(i)}</button>`;
    const hours = `${step(-0.5, 'Eine halbe Stunde weniger', 'minus')}<button class="ck-h num" data-a="hc.set" data-d="${d}" data-k="sleepH" data-v="${h}" aria-pressed="${set}" aria-label="${n0(h)} Stunden geschlafen">${n0(h)} h</button>${step(0.5, 'Eine halbe Stunde mehr', 'plus')}`;
    const air = ['Frisch', 'Geht so', 'Schlecht'].map((w, i) => `<button data-a="hc.breath" data-d="${d}" data-v="${i}" aria-pressed="${x.breath === i}">${esc(w)}</button>`).join('');
    return `<section class="ck" data-row="checkin" aria-labelledby="ck-h"><h2 class="ck-title" id="ck-h">Wie geht’s dir?</h2>
      ${ckRow('sleepH', 'Schlaf', '', hours, ghSleepLine(d, x), 'h')}${ckScale('sleepQ', 'Schlafqualität', d, '')}${ckScale('energy', 'Energie', md, when)}${ckScale('stress', 'Stress', md, when)}${ckRow('breath', 'Atem', '', air, hungerChip(d, x), 'w')}${ckScale('mood', 'Befinden', md, when)}
      ${expRow()}${tdFeel(d, x)}</section>`;
  }
  // Complaints only after a tap on „Spürst du was?“; the circle before it says no, nothing
  function tdFeel(d, x) {
    const P = H.parts(x), none = P.length > 0 && P.every(p => p.none), has = P.length > 0 && !none, open = foldOpen('sym'), tz = tzSel(d), e = H.entry(x, tz) || tzEmpty, others = P.filter(p => p.k !== tz), part = p => (p.k === 'ganz' ? '' : tzLabel(p.k) + ': ') + H.entryText(p);
    const say = none ? 'Keine Beschwerden' : P.map(part).map(capF).join('. ');
    return `<div class="ck-feel" data-row="sym"><div class="day-line">${has ? tdIcon('alert') : tdTick('day.good', `data-d="${d}"`, 'Nein, keine Beschwerden', none)}<button class="day-name" data-a="fold" data-k="sym" aria-expanded="${open}"><span class="grow">Spürst du was?${say ? `<span class="day-s">${esc(say)}</span>` : ''}</span><span class="fold-chev" aria-hidden="true">${ic('chev')}</span></button></div>
      ${open ? `<div class="day-more">${tzSeg(d, x, tz)}${noneChip(d, tz, e)}<div class="schips">${H.QUICK.concat(Object.keys(e.sym || {}).filter(k => e.sym[k] && !k.startsWith('bm:') && !H.QUICK.includes(k))).map(k => symChip(d, k, e.sym[k], tz)).join('')}</div>
        ${others.length ? `<p class="small ink2 tz-other">Heute schon: ${esc(others.map(part).join('. '))}.</p>` : ''}<a class="link-btn small" href="#/koerper/tag">Alle Beschwerden und frühere Tage</a></div>` : ''}</div>`;
  }

  // ---------- Training (wish of 31.12.): three rows that always stay, on Heute and on the page Training, each with the program that is next ----------
  const TRAIN = { gym: 'Training im Fitnessstudio', home: 'Training zuhause', stretch: 'Dehnen und Mobilität' };
  const trMark = `<span class="day-tick" aria-hidden="true"><i class="on">${ic('check')}</i></span>`;
  const trDone = (d, home) => S.training.sessions.filter(s => !s.imported && s.date === d && (s.plan === 'home') === home).slice(-1)[0] || null;
  const trLive = () => (mobLive() && mobLive().art !== 'warm' ? mobLive() : null);
  // Warned („Schonen“, „Bitte ärztlich abklären“): no start, only „heute schonen“; stretching stays, gently, unless a doctor should look first
  const trRest = d => /schonen|arzt/.test(H.warning(S, d).level);
  // A training of either kind: running, done today, or what is next. page: on Training itself, where the home workout opens in place
  function trRow(d, home, page) {
    const a = S.training.active, name = TRAIN[home ? 'home' : 'gym'], id = home ? 'home' : 'training', icon = tdIcon(home ? 'home' : 'training'), there = home ? (page ? { more: () => homeBuilder(a ? '' : trDone(d, true) ? 'Noch einmal starten' : trRest(d) ? 'Trotzdem starten' : '') } : { href: '#/training//home' }) : { href: '#/training' };
    if (a && (a.plan === 'home') === home) return tdRow({ id, lead: icon, name, sub: esc(trName(a.name)) + ', läuft seit ' + minText(Math.round((Date.now() - a.start) / 60000)), href: '#/training/session', act: tdLink('#/training/session', 'Fortsetzen') });
    const s = trDone(d, home); if (s) return tdRow(Object.assign({ id, lead: trMark, name, sub: esc(trName(s.name)) + ', ' + minText(+s.minutes || 0) + ', erledigt', act: tdAct('summary.open', 'Ansehen', `data-id="${s.id}"`) }, there));
    const tired = trRest(d), easy = H.warning(S, d).level === 'achtung' ? ', lieber locker' : '';
    if (home) { const h = homeNow(); return tdRow(Object.assign({ id, lead: icon, name, sub: esc(H.HOME_FOCUS[h.focus]) + (tired ? ', heute schonen' : ', ' + h.min + ' Minuten' + easy), act: tired || a ? '' : tdAct('home.start', 'Starten') }, there)); }
    const p = S.training.plans.find(x => x.id === E.nextPlan(S)); if (!p || !p.items.length) return tdRow(Object.assign({ id, lead: icon, name, sub: 'Noch kein Plan' }, there));
    const T = todayPlan(p);
    return tdRow(Object.assign({ id, lead: icon, name, sub: esc(p.name) + (tired ? ', heute schonen' : (T.items.length ? ', etwa ' + Math.round(T.secs / 60) + ' Minuten' : '') + easy), act: tired || a ? '' : tdAct('session.start', 'Starten', `data-plan="${esc(p.id)}"`) }, there));
  }
  const trName = n => String(n || '').replace(/^Heimtraining, /, '').replace(/ \d+ Min\.$/, ''); // home sessions carry their name in full
  function trStretch(d, page) {
    const a = trLive(), now = new Date(), day = MB.dayOf(now), id = 'stretch', name = TRAIN.stretch, icon = tdIcon('stretch'), href = '#/training/zuhause';
    if (a) return tdRow({ id, lead: icon, name, sub: 'Angefangen, ' + minText(Math.round((a.work || 0) / 60)) + ' gehalten', href: '#/training/dehnen', act: tdLink('#/training/dehnen', 'Fortsetzen') });
    const L = MB.doneOn(S, day); if (L.length) return tdRow({ id, lead: trMark, name, sub: minText(L.reduce((n, r) => n + (+r.min || 0), 0)) + ', erledigt', href });
    if (H.warning(S, E.today()).level === 'arzt') return tdRow({ id, lead: icon, name, sub: 'heute schonen', href });
    const { P, min, late } = mobOffer(); if (!P.items.length) return tdRow({ id, lead: icon, name, href });
    const o = { id, lead: icon, name, sub: esc(P.min + ' Minuten, ' + mobNames(P)) + (mobGentle() ? ', nur sanft' : ''), act: S.training.active ? '' : tdAct('mob.go', 'Starten') };
    if (page) return tdRow(Object.assign(o, { href }));
    return tdRow(Object.assign(o, { more: () => `<p class="small ink2">${esc(MB.reason(S, day, P))}${late ? ' Kurz vor deiner Bettzeit reichen ' + P.min + ' Minuten.' : ''}${mobGentle() ? ' Heute nur sanft, ohne Kräftigen.' : ''}${mobExp(day) && P.min >= 8 ? ' Zählt für dein Experiment.' : ''}</p>
        <div class="row wrap day-opts"><button class="btn sm quiet" data-a="mob.less">${min > 3 ? 'Kürzer' : 'Länger'}</button><button class="btn sm quiet" data-a="mob.other">Anderes</button><button class="btn sm quiet" data-a="day.stretch">Schon gemacht</button></div>${checkAsk(day)}` }));
  }
  const tdTrain = d => `<ul class="day-list day-train" aria-label="Training">${trRow(d, false)}${trRow(d, true)}${trStretch(d)}</ul>`;

  // One check-up at a time, unless an appointment for it is planned already
  function tdDoctor(d) {
    const up = S.health.appts.filter(a => !a.done && a.date >= d), out = [];
    up.filter(a => a.date <= E.addDays(d, 1)).sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1).forEach(a => { const x = docById(a.doc) || { title: 'Arzt', name: '' };
      out.push([1, tdRow({ id: 'appt-' + a.id, lead: tdIcon('doc'), name: esc(x.title) + ' ' + E.fmtRel(a.date) + (a.time ? ' um ' + esc(RM.show(a.time)) : ''), sub: esc([x.name, a.reason].filter(Boolean).join(', ')), href: '#/koerper/arzt' })]); });
    fuOpen(d).slice(0, 1).forEach(f => out.push([5, tdRow({ id: 'fu-' + f.id, lead: tdTick('fu.done', `data-id="${f.id}"`, f.text + ' erledigt'), name: esc(f.text), sub: f.by < d ? 'offen seit ' + E.fmtDate(f.by) : 'bis ' + E.fmtDate(f.by) })]));
    const v = vsOpen(d).filter(x => !up.some(a => a.vs === x.v.id))[0];
    if (v) out.push([5, tdRow({ id: 'vs-' + v.v.id, lead: tdIcon('cal'), name: esc(v.v.name), sub: 'fällig seit ' + E.fmtDate(v.du.date), act: tdLink('#/koerper/arzt', 'Planen'),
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
      more: () => `<ul class="rm-list">${rmLines(S.remind).map(([t, y]) => `<li><span class="num">${t}</span>${esc(y)}</li>`).join('')}</ul><div class="row wrap day-opts"><a class="btn sm quiet" href="#/einstellungen/erinnerungen">Zeiten ändern</a><button class="btn sm quiet" data-a="dismiss" data-k="push">Nicht mehr zeigen</button></div>` })]);
    return out;
  }
  // What is due, each with its weight: when there is more than fits, the lightest wait behind „weitere“
  function tdRows(d) {
    const h = new Date().getHours(), soon = pad2(Math.min(23, h + 2)) + ':' + (h > 21 ? '59' : pad2(new Date().getMinutes())), R = [], add = (p, x) => { if (x) R.push([p, x]); };
    if (h < 4) { const y = E.addDays(d, -1); medsDue(y).filter(x => !x.done && x.t >= '18:00').forEach(x => add(1, tdMed(x, y))); }
    medsDue(d).filter(x => !x.done && x.t <= soon).forEach(x => add(1, tdMed(x, d)));
    remDue(d).forEach(x => add(1, tdRem(x)));
    const doc = tdDoctor(d), notes = tdNotes();
    doc.filter(x => x[0] < 2).concat(notes.filter(x => !x[0])).forEach(x => add(...x));
    E.dueList(S, d).forEach((x, i) => add(i < 2 ? 2 : 6, tdCare(x, d)));
    const trip = areaOn('reisen') ? TR.todayLine(S, d) : null; if (trip) add(trip.st === 'unterwegs' || trip.inDays < 2 ? 1 : 3, tdTrip(trip));
    doc.filter(x => x[0] >= 2).concat(notes.filter(x => x[0])).forEach(x => add(...x));
    if (areaOn('rueckblick')) { add(3, monthToday(d)); add(3, reviewToday(d)); }
    // In the evening what needs a surgery to be open waits as well
    const L = R.map((x, i) => [x[0], i]).filter(x => !tdEvening() || x[0] < 5), few = L.length <= TD_MAX + (L.length === R.length ? 1 : 0);
    if (foldOpen('rest') || (few && L.length === R.length)) return R.map(x => x[1]).join('');
    const keep = new Set(L.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, TD_MAX).map(x => x[1])), n = R.length - keep.size;
    return R.filter((x, i) => keep.has(i)).map(x => x[1]).join('') + `<li class="day-row"><div class="day-line"><button class="day-name day-rest" data-a="fold" data-k="rest" aria-expanded="false">${n === 1 ? 'Noch ein Punkt' : n + ' weitere'}</button></div></li>`;
  }
  // What is done today, each with the way back where there is one; check-in and training show it in their own rows
  function tdDone(d) {
    const L = [];
    if (tdEvening() && (S.ready || {})[E.addDays(d, 1)]) L.push(['ahead.ready', `data-d="${E.addDays(d, 1)}"`, 'Morgen liegt bereit', '#/heute/morgen']);
    if (wornOn(d)) L.push(['wear.undo', `data-d="${d}"`, 'Outfit getragen', '#/outfit']);
    medsDue(d).filter(y => y.done).forEach(y => L.push(['med.take', `data-id="${y.m.id}" data-t="${y.t}" data-d="${d}"`, y.m.name + ' ' + y.t + (y.skip ? ', ausgelassen' : ''), '#/koerper/arzt/medikamente']));
    if (rmOnHere()) S.remind.list.filter(x => x.id in (S.remind.done[d] || {})).forEach(x => L.push(['rem.take', `data-id="${esc(x.id)}" data-d="${d}"`, x.text + (S.remind.done[d][x.id] ? '' : ', ausgelassen'), '#/einstellungen/erinnerungen']));
    S.grooming.tasks.filter(t => S.grooming.last[t.id] === d).forEach(t => L.push([((S.grooming.was || {})[t.id] || {}).d === d ? 'care.undo' : '', `data-id="${t.id}"`, t.name, '#/koerper/pflege']));
    S.training.runs.filter(r => r.date === d).forEach(r => L.push(['', '', 'Laufen, ' + minText(+r.min), '#/training/verlauf']));
    return L;
  }
  function tdDoneRow(d) {
    const L = tdDone(d); if (!L.length) return '';
    const open = foldOpen('done');
    return `<li class="day-row" data-row="done"><div class="day-line"><span class="day-meta day-n">${L.length} erledigt</span><button class="day-act" data-a="fold" data-k="done" aria-expanded="${open}">${open ? 'Zuklappen' : 'Ansehen'}</button></div>${open ? `<ul class="day-done">${L.map(([a, data, n, href]) => `<li>${a ? tdTick(a, data, n + ', zurücknehmen', true) : `<span class="day-tick" aria-hidden="true"><i class="on">${ic('check')}</i></span>`}<a class="day-name" href="${href}">${esc(n)}</a></li>`).join('')}</ul>` : ''}</li>`;
  }

  function viewHeute(sub) {
    if (sub === 'morgen') return viewAhead();
    const d = E.today(), eve = tdEvening(), due = tdRows(d) + tdDoneRow(d), live = !!(S.training.active || trLive());
    return `<div class="page day"><header class="day-head"><a class="icon-btn day-set" href="#/einstellungen" aria-label="Einstellungen" title="Einstellungen">${ic('settings')}</a><h1 class="page-title">${E.WD_LONG[E.weekday(d)]}</h1><p class="page-sub">${esc(E.fmtDate(d))}</p>${lineBar()}${tdWeather(d)}${tdAlerts(d)}</header>
      ${live ? tdTrain(d) : ''}${eve || wornOn(d) ? '' : tdFit(d)}${tdCheck(d)}
      ${due ? `<ul class="day-list day-due">${due}</ul>` : ''}${live ? '' : tdTrain(d)}
      ${eve ? tdAhead(E.addDays(d, 1)) : ''}</div>`;
  }

  const foldSet = (k, on) => { foldOpen(k); ui.open[k] = !!on; try { sessionStorage.setItem(FOLD_KEY, JSON.stringify(ui.open)); } catch (e) { /* storage blocked */ } };
  Object.assign(A, {
    // No complaints, for the whole day; a second tap takes it back
    'day.good': el => { const x = hEdit(el.dataset.d), P = H.parts(x), e = H.tzEntry(x, 'ganz'); if (P.length && P.every(p => p.none)) P.forEach(p => { H.tzEntry(x, p.k).none = false; }); else { e.sym = {}; e.none = true; } H.syncDay(x); save(); render(); },
    // Stretched without the timer: the session offered counts as done
    'day.stretch': () => {
      const { P } = mobOffer(), day = MB.dayOf(new Date()), e = MB.entry(mobWhole({ art: 'halten', kind: 'abend', date: day, items: P.items, held: {}, did: {}, work: 0, kraft: 0, act: 0 })); if (!e) return;
      const L = S.training.routineLog; L.push(e); save(); render(); toast('Dehnen eingetragen: ' + minText(e.min), () => { const i = L.indexOf(e); if (i >= 0) L.splice(i, 1); });
    }
  });
