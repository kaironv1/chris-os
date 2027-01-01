/* Photographed wardrobe with curated looks (2.27): package check, looks, filters, suggestions, export. Pure logic, no DOM.
   The package (garments, photos, looks, products) stays unchanged on the device; everything the user decides lives
   separately in S.closet, so importing the same package again never overwrites it. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.Engine;
  const WP = node ? require('./parser.js') : root.WardrobeParser;

  const DOCS = ['profil', 'teile', 'medien', 'produkte', 'wechselpaare', 'outfits', 'migration-v1'];
  const NEED = ['teile', 'medien', 'produkte', 'outfits'];
  const ROLES = ['A', 'B', 'C'];
  const SLOTS = ['outer', 'top', 'bottom'];
  const BEST = { fit: 'Passt perfekt', quality: 'Sehr gut', enjoyment: 'Sehr gern' };
  const SCALE = {
    fit: ['Passt perfekt', 'Passt gut', 'Zu weit', 'Zu eng', 'Zu kurz', 'Zu lang'],
    quality: ['Sehr gut', 'Gut', 'Mittelmäßig', 'Schlecht'],
    enjoyment: ['Sehr gern', 'Gern', 'Geht so', 'Ungern', 'Gar nicht']
  };
  const DEC = { behalten: 'Behalten', anprobieren: 'Noch anprobieren', aussortieren: 'Zum Weggeben vorgemerkt', abgegeben: 'Abgegeben' };
  const ADVICE = { B: 'Behalten', T: 'Anprobieren', R: 'Aussortieren empfohlen' };
  const HOW = { open_out: 'Hemd ganz offen', buttoned_out: 'Hemd zugeknöpft, außen', business_tucked: 'Businesshemd, eingesteckt' };
  const arr = x => Array.isArray(x) ? x : [];
  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const okId = id => typeof id === 'string' && /^[A-Za-z0-9-]{1,24}$/.test(id);
  const okHex = h => /^#[0-9a-f]{6}$/i.test(h || '');
  // Texts of the package use arrows and middle dots; the app writes them out
  const say = s => String(s == null ? '' : s).replace(/\s*→\s*/g, ': ').replace(/\s+·\s+/g, ', ');

  // ---------- User state ----------
  function blank() { return { imp: null, use: false, fav: {}, fb: {}, edits: {}, dec: {}, items: [], buy: {}, gen: [], log: [] }; }
  function ensure(S) {
    const c = S.closet = Object.assign(blank(), S.closet || {});
    return c;
  }
  function log(c, what, id, from, to) {
    c.log.push({ at: new Date().toISOString(), what, id, from: from == null ? null : from, to: to == null ? null : to });
    if (c.log.length > 400) c.log.splice(0, c.log.length - 400);
  }

  // ---------- Package check ----------
  // files: Set of paths in the package. Returns what the preview shows; errors block the import, warnings do not.
  function check(pack, files) {
    const err = [], warn = [];
    for (const k of NEED) if (!Array.isArray(pack[k])) err.push('Die Datei ' + k + '.json fehlt oder ist unlesbar.');
    if (err.length) return { err, warn, missing: [], counts: null };
    const idx = (list, what) => {
      const m = new Map();
      for (const x of list) {
        if (!x || !okId(x.id)) { err.push(what + ': ungültige Kennung.'); continue; }
        if (m.has(x.id)) err.push(what + ' ' + x.id + ' ist doppelt.');
        m.set(x.id, x);
      }
      return m;
    };
    const T = idx(pack.teile, 'Teil'), P = idx(pack.produkte, 'Produkt'), M = idx(pack.medien, 'Foto'), L = idx(pack.outfits, 'Look');
    for (const t of T.values()) {
      if (typeof t.type !== 'string' || !t.type) err.push('Teil ' + t.id + ' hat keine Bezeichnung.');
      for (const m of arr(t.mediaIds)) if (!M.has(m)) err.push('Teil ' + t.id + ' verweist auf das unbekannte Foto ' + m + '.');
      const s = t.advice && t.advice.sampleOutfit;
      if (s && !L.has(s)) err.push('Teil ' + t.id + ' verweist auf den unbekannten Look ' + s + '.');
    }
    const missing = [];
    for (const m of M.values()) {
      if (!T.has(m.itemId)) err.push('Foto ' + m.id + ' gehört zu keinem Teil.');
      if (typeof m.path !== 'string' || /(^|\/)\.\.(\/|$)/.test(m.path) || !files || !files.has(m.path)) missing.push(m.id);
    }
    for (const p of P.values()) if (!/^https:\/\//.test(p.url || '')) err.push('Produkt ' + p.id + ' hat keinen gültigen Link.');
    for (const o of L.values()) {
      const s = o.slots || {}, bad = [];
      if (!s.top || !s.bottom) bad.push('Oberteil oder Hose fehlt');
      for (const k of SLOTS) {
        const r = s[k]; if (!r) continue;
        if (has(r, 'itemId')) { for (const id of [r.itemId, ...arr(r.alternatives)]) if (!T.has(id)) bad.push('unbekanntes Teil ' + id); }
        else if (!P.has(r.productId)) bad.push('unbekanntes Produkt ' + r.productId);
      }
      const a = o.accessories || {};
      for (const k of ['suggestedShoe', 'beltForOwned', 'beltForSuggested']) if (a[k] && !P.has(a[k])) bad.push('unbekanntes Zubehör ' + a[k]);
      if (o.tryOnItemId && !T.has(o.tryOnItemId)) bad.push('unbekanntes Teil ' + o.tryOnItemId);
      if (!o.styling) bad.push('Tragetext fehlt');
      if (bad.length) err.push('Look ' + o.id + ': ' + bad.join(', ') + '.');
    }
    if (missing.length) warn.push(missing.length + (missing.length === 1 ? ' Foto fehlt' : ' Fotos fehlen') + ' in der Datei. Die Teile kommen trotzdem mit, das Bild bleibt leer.');
    const n = f => pack.outfits.filter(f).length, d = k => pack.teile.filter(t => t.advice && t.advice.decision === k).length;
    return { err, warn, missing, counts: {
      items: pack.teile.length, rated: pack.teile.filter(t => t.rating).length, photos: pack.medien.length - missing.length,
      keep: d('B'), tryOn: d('T'), drop: d('R'), best: pack.teile.filter(t => isBest(t)).length, products: pack.produkte.length, looks: pack.outfits.length,
      core: n(o => o.group === 'core'), try_on: n(o => o.group === 'try_on'), additional_owned: n(o => o.group === 'additional_owned'), purchase: n(o => o.group === 'purchase')
    } };
  }
  // What a second import would change: only fields of the package itself, never entries of the user
  function compare(old, neu, c) {
    const out = { neu: 0, changed: [], gone: [], same: 0, kept: [] };
    const by = new Map(arr(old && old.teile).map(t => [t.id, t]));
    for (const t of neu.teile) {
      const o = by.get(t.id);
      if (!o) out.neu++; else if (JSON.stringify(o) === JSON.stringify(t)) out.same++; else out.changed.push(t.id);
      by.delete(t.id);
    }
    out.gone = [...by.keys()];
    out.kept = Object.keys((c && c.edits) || {}).filter(id => out.changed.includes(id));
    out.clash = arr(c && c.items).filter(i => neu.teile.some(t => t.id === i.id)).map(i => i.id);
    return out;
  }

  // ---------- Items: package plus own changes ----------
  const FIELDS = ['type', 'brand', 'color', 'size'], DETAIL = ['pattern', 'shape', 'style', 'season', 'fabric', 'notes'], CARE = ['wash', 'dry', 'iron', 'bleach', 'dryClean', 'notes'], RATE = ['fit', 'quality', 'enjoyment', 'comment'];
  const isBest = t => !!t && !!t.rating && Object.keys(BEST).every(k => t.rating[k] === BEST[k]);
  function merged(base, ed) {
    if (!ed) return base;
    const x = Object.assign({}, base);
    for (const k of FIELDS) if (has(ed, k)) x[k] = ed[k];
    for (const [g, keys] of [['details', DETAIL], ['care', CARE], ['rating', RATE]]) {
      if (!ed[g]) continue;
      x[g] = Object.assign({}, base[g] || {});
      for (const k of keys) if (has(ed[g], k)) x[g][k] = ed[g][k];
      if (g === 'rating' && !RATE.some(k => x[g][k])) x[g] = null;
    }
    if (has(ed, 'wear')) x.advice = Object.assign({}, base.advice || {}, { wear: ed.wear });
    if (has(ed, 'noBelt')) x.noBelt = ed.noBelt;
    if (has(ed, 'swatch')) x.swatch = ed.swatch;
    return x;
  }
  function kindOf(t) {
    if (t.kind) return t.kind;
    const s = String(t.type || '').toLowerCase();
    if (/\bcap\b|kappe|mütze|beanie/.test(s)) return 'cap';
    if (/gürtel/.test(s)) return 'belt';
    if (/sneaker|schuh|boot|stiefel|loafer|chelsea/.test(s)) return 'shoes';
    return 'clothing';
  }
  // Builds the index the views work with
  function view(pack, c) {
    const V = { pack: pack || null, c, items: new Map(), prod: new Map(), looks: [], look: new Map(), sig: new Set() };
    for (const t of arr(pack && pack.teile)) V.items.set(t.id, Object.assign({}, merged(t, c.edits[t.id]), { orig: t }));
    for (const t of c.items) if (!V.items.has(t.id)) V.items.set(t.id, Object.assign({}, t, { own: true }));
    for (const p of arr(pack && pack.produkte)) V.prod.set(p.id, p);
    V.looks = arr(pack && pack.outfits).slice().sort((a, b) => a.order - b.order).concat(c.gen);
    for (const o of V.looks) V.look.set(o.id, o);
    V.groups = arr(pack && pack.profil && pack.profil.userReported && pack.profil.userReported.reportedShoeGroups);
    return V;
  }
  const num = id => parseInt(id, 10);
  const isNum = id => /^\d+$/.test(id);
  function nextId(V) {
    const start = num(((((V.pack || {}).profil || {}).capture) || {}).nextDisplayNumber) || 1;
    let n = start;
    for (const id of V.items.keys()) if (isNum(id)) n = Math.max(n, num(id) + 1);
    return String(n).padStart(2, '0');
  }
  const decOf = (V, id) => (V.c.dec[id] || {}).v || null;
  const gone = (V, id) => { const d = decOf(V, id); return d === 'abgegeben' || d === 'aussortieren'; };

  // ---------- Looks ----------
  const slotIds = r => !r ? [] : has(r, 'itemId') ? [r.itemId, ...arr(r.alternatives)] : [r.productId];
  // The piece to show for a slot: the first one still there, pieces in the wash last
  function pick(V, r, washing) {
    if (!r) return null;
    if (has(r, 'productId')) {
      const b = V.c.buy[r.productId], id = b && b.itemId;
      if (id && V.items.has(id)) return gone(V, id) ? { id, gone: true } : { id, bought: r.productId };
      return { prod: r.productId };
    }
    const all = slotIds(r), ok = all.filter(id => V.items.has(id) && !gone(V, id));
    if (!ok.length) return { id: r.itemId, gone: true, all };
    const clean = washing ? ok.filter(id => !washing(id)) : ok;
    return { id: clean[0] || ok[0], all: ok };
  }
  // da: wearable today without buying, probe: still to try on, kauf: needs a purchase, weg: a piece is gone
  function state(V, o, washing) {
    const parts = {}; let st = 'da';
    for (const k of SLOTS) {
      const p = pick(V, o.slots[k], washing); if (!p) continue;
      parts[k] = p;
      if (p.gone) st = 'weg'; else if (p.prod && st !== 'weg') st = 'kauf';
    }
    if (st === 'da' && o.tryOnItemId && decOf(V, o.tryOnItemId) !== 'behalten') st = 'probe';
    return { st, parts };
  }
  function allBest(V, o) {
    return SLOTS.every(k => { const r = o.slots[k]; return !r || (has(r, 'itemId') && slotIds(r).some(id => !gone(V, id) && isBest(V.items.get(id)))); });
  }
  const noLoops = t => !!t && (t.noBelt != null ? !!t.noBelt : /elastisch|gummi|kordel|tunnelzug/i.test(((t.details || {}).shape || '') + ' ' + (t.type || '')));
  // Belt of a look: codes, „ohne“ for elastic waists, „text“ where the package only has the wording
  function beltsOf(V, o) {
    const a = o.accessories || {}, b = o.slots.bottom;
    if (b && has(b, 'itemId') && noLoops(V.items.get(b.itemId))) return ['ohne'];
    const l = [...new Set([a.beltForSuggested, a.beltForOwned].filter(Boolean))];
    return l.length ? l : ['text'];
  }
  function title(V, o) {
    if (o.title) return say(o.title);
    const n = k => { const r = o.slots[k]; if (!r) return ''; if (has(r, 'productId')) { const p = V.prod.get(r.productId); return p ? say(p.displayName).split(', ')[0] : r.productId; } const t = V.items.get(r.itemId); return t ? t.type : r.itemId; };
    if (o.group === 'try_on') return 'Anprobe mit Nr. ' + o.tryOnItemId;
    return (n('outer') || n('top')) + ' und ' + n('bottom');
  }
  function haystack(V, o) {
    if (!V.hay) V.hay = new Map();
    let h = V.hay.get(o.id);
    if (h) return h;
    const nums = new Set(), w = [o.id, title(V, o), o.occasion, o.season];
    for (const k of SLOTS) for (const id of slotIds(o.slots[k])) {
      const t = V.items.get(id), p = V.prod.get(id);
      if (isNum(id)) nums.add(num(id)); else w.push(id);
      if (t && has(o.slots[k], 'itemId')) w.push(t.type, t.brand, t.color, (t.details || {}).pattern);
      if (p && !has(o.slots[k], 'itemId')) w.push(p.displayName, p.model, p.kind);
    }
    const a = o.accessories || {}, g = V.groups.find(x => x.id === a.ownedShoe), sh = V.prod.get(a.suggestedShoe);
    if (g) w.push(g.label); if (sh) w.push(sh.id, sh.displayName, sh.model);
    w.push(...Object.values(o.styling || {}));
    h = { nums, text: w.filter(Boolean).join(' ').toLowerCase() };
    V.hay.set(o.id, h);
    return h;
  }
  // alle, top = opening selection of the consultation, fav = bookmarks, a group; without a mode: what can be worn without buying or trying on
  const inMode = (V, o, m) => !m ? state(V, o).st === 'da' : m === 'alle' ? true : m === 'top' ? !!o.rank : m === 'fav' ? !!V.c.fav[o.id] : o.group === m;
  // noBuy (2.35): shopping switched off in the settings, looks that need a purchase stay out
  const hidden = (V, o, st) => { const s = st || state(V, o).st; return s === 'weg' || (V.noBuy && s === 'kauf') || (V.c.fb[o.id] || {}).v === -1; };
  const usesNo = (o, id) => SLOTS.some(k => slotIds(o.slots[k]).includes(id));
  function filter(V, f) {
    const q = String(f.q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    let list = V.looks.filter(o => {
      if (!inMode(V, o, f.mode)) return false;
      if (f.occ && o.occasion !== f.occ) return false;
      if (f.sea && o.season !== f.sea) return false;
      if (f.item && !usesNo(o, f.item)) return false;
      if (f.buy && !usesNo(o, f.buy)) return false;
      const a = o.accessories || {};
      if (f.shoe && a.ownedShoe !== f.shoe && a.suggestedShoe !== f.shoe) return false;
      if (f.belt && !beltsOf(V, o).includes(f.belt)) return false;
      if (f.how && o.shirtMode !== f.how) return false;
      if (f.best && !allBest(V, o)) return false;
      if (q.length) { const h = haystack(V, o); if (!q.every(t => /^\d+$/.test(t) ? h.nums.has(+t) : h.text.includes(t))) return false; }
      return true;
    });
    // Favourites stay visible as history even when a piece is gone
    const off = f.mode === 'fav' ? 0 : list.filter(o => hidden(V, o)).length;
    if (f.mode !== 'fav' && !f.all) list = list.filter(o => !hidden(V, o));
    if (f.simple) { const seen = new Set(); list = list.filter(o => { const k = o.cluster || o.id; if (seen.has(k)) return false; seen.add(k); return true; }); }
    return { list, off };
  }
  // Filters behind the button; occasion, bookmarks and search have their own place on the page
  const active = f => ['sea', 'item', 'shoe', 'belt', 'how', 'buy', 'simple', 'best', 'all'].filter(k => f[k]).length + (f.mode && f.mode !== 'fav' && f.mode !== 'alle' ? 1 : 0);
  // Best first: what suits the temperature of the day, then the ranking of the consultation, its own looks, those with basics, the calculated ones
  const GROUPS = ['core', 'additional_owned', 'generated', 'try_on', 'purchase'];
  const ranked = (list, sea) => list.map((o, i) => [o, sea && o.season === sea ? 0 : 1, o.rank || 1e4, GROUPS.indexOf(o.group), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4]).map(x => x[0]);

  // ---------- CSV ----------
  function csv(V, list) {
    const cell = s => { s = say(s); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const role = r => !r ? '' : has(r, 'productId') ? r.productId + ' ' + ((V.prod.get(r.productId) || {}).displayName || '') : slotIds(r).join('/') + ' ' + [(V.items.get(r.itemId) || {}).type, (V.items.get(r.itemId) || {}).color].filter(Boolean).join(' ');
    const ST = { da: 'Heute tragbar', probe: 'Anprobe', kauf: 'Kaufidee', weg: 'Teil nicht mehr da' };
    const rows = [['Look', 'Titel', 'Anlass', 'Temperatur', 'Status', 'Lage', 'Oberteil', 'Hose', 'Vorhandene Schuhe', 'Schuhtipp', 'Wirkung', 'Kragen und Ärmel', 'Saum und Lagen', 'Gürtel', 'Cap', 'Gemerkt']];
    for (const o of list) {
      const a = o.accessories || {}, g = V.groups.find(x => x.id === a.ownedShoe), y = o.styling;
      rows.push([o.id, title(V, o), o.occasion, o.season, ST[state(V, o).st], role(o.slots.outer), role(o.slots.top), role(o.slots.bottom), g ? g.label : '', (V.prod.get(a.suggestedShoe) || {}).displayName, y.summary, y.collarAndSleeves, y.hemAndLayers, y.belt, y.cap, V.c.fav[o.id] ? 'ja' : '']);
    }
    return '\uFEFF' + rows.map(r => r.map(cell).join(';')).join('\r\n');
  }

  // ---------- Bridge to the daily suggestions (engine, figure, trips) ----------
  const COLOR = [
    [/^(hell)?blaugrau/, 'grau', '#76828F'], [/^graublau/, 'jeansblau', '#7C93AD'], [/^graugrün/, 'olivgrün', '#7C8674'], [/^schwarzgrau/, 'angehelltes schwarz'], [/^indigo/, 'dunkelblau', '#28375A'], [/^mittelblau|^denimblau/, 'jeansblau'],
    [/^stahlblau/, 'blau', '#7098AE'], [/^salbei/, 'hellgrün', '#A3AE95'], [/^greige/, 'braungrau', '#B0A595'], [/^sandgrau/, 'beige', '#BDB3A2'], [/^graubeige/, 'beige', '#B5AB9B'], [/^helloliv/, 'olivgrün', '#94936A'], [/^dunkeloliv|^olivbraun/, 'olivgrün', '#50523A'],
    [/^burgunder/, 'weinrot'], [/^schoko/, 'dunkelbraun'], [/^cremewei/, 'hellbeige', '#EFEADD'], [/^marine/, 'navy']
  ];
  function catOf(t) {
    const s = String(t.type || t.kind || '').toLowerCase(), k = kindOf(t);
    if (k === 'cap') return /mütze|beanie/.test(s) ? 'Mütze' : 'Kappe';
    if (k === 'belt') return 'Gürtel';
    if (k === 'shoes') return /boot|stiefel|chelsea/.test(s) ? 'Stiefel' : /loafer/.test(s) ? 'Loafer' : /derby|oxford|anzug|budapester/.test(s) ? 'Business-Schuhe' : 'Sneaker';
    if (/business\s*-?hemd|anzughemd/.test(s)) return 'Business-Hemd';
    if (/hemdjacke|overshirt|shacket/.test(s)) return 'Overshirt';
    if (/polo\s*-?hemd/.test(s)) return 'Kragenshirt';
    if (/hemd/.test(s)) return 'Hemd';
    if (/strickjacke|cardigan/.test(s)) return 'Cardigan';
    if (/polo/.test(s)) return 'Kragenshirt';
    if (/sweat.*kurzarm|strickshirt/.test(s)) return 'T-Shirt';
    if (/sakko|blazer/.test(s)) return 'Sakko';
    if (/jeans(?!hemd)/.test(s) && !/shorts/.test(s)) return 'Jeans';
    if (/shorts|hose|chino/.test(s)) return 'Stoffhose';
    if (/troyer|rollkragen|pullover|sweatshirt|strick|rundhals(?!.*shirt)|hoodie/.test(s)) return 'Pullover';
    return WP.detectCat(s) || 'T-Shirt';
  }
  const isShort = t => /shorts/i.test(t.type || '');
  function toItem(t, id) {
    const d = t.details || {}, cat = catOf(t), pat = d.pattern || '', txt = [pat, d.shape, d.fabric, t.type].join(' ');
    const first = String(t.color || '').toLowerCase().split(/\s+und\s+|,|-|\s*\/\s*/)[0].trim();
    const m = COLOR.find(x => x[0].test(first)), key = m ? m[1] : (WP.canonColor(first) || WP.canonColor(t.color) || 'unbekannt');
    const it = {
      id: id || 'ks-' + t.id, ks: t.id, source: 'schrank', nos: [], qty: 1, cat, brand: t.brand || '', colorKey: key, colorName: t.color || undefined,
      pattern: /karo/i.test(txt) ? 'kariert' : /streif/i.test(pat + ' ' + t.color + ' ' + t.type) ? 'gestreift' : /punkt/i.test(pat) ? 'gepunktet' : 'uni',
      texture: /cord/i.test(txt) ? 'Cord' : /grobstrick|strukturstrick/i.test(txt) ? 'grob' : /ripp(strick|en\b)/i.test(pat) ? 'gerippt' : /waffel/i.test(txt) ? 'dick' : /feinstrick|fein/i.test(pat) ? 'fein' : '',
      fit: /slim|schmal|körpernah/i.test(d.shape || '') ? 'Slim' : /relaxed|weiter schnitt/i.test(d.shape || '') ? 'Relaxed' : 'Regular',
      material: String(d.fabric || '').split(',').map(x => x.replace(/[\d%()]/g, '').trim()).filter(Boolean).slice(0, 4), notes: '', details: d.shape || ''
    };
    if (okHex(t.swatch)) it.hex = t.swatch; else if (m && m[2]) it.hex = m[2];
    if (isShort(t)) { it.f = 1.6; it.w = 0.4; it.short = true; }
    if (/langarmshirt|sweat.*kurzarm|strickshirt/i.test(t.type || '')) { it.w = 1.4; it.f = 2.3; }
    WP.derive(it);
    if (/^business$/i.test(d.style || '') && it.role === 'bottom') it.f = Math.max(it.f, 3.9);
    it.incomplete = false;
    it.label = t.type + (t.color ? ' ' + t.color : '');
    return it;
  }
  // Does the app count this piece for daily suggestions? Pieces to try on or advised to go wait for a decision.
  function counts(V, t) {
    const d = decOf(V, t.id);
    if (d) return d === 'behalten';
    if (t.origin === 'reported_type' && [...V.items.values()].some(x => x.typeOf === t.id)) return false;
    return !t.advice || !['T', 'R'].includes(t.advice.decision);
  }
  const OLD_ROLES = ['tee', 'polo', 'shirt', 'overshirt', 'knit', 'cardigan', 'blazer', 'jacket', 'bottom'];
  // Keeps S.wardrobe.items in step. The former list is never changed except for resting (status „ruht“), which is undone exactly.
  function bridge(S, V) {
    const W = S.wardrobe, c = V.c;
    const old = new Map(W.items.filter(i => i.ks).map(i => [i.ks, i]));
    const rest = W.items.filter(i => !i.ks);
    for (const i of rest) {
      if (c.use && i.status === 'aktiv' && OLD_ROLES.includes(i.role)) { i.status = 'ruht'; i.rested = true; }
      else if (!c.use && i.rested) { if (i.status === 'ruht') i.status = 'aktiv'; delete i.rested; }
    }
    const mine = [];
    for (const t of V.items.values()) {
      const o = old.get(t.id), it = toItem(t);
      if (o && o.laundry) it.laundry = true;
      it.status = decOf(V, t.id) === 'abgegeben' ? 'aussortiert' : c.use && counts(V, t) ? 'aktiv' : 'ruht';
      mine.push(it); old.delete(t.id);
    }
    // Pieces that vanished from the package may still be in the wear log
    for (const o of old.values()) { o.status = 'ruht'; mine.push(o); }
    W.items = rest.concat(V.items.size ? mine : mine.filter(i => W.wear.some(w => w.items.includes(i.id))));
  }
  // Curated looks for the engine: tops from the inside out plus trousers
  function curated(V, idx) {
    for (const o of V.looks) {
      if (o.group === 'purchase' || hidden(V, o)) continue;
      const g = k => slotIds(o.slots[k]).map(id => 'ks-' + id);
      for (const t of g('top')) for (const b of g('bottom')) for (const u of (o.slots.outer ? g('outer') : [null])) {
        const k = (u ? t + '+' + u : t) + '|' + b;
        if (!idx.has(k)) idx.set(k, { name: o.title ? o.id + ', ' + say(o.title) : 'Look ' + o.id });
      }
    }
  }
  const engineKey = (o, parts) => [parts.top, parts.outer].filter(Boolean).map(p => 'ks-' + p.id).join('+') + '|ks-' + parts.bottom.id;

  // ---------- New combinations ----------
  const sig = ids => ids.slice().sort().join('+');
  function knownSets(V) {
    const s = new Set();
    for (const o of V.looks) {
      const l = SLOTS.filter(k => o.slots[k]).map(k => { const r = o.slots[k]; if (has(r, 'productId')) { const b = V.c.buy[r.productId]; return b && b.itemId ? [b.itemId, r.productId] : [r.productId]; } return slotIds(r); });
      let all = [[]];
      for (const x of l) all = all.flatMap(a => x.map(id => a.concat(id)));
      all.forEach(a => s.add(sig(a)));
    }
    return s;
  }
  // Like the package: the temperature describes the clothes indoors or on a mild day, a coat comes on top
  const TEMPS = [['Kühl', 11], ['Übergang', 17], ['Warm', 24]];
  const SEASONS = TEMPS.map(x => x[0]), seasonOf = t => TEMPS.slice().sort((a, b) => Math.abs(a[1] - t) - Math.abs(b[1] - t))[0][0];
  const CTX = [['Büro', 'smart', TEMPS], ['Freizeit', 'freizeit', TEMPS]];
  const MIN = 74;
  // Unsuitable pieces and pairs drop out before anything is scored
  function fits(V, t) {
    if (!t || kindOf(t) !== 'clothing' || gone(V, t.id) || !counts(V, t)) return false;
    const r = t.rating || {};
    return !/^zu /i.test(r.fit || '') && !['Ungern', 'Gar nicht'].includes(r.enjoyment);
  }
  function allowed(tops, b, occ) {
    if (tops.length > 2) return false;
    const [t, u] = tops, r = x => x && x.role, biz = tops.some(x => x.cat === 'Business-Hemd');
    if (tops.concat(b).filter(x => x.pattern !== 'uni').length > 1) return false;
    if (b.short && (occ === 'Büro' || biz || tops.some(x => ['knit', 'blazer', 'cardigan'].includes(x.role)))) return false;
    if (biz && (occ !== 'Büro' || r(t) !== 'shirt' || (u && r(u) !== 'blazer') || b.cat === 'Jeans')) return false;
    if (r(u) === 'knit' && r(t) === 'tee') return false;       // an undershirt that nobody sees is no new look
    if (r(u) === 'shirt' && r(t) !== 'tee') return false;      // open shirt only over a T-shirt
    if (r(u) === 'overshirt' && r(t) !== 'tee') return false;
    if (r(t) === 'polo' && u && r(u) !== 'blazer') return false;
    if (r(u) === 'blazer' && occ !== 'Büro') return false;
    // Two layers in almost the same tone look like a mistake
    if (u && t.colorKey === u.colorKey && Math.abs(t.L - u.L) < 6) return false;
    return true;
  }
  // All good sets that contain the piece x (engine item), one entry per set and occasion with its best temperature
  function sets(V, x, skip, min) {
    const byId = new Map(), items = [x];
    byId.set(x.id, x);
    for (const t of V.items.values()) if (t.id !== x.ks && fits(V, t)) { const it = toItem(t); items.push(it); }
    const T = { wardrobe: { items: items.map(i => Object.assign(i, { status: 'aktiv', laundry: false })), outfits: [], wear: [] }, settings: {} };
    const env = { curated: new Map(), ratings: {}, pairs: {}, worn7: new Map(), worn3: new Map(), recent: new Set(), reroll: 0 };
    const out = new Map();
    for (const c of E.combos(E.pool(T))) {
      if (!c.tops.includes(x) && c.bottom !== x) continue;
      const s = sig(c.tops.concat(c.bottom).map(i => i.ks));
      if (skip && skip.has(s)) continue;
      for (const [occ, eng, temps] of CTX) {
        if (!allowed(c.tops, c.bottom, occ)) continue;
        for (const [sea, effT] of temps) {
          const r = E.scoreCombo(c, { date: '2000-01-01', occasion: eng, effT, tOut: effT, tDay: effT, rain: 0 }, env);
          let v = r.s + (c.tops.length === 1 ? 5 : 0);
          for (const i of c.tops.concat(c.bottom)) { const g = (V.items.get(i.ks) || {}).rating; if (g) v += (g.quality === 'Sehr gut' ? 1.5 : 0) + (g.enjoyment === 'Sehr gern' ? 2.5 : g.enjoyment === 'Geht so' ? -4 : 0); }
          if (v < (min || MIN)) continue;
          const k = occ + '|' + s, h = out.get(k);
          if (!h || v > h.v) out.set(k, { s, v, occ, sea, tops: c.tops, bottom: c.bottom, open: c.open, why: r.R.slice().sort((a, b) => b[0] - a[0]).map(z => z[1]) });
        }
      }
    }
    return [...out.values()].sort((a, b) => b.v - a.v);
  }
  // Wording for new looks. Casual shirts stay outside in the office, business shirts go in; buttons and hem are separate.
  function styling(V, tops, bottom, occ, sea, why) {
    const t = tops[0], u = tops[1], policy = ((((V.pack || {}).profil || {}).userReported || {}).shirtPolicy) || {};
    const raw = V.items.get(bottom.ks), biz = t.cat === 'Business-Hemd', casual = t.role === 'shirt' && !biz;
    const out = policy.officeCasual !== 'tucked' || occ !== 'Büro';
    const mode = u && (u.role === 'shirt' || u.role === 'overshirt') ? 'open_out' : biz ? 'business_tucked' : casual ? 'buttoned_out' : null;
    let col, hem;
    if (mode === 'open_out') { col = (u.role === 'shirt' ? 'Hemd' : 'Hemdjacke') + ' ganz offen über dem Shirt. ' + (occ === 'Büro' ? 'Manschetten schließen.' : 'Ärmel zweimal locker umschlagen.'); hem = 'Beide Lagen außen. Das Shirt sollte etwas kürzer sein als die obere Lage.'; }
    else if (biz) { col = 'Ohne Krawatte den obersten Knopf öffnen, mit Krawatte schließen.' + (u ? ' Sakko offen.' : ''); hem = 'Businesshemd ganz in die Hose stecken.'; }
    else if (casual) {
      col = u && ['knit', 'cardigan'].includes(u.role) ? 'Hemd zuknöpfen, oben ein Knopf frei. Die Kragenspitzen bleiben unter dem Strick.' : 'Hemd zuknöpfen, oben ein Knopf frei.' + (u ? ' Sakko offen.' : '');
      hem = !out ? 'Hemd in die Hose stecken.' : u && ['knit', 'cardigan'].includes(u.role) ? 'Hemd außen, höchstens 1 bis 2 cm unter dem Strick sichtbar. Ist es länger, trag den Strick allein.' : u ? 'Hemd außen und deutlich kürzer als das Sakko.' : 'Hemd außen, der Saum endet etwa auf Höhe des Hosenschlitzes.';
    } else { col = t.role === 'polo' ? 'Kragen flach auslegen, oben offen lassen.' : u && u.role === 'cardigan' ? 'Strickjacke offen, Ärmel leicht zurückschieben.' : u ? 'Der Ausschnitt des Shirts darf knapp zu sehen sein.' : 'Ärmel gerade fallen lassen.'; hem = u ? 'Alles außen. Die untere Lage bleibt kürzer als die obere.' : 'Außen tragen, der Saum fällt knapp über den Bund.'; }
    const shoe = shoeFor(V, occ, sea), brownShoe = shoe && /braun|cognac|taupe/i.test(shoe.label), dark = bottom.fam === 'neutral' && bottom.L < 50;
    const belt = noLoops(raw) ? 'Ohne Gürtel, der Bund ist elastisch oder hat keine Schlaufen.' : (brownShoe || !dark ? 'Brauner' : 'Schwarzer') + ' Gürtel' + (shoe ? ' zu deinen Schuhen (' + shoe.label + ')' : '') + ', wenn der Bund zu sehen ist und Schlaufen hat.';
    return { mode, shoe, text: {
      summary: (why.length ? why.slice(0, 2).join('. ') + '.' : 'Ruhige Kombination ohne starke Kontraste.'), collarAndSleeves: col, hemAndLayers: hem, belt,
      cap: occ === 'Büro' ? 'Im Büro ohne Cap.' : 'Wenn du magst: schlichte Cap in ' + (tops.concat(bottom).some(i => i.fam === 'earth') ? 'Navy oder Oliv' : 'Navy oder Anthrazit') + ', mittelhohe Krone, leicht gebogener Schirm.'
    } };
  }
  function shoeFor(V, occ, sea) { const G = V.groups; return (sea === 'Kühl' && occ === 'Freizeit' && G.find(g => /boot|stiefel/i.test(g.label))) || G[0] || null; }
  // New looks for one piece; at most n, never a set that exists already, similar ones only once
  function propose(V, id, n, today) {
    const t = V.items.get(id); if (!fits(V, t)) return [];
    const res = [], per = new Map(), used = new Set();
    let no = V.c.gen.reduce((m, g) => Math.max(m, num(g.id.slice(1)) || 0), 0);
    const all = sets(V, toItem(t), knownSets(V), 64);
    for (const occ of ['Büro', 'Freizeit']) {
      let k = 0;
      for (const x of all) {
        if (x.occ !== occ || used.has(x.s)) continue;
        if (k >= Math.ceil(n / 2)) break;
        // Each partner appears at most twice, otherwise one pair of trousers fills the list
        const mates = x.tops.concat(x.bottom).filter(i => i.ks !== id).map(i => occ + i.ks);
        if (mates.some(m => (per.get(m) || 0) >= 2)) continue;
        mates.forEach(m => per.set(m, (per.get(m) || 0) + 1));
        const y = styling(V, x.tops, x.bottom, x.occ, x.sea, x.why);
        const slot = i => i ? { itemId: i.ks, alternatives: [] } : null;
        k++; no++; used.add(x.s);
        res.push({ id: 'V' + String(no).padStart(3, '0'), order: 100000 + no, group: 'generated', source: 'berechnet', at: today, forItem: id, sig: x.s, occasion: x.occ, season: x.sea, title: null, rank: null, level: 'Vorschlag', cluster: x.s,
          tryOnItemId: null, featureId: id, slots: { outer: slot(x.tops[1]), top: slot(x.tops[0]), bottom: slot(x.bottom) }, shirtMode: y.mode, styling: y.text, accessories: { ownedShoe: y.shoe ? y.shoe.id : null, suggestedShoe: null, beltForOwned: null, beltForSuggested: null } });
      }
    }
    return res;
  }
  // What a purchase adds: only sets that are new against what is there, office and leisure apart
  function buyValue(V, pid) {
    const p = V.prod.get(pid); if (!p || p.category !== 'clothing') return null;
    const x = toItem(prodItem(p), 'kauf-' + pid); x.ks = pid;
    const s = sets(V, x, null);
    return { total: new Set(s.map(z => z.s)).size, office: s.filter(z => z.occ === 'Büro').length, free: s.filter(z => z.occ === 'Freizeit').length };
  }
  function prodItem(p) {
    const parts = say(p.displayName).split(', ');
    return { id: p.id, type: p.kind, color: p.category === 'clothing' ? (parts[1] || '') : '', brand: null, size: null, swatch: p.swatch, kind: p.category === 'clothing' ? 'clothing' : p.category, details: { shape: p.wear } };
  }

  // ---------- Photo series ----------
  // Names like 79A, 079_b or 80-C count first. Everything else is sorted naturally and split into threes.
  const natural = (a, b) => a.localeCompare(b, 'de', { numeric: true, sensitivity: 'base' });
  function groupPhotos(names) {
    const fixed = new Map(), seq = [], dup = [];
    names.slice().sort(natural).forEach(n => {
      const m = n.replace(/\.[a-z0-9]+$/i, '').match(/(?:^|[^0-9a-zäöü])(\d{1,3})\s*[-_ ]?\s*([ABC])(?![a-z0-9äöü])/i);
      if (!m) { seq.push(n); return; }
      const id = String(+m[1]).padStart(2, '0'), r = m[2].toUpperCase(), g = fixed.get(id) || { A: null, B: null, C: null };
      if (g[r]) dup.push(n); else g[r] = n;
      fixed.set(id, g);
    });
    return { fixed: [...fixed].sort((a, b) => num(a[0]) - num(b[0])).map(([id, slots]) => ({ id, slots })), seq, dup };
  }
  const threes = seq => { const out = []; for (let i = 0; i < seq.length; i += 3) out.push({ A: seq[i] || null, B: seq[i + 1] || null, C: seq[i + 2] || null }); return out; };

  // ---------- Table „Nachträge“ ----------
  const HEAD = [['id', /^nr/], ['type', /kleidungsst|^teil$|bezeichnung/], ['color', /^farbe/], ['brand', /^marke/], ['size', /^gr(ö|oe)/], ['fit', /^passform/], ['quality', /^qualit/], ['enjoyment', /gern/], ['comment', /notiz|kommentar/], ['photoA', /^foto/], ['photoB', /zweites|etikett/], ['wear', /tragetipp/]];
  function readTable(sheets) {
    for (const sh of sheets) {
      const h = sh.rows.findIndex(r => { const l = arr(r).map(x => String(x || '').trim().toLowerCase()); return l.some(x => /^nr/.test(x)) && l.some(x => /kleidungsst/.test(x)) && l.some(x => /^farbe/.test(x)); });
      if (h < 0 || !/nachtr/i.test(sh.name)) continue;
      const cols = Array.from(sh.rows[h], x => { const s = String(x || '').trim().toLowerCase(); const f = s && HEAD.find(y => y[1].test(s)); return f ? f[0] : null; });
      const rows = [];
      for (const r of sh.rows.slice(h + 1)) {
        const o = {};
        cols.forEach((k, i) => { const v = String((r || [])[i] == null ? '' : r[i]).trim(); if (k && v && v !== '–') o[k] = v; });
        if (!o.id || !/^\d+(\.0)?$/.test(o.id) || Object.keys(o).length < 2) continue;   // prepared but empty rows are no garments
        o.id = String(parseInt(o.id, 10)).padStart(2, '0');
        rows.push(o);
      }
      return rows;
    }
    return null;
  }
  const getF = (t, k) => ['fit', 'quality', 'enjoyment', 'comment'].includes(k) ? (t.rating || {})[k] : k === 'wear' ? (t.advice || {}).wear : t[k];
  function tableDiff(V, rows) {
    const out = [];
    for (const r of rows) {
      const t = V.items.get(r.id);
      if (!t) { out.push({ id: r.id, neu: true, row: r, fields: Object.keys(r).filter(k => k !== 'id').map(k => ({ k, to: r[k] })), ok: !!r.type }); continue; }
      const fields = [];
      for (const k of ['type', 'color', 'brand', 'size', 'fit', 'quality', 'enjoyment', 'comment', 'wear']) {
        if (!r[k]) continue;
        const cur = getF(t, k);
        if (String(cur || '') === r[k]) continue;
        // Something entered in the app differs from the table: the app wins unless he says otherwise
        const base = t.orig ? getF(t.orig, k) : null;
        fields.push({ k, from: cur || null, to: r[k], clash: !!cur && (t.own || String(cur) !== String(base || '')) });
      }
      if (fields.length) out.push({ id: r.id, neu: false, row: r, fields, ok: true });
    }
    return out;
  }
  function setField(V, id, k, v) {
    const c = V.c, own = c.items.find(i => i.id === id), e = own || (c.edits[id] = c.edits[id] || {});
    if (RATE.slice(0, 4).includes(k)) { e.rating = Object.assign({}, e.rating || {}); e.rating[k] = v; }
    else if (k === 'wear') { if (own) own.advice = Object.assign({ decision: null, reason: null, sampleOutfit: null }, own.advice || {}, { wear: v }); else e.wear = v; }
    else e[k] = v;
  }

  // ---------- Own state: export and merge ----------
  function exportState(c) { const x = JSON.parse(JSON.stringify(c)); delete x.undo; return { format: 'chrisos-kleiderschrank', version: 1, exported: new Date().toISOString(), closet: x }; }
  // Local entries win; a new piece whose number is taken by another one gets the next free number. Returns the renames.
  function mergeState(V, inc) {
    const c = V.c, map = {}, n = { fav: 0, items: 0, edits: 0, dec: 0, fb: 0, buy: 0, gen: 0 };
    const take = new Set(V.items.keys());
    for (const it of arr(inc.items)) {
      if (!it || !okId(it.id)) continue;
      const have = c.items.find(i => i.id === it.id);
      if (have && have.uid === it.uid) { map[it.id] = null; continue; }
      let id = it.id;
      if (take.has(id)) { let k = Math.max(...[...take].filter(isNum).map(num)) + 1; id = String(k).padStart(2, '0'); }
      take.add(id); map[it.id] = id; n.items++;
      c.items.push(Object.assign({}, it, { id }));
    }
    const re = id => map[id] || id;
    for (const it of c.items) if (it.typeOf) it.typeOf = re(it.typeOf);
    for (const k of ['fav', 'fb', 'edits', 'dec']) for (const [id, v] of Object.entries(inc[k] || {})) { const i = k === 'fav' || k === 'fb' ? id : re(id); if (!okId(i) || has(c[k], i)) continue; c[k][i] = v; n[k]++; }
    for (const [p, v] of Object.entries(inc.buy || {})) if (okId(p) && v && !has(c.buy, p)) { c.buy[p] = Object.assign({}, v, { itemId: v.itemId ? re(v.itemId) : null }); n.buy++; }
    for (const g of arr(inc.gen)) if (g && okId(g.id) && g.slots && g.styling && !c.gen.some(x => x.sig === g.sig)) {
      const y = JSON.parse(JSON.stringify(g)); for (const k of SLOTS) if (y.slots[k] && y.slots[k].itemId) y.slots[k].itemId = re(y.slots[k].itemId);
      if (y.forItem) y.forItem = re(y.forItem);
      if (c.gen.some(x => x.id === y.id)) y.id = 'V' + String(c.gen.reduce((m, x) => Math.max(m, num(x.id.slice(1)) || 0), 0) + 1).padStart(3, '0');
      c.gen.push(y); n.gen++;
    }
    return { map, n };
  }
  // Bookmarks of the former HTML planner: codes from the first version are translated by the migration table
  function readFavs(text, version, V) {
    const mig = (V.pack || {})['migration-v1'] || {}, codes = [...new Set(String(text).toUpperCase().match(/\b[OTPN]\d{3}\b/g) || [])], ok = [], lost = [];
    for (const k of codes) { const to = version === 1 ? mig[k] : k; if (to && V.look.has(to)) ok.push(to); else lost.push(k); }
    return { ok: [...new Set(ok)], lost };
  }

  // ---------- ZIP ----------
  // Reads single entries by their position, so a large archive never has to fit into memory
  async function unzip(blob) {
    const tail = Math.min(blob.size, 65557), off = blob.size - tail, u = new Uint8Array(await blob.slice(off).arrayBuffer()), dv = new DataView(u.buffer);
    let e = u.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Das ist keine ZIP-Datei.');
    const n = dv.getUint16(e + 10, true), size = dv.getUint32(e + 12, true), start = dv.getUint32(e + 16, true);
    const c = new Uint8Array(await blob.slice(start, start + size).arrayBuffer()), cv = new DataView(c.buffer), files = new Map(), dec = new TextDecoder();
    for (let i = 0, p = 0; i < n; i++) {
      if (p + 46 > c.length || cv.getUint32(p, true) !== 0x02014b50) throw new Error('Die ZIP-Datei ist beschädigt.');
      const nl = cv.getUint16(p + 28, true), xl = cv.getUint16(p + 30, true), kl = cv.getUint16(p + 32, true), name = dec.decode(c.subarray(p + 46, p + 46 + nl));
      if (!name.endsWith('/')) files.set(name, { m: cv.getUint16(p + 10, true), cs: cv.getUint32(p + 20, true), us: cv.getUint32(p + 24, true), at: cv.getUint32(p + 42, true) });
      p += 46 + nl + xl + kl;
    }
    async function bytes(name) {
      const f = files.get(name); if (!f) return null;
      if (f.us > 60 * 1048576) throw new Error('Eine Datei im Archiv ist zu groß: ' + name);
      const h = new DataView(await blob.slice(f.at, f.at + 30).arrayBuffer()), a = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), part = blob.slice(a, a + f.cs);
      if (f.m === 0) return new Uint8Array(await part.arrayBuffer());
      if (f.m !== 8) throw new Error('Unbekannte Packart: ' + name);
      return new Uint8Array(await new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
    return { names: [...files.keys()], size: name => (files.get(name) || {}).us, bytes, text: async name => { const b = await bytes(name); return b && dec.decode(b); } };
  }
  let CRC = null;
  function crc32(u) {
    if (!CRC) { CRC = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; } }
    let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // entries: [name, Uint8Array or string]; stored without compression, photos are compressed already
  function zip(entries) {
    const enc = new TextEncoder(), parts = [], dir = []; let at = 0, dl = 0;
    for (const [name, data] of entries) {
      const n = enc.encode(name), d = typeof data === 'string' ? enc.encode(data) : data, crc = crc32(d), h = new DataView(new ArrayBuffer(30)), k = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
      k.setUint32(0, 0x02014b50, true); k.setUint16(4, 20, true); k.setUint16(6, 20, true); k.setUint16(8, 0x800, true); k.setUint16(14, 0x21, true); k.setUint32(16, crc, true); k.setUint32(20, d.length, true); k.setUint32(24, d.length, true); k.setUint16(28, n.length, true); k.setUint32(42, at, true);
      parts.push(h.buffer, n, d); dir.push(k.buffer, n); at += 30 + n.length + d.length; dl += 46 + n.length;
    }
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, dl, true); e.setUint32(16, at, true);
    return new Blob(parts.concat(dir, [e.buffer]), { type: 'application/zip' });
  }
  async function sha256(u) {
    const s = (typeof crypto !== 'undefined' && crypto.subtle) || null; if (!s) return null;
    return [...new Uint8Array(await s.digest('SHA-256', u))].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const api = { DOCS, ROLES, SLOTS, SCALE, DEC, ADVICE, HOW, FIELDS, DETAIL, CARE, RATE, say, okId, okHex, blank, ensure, log, check, compare, merged, view, kindOf, isBest, nextId, decOf, gone,
    slotIds, state, allBest, noLoops, beltsOf, title, filter, inMode, hidden, active, ranked, SEASONS, seasonOf, usesNo, csv, catOf, toItem, counts, bridge, curated, engineKey, fits, sets, propose, styling, buyValue, prodItem, knownSets,
    groupPhotos, threes, readTable, tableDiff, setField, exportState, mergeState, readFavs, unzip, zip, sha256 };
  if (node) module.exports = api; else root.Closet = api;
})(typeof window !== 'undefined' ? window : globalThis);
