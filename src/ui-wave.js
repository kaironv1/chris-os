  // ---------- Erkältungswelle (2.40) – inserted into app.js at build time ----------
  // The weekly figures of the Robert Koch-Institut, read from its public file when a newer week must be out. One line on Heute while many
  // are ill, behind it the curve and two things that count. The early warning stays as it is, this stands next to it.
  // localStorage chrisos.welle (not in the backup, anyone can read the figures): { v, week, W, R, at: last try, seen: week he has read }
  const WV = window.Wave, WV_KEY = 'chrisos.welle';
  IC.wave = '<path d="M2.5 15.5c2.4 0 2.6-5 5-5s2.7 7 5.2 7 2.7-11.5 5.1-11.5c1.9 0 2.3 4.2 3.7 6"/>';
  const wv = { data: null, busy: false };
  try { wv.data = JSON.parse(localStorage.getItem(WV_KEY) || 'null'); } catch (e) { wv.data = null; }
  const waveKeep = () => { try { localStorage.setItem(WV_KEY, JSON.stringify(wv.data)); } catch (e) { /* storage full */ } };
  const waveRegion = () => S.settings.region || WV.regionAt(S.settings.home);
  const waveNow = () => (areaOn('welle') ? WV.level(wv.data, waveRegion()) : null);
  async function refreshWave() {
    if (!S || wv.busy || !areaOn('welle') || !WV.stale(wv.data, E.today(), Date.now())) return;
    wv.busy = true;
    const was = wv.data || {}; let at = Date.now() - 11 * 36e5; // without a connection again in an hour, otherwise in twelve
    try {
      const r = await fetch(WV.SRC, { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const D = WV.parse(await r.text()); at = Date.now(); if (D) wv.data = Object.assign(D, { seen: was.seen });
    } catch (e) { /* offline: what is there stays */ }
    wv.data = Object.assign(wv.data || {}, { at }); waveKeep(); wv.busy = false;
    const r = route(); if (!ui.vault.on && (r.top === 'heute' || (r.top === 'koerper' && /^(welle|verlauf)$/.test(r.sub)))) render();
  }
  // Read once it is quiet until the next figures come
  function waveLine(d) {
    const L = waveNow(); if (!L || L.lv < 2 || wv.data.seen === L.week || !WV.fresh(wv.data, d)) return '';
    return alertLine('env-line', 'wave', `<b>Erkältungswelle:</b> ${esc(WV.short(L))} <a href="#/koerper/welle">Was jetzt zählt</a>`);
  }
  const waveRow = () => { const L = waveNow(); return areaOn('welle') ? goRow('koerper/welle', 'Erkältungswelle', L ? L.word : '') : ''; };

  function viewWave() {
    const L = waveNow(), k = waveRegion(), R = WV.region(k), pick = more('wv-reg', 'Region', R.l, () => `<div class="schips">${WV.REGIONS.map(r => `<button class="chip" data-a="wave.region" data-k="${r.k}" aria-pressed="${r.k === k}">${r.l}</button>`).join('')}</div>${R.of ? `<p class="small muted">${esc(R.of)}</p>` : ''}`);
    const src = `<p class="small muted page-foot">Quelle: <a href="${WV.PAGE}" target="_blank" rel="noopener">Robert Koch-Institut, GrippeWeb</a>, CC BY 4.0, neu an jedem Donnerstag. Geschätzt aus freiwilligen Meldungen, gezählt werden neue Erkrankungen mit Fieber, Husten oder Halsschmerzen.</p>`;
    if (!L) return `<section class="hero"><p class="ink2">${wv.busy ? 'Die Zahlen werden geladen.' : 'Noch keine Zahlen da. Die App holt sie, sobald du online bist.'}</p></section><div class="rows">${pick}</div>${src}`;
    if (wv.data.seen !== L.week) { wv.data.seen = L.week; waveKeep(); }
    const tip = x => `<li><div class="check-body"><div class="check-name">${x.href ? `<a href="${x.href}">${esc(x.t)}</a>` : esc(x.t)}</div><div class="check-meta">${esc(x.s)}</div></div></li>`;
    return `<section class="hero"><p class="plan-name">${esc(capF(L.word))}</p><p class="ink2 wave-t">${esc(WV.text(L))}</p>${waveChart(L.k)}</section>
      ${L.lv >= 2 ? `<section class="wave-do" aria-labelledby="wv-do"><h2 class="sec-title" id="wv-do">Das zählt diese Woche</h2><ul class="checklist">${WV.tips(S, E.today(), H).map(tip).join('')}</ul></section>` : ''}
      <div class="rows">${pick}</div>${src}`;
  }
  // This winter as a line in front of the range of the last four; shares of people newly ill, in percent
  function waveChart(k) {
    const C = WV.curve(wv.data, k), now = C.filter(o => o.v), range = o => (o.lo ? WV.pct(o.lo).replace(/\s?%/, '') + ' bis ' + WV.pct(o.hi) : '–');
    CHARTS.welle = { type: 'wave', C };
    return `<div class="chart" data-chart="wave" data-id="welle" tabindex="0" role="img" aria-label="Neue Erkältungen je Woche, dieser Winter gegen die letzten vier. Zuletzt ${esc(WV.pct(now[now.length - 1].v))} der Menschen. Mit den Pfeiltasten durch die Werte gehen."><div class="tip" style="display:none"></div></div>
      <div class="legend"><span><span class="sw line" style="background:var(--c1)"></span>dieser Winter</span><span><span class="sw wave-sw"></span>Spanne der letzten vier Winter</span></div>${tableHtml(['Woche bis', 'dieser Winter', 'letzte vier'], C.filter(o => o.v || o.lo).map(o => [E.fmtShort(o.d), o.v ? WV.pct(o.v) : '–', range(o)]))}`;
  }
  SVGR.wave = (c, W) => {
    const H0 = 210, L = 30, R = 12, T = 22, B = 28, C = c.C, n = C.length - 1, top = Math.max(...C.map(o => Math.max(o.v || 0, o.hi || 0))) / 1000, step = Math.max(1, Math.ceil(top / 3)), ticks = [0, step, 2 * step, 3 * step], y1 = ticks[ticks.length - 1];
    const X = i => L + i * (W - L - R) / n, Y = v => T + (H0 - T - B) * (1 - v / 1000 / y1), P = (o, v) => X(o.i).toFixed(1) + ' ' + Y(v).toFixed(1);
    const band = C.filter(o => o.lo), now = C.filter(o => o.v), last = now[now.length - 1], months = C.filter((o, i) => i && E.parse(o.d).getMonth() !== E.parse(C[i - 1].d).getMonth());
    c.pos = C.filter(o => o.v || o.lo).map(o => ({ x: X(o.i), y: Y(o.v || o.hi), t: [o.v ? WV.pct(o.v) + ', etwa ' + WV.nth(o.v) : 'noch keine Zahl', 'Woche bis ' + E.fmtShort(o.d)].concat(o.lo ? ['letzte Winter ' + WV.pct(o.lo).replace(/\s?%/, '') + ' bis ' + WV.pct(o.hi)] : []) }));
    c.at = c.pos.findIndex(p => p.x === X(last.i));
    return `<svg viewBox="0 0 ${W} ${H0}" width="${W}" height="${H0}" aria-hidden="true">${ticks.map(t => `<line class="gridline" x1="${L}" x2="${W - R}" y1="${Y(t * 1000)}" y2="${Y(t * 1000)}"/><text class="axis" x="${L - 6}" y="${Y(t * 1000) + 4}" text-anchor="end">${n0(t, 0)}${t === y1 ? '\u00a0%' : ''}</text>`).join('')}
      ${months.map(o => { const x = X(o.i); return x > W - R - 14 ? '' : `<text class="axis" x="${x}" y="${H0 - 8}" text-anchor="middle">${E.MON[E.parse(o.d).getMonth()].slice(0, 3)}</text>`; }).join('')}
      ${band.length > 1 ? `<path class="wave-band" d="M${band.map(o => P(o, o.hi)).join(' L')} L${band.slice().reverse().map(o => P(o, o.lo)).join(' L')} Z"/>` : ''}
      ${now.length > 1 ? `<path d="M${now.map(o => P(o, o.v)).join(' L')}" fill="none" stroke="var(--c1)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      <circle cx="${X(last.i)}" cy="${Y(last.v)}" r="4.5" fill="var(--c1)" stroke="var(--paper)" stroke-width="2"/><text class="endlabel" x="${Math.min(W - R - 18, X(last.i))}" y="${Y(last.v) - 11}" text-anchor="middle">${esc(WV.pct(last.v))}</text>
      <line class="xhair" x1="0" x2="0" y1="${T}" y2="${H0 - B}" style="display:none"/></svg>`;
  };
  Object.assign(A, { 'wave.region': el => { S.settings.region = el.dataset.k; save(); render(); } });
