  // ---------- Time, plans and machines (2.30) ----------
  // Shares the scope of app.js. Rules in gym.js (window.Gym): fit, nextSet, planNew and so on. Here: the time Chris has
  // today, editing plans, trying other machines in the session, the suggestion for the next set and the fixed head.

  // ---------- Time for today ----------
  const TIMES = [30, 45, 60, 75, 90];
  const ssOn = () => !!(coach() && coach().ss); // supersets only when switched on: machines are often taken or far apart
  // Chosen today, otherwise the usual time from the trainer profile; 0 means the plan as it is
  function timeToday() { const t = coach().time; return t && t.d === E.today() ? +t.min || 0 : +GY.profile(S).minutes || 0; }
  function timeChips() {
    const m = timeToday(), own = m && !TIMES.includes(m);
    return `<div class="chips time-chips" role="group" aria-label="Zeit fürs Training">${TIMES.map(v => `<button class="chip" data-a="time.set" data-v="${v}" aria-pressed="${m === v}">${v} min</button>`).join('')}<button class="chip" data-a="time.set" data-v="0" aria-pressed="${!m}">Wie geplant</button>
      <label class="chip time-own${own ? ' on' : ''}"><input type="number" inputmode="numeric" min="10" max="180" step="5" value="${own ? m : ''}" placeholder="andere" data-c="time.own" aria-label="Andere Zeit in Minuten">min</label></div>`;
  }
  function timePanel() {
    return `<div class="panel time-panel"><h2 class="sec-title">Wie viel Zeit hast du heute?</h2>${timeChips()}
      <p class="small muted">Weniger Zeit: Die wichtigsten Übungen für Haltung und Aufbau bleiben, der Rest fällt weg oder verliert Sätze. Mehr Zeit: zusätzliche Sätze, zuerst für die Haltung. Dein Plan selbst ändert sich nicht.</p></div>`;
  }
  // What a plan means today: supersets only if wanted, the remembered muscle choice, then the time
  function todayPlan(p, o) {
    o = o || {};
    const k = o.tune !== undefined ? o.tune : tuneKept(), min = o.min != null ? o.min : timeToday();
    const items = p.items.map((it, idx) => Object.assign({}, it, { idx })).filter(it => exById(it.ex));
    if (!ssOn()) items.forEach(it => { delete it.ss; });
    const tune = k && (k.off.length || k.focus.length) ? GY.tune(S, items, { off: k.off, focus: k.focus, today: E.today() }) : { items, dropped: [], added: [], boosted: [] };
    const less = deloadNow() ? 1 : 0;
    if (min && tune.items.length) { const f = GY.fit(S, tune.items, min, { plan: p.id, deload: !!less }); return { items: f.items, tune, fit: f, min, secs: f.secs }; }
    const L = tune.items.map(it => Object.assign({}, it, { sets: Math.max(1, GY.setsOf(S, it) + (it.extra || 0) - less), extra: 0 }));
    return { items: tune.items, tune, fit: null, min: 0, secs: GY.planSecs(S, L, { pace: GY.pace(S) }) };
  }
  const setsToday = it => Math.max(1, GY.setsOf(S, it) + (it.extra || 0) - (deloadNow() ? 1 : 0));
  const names = ids => ids.map(exName).join(', ');
  function planLine(T) {
    const n = T.items.length, sets = T.items.reduce((a, it) => a + setsToday(it), 0), f = T.fit, min = Math.round(T.secs / 60);
    const what = `${n} ${n === 1 ? 'Übung' : 'Übungen'}, ${sets} Sätze`;
    if (!n) return '<p class="plan-time">Noch keine Übung im Plan.</p>';
    if (!f) return `<p class="plan-time">${ic('timer')}<span>Etwa <b class="num">${min} Minuten</b>, ${what}.</span></p>`;
    const diff = [f.dropped.length ? 'Fällt weg: ' + names(f.dropped) + '.' : '', f.fewer.length ? 'Ein Satz weniger: ' + names(f.fewer) + '.' : '', f.more.length ? 'Mehr Sätze: ' + names(f.more) + '.' : ''].filter(Boolean).join(' ');
    const spare = T.min - min >= 8 && !f.dropped.length ? ' Mehr füllt der Plan nicht sinnvoll; nimm sonst eine Übung dazu.' : '';
    return `<p class="plan-time on">${ic('timer')}<span>Heute <b class="num">${min} Minuten</b>, ${what}.${diff ? ' ' + esc(diff) : ' Passt ohne Änderung.'}${spare}</span></p>`;
  }

  // ---------- Editing plans ----------
  const planBy = id => S.training.plans.find(p => p.id === id);
  // Rebuilds the open dialog in place: scroll position and focus stay
  function reDialog(fn, sel) {
    const d = $('#dlg'), a = d.querySelector('.sheet-inner'), y = a ? a.scrollTop : 0; fn();
    const b = d.querySelector('.sheet-inner'); if (b) b.scrollTop = y;
    const f = sel && d.querySelector(sel); if (f) f.focus({ preventScroll: true });
  }
  // Dialogs opened from the plan editor (an exercise, the picker) lead back to it
  const planLeave = el => { const pe = el.closest('#dlg [data-pe]'); ui.planBack = pe ? pe.dataset.pe : null; };
  function planReturn() { const p = ui.planBack; if (!p || !planBy(p)) { ui.planBack = null; return false; } planDialog(p); return true; }
  function planDialog(pid) {
    const p = planBy(pid); if (!p) return;
    ui.planBack = null;
    const n = p.items.length, turns = S.training.plans.filter(x => x.id !== 'home').length > 1;
    const min = Math.round(GY.planSecs(S, p.items.map(it => ssOn() ? it : Object.assign({}, it, { ss: null })), { pace: GY.pace(S) }) / 60);
    const rows = p.items.map((it, i) => { const ex = exById(it.ex); if (!ex) return ''; const s = GY.setsOf(S, it), at = `data-plan="${esc(pid)}" data-i="${i}"`;
      return `<li class="pe-row"><button class="pe-name" data-a="ex.edit" data-id="${esc(ex.id)}" ${at} aria-label="${esc(ex.name)} anpassen"><b>${esc(ex.name)}</b><span>${esc([ex.where, doseText(ex, s), it.optional ? 'optional' : '', it.ss && ssOn() ? 'Supersatz' : ''].filter(Boolean).join(', '))}</span></button>
        <div class="pe-tools"><span class="stepper"><button class="icon-btn" data-a="plan.sets" data-v="-1" ${at}${s <= 1 ? ' disabled' : ''} aria-label="Ein Satz weniger">${ic('minus')}</button><b class="num">${s}</b><button class="icon-btn" data-a="plan.sets" data-v="1" ${at}${s >= 8 ? ' disabled' : ''} aria-label="Ein Satz mehr">${ic('plus')}</button></span><span class="small muted">${s === 1 ? 'Satz' : 'Sätze'}</span><span class="grow"></span>
          <button class="icon-btn turn-up" data-a="plan.move" data-v="-1" ${at}${i === 0 ? ' disabled' : ''} aria-label="${esc(ex.name)} nach oben">${ic('chev')}</button><button class="icon-btn turn-down" data-a="plan.move" data-v="1" ${at}${i >= n - 1 ? ' disabled' : ''} aria-label="${esc(ex.name)} nach unten">${ic('chev')}</button>
          <button class="icon-btn" data-a="plan.drop" ${at}${n <= 1 ? ' disabled' : ''} aria-label="${esc(ex.name)} aus dem Plan nehmen">${ic('trash')}</button></div></li>`; }).join('');
    openDialog(`<div data-pe="${esc(pid)}">${dlgHead('Plan bearbeiten')}<div class="form-grid">
        <label class="field"><span>Name</span><input value="${esc(p.name)}" maxlength="40" data-c="plan.name" data-plan="${esc(pid)}"></label>
        <label class="field"><span>Schwerpunkt</span><input value="${esc(p.focus || '')}" maxlength="80" placeholder="z. B. Rücken, Beine" data-c="plan.focus" data-plan="${esc(pid)}"></label></div>
      <div class="sec-head" style="margin:18px 0 4px"><h3 class="sec-title">Übungen</h3><span class="sec-meta">${n ? 'etwa ' + min + ' Minuten' : ''}</span></div>
      ${planFocus(p)}${n ? `<ul class="pe-list">${rows}</ul>` : '<p class="small ink2">Noch leer. Füg die erste Übung hinzu.</p>'}
      <button class="btn quiet block" data-a="plan.add" data-plan="${esc(pid)}" style="margin-top:10px">${ic('plus')}Übung hinzufügen</button>
      <div class="settings-list" style="margin-top:14px">
        ${turns ? `<div><label class="toggle"><input type="checkbox" data-c="plan.turn" data-plan="${esc(pid)}"${p.extra ? '' : ' checked'}><span><span class="lbl">Im Wechsel trainieren</span><span class="hint" style="display:block">Die Pläne im Wechsel kommen der Reihe nach dran und zählen für die Sätze pro Woche. Ausgeschaltet startest du den Plan, wann du willst.</span></span></label></div>` : ''}
        <div><label class="toggle"><input type="checkbox" data-c="plan.ss"${ssOn() ? ' checked' : ''}><span><span class="lbl">Supersätze</span><span class="hint" style="display:block">Gilt für alle Pläne. Ausgeschaltet machst du jede Übung einzeln fertig, mit der normalen Pause.</span></span></label></div></div>
      <div class="sheet-foot"><button class="btn ghost left" data-a="plan.delete" data-plan="${esc(pid)}"${turns ? '' : ' disabled'}>${ic('trash')}Löschen</button><button class="btn quiet" data-a="plan.copy" data-plan="${esc(pid)}">${ic('copy')}Kopieren</button><button class="btn" data-a="dlg.close">Fertig</button></div></div>`);
  }
  // Share of posture in one plan and in all plans that take turns, right where sets and exercises change (2.31)
  function planFocus(p) {
    const own = GY.split(S, p.items.filter(it => !it.optional).map(it => [it.ex, GY.setsOf(S, it)])).share; if (own == null) return '';
    const week = E.rotation(S).some(x => x.id === p.id) ? GY.balance(S, E.today()).plan.share : null, low = (week == null ? own : week) < GY.FOCUS.low;
    return `<p class="small ${low ? 'foc-warn' : 'muted'} pe-foc">${pct0(own)} Haltung in diesem Plan${week == null ? '' : ', ' + pct0(week) + ' in der ganzen Woche'}. Ziel sind 60 %.</p>`;
  }
  function newPlanDialog() {
    const P = S.training.plans.filter(p => p.id !== 'home' && p.items.length);
    openDialog(`${dlgHead('Neuer Plan')}<form class="form-grid" id="np-form" onsubmit="return false">
      <label class="field full"><span>Womit anfangen?</span><select name="from"><optgroup label="Vorlage">${GY.TEMPLATES.map(([k, n, f]) => `<option value="tpl:${k}">${esc(n)}: ${esc(f)}</option>`).join('')}</optgroup><optgroup label="Gleiche Muskeln, andere Geräte">${P.map(p => `<option value="alt:${esc(p.id)}">Wie ${esc(p.name)}, mit anderen Geräten</option>`).join('')}</optgroup><optgroup label="Kopie">${P.map(p => `<option value="${esc(p.id)}">Kopie von ${esc(p.name)}</option>`).join('')}</optgroup><optgroup label="Leer"><option value="">Leer, ich füge alles selbst hinzu</option></optgroup></select></label>
      <label class="field full"><span>Name</span><input name="name" maxlength="40" placeholder="Leer lassen: Name der Vorlage"></label>
      <label class="toggle full"><input type="checkbox" name="turn"><span><span class="lbl">Im Wechsel mit den anderen Plänen</span><span class="hint" style="display:block">Sonst startest du ihn, wann du willst; der Wechsel bleibt, wie er ist.</span></span></label></form>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="plan.create">Anlegen</button></div>`);
  }
  // "Take over into a plan": instead of the exercise it stood in for, or in addition
  function keepDialog(id, from) {
    const row = (p, i) => `<button class="alt" data-a="keep.do" data-id="${esc(id)}" data-plan="${esc(p.id)}" data-i="${i}"><b>${esc(p.name)}${i >= 0 ? ': statt ' + esc(exName(p.items[i].ex)) : ': zusätzlich'}</b><span>${i >= 0 ? 'Die alte Übung bleibt mit ihrem Verlauf in der App.' : 'Kommt ans Ende des Plans.'}</span></button>`;
    const list = S.training.plans.filter(p => p.id !== 'home' && !p.items.some(it => it.ex === id)).map(p => { const i = from ? p.items.findIndex(it => it.ex === from) : -1; return (i >= 0 ? row(p, i) : '') + row(p, -1); }).join('');
    openDialog(`${dlgHead(exName(id) + ' in einen Plan')}${list ? `<div class="alt-list">${list}</div>` : '<p class="small ink2">Die Übung steht schon in allen Plänen.</p>'}<div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Schließen</button></div>`);
  }

  // ---------- Other machines in the running session ----------
  const lastTxt = id => { const l = E.lastEntry(S, id), ex = exById(id); if (!l || !ex) return ''; const t = l.sets[0]; return ex.type === 'time' ? 'zuletzt ' + t.reps + ' s' : 'zuletzt ' + kgText(+t.kg || 0, ex) + ' × ' + t.reps; };
  const nextAfter = (a, ei) => a.entries.findIndex((e, k) => k > ei && !e.skip && !exFin(e));
  function gearDialog(ei) {
    const a = S.training.active, e = a && a.entries[ei]; if (!e) return;
    const ex = exById(e.ex), here = new Set(a.entries.map(x => x.ex)), nx = nextAfter(a, ei);
    const ids = [e.orig, ...((exById(e.orig || e.ex) || {}).alts || []), ...GY.alternatives(S, e.ex, { all: true }).map(x => x.id)].filter((id, i, L) => id && id !== e.ex && !here.has(id) && L.indexOf(id) === i && (exById(id) || GY.isCatId(id)));
    // What Chris already knows first: weights are there, no trying around while the machine is taken
    const known = ids.filter(id => lastTxt(id)), list = [...known, ...ids.filter(id => !known.includes(id))].slice(0, 6);
    const card = id => { const x = exById(id) || GY.CATALOG.find(c => GY.catId(c.key) === id), l = lastTxt(id); return `<button class="alt" data-a="gear.swap" data-e="${ei}" data-id="${esc(id)}"><b>${esc(x.name)}</b><span>${esc([GY.KIND_NAME[GY.kindOf(x)], x.where, l || 'neu für dich'].filter(Boolean).join(', '))}</span></button>`; };
    openDialog(`${dlgHead('Statt ' + ex.name)}
      ${nx >= 0 ? `<button class="alt gear-later" data-a="gear.later" data-e="${ei}"><b>${ic('timer')}Besetzt? Später machen</b><span>Zuerst ${esc(exName(a.entries[nx].ex))}, danach geht es hier weiter.</span></button>` : ''}
      ${list.length ? `<h3 class="mini-h">Gleiche Muskeln, anderes Gerät</h3><div class="alt-list">${list.map(card).join('')}</div>` : ''}
      <p class="small muted" style="margin:10px 0 0">Der Tausch gilt für heute. Gefällt dir das Gerät, nimmst du es danach in deinen Plan.</p>
      <div class="sheet-foot"><button class="btn quiet" data-a="gear.all" data-e="${ei}">Alle Geräte und Übungen</button><button class="btn quiet" data-a="dlg.close">Schließen</button></div>`);
  }
  // One entry of the running session, with the suggested weight in every open set
  function newEntry(id, n, more) {
    const ex = exById(id), e = Object.assign({ ex: id, orig: id, ss: null, optional: false, sugg: E.suggestion(S, ex) }, more || {});
    e.sets = Array.from({ length: Math.max(1, n || ex.sets) }, () => ({ kg: ex.type === 'time' ? 0 : e.sugg.kg, reps: null, done: false }));
    return e;
  }
  // Another machine for today. Sets already done stay with the machine they were done on.
  function sessionSwap(ei, id0) {
    const a = S.training.active, id = GY.ensure(S, id0), e = a.entries[ei]; if (!id || !e || id === e.ex) return;
    if (hold.e >= 0) holdStop(false);
    const before = a.entries.slice(), was = exName(e.ex), done = e.sets.filter(x => x.done), left = e.sets.length - done.length;
    const n = newEntry(id, left || 1, { orig: e.orig || e.ex, optional: !!e.optional });
    if (e.ss) n.ss = e.ss;
    const old = done.length ? Object.assign({}, e, { sets: done, open: false }) : null;
    a.entries.splice(ei, 1, ...(old ? [old, n] : [n]));
    const at = old ? ei + 1 : ei; GY.carryOn(S, a, at);
    save(); closeDialog(); render(); sxAlign(at);
    toast('Heute ' + exName(id) + ' statt ' + was, () => { a.entries = before; });
  }
  function sessionAdd(id0) {
    const a = S.training.active, id = GY.ensure(S, id0); if (!a || !id) return;
    const had = a.entries.length; a.entries.push(newEntry(id, 0, { added: true })); GY.carryOn(S, a, had);
    save(); closeDialog(); render(); sxAlign(had, true);
    toast(exName(id) + ' steht jetzt am Ende', () => { a.entries.splice(a.entries.findIndex(x => x.ex === id && x.added), 1); });
  }

  // ---------- The next set ----------
  const setText = (n, ex) => n.time ? n.reps + ' s halten' : kgText(n.kg, ex) + ' × ' + n.reps + (ex.perSide ? ' je Seite' : '');
  function nextBox(a, ei) {
    const n = GY.nextSet(S, a, ei); if (!n) return '';
    const ex = exById(a.entries[ei].ex);
    const why = n.asked ? n.why + ' ' + n.tip : 'Tipp deine Reserve an, dann passe ich ' + (n.i + 1 === a.entries[ei].sets.length ? 'den letzten Satz' : 'Satz ' + (n.i + 1)) + ' genau an.';
    return `<div class="nx ${n.asked ? 'on ' + n.dir : 'ask'}" id="nx-${ei}"><div class="nx-t"><span class="nx-k">Satz ${n.i + 1}</span><b class="num">${esc(setText(n, ex))}</b></div><p class="nx-w">${esc(why)}</p></div>`;
  }
  // After typing: suggestion, open rows and the rest bar follow without rebuilding the page (the field keeps the focus)
  function paintNext(ei, keep) {
    const a = S.training.active; if (!a) return;
    const n = GY.carryOn(S, a, ei), box = document.getElementById('nx-' + ei);
    if (box) box.outerHTML = nextBox(a, ei) || '';
    if (n) a.entries[ei].sets.forEach((x, k) => {
      if (x.done) return;
      const kg = document.querySelector(`#ex-${ei} [data-i="set.kg"][data-s="${k}"]`), reps = document.querySelector(`#ex-${ei} [data-i="set.reps"][data-s="${k}"]`);
      if (kg && kg !== keep) kg.value = x.kg == null ? '' : x.kg; if (reps) reps.placeholder = n.reps;
    });
    restPaint(a, ei);
  }
  // What comes after the rest: the next set of this exercise (or its partner in a superset), else the next open exercise
  function restNext(a, ei) {
    const say = (i, name) => { const n = GY.nextSet(S, a, i); if (!n) return null; const ex = exById(a.entries[i].ex), t = setText(n, ex); return { t: (name ? ex.name : 'Satz ' + (n.i + 1)) + ': ' + t, full: ex.name + ', Satz ' + (n.i + 1) + ': ' + t }; };
    const e = a.entries[ei], cnt = x => x.sets.filter(s => s.done).length;
    if (e && e.ss) { const p = a.entries.findIndex((x, k) => k !== ei && x.ss === e.ss && !x.skip && !exFin(x)); if (p >= 0 && (cnt(a.entries[p]) < cnt(e) || p < ei)) return say(p, true); }
    if (e && !e.skip && !exFin(e)) return say(ei);
    const j = nextOpen(a);
    return j >= 0 ? say(j, true) : { t: 'Alle Übungen geschafft', full: 'Alle Übungen geschafft' };
  }
  function restPaint(a, ei) { if (rest.ei !== ei || $('#rest').classList.contains('hidden')) return; rest.next = restNext(a, ei); tickRest(); }

  // ---------- Warming up: made for the exercises of the day (2.33); once closed, it stays closed ----------
  // Movements and their choice in mob.js (warmup), the timer with figure in ui-mob.js (warmStart). Here the list with ticks.
  const warmFor = (items, min) => MB.warmup(S, items.map(it => ({ ex: it.ex, n: it.sets && it.sets.length ? it.sets.length : GY.setsOf(S, { ex: it.ex, sets: +it.sets || 0 }) })), { day: MB.dayOf(new Date()), min: min || 4 });
  const warmMin = limit => (limit && limit <= 45 ? 3 : 4); // little time: less of it, the light first set does most
  // Fixed when the session starts, so that it does not change while he is at it; a session begun before 2.33 gets its own now
  function warmOf(a) {
    if (!a.wu) { const P = warmFor(a.entries.filter(e => !e.skip), warmMin(a.limit)); a.wu = P.items; a.wuFor = a.entries.length ? P.parts : []; a.warm = {}; }
    return a.wu;
  }
  // A guided warm-up still open ends with the training
  const warmDrop = () => { if (mobLive() && mobLive().art === 'warm') S.mob.active = null; };
  const warmTime = W => MB.minutes(W, MB.slow(S));
  function warmBlock(a) {
    const W = warmOf(a), on = i => !!(a.warm && a.warm[i]), n = W.filter((w, i) => on(i)).length, all = n >= W.length, live = mobLive() && mobLive().art === 'warm';
    const shut = a.warmShut != null ? a.warmShut : all || !!coach().warmShut;
    return `<section class="panel warm-box"><button class="warm-head" data-a="warm.fold" aria-expanded="${!shut}"><span class="grow"><b>Aufwärmen</b> <span class="muted small num">${n ? n + ' von ' + W.length : warmTime(W) + ' Minuten'}</span></span><span class="fold-chev${shut ? '' : ' up'}" aria-hidden="true">${ic('chev')}</span></button>
      ${shut ? '' : `<p class="small muted warm-for">${(a.wuFor || []).length ? 'Passend zu heute: ' + esc(MB.list(a.wuFor)) + '.' : 'Für den ganzen Körper, weil beim Start noch kein Gerät feststand.'}</p>
      ${live ? `<a class="btn sm block" href="#/training/dehnen">${ic('play')}Aufwärmen fortsetzen</a>` : `<button class="btn sm block${all ? ' quiet' : ''}" data-a="warm.go">${ic('play')}${all ? 'Noch einmal mit Timer' : 'Mit Figur und Timer'}</button>`}
      <ul class="checklist warm-list">${W.map((w, i) => { const x = MB.ex(w.ex); return `<li class="${on(i) ? 'done' : ''}"><button class="check" data-a="warm" data-i="${i}" aria-pressed="${on(i)}" aria-label="${esc(x.n)}">${ic('check')}</button><button class="warm-pic" data-a="mob.ex" data-id="${x.id}" aria-label="${esc(x.n)} ansehen">${poseStill(x.id)}</button><div class="check-body"><div class="check-name">${esc(x.n)}</div><div class="check-meta num">${mobDose(w)}</div></div></li>`; }).join('')}</ul>`}</section>`;
  }
  // The light set before the first big exercise for the legs and the first for the upper body
  function warmSetLine(a, ei, ex) {
    const w = GY.warmSet(S, a, ei);
    return w ? `<p class="exb-warm small">${ic('training')}<span><b>Aufwärmsatz:</b> ${w.reps} × ${esc(kgText(w.kg, ex))}, locker. Er zählt nicht mit.</span></p>` : '';
  }
  // On the plan page: one card per plan, the next one open
  function warmPlans(next) {
    const L = S.training.plans.filter(p => p.items.length).map(p => { const T = todayPlan(p); return { p, W: warmFor(T.items.map(it => ({ ex: it.ex, sets: setsToday(it) })), warmMin(T.min)) }; }).filter(x => x.W.items.length); if (!L.length) return '';
    return `<h2 class="block-title">Aufwärmen, passend zum Plan</h2><div class="warm-plans">${L.map(({ p, W }) => `<details class="panel warm-plan"${p.id === next ? ' open' : ''}><summary><b>${esc(p.name)}</b> <span class="muted small">${W.min} Minuten: ${esc(MB.list(W.parts))}</span></summary>
      <ul class="mob-strip">${W.items.map(it => `<li><button data-a="mob.ex" data-id="${it.ex}" aria-label="${esc(mobName(it))} ansehen">${poseStill(it.ex)}<span>${soft(mobName(it))}</span><span class="muted num">${mobDose(it)}</span></button></li>`).join('')}</ul></details>`).join('')}</div>
      <p class="small muted warm-note">Im Training läuft das Aufwärmen auf Wunsch mit Figur und Timer. Danach steht bei der ersten großen Übung für Beine und Oberkörper ein leichter Aufwärmsatz mit etwa halbem Gewicht. Hast du wenig Zeit, reicht der. ${src('time')}</p>`;
  }

  // ---------- Fixed head: cards start exactly at its line ----------
  // Every jump puts the card's upper edge on the lower edge of the head. If the page is too short for that, #sx-pad makes
  // room below. A smooth jump interrupted by a rebuild goes on, and its end is checked once more.
  const sx = { to: null, pad: 0, timer: null };
  const sxHead = () => { const h = document.getElementById('sx-head'); return h ? h.getBoundingClientRect().height : 0; };
  function sxAlign(ei, smooth) {
    const el = document.getElementById('ex-' + ei); if (!el || !sxHead()) return;
    const y = Math.max(0, window.scrollY + el.getBoundingClientRect().top - sxHead()), room = document.documentElement.scrollHeight - window.innerHeight;
    if (y > room) { sx.pad += Math.ceil(y - room); const p = document.getElementById('sx-pad'); if (p) p.style.height = sx.pad + 'px'; }
    let soft = !!smooth; try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) soft = false; } catch (e) { /* old browser */ }
    sx.to = soft ? ei : null; clearTimeout(sx.timer);
    window.scrollTo({ top: y, behavior: soft ? 'smooth' : 'auto' });
    if (soft) sx.timer = setTimeout(sxSettle, 900);
  }
  function sxSettle() {
    clearTimeout(sx.timer); if (sx.to == null) return;
    const ei = sx.to, el = document.getElementById('ex-' + ei); sx.to = null;
    if (el && Math.abs(el.getBoundingClientRect().top - sxHead()) > 0.75) sxAlign(ei);
  }
  // After every rebuild: head height for the browser's own scrolling, the next exercise visible in the row of chips
  function sxRender(on) {
    const root = document.documentElement;
    root.style.scrollPaddingTop = on && sxHead() ? sxHead() + 'px' : '';
    if (!on) { sx.to = null; return; }
    const c = document.querySelector('.sx-chip.next'), row = c && c.parentElement;
    if (row) row.scrollLeft = Math.max(0, c.offsetLeft - row.offsetLeft - 28);
    if (sx.to != null) sxAlign(sx.to, true);
  }
  window.addEventListener('scrollend', () => { if (sx.to != null) sxSettle(); });
  ['touchstart', 'wheel'].forEach(t => window.addEventListener(t, () => { sx.to = null; clearTimeout(sx.timer); }, { passive: true }));
  window.addEventListener('resize', () => { if (document.getElementById('sx-head')) document.documentElement.style.scrollPaddingTop = sxHead() + 'px'; });

  Object.assign(A, {
    'time.set': el => { coach().time = { d: E.today(), min: +el.dataset.v || 0 }; save(); render(); },
    'plan.edit': el => planDialog(el.dataset.plan),
    'plan.sets': el => { const { plan, i, v } = el.dataset, it = planBy(plan).items[+i]; GY.planSets(S, plan, +i, GY.setsOf(S, it) + +v); save(); render(); reDialog(() => planDialog(plan), `[data-a="plan.sets"][data-i="${i}"][data-v="${v}"]`); },
    'plan.move': el => { const { plan, i, v } = el.dataset; if (!GY.planMove(S, plan, +i, +v)) return; save(); render(); reDialog(() => planDialog(plan), `[data-a="plan.move"][data-i="${+i + +v}"][data-v="${v}"]`); },
    'plan.drop': el => { const { plan, i } = el.dataset, rm = GY.planRemove(S, plan, +i); if (!rm) return; save(); render(); reDialog(() => planDialog(plan)); toast(exName(rm.ex) + ' herausgenommen', () => { planBy(plan).items.splice(+i, 0, rm); }); },
    'plan.copy': el => { const p = GY.planNew(S, { from: el.dataset.plan, extra: true }); save(); render(); planDialog(p.id); toast('Kopie angelegt'); },
    'plan.delete': el => { const p = planBy(el.dataset.plan); if (!p) return; planLeave(el); confirmDlg(p.name + ' löschen?', 'Deine Trainings mit diesem Plan bleiben im Verlauf.', 'Löschen', () => { const r = GY.planDelete(S, p.id); if (!r) { toast('Ein Plan mit Übungen muss bleiben.'); return; } save(); render(); toast(p.name + ' gelöscht', () => { S.training.plans.splice(r.i, 0, r.plan); }); }, true); },
    'plan.new': () => newPlanDialog(),
    'plan.create': () => { const f = new FormData($('#np-form')), p = GY.planNew(S, { name: f.get('name'), from: f.get('from'), extra: !f.get('turn') }); save(); render(); planDialog(p.id); toast(p.name + ' angelegt'); },
    'free.start': () => { if (S.training.active) { location.hash = '#/training/session'; return; } startSessionWith({ plan: 'frei', name: 'Freies Training', items: [] }); },
    'gear.open': el => gearDialog(+el.dataset.e),
    'gear.swap': el => sessionSwap(+el.dataset.e, el.dataset.id),
    'gear.later': el => {
      const a = S.training.active, ei = +el.dataset.e, j = nextAfter(a, ei); if (j < 0) return;
      if (hold.e >= 0) holdStop(false);
      const before = a.entries.slice(), [e] = a.entries.splice(ei, 1); a.entries.splice(j, 0, e); delete e.at;
      save(); closeDialog(); render(); sxAlign(nextOpen(a));
      toast(exName(e.ex) + ' kommt nach ' + exName(a.entries[j - 1].ex), () => { a.entries = before; });
    },
    'gear.all': el => pickerDialog('s-swap', S.training.active.plan, +el.dataset.e),
    'gear.add': () => pickerDialog('s-add', S.training.active.plan),
    'keep.open': el => keepDialog(el.dataset.id, el.dataset.from || ''),
    'keep.do': el => {
      const { id, plan } = el.dataset, i = +el.dataset.i, p = planBy(plan), old = i >= 0 ? GY.planReplace(S, plan, i, id) : null;
      if (i < 0 && !GY.planAdd(S, plan, id)) return;
      save(); closeDialog(); render();
      toast(exName(id) + (old ? ' ersetzt ' + exName(old) + ' in ' : ' steht jetzt in ') + p.name, () => { if (old) GY.planReplace(S, plan, i, old); else p.items = p.items.filter(it => it.ex !== id); });
    },
    // A free session becomes a plan of its own
    'free.keep': el => { const s = S.training.sessions.find(x => x.id === el.dataset.id); if (!s) return; const p = GY.planNew(S, { name: 'Mein Plan', items: s.entries.map(e => ({ ex: e.ex })), extra: true }); s.entries.forEach((e, i) => { if (p.items[i]) GY.planSets(S, p.id, i, e.sets.length); }); save(); render(); planDialog(p.id); toast('Plan angelegt. Gib ihm einen Namen.'); },
    'warm.fold': el => { const a = S.training.active; a.warmShut = el.getAttribute('aria-expanded') === 'true'; coach().warmShut = a.warmShut; save(); render(); },
    'session.resume': () => { const a = ui.lastActive; if (!a || S.training.active) return; S.training.sessions = S.training.sessions.filter(x => x.id !== a.id); S.training.active = a; ui.lastActive = null; save(); closeDialog(); location.hash = '#/training/session'; render(); }
  });
  Object.assign(C, {
    'time.own': el => { const v = Math.round(+el.value); coach().time = { d: E.today(), min: v >= 10 ? Math.min(180, v) : 0 }; save(); render(); },
    'plan.name': el => { const p = planBy(el.dataset.plan), v = el.value.trim(); if (v) p.name = v; else el.value = p.name; save(); render(); },
    'plan.focus': el => { planBy(el.dataset.plan).focus = el.value.trim(); save(); render(); },
    'plan.turn': el => { const p = planBy(el.dataset.plan); if (el.checked) delete p.extra; else { p.extra = true; if (!S.training.plans.some(x => x.id !== 'home' && !x.extra && x.items.length)) { delete p.extra; el.checked = true; toast('Mindestens ein Plan bleibt im Wechsel.'); } } save(); render(); },
    'plan.ss': el => { coach().ss = el.checked; save(); render(); }
  });
