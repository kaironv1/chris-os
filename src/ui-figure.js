  // ---------- Outfit: Ankleide-Figur (wird beim Build nach ui-style.js eingefügt) ----------
  // Am Outfit-Vorschlag schaltet „Ansicht“ zwischen Figur und Teile-Kacheln um. Figur zuerst (K35), die Wahl bleibt gespeichert.
  // Die Figur zeichnet figure.js (window.Figure). Teil an der Figur antippen öffnet die Auswahl, der Pfeil in der Liste tauscht direkt.
  const FIG = window.Figure;
  const figSwappable = slot => slot === 'bottom' || slot === 'shoes' || slot === 'outer' || /^t\d$/.test(slot || '');
  // With the photographed wardrobe in use, the figure wearing the photos comes first, without cutouts the photos; the choice is remembered on its own (2.28, 2.29)
  const photoSet = () => !!(S.closet && S.closet.use && KS.pack);
  const outfitMode = () => photoSet() ? (['fotos', 'figur', 'teile'].includes(S.settings.outfitViewKs) ? S.settings.outfitViewKs : ksHasCut() ? 'figur' : 'fotos') : (!FIG || S.settings.outfitView === 'teile') ? 'teile' : 'figur';
  const figHex = (h, f) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h || '') ? h : f;
  // Hinweis wie an der Figur: letztes Hemd oder Overshirt offen, Business-Hemd als innerste Lage in der Hose
  function figNote(o, slot, it) {
    const last = o.tops.length - 1, r = FIG.roleOf(it);
    if (slot === 't' + last && o.open && last > 0 && (r === 'shirt' || r === 'overshirt')) return 'offen getragen';
    if (slot === 't0' && r === 'shirt' && it.cat === 'Business-Hemd' && o.bottom) return 'in die Hose gesteckt';
    return '';
  }
  function figSwatch(it) {
    if (!it) return '<span class="fig-sw hint" aria-hidden="true"></span>';
    const a = figHex(it.hex, '#8C877F'), b = figHex(it.hex2, 'rgba(0, 0, 0, .3)');
    const bg = it.pattern === 'kariert' ? `repeating-linear-gradient(0deg, transparent 0 3px, ${b} 3px 5px), repeating-linear-gradient(90deg, ${a} 0 3px, ${b} 3px 5px)`
      : it.pattern === 'gestreift' ? `repeating-linear-gradient(90deg, ${a} 0 3px, ${b} 3px 5px)`
      : it.pattern === 'gepunktet' ? `radial-gradient(${b} 24%, transparent 26%) 0 0 / 6px 6px, ${a}`
      : a;
    return `<span class="fig-sw${it.unknownColor ? ' unknown' : ''}" style="background: ${bg}" aria-hidden="true"></span>`;
  }
  function figRow(o, d, p) {
    if (!p.it) return `<li class="fig-row hint">${figSwatch(null)}<div class="fig-text"><span class="fig-name">${esc(capF(p.label))}</span><span class="fig-meta">Noch nicht erfasst, als Umriss gezeigt</span></div></li>`;
    const it = p.it, name = capF(it.label), can = figSwappable(p.slot);
    const brand = brandOf(it) || (it.status === 'wunsch' ? 'Wunschliste' : 'Marke offen');
    const meta = [brand, figNote(o, p.slot, it), it.unknownColor ? 'Farbe offen' : ''].filter(Boolean).join(', ');
    const nameHtml = can
      ? `<button class="fig-name" data-a="o.choose" data-d="${d}" data-k="${p.slot}" data-v="liste" aria-label="Andere Teile statt ${esc(name)} ansehen" title="Auswählen">${esc(name)}</button>`
      : `<span class="fig-name">${esc(name)}</span>`;
    const swap = can ? `<button class="fig-swap" data-a="o.swap" data-d="${d}" data-k="${p.slot}" aria-label="${esc(name)} tauschen" title="Nur dieses Teil tauschen">${ic('refresh')}</button>` : '';
    const pic = ksThumb(it, ksViewIds(o));
    return `<li class="fig-row${pic ? ' pic' : ''}" data-slot="${p.slot}">${pic || figSwatch(it)}<div class="fig-text">${nameHtml}<span class="fig-meta">${esc(meta)}</span></div>${swap}</li>`;
  }
  // Der Vorschlag als Bild: Figur, Fotos oder Kacheln (2.35 ohne Liste daneben, die steht unter „Teile tauschen“)
  function outfitPic(o, d) {
    const mode = outfitMode();
    if (mode === 'fotos') return photoBoard(o, d);
    if (mode === 'teile') return layout(o, { big: true, swapD: d });
    // Teile an der Figur sind für Maus und Finger; per Tastatur und Vorlesefunktion bedient man die Liste darunter
    const attr = (slot, it) => it && figSwappable(slot) ? `data-a="o.choose" data-d="${d}" data-k="${slot}"` : '';
    // A coat would hide the photographed pieces, so it waits next to the figure until asked for
    const coat = fitCoat(o), bare = coat && !ui.figCoat, f = bare ? fitBare(o) : o;
    return `<div class="fig-stage"><button class="icon-btn fig-big" data-a="fit.zoom" data-d="${d}" aria-haspopup="dialog" aria-label="Figur groß zeigen" title="Groß zeigen">${ic('full')}</button>${FIG.svg(f, { attr, photo: ksCut })}${coat ? `<button class="btn sm quiet fig-coat" data-a="fig.coat" aria-pressed="${!bare}">${bare ? 'Mit Jacke zeigen' : 'Ohne Jacke zeigen'}</button>` : ''}</div>`;
  }
  function fitParts(o, d) {
    const view = FIG ? `<div class="hrow"><span class="hlbl">Ansicht</span>${seg('Ansicht', [['figur', 'Figur']].concat(photoSet() ? [['fotos', 'Fotos']] : [], [['teile', 'Teile']]), outfitMode(), { a: 'o.view' })}</div>` : '';
    return `<ul class="fig-list" aria-label="Teile des Outfits">${FIG.parts(o).map(p => figRow(o, d, p)).join('')}</ul>${view}`;
  }
  // ---------- The figure large (2.36) ----------
  // A tap on the figure on Heute, or on its corner on the outfit page, fills the screen with it. A piece, tapped on the figure or by its
  // name below, shows its photos and details in the dialog above; closing that one leads back here.
  Object.assign(IC, { full: '<path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15"/>', turn: '<path d="M14.6 16.1c3.5-.5 5.9-2.1 5.9-4.1 0-2.5-3.8-4.5-8.5-4.5S3.5 9.5 3.5 12c0 2.2 3 4 7 4.4"/><path d="M7.9 19.3l2.9-2.8-2.7-3"/>' });
  const figz = { el: null, d: '', coat: false };
  function figZoom(d) {
    if (figz.el || !FIG) return;
    const z = figz.el = document.createElement('dialog'); z.className = 'figz'; z.setAttribute('aria-labelledby', 'figz-h'); z.innerHTML = '<div class="figz-in"></div>';
    figz.d = d; figz.coat = false; document.body.appendChild(z); z.addEventListener('close', figzClose); z.showModal(); figzPaint();
  }
  // Also when the browser closes it (back gesture, Escape): the notice moves out before the dialog goes
  function figzClose() {
    const z = figz.el; if (!z) return; figz.el = null; f3End();
    if (z.contains($('#toast'))) $('#rest').after($('#toast'));
    if (z.open) z.close(); z.remove();
  }
  function figzPaint() {
    const z = figz.el; if (!z) return;
    const d = figz.d, today = d === E.today(), worn = wornOn(d), { o, trip } = worn ? { o: E.fromIds(S, worn.items, ctxFor(d)), trip: '' } : dayFit(d); if (!o || !o.bottom) { figzClose(); return; }
    const coat = fitCoat(o), bare = coat && !figz.coat, page = route().top === 'outfit';
    const foot = `${today && !worn && !trip ? `<button class="btn big" data-a="fit.wear" data-d="${d}" data-k="${esc(o.key || '')}">Ziehe ich an</button>` : ''}${page && !trip ? '' : `<button class="btn quiet" data-a="fit.page" data-id="${esc(trip)}">${trip ? 'Zur Reise' : 'Outfit öffnen'}</button>`}`;
    z.firstChild.innerHTML = `<header class="figz-top"><h2 class="figz-h" id="figz-h">${trip ? 'Aus dem Koffer' : 'Outfit für ' + (today ? 'heute' : 'morgen')}</h2><button class="icon-btn" data-a="figz.close" aria-label="Schließen">${ic('x')}</button></header>
      <div class="figz-stage">${FIG.svg(bare ? fitBare(o) : o, { photo: ksCut, attr: (slot, it) => it ? `data-a="fit.part" data-id="${esc(it.id)}"` : '' })}${coat ? `<button class="btn sm quiet figz-coat" data-a="figz.coat" aria-pressed="${!bare}">${bare ? 'Mit Jacke' : 'Ohne Jacke'}</button>` : ''}<button class="icon-btn figz-turn" data-a="figz.turn" aria-label="Figur weiterdrehen" title="Weiterdrehen">${ic('turn')}</button></div>
      <div class="figz-parts" role="group" aria-label="Fotos und Details">${FIG.parts(o).filter(p => p.it).map(p => `<button class="chip" data-a="fit.part" data-id="${esc(p.it.id)}">${esc(capF(p.it.label))}</button>`).join('')}</div>
      ${foot ? `<div class="figz-foot">${foot}</div>` : ''}`;
    ksPaint(); f3Show(bare ? fitBare(o) : o);
  }
  // ---------- The figure to turn (2.37) ----------
  // The large figure becomes a mannequin wearing the outfit, to turn with a finger. figur3d.js (src/3d) loads on first use, calculates in
  // workers on this device and keeps the last figures. Until one is ready, and where the browser has no WebGL 2, the flat figure stays.
  const f3 = { js: null, url: 'figur3d.js', key: '', job: null, view: null, cv: null, up: false, lost: 0, mo: null };
  const f3Stage = () => figz.el && figz.el.querySelector('.figz-stage'), f3Dark = () => document.documentElement.dataset.theme === 'dark';
  function f3Load() {
    return f3.js || (f3.js = new Promise((ok, no) => {
      // The web version has its own file, the single-file versions carry the code as text
      const x = document.getElementById('figur3d-js'), s = document.createElement('script'); if (x) f3.url = URL.createObjectURL(new Blob([x.textContent], { type: 'text/javascript' }));
      s.src = f3.url; s.onload = () => ok(window.Buehne3D); s.onerror = () => { f3.js = null; s.remove(); no(new Error('figur3d.js')); }; document.head.append(s);
    }));
  }
  function f3Bar(v) {
    const st = f3Stage(); if (!st) return; let b = st.querySelector('.figz-bar'); if (v == null) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.className = 'figz-bar'; b.setAttribute('role', 'progressbar'); b.setAttribute('aria-label', 'Figur zum Drehen wird gerechnet'); b.innerHTML = '<i></i>'; st.append(b); }
    b.setAttribute('aria-valuenow', Math.round(v * 100)); b.firstChild.style.transform = `scaleX(${v.toFixed(3)})`;
  }
  // The picture belongs to figz, not to the page: every redraw puts it back in place
  function f3Place(label) {
    const st = f3Stage(); if (!st || !f3.cv) return; if (f3.cv.parentElement !== st) st.prepend(f3.cv);
    if (label) f3.cv.setAttribute('aria-label', label); st.classList.toggle('on', f3.up); if (f3.up) f3.view.malen();
  }
  async function f3Show(o) {
    if (!f3Stage() || f3.off || f3.lost > 2 || !window.WebGL2RenderingContext) return;
    const spec = FIG.spec(o, { photo: ksCut }), key = JSON.stringify(spec), label = FIG.label(o) + ', zum Drehen'; f3Place(label);
    if (key === f3.key) { if (f3.job && f3.job.at != null) f3Bar(f3.job.at); return; }
    f3.key = key; f3.up = false; f3Place(); if (f3.job && f3.job.halt) f3.job.halt();
    const t0 = Date.now(), job = f3.job = { spec, fotos: [], at: null, meld: v => { if (f3.job !== job || Date.now() - t0 < 350) return; job.at = v; f3Bar(v); } }, mine = () => f3.job === job && !!f3Stage();
    try {
      const B3 = await f3Load(); job.worker = f3.url; if (!mine()) return;
      if (!f3.view) {
        const cv = document.createElement('canvas'); cv.className = 'figz-3d'; cv.tabIndex = 0; cv.setAttribute('role', 'img');
        const v = B3.buehne(cv, { ruhig: matchMedia('(prefers-reduced-motion: reduce)').matches, teil: id => { if (item(id)) setTimeout(() => figz.el && pieceOpen(id), 140); }, weg: () => { f3.lost++; f3End(); setTimeout(() => { if (figz.el) figzPaint(); }, 500); } });
        if (!v) { f3.off = true; throw new Error('WebGL 2 fehlt'); } f3.cv = cv; f3.view = v; f3.mo = new MutationObserver(() => v.dunkel(f3Dark())); f3.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      }
      for (const t of spec.tops.concat(spec.bottom || [])) if (t.ph) { const b = await Photos.get(t.ph.key); if (b) job.fotos.push({ key: t.ph.key, kind: t.ph.kind, blob: b }); else t.ph = null; }
      if (!mine()) return; const g = await B3.besorgen(job); if (!mine()) { g.merk(); return; }
      f3Place(label); f3.view.zeig(g.r, f3Dark()); f3.up = true; job.at = null; f3Bar(null); f3Place(); f3.last = { from: g.quelle, ms: g.ms, tris: g.r.parts.reduce((a, p) => a + p.I.length / 3, 0), parts: g.r.parts.length };
      setTimeout(() => g.merk(), 700);
    } catch (e) { if (f3.job === job) { job.at = null; f3Bar(null); f3.err = String((e && e.message) || e); if (f3.err !== 'beendet' && !f3.off) console.warn('Figur 3D:', f3.err); } }
  }
  function f3End() {
    if (f3.job && f3.job.halt) f3.job.halt(); if (f3.view) f3.view.ende(); if (f3.mo) f3.mo.disconnect(); if (f3.cv) f3.cv.remove();
    Object.assign(f3, { key: '', job: null, view: null, cv: null, up: false, mo: null });
  }
  // The kept figures hold colours and photos of the clothes: they go with the photos
  const f3Forget = () => new Promise(res => { try { const r = indexedDB.deleteDatabase('chrisos-figur'); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch (e) { res(); } });
  // After every redraw of the page: another page closes it, a changed piece shows
  const figzTurn = moved => { if (figz.el) { if (moved) figzClose(); else figzPaint(); } };
  // Photos and details of a piece: photographed ones have their own dialog, those of the list this one (the form waits behind „Bearbeiten“)
  function pieceOpen(id) {
    const it = item(id); if (!it) return; if (it.ks && KS.V && KS.V.items.get(it.ks)) { ksItem(it.ks); return; }
    const L = [['Marke', brandOf(it)], ['Nummer', (it.nos || []).join(', ')], ['Farbe', it.unknownColor ? '' : it.colorName], ['Muster', it.pattern && it.pattern !== 'uni' ? it.pattern : ''], ['Material', (it.material || []).join(', ')], ['Struktur', it.texture], ['Passform', it.fit], ['Anzahl', it.qty > 1 ? String(it.qty) : ''], ['Notiz', it.notes]].filter(x => x[1]);
    openDialog(`${dlgHead(capF(it.label))}<div class="piece-art">${art(it)}</div>${Photos.url(it.id) ? '' : '<p class="small muted piece-no">Noch kein Foto</p>'}
      <dl class="ks-dl piece-dl">${L.map(([k, v]) => `<dt>${k}</dt><dd>${esc(capF(v))}</dd>`).join('')}</dl>
      <div class="sheet-foot"><button class="btn quiet" data-a="item.edit" data-id="${esc(it.id)}">${ic('edit')}Bearbeiten</button><button class="btn" data-a="dlg.close">Fertig</button></div>`);
  }
  Object.assign(A, {
    'fit.zoom': el => figZoom(el.dataset.d),
    'fit.part': el => pieceOpen(el.dataset.id),
    'fit.wear': el => { figzClose(); A.wear(el); },
    'fit.page': el => { const id = el.dataset.id, tom = figz.d !== E.today(); figzClose(); if (id) ui.tripSel = id; else ui.oday = tom ? 'morgen' : 'heute'; location.hash = id ? '#/outfit/reisen' : '#/outfit'; },
    'figz.close': () => figzClose(),
    'figz.coat': () => { figz.coat = !figz.coat; figzPaint(); },
    'figz.turn': () => { if (f3.view) f3.view.weiter(); },
    'fig.coat': () => { ui.figCoat = !ui.figCoat; render(); },
    'o.view': el => { const v = el.dataset.v; if (photoSet()) S.settings.outfitViewKs = v; else S.settings.outfitView = v === 'teile' ? 'teile' : 'figur'; save(true); render(); }
  });
  // ---------- Ende Ankleide-Figur ----------
