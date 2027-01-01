  // ---------- Morgen steht bereit (2.40) – inserted into app.js at build time ----------
  // What the next morning asks for: when to leave, cold and ice, the outfit, what goes into the bag, what to prepare tonight. The figure on
  // Heute leads here in the evening, and so does the last reminder, whose second line follows the same rules (ahead.js).
  // S.settings.way = { go: '06:45', by }, S.settings.bag = ['Laptop'], S.settings.days = { date: kind of day }, S.ready = { date: when }
  const AH = window.Ahead;
  Object.assign(IC, {
    bag: '<path d="M5.5 8.5h13l1.2 11H4.3z"/><path d="M8.7 11V7.3a3.3 3.3 0 0 1 6.6 0V11"/>',
    car: '<path d="M4 17v-4.2l1.9-5.1h12.2l1.9 5.1V17z"/><path d="M4.2 12.6h15.6M6 17v2M18 17v2M7.3 14.9h.1M16.6 14.9h.1"/>'
  });
  // Until four in the morning the day that is about to begin, otherwise tomorrow
  const aheadDate = () => (new Date().getHours() < 4 ? E.today() : E.addDays(E.today(), 1));
  const aheadPlan = () => { const w = coach().week; return w && w.days ? w : null; };
  const aheadFood = d => { const day = ((aheadPlan() || {}).days || []).find(x => x.date === d); return day && E.dayType(S, d) === 'buero' ? day.items.filter(i => i.slot !== 'ab').map(i => i.name) : []; };
  // A day as the rules want it, without weather: also for the plan of the service worker, which looks a few days ahead
  function aheadDay(d) {
    const k = E.dayType(S, d), way = S.settings.way || {}, P = E.pool(S), name = (L, n) => (L[0] ? capF(L[0].label) : n), tl = areaOn('reisen') ? TR.todayLine(S, d) : null, ov = S.wardrobe.tempOverride[d];
    const x = { d, k, bag: [], w: { below: S.settings.winterBelow, n: name(P.winters, 'Winterjacke') }, c: { below: S.settings.coatBelow, n: name(P.coats, 'Mantel') } };
    if ((S.ready || {})[d]) x.ready = 1;
    if (tl && tl.st === 'unterwegs') { if (tl.t.from === d) { const p = TR.progress(tl.t, tripPlan(tl.t).G); x.leave = p.total - p.done; } else x.away = 1; return x; }
    if (k === 'buero') { x.go = RM.valid(way.go) ? way.go : ''; x.by = way.by || ''; }
    if (ov != null && ov !== '') x.fix = +ov;
    if (aheadFood(d).length) x.bag.push('Essen');
    if (GY.gymDay(S, d)) x.bag.push('Sporttasche');
    if (k === 'buero') x.bag.push(...(S.settings.bag || []));
    return x;
  }
  function aheadLook(x) {
    const h = S.settings.home, o = S.settings.office; if (!h || !WX || WX.hk !== wxKey(h)) return null;
    return AH.look(WX.home, o && WX.ok === wxKey(o) ? WX.office : null, x);
  }
  // For the message of the evening, also when the app stays closed for a few days; last: the weather as the app knew it
  function aheadNext() {
    const at = p => (p ? { lat: p.lat, lon: p.lon } : null);
    return { home: at(S.settings.home), office: at(S.settings.office), days: [0, 1, 2, 3].map(n => { const x = aheadDay(E.addDays(E.today(), n)); return Object.assign(x, { last: aheadLook(x) }); }) };
  }
  const aheadHead = x => 'Morgen' + (x.leave != null ? ', Abreise' : x.away ? ', unterwegs' : x.k === 'frei' ? '' : x.go ? ', ' + RM.show(x.go) + ' Uhr los' : ', ' + AH.KIND[x.k]);

  // On Heute, from 18:00 on, until everything lies ready: the figure, its names and the bag in one line
  function tdAhead(d) {
    const x = aheadDay(d), { o } = dayFit(d), B = AH.bag(x, aheadLook(x)); if (x.ready || (!o && !B.length && !x.go)) return '';
    return `<a class="day-fit" data-row="ahead" href="#/heute/morgen">${o ? `<span class="day-fig">${fitFig(o, 'Figur im Outfit für morgen')}</span>` : ''}<span class="day-fit-t"><span class="day-fit-h">${esc(aheadHead(x))}</span>${o ? `<span class="day-fit-n">${esc(fitNames(o))}</span>` : ''}${B.length ? `<span class="day-fit-b">Mitnehmen: ${esc(AH.list(B))}</span>` : ''}</span></a>`;
  }

  // ---------- The page ----------
  function viewAhead() {
    const t = E.today(), d = aheadDate(), x = aheadDay(d), W = aheadLook(x), { o } = dayFit(d), R = [], off = x.away || x.leave != null, tl = x.leave != null ? TR.todayLine(S, t) : null;
    // A reminder that is due stands on top: the message that led here was about it
    remDue(t).filter(r => r.x.t >= '17:00').forEach(r => R.push(tdRem(r)));
    if (tl) R.push(tdTrip(tl));
    if (x.k === 'buero' && !off) {
      const felt = W && W.a != null && W.t - W.a >= 3 ? ['gefühlt ' + WT.deg(W.a)] : [], F = AH.facts(x, W);
      R.push(tdRow({ id: 'way', lead: tdIcon(['bahn', 'rad', 'fuss'].includes(x.by) ? 'run' : 'car'), name: x.go ? esc(AH.leaves(x)) : 'Wann musst du los?', sub: esc(F.slice(0, 1).concat(felt, F.slice(1)).join(', ')), act: tdAct('ahead.way', x.go ? 'Ändern' : 'Eintragen') }));
    }
    const food = aheadFood(d), B = AH.bag(x, W);
    if (B.length || (x.k === 'buero' && !off)) R.push(tdRow({ id: 'bag', lead: tdIcon('bag'), name: 'In die Tasche', sub: esc(AH.list(B)), act: x.k === 'buero' ? tdAct('ahead.way', B.length ? 'Ändern' : 'Eintragen') : '' }));
    const prep = aheadPlan() ? GY.prepList(aheadPlan()).filter(p => p.date === E.addDays(d, -1)).map(p => p.text) : [];
    if (prep.length || food.length) R.push(tdRow({ id: 'prep', lead: tdIcon('food'), name: prep.length ? 'Heute Abend vorbereiten' : 'Essen fürs Büro', sub: esc(prep.length ? prep.join('. ') : food.join(', ')), href: '#/koerper/essen/ziele' }));
    S.health.appts.filter(a => !a.done && a.date === d).sort((a, b) => ((a.time || '') < (b.time || '') ? -1 : 1)).forEach(a => { const y = docById(a.doc) || { title: 'Arzt', name: '' }; R.push(tdRow({ id: 'appt-' + a.id, lead: tdIcon('doc'), name: esc(y.title) + (a.time ? ' um ' + esc(RM.show(a.time)) + ' Uhr' : ''), sub: esc([y.name, a.reason].filter(Boolean).join(', ')), href: '#/koerper/arzt' })); });
    const out = off ? null : outOf(d); if (out) R.push(tdRow({ id: 'out', lead: tdIcon('sun'), name: esc(WT.outText(out)) }));
    const wx = x.k !== 'buero' && !off && W ? `<p class="page-sub">${esc(AH.facts(x, W).join(', '))}</p>` : '';
    return sheet(UP.heute, d === t ? 'Heute früh' : 'Morgen', `<div class="ahead"><p class="page-sub">${esc([E.fmtLong(d), E.holidayOf(S, d)].filter(Boolean).join(', '))}</p>${wx}
      ${off ? '' : seg('Art des Tages', [['buero', 'Büro'], ['ho', 'Homeoffice'], ['frei', 'Frei']], x.k, { a: 'ahead.kind', d })}
      ${o ? `<button class="day-fit" data-a="fit.zoom" data-d="${d}" aria-haspopup="dialog"><span class="day-fig">${fitFig(o, 'Figur im Outfit für morgen, groß zeigen')}</span><span class="day-fit-t"><span class="day-fit-n">${esc(fitNames(o))}</span></span></button>` : ''}
      ${R.length ? `<ul class="day-list">${R.join('')}</ul>` : ''}
      <button class="btn big block ready${x.ready ? ' on' : ''}" data-a="ahead.ready" data-d="${d}" aria-pressed="${!!x.ready}">${x.ready ? ic('check') : ''}Liegt alles bereit</button></div>`);
  }
  // Way and bag in one place, from here and from the settings
  function wayDialog() {
    const w = S.settings.way || {};
    openDialog(`${dlgHead('Dein Weg ins Büro')}<form class="form-grid" id="way-form" onsubmit="return false">
      <label class="field"><span>Los um</span><input type="time" name="go" value="${esc(w.go || '')}"></label>
      <label class="field"><span>Womit</span><select name="by"><option value="">keine Angabe</option>${AH.BY.map(([v, l]) => `<option value="${v}"${w.by === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field full"><span>Immer in die Tasche</span><input name="bag" value="${esc((S.settings.bag || []).join(', '))}" placeholder="z. B. Laptop, Hausausweis" autocomplete="off"></label><p class="hint full">Essen, Sporttasche und Schirm setzt die App selbst dazu.</p></form>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="ahead.waySave">Speichern</button></div>`);
  }
  const wayText = () => { const w = S.settings.way || {}, by = (AH.BY.find(b => b[0] === w.by) || [])[1], B = S.settings.bag || []; return [w.go ? 'los um ' + RM.show(w.go) + ' Uhr' : 'keine Uhrzeit', by || '', B.length ? 'in die Tasche: ' + B.join(', ') : ''].filter(Boolean).join(', '); };
  Object.assign(A, {
    'ahead.way': () => wayDialog(),
    'ahead.waySave': () => {
      const f = new FormData($('#way-form')), go = String(f.get('go') || '').slice(0, 5), by = String(f.get('by') || '');
      S.settings.way = { go: RM.valid(go) ? go : '', by }; S.settings.bag = [...new Set(String(f.get('bag') || '').split(/[,;\n]/).map(x => capF(x.trim().slice(0, 40))).filter(Boolean))].slice(0, 8);
      save(); closeDialog(); render(); toast('Gespeichert');
    },
    // The week says what kind of day it is; one day can be another kind, and back again it follows the week
    'ahead.kind': el => { const d = el.dataset.d, v = el.dataset.v, D = S.settings.days = S.settings.days || {}; delete D[d]; if (E.dayType(S, d) !== v) D[d] = v; save(); render(); },
    'ahead.ready': el => { const d = el.dataset.d, was = (S.ready || {})[d]; S.ready = was ? {} : { [d]: Date.now() }; save(); render(); if (!was) toast(d === E.today() ? 'Alles liegt bereit' : 'Morgen liegt bereit', () => { S.ready = {}; }); }
  });
