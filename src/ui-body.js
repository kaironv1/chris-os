  // ---------- Körper (2.38) ----------
  // Sleep, weight and complaints of the last four weeks as small lines, behind them Verlauf, Essen, Pflege and Arzt. Took over the
  // pages of Gesundheit, Pflege and Ernährung; inserted into app.js at build time, shares its scope.
  UP.verlauf = ['koerper/verlauf', 'Verlauf'];
  const careNote = '<p class="small muted page-foot">Die Hinweise ersetzen keine ärztliche Beratung. Bei Atemnot, Brustschmerz oder sehr hohem Fieber: Praxis oder ärztlicher Bereitschaftsdienst 116 117, im Notfall 112.</p>';
  function viewBody(sub) {
    if (sub === 'verlauf') return sheet(UP.koerper, 'Verlauf', viewTrends() + careNote);
    if (sub === 'tag') return sheet(UP.verlauf, 'Tageseintrag', viewCheckin() + careNote);
    if (sub === 'essen') return sheet(UP.koerper, 'Essen', viewNutrition());
    if (sub === 'welle') return sheet(UP.verlauf, 'Erkältungswelle', viewWave() + careNote);
    if (sub === 'pflege') return sheet(UP.koerper, 'Pflege', viewCare());
    if (sub === 'arzt') return sheet(UP.koerper, 'Arzt', viewDoctor() + careNote);
    if (sub === 'experimente') return sheet(UP.koerper, 'Experimente', viewExperiments() + careNote);
    return sheet(null, 'Körper', bodyMain());
  }

  // ---------- The page itself ----------
  const weights = () => (S.training.bodyweight || []).filter(b => +b.kg > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  const BODY_DAYS = 28;
  // pts: [day 0 to 27, value]. The scale spans at least `span`, so that little ups and downs stay little
  function spark(pts, span, label) {
    if (pts.length < 2) return '';
    const v = pts.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v), half = Math.max(span, hi - lo) / 2, mid = (lo + hi) / 2;
    const P = pts.map(([i, y]) => [(4 + i * 124 / (BODY_DAYS - 1)).toFixed(1), (34 - (y - mid + half) / (2 * half) * 28).toFixed(1)]), end = P[P.length - 1];
    return `<svg class="spark" viewBox="0 0 132 40" width="132" height="40" role="img" aria-label="${esc(label)}"><path d="M${P.map(p => p.join(' ')).join(' L')}"/><circle cx="${end[0]}" cy="${end[1]}" r="3.2"/></svg>`;
  }
  // Two rows of fourteen days: a day with complaints, one without, one without an entry
  const dotGrid = (L, label) => `<svg class="spark" viewBox="0 0 132 40" width="132" height="40" role="img" aria-label="${esc(label)}">${L.map((c, i) => `<circle class="dg ${c}" cx="${(4 + (i % 14) * 9.54).toFixed(1)}" cy="${i < 14 ? 12 : 28}" r="${c === 'no' ? 1.5 : 3.2}"/>`).join('')}</svg>`;
  const trendRow = (href, name, state, pic, act) => `<li class="trend"><a href="#/${href}"><span class="trend-l"><span class="fold-title">${name}</span><span class="trend-s">${esc(state)}</span></span>${pic}${act ? '' : `<span class="go-chev" aria-hidden="true">${ic('chev')}</span>`}</a>${act || ''}</li>`;
  function bodyMain() {
    const t = E.today(), from = E.addDays(t, 1 - BODY_DAYS), days = H.datesFrom(from, t), D = S.health.days, none = 'noch nichts eingetragen';
    const sl = days.map((d, i) => [i, (D[d] || {}).sleepH]).filter(p => p[1] != null), avg = sl.length ? sl.reduce((s, p) => s + p[1], 0) / sl.length : 0;
    const W = weights(), kg = W[W.length - 1], wp = W.filter(b => b.date >= from && b.date <= t).map(b => [E.diffDays(from, b.date), +b.kg]);
    const logged = days.filter(d => H.hasData(D[d])), bad = d => Object.keys((D[d] || {}).sym || {}).some(k => D[d].sym[k]), n = logged.filter(bad).length;
    const symSay = n ? 'an ' + pl2(n, 'Tag', 'Tagen') : logged.length ? 'keine' : none;
    const ex = areaOn('exp') ? expActive() : null;
    return `${warnLine(t)}<section class="hero body-weeks" aria-labelledby="bw-h"><h2 class="sec-title" id="bw-h">Die letzten vier Wochen</h2><ul class="trends">
        ${trendRow('koerper/verlauf', 'Schlaf', sl.length ? 'im Schnitt ' + n0(avg) + ' h' : none, spark(sl, 2, 'Schlaf in den letzten vier Wochen, im Schnitt ' + n0(avg) + ' Stunden'))}
        ${trendRow('koerper/verlauf/gewicht', 'Gewicht', kg ? n0(kg.kg) + ' kg' + (kg.date < from ? ', ' + E.fmtRel(kg.date) : '') : none, spark(wp, 1, 'Gewicht in den letzten vier Wochen' + (wp.length > 1 ? ', von ' + n0(wp[0][1]) + ' auf ' + n0(wp[wp.length - 1][1]) + ' Kilogramm' : '')), `<button class="icon-btn trend-add" data-a="weight.open" aria-label="Gewicht eintragen" title="Gewicht eintragen">${ic('plus')}</button>`)}
        ${trendRow('koerper/verlauf/beschwerden', 'Beschwerden', symSay, logged.length ? dotGrid(days.map(d => (!H.hasData(D[d]) ? 'no' : bad(d) ? 'on' : 'off')), 'Beschwerden in den letzten vier Wochen: ' + symSay) : '')}</ul></section>
      <div class="rows">${goRow('koerper/essen', 'Essen', foodState(t))}${goRow('koerper/pflege', 'Pflege', careState(t))}${goRow('koerper/arzt', 'Arzt', doctorState(t))}${areaOn('exp') ? goRow('koerper/experimente', 'Experimente', ex ? trunc(ex.name || '', 24) : 'keins') : ''}</div>`;
  }
  // Two or three words each for how things stand
  function foodState(t) { const g = protTotal(t), goal = S.settings.proteinGoal || 0; return goal ? g + ' von ' + goal + ' g Eiweiß' : g ? g + ' g Eiweiß' : ''; }
  // „Bart auf 3-Tage-Länge trimmen“ is „Bart“ in a narrow place: the thing it is about, not the words around it
  function careShort(n) {
    if (n.length <= 20) return n;
    const w = n.split(' '), k = /-$/.test(w[0]) ? w.slice(0, 3).join(' ') : /^[A-ZÄÖÜ]/.test(w[1] || '') ? w[1] : w[0];
    return trunc(k.length > 3 ? k : n, 20);
  }
  function careState(t) {
    const L = S.grooming.tasks.filter(x => !x.off).map(x => ({ x, du: E.due(S, x, t) })), due = L.filter(y => /overdue|today/.test(y.du.state)).sort((a, b) => a.du.diff - b.du.diff);
    const next = L.filter(y => y.du.date && y.du.date > t).sort((a, b) => (a.du.date < b.du.date ? -1 : 1))[0];
    return due.length ? careShort(due[0].x.name) + (due.length > 1 ? ' und ' + (due.length - 1) + ' mehr' : ' heute') : next ? careShort(next.x.name) + ' ' + E.fmtRel(next.du.date) : 'nichts dran';
  }
  function doctorState(t) {
    const a = S.health.appts.filter(x => !x.done && x.date >= t).sort((p, q) => (p.date < q.date ? -1 : 1))[0], f = fuOpen(t)[0], v = vsOpen(t).filter(x => !S.health.appts.some(y => !y.done && y.date >= t && y.vs === x.v.id));
    if (a && a.date <= E.addDays(t, 30)) return trunc((docById(a.doc) || { title: 'Termin' }).title, 18) + ' ' + E.fmtRel(a.date);
    return f ? trunc(f.text, 30) : v.length > 1 ? v.length + ' Vorsorgen fällig' : v.length ? trunc(v[0].v.name, 20) + ' fällig' : 'nichts fällig';
  }
  function weightPanel() {
    const L = weights().map(b => ({ x: E.fmtShort(b.date), y: +b.kg, tip: n0(b.kg) + ' kg am ' + E.fmtShort(b.date) }));
    return `${L.length ? lineChart('bw', L, { label: 'Körpergewicht', unit: 'kg', col: 'Gewicht', pad: 0.5 }) : ''}<button class="btn sm quiet" data-a="weight.open">${ic('plus')}Eintragen</button>`;
  }

  // ---------- Verlauf: early warning, infections, what works, breath (before 2.38 the page „Muster“) ----------
  // card: on top of the page, only when there is a reason; quiet, its text opens with the infections
  function patterns() {
    const t = E.today(), w = H.warning(S, t), epsAll = H.episodes(S, t), eps = epsAll.slice().reverse(), ms = H.measureStats(S, epsAll), of = H.onsetFactors(S, epsAll), br = H.breathFactors(S), brTotal = br.rated || 0;
    const logged = Object.keys(S.health.days).filter(d => H.hasData(S.health.days[d])).length, rs = warnReasons(w), quiet = w.level === 'ruhig';
    const nights = (S.health.profile || {}).triggers && S.health.profile.triggers.includes('schlaf') ? `<p class="small ink2">Dein häufigster Auslöser ist Schlafmangel. Schlafkonto der letzten Nächte: ${w.sleep && w.sleep.nights ? (w.sleep.debt > 0 ? '−' + n0(w.sleep.debt) + ' h' : 'ausgeglichen') : 'noch keine Einträge'}.</p><div class="row wrap"><button class="btn sm quiet" data-a="ics.bed">Bettzeit-Erinnerung in den Kalender</button>${expActive() || !areaOn('exp') ? '' : `<button class="btn sm quiet" data-a="exp.new" data-k="bett">Als Experiment testen</button>`}</div>` : '';
    const tips = w.tips.concat((w.prevent || []).map(p => p.text + '. ' + p.tip)), tipList = tips.length ? `<ul class="tips">${tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    const back = `${w.personal && w.personal.n >= 3 ? `<p class="small muted">Deine Bilanz bei ähnlichen ersten Anzeichen: ${w.personal.n - w.personal.conv} von ${w.personal.n} Mal abgewendet.</p>` : ''}${nights}
        ${w.level === 'achtung' ? '<p class="small muted">Faustregel: Beschwerden nur oberhalb des Halses, also Nase oder leichtes Halskratzen, vertragen oft lockere Bewegung. Fieber, Gliederschmerzen oder Husten heißen Pause.</p>' : ''}`.trim();
    const reasons = rs.length ? esc(capF(rs.join(', '))) + '.' : w.hasToday ? 'Keine Anzeichen für einen Infekt.' : 'Noch kein Check-in für heute.';
    const epHtml = () => eps.length ? `<ul class="checklist">${eps.slice(0, foldOpen('eps') ? 24 : 5).map(e => `<li><span class="check" aria-hidden="true" style="box-shadow:none;color:var(--cognac)">${ic('health')}</span><div class="check-body"><div class="check-name">${E.fmtShort(e.start)}${e.end !== e.start ? ' bis ' + E.fmtShort(e.end) : ''}, ${e.length} ${e.length === 1 ? 'Tag' : 'Tage'}</div>
        <div class="check-meta">Zuerst: ${esc(e.first.map(H.symLabel).join(', ') || 'unklar')}${e.early.length ? '. Früh getan: ' + esc(e.early.map(id => (S.health.measures.find(m => m.id === id) || { l: id }).l).join(', ')) : '. Keine Maßnahmen eingetragen'}.</div>
        <label class="small ink2 ep-out">Verlauf <select data-c="ep.out" data-k="${e.start}" class="inline-sel" aria-label="Verlauf der Episode ab ${E.fmtShort(e.start)}">${['abgewendet', 'leicht', 'krank', 'laeuft'].map(o => `<option value="${o}"${o === e.outcome ? ' selected' : ''}>${H.OUTCOME[o]}</option>`).join('')}</select>${e.manual ? '' : ' <span class="muted">geschätzt</span>'}</label></div></li>`).join('')}</ul>${eps.length > 5 ? listAll('eps', Math.min(24, eps.length), 'Infekte') : ''}`
      : `<p class="small ink2">Noch kein Infekt erfasst. Sobald du Anzeichen wie Halskratzen einträgst, fasst die App zusammenhängende Tage zusammen und schätzt den Verlauf. Du kannst ihn korrigieren.</p>`;
    const msHtml = ms.length ? `<ul class="checklist">${ms.map(x => `<li><div class="check-body"><div class="row" style="align-items:baseline"><div class="check-name grow">${esc(x.m.l)}</div><span class="num small">${x.ok} von ${x.n} abgewendet</span></div>
        <div class="meter olive" style="margin-top:6px" aria-hidden="true"><i style="width:${Math.round((x.rate || 0) * 100)}%"></i></div>
        <div class="check-meta">${x.nNot ? 'Ohne diese Maßnahme: ' + Math.round((x.rateNot || 0) * 100) + ' % abgewendet (' + pl2(x.nNot, 'Infekt', 'Infekte') + '). ' : ''}${x.n < 3 ? 'Noch wenig Daten.' : ''}</div></div></li>`).join('')}</ul>`
      : `<p class="small ink2">Trag bei ersten Anzeichen ein, was du dagegen tust. Nach ein paar Infekten siehst du hier, was bei dir wirklich hilft.</p>`;
    const ofHtml = of.length ? `<ul class="checklist">${of.slice(0, 5).map(x => `<li><div class="check-body"><div class="row" style="align-items:baseline"><div class="check-name grow">${esc(x.label)}</div>${x.lift >= 1.5 ? '<span class="tag cognac">auffällig</span>' : ''}</div><div class="check-meta">vor einem Infekt an ${Math.round(x.p * 100)} % der Tage, sonst an ${Math.round(x.b * 100)} %</div></div></li>`).join('')}</ul>`
      : epsAll.length >= 2 && logged >= 21 ? `<p class="small ink2">Bisher fällt vor deinen Infekten nichts Besonderes auf. Je mehr Check-ins, desto genauer wird der Vergleich.</p>`
        : `<p class="small ink2">Braucht mindestens zwei Infekte und ein paar Wochen Check-ins. Dann vergleicht die App die Tage vor einem Infekt mit normalen Tagen: Schlaf, Stress, Ansteckung, Kälte, Training.</p>`;
    const brF = br.factors.filter(f => f.diff >= 0.25).slice(0, 5).concat(br.factors.filter(f => f.diff <= -0.3).slice(-2)), brBad = br.factors.filter(q => q.diff >= 0.4).length;
    const breath = () => `${brTotal ? `<div><div class="segbar" role="img" aria-label="Atem: frisch ${br.dist[0]}, geht so ${br.dist[1]}, schlecht ${br.dist[2]}" style="height:16px">${[0, 1, 2].map(k => br.dist[k] ? `<i style="flex:${br.dist[k]};background:var(--br${k})" title="${['frisch', 'geht so', 'schlecht'][k]}: ${br.dist[k]}"></i>` : '').join('')}</div><div class="legend"><span><span class="sw" style="background:var(--br0)"></span>frisch ${br.dist[0]}</span><span><span class="sw" style="background:var(--br1)"></span>geht so ${br.dist[1]}</span><span><span class="sw" style="background:var(--br2)"></span>schlecht ${br.dist[2]}</span></div></div>` : ''}
      ${brF.length ? `<h3 class="mini-h">Was mit deinem Atem zusammenhängt</h3><ul class="checklist">${brF.map(f => `<li><div class="check-body"><div class="row" style="align-items:baseline"><div class="check-name grow">${esc(f.label)}</div>${f.diff >= 0.4 ? '<span class="tag cognac">auffällig</span>' : f.diff <= -0.3 ? '<span class="tag olive">eher besser</span>' : ''}</div><div class="check-meta">Atem im Schnitt ${breathWord(f.avgWith)} an ${f.nWith} Tagen damit, ${breathWord(f.avgWithout)} an ${f.nWithout} Tagen ohne</div></div></li>`).join('')}</ul>`
        : `<p class="small ink2">${brTotal >= 14 ? 'Bisher hängt nichts deutlich mit deinem Atem zusammen. Bleib beim kurzen Eintrag, das Bild wird mit jeder Woche genauer.' : 'Bewerte beim Check-in kurz deinen Atem und trag Kaffee, Trinkmenge und Ausnahmen ein. Ab etwa zwei Wochen zeigt die App, welche Einflüsse bei dir mit Mundgeruch zusammenfallen.'}</p>`}
      ${breathHunch(br)}
      <details class="how"><summary>Was Mundgeruch häufig auslöst</summary><p class="how-text">Meist entsteht er im Mund selbst: Belag auf dem hinteren Zungenrücken, Zahnfleischtaschen oder ein trockener Mund, etwa durch Mundatmung bei verstopfter Nase, viel Kaffee oder wenig Trinken. Seltener stecken Mandeln, Nebenhöhlen oder Sodbrennen dahinter. Bleibt er trotz guter Pflege häufig, lohnt ein Termin beim Zahnarzt (Zahnfleisch, professionelle Reinigung) und danach bei Bedarf beim HNO-Arzt.</p></details>`;
    return {
      card: quiet ? '' : `<section class="hero warn-card wp-${WARN_CLS[w.level]}"><h2 class="plan-name">${esc(H.LEVEL[w.level])}</h2><p class="ink2">${reasons}</p>${tipList}${back ? `<details class="how"><summary>Mehr dazu</summary><div class="warn-more">${back}</div></details>` : ''}</section>`,
      state: eps.length ? 'zuletzt ' + E.fmtRel(eps[0].end) : '', breathState: brBad ? 'etwas auffällig' : brTotal ? pl2(brTotal, 'Tag', 'Tage') + ' bewertet' : '', works: ms.length ? String(ms.length) : '', breath,
      infect: () => `${quiet ? `<p class="ink2">${reasons}</p>${tipList}${back}` : ''}<h3 class="mini-h">Letzte zwölf Wochen</h3>${heatCalendar()}${epHtml()}`,
      measures: () => `<h3 class="mini-h">In den ersten zwei Tagen getan</h3>${msHtml}<h3 class="mini-h">Was vor einem Infekt auffällt</h3>${ofHtml}`
    };
  }

  // ---------- Arzt: what comes next, then medicines, check-ups, doctors, questions, talks and the report ----------
  function viewDoctor() {
    const t = E.today();
    const up = S.health.appts.filter(a => !a.done && a.date >= t).sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : 1);
    const past = S.health.appts.filter(a => a.done || a.date < t).sort((a, b) => a.date < b.date ? 1 : -1);
    const vs = S.health.vorsorge.map(v => ({ v, du: H.vorsorgeDue(S, v, t) }));
    const now = vs.filter(x => x.du.state !== 'spaeter'), later = vs.filter(x => x.du.state === 'spaeter');
    const ny = (+t.slice(0, 4)) + (t.slice(5) > '01-15' ? 1 : 0);
    const janDate = H.firstMondayJan(ny);
    const janDue = now.filter(x => !x.v.optional && (x.du.state === 'unknown' || x.du.state === 'faellig' || (x.du.date && x.du.date <= ny + '-12-31')));
    const fu = (S.health.followups || []).filter(f => !f.done).sort((a, b) => a.by < b.by ? -1 : 1);
    const qs = S.health.questions.filter(q => !q.done);
    const lead = (i, c) => `<span class="check" aria-hidden="true" style="box-shadow:none;color:var(--${c})">${ic(i)}</span>`;
    const apptRow = a => `<li>${lead('doc', 'denim')}<div class="check-body"><div class="check-name">${esc(docName(a.doc))}</div><div class="check-meta">${E.fmtLong(a.date)}${a.time ? ', ' + a.time + ' Uhr' : ''}${a.reason ? '. ' + esc(a.reason) : ''}</div>
        <div class="row wrap acts"><button class="btn sm quiet" data-a="appt.edit" data-id="${a.id}">Bearbeiten</button><button class="btn sm quiet" data-a="ics.appt" data-id="${a.id}">In den Kalender</button><button class="btn sm quiet" data-a="appt.note" data-id="${a.id}">Gespräch notieren</button></div></div></li>`;
    const fuRow = f => `<li>${lead('cal', 'cognac')}<div class="check-body"><div class="check-name">${esc(f.text)}</div><div class="check-meta">bis ${E.fmtDate(f.by)}</div></div><button class="btn sm ghost" data-a="ics.fu" data-id="${f.id}" aria-label="Erinnerung in den Kalender">${ic('cal')}</button><button class="btn sm quiet" data-a="fu.done" data-id="${f.id}">Erledigt</button></li>`;
    // A check-up that is due and has no date yet: one tap opens the appointment for it
    const open = vsOpen(t).filter(x => !up.some(a => a.vs === x.v.id)), dueRow = ({ v, du }) => `<li>${lead('cal', 'rust')}<div class="check-body"><div class="check-name">${esc(v.name)}</div><div class="check-meta over">fällig seit ${E.fmtDate(du.date)}</div></div><button class="btn sm quiet" data-a="appt.new" data-vs="${v.id}" aria-label="Termin für ${esc(v.name)} eintragen">Termin</button></li>`;
    const L = up.map(apptRow).concat(fu.map(fuRow), open.map(dueRow)), all = foldOpen('next-all');
    const due = now.filter(x => x.du.state === 'faellig').length, janText = 'Eine Erinnerung am ersten Montag im Januar, damit du alle Vorsorge-Termine auf einmal vereinbarst. Fürs nächste Mal am ' + E.fmtDate(janDate) + (janDue.length ? ', dann voraussichtlich dran: ' + janDue.map(x => x.v.name).join(', ') : '') + '.';
    const care = () => `<ul class="checklist">${now.filter(x => !x.v.optional).map(vsRow).join('')}</ul>
        <h3 class="mini-h">Optional</h3>
        <ul class="checklist">${now.filter(x => x.v.optional).map(vsRow).join('')}</ul>
        ${later.length ? `<p class="small muted">Später dazu: ${later.map(x => esc(x.v.name) + ' ab ' + x.du.year).join(', ')}.</p>` : ''}
        <h3 class="mini-h">Alles auf einmal</h3><p class="small ink2">${esc(janText)}</p><button class="btn sm quiet" data-a="ics.jan">Jährliche Erinnerung in den Kalender</button>`;
    const docs = () => `<ul class="checklist">${S.health.doctors.map(x => { const nq = qs.filter(q => q.doc === x.id).length; return `<li>${lead('doc', 'denim')}<div class="check-body"><div class="check-name">${esc(x.title)}</div><div class="check-meta">${x.name ? esc(x.name) : '<span class="muted">Name ergänzen</span>'}${x.phone ? `, <a href="tel:${esc(x.phone.replace(/\s/g, ''))}">${esc(x.phone)}</a>` : ''}${nq ? ', ' + nq + (nq === 1 ? ' offene Frage' : ' offene Fragen') : ''}</div>
          <div class="row wrap acts"><button class="btn sm quiet" data-a="doc.edit" data-id="${x.id}">Bearbeiten</button><button class="btn sm quiet" data-a="q.new" data-id="${x.id}">Frage notieren</button><button class="btn sm quiet" data-a="appt.quick" data-id="${x.id}">Gespräch notieren</button></div></div></li>`; }).join('')}</ul><button class="btn sm quiet" data-a="doc.new">${ic('plus')}Arzt</button>`;
    const ask = () => qs.length ? `<ul class="checklist">${qs.map(q => `<li><button class="check" data-a="q.done" data-id="${q.id}" aria-pressed="false" aria-label="Frage erledigt">${ic('check')}</button><div class="check-body"><div class="check-name">${esc(q.text)}</div><div class="check-meta">${esc(docName(q.doc))}, notiert ${E.fmtRel(q.date)}</div></div></li>`).join('')}</ul>` : '<p class="small ink2">Unter „Deine Ärzte“ notierst du Fragen; sie landen im Bericht für diesen Arzt.</p>';
    const talks = () => past.length ? `<ul class="checklist">${past.slice(0, 15).map(a => `<li>${lead('note', 'muted')}<div class="check-body"><div class="check-name">${esc(docName(a.doc))}, ${E.fmtDate(a.date)}</div><div class="check-meta">${esc(a.reason || '')}</div>
          ${a.talk || a.next ? `<details class="how"><summary>Notiz</summary>${a.talk ? `<p class="how-text"><b>Besprochen:</b> ${esc(a.talk)}</p>` : ''}${a.next ? `<p class="how-text"><b>Empfehlung:</b> ${esc(a.next)}</p>` : ''}</details>` : `<button class="link-btn small" data-a="appt.note" data-id="${a.id}">Notiz ergänzen</button>`}</div></li>`).join('')}</ul>` : '<p class="small ink2">Nach einem Termin hältst du hier fest, was besprochen wurde.</p>';
    return `<section class="hero"><div class="sec-head"><h2 class="sec-title">Als Nächstes</h2><button class="btn sm quiet" data-a="appt.new">${ic('plus')}Termin</button></div>
        ${L.length ? `<ul class="checklist">${(all ? L : L.slice(0, 5)).join('')}</ul>${L.length > 5 ? listAll('next-all', L.length, 'Punkte') : ''}` : '<p class="ink2">Kein Termin geplant, nichts fällig.</p>'}</section>
      <div class="rows">
      ${more('medikamente', 'Medikamente', medState(t), medPanel)}
      ${more('dr-vs', 'Vorsorge', due ? due + ' fällig' : 'nichts fällig', care)}
      ${more('dr-docs', 'Deine Ärzte', String(S.health.doctors.length), docs)}
      ${more('dr-qs', 'Fragen für den nächsten Termin', qs.length ? String(qs.length) : '', ask)}
      ${more('dr-talks', 'Gesprächsnotizen', past.length ? String(past.length) : '', talks)}
      ${more('bericht', 'Bericht erstellen', '', reportPanel)}</div>`;
  }
  const medsNow = t => S.health.meds.filter(m => medActive(m, t) || (!m.stopped && m.start > t));
  function medState(t) { const o = medsDue(t).filter(x => !x.done).length, n = medsNow(t).length; return o ? 'heute noch ' + o : n ? n + ' aktuell' : 'keine'; }
  function medPanel() {
    const t = E.today(), act = medsNow(t), old = S.health.meds.filter(m => !act.includes(m)), due = medsDue(t);
    // With push reminders on (2.35, K92) the calendar files are not needed
    const ics = m => rmMeds() ? '' : `<button class="btn sm quiet" data-a="ics.med" data-id="${m.id}">In den Kalender</button>`;
    return `${due.length ? `<h3 class="mini-h">Heute</h3><ul class="checklist">${due.map(x => `<li class="${x.done ? 'done' : ''}"><button class="check" data-a="med.take" data-id="${x.m.id}" data-t="${x.t}" data-d="${t}" aria-pressed="${x.done}" aria-label="${esc(x.m.name)} um ${x.t}">${ic('check')}</button><div class="check-body"><div class="check-name">${esc(x.m.name)} <span class="muted num">${x.t}</span></div><div class="check-meta">${esc([x.skip ? 'heute ausgelassen' : '', x.m.dose, x.m.note].filter(Boolean).join(', '))}</div></div>${x.done ? '' : `<button class="btn sm ghost" data-a="med.skip" data-id="${x.m.id}" data-t="${x.t}" data-d="${t}" aria-label="${esc(x.m.name)} um ${x.t} heute auslassen">Auslassen</button>`}</li>`).join('')}</ul>` : '<p class="ink2">Heute ist nichts einzunehmen.</p>'}
      ${act.length ? `<h3 class="mini-h">Aktuell</h3><ul class="checklist">${act.map(m => `<li><div class="check-body"><div class="check-name">${esc(m.name)}${m.dose ? ' <span class="muted">' + esc(m.dose) + '</span>' : ''}</div><div class="check-meta">${m.times.join(', ')} Uhr. ${medRange(m)}${m.by ? '. Verordnet von ' + esc(docName(m.by)) : ''}${m.note ? '. ' + esc(capF(m.note)) : ''}</div>
            <div class="row wrap acts">${ics(m)}<button class="btn sm quiet" data-a="med.edit" data-id="${m.id}">Bearbeiten</button><button class="btn sm quiet" data-a="med.stop" data-id="${m.id}">Beenden</button></div></div></li>`).join('')}</ul>` : ''}
      <button class="btn sm quiet" data-a="med.new">${ic('plus')}Medikament</button>
      ${old.length ? `<details class="how"><summary>Frühere Medikamente, ${old.length}</summary><ul class="checklist">${old.map(m => `<li><div class="check-body"><div class="check-name">${esc(m.name)}</div><div class="check-meta">${medRange(m)}</div></div><button class="icon-btn" data-a="med.del" data-id="${m.id}" aria-label="Eintrag löschen">${ic('trash')}</button></li>`).join('')}</ul></details>` : ''}
      <p class="small muted">Dosierung immer so, wie sie dir verordnet wurde. Fragen dazu beantwortet die Arztpraxis oder die Apotheke.</p>`;
  }
  const REP_RANGES = [['30', '30 Tage'], ['90', '3 Monate'], ['365', '12 Monate'], ['alle', 'Alles']];
  function reportPanel() {
    const R = ui.rep = ui.rep || { range: '90', fach: 'alle', photos: true }; preloadObsPhotos();
    const data = reportData(), rec = S.health.record;
    return `<div class="hrow"><span class="hlbl">Zeitraum</span>${seg('Zeitraum', REP_RANGES, R.range, { a: 'rep.range' })}</div>
      <div class="hrow top"><span class="hlbl">Für</span><div class="schips">${[['alle', 'Alle Bereiche'], ...Object.entries(H.FACH)].map(([k, l]) => `<button class="chip" data-a="rep.fach" data-v="${k}" aria-pressed="${R.fach === k}">${esc(k === 'allg' ? 'Hausarzt' : l)}</button>`).join('')}</div></div>
      <div class="hrow"><span class="hlbl">Fotos</span><label class="toggle"><input type="checkbox" data-c="rep.photos"${R.photos ? ' checked' : ''}><span class="small">Fotos von Beobachtungen mitdrucken</span></label></div>
      <p class="small ink2 rep-in">${esc([pl2(data.days, 'Tag', 'Tage') + ' mit Einträgen, davon ' + data.rows.length + ' mit Beschwerden'].concat([[data.eps, 'Infekt', 'Infekte'], [data.obs, 'Beobachtung', 'Beobachtungen'], [data.meds, 'Medikament', 'Medikamente'], [data.qs, 'offene Frage', 'offene Fragen'], [data.talks, 'Gesprächsnotiz', 'Gesprächsnotizen']].filter(x => x[0].length).map(([L, a, b]) => pl2(L.length, a, b))).join(', '))}.${data.top.length ? ' Häufig: ' + esc(data.top.slice(0, 4).map(x => x.label + ' (' + x.n + '×)').join(', ')) + '.' : ''}</p>
      <button class="btn block" data-a="rep.open">Bericht öffnen</button>
      <p class="small muted">${rec.allergies || rec.conditions || rec.supplements || rec.notes ? 'Allergien und Vorerkrankungen stehen mit drin.' : 'Allergien und Vorerkrankungen sind noch leer.'} <a href="#/einstellungen/ich/me-health">Ändern</a></p>`;
  }

  // ---------- Pflege ----------
  function viewCare() {
    const d = E.today();
    const all = S.grooming.tasks.map(t => ({ t, du: E.due(S, t, d) }));
    const off = all.filter(x => x.t.off), rh = all.filter(x => !x.t.off).sort((a, b) => (a.du.diff == null ? -999 : a.du.diff) - (b.du.diff == null ? -999 : b.du.diff));
    const isDue = du => du.state === 'overdue' || du.state === 'today';
    const skipTxt = t => { const k = (S.grooming.skip || {})[t.id]; return k && (!S.grooming.last[t.id] || k > S.grooming.last[t.id]) ? ', ausgelassen ' + E.fmtRel(k) : ''; };
    const row = ({ t, du }) => `<li><button class="check" data-a="care.done" data-id="${t.id}" data-d="${d}" aria-pressed="false" aria-label="${esc(t.name)} heute erledigt">${ic('check')}</button>
      <div class="check-body"><div class="check-name">${esc(t.name)}</div>
      <div class="check-meta ${du.state === 'overdue' ? 'over' : du.state === 'today' ? 'due' : ''}">${dueText(du)}${S.grooming.last[t.id] ? ', zuletzt ' + E.fmtRel(S.grooming.last[t.id]) : ''}${skipTxt(t)}</div>
      <details class="how"><summary>Wie und womit</summary>${howHtml(t)}<p class="how-with">${capF(E.everyText(t.every))}${t.weekend ? ', am Wochenende' : ''}</p>
        <div class="row wrap" style="margin-top:10px"><label class="small ink2">Zuletzt erledigt <input type="date" class="inline-num" style="width:auto;padding:0 8px" value="${S.grooming.last[t.id] || ''}" data-c="care.last" data-id="${t.id}"></label>
        <label class="small ink2">Rhythmus in Tagen <input type="number" class="inline-num" min="1" value="${t.every}" data-c="care.every" data-id="${t.id}"></label>
        ${t.custom ? `<button class="btn sm ghost" data-a="care.del" data-id="${t.id}">${ic('trash')}Entfernen</button>` : ''}${isDue(du) ? `<button class="btn sm quiet" data-a="care.skip" data-id="${t.id}">Diesmal auslassen</button>` : ''}<button class="btn sm quiet" data-a="care.off" data-id="${t.id}">Nicht mehr erinnern</button></div></details></div></li>`;
    const offRow = ({ t }) => `<li><div class="check-body"><div class="check-name">${esc(t.name)}</div><div class="check-meta">${E.everyText(t.every)}, ausgeschaltet</div></div><button class="btn sm quiet" data-a="care.on" data-id="${t.id}" aria-label="${esc(t.name)} wieder erinnern">Wieder erinnern</button></li>`;
    const R = S.grooming.routine, due = rh.filter(x => isDue(x.du)), next = rh.filter(x => !isDue(x.du));
    return `<section class="hero">${due.length ? `<ul class="checklist">${due.map(row).join('')}</ul>` : `<p class="ink2">Heute ist nichts dran.${next[0] && next[0].du.date ? ' Als Nächstes: ' + esc(next[0].t.name) + ' ' + E.fmtRel(next[0].du.date) + '.' : ''}</p>`}</section>
      <div class="rows">${next.length ? more('care-next', 'Später dran', String(next.length), () => `<ul class="checklist">${next.map(row).join('')}</ul>`) : ''}
        ${more('care-daily', 'Tägliche Routine', '', () => `<div class="routine-grid"><div><h3 class="mini-h">Morgens</h3><ul class="plain-list">${R.morgens.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
          <div><h3 class="mini-h">Abends</h3><ul class="plain-list">${R.abends.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div><button class="btn sm quiet" data-a="routine.editOpen">Ändern</button>`)}
        ${areaOn('einkauf') ? shopRow() : ''}
        ${off.length ? more('care-off', 'Ausgeschaltet', String(off.length), () => `<ul class="checklist care-off">${off.map(offRow).join('')}</ul>`) : ''}
        <button class="fold-head row-btn" data-a="care.new"><span class="fold-main"><span class="fold-title">Eigene Erinnerung</span></span>${ic('plus')}</button>
        <button class="fold-head row-btn" data-a="care.icsOpen"><span class="fold-main"><span class="fold-title">In den Kalender</span></span></button></div>`;
  }

  // ---------- Training zuhause: opens in its row on Training ----------
  // start: words for a start of its own when the row offers none, because one is done today or the early warning says rest
  function homeBuilder(start) {
    homeNow();
    const plan = H.homePlan(ui.home.focus, ui.home.min, ui.home.picks);
    return `<div class="home-set"><div class="hrow"><span class="hlbl">Dauer</span>${seg('Dauer', [['20', '20 Min.'], ['30', '30 Min.'], ['45', '45 Min.']], String(ui.home.min), { a: 'home.min' })}</div>
      <div class="hrow top"><span class="hlbl">Fokus</span>${chipGroup('Fokus', Object.entries(H.HOME_FOCUS), ui.home.focus, 'home.focus')}</div>
      <ul class="ex-list">${plan.map(p => { const ex = exById(p.ex); return `<li class="ss-bar${p.slot % 2 === 0 && p.slot ? ' pair-start' : ''}"><div><div class="ex-name"><span class="focus-dot focus-${ex.focus}" aria-hidden="true"></span>${esc(ex.name)}${p.slot % 2 === 0 ? ' <span class="tag denim">Supersatz</span>' : ''}</div><div class="ex-where">${esc(ex.where)}</div></div>
        <div style="text-align:right"><div class="ex-dose">${doseText(ex)}</div>${p.opts.length > 1 ? `<select class="inline-sel" data-c="home.pick" data-slot="${p.slot}" aria-label="Übung tauschen: ${esc(ex.name)}">${p.opts.map(o => `<option value="${o}"${o === p.ex ? ' selected' : ''}>${o === p.ex ? 'Tauschen' : esc(exById(o).name)}</option>`).join('')}</select>` : ''}</div></li>`; }).join('')}</ul>
      <p class="small muted">Immer zwei Übungen abwechselnd als Supersatz. Zählt für dein Wochenziel Kraft.</p>${start ? `<button class="btn sm quiet" data-a="home.start">${start}</button>` : ''}</div>`;
  }
