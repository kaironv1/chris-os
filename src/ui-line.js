  // ---------- Eine Zeile für alles (2.40) – inserted into app.js at build time ----------
  // One field on top of Heute. What is typed shows at once as what it becomes, or as the answer; line.js reads it, here it is carried out.
  // Every entry brings its way back along, so one „Rückgängig“ takes the whole line back. The stickers (ui-tags.js) run the same lines.
  const LN = window.Line, lineUi = { text: '', r: null, notes: [], back: '' };
  IC.line = '<path d="M4 7.5h16M4 12h9M4 16.5h6"/><path d="M14.5 19.5l1-3.4 4-4a1.4 1.4 0 0 1 2 2l-4 4z"/>';
  // What only the app knows: names of an outfit, the suggestion for a day, weather in words
  const lineNames = ids => { const L = ids.map(item).filter(Boolean).map(i => capF(i.label)); return listDe(L); };
  // now: the degrees of this moment, otherwise the whole day
  function lineWx(d, now) {
    const hs = S.settings.home, t = E.today(), from = d === t ? new Date().getHours() : 6, x = hs && WX && WX.hk === wxKey(hs) ? WT.day(WX.home, d, from) : null; if (!x) return null;
    const os = S.settings.office, y = E.dayType(S, d) === 'buero' && os && WX.ok === wxKey(os) ? WT.day(WX.office, d, from) : null, say = z => [sky(z.code), WT.span(z.lo, z.hi), WT.wetText(z)].filter(Boolean).join(', ');
    const n = now && d === t ? WT.now(WX.home, WX.at, new Date()) : null; if (n && n.t != null) return { a: WT.deg(n.t) + (n.a != null && Math.round(n.a) !== Math.round(n.t) ? ', gefühlt ' + WT.deg(n.a) : ''), s: say(x) };
    return { a: say(x), s: (y ? 'Am Büro: ' + say(y) + '. ' : '') + capF(LN.dayWord(d, t)) };
  }
  const lineDue = () => { const d = E.today(); return medsDue(d).filter(x => !x.done).map(x => x.m.name + ' ' + RM.show(x.t)).concat(rmOnHere() ? S.remind.list.filter(x => !(x.id in (S.remind.done[d] || {}))).map(x => x.text) : [], S.health.appts.filter(a => !a.done && a.date === d).map(a => docName(a.doc)), E.dueList(S, d).map(x => x.t.name)); };
  function lineWay(d) {
    const x = aheadDay(d), W = aheadLook(x), L = x.leave != null || x.away ? [] : AH.facts(x, W), B = AH.bag(x, W);
    return { a: x.leave != null ? 'Abreise' : x.away ? 'Du bist unterwegs' : x.k !== 'buero' ? (x.k === 'ho' ? 'Gar nicht, Homeoffice' : 'Gar nicht, du hast frei') : x.go ? 'Um ' + RM.show(x.go) + ' Uhr' : 'Die Uhrzeit fehlt noch', s: [capF(LN.dayWord(d, E.today())) + (L.length ? ', ' + L.join(', ') : ''), x.k === 'buero' && B.length ? 'Mitnehmen: ' + AH.list(B) : ''].filter(Boolean).join('. '), bag: AH.list(B) };
  }
  const lineSun = d => { const hs = S.settings.home, x = hs && WX && WX.hk === wxKey(hs) ? WT.day(WX.home, d, 0) : null; return x ? x.sun : null; };
  // What comes next at the gym, and whether today is a day for it
  function lineTrain() {
    const d = E.today(), a = S.training.active, p = S.training.plans.find(x => x.id === E.nextPlan(S)), w = H.warning(S, d), ks = p && areaOn('erholung') ? GY.planHeavy(S, p.items, GY.recovery(S)) : [];
    if (a) return { a: 'Du trainierst gerade', s: trName(a.name), href: '#/training/session' }; if (trRest(d)) return { a: 'Heute lieber schonen', s: w.red.concat(w.reasons).join(', ') };
    return p && p.items.length ? { a: trName(p.name), s: [trDone(d) ? 'Heute hast du schon trainiert' : 'Steht als Nächstes an', ks.length ? 'noch stark belastet: ' + mNames(ks) : ''].filter(Boolean).join(', ') } : { a: 'Noch kein Plan', s: '' };
  }
  // The meals of the week plan, for today those still to come
  function lineMeals(d) {
    const day = ((aheadPlan() || {}).days || []).find(x => x.date === d); if (!day || !day.items.length) return null;
    const late = day.items.filter(i => d !== E.today() || i.time >= nowHM()), L = late.length ? late : day.items; return { a: listDe(L.map(i => i.name)), s: capF(LN.dayWord(d, E.today())) + ', ' + n0(day.p, 0) + ' g Eiweiß' };
  }
  const lineX = () => ({ S, now: new Date(), rem: rmOnHere(), names: lineNames, prot: protTotal, due: lineDue, way: lineWay, weather: lineWx, sun: lineSun, train: lineTrain, meals: lineMeals, out: areaOn('raus') ? d => { const x = outOf(d); return x ? WT.outText(x) : ''; } : null,
    fit: d => { const { o } = dayFit(d); return o ? { names: fitNames(o) } : null; }, wave: () => { const L = waveNow(); return L ? { a: capF(L.word), s: WV.text(L) } : null; } });
  // What is switched off is not offered here either
  const lineHere = L => L.filter(p => { const a = AREA_OF[p.href.slice(2).split('/').slice(0, 2).join('/')]; return !a || areaOn(a); });
  const lineRead = (text, notes) => { const r = LN.read(text, Object.assign(lineX(), { notes })); r.page = lineHere(r.page); if (r.ask && r.ask.page) { r.ask.page = lineHere(r.ask.page); if (!r.ask.page.length) r.ask = { a: '', s: '', href: '', none: true }; } return r; };

  // ---------- Carrying it out ----------
  // One entry → the way back. Dates, times of day and amounts stand in the part, nothing is asked any more
  const LINE_DO = {
    weight: p => { const L = S.training.bodyweight, was = L.find(b => b.date === p.d); S.training.bodyweight = L.filter(b => b.date !== p.d).concat([{ date: p.d, kg: p.kg }]); return () => { S.training.bodyweight = S.training.bodyweight.filter(b => b.date !== p.d).concat(was ? [was] : []); }; },
    sleep: p => lineDay(p.d, x => { x.sleepH = p.h; delete x.sleepGh; }),
    scale: p => lineDay(p.d, x => { x[p.f] = p.x; }),
    breath: p => lineDay(p.d, x => { x.breath = p.x; }),
    temp: p => lineDay(p.d, x => { x.temp = p.t; if (p.t >= 38) { const e = H.tzEntry(x, p.tz); e.sym.fieber = Math.max(e.sym.fieber || 0, p.t >= 39 ? 3 : 2); e.none = false; H.syncDay(x); } }),
    none: p => lineDay(p.d, x => { Object.keys(x.tz || {}).forEach(k => { if (k !== 'ganz') delete x.tz[k]; }); const e = H.tzEntry(x, 'ganz'); e.sym = {}; e.none = true; H.syncDay(x); }),
    sym: p => { const U = []; for (let i = 0; i < p.days; i++) U.push(lineDay(E.addDays(p.d, i), x => {
      if (p.v2) { const e = H.tzEntry(x, i ? 'ganz' : p.tz); // „seit gestern Abend“: today all day
        e.sym[p.id] = p.v2; e.none = false; }
      else { H.parts(x).forEach(q => { delete H.tzEntry(x, q.k).sym[p.id]; }); H.syncDay(x); if (!H.parts(x).length) H.tzEntry(x, 'ganz').none = true; } // the last complaint is gone
      H.syncDay(x);
    })); return () => U.reverse().forEach(u => u()); },
    factor: p => lineDay(p.d, x => { x.f[p.f] = true; }),
    meas: p => lineDay(p.d, x => { if (!x.meas.includes(p.id)) x.meas.push(p.id); }),
    note: p => lineDay(p.d, x => { x.note = (x.note ? x.note.replace(/\s+$/, '') + '\n' : '') + p.text; }),
    rem: p => { const was = (S.remind.done[p.d] || {})[p.id]; if (!was) remSet(p.d, p.id, Date.now()); return () => remSet(p.d, p.id, was == null ? null : was); },
    med: p => { const I0 = S.health.intake, D = I0[p.d] = I0[p.d] || {}, one = D[p.id] = D[p.id] || {}, K = ((S.health.medSkip || {})[p.d] || {})[p.id], sk = K && K[p.t], was = one[p.t]; if (!was) one[p.t] = Date.now(); if (sk) delete K[p.t]; return () => { if (!was) delete one[p.t]; if (sk) K[p.t] = sk; }; },
    care: p => { if (S.grooming.last[p.id] === p.d) return () => {}; careSet(p.id, p.d); return () => careBack(p.id); },
    wash: p => lineWash(p.ids, true), clean: p => lineWash(p.ids, false),
    wear: p => { const o = suggestionFor(p.d).res.fav; if (!o) return () => {}; const w = { date: p.d, items: E.outfitIds(o), key: o.key, occasion: occFor(p.d) }; S.wardrobe.wear.push(w); return () => { S.wardrobe.wear = S.wardrobe.wear.filter(y => y !== w); }; },
    run: p => { const r = { id: uid('r'), date: p.d, min: p.min, km: p.km || null, feel: p.feel }; S.training.runs.push(r); return () => { S.training.runs = S.training.runs.filter(y => y.id !== r.id); }; },
    stretch: p => { const P = mobOffer().P, e = MB.entry(mobWhole({ art: 'halten', kind: 'abend', date: p.d, items: P.items, held: {}, did: {}, work: 0, kraft: 0, act: 0 })) || { date: p.d, id: 'dehnen', kind: 'abend', min: 10 }; if (p.min) e.min = p.min; const L = S.training.routineLog; L.push(e); return () => { const i = L.indexOf(e); if (i >= 0) L.splice(i, 1); }; },
    kind: p => { const D = S.settings.days = S.settings.days || {}, was = p.days.map(d => D[d]); p.days.forEach(d => { delete D[d]; if (E.dayType(S, d) !== p.x) D[d] = p.x; }); return () => p.days.forEach((d, i) => { if (was[i]) D[d] = was[i]; else delete D[d]; }); },
    appt: p => { const a = { id: uid('a'), done: false, doc: p.doc, date: p.d, time: p.time || '', reason: capF(p.why), vs: '' }; S.health.appts.push(a); return () => { S.health.appts = S.health.appts.filter(y => y.id !== a.id); }; },
    food: p => { const L = S.nutrition.log[p.d] || (S.nutrition.log[p.d] = []), auto = FD.slotAt(nowHM()), sl = p.slot || (p.time ? FD.slotAt(p.time) : p.d === E.today() ? auto : 'abend'), e = Object.assign({}, p.item, { id: uid('n'), t: Date.now(), slot: sl, time: p.time || (p.d === E.today() && sl === auto ? nowHM() : FD.SLOT_TIME[sl]) }); ['side', 'fuzzy', 'skip'].forEach(k => delete e[k]); L.push(e); L.sort((a, b) => ((a.time || '') < (b.time || '') ? -1 : 1)); return () => { S.nutrition.log[p.d] = (S.nutrition.log[p.d] || []).filter(y => y.id !== e.id); }; }
  };
  // A day of the check-in as it was before; a day that did not exist goes again
  function lineDay(d, fn) { const was = S.health.days[d] ? JSON.stringify(S.health.days[d]) : null; fn(hEdit(d)); return () => { if (was) S.health.days[d] = JSON.parse(was); else delete S.health.days[d]; }; }
  function lineWash(ids, on) { const L = ids.map(item).filter(i => i && !!i.laundry !== on); L.forEach(i => { i.laundry = on; }); return () => L.forEach(i => { i.laundry = !on; }); }
  const lineOk = r => !!r && r.parts.length > 0 && !r.parts.some(p => p.ask || p.bad);
  // → what was entered in words, and the way back for all of it
  function lineDo(parts) {
    const U = parts.map(p => LINE_DO[p.k](p)), F0 = parts.filter(p => p.k === 'food'), prot = F0.reduce((s, p) => s + (p.item.p || 0), 0), say = p => p.k === 'weight' ? p.v : p.k === 'sym' ? p.n + ' ' + p.v.replace(/, .*$/, '') : p.k === 'scale' ? p.n + ' ' + p.v.replace(/ von 5.*$/, '') : p.k === 'breath' ? 'Atem ' + p.v : p.k === 'sleep' ? 'Schlaf ' + p.v : p.k === 'temp' ? p.v : p.k === 'kind' ? p.n + ' ' + p.v : p.k === 'care' ? p.n : p.k === 'note' ? 'Notiz' : p.k === 'wash' ? p.n + ' in die Wäsche' : p.n;
    const L = parts.map(say), msg = (L.length > 3 ? L.slice(0, 3).join(', ') + ' und ' + (L.length - 3) + ' weitere' : listDe(L)) + (F0.length && F0.length === parts.length && prot >= 1 ? ', ' + gText(prot) + ' Eiweiß' : '');
    return { msg, undo: () => U.reverse().forEach(u => u()) };
  }

  // ---------- The field and its window ----------
  const lineBar = () => areaOn('zeile') ? `<button class="line-open" data-a="line.open">${ic('line')}<span>Eintragen oder fragen</span></button>` : '';
  const LINE_TRY = ['Halskratzen stark', 'morgen Homeoffice', 'Wann war ich zuletzt erkältet?', 'Was hatte ich am ' + (() => { const d = new Date(); d.setDate(d.getDate() - 3); return d.getDate(); })() + '. an?'];
  function lineTry() {
    const kg = weights().slice(-1)[0], own = quickList(E.today()).filter(x => x.text).slice(0, 2).map(x => x.text);
    return `<div class="line-try" role="group" aria-label="Beispiele">${own.concat(own.length ? [] : ['Espresso'], [kg ? n0(kg.kg) + ' kg' : '7 h geschlafen'], LINE_TRY).map(t => `<button class="chip" data-a="line.fill" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  }
  const linePart = (p, i) => `<li class="line-row${p.bad ? ' bad' : ''}"><span class="line-n">${esc(p.n)}${p.fuzzy ? ' <span class="tag">erkannt</span>' : ''}${p.day ? ` <span class="muted">${esc(p.day)}</span>` : ''}</span><span class="line-v num">${esc(p.v || '')}</span>${p.s ? `<span class="line-s">${esc(p.s)}</span>` : ''}${p.pick ? `<span class="line-pick">${p.pick.map(w => `<button class="chip" data-a="line.pick" data-i0="${i}" data-v="${esc(w)}">${esc(w)}</button>`).join('')}</span>` : ''}</li>`;
  const lineGo = (href, label) => `<button class="line-go" data-a="line.to" data-h="${esc(href)}"><span>${esc(label)}</span>${ic('chev')}</button>`;
  function lineAnswer(a) {
    if (a.none) return '<p class="line-none">Darauf gibt es hier noch keine Antwort. Frag zum Beispiel, wann etwas zuletzt war oder was du an einem Tag anhattest.</p>';
    if (a.page) return a.page.map(p => lineGo(p.href, p.n)).join('');
    const w = a.worn && wornOn(a.worn), o = w ? E.fromIds(S, w.items, ctxFor(a.worn)) : a.fit ? dayFit(a.fit).o : null, pic = a.item && !w ? item(a.item) : null;
    return `<div class="line-a${o || pic ? ' pic' : ''}">${o && o.bottom ? `<span class="day-fig">${fitFig(o, 'Figur im Outfit')}</span>` : pic ? `<span class="g-art">${art(pic)}</span>` : ''}<div><p class="line-big">${esc(a.a)}</p>${a.s ? `<p class="line-sub">${esc(a.s)}</p>` : ''}</div></div>${a.href ? lineGo(a.href, 'Ansehen') : ''}`;
  }
  function lineShow(r) {
    if (!lineUi.text.trim() || r.help) return lineTry();
    if (r.ask) return lineAnswer(r.ask);
    const q = r.parts.length ? '' : r.page.map(p => lineGo(p.href, p.n)).join('') + (r.items || []).map(id => `<button class="line-go" data-a="line.piece" data-id="${esc(id)}"><span>${esc(capF(item(id).label))}</span>${ic('chev')}</button>`).join('');
    const rest = q ? '' : r.skip.map(u => `<li class="line-row unk"><span class="line-n">„${esc(u)}“ zählt nicht mit</span><span class="line-pick"><button class="chip" data-a="line.note" data-v="${esc(u)}">Als Notiz</button></span></li>`).join('') + r.rest.map(u => `<li class="line-row unk"><span class="line-n">„${esc(u)}“ nicht erkannt</span><span class="line-pick"><button class="chip" data-a="line.note" data-v="${esc(r.note[u] || u)}">Als Notiz</button><button class="chip" data-a="line.food" data-v="${esc(u)}">Als Lebensmittel</button></span></li>`).join('');
    return (r.parts.length || rest ? `<ul class="line-list">${r.parts.map(linePart).join('')}${rest}</ul>` : '') + q;
  }
  function linePaint() {
    const box = $('#line-prev'), ok = $('#line-ok'); if (!box) return;
    const r = lineUi.r = lineUi.text.trim() ? lineRead(lineUi.text, lineUi.notes) : null; box.innerHTML = lineShow(r);
    ok.disabled = !lineOk(r); ok.parentElement.classList.toggle('hidden', !!(r && (r.ask || r.help || (!r.parts.length && (r.page.length || r.items)))));
  }
  function lineOpen(text) {
    lineUi.text = text || ''; lineUi.notes = [];
    openDialog(`${dlgHead('Eintragen oder fragen')}<input class="nf-in line-in" id="line-in" type="text" enterkeyhint="done" autocomplete="off" value="${esc(lineUi.text)}" placeholder="z. B. Espresso oder 74,1 kg" data-i="line.text" data-enter="line.go" aria-label="Eintragen oder fragen" autofocus>
      <div class="line-prev" id="line-prev" aria-live="polite"></div>
      <div class="sheet-foot"><button class="btn" id="line-ok" data-a="line.go" disabled>Eintragen</button></div>`);
    linePaint();
  }
  // From „Als Lebensmittel“ back to the line as it was typed; a food just saved is known there
  const lineReturn = () => { const t = lineUi.back; lineUi.back = ''; if (!t) return false; lineOpen(t); return true; };
  const lineSet = t => { const el = $('#line-in'); if (!el) return; lineUi.text = el.value = t; linePaint(); el.focus(); el.setSelectionRange(t.length, t.length); };
  Object.assign(A, {
    'line.open': () => lineOpen(''),
    'line.fill': el => lineSet(el.dataset.v),
    // „stark“, „links“, „30 Minuten“: the word goes behind the piece it belongs to
    'line.pick': el => { const p = lineUi.r.parts[+el.dataset.i0], t = lineUi.text, w = ' ' + el.dataset.v; lineSet(t.slice(0, p.at) + w + t.slice(p.at)); },
    'line.go': () => {
      linePaint(); const r = lineUi.r; if (!r) return;
      if (r.ask || !r.parts.length) { const to = r.page.length ? r.page[0].href : r.ask && r.ask.page ? r.ask.page[0].href : ''; if (to) A['line.to']({ dataset: { h: to } }); else if ($('#line-in')) $('#line-in').blur(); return; }
      if (!lineOk(r)) return;
      const x = lineDo(r.parts), rest = r.rest.join(', '); save();
      if (rest) { render(); lineSet(rest); } else { closeDialog(); render(); }
      toast(x.msg + (rest ? ' eingetragen. Nicht erkannt: ' + rest : ' eingetragen'), x.undo);
    },
    // Next to other entries it becomes one of them, alone it is saved at once
    'line.note': el => { const r = lineUi.r; if (r && (r.parts.length || r.rest.length + r.skip.length > 1)) { lineUi.notes.push(el.dataset.v); linePaint(); $('#line-in').focus(); return; } const x = lineDo([{ k: 'note', d: E.today(), text: capF(el.dataset.v) }]); save(); closeDialog(); render(); toast('Als Notiz zum Tag gespeichert', x.undo); },
    'line.food': el => { lineUi.back = lineUi.text; foodDialog(null, el.dataset.v); },
    'line.piece': el => pieceOpen(el.dataset.id),
    'line.to': el => { const h = el.dataset.h; closeDialog(); if (location.hash === h) render(); else location.hash = h; }
  });
  Object.assign(I, { 'line.text': el => { lineUi.text = el.value; linePaint(); } });
  // On the PC the slash opens it from every page
  document.addEventListener('keydown', e => { if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !S || !areaOn('zeile') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]') || ui.vault.on || limitedNow()) return; e.preventDefault(); lineOpen(''); });
