  // ---------- Outfit: photographed wardrobe, looks, shopping (2.27, inserted into app.js at build time) ----------
  // Logic in closet.js (window.Closet). The package lives in the photo store (IndexedDB): ks:paket plus ks:<photo>.
  // ku: own photos, kh: sharper versions from the original archives, kf: cutouts for the figure (kf:index names them), kv: copies for undoing the last import.
  const CL = window.Closet;
  const KS = { pack: null, V: null, keys: new Set(), cut: {} };
  Object.assign(IC, {
    star: '<path d="M12 4l2.4 5 5.6.8-4 3.9.9 5.5L12 16.6l-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>',
    rotate: '<path d="M18.5 12a6.5 6.5 0 1 1-2-4.7M18.5 4v4h-4"/>',
    dice: '<rect x="4.5" y="4.5" width="15" height="15" rx="3"/><path d="M9 9v.1M15 9v.1M12 12v.1M9 15v.1M15 15v.1"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>'
  });
  const kui = ui.ks = { f: { mode: 'top' }, n: 12, fo: null, cf: 'alle', cq: '', side: 'neu', ser: null, imp: null };
  const KS_PAGE = 12;
  const zahl = (n, a, b) => n0(n, 0) + ' ' + (n === 1 ? a : b);
  const say = s => esc(CL.say(s));
  const inkOn = hex => WP.lightness(CL.okHex(hex) ? hex : '#8C877F') > 58 ? '#1B2331' : '#FFFFFF';

  // ----- load, change -----
  async function ksLoad() {
    KS.pack = null; KS.keys = new Set(); KS.cut = {};
    // Outside the view: coming back from the file picker redraws the page, and an input inside it would lose the choice
    if (!$('#ks-pick')) document.body.insertAdjacentHTML('beforeend', '<input type="file" id="ks-pick" class="sr" accept=".zip,.xlsx" data-c="ks.file" tabindex="-1" aria-label="Kleiderschrank-Datei wählen">');
    if (!S) return;
    CL.ensure(S);
    try {
      KS.keys = new Set((await Photos.keys()).filter(k => KS_KEY.test(k)));
      if (KS.keys.has('ks:paket')) KS.pack = JSON.parse(await (await Photos.get('ks:paket')).text());
      if (KS.keys.has('kf:index')) KS.cut = JSON.parse(await (await Photos.get('kf:index')).text());
    } catch (e) { KS.pack = null; }
    ksIndex();
  }
  function ksIndex() {
    KS.V = CL.view(KS.pack, S.closet);
    E.setCurated(idx => { if (S.closet.use) CL.curated(KS.V, idx); });
  }
  // After every change of the user: new index, daily suggestions in step, save
  function ksSync() { ksIndex(); CL.bridge(S, KS.V); save(); }
  const ksReady = () => !!KS.V && (KS.V.items.size > 0);
  const washing = id => { const it = item('ks-' + id); return !!(it && it.laundry); };
  const lookState = o => CL.state(KS.V, o, washing);

  // ----- photos: loaded when they come into view, one address per photo -----
  const ksKey = (id, r) => ['ku:', 'kh:', 'ks:'].map(p => p + id + r).find(k => KS.keys.has(k)) || null;
  const ksName = t => t.type + (t.color ? ', ' + t.color : '');
  function ksImg(id, r, alt) {
    const k = ksKey(id, r);
    return k ? `<img data-ks="${esc(k)}" alt="${esc(alt)}" decoding="async">` : '';
  }
  function ksSwatch(hex, label, note) {
    const c = CL.okHex(hex) ? hex : '#8C877F';
    return `<span class="ks-sw" style="background:${c};color:${inkOn(c)}"><b>${esc(label)}</b>${note ? `<i>${esc(note)}</i>` : ''}</span>`;
  }
  function ksPic(t) { return ksImg(t.id, 'A', ksName(t)) || ksSwatch(t.swatch || CL.toItem(t).hex, t.type, t.color || 'Foto fehlt noch'); }
  function ksArt(it, opts) { const t = KS.V && KS.V.items.get(it.ks); return (t && ksImg(t.id, 'A', ksName(t))) || G.svg(it, opts); }
  let ksIO = null;
  async function ksShow(img) {
    const k = img.dataset.ks;
    let u = Photos.url(k);
    if (!u) {
      try { const b = await Photos.get(k); u = Photos.url(k); if (!u && b) { u = URL.createObjectURL(b); Photos.urls.set(k, u); } } catch (e) { /* storage unavailable */ }
    }
    if (u && img.isConnected) img.setAttribute(img.tagName === 'IMG' ? 'src' : 'href', u);
  }
  // ----- cutouts for the figure: a transparent picture per piece, 100 x 200 like the figure, "o" = worn open -----
  const ksHasCut = () => KS.keys.has('kf:index');
  function ksCut(it, l) {
    const t = it && it.ks && KS.V && KS.V.items.get(it.ks);
    if (!t || t.own || !KS.cut[t.id] || !KS.keys.has('kf:' + t.id)) return null;
    return { key: 'kf:' + t.id + (l.open && KS.keys.has('kf:' + t.id + 'o') ? 'o' : ''), kind: KS.cut[t.id] };
  }
  // ----- photo viewer: full screen, two fingers or double tap to enlarge, swipe to the next one -----
  const ksViewIds = o => o.tops.slice().reverse().concat(o.bottom || []).filter(i => i.ks && ksKey(i.ks, 'A')).map(i => i.ks + 'A');
  const ksThumb = (it, ids) => it && it.ks && ksKey(it.ks, 'A') ? `<button class="fig-pic" data-a="ks.view" data-k="${esc(it.ks)}A" data-ids="${esc(ids.join(','))}" aria-label="Foto von ${esc(capF(it.label))} groß zeigen">${ksImg(it.ks, 'A', '')}</button>` : '';
  const ROLE_L = { A: '', B: 'Marke und Größe', C: 'Pflege und Material' };
  function ksViewer(ids, at) {
    let i = Math.max(0, ids.indexOf(at)), k = 1, x = 0, y = 0, last = 0, moved = false, start = null;
    const d = document.createElement('dialog'); d.className = 'zoom'; d.setAttribute('aria-label', 'Foto in groß');
    d.innerHTML = `<div class="zoom-stage"><img alt="" draggable="false"></div><div class="zoom-top"><p class="zoom-cap" role="status"></p><button class="zoom-btn" data-z="zu" aria-label="Schließen">${ic('x')}</button></div>
      <div class="zoom-bar">${ids.length > 1 ? `<button class="zoom-btn" data-z="-1" aria-label="Voriges Foto">${ic('back')}</button>` : ''}<button class="zoom-btn" data-z="kleiner" aria-label="Verkleinern">−</button><button class="zoom-btn" data-z="groesser" aria-label="Vergrößern">+</button>${ids.length > 1 ? `<button class="zoom-btn flip" data-z="1" aria-label="Nächstes Foto">${ic('back')}</button>` : ''}</div>`;
    const st = d.firstChild, img = st.firstChild, cap = d.querySelector('.zoom-cap'), P = new Map();
    const draw = soft => {
      const w = Math.max(0, (img.offsetWidth * k - st.clientWidth) / 2), h = Math.max(0, (img.offsetHeight * k - st.clientHeight) / 2);
      if (k > 1) { x = Math.max(-w, Math.min(w, x)); y = Math.max(-h, Math.min(h, y)); }
      img.style.transition = soft && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'transform .18s' : 'none'; img.style.transform = `translate(${x}px, ${y}px) scale(${k})`; d.dataset.k = k.toFixed(2);
    };
    const to = (n, cx, cy, soft) => { n = Math.max(1, Math.min(6, n)); const r = st.getBoundingClientRect(), px = cx - r.left - r.width / 2, py = cy - r.top - r.height / 2; x = px - (px - x) * n / k; y = py - (py - y) * n / k; k = n; if (k === 1) x = y = 0; draw(soft); };
    const mid = (n) => { const r = st.getBoundingClientRect(); to(n, r.left + r.width / 2, r.top + r.height / 2, true); };
    const show = async n => {
      i = (n + ids.length) % ids.length; k = 1; x = y = 0; const id = ids[i].slice(0, -1), r = ids[i].slice(-1), t = KS.V.items.get(id), key = ksKey(id, r);
      img.removeAttribute('src'); img.alt = t ? ksName(t) : 'Foto'; if (key) { img.dataset.ks = key; ksShow(img); }
      cap.innerHTML = `<b>${esc(t ? ksName(t) : '')}</b><span>${esc(['Nr. ' + id, t && t.brand, ROLE_L[r], ids.length > 1 ? (i + 1) + ' von ' + ids.length : ''].filter(Boolean).join(', '))}</span>`; draw();
    };
    d.addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (!b) return; const z = b.dataset.z; if (z === 'zu') d.close(); else if (z === 'groesser') mid(k * 1.6); else if (z === 'kleiner') mid(k / 1.6); else show(i + +z); });
    const two = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    st.addEventListener('pointerdown', e => { if (e.button) return; try { st.setPointerCapture(e.pointerId); } catch (x0) { /* pointer already gone */ } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 1) { moved = false; start = { x: e.clientX, y: e.clientY }; } else moved = true; });
    st.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId); if (!p) return;
      if (P.size === 2) { const a = two(); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = two(); x += b.x - a.x; y += b.y - a.y; to(k * b.d / a.d, b.x, b.y); start = null; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) moved = true;
      if (k > 1) { x += dx; y += dy; draw(); } else if (moved && start) { x = ids.length > 1 ? e.clientX - start.x : 0; y = Math.max(0, e.clientY - start.y); draw(); }
    });
    const up = e => {
      if (!P.delete(e.pointerId) || P.size) return;
      if (k === 1 && start && moved && e.type === 'pointerup') { if (Math.abs(x) > 60 && Math.abs(x) > y && ids.length > 1) { show(i + (x < 0 ? 1 : -1)); return; } if (y > 110) { d.close(); return; } }
      if (k === 1) { x = y = 0; draw(true); }
      if (!moved && e.type === 'pointerup') { const now = Date.now(); if (now - last < 320) { last = 0; to(k > 1 ? 1 : 2.5, e.clientX, e.clientY, true); } else last = now; }
    };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    st.addEventListener('wheel', e => { e.preventDefault(); to(k * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); }, { passive: false });
    d.addEventListener('keydown', e => { const m = { ArrowLeft: () => ids.length > 1 && show(i - 1), ArrowRight: () => ids.length > 1 && show(i + 1), '+': () => mid(k * 1.6), '-': () => mid(k / 1.6) }[e.key]; if (m) { e.preventDefault(); e.stopPropagation(); m(); } });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d); d.showModal(); show(i);
  }
  function ksPaint() {
    document.querySelectorAll('image[data-ks]:not([href])').forEach(ksShow);
    if (!ksIO && 'IntersectionObserver' in window) ksIO = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { ksIO.unobserve(x.target); ksShow(x.target); } }), { rootMargin: '400px' });
    document.querySelectorAll('img[data-ks]:not([src])').forEach(i => { const u = Photos.url(i.dataset.ks); if (u) i.src = u; else if (ksIO) ksIO.observe(i); else ksShow(i); });
  }
  async function ksJpeg(blob, max, rot) {
    const b = await createImageBitmap(blob), k = Math.min(1, max / Math.max(b.width, b.height)), w = Math.round(b.width * k), h = Math.round(b.height * k), q = ((rot || 0) % 4 + 4) % 4;
    const c = document.createElement('canvas'); c.width = q % 2 ? h : w; c.height = q % 2 ? w : h;
    const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(q * Math.PI / 2); x.drawImage(b, -w / 2, -h / 2, w, h); b.close();
    return new Promise((res, rej) => c.toBlob(o => o ? res(o) : rej(new Error('Bild nicht lesbar')), 'image/jpeg', 0.84));
  }

  // ----- looks -----
  const ST_TAG = { da: ['olive', 'Heute tragbar'], probe: ['cognac', 'Anprobe'], kauf: ['denim', 'Kaufidee'], weg: ['', 'Teil nicht mehr da'] };
  const stTag = st => `<span class="tag ${ST_TAG[st][0]}">${ST_TAG[st][1]}</span>`;
  const prodName = p => CL.say(p.displayName).replace(new RegExp('^' + p.id + ', '), '');
  function lookPics(o, x, big) {
    const ids = big ? CL.SLOTS.map(k => (x.parts[k] || {}).id).filter(id => id && ksKey(id, 'A')).map(id => id + 'A') : [];
    return CL.SLOTS.filter(k => x.parts[k]).map(k => {
      const p = x.parts[k], t = p.id && KS.V.items.get(p.id), pr = p.prod && KS.V.prod.get(p.prod);
      const no = pr ? 'Kaufidee ' + pr.id : (p.all && p.all.length > 1 ? [p.id, ...p.all.filter(i => i !== p.id)] : [p.id]).join(' oder ');
      const inner = `${pr ? ksSwatch(pr.swatch, pr.kind, prodName(pr).split(', ')[1] || '') : ksPic(t)}<span class="lk-no">${esc(no)}</span>`, cls = 'lk-pic' + (p.gone ? ' gone' : '');
      return big && t && ids.includes(t.id + 'A') ? `<button class="${cls}" data-a="ks.view" data-k="${esc(t.id)}A" data-ids="${esc(ids.join(','))}" aria-label="Foto von ${esc(ksName(t))} groß zeigen">${inner}</button>` : `<span class="${cls}">${inner}</span>`;
    }).join('');
  }
  const partText = p => { if (p.prod) { const pr = KS.V.prod.get(p.prod); return prodName(pr) + ' (Kaufidee)'; } const t = KS.V.items.get(p.id); return ksName(t) + (p.gone ? ' (nicht mehr da)' : ''); };
  const heart = o => `<button class="icon-btn lk-fav" data-a="lk.fav" data-id="${o.id}" aria-pressed="${!!S.closet.fav[o.id]}" aria-label="Look ${o.id} ${S.closet.fav[o.id] ? 'nicht mehr merken' : 'merken'}" title="Merken">${ic('heart')}</button>`;
  const ownShoe = o => KS.V.groups.find(g => g.id === (o.accessories || {}).ownedShoe);
  function lookCard(o) {
    const x = lookState(o), parts = CL.SLOTS.filter(k => x.parts[k]).map(k => partText(x.parts[k])), g = ownShoe(o), v = (S.closet.fb[o.id] || {}).v;
    return `<article class="lk" data-look="${o.id}"><button class="lk-pics n${parts.length}" data-a="lk.open" data-id="${o.id}" aria-label="Look ${o.id} ansehen: ${esc(parts.join(', '))}">${lookPics(o, x)}</button>
      <div class="lk-row">${stTag(x.st)}<span class="lk-meta">${esc(o.occasion)}, ${esc(o.season)}</span><span class="grow"></span>${heart(o)}</div>
      <h3 class="lk-title">${esc(CL.title(KS.V, o))}</h3><p class="lk-parts">${esc(parts.join(', '))}</p>
      <p class="lk-note">${say(o.shirtMode ? o.styling.hemAndLayers : o.styling.summary)}</p>
      <p class="lk-meta">${o.id}${g ? ', dazu ' + esc(g.label) : ''}${v === 1 ? ', gefällt dir' : v === -1 ? ', passt dir nicht' : ''}</p></article>`;
  }
  function lookCounts() {
    const n = {}; CL.MODES.forEach(([k]) => { n[k] = 0; });
    for (const o of KS.V.looks) {
      const h = CL.hidden(KS.V, o);
      for (const [k] of CL.MODES) if (CL.inMode(KS.V, o, k) && (k === 'fav' || !h)) n[k]++;
    }
    return n;
  }
  const MODE_NOTE = {
    top: 'Die Startauswahl der Stilberatung, je acht Looks fürs Büro und für die Freizeit. Deine eigenen Lieblinge stehen in der Merkliste.',
    try_on: 'In jedem Look steckt genau ein Teil, bei dem du noch unsicher bist. Jedes davon testest du mit zwei Looks.',
    additional_owned: 'Looks mit Teilen, die du nachgemeldet hast. Solange Fotos fehlen, steht dort eine Farbfläche.',
    purchase: 'Jeder Look zeigt genau eine Idee aus dem Einkauf. Tragbar wird er erst, wenn du den Kauf bestätigst.',
    generated: 'Von der App errechnet, getrennt von der Stilberatung. Neue Looks startest du an einem Teil im Kleiderschrank mit „Neue Looks rechnen“.'
  };
  function sel(name, k, opts, val) { return `<label class="ks-sel"><span>${esc(name)}</span><select data-c="lk.f" data-k="${k}">${[['', 'Alle']].concat(opts).map(([v, l]) => `<option value="${esc(v)}"${String(val || '') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`; }
  function viewLooks() {
    if (!KS.pack) return ksIntro();
    const V = KS.V, f = kui.f, n = lookCounts(), { list, off } = CL.filter(V, f), act = CL.active(f);
    kui.list = list;
    if (kui.fo == null) kui.fo = window.innerWidth > 960;
    const used = new Set(); V.looks.filter(o => CL.inMode(V, o, f.mode)).forEach(o => CL.SLOTS.forEach(k => CL.slotIds(o.slots[k]).forEach(i => used.add(i))));
    const items = [...V.items.values()].filter(t => used.has(t.id) || t.id === f.item).map(t => [t.id, t.id + ', ' + ksName(t)]);
    const shoes = V.groups.map(g => [g.id, 'Vorhanden: ' + g.label]).concat([...V.prod.values()].filter(p => p.category === 'shoes').map(p => [p.id, 'Tipp: ' + prodName(p)]));
    const belts = [...V.prod.values()].filter(p => p.category === 'belt').map(p => [p.id, prodName(p) + ' (' + CL.say(p.model).split(', ')[1] + ')']).concat([['ohne', 'Ohne Gürtel']]);
    const buys = [...V.prod.values()].filter(p => p.category === 'clothing').map(p => [p.id, prodName(p)]);
    const shown = list.slice(0, kui.n);
    const head = () => f.mode === 'top' && !act;
    const grid = l => `<div class="lk-grid">${l.map(lookCard).join('')}</div>`;
    return `<div class="filters" role="group" aria-label="Auswahl">${CL.MODES.filter(([k]) => n[k] || k === f.mode || k === 'fav').map(([k, l]) => `<button class="chip" data-a="lk.mode" data-v="${k}" aria-pressed="${k === f.mode}">${l} <span class="num" style="opacity:.75">${n[k]}</span></button>`).join('')}</div>
      <div class="ks-bar"><input class="search grow" type="search" data-i="lk.q" value="${esc(f.q || '')}" placeholder="Nummer, Marke oder Teil" aria-label="Looks durchsuchen">
        <button class="btn sm quiet" data-a="lk.fo" aria-expanded="${!!kui.fo}">${ic('filter')}Filter${act ? ' (' + act + ')' : ''}</button></div>
      ${kui.fo ? `<div class="ks-filters">${sel('Anlass', 'occ', [['Büro', 'Büro'], ['Freizeit', 'Freizeit']], f.occ)}${sel('Temperatur', 'sea', [['Kühl', 'Kühl'], ['Übergang', 'Übergang'], ['Warm', 'Warm']], f.sea)}${sel('Teil', 'item', items, f.item)}${sel('Hemd', 'how', Object.entries(CL.HOW), f.how)}${sel('Schuhe', 'shoe', shoes, f.shoe)}${sel('Gürtel', 'belt', belts, f.belt)}${sel('Kaufidee', 'buy', buys, f.buy)}
        <label class="toggle small"><input type="checkbox" data-c="lk.f" data-k="simple"${f.simple ? ' checked' : ''}><span>Ähnliche ausblenden</span></label>
        <label class="toggle small"><input type="checkbox" data-c="lk.f" data-k="best"${f.best ? ' checked' : ''}><span>Nur Bestnoten</span></label>
        ${off || f.all ? `<label class="toggle small"><input type="checkbox" data-c="lk.f" data-k="all"${f.all ? ' checked' : ''}><span>Auch ausgeblendete${off ? ' (' + off + ')' : ''}</span></label>` : ''}</div>` : ''}
      ${MODE_NOTE[f.mode] ? `<p class="small ink2 ks-note">${MODE_NOTE[f.mode]}</p>` : ''}
      <div class="ks-res"><strong aria-live="polite" id="lk-n">${zahl(list.length, 'Look', 'Looks')}</strong>${act ? `<button class="link-btn small" data-a="lk.reset">Filter zurücksetzen</button>` : ''}<span class="grow"></span>
        ${list.length ? `<button class="btn sm quiet" data-a="lk.random">${ic('dice')}Überrasch mich</button><button class="btn sm quiet" data-a="lk.csv">${ic('download')}CSV</button>` : ''}</div>
      ${!list.length ? `<div class="empty">${f.mode === 'fav' && !act ? 'Mit dem Herz an einem Look füllst du deine Merkliste.' : 'Kein Look passt zu dieser Auswahl.'}<div class="row wrap" style="justify-content:center;margin-top:12px">${act ? '<button class="btn sm" data-a="lk.reset">Filter zurücksetzen</button>' : ''}${act && f.mode !== 'alle' ? allHits() : ''}</div></div>`
        : head() ? ['Büro', 'Freizeit'].map(o => { const l = list.filter(x => x.occasion === o); return l.length ? `<h2 class="block-title">${o}</h2>${grid(l)}` : ''; }).join('')
        : grid(shown) + (list.length > shown.length ? `<div class="ks-more"><button class="btn quiet" data-a="lk.more">Weitere ${Math.min(KS_PAGE, list.length - shown.length)} zeigen</button><span class="small muted">${shown.length} von ${n0(list.length, 0)}</span></div>` : '')}
      ${styleFold()}`;
  }
  function allHits() { const n = CL.filter(KS.V, Object.assign({}, kui.f, { mode: 'alle' })).list.length; return n ? `<button class="btn sm quiet" data-a="lk.mode" data-v="alle" data-keep="1">In allen Looks: ${zahl(n, 'Treffer', 'Treffer')}</button>` : ''; }
  // Style and fit notes come from the package, nothing personal is part of the app
  function styleFold() {
    const a = (KS.pack.profil || {}).adviceNotConfirmed; if (!a) return '';
    const no = l => (l || []).join(', '), r = a.fitReferences || {}, L = { shirts: 'Hemden', tShirts: 'T-Shirts', knitwear: 'Strick', overshirts: 'Hemdjacken', jeans: 'Jeans' };
    return `<details class="panel" style="margin-top:22px"><summary style="cursor:pointer;font-weight:620">Stil und Passform</summary><p class="hint small muted" style="margin-top:10px">Vorschläge der Stilberatung. Deine eigene Rückmeldung geht immer vor.</p>
      <dl class="ks-dl">${a.style ? `<dt>Richtung</dt><dd>${say(a.style)}</dd>` : ''}${a.silhouette ? `<dt>Silhouette</dt><dd>${say(no(a.silhouette))}</dd>` : ''}${a.colorsToTest ? `<dt>Farben zum Testen</dt><dd>${say(no(a.colorsToTest))}. ${say(a.colorCaution || '')}</dd>` : ''}
      <dt>Sitzt gut, als Maß für Neues</dt><dd>${Object.entries(r).map(([k, v]) => esc(L[k] || k) + ': Nr. ' + esc(no(v))).join('; ')}</dd>${a.capAdvice ? `<dt>Caps</dt><dd>${say(a.capAdvice)}</dd>` : ''}</dl></details>`;
  }
  const link = (p, l) => `<a class="btn sm quiet" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${ic('ext')}${esc(l || 'Zum Shop')}</a>`;
  // The look on the figure, as soon as one piece has a cutout, the rest is drawn; purchase ideas have none
  function lookFig(o, x) {
    const it = k => { const p = x.parts[k]; return p && p.id ? item('ks-' + p.id) : null; }, top = it('top'), outer = it('outer'), bottom = it('bottom');
    if (!FIG || !top || !bottom || (x.parts.outer && !outer) || ![top, bottom, outer].filter(Boolean).some(i => ksCut(i, {}))) return '';
    return `<div class="fig-stage lk-fig">${FIG.svg({ tops: [top, outer].filter(Boolean), bottom, open: o.shirtMode === 'open_out', acc: [] }, { photo: ksCut, label: 'Look ' + o.id + ' an der Figur' })}</div>`;
  }
  function lookDialog(id) {
    const o = KS.V.look.get(id); if (!o) return;
    const x = lookState(o), y = o.styling, a = o.accessories || {}, g = ownShoe(o), sp = KS.V.prod.get(a.suggestedShoe), belts = CL.beltsOf(KS.V, o), fb = S.closet.fb[id] || {};
    const beltName = b => { const p = KS.V.prod.get(b); return p ? (S.closet.buy[b] ? '' : 'Tipp: ') + prodName(p) + ' (' + CL.say(p.model).split(', ')[1] + ')' : ''; };
    const bl = b => belts[0] === 'ohne' ? 'Ohne Gürtel' : b ? beltName(b) : 'Gürtel siehe Tragetipp';
    const buys = [...new Set(CL.SLOTS.map(k => (x.parts[k] || {}).prod).filter(Boolean))];
    const tip = buys.map(b => KS.V.prod.get(b)).concat(sp && !S.closet.buy[sp.id] ? [sp] : []);
    openDialog(`${dlgHead(CL.title(KS.V, o))}<div class="lk-row">${stTag(x.st)}<span class="lk-meta">${o.id}, ${esc(o.occasion)}, ${esc(o.season)}</span><span class="grow"></span>${heart(o)}</div>
      ${x.st === 'kauf' ? '<p class="note info" style="margin:10px 0">Für diesen Look fehlt dir noch ein Teil. Ohne Einkauf ist er nicht tragbar.</p>' : x.st === 'weg' ? '<p class="note" style="margin:10px 0">Ein Teil davon hast du weggegeben oder vorgemerkt. Der Look bleibt als Erinnerung stehen.</p>' : ''}
      <div class="lk-both">${lookFig(o, x)}<div class="lk-pics big n${Object.keys(x.parts).length}">${lookPics(o, x, true)}</div></div>
      <ul class="lk-list">${CL.SLOTS.filter(k => x.parts[k]).map(k => { const p = x.parts[k]; return `<li><span>${esc(partText(p))}${p.all && p.all.length > 1 ? `<span class="muted small"> (Nr. ${esc(p.all.join(' oder '))}, beide passen)</span>` : ''}</span>${p.id ? `<button class="btn sm quiet" data-a="ks.item" data-id="${p.id}" data-back="${id}">Teil ansehen</button>` : link(KS.V.prod.get(p.prod))}</li>`; }).join('')}</ul>
      <dl class="ks-dl"><dt>Wirkung</dt><dd>${say(y.summary)}</dd><dt>Kragen und Ärmel</dt><dd>${say(y.collarAndSleeves)}</dd><dt>Saum und Lagen</dt><dd>${say(y.hemAndLayers)}</dd><dt>Gürtel</dt><dd>${say(y.belt)}</dd><dt>Cap</dt><dd>${say(y.cap)}</dd></dl>
      <div class="ks-shoes">${g ? `<div><b>Deine Schuhe</b><span>${esc(g.label)}</span><span class="muted small">${esc(bl(a.beltForOwned))}</span></div>` : ''}${sp ? `<div><b>${S.closet.buy[sp.id] ? 'Alternative, gekauft' : 'Alternative, Kaufidee'}</b><span>${esc(prodName(sp))}</span><span class="muted small">${esc(bl(a.beltForSuggested))}</span></div>` : ''}</div>
      ${tip.length ? `<div class="row wrap" style="margin-top:10px">${tip.map(p => link(p, prodName(p))).join('')}</div>` : ''}
      ${o.group === 'generated' ? `<p class="small muted" style="margin-top:10px">Von der App am ${esc(E.fmtDate(o.at))} für Nr. ${esc(o.forItem)} errechnet, nicht Teil der Stilberatung.</p>` : ''}
      <label class="field" style="margin-top:14px"><span>Deine Notiz zum Look</span><textarea data-c="lk.note" data-id="${id}" placeholder="Zum Beispiel: Ärmel zu lang unter dem Sakko">${esc(fb.note || '')}</textarea></label>
      <div class="sheet-foot"><span class="left row"><button class="icon-btn" data-a="lk.fb" data-id="${id}" data-v="1" aria-pressed="${fb.v === 1}" aria-label="Gefällt mir" title="Gefällt mir">${ic('up')}</button><button class="icon-btn" data-a="lk.fb" data-id="${id}" data-v="-1" aria-pressed="${fb.v === -1}" aria-label="Passt nicht, ausblenden" title="Passt nicht">${ic('down')}</button></span>
        ${o.group === 'generated' ? `<button class="btn ghost" data-a="lk.del" data-id="${id}">Entfernen</button>` : ''}<button class="btn quiet" data-a="lk.random">Anderer Look</button>${(x.st === 'da' || x.st === 'probe') && !wornOn(E.today()) ? `<button class="btn olive" data-a="lk.wear" data-id="${id}">${ic('check')}Heute getragen</button>` : ''}</div>`);
  }
  function ksIntro() {
    const own = S.closet.items.length;
    return `<div class="panel"><h2 class="sec-title">Dein fotografierter Kleiderschrank</h2>
      <p class="how-text" style="margin-top:8px">Lies das ZIP mit deinen Teilen, Fotos und Looks ein, zum Beispiel „Kleiderschrank-Claude-Code.zip“. Es muss nicht entpackt werden. Du siehst erst eine Vorschau, und nichts davon verlässt dieses Gerät.</p>
      <div class="row wrap" style="margin-top:14px"><button class="btn" data-a="ks.pick">${ic('upload')}Datei wählen</button>${own ? '' : `<button class="btn quiet" data-a="ks.new">${ic('plus')}Teil ohne Datei anlegen</button>`}</div></div>`;
  }
  // Which list the daily suggestions use; nothing is deleted either way
  function ksUseNote() {
    if (!KS.pack) return '';
    if (S.closet.use) return `<p class="small ink2" style="margin-bottom:12px">Gerechnet mit deinem fotografierten Kleiderschrank, Looks der Stilberatung zuerst. <a href="#/outfit/looks">Alle Looks ansehen</a></p>`;
    return `<div class="note info" style="margin-bottom:14px">${ic('info')}<div class="grow"><p>Diese Vorschläge rechnen noch mit deiner bisherigen Kleiderliste. Du kannst sie auf den fotografierten Kleiderschrank umstellen und jederzeit zurück.</p><div class="row wrap" style="margin-top:8px"><button class="btn sm" data-a="ks.use" data-v="1">Umstellen</button><a class="btn sm quiet" href="#/outfit/looks">Looks ansehen</a></div></div></div>`;
  }

  // Daily suggestion as a collage of his photos: clothes large, everything without a photo of the wardrobe below (2.28)
  function photoBoard(o, d) {
    const last = o.tops.length - 1, tops = o.tops.map((it, i) => ({ it, slot: 't' + i })).reverse(), main = tops.concat(o.bottom ? [{ it: o.bottom, slot: 'bottom' }] : []);
    const swap = (it, slot) => `<button class="pb-swap" data-a="o.swap" data-d="${d}" data-k="${slot}" aria-label="${esc(capF(it.label))} tauschen" title="Nur dieses Teil tauschen">${ic('refresh')}</button>`;
    const cell = ({ it, slot }) => {
      const t = it.ks && KS.V.items.get(it.ks), n = figNote(o, slot, it), u = !t && Photos.url(it.id);
      return `<div class="pb-cell" data-slot="${slot}"><button class="pb-pic" ${t && ksKey(t.id, 'A') ? `data-a="ks.view" data-k="${esc(t.id)}A" data-ids="${esc(ksViewIds(o).join(','))}" aria-label="Foto von ${esc(capF(it.label))} groß zeigen"` : `data-a="o.choose" data-d="${d}" data-k="${slot}" aria-label="Andere Teile statt ${esc(capF(it.label))} ansehen"`}>${t ? ksPic(t) : u ? `<img src="${u}" alt="${esc(capF(it.label))}">` : ksSwatch(it.hex, capF(it.label))}</button>${swap(it, slot)}<button class="pb-cap" data-a="o.choose" data-d="${d}" data-k="${slot}" title="Anderes Teil wählen"><b>${esc(capF(it.label))}</b><span>${esc([brandOf(it), it.ks ? 'Nr. ' + it.ks : '', n].filter(Boolean).join(', '))}</span></button></div>`;
    };
    const rest = [[o.outer, 'outer'], [o.shoes, 'shoes'], ...(o.acc || []).map(a => [a, null])].filter(x => x[0]);
    const extra = rest.map(([it, slot]) => `<li><span class="pb-ic">${art(it)}</span><span class="pb-name">${esc(capF(it.label))}</span>${slot ? swap(it, slot) : ''}</li>`).concat(o.outerHint ? [`<li><span class="pb-name">${esc(o.outerHint)}</span></li>`] : []).join('');
    return `<div class="pb n${main.length}">${main.map(cell).join('')}</div>${extra ? `<ul class="pb-extra" aria-label="Dazu">${extra}</ul>` : ''}`;
  }

  // ----- wardrobe -----
  const grp = t => { const d = CL.decOf(KS.V, t.id); if (d) return d; const a = (t.advice || {}).decision; return a ? { B: 'behalten', T: 'anprobieren', R: 'aussortieren' }[a] : t.own ? 'neu' : 'gemeldet'; };
  const CGROUPS = [['alle', 'Alle'], ['behalten', 'Behalten'], ['anprobieren', 'Anprobieren'], ['aussortieren', 'Aussortieren'], ['gemeldet', 'Nachgemeldet'], ['neu', 'Neu erfasst'], ['best', 'Bestnoten'], ['zubehoer', 'Caps, Schuhe, Gürtel'], ['abgegeben', 'Abgegeben']];
  const inGrp = (t, k) => k === 'alle' ? grp(t) !== 'abgegeben' : k === 'neu' ? !!t.own : k === 'best' ? CL.isBest(t) : k === 'zubehoer' ? CL.kindOf(t) !== 'clothing' : grp(t) === k;
  const CNOTE = { aussortieren: 'Das ist ein Vorschlag, mehr nicht. Weggegeben ist ein Teil erst, wenn du es selbst bestätigst.', anprobieren: 'Zu jedem Teil gehören zwei Looks. Behalte es, wenn du dich darin frei bewegst und es freiwillig wieder anziehen würdest.' };
  function decTag(t) {
    const d = CL.decOf(KS.V, t.id), a = (t.advice || {}).decision;
    if (d) return `<span class="tag ${d === 'behalten' ? 'olive' : d === 'anprobieren' ? 'cognac' : ''}">${CL.DEC[d]}</span>`;
    return a === 'T' ? '<span class="tag cognac">Anprobieren</span>' : a === 'R' ? '<span class="tag rust">Aussortieren?</span>' : t.origin === 'reported_type' ? '<span class="tag">Typ</span>' : '';
  }
  function viewCloset() {
    const sides = ksReady() ? `<div class="row wrap" style="margin-bottom:14px">${seg('Kleiderschrank', [['neu', 'Fotografiert'], ['alt', 'Bisherige Liste']], kui.side, { a: 'ks.side' })}</div>` : '';
    if (!ksReady()) return ksIntro() + `<div style="height:22px"></div>` + viewWardrobe();
    if (kui.side === 'alt') return sides + (S.closet.use ? '<p class="small ink2 ks-note">Kleidung aus dieser Liste ruht, solange die Tagesvorschläge mit dem fotografierten Kleiderschrank rechnen. Schuhe, Mäntel und Accessoires zählen weiter mit.</p>' : '') + viewWardrobe();
    const V = KS.V, all = [...V.items.values()], q = kui.cq.trim().toLowerCase(), st = CL.stock(V);
    let list = all.filter(t => inGrp(t, kui.cf));
    if (q) list = list.filter(t => /^\d+$/.test(q) ? +t.id === +q : [t.id, t.type, t.brand, t.color, (t.rating || {}).comment, ...Object.values(t.details || {})].join(' ').toLowerCase().includes(q));
    const n = k => all.filter(t => inGrp(t, k)).length;
    return `${sides}<div class="row wrap" style="margin-bottom:12px"><button class="btn sm" data-a="ks.new">${ic('plus')}Teil hinzufügen</button><button class="btn sm quiet" data-a="ks.series">${ic('camera')}Fotoreihe</button><button class="btn sm quiet" data-a="ks.data">${ic('settings')}Import und Export</button></div>
      <div class="ks-bar"><input class="search grow" type="search" data-i="ks.q" value="${esc(kui.cq)}" placeholder="Nummer, Farbe, Marke, Notiz" aria-label="Kleiderschrank durchsuchen"></div>
      <div class="filters">${CGROUPS.map(([k, l]) => { const c = n(k); return c || k === kui.cf ? `<button class="chip" data-a="ks.cf" data-v="${k}" aria-pressed="${k === kui.cf}">${l} <span class="num" style="opacity:.75">${c}</span></button>` : ''; }).join('')}</div>
      <p class="small muted ks-note">${zahl(st.single, 'einzelnes Teil', 'einzelne Teile')}${st.openTypes ? ', dazu ' + zahl(st.openTypes, 'Hemdentyp', 'Hemdentypen') + ' ohne Stückzahl' : ''}. ${CNOTE[kui.cf] || ''}</p>
      ${list.length ? `<div class="wgrid">${list.map(t => `<button class="wcard" data-a="ks.item" data-id="${t.id}"><div class="g-art ks-art">${ksPic(t)}</div><div class="wcard-name">${esc(ksName(t))}</div><div class="wcard-sub">${esc([t.brand || 'Marke offen', 'Nr. ' + t.id].join(', '))}</div><div class="wcard-tags">${decTag(t)}${CL.isBest(t) ? '<span class="tag olive">Bestnote</span>' : ''}</div></button>`).join('')}</div>` : '<div class="empty">Keine Teile in dieser Auswahl.</div>'}`;
  }
  const CARE_L = { wash: 'Waschen', dry: 'Trocknen', iron: 'Bügeln', bleach: 'Bleichen', dryClean: 'Chemische Reinigung', notes: 'Hinweise' };
  const DET_L = { fabric: 'Material', shape: 'Merkmale', pattern: 'Muster', style: 'Stil', season: 'Saison', notes: 'Hinweis' };
  const RATE_L = { fit: 'Passform', quality: 'Qualität', enjoyment: 'Trage ich' };
  const unsure = c => !c || CARE_KEYS.some(k => !c[k] || /prüfen/i.test(c[k])) || /prüfen|unscharf|verdeckt|abgerieben|nicht lesbar/i.test(c.notes || '');
  const CARE_KEYS = ['wash', 'dry', 'iron', 'bleach', 'dryClean'];
  function ksItem(id, back) {
    const V = KS.V, t = V.items.get(id); if (!t) return;
    kui.back = back || null;
    const cl = CL.kindOf(t) === 'clothing', d = CL.decOf(V, id), adv = t.advice || {}, r = t.rating || {}, o0 = (t.orig || {}).rating, care = t.care || {}, det = t.details || {};
    const looks = V.looks.filter(o => CL.usesNo(o, id)), n = looks.filter(o => !CL.hidden(V, o)).length, tests = looks.filter(o => o.tryOnItemId === id);
    const kids = [...V.items.values()].filter(x => x.typeOf === id);
    const roles = [['A', cl ? 'Ganzes Teil' : 'Schräg von vorne'], ['B', cl ? 'Marke und Größe' : 'Von der Seite'], ['C', 'Pflege und Material']].filter(([k]) => k !== 'C' || cl || ksKey(id, 'C'));
    const opt = (k, v) => `<option value="${esc(v)}"${(r[k] || '') === v ? ' selected' : ''}>${esc(v || 'Offen')}</option>`;
    const changed = o0 && ['fit', 'quality', 'enjoyment', 'comment'].filter(k => (o0[k] || '') !== (r[k] || ''));
    openDialog(`${dlgHead(ksName(t))}${back ? `<button class="btn sm quiet" data-a="lk.open" data-id="${esc(back)}" style="margin-bottom:12px">${ic('back')}Zurück zum Look ${esc(back)}</button>` : ''}
      <div class="lk-row">${decTag(t) || (adv.decision === 'B' ? '<span class="tag olive">Behalten</span>' : '')}${CL.isBest(t) ? '<span class="tag olive">Bestnote</span>' : ''}<span class="lk-meta">Nr. ${esc(id)}, ${esc(t.brand || 'Marke offen')}, ${t.size ? 'Größe ' + esc(t.size) : 'Größe offen'}</span></div>
      <div class="ks-photos${roles.length < 3 ? ' two' : ''}">${roles.map(([k, l]) => { const im = ksImg(id, k, ksName(t) + ': ' + l); return `<figure>${im ? `<button data-a="ks.view" data-k="${esc(id + k)}" data-ids="${esc(roles.filter(([q]) => ksKey(id, q)).map(([q]) => id + q).join(','))}" aria-label="${l} groß zeigen">${im}</button>` : k === 'A' ? ksPic(t) : '<span class="ks-miss">Foto fehlt</span>'}<figcaption>${l}</figcaption></figure>`; }).join('')}</div>
      ${t.origin === 'reported_type' ? `<p class="note info" style="margin:12px 0">Das ist ein Hemdentyp, die Anzahl ist offen.${kids.length ? ' Einzeln erfasst: Nr. ' + esc(kids.map(x => x.id).join(', ')) + '.' : ''} Einzelne Hemden legst du als neues Teil an und ordnest sie diesem Typ zu.</p>` : ''}${t.typeOf ? `<p class="small muted">Gehört zum Typ Nr. ${esc(t.typeOf)}.</p>` : ''}
      ${adv.reason ? `<div class="panel-quiet" style="margin-top:12px"><b>${CL.ADVICE[adv.decision] || 'Einschätzung'}</b><p class="small" style="margin-top:4px">${say(adv.reason)}</p></div>` : ''}
      ${tests.length ? `<h3 class="block-title">Deine ${tests.length === 2 ? 'zwei' : tests.length} Anproben</h3>${tests.map(o => `<button class="ks-test" data-a="lk.open" data-id="${o.id}"><span class="lk-pics n${Object.keys(lookState(o).parts).length}">${lookPics(o, lookState(o))}</span><span><b>${o.id}, ${esc(o.occasion)}</b><span class="small">${say(o.styling.summary)}</span></span></button>`).join('')}` : ''}
      <h3 class="block-title">Deine Entscheidung</h3><div class="chips">${Object.entries(CL.DEC).map(([k, l]) => `<button class="chip" data-a="ks.dec" data-id="${id}" data-v="${k}" aria-pressed="${d === k}">${l}</button>`).join('')}</div>
      <p class="small muted" style="margin-top:6px">${d ? 'Entschieden am ' + esc(E.fmtDate(E.iso(new Date(S.closet.dec[id].at)))) + '. Noch einmal antippen nimmt es zurück.' : adv.decision ? 'Noch nichts entschieden, oben steht nur die Empfehlung.' : 'Noch nichts entschieden.'}</p>
      <h3 class="block-title">Deine Bewertung</h3><div class="ks-rate">${['fit', 'quality', 'enjoyment'].map(k => `<label class="ks-sel"><span>${RATE_L[k]}</span><select data-c="ks.rate" data-id="${id}" data-k="${k}">${opt(k, '')}${[...new Set(CL.SCALE[k].concat(r[k] || []))].map(v => opt(k, v)).join('')}</select></label>`).join('')}</div>
      <label class="field" style="margin-top:10px"><span>Dein Kommentar</span><textarea data-c="ks.rate" data-id="${id}" data-k="comment">${esc(r.comment || '')}</textarea></label>
      ${changed && changed.length ? `<p class="small muted" style="margin-top:6px">Ursprünglich: ${esc(changed.map(k => o0[k] || (k === 'comment' ? 'kein Kommentar' : 'offen')).join(', '))}. <button class="link-btn" data-a="ks.rate0" data-id="${id}">Wiederherstellen</button></p>` : ''}
      ${adv.wear ? `<h3 class="block-title">So trägst du es</h3><p class="small">${say(adv.wear)}</p>` : ''}
      ${cl ? `<h3 class="block-title">Pflege</h3><dl class="ks-dl">${Object.entries(CARE_L).filter(([k]) => k !== 'notes' || care.notes).map(([k, l]) => `<dt>${l}</dt><dd class="pre">${care[k] ? say(care[k]) : '<span class="muted">Offen</span>'}</dd>`).join('')}</dl>${unsure(t.care) ? `<p class="small muted">Nicht alles ist sicher lesbar.${ksKey(id, 'C') ? ' Schau vor dem Waschen aufs Etikett.' : ' Ein Foto vom Etikett fehlt.'}</p>${ksKey(id, 'C') ? `<button class="btn sm quiet" data-a="ks.view" data-k="${esc(id)}C" data-ids="${esc(id)}C">Etikett ansehen</button>` : ''}` : ''}` : ''}
      <h3 class="block-title">Details</h3><dl class="ks-dl">${Object.entries(DET_L).map(([k, l]) => det[k] ? `<dt>${l}</dt><dd>${say(det[k])}</dd>` : k === 'fabric' && cl ? `<dt>${l}</dt><dd class="muted">Offen</dd>` : '').join('')}</dl>
      <div class="sheet-foot">${t.own ? `<button class="btn danger left" data-a="ks.del" data-id="${id}">${ic('trash')}Löschen</button>` : ''}<button class="btn quiet" data-a="ks.edit" data-id="${id}">${ic('edit')}Bearbeiten</button>
        ${cl && KS.pack ? `<button class="btn quiet" data-a="ks.propose" data-id="${id}"${CL.fits(V, t) ? '' : ' disabled title="Erst behalten und passend bewerten"'}>${ic('refresh')}Neue Looks rechnen</button>` : ''}${n ? `<button class="btn" data-a="ks.looks" data-id="${id}">${zahl(n, 'Look', 'Looks')} ansehen</button>` : ''}</div>`);
  }
  const KINDS = [['clothing', 'Kleidung'], ['cap', 'Cap oder Mütze'], ['shoes', 'Schuhe'], ['belt', 'Gürtel']];
  function ksForm(id, preset) {
    const V = KS.V, t = id ? V.items.get(id) : Object.assign({ id: null, kind: 'clothing', type: '' }, preset || {}), det = t.details || {}, care = t.care || {}, r = t.rating || {}, kind = CL.kindOf(t);
    kui.form = { id: id || null, photos: {}, buy: (preset || {}).buy || null, back: kui.back };
    const types = [...V.items.values()].filter(x => x.origin === 'reported_type');
    const inp = (n, l, v, ph, full) => `<label class="field${full ? ' full' : ''}"><span>${l}</span><input name="${n}" value="${esc(v || '')}" placeholder="${esc(ph || '')}"></label>`;
    const rs = k => `<label class="field"><span>${RATE_L[k]}</span><select name="r.${k}">${['', ...new Set(CL.SCALE[k].concat(r[k] || []))].map(v => `<option value="${esc(v)}"${(r[k] || '') === v ? ' selected' : ''}>${esc(v || 'Offen')}</option>`).join('')}</select></label>`;
    openDialog(`${dlgHead(id ? 'Nr. ' + id + ' bearbeiten' : 'Neues Teil, Nr. ' + CL.nextId(V))}
      <form class="form-grid" id="ks-form" onsubmit="return false">
        <div class="full ks-photos">${CL.ROLES.map((k, i) => `<figure><label class="ks-up"><span id="ks-up-${k}">${(id && ksImg(id, k, 'Aktuelles Foto')) || `<span class="ks-miss">${ic('camera')}Foto wählen</span>`}</span><input type="file" accept="image/*" class="sr" data-c="ks.photo" data-k="${k}"></label><figcaption>${['Ganzes Teil', 'Marke und Größe', 'Pflege'][i]}</figcaption></figure>`).join('')}</div>
        <p class="hint full">Alle Fotos sind freiwillig. Bei einer Cap reichen eine Ansicht schräg von vorne und eine von der Seite.</p>
        ${inp('type', 'Was ist es?', t.type, 'z. B. Strickpullover oder Cap')}
        ${id && !t.own ? '' : `<label class="field"><span>Art</span><select name="kind">${KINDS.map(([v, l]) => `<option value="${v}"${v === kind ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`}
        ${inp('color', 'Farbe', t.color, 'z. B. Marineblau')}${inp('brand', 'Marke', t.brand)}${inp('size', 'Größe', t.size)}
        ${types.length && (!id || t.own) ? `<label class="field"><span>Einzelstück vom Typ</span><select name="typeOf"><option value="">Keiner</option>${types.map(x => `<option value="${x.id}"${t.typeOf === x.id ? ' selected' : ''}>${esc(x.id + ', ' + ksName(x))}</option>`).join('')}</select></label>` : ''}
        ${inp('d.fabric', 'Material', det.fabric, 'laut Etikett')}${inp('d.pattern', 'Muster', det.pattern, 'z. B. Uni, Karo, Streifen')}${inp('d.shape', 'Merkmale und Schnitt', det.shape, 'z. B. Regular Fit, Rundhals', true)}
        <label class="toggle full"><input type="checkbox" name="noBelt"${CL.noLoops(t) ? ' checked' : ''}><span>Hose mit elastischem Bund oder ohne Gürtelschlaufen</span></label>
        ${rs('fit')}${rs('quality')}${rs('enjoyment')}
        <label class="field full"><span>Kommentar</span><textarea name="r.comment">${esc(r.comment || '')}</textarea></label>
        ${CARE_KEYS.map(k => inp('c.' + k, CARE_L[k], care[k])).join('')}${inp('c.notes', 'Pflegehinweise', care.notes, '', true)}
      </form><div class="sheet-foot"><button class="btn quiet" data-a="${id ? 'ks.item' : 'dlg.close'}" data-id="${id || ''}">Abbrechen</button><button class="btn" data-a="ks.save">Speichern</button></div>`);
  }
  async function ksSave() {
    const c = S.closet, F = new FormData($('#ks-form')), v = k => String(F.get(k) || '').trim() || null, fm = kui.form;
    const val = { type: v('type'), brand: v('brand'), color: v('color'), size: v('size'), details: {}, care: {}, rating: {} };
    if (!val.type) { toast('Trag bitte ein, was es ist.'); return; }
    ['fabric', 'pattern', 'shape'].forEach(k => { val.details[k] = v('d.' + k); });
    CARE_KEYS.concat('notes').forEach(k => { val.care[k] = v('c.' + k); });
    ['fit', 'quality', 'enjoyment', 'comment'].forEach(k => { val.rating[k] = v('r.' + k); });
    const any = o => Object.values(o).some(Boolean), noBelt = F.get('noBelt') === 'on';
    let id = fm.id, t = id && KS.V.items.get(id);
    // Photos first: if they cannot be stored, nothing else changes
    const nid = id || CL.nextId(KS.V), ph = Object.entries(fm.photos);
    if (ph.length) { try { await Photos.batch(ph.map(([k, b]) => ['ku:' + nid + k, b])); ph.forEach(([k]) => KS.keys.add('ku:' + nid + k)); } catch (e) { toast('Die Fotos ließen sich nicht speichern.'); return; } }
    if (!id || t.own) {
      let it = id && c.items.find(i => i.id === id);
      if (!it) { it = { id: nid, uid: uid('t'), origin: 'own', added: E.today(), advice: null }; c.items.push(it); CL.log(c, 'angelegt', nid); }
      Object.assign(it, val, { kind: F.get('kind') || 'clothing', details: Object.assign({}, it.details, val.details), care: any(val.care) ? val.care : null, rating: any(val.rating) ? val.rating : null, typeOf: v('typeOf'), noBelt });
      if (fm.buy) { c.buy[fm.buy] = { at: E.today(), itemId: nid }; CL.log(c, 'gekauft', fm.buy, null, nid); }
    } else {
      // Package items keep their original values; only the differences are stored
      const e = {}, o = t.orig, old = c.edits[id] || {};
      CL.FIELDS.forEach(k => { if ((o[k] || null) !== val[k]) e[k] = val[k]; });
      for (const g of ['details', 'care', 'rating']) { const x = {}; for (const k of Object.keys(val[g])) { const a = (o[g] || {})[k] || null; if (a !== val[g][k]) x[k] = val[g][k]; } if (Object.keys(x).length) e[g] = x; }
      if (noBelt !== CL.noLoops(o)) e.noBelt = noBelt;
      if (old.wear) e.wear = old.wear;
      if (Object.keys(e).length) c.edits[id] = e; else delete c.edits[id];
      CL.log(c, 'bearbeitet', id);
    }
    ksSync(); render(); ksItem(nid, fm.back); toast(id ? 'Gespeichert' : 'Nr. ' + nid + ' angelegt');
  }
  function ksRate(id, k, v) {
    const t = KS.V.items.get(id), c = S.closet; v = String(v || '').trim() || null;
    const own = c.items.find(i => i.id === id), from = (t.rating || {})[k] || null;
    if (from === v) return;
    if (own) { own.rating = Object.assign({ fit: null, quality: null, enjoyment: null, comment: null }, own.rating || {}, { [k]: v }); if (!Object.values(own.rating).some(Boolean)) own.rating = null; }
    else {
      const e = c.edits[id] = c.edits[id] || {}; e.rating = Object.assign({}, e.rating || {});
      if ((((t.orig || {}).rating || {})[k] || null) === v) delete e.rating[k]; else e.rating[k] = v;
      if (!Object.keys(e.rating).length) delete e.rating;
      if (!Object.keys(e).length) delete c.edits[id];
    }
    CL.log(c, 'bewertung.' + k, id, from, v); ksSync(); render();
  }

  // ----- shopping -----
  const priceNum = s => { const m = String(s || '').replace(/\./g, '').match(/\d+(,\d+)?/); return m ? parseFloat(m[0].replace(',', '.')) : null; };
  function viewBuy() {
    if (!KS.pack) return ksIntro();
    const V = KS.V, u = (KS.pack.profil || {}).userReported || {}, fw = u.footwear || {}, c = S.closet, P = [...V.prod.values()];
    const card = p => {
      const b = c.buy[p.id], it = b && b.itemId && V.items.get(b.itemId), n = p.category === 'clothing' ? V.looks.filter(o => o.group === 'purchase' && CL.usesNo(o, p.id)).length : V.looks.filter(o => p.category === 'shoes' ? (o.accessories || {}).suggestedShoe === p.id : CL.beltsOf(V, o).includes(p.id)).length;
      const val = p.category === 'clothing' && !b ? buyVal(p.id) : null, over = p.category === 'shoes' && fw.maxPricePerPairEUR && priceNum(p.priceLabel) > fw.maxPricePerPairEUR;
      return `<article class="ks-buy" data-prod="${p.id}"><div class="lk-row"><span class="tag ${b ? 'olive' : 'denim'}">${b ? 'Gekauft' : 'Kaufidee'}</span>${p.priority ? `<span class="lk-meta">${esc(p.priority)}</span>` : ''}<span class="grow"></span>${CL.okHex(p.swatch) ? `<span class="ks-dot" style="background:${p.swatch}" aria-hidden="true"></span>` : ''}</div>
        <h3 class="lk-title">${esc(prodName(p))}</h3><p class="small ink2">${say(p.model)}</p>
        <p class="ks-price">${esc(p.priceLabel)} ${/^\d{4}-\d\d-\d\d$/.test(p.priceDate || '') ? `<span class="small muted">am ${esc(E.fmtShort(p.priceDate))}</span>` : ''}</p>${over ? '<p class="small"><span class="tag rust">Über deiner Preisgrenze</span></p>' : ''}
        <p class="small">${say(p.description)}</p><p class="small">${say(p.wear)}</p><p class="small"><b>Anprobe:</b> ${say(p.fit)}</p>
        ${val ? `<p class="small muted" data-val="${p.id}">Errechnet: ${zahl(val.total, 'neue Kombination', 'neue Kombinationen')} mit deinem Schrank, davon ${val.office} fürs Büro und ${val.free} für die Freizeit geeignet. Dazu ${zahl(n, 'gespeichertes Beispiel', 'gespeicherte Beispiele')}.</p>` : p.category === 'clothing' && !b ? `<p class="small muted">Rechne neue Kombinationen …</p>` : ''}
        ${b ? `<p class="small">Gekauft am ${esc(E.fmtDate(b.at))}${it ? ', im Schrank als Nr. ' + esc(it.id) : ''}.</p>` : ''}
        <div class="row wrap ks-act">${b ? `${it ? `<button class="btn sm quiet" data-a="ks.item" data-id="${it.id}">Teil ansehen</button>` : ''}<button class="btn sm ghost" data-a="buy.undo" data-id="${p.id}">Kauf zurücknehmen</button>` : `${link(p)}<button class="btn sm quiet" data-a="buy.open" data-id="${p.id}">Habe ich gekauft</button>`}${n ? `<button class="btn sm quiet" data-a="buy.looks" data-id="${p.id}">${zahl(n, 'Look', 'Looks')}</button>` : ''}</div></article>`;
    };
    const sec = (t, k, note) => `<h2 class="block-title">${t}</h2>${note || ''}<div class="lk-grid">${P.filter(p => p.category === k).map(card).join('')}</div>`;
    return `<p class="small ink2 ks-note">Preise sind Momentaufnahmen aus der Beratung. Ob es deine Größe noch gibt und was sie heute kostet, steht im Shop.${(u.avoid || []).length ? ' Nicht dabei, weil du es nicht magst: ' + esc(u.avoid.join(', ')) + '.' : ''}</p>
      ${sec('Kleidung', 'clothing')}
      ${sec('Schuhe', 'shoes', `${V.groups.length ? `<div class="panel-quiet" style="margin-bottom:12px"><b>Schon in deinem Schrank</b><ul class="ks-own">${V.groups.map(g => `<li>${esc(g.label)}${g.pairs > 1 ? ', ' + g.pairs + ' Paare' : ''}<span class="muted small"> ${say(g.note || '')}</span></li>`).join('')}</ul></div>` : ''}<p class="small ink2 ks-note">${fw.sizeEU ? 'Du trägst EU ' + esc(fw.sizeEU) + '. ' : ''}${fw.maxPricePerPairEUR ? 'Deine Grenze: ' + esc(fw.maxPricePerPairEUR) + ' € pro Paar. ' : ''}Die Größe war nicht bei allen Modellen als lieferbar geprüft.</p>`)}
      ${sec('Gürtel', 'belt')}`;
  }
  // Counting combinations takes a moment; done once per state and after the page is on screen
  function buyVal(id) {
    const k = 'kv|' + ver;
    if (ui.memo[k]) return ui.memo[k][id];
    if (!kui.calc) { kui.calc = true; setTimeout(() => { kui.calc = false; if (!KS.pack) return; const r = {}; for (const p of KS.V.prod.values()) if (p.category === 'clothing') r[p.id] = CL.buyValue(KS.V, p.id); ui.memo['kv|' + ver] = r; if (route().sub === 'einkauf' && !$('#dlg').open) render(); }, 30); }
    return null;
  }
  function buyDialog(id) {
    const p = KS.V.prod.get(id), kind = p.category === 'clothing' ? 'clothing' : p.category, own = [...KS.V.items.values()].filter(t => CL.kindOf(t) === kind && !CL.gone(KS.V, t.id) && !Object.values(S.closet.buy).some(b => b && b.itemId === t.id));
    openDialog(`${dlgHead(prodName(p) + ' gekauft?')}<p class="how-text">Danach gilt das Teil als vorhanden, und passende Looks werden tragbar.</p>
      <div class="stack" style="margin-top:14px"><button class="btn block" data-a="buy.new" data-id="${id}">${ic('plus')}Als neues Teil anlegen</button>
      ${own.length ? `<label class="field"><span>Oder mit einem vorhandenen Teil verknüpfen</span><select id="buy-sel"><option value="">Teil wählen</option>${own.map(t => `<option value="${t.id}">${esc(t.id + ', ' + ksName(t))}</option>`).join('')}</select></label><button class="btn quiet" data-a="buy.link" data-id="${id}">Verknüpfen</button>` : ''}</div>`);
  }

  // ----- photo series -----
  function seriesDialog() {
    const s = kui.ser;
    if (!s) { openDialog(`${dlgHead('Fotoreihe zuordnen')}<p class="how-text">Fotografiere je Teil drei Bilder in dieser Reihenfolge: ganzes Teil, Marke und Größe, Pflegeetikett. Wähle dann alle auf einmal. Heißen Dateien „79A“, „79B“ oder „80A“, zählt der Name; sonst sortiert die App nach Dateinamen und bildet Dreiergruppen. Vor dem Speichern prüfst du jede Gruppe.</p><label class="btn" style="margin-top:14px">${ic('camera')}Fotos wählen<input type="file" accept="image/*" multiple class="sr" data-c="ser.files"></label>`); return; }
    const groups = serGroups(), V = KS.V; let nx = +CL.nextId(V);
    const cell = (at, n, i) => {
      const f = n && s.files.get(n), mv = s.sel != null;
      return `<figure class="${s.sel === at ? 'sel' : ''}">${f ? `<img src="${f.url}" alt="${esc(n)}" style="transform:rotate(${f.rot * 90}deg)">` : `<span class="ks-miss">Fehlt</span>`}<figcaption>${['Teil', 'Marke', 'Pflege'][i]}</figcaption><div class="ks-tools">${mv ? `<button class="btn sm${s.sel === at ? ' ghost' : ''}" data-a="ser.put" data-k="${at}">${s.sel === at ? 'Abbrechen' : 'Hierher'}</button>`
        : f ? `<button class="icon-btn" data-a="ser.rot" data-k="${at}" aria-label="Drehen" title="Drehen">${ic('rotate')}</button><button class="icon-btn" data-a="ser.pick" data-k="${at}" aria-label="Verschieben" title="Verschieben">${ic('swap')}</button><button class="icon-btn" data-a="ser.skip" data-k="${at}" aria-label="Foto überspringen" title="Überspringen">${ic('skip')}</button>${at[0] === 's' ? `<button class="btn sm ghost" data-a="ser.gap" data-k="${at}">Lücke davor</button>` : ''}`
        : at[0] === 's' ? `<button class="btn sm ghost" data-a="ser.close" data-k="${at}">Nachrücken</button>` : ''}</div></figure>`;
    };
    openDialog(`${dlgHead('Gruppen prüfen')}<p class="small ink2">Stimmt eine Gruppe nicht, weil ein Foto fehlt? „Lücke davor“ schiebt alle folgenden Fotos um einen Platz weiter.${s.dup.length ? ' Doppelt benannt und nicht dabei: ' + esc(s.dup.join(', ')) + '.' : ''}</p>
      ${groups.map(g => {
        const m = s.meta[g.key] || {}, any = CL.ROLES.some(r => g.slots[r]), target = m.id != null ? m.id : g.id && V.items.has(g.id) ? g.id : '';
        const no = !any ? '' : target || (g.id && !V.items.has(g.id) ? g.id : String(nx++).padStart(2, '0'));
        return any ? `<section class="ks-group" data-g="${g.key}"><div class="ks-rate"><label class="ks-sel"><span>Gehört zu</span><select data-c="ser.meta" data-g="${g.key}" data-k="id"><option value="">Neues Teil, Nr. ${esc(target ? 'neu' : no)}</option>${[...V.items.values()].map(t => `<option value="${t.id}"${t.id === target ? ' selected' : ''}>${esc(t.id + ', ' + ksName(t))}</option>`).join('')}</select></label>
          ${target ? '' : `<label class="ks-sel"><span>Art</span><select data-c="ser.meta" data-g="${g.key}" data-k="kind">${KINDS.map(([v, l]) => `<option value="${v}"${v === (m.kind || 'clothing') ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="ks-sel"><span>Was ist es?</span><input data-c="ser.meta" data-g="${g.key}" data-k="type" value="${esc(m.type || '')}" placeholder="z. B. Hemd"></label>`}</div>
          <div class="ks-photos">${CL.ROLES.map((r, i) => cell(g.at(i), g.slots[r], i)).join('')}</div>${target && CL.ROLES.some(r => g.slots[r] && ksKey(target, r)) ? '<p class="small muted">Dieses Teil hat schon Fotos. Die neuen werden stattdessen gezeigt.</p>' : ''}</section>` : '';
      }).join('')}
      <div class="sheet-foot"><button class="btn quiet" data-a="ser.stop">Abbrechen</button><button class="btn" data-a="ser.save">${zahl(groups.filter(g => CL.ROLES.some(r => g.slots[r])).length, 'Teil', 'Teile')} übernehmen</button></div>`);
  }
  function serGroups() {
    const s = kui.ser;
    return s.fixed.map((g, i) => ({ key: 'f' + i, id: g.id, slots: g.slots, at: k => 'f:' + i + ':' + CL.ROLES[k] })).concat(CL.threes(s.seq).map((x, i) => ({ key: 's' + i, id: null, slots: x, at: k => 's:' + (i * 3 + k) })));
  }
  const serGet = at => { const [a, i, r] = at.split(':'); return a === 'f' ? kui.ser.fixed[+i].slots[r] : kui.ser.seq[+i] || null; };
  const serSet = (at, n) => { const [a, i, r] = at.split(':'), s = kui.ser; if (a === 'f') s.fixed[+i].slots[r] = n; else { while (s.seq.length <= +i) s.seq.push(null); s.seq[+i] = n; } };
  const serDraw = () => { const d = $('#dlg').firstChild, y = d ? d.scrollTop : 0; seriesDialog(); $('#dlg').firstChild.scrollTop = y; };
  function serStop() { if (kui.ser) for (const f of kui.ser.files.values()) URL.revokeObjectURL(f.url); kui.ser = null; }
  async function serSave() {
    const s = kui.ser, c = S.closet, groups = serGroups().filter(g => CL.ROLES.some(r => g.slots[r])), puts = [], items = [], bad = [], seen = new Set();
    if (!groups.length) { toast('Es ist kein Foto übrig.'); return; }
    let nx = +CL.nextId(KS.V);
    toast('Bereite die Fotos vor …', null, { ms: 60000 });
    for (const g of groups) {
      const m = s.meta[g.key] || {}; let id = m.id != null ? m.id : g.id && KS.V.items.has(g.id) ? g.id : '';
      const neu = !id;
      if (neu) id = g.id && !KS.V.items.has(g.id) ? g.id : null;
      if (!id) { while (seen.has(String(nx).padStart(2, '0')) || s.fixed.some(x => +x.id === nx)) nx++; id = String(nx++).padStart(2, '0'); }
      if (seen.has(id)) { toast('Nr. ' + id + ' ist zweimal gewählt. Ordne eine der Gruppen anders zu.'); return; }
      seen.add(id);
      for (const r of CL.ROLES) { const n = g.slots[r]; if (!n) continue; try { const f = s.files.get(n); puts.push(['ku:' + id + r, await ksJpeg(f.file, 1400, f.rot)]); } catch (e) { bad.push(n); } }
      if (neu) items.push({ id, uid: uid('t'), origin: 'own', added: E.today(), kind: m.kind || 'clothing', type: m.type || 'Neues Teil', brand: null, color: null, size: null, details: {}, care: null, rating: null, advice: null, noBelt: null });
    }
    try { await Photos.batch(puts); } catch (e) { toast('Die Fotos ließen sich nicht speichern. Es wurde nichts geändert.'); return; }
    puts.forEach(([k]) => KS.keys.add(k)); c.items.push(...items); items.forEach(i => CL.log(c, 'angelegt', i.id));
    serStop(); ksSync(); closeDialog(); kui.side = 'neu'; kui.cf = items.length ? 'neu' : 'alle'; render();
    toast(zahl(items.length, 'neues Teil', 'neue Teile') + ', ' + zahl(puts.length, 'Foto', 'Fotos') + ' gespeichert' + (bad.length ? '. Nicht lesbar: ' + bad.join(', ') : ''));
  }

  // ----- import, export -----
  function dataDialog() {
    const c = S.closet, i = c.imp, hi = [...KS.keys].filter(k => k.startsWith('kh:')).length;
    openDialog(`${dlgHead('Import und Export')}<div class="settings-list ks-data">
      ${i ? `<div><div><span class="lbl">Eingelesener Stand</span><p class="hint">Vom ${esc(E.fmtDate(i.date))}, eingelesen ${esc(stamp(i.at))}: ${n0(i.items, 0)} Teile, ${n0(i.photos, 0)} Fotos, ${n0(i.looks, 0)} Looks.</p></div>${c.undo ? '<button class="btn sm ghost" data-a="ks.undo">Import zurücknehmen</button>' : ''}</div>` : ''}
      <div><div><span class="lbl">Datei einlesen</span><p class="hint">Das ZIP mit Teilen und Looks, dein eigener Export, die Freisteller für die Figur, eines der Archive mit den Originalfotos oder die Excel-Tabelle mit dem Blatt „Nachträge“. Bewertungen, Merkliste und Entscheidungen bleiben erhalten.${hi ? ' Schärfere Fotos: ' + hi + '.' : ''}${ksHasCut() ? ' Teile an der Figur: ' + Object.keys(KS.cut).length + '.' : ''}</p></div><label class="btn sm">${ic('upload')}Datei wählen<input type="file" accept=".zip,.xlsx" class="sr" data-c="ks.file"></label></div>
      <div><div><span class="lbl">Kleiderschrank exportieren</span><p class="hint">Ein ZIP mit Teilen, Fotos, Looks und allem, was du selbst eingetragen hast. Es lässt sich hier wieder einlesen und steckt auch im Backup der App.</p></div><button class="btn sm quiet" data-a="ks.export">${ic('download')}Exportieren</button></div>
      ${i ? `<div><div><span class="lbl">Tagesvorschläge</span><p class="hint">Womit die App das Outfit für heute, die Figur und die Packliste rechnet. Umstellen löscht nichts.</p></div>${seg('Tagesvorschläge', [['0', 'Bisherige Liste'], ['1', 'Fotografiert']], c.use ? '1' : '0', { a: 'ks.use' })}</div>
      <div style="display:block"><label class="field"><span>Merkliste aus dem alten Outfitplaner</span><textarea id="ks-favs" placeholder="Codes einfügen, z. B. O004, N112"></textarea></label><p class="hint" style="margin:6px 0 8px">Die Codes stehen dort in der Merkliste. Wähle, aus welcher Fassung sie stammen, denn die Nummern haben sich geändert.</p><div class="row wrap"><button class="btn sm quiet" data-a="ks.favs" data-v="2">Aus der Plus-Fassung</button><button class="btn sm quiet" data-a="ks.favs" data-v="1">Aus der ersten Fassung</button></div></div>` : ''}</div>`);
  }
  const busy = t => openDialog(`${dlgHead('Datei einlesen')}<p class="how-text" role="status" id="ks-busy">${esc(t)}</p>`);
  const busyText = t => { const e = $('#ks-busy'); if (e) e.textContent = t; };
  async function ksFile(file) {
    kui.imp = null; busy('Lese die Datei …');
    try {
      if (/\.xlsx$/i.test(file.name)) { await tableFile(file); return; }
      const z = await CL.unzip(file), root = z.names.find(n => /(^|\/)daten\/teile\.json$/.test(n));
      if (!root && z.names.some(n => /(^|\/)figur\/index\.json$/.test(n))) { await cutFile(z, file.name); return; }
      if (!root) { if (KS.pack && await archiveFile(z, file.name)) return; throw new Error(z.names.some(n => /\.jpe?g$/i.test(n)) ? 'In dieser Datei sind nur Fotos. Lies zuerst das ZIP mit den Teilen und Looks ein.' : 'In dieser Datei steckt kein Kleiderschrank.'); }
      const base = root.slice(0, -'daten/teile.json'.length), pack = {};
      for (const k of CL.DOCS) { const t = await z.text(base + 'daten/' + k + '.json'); if (t == null) continue; try { pack[k] = JSON.parse(t); } catch (e) { throw new Error('Die Datei ' + k + '.json ist beschädigt.'); } }
      const files = new Set(z.names.filter(n => n.startsWith(base)).map(n => n.slice(base.length))), r = CL.check(pack, files), blobs = new Map(); let broken = 0;
      if (!r.err.length) {
        let i = 0;
        for (const m of pack.medien) {
          if (r.missing.includes(m.id)) continue;
          if (++i % 20 === 0) busyText('Prüfe die Fotos, ' + i + ' von ' + pack.medien.length + ' …');
          const b = await z.bytes(base + m.path), h = m.sha256 && await CL.sha256(b);
          if (h && h !== m.sha256) { broken++; r.missing.push(m.id); continue; }
          blobs.set('ks:' + m.id, new Blob([b], { type: 'image/jpeg' }));
        }
        if (broken) { r.warn.push(zahl(broken, 'Foto ist', 'Fotos sind') + ' beschädigt und bleiben weg.'); r.counts.photos -= broken; }
      }
      let own = null; const ownPh = new Map(), st = await z.text(base + 'eigenes/stand.json');
      if (st && !r.err.length) {
        const x = JSON.parse(st);
        if (x && x.format === 'chrisos-kleiderschrank' && x.version === 1 && x.closet) {
          own = x;
          for (const n of z.names) { const m = n.startsWith(base) && n.slice(base.length).match(/^eigenes\/fotos\/([A-Za-z0-9-]{1,24}?)([ABC])\.jpg$/); if (m) ownPh.set(m[1] + '|' + m[2], new Blob([await z.bytes(n)], { type: 'image/jpeg' })); }
        } else r.warn.push('Deine eigenen Einträge in der Datei haben ein unbekanntes Format und bleiben weg.');
      }
      if (!r.err.length) for (const [k, b] of (await cutRead(z, new Set(pack.teile.map(t => t.id)))).puts) blobs.set(k, b);
      kui.imp = { pack, r, blobs, own, ownPh, cmp: CL.compare(KS.pack, pack, S.closet), name: file.name };
      importPreview();
    } catch (e) { openDialog(`${dlgHead('Einlesen nicht möglich')}<p class="how-text">${esc(e.message || 'Die Datei ist nicht lesbar.')}</p><p class="small muted" style="margin-top:8px">Es wurde nichts geändert.</p><div class="sheet-foot"><button class="btn" data-a="dlg.close">Schließen</button></div>`); }
  }
  function importPreview() {
    const { r, cmp, own, name } = kui.imp, n = r.counts;
    if (r.err.length) { openDialog(`${dlgHead('Die Datei hat Fehler')}<p class="how-text">„${esc(name)}“ wird nicht eingelesen, es wurde nichts geändert.</p><ul class="ks-err">${r.err.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join('')}</ul>${r.err.length > 12 ? `<p class="small muted">Und ${r.err.length - 12} weitere.</p>` : ''}<div class="sheet-foot"><button class="btn" data-a="dlg.close">Schließen</button></div>`); return; }
    const row = (l, v) => `<dt>${l}</dt><dd>${v}</dd>`, oc = own && own.closet, cnt = o => Object.keys(o || {}).length;
    openDialog(`${dlgHead('Vorschau')}<p class="small ink2">${esc(name)}</p><dl class="ks-dl" id="ks-prev">
      ${row('Teile', n.items + ', davon ' + n.rated + ' mit deiner Bewertung')}${row('Fotos', n0(n.photos, 0) + (r.missing.length ? ', ' + r.missing.length + ' fehlen' : ', vollständig'))}${row('Empfehlung', n.keep + ' behalten, ' + n.tryOn + ' anprobieren, ' + n.drop + ' aussortieren')}
      ${row('Looks', n0(n.looks, 0) + ' (' + n.core + ' Kernlooks, ' + n.try_on + ' Anproben, ' + n.additional_owned + ' mit Basics, ' + n.purchase + ' Kaufideen)')}${row('Einkauf', n.products + ' Produkte')}
      ${KS.pack ? row('Gegenüber jetzt', cmp.neu + ' neu, ' + cmp.changed.length + ' geändert, ' + cmp.same + ' gleich' + (cmp.gone.length ? ', nicht mehr enthalten: ' + esc(cmp.gone.join(', ')) : '')) : ''}
      ${oc ? row('Dein eigener Stand', cnt(oc.fav) + ' gemerkte Looks, ' + (oc.items || []).length + ' eigene Teile, ' + (cnt(oc.edits) + cnt(oc.dec)) + ' Änderungen und Entscheidungen') : ''}</dl>
      ${r.warn.concat(cmp.kept.length ? ['Bei Nr. ' + cmp.kept.join(', ') + ' hast du selbst etwas geändert. Deine Werte bleiben.'] : [], cmp.clash.length ? ['Nr. ' + cmp.clash.join(', ') + ' hast du selbst angelegt, die Datei nutzt dieselbe Nummer. Dein Teil bekommt die nächste freie Nummer.'] : []).map(w => `<p class="note" style="margin-top:10px">${ic('alert')}<span>${esc(w)}</span></p>`).join('')}
      <p class="small muted" style="margin-top:12px">${oc ? 'Was hier schon eingetragen ist, geht vor; ergänzt wird nur, was fehlt. ' : ''}Der Import lässt sich zurücknehmen. Deine bisherige Kleiderliste bleibt unverändert.</p>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="ks.apply">Einlesen</button></div>`);
  }
  const jsonBlob = o => new Blob([JSON.stringify(o)], { type: 'application/json' });
  async function ksApply() {
    const I = kui.imp; if (!I) return; kui.imp = null;
    busy('Speichere …');
    const c = S.closet, before = JSON.stringify(Object.assign({}, c, { undo: undefined })), had = !!KS.pack;
    const puts = [], dels = [...KS.keys].filter(k => k.startsWith('kv:')), added = [], saved = [], names = [];
    const put = async (k, b) => {
      if (KS.keys.has(k)) { const o = await Photos.get(k); if (o && o.size === b.size && await o.text() === await b.text()) return; puts.push(['kv:' + k, o]); saved.push(k); } else added.push(k);
      puts.push([k, b]);
    };
    try {
      // Own pieces whose number the package now uses move to the next free number, together with everything that points to them
      const work = JSON.parse(before), V0 = CL.view(I.pack, Object.assign({}, work, { items: [] }));
      const local = work.items; let sum = null;
      if (I.cmp.clash.length) {
        const keep = Object.assign({}, work, { items: [] }), V1 = Object.assign(V0, { c: keep });
        const inc = { items: local, buy: work.buy, gen: work.gen, edits: {}, dec: {} };
        keep.buy = {}; keep.gen = [];
        const m = CL.mergeState(V1, inc).map;
        for (const [a, b] of Object.entries(m)) if (b && a !== b) { names.push(a + ' zu ' + b); if (keep.dec[a]) { keep.dec[b] = keep.dec[a]; delete keep.dec[a]; } for (const r of CL.ROLES) { const k = 'ku:' + a + r; if (!KS.keys.has(k)) continue; const f = await Photos.get(k); await put('ku:' + b + r, f); puts.push(['kv:' + k, f]); saved.push(k); dels.push(k); } }
        Object.assign(work, keep);
      }
      if (I.own) {
        const m = CL.mergeState(CL.view(I.pack, work), I.own.closet); sum = m.n;
        for (const [k, b] of I.ownPh) { const [id, r] = k.split('|'); if (m.map[id] === null) continue; const to = m.map[id] || id; if (!KS.keys.has('ku:' + to + r) || m.map[id]) await put('ku:' + to + r, b); }
      }
      for (const [k, b] of I.blobs) await put(k, b);
      await put('ks:paket', jsonBlob(I.pack));
      const state = !!(I.own || names.length);
      if (state) puts.push(['kv:stand', new Blob([before], { type: 'application/json' })]);
      await Photos.batch(puts, dels);
      const p = I.pack.profil || {}, n = I.r.counts;
      work.undo = { at: new Date().toISOString(), had, added, saved, state, imp: c.imp, use: c.use };
      work.imp = { id: String(p.datasetId || 'paket'), v: String(p.schemaVersion || ''), date: /^\d{4}-\d\d-\d\d$/.test(p.contentDate || '') ? p.contentDate : E.today(), at: new Date().toISOString(), items: n.items, photos: n.photos, looks: n.looks };
      CL.log(work, 'import', work.imp.id);
      S.closet = work;
      await ksLoad(); CL.bridge(S, KS.V); save(); render();
      openDialog(`${dlgHead('Eingelesen')}<p class="how-text">${n0(n.items, 0)} Teile, ${n0(n.photos, 0)} Fotos und ${n0(n.looks, 0)} Looks sind da.${sum ? ' Von deinem eigenen Stand ergänzt: ' + sum.fav + ' gemerkte Looks, ' + sum.items + ' Teile, ' + (sum.edits + sum.dec) + ' Änderungen.' : ''}${names.length ? ' Neue Nummern: ' + esc(names.join(', ')) + '.' : ''}</p>
        ${S.closet.use ? '' : `<p class="how-text" style="margin-top:10px">Soll die App auch das Outfit für heute damit rechnen? Deine bisherige Kleidung ruht dann, Schuhe, Mäntel und Accessoires zählen weiter. Du kannst jederzeit zurück.</p>`}
        <div class="sheet-foot">${S.closet.use ? '' : '<button class="btn quiet" data-a="ks.use" data-v="1">Tagesvorschläge umstellen</button>'}<button class="btn" data-a="ks.go">Looks ansehen</button></div>`);
    } catch (e) { S.closet = JSON.parse(before); if (c.undo) S.closet.undo = c.undo; await ksLoad(); openDialog(`${dlgHead('Speichern fehlgeschlagen')}<p class="how-text">Es wurde nichts geändert. ${/quota/i.test(e.name + e.message) ? 'Auf dem Gerät ist zu wenig Platz.' : esc(e.message || '')}</p><div class="sheet-foot"><button class="btn" data-a="dlg.close">Schließen</button></div>`); }
  }
  async function ksUndo() {
    const u = S.closet.undo; if (!u) return;
    try {
      const puts = [], dels = u.added.concat([...KS.keys].filter(k => k.startsWith('kv:')));
      for (const k of u.saved) { const b = await Photos.get('kv:' + k); if (b) puts.push([k, b]); }
      const st = u.state && KS.keys.has('kv:stand') ? JSON.parse(await (await Photos.get('kv:stand')).text()) : null;
      await Photos.batch(puts, dels);
      if (st) S.closet = st;
      S.closet.imp = u.imp || null; S.closet.use = !!(u.imp && u.use); delete S.closet.undo;
      await ksLoad(); CL.bridge(S, KS.V); save(); closeDialog(); render(); toast('Import zurückgenommen');
    } catch (e) { toast('Das hat nicht geklappt, es bleibt alles, wie es ist.'); }
  }
  // Cutouts: figur/index.json names the pieces with their kind, figur/<Nr>.webp and <Nr>o.webp (worn open) are the pictures
  async function cutRead(z, known) {
    const at = z.names.find(n => /(^|\/)figur\/index\.json$/.test(n)), out = { puts: [], n: 0, bad: 0 }; if (!at) return out;
    let ix; try { ix = JSON.parse(await z.text(at)); } catch (e) { ix = null; }
    if (!ix || ix.format !== 'chrisos-figur' || ix.version !== 1 || !ix.teile || typeof ix.teile !== 'object') { out.err = true; return out; }
    const base = at.slice(0, -'index.json'.length), kinds = {};
    for (const [id, kind] of Object.entries(ix.teile)) {
      if (!known.has(id) || !['lang', 'kurz', 'hose', 'shorts'].includes(kind)) { out.bad++; continue; }
      for (const v of ['', 'o']) {
        const n = base + id + v + '.webp'; if (!z.names.includes(n)) { if (!v) out.bad++; continue; }
        const b = await z.bytes(n);
        // RIFF....WEBP
        if (b.length < 16 || String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 12)) !== 'RIFFWEBP') { if (!v) out.bad++; continue; }
        if (!v) { kinds[id] = kind; out.n++; } else if (!kinds[id]) continue;
        out.puts.push(['kf:' + id + v, new Blob([b], { type: 'image/webp' })]);
      }
    }
    if (out.n) out.puts.push(['kf:index', jsonBlob(kinds)]);
    return out;
  }
  async function cutFile(z, name) {
    if (!KS.pack) throw new Error('Lies zuerst das ZIP mit den Teilen und Looks ein, danach diese Datei.');
    const r = await cutRead(z, new Set(KS.pack.teile.map(t => t.id)));
    if (r.err || !r.n) throw new Error('Zu deinem Kleiderschrank passt in dieser Datei kein Teil.');
    busyText('Speichere …');
    await Photos.batch(r.puts, [...KS.keys].filter(k => k.startsWith('kf:') && !r.puts.some(p => p[0] === k)));
    for (const k of [...Photos.urls.keys()]) if (k.startsWith('kf:')) { URL.revokeObjectURL(Photos.urls.get(k)); Photos.urls.delete(k); }
    S.settings.outfitViewKs = 'figur'; await ksLoad(); save(); render();
    openDialog(`${dlgHead('Die Figur trägt deine Teile')}<p class="how-text">${zahl(r.n, 'Teil', 'Teile')} aus „${esc(name)}“ übernommen.${r.bad ? ' ' + zahl(r.bad, 'Teil passte', 'Teile passten') + ' nicht.' : ''}${S.closet.use ? ' Du siehst sie unter Vorschläge und in jedem Look.' : ' Du siehst sie in jedem Look. Für die Vorschläge stellst du die Tagesvorschläge auf „Fotografiert“.'} Die Bilder liegen nur auf deinem Gerät und im Backup.</p><div class="sheet-foot"><button class="btn" data-a="dlg.close">Fertig</button></div>`);
  }
  // Original archives: matched by file name and checksum, stored smaller and without location data; the archive itself stays untouched
  async function archiveFile(z, name) {
    const byName = new Map(KS.pack.medien.filter(m => m.original).map(m => [m.original.filename, m])), hit = z.names.filter(n => byName.has(n.split('/').pop()));
    if (!hit.length) return false;
    let ok = 0, bad = 0, i = 0;
    for (const n of hit) {
      const m = byName.get(n.split('/').pop()); busyText('Übernehme schärfere Fotos, ' + (++i) + ' von ' + hit.length + ' …');
      if (!$('#ks-busy')) break; // closed by the user: keep what is done
      try {
        const b = await z.bytes(n), h = await CL.sha256(b);
        if (h && h !== m.original.sha256) { bad++; continue; }
        await Photos.batch([['kh:' + m.id, await ksJpeg(new Blob([b], { type: 'image/jpeg' }), 1400, 0)]]); KS.keys.add('kh:' + m.id); ok++;
      } catch (e) { bad++; }
    }
    if ($('#ks-busy')) openDialog(`${dlgHead('Schärfere Fotos')}<p class="how-text">${zahl(ok, 'Foto', 'Fotos')} aus „${esc(name)}“ übernommen.${bad ? ' ' + zahl(bad, 'Foto passte', 'Fotos passten') + ' nicht und bleiben in der bisherigen Größe.' : ''} Sie sind nicht im Backup, du kannst sie jederzeit neu einlesen.</p><div class="sheet-foot"><button class="btn" data-a="dlg.close">Fertig</button></div>`);
    render(); return true;
  }
  const TF = { type: 'Teil', color: 'Farbe', brand: 'Marke', size: 'Größe', fit: 'Passform', quality: 'Qualität', enjoyment: 'Trage ich gern', comment: 'Notiz', wear: 'Tragetipp', photoA: 'Foto', photoB: 'Zweites Foto' };
  async function tableFile(file) {
    const rows = CL.readTable(await WP.readXlsx(await file.arrayBuffer()));
    if (!rows) throw new Error('In dieser Tabelle gibt es kein Blatt „Nachträge“ mit den Spalten Nr., Kleidungsstück und Farbe.');
    const diff = kui.tab = CL.tableDiff(KS.V, rows);
    openDialog(`${dlgHead('Nachträge prüfen')}${diff.length ? `<p class="small ink2">Haken setzen, was übernommen werden soll. Wo du in der App schon etwas anderes eingetragen hast, ist der Haken aus. Fotos stehen in der Tabelle nur als Name und kommen über „Fotoreihe“.</p>${diff.map((d, i) => `<fieldset class="ks-diff"><legend>Nr. ${esc(d.id)}${d.neu ? ', neu' : ''}</legend>${d.neu && !d.ok ? '<p class="small">Ohne Bezeichnung, wird übersprungen.</p>' : d.neu ? `<label class="toggle small"><input type="checkbox" data-t="${i}" checked><span>${esc(d.fields.map(f => TF[f.k] + ': ' + f.to).join('; '))}</span></label>` : d.fields.map((f, j) => `<label class="toggle small"><input type="checkbox" data-t="${i}" data-f="${j}"${f.clash ? '' : ' checked'}><span>${TF[f.k]}: ${f.from ? '„' + esc(f.from) + '“ wird ' : ''}„${esc(f.to)}“${f.clash ? ' <span class="tag cognac">In der App geändert</span>' : ''}</span></label>`).join('')}</fieldset>`).join('')}
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="ks.table">Übernehmen</button></div>` : `<p class="how-text">In der Tabelle steht nichts Neues. Leere Zeilen zählen nicht.</p><div class="sheet-foot"><button class="btn" data-a="dlg.close">Schließen</button></div>`}`);
  }
  async function ksExport() {
    toast('Packe den Kleiderschrank …', null, { ms: 60000 });
    const out = [], root = 'Kleiderschrank/', bytes = async k => new Uint8Array(await (await Photos.get(k)).arrayBuffer());
    try {
      const pack = KS.pack || { profil: {}, teile: [], medien: [], produkte: [], wechselpaare: {}, outfits: [], 'migration-v1': {} };
      for (const k of CL.DOCS) if (pack[k]) out.push([root + 'daten/' + k + '.json', JSON.stringify(pack[k])]);
      for (const m of pack.medien) if (KS.keys.has('ks:' + m.id)) out.push([root + m.path, await bytes('ks:' + m.id)]);
      if (ksHasCut()) { out.push([root + 'figur/index.json', JSON.stringify({ format: 'chrisos-figur', version: 1, teile: KS.cut })]); for (const k of KS.keys) if (k.startsWith('kf:') && k !== 'kf:index') out.push([root + 'figur/' + k.slice(3) + '.webp', await bytes(k)]); }
      out.push([root + 'eigenes/stand.json', JSON.stringify(CL.exportState(S.closet))]);
      for (const k of KS.keys) if (k.startsWith('ku:')) out.push([root + 'eigenes/fotos/' + k.slice(3) + '.jpg', await bytes(k)]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(CL.zip(out)); a.download = 'Kleiderschrank-Export-' + E.today() + '.zip'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast('Kleiderschrank exportiert');
    } catch (e) { toast('Der Export hat nicht geklappt.'); }
  }

  // ----- actions -----
  const lkGo = f => { kui.f = f; kui.n = KS_PAGE; closeDialog(); if (route().sub === 'looks') { render(); window.scrollTo(0, 0); } else location.hash = '#/outfit/looks'; };
  const inDlg = id => $('#dlg').open && !!$(`#dlg [data-a="lk.fb"][data-id="${id}"]`);
  Object.assign(A, {
    'lk.mode': el => { const m = el.dataset.v; kui.f = el.dataset.keep ? Object.assign({}, kui.f, { mode: m }) : Object.assign({}, kui.f, { mode: m, item: '', buy: '' }); kui.n = KS_PAGE; render(); },
    'lk.fo': () => { kui.fo = !kui.fo; render(); },
    'lk.reset': () => { kui.f = { mode: kui.f.mode }; kui.n = KS_PAGE; render(); },
    'lk.more': () => { kui.n += KS_PAGE; render(); },
    'lk.open': el => lookDialog(el.dataset.id),
    'lk.random': () => { let l = (kui.list || []).filter(o => KS.V.look.has(o.id)); if (!l.length) l = CL.filter(KS.V, { mode: 'core' }).list; if (l.length) lookDialog(l[Math.floor(Math.random() * l.length)].id); },
    'lk.csv': () => { const { list } = CL.filter(KS.V, kui.f); download('looks-' + E.today() + '.csv', CL.csv(KS.V, list), 'text/csv;charset=utf-8'); toast(zahl(list.length, 'Look', 'Looks') + ' als CSV gespeichert'); },
    'lk.fav': el => { const id = el.dataset.id, F = S.closet.fav, on = !F[id]; if (on) F[id] = E.today(); else delete F[id]; save(); render(); document.querySelectorAll(`#dlg [data-a="lk.fav"][data-id="${id}"]`).forEach(b => b.setAttribute('aria-pressed', on)); toast(on ? 'Gemerkt' : 'Nicht mehr gemerkt'); },
    'lk.fb': el => {
      const id = el.dataset.id, v = +el.dataset.v, B = S.closet.fb, b = Object.assign({}, B[id]), o = KS.V.look.get(id), x = lookState(o);
      if (b.v === v) delete b.v; else b.v = v;
      b.at = E.today(); if (b.v || b.note) B[id] = b; else delete B[id];
      // The daily suggestions know the same rating
      if (x.st === 'da' || x.st === 'probe') { const k = CL.engineKey(o, x.parts); if (b.v) S.wardrobe.ratings[k] = b.v; else delete S.wardrobe.ratings[k]; }
      ksIndex(); save(); render(); if (inDlg(id)) lookDialog(id); toast(b.v === 1 ? 'Gemerkt: gefällt dir' : b.v === -1 ? 'Ausgeblendet, über „Auch ausgeblendete“ findest du ihn wieder' : 'Rückmeldung entfernt');
    },
    'lk.wear': el => {
      const o = KS.V.look.get(el.dataset.id), x = lookState(o), d = E.today(), ids = ['top', 'outer', 'bottom'].map(k => x.parts[k]).filter(Boolean).map(p => 'ks-' + p.id);
      S.wardrobe.wear.push({ date: d, items: ids, key: CL.engineKey(o, x.parts), occasion: o.occasion === 'Büro' ? 'smart' : 'freizeit', look: o.id });
      save(); closeDialog(); location.hash = '#/heute'; render(); toast('Als heutiges Outfit gespeichert');
    },
    'lk.del': el => { const id = el.dataset.id, c = S.closet; c.gen = c.gen.filter(g => g.id !== id); delete c.fav[id]; delete c.fb[id]; ksSync(); closeDialog(); render(); toast('Vorschlag entfernt'); },
    'ks.side': el => { kui.side = el.dataset.v; render(); },
    'ks.cf': el => { kui.cf = el.dataset.v; render(); },
    'ks.item': el => ksItem(el.dataset.id, el.dataset.back),
    'ks.new': () => { if (!KS.V) ksIndex(); kui.back = null; ksForm(null); },
    'ks.edit': el => ksForm(el.dataset.id),
    'ks.save': () => ksSave(),
    'ks.del': el => { const id = el.dataset.id, c = S.closet, linked = Object.values(c.buy).some(b => b.itemId === id); confirmDlg('Teil löschen?', 'Nr. ' + id + ' und seine Fotos werden entfernt' + (linked ? ', der verknüpfte Kauf wird zurückgenommen' : '') + '. Hast du es nur weggegeben, wähle stattdessen „Abgegeben“.', 'Löschen', async () => {
      const ks = CL.ROLES.map(r => 'ku:' + id + r).filter(k => KS.keys.has(k)); try { await Photos.batch([], ks); ks.forEach(k => KS.keys.delete(k)); } catch (e) { /* none */ }
      c.items = c.items.filter(i => i.id !== id); c.gen = c.gen.filter(g => !CL.usesNo(g, id)); delete c.dec[id]; for (const [p, b] of Object.entries(c.buy)) if (b.itemId === id) delete c.buy[p];
      CL.log(c, 'gelöscht', id); ksSync(); render(); toast('Gelöscht');
    }, true); },
    'ks.dec': el => {
      const id = el.dataset.id, v = el.dataset.v, c = S.closet, from = CL.decOf(KS.V, id);
      if (from === v) delete c.dec[id]; else c.dec[id] = { v, at: new Date().toISOString() };
      CL.log(c, 'entscheidung', id, from, from === v ? null : v); ksSync(); render(); const y = $('#dlg').firstChild.scrollTop; ksItem(id, kui.back); $('#dlg').firstChild.scrollTop = y;
      toast(from === v ? 'Entscheidung zurückgenommen' : v === 'abgegeben' || v === 'aussortieren' ? 'Notiert, aus den aktiven Looks ausgeblendet' : 'Notiert');
    },
    'ks.rate0': el => { const id = el.dataset.id, e = S.closet.edits[id]; if (!e) return; delete e.rating; if (!Object.keys(e).length) delete S.closet.edits[id]; CL.log(S.closet, 'bewertung.zurück', id); ksSync(); render(); ksItem(id, kui.back); },
    'ks.view': el => ksViewer(el.dataset.ids.split(',').filter(Boolean), el.dataset.k),
    'ks.looks': el => { const id = el.dataset.id, l = KS.V.looks.filter(o => CL.usesNo(o, id) && !CL.hidden(KS.V, o)), one = CL.MODES.map(m => m[0]).filter(m => !['top', 'fav', 'alle'].includes(m)).find(m => l.length && l.every(o => o.group === m)); lkGo({ mode: one || 'alle', item: id }); },
    'ks.propose': el => {
      const id = el.dataset.id, c = S.closet;
      // Earlier suggestions for this piece make room unless they are bookmarked or rated
      c.gen = c.gen.filter(g => g.forItem !== id || c.fav[g.id] || c.fb[g.id]); ksIndex();
      const g = CL.propose(KS.V, id, 12, E.today()); c.gen.push(...g); ksSync();
      if (!g.length) { toast('Für dieses Teil findet die App keine weitere gute Kombination.'); return; }
      lkGo({ mode: 'generated', item: id }); toast(zahl(g.length, 'neuer Look', 'neue Looks') + ' errechnet');
    },
    'ks.use': el => { S.closet.use = el.dataset.v === '1'; ui.pick = {}; S.wardrobe.choice = {}; ksSync(); closeDialog(); render(); toast(S.closet.use ? 'Tagesvorschläge nutzen jetzt den fotografierten Kleiderschrank' : 'Tagesvorschläge nutzen wieder die bisherige Liste'); },
    'ks.pick': () => $('#ks-pick').click(),
    'ks.go': () => lkGo({ mode: 'top' }),
    'ks.data': () => dataDialog(), 'ks.apply': () => ksApply(), 'ks.export': () => ksExport(),
    'ks.undo': () => confirmDlg('Import zurücknehmen?', S.closet.undo.had ? 'Der Stand davor kommt zurück. Deine Bewertungen und Entscheidungen bleiben.' + (S.closet.undo.state ? ' Eigene Einträge seit diesem Import gehen dabei verloren.' : '') : 'Teile, Fotos und Looks aus der Datei werden von diesem Gerät entfernt. Deine Einträge dazu bleiben gespeichert und gelten wieder, wenn du die Datei neu einliest.', 'Zurücknehmen', () => ksUndo(), true),
    'ks.favs': el => { const r = CL.readFavs($('#ks-favs').value, +el.dataset.v, KS.V); r.ok.forEach(k => { S.closet.fav[k] = S.closet.fav[k] || E.today(); }); if (!r.ok.length && !r.lost.length) { toast('Darin steht kein Look-Code.'); return; } save(); closeDialog(); render(); toast(zahl(r.ok.length, 'Look', 'Looks') + ' gemerkt' + (r.lost.length ? '. Gibt es nicht mehr: ' + r.lost.join(', ') : ''), null, { ms: 6000 }); },
    'ks.table': () => {
      const c = S.closet, D = kui.tab, on = [...document.querySelectorAll('#dlg [data-t]')].filter(x => x.checked); let n = 0;
      for (const x of on) {
        const d = D[+x.dataset.t];
        if (d.neu) { const r = d.row; c.items.push({ id: d.id, uid: uid('t'), origin: 'own', added: E.today(), kind: CL.kindOf({ type: r.type }), type: r.type, color: r.color || null, brand: r.brand || null, size: r.size || null, details: {}, care: null, rating: r.fit || r.quality || r.enjoyment || r.comment ? { fit: r.fit || null, quality: r.quality || null, enjoyment: r.enjoyment || null, comment: r.comment || null } : null, advice: r.wear ? { decision: null, reason: null, wear: r.wear, sampleOutfit: null } : null }); }
        else { const f = d.fields[+x.dataset.f]; CL.setField(KS.V, d.id, f.k, f.to); }
        CL.log(c, 'tabelle', d.id); n++;
      }
      ksSync(); closeDialog(); render(); toast(zahl(n, 'Eintrag', 'Einträge') + ' übernommen');
    },
    'buy.open': el => buyDialog(el.dataset.id),
    'buy.new': el => { const p = KS.V.prod.get(el.dataset.id), x = CL.prodItem(p); kui.back = null; ksForm(null, { kind: x.kind, type: p.category === 'belt' ? 'Gürtel' : p.kind, color: x.color, brand: CL.say(p.model).split(', ')[0], swatch: p.swatch, buy: p.id }); },
    'buy.link': el => { const id = $('#buy-sel').value; if (!id) { toast('Wähle zuerst das Teil.'); return; } S.closet.buy[el.dataset.id] = { at: E.today(), itemId: id }; CL.log(S.closet, 'gekauft', el.dataset.id, null, id); ksSync(); closeDialog(); render(); toast('Als gekauft notiert'); },
    'buy.undo': el => { const id = el.dataset.id, was = S.closet.buy[id]; delete S.closet.buy[id]; CL.log(S.closet, 'kauf.zurück', id); ksSync(); render(); toast('Kauf zurückgenommen, das Teil bleibt im Schrank', () => { S.closet.buy[id] = was; ksIndex(); CL.bridge(S, KS.V); }); },
    'buy.looks': el => { const p = KS.V.prod.get(el.dataset.id); lkGo(p.category === 'clothing' ? { mode: 'purchase', buy: p.id } : p.category === 'shoes' ? { mode: 'alle', shoe: p.id } : { mode: 'alle', belt: p.id }); },
    'ks.series': () => { serStop(); seriesDialog(); },
    'ser.stop': () => { serStop(); closeDialog(); },
    'ser.rot': el => { const f = kui.ser.files.get(serGet(el.dataset.k)); f.rot = (f.rot + 1) % 4; serDraw(); },
    'ser.pick': el => { kui.ser.sel = el.dataset.k; serDraw(); },
    'ser.put': el => { const s = kui.ser, a = s.sel, b = el.dataset.k; s.sel = null; if (a !== b) { const x = serGet(a), y = serGet(b); serSet(b, x); serSet(a, y); } serDraw(); },
    'ser.skip': el => { serSet(el.dataset.k, null); serDraw(); },
    'ser.gap': el => { kui.ser.seq.splice(+el.dataset.k.split(':')[1], 0, null); serDraw(); },
    'ser.close': el => { kui.ser.seq.splice(+el.dataset.k.split(':')[1], 1); serDraw(); },
    'ser.save': () => serSave()
  });
  Object.assign(C, {
    'lk.f': el => { const k = el.dataset.k; kui.f[k] = el.type === 'checkbox' ? el.checked : el.value; kui.n = KS_PAGE; render(); },
    'lk.note': el => { const id = el.dataset.id, B = S.closet.fb, b = Object.assign({}, B[id]); b.note = el.value.trim(); if (!b.note) delete b.note; b.at = E.today(); if (b.v || b.note) B[id] = b; else delete B[id]; save(); },
    'ks.rate': el => { ksRate(el.dataset.id, el.dataset.k, el.value); toast('Gespeichert'); },
    'ks.file': el => { const f = el.files[0]; el.value = ''; if (f) return ksFile(f); },
    'ks.photo': async el => {
      const f = el.files[0], k = el.dataset.k; if (!f) return;
      try { const b = await ksJpeg(f, 1400, 0); kui.form.photos[k] = b; $('#ks-up-' + k).innerHTML = `<img src="${URL.createObjectURL(b)}" alt="Neues Foto">`; } catch (e) { toast('Das Bild konnte nicht gelesen werden. Bitte JPG oder PNG verwenden.'); }
    },
    'ser.files': el => {
      const fs = [...el.files]; if (!fs.length) return; const files = new Map();
      fs.forEach(f => { let n = f.name, i = 2; while (files.has(n)) n = f.name + ' (' + i++ + ')'; files.set(n, { file: f, rot: 0, url: URL.createObjectURL(f) }); });
      const g = CL.groupPhotos([...files.keys()]); kui.ser = { files, fixed: g.fixed, seq: g.seq, dup: g.dup, meta: {}, sel: null }; seriesDialog();
    },
    'ser.meta': el => { const m = kui.ser.meta[el.dataset.g] = kui.ser.meta[el.dataset.g] || {}; m[el.dataset.k] = el.value; if (el.dataset.k === 'id') serDraw(); }
  });
  const typed = (k, fn) => el => { fn(el.value); clearTimeout(kui.t); kui.t = setTimeout(() => { render(); const x = document.querySelector(`[data-i="${k}"]`); if (x) { x.focus({ preventScroll: true }); try { x.setSelectionRange(x.value.length, x.value.length); } catch (e) { /* search field */ } } }, 220); };
  Object.assign(I, { 'lk.q': typed('lk.q', v => { kui.f.q = v; kui.n = KS_PAGE; }), 'ks.q': typed('ks.q', v => { kui.cq = v; }) });
  // ---------- End of the photographed wardrobe ----------
