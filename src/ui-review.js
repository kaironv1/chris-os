  // ---------- Wochenrückblick (2.8) – inserted into app.js at build time ----------
  // On Heute from Monday to Wednesday unless closed: last week against the week before, one sentence per area.
  // Any period: a week (2.8) or a month (2.18, K62)
  function weekData(ws) { return periodData(ws, E.addDays(ws, 6)); }
  function periodData(ws, we) {
    const days = Array.from({ length: E.diffDays(ws, we) + 1 }, (_, i) => E.addDays(ws, i));
    const D = S.health.days || {};
    const on = x => Object.keys((x && x.sym) || {}).filter(k => x.sym[k]);
    const logged = days.filter(d => H.hasData(D[d]));
    const sleep = logged.map(d => D[d].sleepH).filter(v => v != null);
    const cnt = {};
    logged.forEach(d => on(D[d]).forEach(k => { cnt[k] = (cnt[k] || 0) + 1; }));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1] || (H.symLabel(a[0]) < H.symLabel(b[0]) ? -1 : 1))[0];
    const pg = S.settings.proteinGoal || 0, prot = days.map(d => protTotal(d)).filter(g => g > 0);
    return {
      ws, we, logged: logged.length,
      sleep: sleep.length ? sleep.reduce((s, v) => s + v, 0) / sleep.length : null, sleepN: sleep.length,
      symDays: logged.filter(d => on(D[d]).length).length, infDays: logged.filter(d => H.infScore(D[d]) > 0).length,
      top: top ? { key: top[0], label: H.symLabel(top[0]), n: top[1] } : null,
      wc: rangeCounts(ws, we), n: days.length,
      infects: H.episodes(S, E.today()).filter(e => e.start <= we && (e.end || E.today()) >= ws),
      bw: (S.training.bodyweight || []).filter(b => b.date >= ws && b.date <= we && +b.kg > 0).sort((a, b) => a.date < b.date ? -1 : 1),
      pDays: prot.length, pHit: pg ? prot.filter(g => g >= pg).length : 0,
      pAvg: prot.length ? Math.round(prot.reduce((s, g) => s + g, 0) / prot.length) : null,
      worn: new Set(S.wardrobe.wear.filter(w => w.date >= ws && w.date <= we).map(w => w.date)).size,
      exp: window.Exp.week(S, ws, we, E.today())  // 2.10 (K51): the experiment that ran in the week
    };
  }
  function rangeCounts(ws, we) {
    const inW = d => d >= ws && d <= we;
    return { gym: S.training.sessions.filter(s => !s.imported && inW(s.date)).length, run: S.training.runs.filter(r => inW(r.date)).length,
      routine: S.training.routineLog.filter(r => (r.id === 'haltung' || r.id === 'dehnen') && inW(r.date)).length };
  }
  const hasWeek = w => !!(w.logged || w.wc.gym || w.wc.run || w.wc.routine || w.pDays || w.worn);
  const durText = h => { const m = Math.round(h * 60 / 5) * 5; return m >= 60 ? n0(h) + (n0(h) === '1' ? ' Stunde' : ' Stunden') : m + ' Minuten'; };
  function reviewLines(A, B, M) {
    const goal = (S.health.profile || {}).sleepGoal || 7.5, g0 = S.settings.goals, pg = S.settings.proteinGoal || 0;
    // Month (2.18): weekly goals scaled to the days of the month, other words for "last week"
    const prevW = M ? 'im Vormonat' : 'in der Vorwoche', prevA = M ? 'wie im Vormonat' : 'wie in der Vorwoche', thisP = M ? 'in diesem Monat' : 'in dieser Woche';
    const fac = M ? A.n / 7 : 1, g = { gym: Math.round(g0.gym * fac), run: Math.round(g0.run * fac), routine: Math.round(g0.routine * fac) };
    const L = [];
    let t;
    // Sleep
    if (A.sleepN) {
      t = 'Im Schnitt ' + n0(A.sleep) + ' h' + (A.sleepN < A.n ? ' in ' + pl2(A.sleepN, 'Nacht', 'Nächten') : '');
      if (B.sleep != null) { const dl = A.sleep - B.sleep; t += Math.abs(dl) < 0.25 ? ', etwa ' + prevA : ', ' + durText(Math.abs(dl)) + (dl > 0 ? ' mehr' : ' weniger') + ' als ' + prevW; }
      t += A.sleep >= goal ? '; dein Ziel von ' + n0(goal) + ' h erreicht.' : A.sleep < goal - 0.25 ? '; dein Ziel sind ' + n0(goal) + ' h.' : '.';
    } else t = 'Keine Angaben ' + thisP + '.';
    L.push({ k: 'Schlaf', t });
    // Complaints
    if (A.logged) {
      const prev = B.logged ? ', ' + prevW + ' an ' + B.symDays + ' von ' + B.logged : '';
      t = A.symDays ? 'An ' + A.symDays + ' von ' + pl2(A.logged, 'eingetragenen Tag', 'eingetragenen Tagen') + prev + (A.top ? '; am häufigsten ' + A.top.label + (A.top.n > 1 ? ' (' + pl2(A.top.n, 'Tag', 'Tage') + ')' : '') : '') + '.'
        : 'Keine an ' + pl2(A.logged, 'eingetragenen Tag', 'eingetragenen Tagen') + prev + '.';
      if (A.infDays) t += ' Infekt-Anzeichen an ' + pl2(A.infDays, 'Tag', 'Tagen') + '.';
    } else t = 'Kein Check-in ' + thisP + '.';
    L.push({ k: 'Beschwerden', t });
    // Infections in the month: episodes from the early warning, with their days
    if (M) {
      const ep = A.infects, epB = B.infects || [];
      const real = x => x.filter(e => e.outcome !== 'abgewendet').length;
      t = ep.length ? ep.map(e => E.fmtShort(e.start) + (e.end !== e.start ? ' bis ' + E.fmtShort(e.end) : '') + ': ' + (e.outcome === 'abgewendet' ? 'Anzeichen, abgewendet' : H.OUTCOME[e.outcome])).join('; ') : 'Keine Anzeichen';
      t += B.logged ? '; ' + prevW + ' ' + (real(epB) ? pl2(real(epB), 'Infekt', 'Infekte') : 'keiner') + '.' : '.';
      L.push({ k: 'Infekte', t });
    }
    // Training against the weekly goals
    const part = (w, goals) => [['Kraft', w.wc.gym, g.gym], ['Laufen', w.wc.run, g.run], ['Dehnen', w.wc.routine, g.routine]].filter(x => x[2] || x[1]).map(x => x[0] + ' ' + x[1] + (goals && x[2] ? ' von ' + x[2] : '')).join(', ');
    const any = w => w.wc.gym + w.wc.run + w.wc.routine;
    t = any(A) || any(B) ? part(A, true) + (any(B) ? '; ' + prevW + ' ' + part(B, false) : '') + '.' : 'Kein Training eingetragen.';
    L.push({ k: 'Training', t });
    // Stretching per zone, the mobility check and tense days next to it (2.33)
    t = MB.reviewText(S, A.we, MB.period(S, A.ws, A.we), MB.period(S, B.ws, B.we), prevW, M);
    if (t) L.push({ k: 'Dehnen', t });
    // Body weight over the month (2.18): the trainer plans with it
    if (M && A.bw.length >= 2) { const a = A.bw[0], b = A.bw[A.bw.length - 1], dk = +b.kg - +a.kg; L.push({ k: 'Gewicht', t: n0(a.kg) + ' kg am ' + E.fmtShort(a.date) + ', ' + n0(b.kg) + ' kg am ' + E.fmtShort(b.date) + (Math.abs(dk) < 0.15 ? ', etwa gleich.' : ' (' + (dk > 0 ? 'plus ' : 'minus ') + n0(Math.abs(dk)) + ' kg).') }); }
    // Protein
    if (A.pDays) {
      t = (pg ? 'Ziel von ' + pg + ' g an ' + A.pHit + ' von ' + pl2(A.pDays, 'Tag', 'Tagen') + ' mit Einträgen erreicht, im Schnitt ' + A.pAvg + ' g' : 'Im Schnitt ' + A.pAvg + ' g an ' + pl2(A.pDays, 'Tag', 'Tagen') + ' mit Einträgen') + (B.pAvg != null ? '; ' + prevW + ' ' + B.pAvg + ' g' : '') + '.';
    } else t = 'Nichts eingetragen.' + (B.pAvg != null ? ' ' + capF(prevW) + ' im Schnitt ' + B.pAvg + ' g.' : '');
    L.push({ k: 'Eiweiß', t });
    // Outfit days
    t = (A.worn ? 'An ' + pl2(A.worn, 'Tag', 'Tagen') + ' ein Outfit als getragen markiert' : 'Kein Outfit als getragen markiert') + (B.worn ? ', ' + prevW + ' an ' + pl2(B.worn, 'Tag', 'Tagen') : '') + '.';
    L.push({ k: 'Outfit', t });
    // Experiment (2.10, K51): days kept in that week and the interim comparison, a hint, never a proof
    if (A.exp) L.push({ k: 'Experiment', t: M ? window.Exp.weekText(A.exp).replace('in dieser Woche', 'in diesem Monat') : window.Exp.weekText(A.exp) });
    return L;
  }
  // One hint from the Verläufe for the most frequent complaint of the week, never as a cause
  function reviewHint(A) {
    if (!A.top) return '';
    const t = E.today(), f = H.symDetail(S, A.top.key, E.addDays(t, -89), t).factors[0];
    return f ? 'Aus deinen Verläufen: Tage mit ' + A.top.label + ' hatten oft auch „' + f.label + '“ (an ' + f.pn + ' von ' + f.pk + '). Ein Hinweis, kein Beweis.' : '';
  }
  function reviewToday(d) {
    const wd = E.weekday(d);
    if (wd < 1 || wd > 3) return '';
    const ws = E.addDays(E.weekStart(d), -7);
    if (S.meta.dismissed['review:' + ws]) return '';
    const A = weekData(ws);
    if (!hasWeek(A)) return '';
    const B = weekData(E.addDays(ws, -7)), g = S.settings.goals, pg = S.settings.proteinGoal || 0;
    const sum = [A.sleepN ? 'Schlaf ' + n0(A.sleep) + ' h' : '', A.logged ? (A.symDays ? 'Beschwerden an ' + pl2(A.symDays, 'Tag', 'Tagen') : 'keine Beschwerden') : '',
      'Kraft ' + A.wc.gym + ' von ' + g.gym, A.pDays && pg ? 'Eiweiß-Ziel an ' + pl2(A.pHit, 'Tag', 'Tagen') : '', A.worn ? 'Outfit an ' + pl2(A.worn, 'Tag', 'Tagen') : '', window.Exp.weekSum(A.exp)].filter(Boolean).join(', ');
    const meta = `<span class="fold-badge" title="${esc(E.fmtShort(ws) + ' bis ' + E.fmtShort(A.we))}">KW ${E.isoWeek(ws)}</span>`;
    return `<section class="review" aria-label="Wochenrückblick">${fold('review', 'Wochenrückblick', esc(capF(sum)), meta, () => {
      const hint = reviewHint(A);
      return `<p class="small muted" style="margin:0 0 10px">${esc(E.fmtShort(ws) + ' bis ' + E.fmtShort(A.we))}, verglichen mit der Woche davor</p>
        <ul class="rv-list">${reviewLines(A, B).map(l => `<li><span class="rv-k">${esc(l.k)}</span><span class="rv-t">${esc(l.t)}</span></li>`).join('')}</ul>
        ${hint ? `<p class="small ink2 rv-hint">${ic('info')}<span>${esc(hint)}</span></p>` : ''}
        <div class="row wrap" style="margin-top:12px;gap:8px"><a class="btn sm quiet" href="#/gesundheit/verlauf">Verläufe ansehen</a>${A.exp ? '<a class="btn sm quiet rv-exp" href="#/gesundheit/experimente">Experiment ansehen</a>' : ''}<span class="grow"></span><button class="btn sm ghost" data-a="dismiss" data-k="review:${ws}">Ausblenden</button></div>
        <p class="small muted" style="margin-top:8px">Der Rückblick kommt jeden Montag und bleibt bis Mittwoch, außer du blendest ihn aus.</p>`;
    })}</section>`;
  }
  // ---------- Monatsrückblick (2.18, K62) ----------
  // Days 1 to 5 of a month: last month against the month before (only if there is one), same areas as the week
  // plus infections and body weight. Closed per month with "review:m:JJJJ-MM".
  function monthBounds(d) {
    const y = +d.slice(0, 4), m = +d.slice(5, 7), py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1;
    const ms = py + '-' + String(pm).padStart(2, '0') + '-01';
    return { ms, me: E.addDays(d.slice(0, 8) + '01', -1), pm, py };
  }
  function monthToday(d) {
    if (+d.slice(8, 10) > 5) return '';
    const { ms, me, pm } = monthBounds(d), key = 'review:m:' + ms.slice(0, 7);
    if (S.meta.dismissed[key]) return '';
    const A = periodData(ms, me);
    if (!hasWeek(A)) return '';
    const pb = monthBounds(ms), B0 = periodData(pb.ms, pb.me), B = hasWeek(B0) ? B0 : periodData(ms, E.addDays(ms, -1));
    const name = E.MON[pm - 1], g = S.settings.goals, gym = Math.round(g.gym * A.n / 7);
    const sum = [A.sleepN ? 'Schlaf ' + n0(A.sleep) + ' h' : '', A.logged ? (A.symDays ? 'Beschwerden an ' + pl2(A.symDays, 'Tag', 'Tagen') : 'keine Beschwerden') : '',
      A.infects.filter(e => e.outcome !== 'abgewendet').length ? pl2(A.infects.filter(e => e.outcome !== 'abgewendet').length, 'Infekt', 'Infekte') : '', 'Kraft ' + A.wc.gym + ' von etwa ' + gym, A.worn ? 'Outfit an ' + pl2(A.worn, 'Tag', 'Tagen') : ''].filter(Boolean).join(', ');
    const meta = `<span class="fold-badge">${esc(name)}</span>`;
    return `<section class="review" aria-label="Monatsrückblick">${fold('review-m', 'Rückblick auf den ' + name, esc(capF(sum)), meta, () => `<p class="small muted" style="margin:0 0 10px">1. bis ${+me.slice(8)}. ${esc(name)}${hasWeek(B0) ? ', verglichen mit dem ' + esc(E.MON[pb.pm - 1]) : ''}</p>
        <ul class="rv-list">${reviewLines(A, B, true).map(l => `<li><span class="rv-k">${esc(l.k)}</span><span class="rv-t">${esc(l.t)}</span></li>`).join('')}</ul>
        <div class="row wrap" style="margin-top:12px;gap:8px"><a class="btn sm quiet" href="#/gesundheit/verlauf">Verläufe ansehen</a><a class="btn sm quiet" href="#/training/trainer">Zum Trainer</a><span class="grow"></span><button class="btn sm ghost" data-a="dismiss" data-k="${key}">Ausblenden</button></div>
        <p class="small muted" style="margin-top:8px">Der Monatsrückblick steht die ersten fünf Tage des Monats da, außer du blendest ihn aus.</p>`)}</section>`;
  }
  // ---------- end Wochenrückblick ----------
