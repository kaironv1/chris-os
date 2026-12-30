  // ---------- Dehnen und Mobilität (2.32, K84 bis K86) – inserted into app.js at build time ----------
  // Rules and exercises in mob.js (window.Mob), the drawn figure in pose.js (window.Pose). Here: the suggestion in the evening
  // (K85: before going to sleep), the timer with figure and voice, putting a session together, minutes per zone, focus.
  // The running session lives in S.mob.active and survives a reload; only what was really held goes into the log.
  const MB = window.Mob, PO = window.Pose;
  ui.mob = { art: 'halten', min: 10, zones: null, n: 0 };
  ui.mobCard = null; // length chosen on the card, for this evening only: { min, day }
  // on: the time runs; fin: what the finish page shows; only: opened without the fingerprint for the timer alone (lock.js)
  const mb = { on: false, timer: null, last: 0, raf: 0, paint: 0, t0: 0, ten: false, said: '', fin: null, only: false };
  const mobLive = () => (S && S.mob && S.mob.active) || null;
  const mobGentle = () => /schonen|arzt/.test(H.warning(S, E.today()).level);
  const mobPlan = o => MB.build(S, Object.assign({ day: MB.dayOf(new Date()), gentle: mobGentle() }, o));
  const mobGoal = () => (S.settings.goals || {}).routine || 0;
  const mobNames = P => MB.list(P.zones.slice(0, 2).map(MB.zoneName));
  const fmtSec = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const mobDose = it => (it.n > 1 ? it.n + ' × ' : '') + it.sec + ' s' + (it.side ? ' je Seite' : '');
  const mobName = it => it.name || (MB.ex(it.ex) || {}).n || 'Übung';
  // Long German words break at their joint, not anywhere, in the narrow tiles
  const SOFT = /(Halb|Schritt|Brust|Handtuch|Vierfüßler|Schulter|Ausfall|Schmetter|zurück|Waden|Stuhl|Bauch|Bein|Kind|Hüft|Arm|Tür|Seit)(?=(?:kniestand|stellung|dehnung|rolle|stand|blätter|schritt|ling|schieben|heben|lehne|lage|rückseite|pendel|haltung|kreisen|beuger|rahmen))/g;
  const soft = t => esc(t).replace(SOFT, '$1&shy;');
  const poseStill = (id, label, cls) => PO.has(id) ? PO.svg(id, 1, { flip: PO.flip(id, 0), label, cls }) : '';

  // ---------- Voice: only one that lives on the device, so nothing is sent anywhere ----------
  // Android lists its voices late or not at all; then the phone's own German voice speaks. In the office the session is silent
  // unless he switches it on.
  const VOICE = { v: null, u: null, t: 0 };
  function voicePick() {
    const sy = window.speechSynthesis; if (!sy || !window.SpeechSynthesisUtterance) return { ok: false, why: 'fehlt' };
    const all = sy.getVoices() || [], de = all.filter(v => /^de([-_]|$)/i.test(v.lang || '')), own = de.filter(v => v.localService !== false);
    if (own.length) { VOICE.v = own.find(v => /^de[-_]DE/i.test(v.lang)) || own[0]; return { ok: true }; }
    VOICE.v = null;
    return !all.length && DEVICE === 'handy' ? { ok: true } : { ok: false, why: de.length ? 'netz' : 'keine' };
  }
  const voiceOn = a => (a && a.art === 'buero' ? !!a.loud : S.mob.prefs.voice !== false);
  function speak(t, o) {
    if (!voicePick().ok) return null;
    try {
      const sy = window.speechSynthesis, busy = sy.speaking || sy.pending; clearTimeout(VOICE.t); if (busy) sy.cancel();
      const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; if (VOICE.v) u.voice = VOICE.v; u.rate = 0.96;
      if (o && o.start) u.onstart = o.start;
      VOICE.u = u; // kept: Chrome drops an utterance nobody holds, and on Android one that comes right after cancel()
      if (busy) VOICE.t = setTimeout(() => sy.speak(u), 90); else sy.speak(u);
      return u;
    } catch (e) { return null; }
  }
  const mobSay = t => { if (voiceOn(mobLive())) speak(t); };
  const mobHush = () => { clearTimeout(VOICE.t); try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* no voice here */ } };
  // silent (office): only felt, also when sound and vibration are off for the rests in the gym, as nothing else tells the change
  function beepShort(silent) {
    if (!S.settings.sound && !silent) return;
    if (!silent) try { const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.2, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.15); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.18); setTimeout(() => ac.close(), 500); } catch (e) { /* no audio */ }
    if (navigator.vibrate) navigator.vibrate(120);
  }

  // ---------- Running session ----------
  const mobSteps = a => MB.steps(a.items, MB.slow(S));
  const mobStep = a => mobSteps(a)[a.k] || null;
  function mobStart(P, o) {
    o = o || {};
    if (!P.items.length) { toast('Heute bleibt keine passende Übung übrig.'); return; }
    const now = new Date(), art = o.art || P.art;
    const a = S.mob.active = { art, kind: art === 'haltung' || art === 'buero' ? art : MB.kindOf(now), title: o.title || 'Dehnen', date: MB.dayOf(now), start: Date.now(), items: P.items, zones: P.zones || [], k: 0, ph: 'vor', left: 0, held: {}, did: {}, work: 0, kraft: 0, act: 0, upd: Date.now() };
    a.left = mobSteps(a)[0].gap; mb.fin = null; mb.said = ''; mb.ten = false;
    save(true); closeDialog(); location.hash = '#/training/dehnen'; mobFresh();
    if (o.go === false) { mb.on = false; render(); } else mobRun(true);
  }
  // The figure starts its movement anew with every step
  const mobFresh = () => { mb.t0 = performance.now(); };
  function mobRun(on) {
    const a = mobLive(); clearInterval(mb.timer); mb.on = !!(on && a);
    if (mb.on) { mb.last = Date.now(); mb.timer = setInterval(mobTick, 200); if (a.ph === 'vor') mobAnnounce(a); else mobFresh(); wakeOn(); }
    else { mobHush(); mb.said = ''; if (a) { a.upd = Date.now(); save(true); } } // after a break it says again what comes
    render();
  }
  // Before each step: name, side and one hint; then only what changes
  function mobAnnounce(a) {
    const st = mobStep(a), key = a.k + '/' + (a.items[st.i] || {}).ex; if (mb.said === key) return; mb.said = key;
    const it = a.items[st.i], x = MB.ex(it.ex), side = MB.sideText(it.ex, st.s), first = !st.r && !st.s;
    const dot = t => (t ? t.replace(/[.!?]$/, '') + '. ' : '');
    if (first) mobSay((a.k ? 'Nächste Übung: ' : '') + dot((x && !it.name && x.sn) || mobName(it)) + dot(side) + (x ? x.say : ''));
    else if (st.s === 1) mobSay('Seite wechseln. ' + dot(side));
    else mobSay((st.r + 1 === it.n && it.n > 2 ? 'Letzte Runde. ' : (st.r + 1) + '. Runde. ').replace('2. Runde', 'Zweite Runde') + dot(side));
  }
  // What was held: per zone and side for stretches, all of it as time, strengthening apart
  function mobCredit(a, st, sec) {
    const it = a.items[st.i], x = MB.ex(it.ex);
    a.work += sec; a.did[it.ex || it.name] = (a.did[it.ex || it.name] || 0) + sec;
    if (x && x.art === 'kraft') a.kraft += sec;
    if (x && x.art === 'halten' && x.z) { const h = a.held[x.z] = a.held[x.z] || [0, 0]; if (st.s == null) { h[0] += sec; h[1] += sec; } else h[st.s] += sec; }
  }
  function mobTick() {
    const a = mobLive(); if (!a || !mb.on) { clearInterval(mb.timer); mb.on = false; return; }
    const now = Date.now(), dt = Math.min(1.5, Math.max(0, (now - mb.last) / 1000)), st = mobStep(a); mb.last = now;
    if (!st) { mobFinish(); return; }
    if (a.ph === 'halt') mobCredit(a, st, Math.min(dt, a.left));
    a.left -= dt; a.act += dt; a.upd = now;
    if (a.ph === 'halt' && !mb.ten && a.left <= 10 && st.sec >= 30) { mb.ten = true; mobSay('Noch 10 Sekunden.'); }
    if (a.left <= 0) { mobAdvance(a, st); return; }
    mobTime(a, st);
  }
  function mobAdvance(a, st) {
    const steps = mobSteps(a);
    if (a.ph === 'vor') { a.ph = 'halt'; a.left = st.sec; mb.ten = false; beepShort(a.art === 'buero' && !a.loud); if (!S.settings.sound) mobSay('Und los.'); }
    else if (a.k + 1 >= steps.length) { mobFinish(true); return; }
    else { a.k++; a.ph = 'vor'; a.left = steps[a.k].gap; beepShort(a.art === 'buero' && !a.loud); mobAnnounce(a); }
    mobFresh(); save(true); render();
  }
  // All of it at once: "Schon erledigt" in the timer, or ticked off in the list of the posture routine
  const mobWhole = a => { mobSteps(a).forEach(s => { mobCredit(a, s, s.sec); a.act += s.sec + s.gap; }); return a; };
  function mobTicked(k, on) {
    const items = mobRoutine(k).items.filter((it, i) => !on.length || on.includes(i)), date = E.today();
    return MB.entry(mobWhole({ art: k, kind: k, date, items, held: {}, did: {}, work: 0, kraft: 0, act: 0 })) || { date, id: k };
  }
  // Moves to a step by hand; what was held so far stays counted
  function mobTo(k, ph) {
    const a = mobLive(); if (!a) return; const steps = mobSteps(a);
    if (k >= steps.length) { mobFinish(); return; }
    a.k = Math.max(0, k); a.ph = ph || 'vor'; a.left = a.ph === 'vor' ? steps[a.k].gap : steps[a.k].sec; mb.ten = false; mobFresh();
    if (mb.on && a.ph === 'vor') { mb.said = ''; mobAnnounce(a); } else if (mb.on) mobHush();
    save(true); render();
  }
  function mobFinish(whole) {
    const a = mobLive(); if (!a) return;
    clearInterval(mb.timer); mb.on = false; wakeOff();
    const e = MB.entry(a);
    S.mob.active = null;
    if (e) { S.training.routineLog.push(e); Object.keys(a.did).forEach(id => { if (MB.ex(id) && a.did[id] >= 15) S.mob.last[id] = a.date; }); if (a.art === 'halten') MB.keepFocus(S, a.date); }
    mb.fin = { e, a, feel: '' };
    save(); if (whole) { if (a.art !== 'buero' || a.loud) beep(); if (voiceOn(a)) speak('Geschafft.' + (a.kind === 'abend' ? ' Schlaf gut.' : '')); else mobHush(); } else mobHush();
    render();
  }
  // A session left lying (app closed, phone put away) goes into the log with what was held, two hours later
  function mobTidy() {
    const a = mobLive(); if (!a || mb.on || Date.now() - (a.upd || a.start) < 2 * 3600e3) return;
    const e = MB.entry(a); S.mob.active = null;
    if (e) { S.training.routineLog.push(e); toast('Dehnen von ' + E.fmtRel(a.date) + ' eingetragen: ' + minText(e.min) + '.'); }
    save();
  }

  // ---------- Changes during the session ----------
  function mobSwap(easier) {
    const a = mobLive(), st = a && mobStep(a); if (!st) return;
    const it = a.items[st.i], x = MB.ex(it.ex), y = MB.alternative(S, it, { day: a.date, used: a.items.map(i => i.ex), office: a.art === 'buero', easier });
    if (!y) {
      if (easier && x && x.e) { it.easy = true; save(true); render(); mobSay('Leichter: ' + x.e); return; }
      toast(easier ? 'Leichter gibt es hier nicht. Geh weniger weit in die Dehnung.' : 'Dafür gibt es hier keine andere Übung.'); return;
    }
    const base = mobSteps(a).findIndex(s => s.i === st.i), was = it.side;
    a.items = a.items.slice(); a.items[st.i] = { ex: y.id, n: it.n, sec: a.art === 'buero' ? Math.min(30, y.sec) : y.sec, side: !!y.sd };
    if (easier && x && x.z) S.mob.level[x.z] = 1;
    mobTo(base + st.r * (y.sd ? 2 : 1) + (y.sd && was && st.s ? 1 : 0));
  }
  // "Zwickt": the exercise is gone, its zone is out for today, later exercises for it as well
  function mobOuch() {
    const a = mobLive(), st = a && mobStep(a); if (!st) return;
    const x = MB.ex(a.items[st.i].ex), z = x && x.art !== 'kraft' ? x.z : '', at = st.i;
    if (z) S.mob.out[z] = a.date;
    a.items = a.items.filter((it, i) => i < at || (i > at && !(z && (MB.ex(it.ex) || {}).z === z && (MB.ex(it.ex) || {}).art !== 'kraft')));
    const k = mobSteps(a).findIndex(s => s.i >= at);
    toast((z ? MB.zoneName(z) + ' bleibt für heute raus. ' : 'Die Übung ist raus. ') + 'Bei stechendem Schmerz, Kribbeln oder Taubheit hör auf; hält es an, lass es ärztlich oder physiotherapeutisch abklären.', null, { ms: 9000, icon: 'alert' });
    if (k < 0) mobFinish(); else mobTo(k);
  }

  // ---------- Figure in motion ----------
  const mobCalm = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const mobQ = (id, ph, t) => mobCalm() ? 1 : PO.at(id, t, ph);
  function poseLive(id, side, ph, label) {
    if (!PO.has(id)) return '';
    return PO.svg(id, mobQ(id, ph, (performance.now() - mb.t0) / 1000), { flip: PO.flip(id, side), label, attr: `data-pose="${id}" data-ph="${ph}" data-flip="${PO.flip(id, side) ? 1 : 0}" data-live="1"` });
  }
  function mobPaint() {
    mb.raf = 0;
    const els = document.querySelectorAll('[data-pose]'); if (!els.length || document.hidden) return;
    const now = performance.now();
    if (now - mb.paint > 32) {
      mb.paint = now;
      els.forEach(el => {
        const { pose: id, ph } = el.dataset, live = el.dataset.live === '1';
        if (live && ph === 'halt' && !mb.on) return; // paused in the middle of a stretch: stand still
        el._t = el._t || now;
        const q = mobQ(id, ph, (now - (live ? mb.t0 : el._t)) / 1000);
        if (el._q != null && Math.abs(q - el._q) < 0.004) return;
        el._q = q; el.innerHTML = PO.inner(id, q, { flip: el.dataset.flip === '1' });
      });
    }
    mb.raf = requestAnimationFrame(mobPaint);
  }
  const mobMount = () => { if (!mb.raf && document.querySelector('[data-pose]')) mb.raf = requestAnimationFrame(mobPaint); };

  // ---------- Timer page ----------
  const mobWord = (x, a) => a.ph === 'vor' ? (a.k ? 'Umlagern' : 'Gleich geht’s los') : !x || x.art === 'halten' ? 'Halten' : x.id === 'atmung' ? mobBreath() : x.art === 'ruhe' ? 'Ruhig atmen' : 'Langsam wiederholen';
  const mobBreath = () => ((performance.now() - mb.t0) / 1000) % 10 < 4 ? 'Einatmen' : 'Ausatmen';
  function mobTime(a, st) {
    const el = document.querySelector('[data-pl-time]'); if (el) el.textContent = fmtSec(a.left);
    const x = MB.ex(a.items[st.i].ex), w = document.querySelector('[data-pl-word]'); if (w) { const t = mobWord(x, a); if (w.textContent !== t) w.textContent = t; }
    const p = document.querySelector('[data-pl-now]'); if (p) p.style.width = mobPart(a, st.i) + '%';
  }
  // How much of exercise i is done, in percent of its time
  function mobPart(a, i) {
    let all = 0, done = 0;
    mobSteps(a).forEach((s, k) => { if (s.i !== i) return; all += s.sec; if (k < a.k) done += s.sec; else if (k === a.k && a.ph === 'halt') done += Math.max(0, s.sec - a.left); });
    return all ? Math.min(100, Math.round(done / all * 100)) : 0;
  }
  function viewPlayer() {
    const a = mobLive();
    if (!a) return mb.fin ? viewFinish() : `<div class="page"><div class="empty">Wähle zuerst eine Einheit. <a href="#/training/zuhause">Zum Dehnen</a></div></div>`;
    const steps = mobSteps(a), st = steps[a.k] || steps[steps.length - 1], it = a.items[st.i], x = MB.ex(it.ex), side = MB.sideText(it.ex, st.s) || (st.s == null ? '' : st.s ? 'Rechte Seite' : 'Linke Seite');
    const fresh = !a.act && !a.k && a.ph === 'vor', loud = voiceOn(a), halt = a.ph === 'halt';
    const pos = 'Übung ' + (st.i + 1) + ' von ' + a.items.length + (it.n > 1 ? ', Runde ' + (st.r + 1) + ' von ' + it.n : ''), hold = !x || x.art === 'halten';
    return `<div class="page"><div class="player mob">
      <div class="row mob-top"><span class="small muted grow num">${pos}</span><button class="icon-btn" data-a="mob.voice" aria-pressed="${loud}" aria-label="Ansage ${loud ? 'ausschalten' : 'einschalten'}" title="Ansage ${loud ? 'an' : 'aus'}">${ic(loud ? 'voice' : 'mute')}</button><button class="btn sm ghost" data-a="pl.stop">Beenden</button></div>
      <div class="mob-prog" aria-hidden="true">${a.items.map((y, i) => `<i style="flex:${y.sec * y.n * (y.side ? 2 : 1)}"><b${i === st.i ? ' data-pl-now' : ''} style="width:${i < st.i ? 100 : i === st.i ? mobPart(a, i) : 0}%"></b></i>`).join('')}</div>
      ${it.ex && PO.has(it.ex) ? `<div class="mob-stage${halt ? ' halt' : ''}">${poseLive(it.ex, st.s, a.ph, 'Figur: ' + mobName(it))}</div>` : ''}
      <h1 class="pl-name">${esc(mobName(it))}</h1>
      <p class="mob-side">${esc(side || (x || {}).ort || '')}</p>
      <div class="mob-clock${halt ? ' halt' : ''}"><span class="mob-word" data-pl-word>${esc(mobWord(x, a))}</span><div class="pl-time num" data-pl-time role="timer" aria-live="off">${fmtSec(a.left)}</div></div>
      <p class="pl-cue">${it.easy ? '<b>Leichter:</b> ' + esc(x.e) : esc(it.cue || (x || {}).cue || '')}</p>
      <div class="row mob-ctl">
        <button class="icon-btn lg" data-a="pl.prev" aria-label="Zurück">${ic('back')}</button>
        <button class="btn pl-main" data-a="pl.toggle">${mb.on ? ic('pause') + 'Pause' : ic('play') + (fresh ? 'Los geht’s' : 'Weiter')}</button>
        <button class="icon-btn lg" data-a="pl.next" aria-label="${halt ? 'Weiter' : 'Sofort anfangen'}">${ic(halt ? 'next' : 'play')}</button></div>
      <div class="schips mob-chips">
        ${halt ? '<button class="chip" data-a="mob.plus" aria-label="15 Sekunden mehr">+15 s</button>' : ''}
        ${hold && x ? '<button class="chip" data-a="mob.easy">Leichter</button>' : ''}
        ${x && x.id !== 'atmung' ? '<button class="chip" data-a="mob.swap">Tauschen</button><button class="chip" data-a="mob.ouch">Zwickt</button>' : ''}</div>
      ${fresh ? '<p class="mob-log"><button class="link-btn small" data-a="pl.log">Schon erledigt, nur eintragen</button></p>' : ''}
      <ol class="pl-list">${a.items.map((y, i) => `<li class="${i < st.i ? 'past' : i === st.i ? 'cur' : ''}"><button data-a="mob.goto" data-v="${i}"${i === st.i ? ' aria-current="step"' : ''}><span>${esc(mobName(y))}</span><span class="num muted">${mobDose(y)}</span></button></li>`).join('')}</ol>
    </div></div>`;
  }
  const FEEL = [['locker', 'Locker'], ['passt', 'Passt'], ['viel', 'Zu viel']];
  function viewFinish() {
    const { e, a, feel, ch } = mb.fin, z = e && e.z ? Object.entries(e.z) : [], n = e && e.id !== 'buero' ? MB.weekCount(S, a.date) : 0, g = mobGoal();
    const row = (l, t) => `<li>${ic('check')}<span><b>${esc(l)}</b>: ${esc(t)}</span></li>`;
    const say = !feel ? '' : feel === 'locker' ? (ch.length ? 'Beim nächsten Mal kommt bei ' + MB.list(ch.map(MB.zoneName)) + ' die nächste Stufe.' : 'Geh beim nächsten Mal etwas weiter in die Dehnung.')
      : feel === 'viel' ? (ch.length ? 'Beim nächsten Mal wieder leichter: ' + MB.list(ch.map(MB.zoneName)) + ' eine Stufe zurück.' : 'Geh beim nächsten Mal weniger weit hinein. Ziehen ja, Schmerz nein.') : 'Dann bleibt es so.';
    if (!e) return `<div class="page"><div class="player done-card"><h1 class="session-title">Nichts eingetragen</h1><p class="ink2">Gezählt wird nur, was du hältst, ab einer Minute.</p><div class="row mob-ends"><a class="btn" href="#/heute">Zu Heute</a><a class="btn quiet" href="#/training/zuhause">Zum Dehnen</a></div></div></div>`;
    return `<div class="page"><div class="player done-card"><span class="warn-ico" style="color:var(--olive)">${ic('check')}</span><h1 class="session-title">Geschafft</h1>
      <p class="ink2">${esc(a.title)}, ${minText(e.min)}.${g && n ? ` Diese Woche ${n} von ${g}.` : ''}</p>
      <ul class="sum-list mob-sum">${z.map(([k, v]) => row(MB.zoneName(k), MB.de(MB.perSide(v)) === '0' ? 'kurz gedehnt' : MB.de(MB.perSide(v)) + (MB.de(MB.perSide(v)) === '1' ? ' Minute' : ' Minuten') + ' je Seite')).join('')}${e.k ? row('Kräftigen', MB.de(e.k / 60) === '1' ? '1 Minute' : MB.de(Math.max(0.5, e.k / 60)) + ' Minuten') : ''}</ul>
      ${z.length ? `<h2 class="mini-h mob-q">Wie war es?</h2><div class="seg" role="group" aria-label="Wie war es?">${FEEL.map(([v, l]) => `<button data-a="mob.feel" data-v="${v}" aria-pressed="${feel === v}">${l}</button>`).join('')}</div>${say ? `<p class="small ink2 mob-say">${esc(say)}</p>` : ''}` : ''}
      <div class="row mob-ends"><a class="btn" href="#/heute">Zu Heute</a><a class="btn quiet" href="#/training/zuhause">Minuten je Zone</a></div>
      <p class="mob-log"><button class="link-btn small" data-a="mob.undo">Eintrag zurücknehmen</button></p></div></div>`;
  }

  // ---------- Suggestion: evening on Heute, a line during the day, after the gym ----------
  const mobTitle = (P, z) => 'Vor dem Schlafen: ' + (z || mobNames(P));
  // Tonight's session; shorter when bedtime is close or after "Kürzer"
  function mobOffer() {
    const now = new Date(), day = MB.dayOf(now), own = ui.mobCard && ui.mobCard.day === day ? ui.mobCard.min : 0, late = mobExp(day) ? 10 : MB.lateMin(10, now, (S.health.profile || {}).bed), min = own || late;
    return { P: mobPlan({ min }), min, day, late: !own && late < 10 && MB.isEvening(now) };
  }
  // The experiment "Abends 10 Minuten dehnen" asks for every evening, whatever the goal of the week says
  const mobExp = day => (S.health.exps || []).find(e => e.tpl === 'dehnen' && !e.free && window.Exp.status(e, day) === 'laeuft' && !window.Exp.kept(S, e, day)) || null;
  const mobDue = day => !S.meta.dismissed['mob:' + day] && (!!mobExp(day) || (!!mobGoal() && MB.weekCount(S, day) < mobGoal() && !MB.doneOn(S, day).length));
  function mobCard() {
    const a = mobLive(), now = new Date(), day = MB.dayOf(now);
    if (a) return `<section class="mob-card live" aria-label="Dehnen läuft">${poseStill(a.items[(mobStep(a) || { i: 0 }).i].ex)}<div class="grow"><h2>${esc(a.title)}</h2><p class="small ink2">Angefangen, ${minText(Math.round((a.work || 0) / 60))} gehalten.</p></div><a class="btn" href="#/training/dehnen">${ic('play')}Fortsetzen</a></section>`;
    if (!MB.isEvening(now) || S.training.active || !mobDue(day) || H.warning(S, E.today()).level === 'arzt') return '';
    const { P, min, late } = mobOffer(); if (!P.items.length) return '';
    return `<section class="mob-card" aria-label="Dehnen vor dem Schlafen">${poseStill(P.items[0].ex, 'Figur: ' + mobName(P.items[0]))}
      <div class="mob-txt"><div class="row"><h2 class="grow">${esc(mobTitle(P))}</h2><button class="icon-btn" data-a="mob.hide" data-d="${day}" aria-label="Heute nicht" title="Heute nicht">${ic('x')}</button></div>
        <p class="small ink2">${esc(MB.reason(S, day, P))}${late ? ' Kurz vor deiner Bettzeit reichen ' + P.min + ' Minuten.' : ''}${mobGentle() ? ' Heute nur sanft, ohne Kräftigen.' : ''}${mobExp(day) && P.min >= 8 ? ' Zählt für dein Experiment.' : ''}</p></div>
      <div class="row wrap mob-acts"><button class="btn" data-a="mob.go">${ic('play')}Los geht’s, ${P.min} Minuten</button><button class="btn sm quiet" data-a="mob.less">${min > 3 ? 'Kürzer' : 'Länger'}</button><button class="btn sm quiet" data-a="mob.other">Anderes</button></div></section>`;
  }
  // Training tile on Heute: what comes tonight
  function mobLine() {
    const now = new Date(), day = MB.dayOf(now), done = MB.doneOn(S, day);
    if (done.length) { const z = [...new Set(done.flatMap(r => Object.keys(r.z || {})))]; return `<p class="small muted mob-line">${ic('check')}<span>Heute gedehnt${z.length ? ': ' + esc(MB.list(z.map(MB.zoneName))) : ''}.</span></p>`; }
    if (MB.isEvening(now) || mobLive() || !mobDue(day)) return '';
    const P = mobPlan({ min: 10 });
    return P.items.length ? `<p class="small muted mob-line">${ic('stretch')}<span>Heute Abend vor dem Schlafen: ${esc(mobNames(P))}, ${P.min} Minuten.</span></p>` : '';
  }
  // Summary after the gym: he stretches in the evening (K85), so it only points there; now is possible, too
  function mobSummary() {
    const day = MB.dayOf(new Date()); if (!mobDue(day) || mobLive() || S.training.active) return '';
    const P = mobPlan({ min: 10 }); if (!P.items.length) return '';
    return `<h3 class="mini-h">Dehnen</h3><div class="mob-after"><p class="small">Vor dem Schlafen: <b>${esc(mobNames(P))}</b>, ${P.min} Minuten. ${esc(MB.reason(S, day, P))}</p><button class="btn sm quiet" data-a="mob.go">${ic('play')}Gleich jetzt</button></div>`;
  }

  // ---------- Putting a session together ----------
  const ARTS = [['halten', 'Halten'], ['bewegen', 'In Bewegung'], ['buero', 'Im Büro']];
  const ART_TXT = { halten: 'Ruhige Dehnungen, danach kräftigst du kurz die Gegenseite. Passt am Abend.', bewegen: 'Locker durch die Gelenke, vom Boden in den Stand. Passt am Morgen oder vor dem Sport.', buero: 'Im Stehen oder auf dem Stuhl, ohne Matte und ohne Ton.' };
  function mobBuilder(dlg) {
    const u = ui.mob, day = MB.dayOf(new Date()), mins = u.art === 'buero' ? [3, 5] : [3, 5, 10, 15], min = mins.includes(u.min) ? u.min : u.art === 'buero' ? 3 : 10;
    const P = mobPlan({ art: u.art, min, zones: u.zones, n: u.n }), sel = u.zones || MB.focus(S, day).zones, N = MB.need(S, day);
    return `<div class="hrow"><span class="hlbl">Art</span>${seg('Art', ARTS, u.art, { a: 'st.art' })}</div>
      <p class="small muted mob-art">${ART_TXT[u.art]}</p>
      <div class="hrow"><span class="hlbl">Minuten</span>${seg('Dauer in Minuten', mins.map(m => [String(m), String(m)]), String(min), { a: 'st.min' })}</div>
      <div class="hrow top"><span class="hlbl">Wo</span><div><div class="schips" role="group" aria-label="Zonen">${N.map(z => `<button class="chip" data-a="st.zone" data-v="${z.k}" aria-pressed="${sel.includes(z.k)}">${esc(z.s)}</button>`).join('')}</div>${u.zones ? '<button class="link-btn small mob-back" data-a="st.zone" data-v="">Zurück zu den Schwerpunkten</button>' : ''}</div></div>
      ${P.out.length ? `<p class="small mob-out">${ic('alert')}<span>${esc(MB.list(P.out.map(MB.zoneName)))} ${P.out.length > 1 ? 'bleiben' : 'bleibt'} heute aus, weil es dort wehtut.</span></p>` : ''}
      <ul class="mob-strip">${P.items.map(it => `<li><button data-a="mob.ex" data-id="${it.ex}"${dlg ? ' disabled' : ''} aria-label="${esc(mobName(it))} ansehen">${poseStill(it.ex)}<span>${soft(mobName(it))}</span><span class="muted num">${mobDose(it)}</span></button></li>`).join('')}</ul>
      <div class="row wrap mob-go"><button class="btn grow" data-a="st.start">${ic('play')}Dehnen starten, ${P.min} Minuten</button><button class="btn quiet" data-a="st.other">${ic('refresh')}Andere Übungen</button></div>`;
  }
  function mobSettings() {
    const p = S.mob.prefs, on = p.voice !== false;
    return `<div class="mob-set"><div class="schips"><button class="chip" data-a="mob.voice" aria-pressed="${on}">${ic(on ? 'voice' : 'mute')}Ansage ${on ? 'an' : 'aus'}</button><button class="chip" data-a="mob.test">Ansage testen</button><button class="chip" data-a="mob.gap" aria-pressed="${p.gap === 'lang'}">Mehr Zeit zum Umlagern</button></div>
      <p class="small muted">Die Ansage spricht die Stimme deines Geräts, die App schickt dafür nichts ins Netz. Im Büro bleibt sie aus. Der Bildschirm bleibt an, solange die Zeit läuft.</p></div>`;
  }
  function stretchBuilder() {
    const a = mobLive();
    return `<div class="panel" id="mob-build"><div class="sec-head"><h3 style="font-size:20px;font-stretch:80%">Dehnen und Mobilität</h3><button class="link-btn small" data-a="mob.lib">Alle Übungen</button></div>
      ${a ? `<a class="btn block" href="#/training/dehnen">${ic('play')}${esc(a.title)} fortsetzen</a>` : mobBuilder()}
      ${mobSettings()}
      <h3 class="mini-h" style="margin-top:16px">Feste Abläufe</h3>
      <div class="row wrap">${['haltung', 'buero'].filter(k => k === 'buero' || S.training.routines[k]).map(k => { const R = mobRoutine(k); return `<button class="btn sm quiet" data-a="pl.preset" data-k="${k}">${ic('play')}${esc(R.name)}, ${R.min} Min.</button>`; }).join('')}</div></div>
      ${zonePanel()}`;
  }
  // The posture routine comes from the training data, the office break is put together for the day
  function mobRoutine(k) {
    if (k === 'buero') { const P = mobPlan({ art: 'buero', min: 3 }); return { name: 'Büro-Pause', min: P.min, items: P.items, zones: P.zones, art: 'buero' }; }
    const r = S.training.routines[k] || { name: 'Routine', items: [] }, items = MB.preset(r);
    return { name: r.name, min: MB.minutes(items, MB.slow(S)), items, zones: [], art: k };
  }

  // ---------- Minutes per zone ----------
  function zonePanel() {
    const day = MB.dayOf(new Date()), old = MB.unzoned(S, day), N = MB.need(S, day).sort((a, b) => b.focus - a.focus), F = MB.focus(S, day), max = 12, pct = v => Math.min(100, v / max * 100);
    const sets = z => z.sets ? n0(z.sets) + (z.sets === 1 ? ' Kraftsatz' : ' Kraftsätze') + ' mit tiefer Dehnung pro Woche' + (z.src === 'plan' ? ' geplant' : '') : '';
    const rows = N.map(z => { const note = z.covered ? 'über Krafttraining versorgt, ' + sets(z) : sets(z);
      return `<div class="zn-row${z.covered ? ' off' : ''}"><span class="zn-l">${esc(z.l)}${z.focus ? ' <span class="tag olive">Schwerpunkt</span>' : ''}</span><b class="num zn-v">${MB.de(z.min)} min</b><div class="zn-bar" role="img" aria-label="${esc(z.l)}: ${MB.de(z.min)} Minuten je Seite in den letzten 7 Tagen, Ziel ${MB.AIM.low} bis ${MB.AIM.high}${note ? '; ' + note : ''}"><span class="vol-band" style="left:${pct(MB.AIM.low)}%;width:${pct(MB.AIM.high) - pct(MB.AIM.low)}%"></span><i style="width:${pct(z.min)}%"></i></div>${note ? `<span class="small muted zn-n">${esc(note)}</span>` : ''}</div>`; }).join('');
    const since = F.own ? 'Selbst gewählt am ' + E.fmtShort(F.from) + ', Woche ' + Math.min(F.week, 99) + '.' : 'Automatisch gewählt: Hier bringt dein Krafttraining am wenigsten Länge.';
    return `<div class="panel" id="mob-zones" style="margin-top:16px"><div class="sec-head"><h3 style="font-size:20px;font-stretch:80%">Minuten je Zone</h3><button class="btn sm quiet" data-a="mob.focus">Schwerpunkte</button></div>
      <p class="small ink2">Gehalten in den letzten 7 Tagen, je Seite. Heller Bereich: ${MB.AIM.low} bis ${MB.AIM.high} Minuten, mehr bringt kaum noch etwas. Ausgelassene Tage haben keine Folgen.</p>
      <div class="zn">${rows}</div>
      ${old ? `<p class="small muted">${old === 1 ? 'Eine Einheit' : old + ' Einheiten'} aus den letzten 7 Tagen ${old === 1 ? 'fehlt' : 'fehlen'} hier: Vor der Version 2.32 hat die App keine Minuten je Zone erfasst.</p>` : ''}
      <p class="small muted">${esc(since)}${F.old ? ' Seit über sechs Wochen dieselben Schwerpunkte: Schau, ob sie noch passen.' : ''}</p>
      ${tableHtml(['Zone', 'Links', 'Rechts', 'Kraftsätze pro Woche'], N.map(z => [z.l, fmtSec(z.secs[0]), fmtSec(z.secs[1]), z.sets ? n0(z.sets) : '–']))}
      ${mobKnow()}</div>`;
  }
  function mobKnow() {
    const Q = [
      ['Wie viel Dehnen lohnt sich?', `Etwa 4 Minuten je Muskel und Einheit und 10 Minuten je Woche, mehr bringt kaum noch etwas. Wie stark es zieht und auf wie viele Tage du es verteilst, ändert wenig; angenehmes Ziehen reicht. Die 4 Minuten je Woche als Untergrenze sind eine Setzung der App: gut erreichbar mit drei Einheiten. ${src('stretch')}`],
      ['Warum zählt Krafttraining mit?', `Training mit Gewichten über die volle Bewegung macht ähnlich beweglich wie Dehnen, reines Training mit dem Körpergewicht nicht. Ab ${MB.COVER} Sätzen pro Woche, die eine Zone unter Last lang machen, gilt sie hier als versorgt; auch das ist eine Setzung der App. ${src('rom')}`],
      ['Macht Dehnen aufrechter?', `Allein nicht. Dafür ist das Kräftigen da, deshalb folgt es hier auf die Dehnung. Gegen Muskelkater und Verletzungen empfehlen Fachleute Dehnen ebenfalls nicht; es macht beweglicher. ${src('delphi')}`],
      ['Worauf achten?', 'Ziehen ja, Schmerz nein, kein Wippen am Ende. Bei stechendem Schmerz, Kribbeln oder Taubheit aufhören; hält es an, ärztlich oder physiotherapeutisch abklären lassen.']
    ];
    return `<div class="mob-know">${Q.map(([q, t]) => `<details class="how know"><summary>${esc(q)}</summary><p class="how-text">${t}</p></details>`).join('')}</div>`;
  }
  function mobFocusDialog() {
    const day = MB.dayOf(new Date()), N = MB.need(S, day), sel = ui.mobFocus;
    openDialog(`${dlgHead('Schwerpunkte')}<p class="how-text" style="margin-bottom:12px">Zwei Zonen für sechs Wochen bringen mehr als jedes Mal ein bisschen von allem. Darum drehen sich die Vorschläge am Abend.</p>
      <ul class="zn-pick">${N.map(z => `<li><button data-a="mob.fz" data-v="${z.k}" aria-pressed="${sel.includes(z.k)}"><span class="grow"><b>${esc(z.l)}</b><span class="small muted">${z.covered ? 'über Krafttraining versorgt' : z.sets ? n0(z.sets) + (z.sets === 1 ? ' Kraftsatz' : ' Kraftsätze') + ' mit tiefer Dehnung pro Woche, ab ' + MB.COVER + ' reicht es' : 'im Krafttraining keine Übung mit tiefer Dehnung'}</span></span>${ic('check')}</button></li>`).join('')}</ul>
      <div class="sheet-foot"><button class="btn ghost left" data-a="mob.fauto">Automatisch</button><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="mob.fsave"${sel.length ? '' : ' disabled'}>Speichern</button></div>`);
  }

  // ---------- All exercises with their figures ----------
  function mobLibrary() {
    const G2 = MB.ZONES.map(z => [z.l, MB.EX.filter(x => x.z === z.k && x.art !== 'kraft')]).concat([['Kräftigen', MB.EX.filter(x => x.art === 'kraft')], ['Zum Abschluss', MB.EX.filter(x => x.art === 'ruhe')]]);
    openDialog(`${dlgHead('Alle Übungen')}<p class="small muted" style="margin-bottom:8px">Orange: wird gedehnt. Grün: arbeitet. Antippen zeigt die Bewegung.</p>
      ${G2.map(([l, L]) => `<h3 class="mini-h">${esc(l)}</h3><ul class="mob-strip">${L.map(x => `<li><button data-a="mob.ex" data-id="${x.id}" data-back="1">${poseStill(x.id)}<span>${soft(x.n)}</span></button></li>`).join('')}</ul>`).join('')}
      <div class="sheet-foot"><button class="btn" data-a="dlg.close">Schließen</button></div>`);
  }
  function mobExDialog(id, back) {
    const x = MB.ex(id); if (!x) return;
    openDialog(`${dlgHead(x.n)}<div class="mob-stage">${PO.svg(id, 0, { flip: PO.flip(id, x.sd ? 0 : null), label: 'Figur: ' + x.n, attr: `data-pose="${id}" data-ph="vor" data-flip="${PO.flip(id, x.sd ? 0 : null) ? 1 : 0}"` })}</div>
      <p class="mob-side">${esc([x.sd, x.ort].filter(Boolean).join(', '))}</p><p class="how-text">${esc(x.cue)}</p>${x.e ? `<p class="how-text"><b>Leichter:</b> ${esc(x.e)}</p>` : ''}
      <div class="sheet-foot">${back ? '<button class="btn quiet left" data-a="mob.lib">Alle Übungen</button>' : ''}<button class="btn quiet" data-a="dlg.close">Schließen</button>${mobLive() ? '' : `<button class="btn" data-a="mob.one" data-id="${id}">${ic('play')}Nur diese</button>`}</div>`);
    mobMount();
  }

  const mobRedraw = () => { const d = $('#dlg'); if (d.open && d.querySelector('#mob-dlg')) { const y = (d.querySelector('.sheet-inner') || {}).scrollTop; mobOtherDialog(); const i = d.querySelector('.sheet-inner'); if (i) i.scrollTop = y || 0; } else render(); };
  const mobOtherDialog = () => openDialog(`${dlgHead('Was möchtest du dehnen?')}<div id="mob-dlg">${mobBuilder(true)}</div>`);
  const MOB_TITLE = { halten: 'Dehnen', bewegen: 'Mobilität', buero: 'Büro-Pause' };
  Object.assign(IC, {
    voice: '<path d="M4.5 9.5v5h3.2l4.3 3.8V5.7L7.7 9.5z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/>',
    mute: '<path d="M4.5 9.5v5h3.2l4.3 3.8V5.7L7.7 9.5z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
    next: '<path d="M6 5l8 7-8 7M18 5v14"/>'
  });
  Object.assign(A, {
    'st.art': el => { ui.mob.art = el.dataset.v; ui.mob.n = 0; mobRedraw(); },
    'st.min': el => { ui.mob.min = +el.dataset.v; mobRedraw(); },
    'st.zone': el => {
      const u = ui.mob, k = el.dataset.v; if (!k) { u.zones = null; mobRedraw(); return; }
      const L = (u.zones || MB.focus(S, MB.dayOf(new Date())).zones).slice(), i = L.indexOf(k);
      if (i >= 0) L.splice(i, 1); else L.push(k);
      u.zones = L.length ? L : null; u.n = 0; mobRedraw();
    },
    'st.other': () => { ui.mob.n++; mobRedraw(); },
    'st.start': () => { const u = ui.mob, min = u.art === 'buero' ? (u.min === 5 ? 5 : 3) : u.min, P = mobPlan({ art: u.art, min, zones: u.zones, n: u.n }); mobStart(P, { title: u.art === 'halten' ? mobNames(P) : MOB_TITLE[u.art] }); },
    'pl.preset': el => { const R = mobRoutine(el.dataset.k); mobStart(R, { title: R.name, art: R.art, go: false }); },
    'pl.toggle': () => mobRun(!mb.on),
    'pl.next': () => { const a = mobLive(); if (!a) return; if (a.ph === 'vor') { mobTo(a.k, 'halt'); beepShort(a.art === 'buero' && !a.loud); } else mobTo(a.k + 1); },
    'pl.prev': () => { const a = mobLive(); if (!a) return; const st = mobStep(a), run = a.ph === 'halt' ? st.sec - a.left : 0; mobTo(run > 4 ? a.k : a.k - 1); },
    'pl.stop': () => { const a = mobLive(); if (a && MB.entry(a)) { mobFinish(); return; } clearInterval(mb.timer); mb.on = false; mobHush(); wakeOff(); S.mob.active = null; mb.fin = null; save(true); location.hash = '#/training/zuhause'; },
    'pl.log': () => { const a = mobLive(); if (!a) return; mobWhole(a); mobFinish(); },
    'mob.goto': el => { const a = mobLive(), k = a ? mobSteps(a).findIndex(s => s.i === +el.dataset.v) : -1; if (k >= 0) { mobTo(k); window.scrollTo(0, 0); } },
    'mob.plus': () => { const a = mobLive(); if (!a || a.ph !== 'halt') return; a.left += 15; mb.ten = false; save(true); mobTime(a, mobStep(a)); toast('15 Sekunden mehr', null, { ms: 1500 }); },
    'mob.easy': () => mobSwap(true),
    'mob.swap': () => mobSwap(false),
    'mob.ouch': () => mobOuch(),
    'mob.voice': () => {
      const a = mobLive(), here = a && route().sub === 'dehnen';
      if (here && a.art === 'buero') a.loud = !a.loud; else S.mob.prefs.voice = S.mob.prefs.voice === false;
      const on = here ? voiceOn(a) : S.mob.prefs.voice !== false; if (!on) mobHush();
      save(true); render(); const p = on ? voicePick() : { ok: true }; if (!p.ok) toast(voiceWhy(p.why)); else if (on) speak('Ansage an.');
    },
    'mob.test': () => {
      const p = voicePick(); if (!p.ok) { toast(voiceWhy(p.why), null, { ms: 7000 }); return; }
      let ok = false; const u = speak('So klingt die Ansage. Hüftbeuger im Halbkniestand. Linkes Knie am Boden.', { start: () => { ok = true; } });
      toast('Hörst du die Ansage? Sonst die Medienlautstärke prüfen.', null, { ms: 5000 });
      setTimeout(() => { if (!ok && VOICE.u === u) toast('Die Stimme deines Geräts antwortet nicht. In den Android-Einstellungen unter „Sprachausgabe“ muss Deutsch geladen sein.', null, { ms: 8000 }); }, 5200);
    },
    'mob.gap': () => { S.mob.prefs.gap = S.mob.prefs.gap === 'lang' ? 'kurz' : 'lang'; save(); render(); },
    'mob.feel': el => { const f = mb.fin; if (!f || !f.e) return; if (f.was) S.mob.level = Object.assign({}, f.was); f.was = Object.assign({}, S.mob.level); f.feel = el.dataset.v; f.ch = MB.adjust(S, Object.keys(f.e.z || {}), f.feel); f.e.feel = f.feel; save(); render(); },
    'mob.undo': () => { const f = mb.fin; if (!f || !f.e) return; const i = S.training.routineLog.indexOf(f.e); if (i >= 0) S.training.routineLog.splice(i, 1); if (f.was) S.mob.level = Object.assign({}, f.was); mb.fin = null; save(); location.hash = '#/training/zuhause'; toast('Eintrag zurückgenommen'); },
    'mob.go': () => { const { P } = mobOffer(); ui.mobCard = null; mobStart(P, { title: mobNames(P) }); },
    'mob.quick': () => { const P = mobPlan({ min: 10 }); mobStart(P, { title: mobNames(P) }); },
    'mob.less': () => { const { min, day } = mobOffer(); ui.mobCard = { min: min > 5 ? 5 : min > 3 ? 3 : 10, day }; render(); },
    'mob.other': () => { const { min } = mobOffer(); Object.assign(ui.mob, { art: 'halten', min }); mobOtherDialog(); },
    'mob.hide': el => { const k = 'mob:' + el.dataset.d; S.meta.dismissed[k] = true; save(true); render(); toast('Heute kein Dehnen', () => { delete S.meta.dismissed[k]; }); },
    'mob.focus': () => { ui.mobFocus = MB.focus(S, MB.dayOf(new Date())).zones.slice(); mobFocusDialog(); },
    'mob.fz': el => { const k = el.dataset.v, L = ui.mobFocus, i = L.indexOf(k); if (i >= 0) L.splice(i, 1); else { L.push(k); if (L.length > 2) L.shift(); } mobFocusDialog(); const b = $('#dlg').querySelector(`[data-v="${k}"]`); if (b) b.focus({ preventScroll: true }); },
    'mob.fsave': () => { MB.setFocus(S, ui.mobFocus, MB.dayOf(new Date())); ui.mob.zones = null; save(); closeDialog(); render(); toast('Schwerpunkte gespeichert'); },
    'mob.fauto': () => { S.mob.focus = null; ui.mob.zones = null; save(); closeDialog(); render(); toast('Die App wählt wieder selbst'); },
    'mob.lib': () => mobLibrary(),
    'mob.ex': el => mobExDialog(el.dataset.id, el.dataset.back),
    'mob.one': el => { const x = MB.ex(el.dataset.id); mobStart({ items: [{ ex: x.id, n: x.art === 'halten' ? 2 : 1, sec: x.sec, side: !!x.sd }], zones: x.z ? [x.z] : [], art: x.art === 'bewegen' ? 'bewegen' : 'halten' }, { title: x.n }); }
  });
  const voiceWhy = w => w === 'netz' ? 'Hier gibt es nur Stimmen aus dem Netz. Die App nutzt keine, damit nichts nach außen geht; Ton und Vibration bleiben.' : w === 'keine' ? 'Auf diesem Gerät ist keine deutsche Stimme eingerichtet. Ton und Vibration bleiben.' : 'Dieser Browser kann nicht vorlesen. Ton und Vibration bleiben.';
  // Chrome loads its voices only after the first question
  try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (e) { /* no voice here */ }
  // ---------- end Dehnen und Mobilität ----------
