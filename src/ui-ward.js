  // ---------- Outfit: the wardrobe and its analysis (2.39) ----------
  // One page with two sides, Teile and Looks. The pieces hang in compartments, one row each with a few pictures, and open in place; below
  // them only what there is: in the wash, to decide, wishes, sorted out. Pieces of the photographed wardrobe (ui-closet.js) and of the list
  // from before are treated alike: both stand in S.wardrobe.items, the photographed ones with their number in `ks`.
  Object.assign(IC, { search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.5 15.5l4.6 4.6"/>' });
  const SHELVES = [['shirts', 'Shirts', ['T-Shirt', 'Kragenshirt']], ['hemden', 'Hemden', ['Hemd', 'Business-Hemd']], ['strick', 'Pullover', ['Pullover', 'Cardigan']],
    ['jacken', 'Jacken', ['Overshirt', 'Sakko', 'Jacke', 'Mantel', 'Winterjacke']], ['hosen', 'Hosen', ['Jeans', 'Stoffhose']], ['schuhe', 'Schuhe', ['Sneaker', 'Loafer', 'Business-Schuhe', 'Stiefel']], ['dazu', 'Accessoires', []]];
  const shelfOf = cat => (SHELVES.find(s => s[2].includes(cat)) || SHELVES[SHELVES.length - 1])[0];
  // What is seldom needed hangs on the wardrobe as a page of its own
  const WARD_MORE = [['analyse', 'Analyse'], ['inspiration', 'Inspiration'], ['einkauf', 'Einkauf']];
  const wideView = () => window.innerWidth > 700;
  const photoOf = i => (i.ks && KS.V ? KS.V.items.get(i.ks) : null);

  function viewOutfit(sub) {
    if (KS.V) KS.V.noBuy = !areaOn('einkauf'); // shopping switched off: looks that need a purchase stay out (2.35)
    if (sub === 'schrank' || sub === 'looks') return sheet(UP.outfit, 'Schrank', `${tabs('Schrank', [['outfit/schrank', 'Teile'], ['outfit/looks', 'Looks']], 'outfit/' + sub)}${sub === 'looks' ? viewLooks() : viewPieces()}`, { wide: true, side: wardActs(sub) });
    if (sub === 'reisen') return viewTrips();
    const x = WARD_MORE.find(y => y[0] === sub);
    if (x) return sheet(UP.schrank, x[1], sub === 'analyse' ? viewAnalysis() : sub === 'inspiration' ? viewInspiration() : viewBuy(), { wide: sub === 'einkauf' });
    const t = E.today(), next = trips().filter(y => y.to >= t).sort((p, q) => (p.from < q.from ? -1 : 1))[0];
    return sheet(null, 'Outfit', `${board(ui.oday === 'morgen' ? E.addDays(t, 1) : t)}<div class="rows">${ksUseNote()}${goRow('outfit/schrank', 'Schrank', pl2(wardLists().here.length, 'Teil', 'Teile'))}${areaOn('reisen') ? goRow('outfit/reisen', 'Reisen', !next ? 'keine geplant' : next.from <= t ? 'du bist unterwegs' : 'nächste ' + E.fmtRel(next.from)) : ''}</div>`);
  }
  // Beside the title: search, and a new piece or the filters
  function wardActs(sub) {
    const btn = (a, i, l, open, on) => `<button class="icon-btn${on || open ? ' on' : ''}" data-a="${a}" aria-label="${l}" title="${l}"${open == null ? '' : ` aria-expanded="${!!open}"`}>${ic(i)}</button>`, find = btn('ward.find', 'search', 'Suchen', !!ui.find);
    return sub === 'looks' && !KS.pack ? '' : `<div class="head-acts">${find}${sub === 'schrank' ? btn(ksReady() ? 'ks.new' : 'item.new', 'plus', 'Teil hinzufügen') : btn('lk.fo', 'filter', 'Filter', !!kui.fo, CL.active(kui.f) > 0)}</div>`;
  }
  const findBar = (k, v, ph) => ui.find ? `<div class="ks-bar"><input class="search grow" type="search" data-i="${k}" value="${esc(v || '')}" placeholder="${ph}" aria-label="${ph}"></div>` : '';

  // ---------- Teile ----------
  function wardLists() {
    const k = 'ward|' + ver; if (ui.memo[k]) return ui.memo[k];
    const ph = ksReady(), no = i => +(i.ks || (i.nos || [])[0]) || 999, best = i => CL.isBest(photoOf(i)) ? 0 : 1, order = WP.CAT_ORDER;
    const all = S.wardrobe.items.filter(i => !i.ks || photoOf(i)).sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat) || best(a) - best(b) || no(a) - no(b));
    const dec = i => (i.ks ? CL.decOf(KS.V, i.ks) : null), adv = i => (i.ks && !dec(i) && (photoOf(i).advice || {}).decision) || '';
    // Next to photographed pieces the list from before has a row of its own; what of it still counts for the suggestions hangs with them
    const place = i => i.status === 'wunsch' ? 'wish' : (i.ks ? CL.gone(KS.V, i.ks) : i.status === 'aussortiert') ? 'out' : ph && !i.ks && (!S.closet.use || i.status === 'ruht') ? 'rest' : 'here';
    const L = { here: [], wish: [], out: [], rest: [] }; all.forEach(i => L[place(i)].push(i));
    const shelf = {}; L.here.forEach(i => { const s = shelfOf(i.cat); (shelf[s] = shelf[s] || []).push(i); });
    const todo = [
      ['Anprobieren', L.here.filter(i => dec(i) === 'anprobieren' || adv(i) === 'T')],
      ['Aussortieren?', L.here.filter(i => adv(i) === 'R'), 'Nur ein Vorschlag. Weg ist ein Teil erst, wenn du es bestätigst.'],
      ['Foto fehlt', L.here.filter(i => i.ks && !ksKey(i.ks, 'A'))],
      ['Angaben fehlen', all.filter(i => i.ks ? photoOf(i).own && (!photoOf(i).color || photoOf(i).type === 'Neues Teil') : i.incomplete && i.status === 'aktiv'), '', 'item.edit']
    ].filter(x => x[1].length);
    return (ui.memo[k] = Object.assign(L, { all, shelf, todo, wash: all.filter(i => i.laundry && place(i) !== 'out'), place }));
  }
  // Pictures with a name. A word below only where something is up with the piece; tapping shows its photos and details
  function pieceGrid(L, key, what, o) {
    const few = key && L.length > 15 && !foldOpen(key), act = (o && o.act) || 'fit.part', say = (o && o.say) || (i => i.laundry ? 'in der Wäsche' : '');
    return `<div class="wgrid">${(few ? L.slice(0, 12) : L).map(i => `<button class="wcard${i.laundry ? ' laundry' : ''}" data-a="${act}" data-id="${esc(i.id)}"><span class="g-art">${art(i)}</span><span class="wcard-name">${esc(capF(i.label))}</span>${say(i) ? `<span class="wcard-sub">${esc(say(i))}</span>` : ''}</button>`).join('')}</div>${few ? listAll(key, L.length, what) : ''}`;
  }
  function viewPieces() {
    const W = wardLists(), q = ui.ws.trim().toLowerCase(), bar = findBar('ws', ui.ws, 'Farbe, Marke oder Nummer');
    if (ui.find && q) {
      const hay = i => { const t = photoOf(i); return [i.label, i.cat, i.colorName, i.brand, i.notes].concat(t ? [(t.rating || {}).comment, ...Object.values(t.details || {})] : []).join(' ').toLowerCase(); };
      const hit = W.all.filter(i => /^\d+$/.test(q) ? (i.ks ? +i.ks === +q : (i.nos || []).includes(+q)) : hay(i).includes(q)), P = { wish: 'Wunschliste', out: 'aussortiert', rest: 'ruht' };
      return bar + (hit.length ? pieceGrid(hit, 'w-hits', 'Treffer', { say: i => P[W.place(i)] || (i.laundry ? 'in der Wäsche' : '') }) : '<div class="empty">Nichts gefunden.</div>');
    }
    const n = wideView() ? 9 : 3, pics = L => `<span class="shelf-pics" aria-hidden="true">${L.slice(0, n).map(i => `<span class="shelf-pic">${art(i)}</span>`).join('')}</span>`, ph = ksReady();
    const todo = W.todo.reduce((s, x) => s + x[1].length, 0) + brandVariants().length;
    const row = (k, t, L, what, o) => L.length ? more(k, t, String(L.length) + ((o && o.state) || ''), () => pieceGrid(L, k + '-all', what, o) + ((o && o.end) || '')) : '', btn = (a, l) => `<button class="btn sm quiet" data-a="${a}">${l}</button>`;
    return `${bar}${W.here.length ? `<div class="rows shelves">${SHELVES.filter(([s]) => W.shelf[s]).map(([s, l]) => more('sh-' + s, l, String(W.shelf[s].length), () => pieceGrid(W.shelf[s], 'sh-' + s + '-all', l), pics(W.shelf[s]))).join('')}</div>` : '<div class="empty">Noch nichts im Schrank.</div>'}
      <div class="rows ward-more">${KS.pack ? '' : '<div class="row-note"><span class="grow">Fotografierter Kleiderschrank<span class="day-s">Teile, Fotos und Looks aus einer Datei</span></span><button class="day-act" data-a="ks.pick">Einlesen</button></div>'}
        ${row('w-wash', 'In der Wäsche', W.wash, 'Teile', { say: () => '', end: btn('laundry.reset', 'Alles wieder im Schrank') })}
        ${todo ? more('w-todo', 'Zu klären', String(todo), () => brandNote() + W.todo.map(([t, L, note, act], j) => `<div><h3 class="mini-h">${t}</h3>${note ? `<p class="small muted ks-note">${note}</p>` : ''}${pieceGrid(L, 'w-todo-' + j, 'zeigen', { act })}</div>`).join('')) : ''}
        ${row('w-wish', 'Wunschliste', W.wish, 'Wünsche')}
        ${row('w-old', 'Bisherige Liste', W.rest, 'Teile', { state: S.closet.use ? ', ruht' : '' })}
        ${row('w-out', 'Aussortiert', W.out, 'Teile', { say: i => i.ks ? (CL.decOf(KS.V, i.ks) === 'abgegeben' ? 'abgegeben' : 'zum Weggeben') : '' })}
        ${more('w-data', 'Fotos und Import', '', () => `<div class="ward-tools">${ph ? btn('ks.series', 'Fotoreihe') : btn('photos.bulk', 'Fotos zuordnen')}${btn('ks.data', 'Import und Export')}${btn('import.open', 'Liste importieren')}${ph ? btn('item.new', 'Teil zur bisherigen Liste') : btn('ks.new', 'Teil mit Fotos anlegen')}</div>`)}
        ${WARD_MORE.filter(([k]) => areaOn(k)).map(([k, l]) => goRow('outfit/' + k, l)).join('')}</div>`;
  }
  // Brands written in several ways (case, spaces, trailing s): offer to write them the same (K5)
  const brandKey = b => String(b || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '').replace(/s$/, '');
  function brandVariants() {
    const g = {};
    for (const i of S.wardrobe.items) {
      const b = String(i.brand || '').trim().replace(/\s+/g, ' ');
      if (i.ks || !b) continue;
      const k = brandKey(b); g[k] = g[k] || {}; g[k][b] = (g[k][b] || 0) + 1;
    }
    return Object.entries(g).filter(([k, v]) => Object.keys(v).length > 1 && !S.meta.dismissed['brand:' + k]);
  }
  const brandNote = () => brandVariants().map(([k, v]) => {
    const names = Object.entries(v).sort((a, b) => b[1] - a[1]);
    return `<div class="brand-row"><p>${names.map(([b, n]) => '„' + esc(b) + '“ (' + pl2(n, 'Teil', 'Teile') + ')').join(' und ')}: Ist das dieselbe Marke?</p><div class="row wrap">${names.map(([b]) => `<button class="btn sm quiet" data-a="brand.unify" data-k="${esc(k)}" data-v="${esc(b)}">Alle als „${esc(b)}“</button>`).join('')}<button class="btn sm ghost" data-a="dismiss" data-k="brand:${esc(k)}">Sind verschiedene</button></div></div>`;
  }).join('');

  // ---------- Looks ----------
  // Two pictures side by side, the name below, everything else behind a tap. With the photographed wardrobe the curated looks come first, what
  // suits today's temperature at the top; his own outfits follow in a row. Without it they are the page
  const LOOKS_MORE = 12;
  const looksFirst = () => wideView() ? 12 : 4;
  const lookMore = (n, shown, k) => n > shown ? `<button class="btn quiet" data-a="lk.more" data-k="${k}">Weitere zeigen</button>` : '';
  function viewLooks() {
    if (!KS.pack) return viewOwn();
    const V = KS.V, f = kui.f, t = E.today(), buy = areaOn('einkauf'); if (!buy && f.mode === 'purchase') f.mode = '';
    // The weekday decides between office and free time, on a new day again
    if (kui.day && kui.day !== t) f.occ = null; kui.day = t; if (f.occ == null) f.occ = occFor(t) === 'freizeit' ? 'Freizeit' : 'Büro';
    const { list: L, off } = CL.filter(V, f), list = kui.list = f.mode === 'fav' ? L.slice().sort((a, b) => S.closet.fav[b.id].localeCompare(S.closet.fav[a.id])) : CL.ranked(L, f.sea ? '' : CL.seasonOf(ctxFor(t).effT)), act = CL.active(f), n = kui.n || looksFirst(), own = ownLooks().length;
    return `${findBar('lk.q', f.q, 'Teil, Marke oder Nummer')}${kui.fo ? lookFilters(f, buy, off, list.length) : ''}
      ${seg('Auswahl', [['Büro', 'Büro'], ['Freizeit', 'Freizeit'], ['', 'Alle'], ['fav', 'Gemerkt']], f.mode === 'fav' ? 'fav' : f.occ, { a: 'lk.mode' })}
      ${act ? `<p class="small lk-state">${esc(capF(filterText(f)))} <button class="link-btn" data-a="lk.reset">Zurücksetzen</button></p>` : ''}
      ${list.length ? `<div class="lk-grid" data-n="${list.length}">${list.slice(0, n).map(lookTile).join('')}</div>` : `<div class="empty">${f.mode === 'fav' && !act && !f.q ? 'Mit dem Herz in einem Look füllst du diese Liste.' : 'Kein Look passt dazu.'}${f.mode === 'fav' && !act && !f.q ? '' : allHits()}</div>`}
      <div class="row wrap lk-acts">${lookMore(list.length, n, 'looks')}${list.length > 1 ? '<button class="btn quiet" data-a="lk.random">Überrasch mich</button>' : ''}${f.item && V.items.has(f.item) && CL.fits(V, V.items.get(f.item)) ? `<button class="btn quiet" data-a="ks.propose" data-id="${esc(f.item)}">Neue rechnen</button>` : ''}</div>
      <div class="rows ward-more">${own ? more('lk-own', 'Meine Outfits', String(own), viewOwn) : ''}${styleFold()}</div>`;
  }
  const LOOK_SETS = [['top', 'Startauswahl'], ['core', 'Kernlooks'], ['additional_owned', 'Mit Basics'], ['try_on', 'Anproben'], ['generated', 'Neue Vorschläge'], ['purchase', 'Kaufideen']];
  function lookFilters(f, buy, off, n) {
    const V = KS.V, pr = c => [...V.prod.values()].filter(p => p.category === c), used = new Set(); V.looks.forEach(o => CL.SLOTS.forEach(k => CL.slotIds(o.slots[k]).forEach(i => used.add(i))));
    const sel = (name, k, opts, first) => `<label class="ks-sel"><span>${name}</span><select data-c="lk.f" data-k="${k}">${[['', first || 'Alle']].concat(opts).map(([v, l]) => `<option value="${esc(v)}"${String(f[k] || '') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    const box = (k, l) => `<label class="toggle small"><input type="checkbox" data-c="lk.f" data-k="${k}"${f[k] ? ' checked' : ''}><span>${l}</span></label>`;
    return `<div class="ks-filters">${sel('Temperatur', 'sea', CL.SEASONS.map(s => [s, s]))}${sel('Teil', 'item', [...V.items.values()].filter(t => used.has(t.id)).map(t => [t.id, t.id + ', ' + ksName(t)]))}${sel('Hemd', 'how', Object.entries(CL.HOW))}${sel('Schuhe', 'shoe', V.groups.map(g => [g.id, g.label]).concat(buy ? pr('shoes').map(p => [p.id, 'Tipp: ' + prodName(p)]) : []))}
      ${sel('Gürtel', 'belt', pr('belt').map(p => [p.id, prodName(p) + ' (' + CL.say(p.model).split(', ')[1] + ')']).concat([['ohne', 'Ohne Gürtel']]))}${buy ? sel('Kaufidee', 'buy', pr('clothing').map(p => [p.id, prodName(p)])) : ''}${f.mode === 'fav' ? '' : sel('Sammlung', 'mode', LOOK_SETS.filter(([k]) => buy || k !== 'purchase'), 'Alles Tragbare')}
      ${box('simple', 'Ähnliche ausblenden')}${box('best', 'Nur Bestnoten')}${off || f.all ? box('all', 'Auch ausgeblendete' + (off ? ' (' + off + ')' : '')) : ''}${n ? '<button class="btn sm quiet" data-a="lk.csv">Als CSV speichern</button>' : ''}</div>`;
  }
  // What the filters hold, as one line
  function filterText(f) {
    const V = KS.V, p = id => { const x = V.prod.get(id); return x ? prodName(x) : id; }, t = V.items.get(f.item);
    return [(LOOK_SETS.find(x => x[0] === f.mode) || [])[1], f.sea && f.sea.toLowerCase(), t && 'mit Nr. ' + t.id + ', ' + ksName(t), f.how && CL.HOW[f.how], f.shoe && ((V.groups.find(g => g.id === f.shoe) || {}).label || p(f.shoe)), f.belt && (f.belt === 'ohne' ? 'ohne Gürtel' : p(f.belt)), f.buy && p(f.buy), f.simple && 'ohne ähnliche', f.best && 'nur Bestnoten', f.all && 'auch ausgeblendete'].filter(Boolean).join(', ');
  }
  // Nothing found for the office or what can be worn: the way to the same search in all looks
  function allHits() { const n = CL.filter(KS.V, Object.assign({}, kui.f, { mode: 'alle', occ: '' })).list.length; return n ? `<br><button class="btn sm quiet" data-a="lk.mode" data-v="" data-keep="1">In allen Looks: ${zahl(n, 'Treffer', 'Treffer')}</button>` : ''; }
  const lookTag = (o, x) => x.st !== 'da' ? ST_TAG[x.st][1] : (S.closet.fb[o.id] || {}).v === -1 ? 'passt dir nicht' : '';
  function lookTile(o) {
    const x = lookState(o), parts = CL.SLOTS.filter(k => x.parts[k]).map(k => partText(x.parts[k])), fig = lookFig(o, x), tag = lookTag(o, x);
    return `<article class="lk" data-look="${o.id}"><button class="lk-open" data-a="lk.open" data-id="${o.id}" aria-label="Look ${o.id} ansehen: ${esc(parts.join(', '))}"><span class="lk-pics ${fig ? 'on-fig' : 'n' + parts.length}">${fig || lookPics(o, x)}</span><span class="lk-title">${esc(CL.title(KS.V, o))}</span>${tag ? `<span class="lk-meta">${tag}</span>` : ''}</button>${S.closet.fav[o.id] ? `<span class="lk-mark" title="Gemerkt">${ic('heart')}</span>` : ''}</article>`;
  }

  // His own outfits: the list from before and the combinations he liked. What rests still hangs there, so such an outfit can be worn
  function ownLooks() {
    const k = 'own|' + ver; if (ui.memo[k]) return ui.memo[k];
    const has = x => x && !['wunsch', 'aussortiert'].includes(x.status);
    const of = (id, ids, o) => {
      const built = E.fromIds(S, ids), need = ids.map(item).filter(x => !has(x)), top = built.tops[built.tops.length - 1];
      return { id, built, need, key: built.bottom ? E.keyOf(built.tops, built.bottom) : '', ok: !need.length && !!built.bottom, name: (o && o.name) || [top, built.bottom].filter(Boolean).map(i => capF(i.label)).join(' und '), no: o && o.no, place: o && o.place };
    };
    const rows = S.wardrobe.outfits.map((o, i) => of(o.id || 'o' + i, [...o.base, ...o.layer, o.bottom, o.shoes].filter(Boolean), o));
    // A rated look of the consultation has its own entry among the looks
    const V = KS.V, looks = new Set(Object.keys(S.closet.fb).map(id => V && V.look.get(id)).filter(Boolean).map(o => CL.engineKey(o, lookState(o).parts)));
    const liked = Object.keys(S.wardrobe.ratings).filter(x => S.wardrobe.ratings[x] === 1 && !looks.has(x) && !rows.some(r => r.key === x)).map(x => of(x, x.split('|').join('+').split('+')));
    return (ui.memo[k] = rows.concat(liked));
  }
  function viewOwn() {
    const all = ownLooks(), R = S.wardrobe.ratings, F = { tragbar: r => r.ok, mag: r => R[r.key] === 1, alle: () => true };
    if (!all.length) return '<div class="empty">Noch keine Outfits. Gefällt dir ein Vorschlag, steht er hier.</div>';
    const f = ui.lf || (all.some(F.tragbar) ? 'tragbar' : 'alle'), L = all.filter(F[f]), n = ui.ownN || looksFirst();
    return `${seg('Auswahl', [['tragbar', 'Tragbar'], ['mag', 'Gefällt mir'], ['alle', 'Alle']], f, { a: 'lf' })}
      ${L.length ? `<div class="lk-grid" data-n="${L.length}">${L.slice(0, n).map(r => `<article class="lk" data-own="${esc(r.id)}"><button class="lk-open" data-a="own.open" data-id="${esc(r.id)}"><span class="lk-pics on-fig">${FIG.svg(r.built, { photo: ksCut })}</span><span class="lk-title">${esc(r.name)}</span>${r.need.length ? `<span class="lk-meta">${esc(ownNeed(r))}</span>` : ''}</button></article>`).join('')}</div>` : '<div class="empty">Keine Outfits in dieser Auswahl.</div>'}
      ${L.length > n ? `<div class="row wrap lk-acts">${lookMore(L.length, n, 'own')}</div>` : ''}`;
  }
  const ownNeed = r => 'Fehlt: ' + r.need.map(m => m ? capF(m.label) : 'ein Teil').join(', ');
  function ownDialog(id) {
    const r = ownLooks().find(x => x.id === id); if (!r) return;
    const o = r.built, v = S.wardrobe.ratings[r.key], rate = (n, l, i) => `<button class="icon-btn" data-a="own.rate" data-id="${esc(id)}" data-k="${esc(r.key)}" data-v="${n}" aria-pressed="${v === n}" aria-label="${l}" title="${l}">${ic(i)}</button>`;
    openDialog(`${dlgHead(r.name)}<div class="fig-stage own-fig">${FIG.svg(o, { photo: ksCut })}</div>
      <ul class="lk-list">${[o.outer, ...o.tops.slice().reverse(), o.bottom, o.shoes, ...o.acc].filter(Boolean).map(i => `<li><span>${esc(capF(i.label))}</span><span class="small muted">${esc(brandOf(i))}</span></li>`).join('')}</ul>
      <p class="small muted">${esc([r.no ? 'Nr. ' + r.no : '', r.place, r.need.length ? ownNeed(r) : ''].filter(Boolean).join(', '))}</p>
      <div class="sheet-foot">${r.key ? `<span class="left row">${rate(1, 'Gefällt mir', 'up')}${rate(-1, 'Passt nicht', 'down')}</span>` : ''}${r.ok && !wornOn(E.today()) ? `<button class="btn olive" data-a="wear.list" data-k="${esc(r.key)}">${ic('check')}Heute tragen</button>` : ''}</div>`);
  }

  // ---------- Analyse ----------
  // How many more good combinations a wish brings; counting takes a moment, so the page shows first
  function wishWorth() {
    const k = 'an|' + ver; if (ui.memo[k]) return ui.memo[k];
    const wish = wardLists().wish; if (!wish.length) return (ui.memo[k] = []);
    if (!ui.anPending) {
      ui.anPending = true;
      setTimeout(() => {
        ui.anPending = false; const base = Math.max(1, E.goodCombos(S));
        ui.memo['an|' + ver] = wardLists().wish.map(w => ({ w, unlock: S.wardrobe.outfits.filter(o => o.needs.length === 1 && o.needs[0] === w.id).length, pct: Math.round(E.goodCombos(S, Object.assign({}, w, { status: 'aktiv', laundry: false })) / base * 100) })).sort((a, b) => b.pct - a.pct || b.unlock - a.unlock);
        if (route().sub === 'analyse') render();
      }, 30);
    }
    return null;
  }
  const WORN_DAYS = 60, WORN_MIN = 15;
  function viewAnalysis() {
    const mine = S.wardrobe.items.filter(i => i.status === 'aktiv'), clothes = mine.filter(i => !['schuhe', 'dazu'].includes(shelfOf(i.cat))), n = clothes.reduce((s, i) => s + (i.qty || 1), 0), by = {};
    if (!clothes.length) return '<div class="empty">Sobald Kleidung im Schrank hängt, steht hier, was sie hergibt.</div>';
    clothes.filter(i => !i.unknownColor).forEach(i => { const c = by[i.colorName] = by[i.colorName] || { hex: i.hex, n: 0 }; c.n++; });
    const cl = Object.entries(by).sort((a, b) => b[1].n - a[1].n), sum = cl.reduce((s, [, c]) => s + c.n, 0), earth = cl.filter(([k]) => /blau|navy|beige|braun|camel|oliv|khaki|grün/i.test(k) && !/hellgrün/i.test(k)).reduce((s, [, c]) => s + c.n, 0), rest = cl.length - 5;
    // Seldom worn says something only once enough days are noted
    const from = E.addDays(E.today(), -WORN_DAYS), worn = S.wardrobe.wear.filter(w => w.date >= from), days = new Set(worn.map(w => w.date)).size, seen = new Set(worn.flatMap(w => w.items)), rare = clothes.filter(i => !seen.has(i.id));
    const W = wishWorth();
    return `<section class="hero"><p class="ink2 an-sum">${zahl(n, 'Kleidungsstück', 'Kleidungsstücke')}${mine.length > clothes.length ? ', dazu ' + (mine.length - clothes.length) + ' Schuhe und Accessoires' : ''}.</p>
        ${cl.length ? `<h2 class="sec-title">Farben</h2><div class="segbar" role="img" aria-label="Farben: ${esc(cl.map(([k, c]) => k + ' ' + c.n).join(', '))}">${cl.map(([k, c]) => `<i style="flex:${c.n};background:${c.hex}" title="${esc(k)}: ${c.n}"></i>`).join('')}</div>
        <div class="swatch-legend">${cl.slice(0, rest > 1 ? 5 : 6).map(([k, c]) => `<span style="--sw:${c.hex}">${esc(k)} ${c.n}</span>`).join('')}${rest > 1 ? `<span class="none">und ${rest} weitere</span>` : ''}</div><p class="small muted">${Math.round(earth / sum * 100)} % sind Blau- oder Erdtöne.</p>` : ''}</section>
      <div class="rows">${W && !W.length ? '' : more('an-wish', 'Was sich lohnt', W ? capF(W[0].w.label) : 'rechnet', () => W ? `<p class="small muted">So viel mehr gute Kombinationen bringt jeder Wunsch.</p><ul class="checklist an-list">${W.slice(0, foldOpen('an-wish-all') ? 99 : 5).map(x => `<li><span class="shelf-pic">${art(x.w)}</span><div class="check-body"><div class="check-name">${esc(capF(x.w.label))}</div><div class="check-meta">${[x.unlock ? 'vervollständigt ' + zahl(x.unlock, 'Outfit', 'Outfits') : '', x.w.unknownColor ? 'Farbe offen' : ''].filter(Boolean).join(', ')}</div></div><span class="num">+${x.pct} %</span></li>`).join('')}</ul>${W.length > 5 ? listAll('an-wish-all', W.length, 'Wünsche') : ''}` : '<p class="small muted">Rechne Kombinationen durch …</p>')}
        ${more('an-rare', 'Selten getragen', days < WORN_MIN ? 'noch zu wenig Tage' : rare.length ? zahl(rare.length, 'Teil', 'Teile') : 'nichts', () => days < WORN_MIN ? `<p class="small ink2">Ab ${WORN_MIN} Tagen mit „Ziehe ich an“ steht hier, was du kaum trägst. Bisher: ${days} in den letzten ${WORN_DAYS} Tagen.</p>` : rare.length ? `<p class="small muted">Seit ${WORN_DAYS} Tagen nicht getragen.</p>${pieceGrid(rare, 'an-rare-all', 'Teile')}` : '<p class="small ink2">Du trägst alles regelmäßig.</p>')}</div>`;
  }

  Object.assign(A, {
    // Closing the search also empties it
    'ward.find': () => { ui.find = !ui.find; if (!ui.find) { ui.ws = ''; kui.f.q = ''; } render(); const x = $('.ks-bar input'); if (ui.find && x) x.focus(); },
    'lf': el => { ui.lf = el.dataset.v; ui.ownN = 0; render(); },
    'own.open': el => ownDialog(el.dataset.id),
    'own.rate': el => { A.rate(el); dlgAgain(() => ownDialog(el.dataset.id)); }
  });
  // ---------- End of the wardrobe ----------
