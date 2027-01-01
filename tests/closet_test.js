/* Version 2.27: fotografierter Kleiderschrank, reine Logik (src/closet.js) mit erfundenen Daten. */
const assert = require('assert'), C = require('../src/closet.js'), E = require('../src/engine.js'), { pack } = require('./closet_fixture.js');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };
const files = p => new Set(p.medien.map(m => m.path)), ids = r => r.list.map(o => o.id);
(async () => {
  // 1. Prüfung des Pakets
  let p = pack(), r = C.check(p, files(p));
  eq(r.err, []); eq([r.counts.items, r.counts.rated, r.counts.photos, r.counts.keep, r.counts.tryOn, r.counts.drop, r.counts.core, r.counts.purchase], [12, 10, 30, 8, 1, 1, 5, 1]);
  const f = files(p); f.delete('fotos/03C.jpg'); r = C.check(p, f); eq(r.missing, ['03C']); eq(r.err, []); ok(r.warn[0].startsWith('1 Foto fehlt'));
  for (const br of [x => { x.outfits[0].slots.top.itemId = '99'; }, x => { x.teile.push(x.teile[0]); }, x => { x.produkte[0].url = 'javascript:alert(1)'; }, x => { x.teile[0].id = '"><img'; }, x => { delete x.outfits[0].slots.bottom; }, x => { delete x.outfits; }]) { const x = pack(); br(x); ok(C.check(x, files(pack())).err.length, br.toString()); }
  const trav = pack(); trav.medien[0].path = '../x.jpg'; ok(C.check(trav, new Set(['../x.jpg', ...files(trav)])).missing.includes('01A'));
  // 2. Filter und Suche
  const c = C.blank(); let V = C.view(p, c); const F = o => ids(C.filter(V, o));
  eq(F({ mode: 'top' }), ['O001', 'O002']); eq(F({ mode: 'core' }).length, 5); eq(F({ mode: 'core', simple: true }), ['O001', 'O002', 'O003', 'O005']);
  eq(F({ mode: 'core', q: '3' }), ['O002', 'O005']); eq(F({ mode: 'core', q: '04' }), ['O002', 'O005'], 'Wechselpaar'); eq(F({ mode: 'alle', q: '04' }).length, 5);
  eq(F({ mode: 'core', q: 'musterwerk indigo' }), ['O002']); eq(F({ mode: 'core', belt: 'ohne' }), ['O005']); eq(F({ mode: 'alle', belt: 'G2', occ: 'Büro' }).includes('P001'), true);
  eq(F({ mode: 'core', how: 'buttoned_out', sea: 'Kühl' }), ['O003']); eq(F({ mode: 'purchase', buy: 'H1' }), ['N001']); eq(F({ mode: 'core', best: true }).length, 5); eq(F({ mode: 'fav' }), []);
  eq(C.state(V, V.look.get('N001')).st, 'kauf'); eq(C.state(V, V.look.get('T001')).st, 'probe'); eq(C.nextId(V), '13');
  // Ohne Auswahl: was ohne Kauf und ohne Anprobe tragbar ist, das Beste zuerst, passend zur Temperatur des Tages (2.39)
  eq(F({}), ['O001', 'O002', 'O003', 'O004', 'O005', 'P001']); eq(F({ occ: 'Freizeit' }), ['O002', 'O005']); eq(F({ q: 'sakko' }), ['P001']);
  const R = (f, sea) => C.ranked(C.filter(V, f).list, sea).map(o => o.id);
  eq(R({}, 'Kühl'), ['O003', 'O004', 'O001', 'O002', 'O005', 'P001']); eq(R({}, ''), ['O001', 'O002', 'O003', 'O004', 'O005', 'P001']); eq(R({ mode: 'alle' }, 'Warm')[0], 'O005');
  eq([-5, 11, 13.9, 14.1, 20, 21, 35].map(C.seasonOf), ['Kühl', 'Kühl', 'Kühl', 'Übergang', 'Übergang', 'Warm', 'Warm']); eq(C.SEASONS, ['Kühl', 'Übergang', 'Warm']);
  eq([{}, { occ: 'Büro', q: 'x' }, { mode: 'fav' }, { mode: 'alle', item: '03' }, { mode: 'core', sea: 'Warm', best: true }].map(C.active), [0, 0, 0, 1, 3]);
  eq(['Polohemd', 'Polo-Hemd', 'Strickpolo', 'Jeanshemd', 'Hemdjacke', 'Businesshemd'].map(type => C.catOf({ type })), ['Kragenshirt', 'Kragenshirt', 'Kragenshirt', 'Hemd', 'Overshirt', 'Business-Hemd']);
  // 3. Eigene Änderungen liegen über dem Paket und ändern es nicht
  c.edits['03'] = { rating: { enjoyment: 'Gern' } }; c.edits['04'] = { rating: { enjoyment: 'Gern' } }; V = C.view(p, c);
  eq(V.items.get('03').rating.fit, 'Passt perfekt'); eq(V.items.get('03').rating.enjoyment, 'Gern'); eq(p.teile[2].rating.enjoyment, 'Sehr gern'); eq(F({ mode: 'core', best: true }), ['O001', 'O003', 'O004']);
  // 4. Weggegeben: das Wechselteil springt ein, ohne Ersatz verschwindet der Look, in der Merkliste bleibt er
  c.dec['03'] = { v: 'abgegeben', at: '2026-12-02' }; c.fav.O005 = '2026-12-02'; V = C.view(p, c);
  eq(C.state(V, V.look.get('O002')).parts.top.id, '04'); c.dec['04'] = { v: 'aussortieren', at: '2026-12-02' }; V = C.view(p, c);
  eq(C.state(V, V.look.get('O002')).st, 'weg'); eq(F({ mode: 'core' }), ['O001', 'O003', 'O004']); eq(C.filter(V, { mode: 'core' }).off, 2); eq(F({ mode: 'core', all: true }).length, 5); eq(F({ mode: 'fav' }), ['O005']);
  c.dec = {}; c.dec['09'] = { v: 'behalten' }; V = C.view(p, c); eq(C.state(V, V.look.get('T001')).st, 'da');
  // 5. Kauf erst nach Bestätigung vorhanden; Typen zählen über ihre Einzelstücke
  c.items.push({ id: '13', uid: 'a', origin: 'own', kind: 'clothing', type: 'Overshirt', color: 'Oliv', details: {}, rating: null, advice: null }); c.buy.H1 = { at: '2026-12-03', itemId: '13' };
  c.items.push({ id: '14', uid: 'b', origin: 'own', kind: 'clothing', type: 'Businesshemd', color: 'Weiß', typeOf: '12', details: {}, rating: null, advice: null }); V = C.view(p, c);
  eq(C.state(V, V.look.get('N001')).st, 'da'); eq(C.nextId(V), '15'); eq(C.counts(V, V.items.get('12')), false);
  c.items.push({ id: '120', uid: 'z', type: 'Cap', kind: 'cap' }); eq(C.nextId(C.view(p, c)), '121', 'dreistellig'); c.items.pop(); V = C.view(p, c);
  // 6. Neue Vorschläge: keine bekannten Sets, Hemd außen, Businesshemd innen, elastischer Bund ohne Gürtel
  c.items.push({ id: '15', uid: 'c', origin: 'own', kind: 'clothing', type: 'Hemd', color: 'Hellblau', details: {}, rating: null, advice: null }); V = C.view(p, c);
  const known = C.knownSets(V), g = C.propose(V, '15', 12, '2026-12-04'); ok(g.length >= 2, 'Vorschläge ' + g.length); eq(new Set(g.map(x => x.sig)).size, g.length);
  for (const x of g) {
    ok(!known.has(x.sig)); ok(C.usesNo(x, '15')); eq(x.group, 'generated'); ok(['summary', 'collarAndSleeves', 'hemAndLayers', 'belt', 'cap'].every(k => x.styling[k]));
    ok(!C.SLOTS.some(k => ['09', '10'].includes((x.slots[k] || {}).itemId)), 'zu weit oder aussortiert'); if (x.occasion === 'Büro') eq(x.styling.cap, 'Im Büro ohne Cap.');
    if (x.slots.top.itemId === '15') { eq(x.shirtMode, 'buttoned_out'); ok(/außen/.test(x.styling.hemAndLayers)); } if (x.slots.bottom.itemId === '08') ok(/^Ohne Gürtel/.test(x.styling.belt));
  }
  const all = C.sets(V, C.toItem(V.items.get('14')), null, 0); ok(all.length && all.every(x => x.occ === 'Büro' && x.bottom.cat !== 'Jeans'));
  const sty = C.styling(V, [C.toItem(V.items.get('14'))], C.toItem(V.items.get('06')), 'Büro', 'Übergang', []); eq(sty.mode, 'business_tucked'); ok(/in die Hose/.test(sty.text.hemAndLayers));
  const lay = C.styling(V, [C.toItem(V.items.get('15')), C.toItem(V.items.get('05'))], C.toItem(V.items.get('06')), 'Büro', 'Kühl', []); ok(/1 bis 2 cm/.test(lay.text.hemAndLayers) && /allein/.test(lay.text.hemAndLayers));
  const v = C.buyValue(V, 'H1'); ok(v.total >= Math.max(v.office, v.free)); eq(C.buyValue(V, 'S1'), null);
  // 7. Fotoreihen
  let q = C.groupPhotos(['IMG_10.jpg', 'IMG_2.jpg', 'IMG_1.jpg', '79A.jpg', '079_b.png', '80-C.jpg', '79a (1).jpg']);
  eq(q.seq, ['IMG_1.jpg', 'IMG_2.jpg', 'IMG_10.jpg']); eq(q.fixed.map(x => x.id), ['79', '80']); eq(q.fixed[1].slots, { A: null, B: null, C: '80-C.jpg' });
  q = C.groupPhotos(['PXL_20261219_121245366.jpg', 'PXL_20261219_121252268.jpg']); eq(q.fixed, []);
  const seq = ['1', '2', '4', '5', '6']; seq.splice(2, 0, null); eq(C.threes(seq), [{ A: '1', B: '2', C: null }, { A: '4', B: '5', C: '6' }]);
  // 8. Tabelle „Nachträge“: leere Zeilen zählen nicht, eigene Werte sind Konflikte
  const rows = C.readTable([{ name: 'Nachträge', rows: [[], [null, 'Titel'], ['', 'Nr.', 'Kleidungsstück', 'Farbe', 'Marke', 'Größe', 'Passform', 'Qualität', 'Trage ich gern?', 'Eigene Notizen'], ['', '3', 'T-Shirt', 'Ecru', '', '', '', '', 'Geht so'], ['', '16', 'Cap', 'Navy'], ['', '17'], ['', '18']] }]);
  eq(rows.map(x => x.id), ['03', '16']); const d = C.tableDiff(V, rows); eq(d[0].fields.map(x => [x.k, x.clash]), [['color', false], ['enjoyment', true]]); eq(d[1].neu, true);
  const x = (t, b) => `<x:${t} xmlns:x="m" xmlns:r="r">${b}</x:${t}>`, xl = C.zip([['xl/workbook.xml', x('workbook', '<x:sheets><x:sheet name="Nachträge" r:id="R1"/></x:sheets>')], ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="R1" Target="/xl/worksheets/s1.xml"/></Relationships>'], ['xl/worksheets/s1.xml', x('worksheet', '<x:sheetData><x:row r="2">' + ['Nr.', 'Kleidungsstück', 'Farbe'].map((v, i) => `<x:c r="${'BCD'[i]}2" t="inlineStr"><x:is><x:t>${v}</x:t></x:is></x:c>`).join('') + '</x:row><x:row r="3"><x:c r="B3"><x:v>79</x:v></x:c><x:c r="C3" t="inlineStr"><x:is><x:t>Hemd</x:t></x:is></x:c></x:row></x:sheetData>')]]);
  eq(C.readTable(await require('../src/parser.js').readXlsx(await xl.arrayBuffer())), [{ id: '79', type: 'Hemd' }], 'Tabelle mit Namensraum-Präfix');
  // 9. Export, Zusammenführen ohne Dubletten, Nummernkonflikt
  const inc = C.exportState(c).closet, z = C.blank(); let V2 = C.view(p, z); let m = C.mergeState(V2, inc); eq(m.n.items, 3); eq(z.buy.H1.itemId, '13'); eq(z.fav, { O005: '2026-12-02' });
  V2 = C.view(p, z); m = C.mergeState(V2, inc); eq(m.n.items + m.n.fav + m.n.edits + m.n.buy, 0); eq(z.items.length, 3);
  const y = C.blank(); y.items.push({ id: '13', uid: 'fremd', type: 'Cap', kind: 'cap' }); m = C.mergeState(C.view(p, y), inc); ok(m.map['13'] && m.map['13'] !== '13'); eq(y.buy.H1.itemId, m.map['13']); eq(y.items.length, 4); eq(new Set(y.items.map(i => i.id)).size, 4);
  eq(C.readFavs('O001; N001, N002', 1, V), { ok: ['O001', 'P001'], lost: ['N002'] }); eq(C.readFavs('N001', 2, V).ok, ['N001']);
  // 10. Brücke zu den Tagesvorschlägen: umkehrbar, ohne Dubletten
  const S = { settings: { week: {}, winterBelow: 5, coatBelow: 12 }, wardrobe: { items: [{ id: 'k1', role: 'tee', status: 'aktiv' }, { id: 'k2', role: 'shoes', status: 'aktiv' }, { id: 'k3', role: 'tee', status: 'aussortiert' }], wear: [], outfits: [] } };
  const old = JSON.stringify(S.wardrobe.items); c.use = true; C.bridge(S, V); C.bridge(S, V);
  eq(S.wardrobe.items.filter(i => i.ks).length, 15); eq(S.wardrobe.items.slice(0, 3).map(i => i.status), ['ruht', 'aktiv', 'aussortiert']);
  const st = id => S.wardrobe.items.find(i => i.ks === id).status; eq([st('01'), st('09'), st('10'), st('12')], ['aktiv', 'aktiv', 'ruht', 'ruht']);
  const idx = new Map(); C.curated(V, idx); ok(idx.has('ks-04+ks-02|ks-07') && idx.has('ks-03+ks-02|ks-07') && !idx.has('ks-04+H1|ks-07'));
  E.setCurated(x => C.curated(V, x)); const sug = E.suggest(S, { date: '2026-12-07', occasion: 'smart', effT: 12, tOut: 12, tDay: 12, rain: 0 }); ok(sug.fav.key.includes('ks-')); E.setCurated(null);
  c.use = false; C.bridge(S, V); eq(JSON.stringify(S.wardrobe.items.filter(i => !i.ks)), old, 'alte Liste unverändert'); ok(S.wardrobe.items.filter(i => i.ks).every(i => i.status === 'ruht'));
  // 11. CSV und ZIP
  const t = C.csv(V, C.filter(V, { mode: 'core' }).list); eq(t.split('\r\n').length, 6); ok(t.includes('Tipp: G2') && !t.includes('→')); ok(C.csv(V, [Object.assign({}, V.look.get('O001'), { title: '=1+1' })]).includes('"\'=1+1"'));
  const blob = C.zip([['a/ä.txt', 'Grüße'], ['b.bin', new Uint8Array([1, 2, 3])]]), un = await C.unzip(blob); eq(un.names, ['a/ä.txt', 'b.bin']); eq(await un.text('a/ä.txt'), 'Grüße'); eq([...(await un.bytes('b.bin'))], [1, 2, 3]);
  await assert.rejects(C.unzip(new Blob(['kein zip'])), /keine ZIP/);
  console.log('closet_test: ' + n + ' Prüfungen in Ordnung');
})().catch(e => { console.error(e); process.exit(1); });
