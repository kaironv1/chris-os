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
  Object.assign(IC, { full: '<path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15"/>' });
  const figz = { el: null, d: '', coat: false };
  function figZoom(d) {
    if (figz.el || !FIG) return;
    const z = figz.el = document.createElement('dialog'); z.className = 'figz'; z.setAttribute('aria-labelledby', 'figz-h'); z.innerHTML = '<div class="figz-in"></div>';
    figz.d = d; figz.coat = false; document.body.appendChild(z); z.addEventListener('close', figzClose); z.showModal(); figzPaint();
  }
  // Also when the browser closes it (back gesture, Escape): the notice moves out before the dialog goes
  function figzClose() {
    const z = figz.el; if (!z) return; figz.el = null;
    if (z.contains($('#toast'))) $('#rest').after($('#toast'));
    if (z.open) z.close(); z.remove();
  }
  function figzPaint() {
    const z = figz.el; if (!z) return;
    const d = figz.d, today = d === E.today(), worn = wornOn(d), { o, trip } = worn ? { o: E.fromIds(S, worn.items, ctxFor(d)), trip: '' } : dayFit(d); if (!o || !o.bottom) { figzClose(); return; }
    const coat = fitCoat(o), bare = coat && !figz.coat, page = route().top === 'outfit';
    const foot = `${today && !worn && !trip ? `<button class="btn big" data-a="fit.wear" data-d="${d}" data-k="${esc(o.key || '')}">Ziehe ich an</button>` : ''}${page && !trip ? '' : `<button class="btn quiet" data-a="fit.page" data-id="${esc(trip)}">${trip ? 'Zur Reise' : 'Outfit öffnen'}</button>`}`;
    z.firstChild.innerHTML = `<header class="figz-top"><h2 class="figz-h" id="figz-h">${trip ? 'Aus dem Koffer' : 'Outfit für ' + (today ? 'heute' : 'morgen')}</h2><button class="icon-btn" data-a="figz.close" aria-label="Schließen">${ic('x')}</button></header>
      <div class="figz-stage">${FIG.svg(bare ? fitBare(o) : o, { photo: ksCut, attr: (slot, it) => it ? `data-a="fit.part" data-id="${esc(it.id)}"` : '' })}${coat ? `<button class="btn sm quiet figz-coat" data-a="figz.coat" aria-pressed="${!bare}">${bare ? 'Mit Jacke' : 'Ohne Jacke'}</button>` : ''}</div>
      <div class="figz-parts" role="group" aria-label="Fotos und Details">${FIG.parts(o).filter(p => p.it).map(p => `<button class="chip" data-a="fit.part" data-id="${esc(p.it.id)}">${esc(capF(p.it.label))}</button>`).join('')}</div>
      ${foot ? `<div class="figz-foot">${foot}</div>` : ''}`;
    ksPaint();
  }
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
    'fig.coat': () => { ui.figCoat = !ui.figCoat; render(); },
    'o.view': el => { const v = el.dataset.v; if (photoSet()) S.settings.outfitViewKs = v; else S.settings.outfitView = v === 'teile' ? 'teile' : 'figur'; save(true); render(); }
  });
  // ---------- Ende Ankleide-Figur ----------
