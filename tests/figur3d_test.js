/* Figur in 3D (2.37), ohne Browser: jede Art von Teil in den Weiten, die es gibt, dazu Lagen übereinander, Fotos und Zubehör.
   Geprüft wird, dass alle Zahlen gültig sind, jedes Teil dort sitzt, wo es hingehört, keine Lage durch die darüber ragt, dieselbe
   Beschreibung dieselbe Figur ergibt und mehrere Worker zusammen dasselbe rechnen wie einer. Alle Teile sind erfunden. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..');
for (const n of ['form', 'schnitt', 'foto', 'bild', 'oben', 'unten', 'dazu', 'figur']) vm.runInThisContext(fs.readFileSync(path.join(root, 'src/3d', n + '.js'), 'utf8'), n + '.js');
const Figure = require('../src/figure.js'), G = Figur3D, t0 = Date.now(); let checks = 0, bad = 0;
const ok = (c, m) => { checks++; if (!c) { bad++; console.log('FEHLER:', m); } };

// ---------- Kleiderschrank ----------
let nr = 0; const t = (cat, label, o) => Object.assign({ id: 'x' + ++nr, cat, label: label || cat, hex: '#5C6B52', fit: 'Regular' }, o);
const jeans = f => t('Jeans', 'Jeans', { hex: '#2F4160', fit: f || 'Regular' }), schuh = () => t('Sneaker'), o = (tops, more) => Object.assign({ tops, bottom: jeans(), shoes: schuh(), acc: [] }, more);
const F = {
  'T-Shirt': o([t('T-Shirt')]), 'T-Shirt eng': o([t('T-Shirt', '', { fit: 'Slim', print: true })], { bottom: jeans('Slim') }), 'T-Shirt weit': o([t('T-Shirt', '', { fit: 'Oversized' })], { bottom: jeans('Relaxed') }), Longsleeve: o([t('T-Shirt', 'Longsleeve')]), Polo: o([t('Kragenshirt')], { bottom: jeans('Tapered') }),
  Hemd: o([t('Hemd', '', { pattern: 'gestreift', hex2: '#223344' })]), 'Hemd in der Hose': o([t('Business-Hemd')], { bottom: t('Stoffhose', 'Anzughose'), shoes: t('Business-Schuhe'), acc: [t('Gürtel')] }), 'Hemd offen': o([t('T-Shirt'), t('Hemd', '', { pattern: 'kariert' })], { open: true }),
  Overshirt: o([t('Overshirt')], { shoes: t('Stiefel') }), 'Overshirt offen': o([t('T-Shirt'), t('Overshirt', '', { fit: 'leicht oversized' })], { open: true }),
  Pullover: o([t('Hemd'), t('Pullover')]), 'V-Ausschnitt': o([t('Business-Hemd'), t('Pullover', 'V-Ausschnitt')]), Rollkragen: o([t('Pullover', 'Rollkragen', { texture: 'grob' })]), Hoodie: o([t('T-Shirt'), t('Pullover', 'Hoodie')]), Troyer: o([t('Pullover', 'Troyer')]), 'Pullover weit': o([t('Pullover', '', { fit: 'Oversized' })]),
  Cardigan: o([t('T-Shirt'), t('Cardigan')]), Sakko: o([t('Business-Hemd'), t('Sakko')], { bottom: t('Stoffhose', 'Anzughose'), shoes: t('Loafer') }), 'Sakko über Shirt': o([t('T-Shirt'), t('Sakko')]),
  Jeansjacke: o([t('T-Shirt'), t('Jacke', 'Jeansjacke')]), Bomber: o([t('T-Shirt'), t('Jacke', 'Bomberjacke')]), Fieldjacket: o([t('Hemd'), t('Jacke', 'Fieldjacket')]), Steppjacke: o([t('T-Shirt'), t('Jacke', 'Steppjacke')]), Lederjacke: o([t('Jacke', 'Lederjacke')]),
  Mantel: o([t('Pullover', 'Rollkragen')], { outer: t('Mantel', 'Wollmantel') }), Trench: o([t('Hemd'), t('Pullover')], { outer: t('Mantel', 'Trenchcoat') }), Daunen: o([t('T-Shirt'), t('Pullover', 'Hoodie')], { outer: t('Winterjacke', 'Daunenjacke'), acc: [t('Schal', '', { pattern: 'kariert' }), t('Mütze')] }), Parka: o([t('T-Shirt'), t('Pullover')], { outer: t('Winterjacke', 'Parka') }),
  'Mantel angedeutet': o([t('T-Shirt'), t('Pullover')], { outerHint: 'Mantel' }), 'Winterjacke angedeutet': o([t('T-Shirt'), t('Overshirt')], { open: true, outerHint: 'Winterjacke' }), 'vier Lagen': o([t('T-Shirt'), t('Hemd'), t('Sakko')], { outer: t('Mantel') }),
  'Hemd unter Bomber': o([t('Hemd'), t('Jacke', 'Bomberjacke')]), 'Polo unter Lederjacke': o([t('Kragenshirt'), t('Jacke', 'Lederjacke')]), 'Hemd unter Rollkragen': o([t('Hemd'), t('Pullover', 'Rollkragen')]), 'Hemd unter Troyer': o([t('Hemd'), t('Pullover', 'Troyer')]), 'Polo unter Pullover': o([t('Kragenshirt'), t('Pullover')]), 'Hemd unter Hoodie': o([t('Hemd'), t('Pullover', 'Hoodie')]), 'Hoodie unter Jeansjacke': o([t('T-Shirt'), t('Pullover', 'Hoodie'), t('Jacke', 'Jeansjacke')]),
  Shorts: o([t('T-Shirt', '', { pattern: 'gepunktet' })], { bottom: t('Stoffhose', 'Shorts'), acc: [t('Kappe'), t('Uhr')] }), 'ohne Schuhe': o([t('T-Shirt')], { shoes: null }), 'ohne Oberteil': o([], {}), Cord: o([t('Overshirt', '', { texture: 'Cord' })], { bottom: t('Stoffhose', 'Cordhose', { fit: 'Relaxed' }), shoes: t('Business-Schuhe') })
};

// Erfundene Freisteller: ein Umriss wie an der flachen Figur, dazu Streifen; „kasten“ ist nur ein Rechteck und darf nichts kaputt machen
function bildchen(kind, kasten) {
  const D = new Uint8ClampedArray(800 * 1600 * 4), lin = (T, y) => { if (y <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (y <= T[i][0]) return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (y - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return T[T.length - 1][1]; };
  const innen = (x, y) => { x = Math.abs(x); if (kasten) return kind === 'hose' || kind === 'shorts' ? x < 17 && y > 84 && y < 190 : x < 23 && y > 42 && y < 105; if (kind === 'hose' || kind === 'shorts') return y > 85 && y < (kind === 'hose' ? 189 : 136) && x < lin([[85, 16], [100, 18], [140, 16.5], [190, 15.5]], y) && x > lin([[108, 0], [121, 2.6], [156, 4], [190, 5]], y); const rumpf = y < 100.5 && x < lin([[43, 17], [58, 18], [81, 17.2], [100, 17.8]], y) && y > lin([[0, 43.5], [6.4, 43], [6.6, 38], [16, 41.5]], x), a = kind === 'kurz' ? 62 : 105, arm = y > 42 && y < a && x < lin([[42, 18], [46, 23], [62, 26], [105, 31.5]], y) && x > lin([[43, 14], [56, 17.6], [80, 20], [105, 25]], y); return rumpf || arm; };
  for (let j = 0; j < 1600; j++) for (let i = 0; i < 800; i++) { const x = (i + 0.5) / 8 - 50, y = (j + 0.5) / 8, k = (j * 800 + i) * 4; if (!innen(x, y)) continue; const s = y % 4 < 1.4; D[k] = s ? 40 : 214; D[k + 1] = s ? 60 : 200; D[k + 2] = s ? 100 : 176; D[k + 3] = 255; } return D;
}
const FOTO = {}; for (const [k, kind, kasten] of [['kurz', 'kurz'], ['lang', 'lang'], ['hose', 'hose'], ['shorts', 'shorts'], ['kasten', 'lang', true], ['kastenhose', 'hose', true]]) FOTO[k] = Foto3D.read(bildchen(kind, kasten), kind);
const mitFoto = (x, ph) => ({ o: x, photo: it => (ph[it.cat] ? { key: ph[it.cat], kind: FOTO[ph[it.cat]].kind } : null) });
const P = { 'Foto T-Shirt und Hose': mitFoto(o([t('T-Shirt')]), { 'T-Shirt': 'kurz', Jeans: 'hose' }), 'Foto Pullover über Hemd': mitFoto(o([t('Hemd'), t('Pullover')]), { Hemd: 'lang', Pullover: 'lang', Jeans: 'hose' }), 'Foto Overshirt': mitFoto(o([t('Overshirt')]), { Overshirt: 'lang', Jeans: 'shorts' }), 'Foto Kurzarmhemd': mitFoto(o([t('Hemd')]), { Hemd: 'kurz' }), 'Foto Longsleeve': mitFoto(o([t('T-Shirt')]), { 'T-Shirt': 'lang', Jeans: 'hose' }), 'Foto nur ein Rechteck': mitFoto(o([t('T-Shirt'), t('Sakko')]), { 'T-Shirt': 'kasten', Sakko: 'kasten', Jeans: 'kastenhose' }) };

// ---------- Prüfen ----------
const teile = (spec, photos) => { const J = G.jobs(G.plan(spec, photos)), L = []; for (const j of J) for (const p of j.fn(G.env({}))) L.push(Object.assign(p, { k: j.k })); return L; };
const kasten = L => { const b = [99, 999, 99, -99, -99, -99]; for (const p of L) for (let i = 0; i < p.pos.length; i += 3) for (let c = 0; c < 3; c++) { const v = p.pos[i + c]; if (v < b[c]) b[c] = v; if (v > b[c + 3]) b[c + 3] = v; } return b; };
/* Ragt eine innere Lage durch die äußere? Zu jedem Punkt innen der nächste Punkt außen: Liegt er vor dessen Fläche und schaut selbst nach
   außen, ist er zu sehen, wo er nicht zu sehen sein darf. An Kanten (Hals, Saum, Vorderkante) darf er: dort zählt nichts */
function durch(A, B, bis) {
  const Z = new Map(), key = (x, y, z) => ((x / 1.5 | 0) + 64) + 128 * (((y / 1.5) | 0) + 256 * ((z / 1.5 | 0) + 64)), add = p => { for (let i = 0; i < p.pos.length / 3; i++) { if (p.ex[i * 4 + 3] > 0.5) continue; const k = key(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]); (Z.get(k) || Z.set(k, []).get(k)).push(p, i); } };
  B.forEach(add); let n = 0, m = 0, worst = 0, wo = ''; const K = new Set(), kk = (x, y, z) => ((x / 2.4 | 0) + 64) + 128 * (((y / 2.4) | 0) + 256 * ((z / 2.4 | 0) + 64));
  for (const p of B) for (let i = 0; i < p.pos.length / 3; i++) if (p.ex[i * 4 + 1] === -0.2) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) K.add(kk(p.pos[i * 3] + a * 2.4, p.pos[i * 3 + 1] + b * 2.4, p.pos[i * 3 + 2] + c * 2.4)); // Kanten tragen dieses Zeichen (cloth in schnitt.js)
  for (const p of A) for (let i = 0; i < p.pos.length / 3; i++) {
    if (p.ex[i * 4 + 3] > 0.5) continue; const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2]; if (y > bis || K.has(kk(x, y, z))) continue; let best = 1.44, q = null, k = 0; // nur in 1,2 cm Umkreis
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const L = Z.get(key(x + a * 1.5, y + b * 1.5, z + c * 1.5)); if (!L) continue; for (let e = 0; e < L.length; e += 2) { const g = L[e], j = L[e + 1], d = (g.pos[j * 3] - x) ** 2 + (g.pos[j * 3 + 1] - y) ** 2 + (g.pos[j * 3 + 2] - z) ** 2; if (d < best) { best = d; q = g; k = j; } } }
    if (!q) continue; n++; const N = [q.nrm[k * 3], q.nrm[k * 3 + 1], q.nrm[k * 3 + 2]], d = (x - q.pos[k * 3]) * N[0] + (y - q.pos[k * 3 + 1]) * N[1] + (z - q.pos[k * 3 + 2]) * N[2]; if (d > 0.12 && d * d > best * 0.4 && p.nrm[i * 3] * N[0] + p.nrm[i * 3 + 1] * N[1] + p.nrm[i * 3 + 2] * N[2] > 0.3) { m++; if (d > worst) { worst = d; wo = [x, y, z].map(v => v.toFixed(0)).join('/'); } }
  }
  return { n, m, worst, wo };
}
const nurDiese = process.argv[2], zeig = !!nurDiese;
function pruefe(name, spec, photos) {
  const L = teile(spec, photos), T = spec.tops.concat(spec.outer || []); let kaputt = 0; for (const p of L) { for (const A of [p.pos, p.nrm, p.uv, p.at, p.ex]) for (let i = 0; i < A.length; i++) if (!Number.isFinite(A[i])) kaputt++; for (const i of p.idx) if (!(i >= 0 && i < p.pos.length / 3)) kaputt++; } ok(!kaputt, `${name}: ${kaputt} kaputte Zahlen`);
  const b = kasten(L); ok(b[1] > -0.7 && b[4] > 183 && b[4] < 190 && b[0] > -47 && b[3] < 47 && b[2] > -30 && b[5] < 32, `${name}: Maße ${b.map(v => v.toFixed(0))}`);
  const von = id => L.filter(p => p.id === id); for (const x of T.concat(spec.bottom || [], spec.shoes || [])) ok(von(x.id).some(p => p.idx.length > 200), `${name}: ${x.role} fehlt`);
  const tris = L.reduce((a, p) => a + p.idx.length / 3, 0); ok(tris > 60000 && tris < 260000, `${name}: ${tris} Dreiecke`);
  // Lage für Lage: innen darf außen nicht durchstoßen
  const paare = []; T.forEach((x, i) => { if (i) paare.push([T[i - 1], x]); }); if (T.length && spec.bottom && !T[0].tucked) paare.push([spec.bottom, T[0]]); if (spec.shoes && spec.bottom) paare.push([spec.shoes, spec.bottom]);
  for (const [i, a] of paare) { const r = durch(von(i.id), von(a.id), i.type === 'kapuze' ? 129 : 999), // die Kapuze hängt außen über der Jacke
    grenze = i.role === 'shoes' ? 0.004 : 0.012; if (zeig) console.log(' ', i.role, 'unter', a.role, `${r.m} von ${r.n}, höchstens ${r.worst.toFixed(2)} cm bei ${r.wo}`); ok(r.n < 60 || r.m / r.n < grenze || r.m < 12, `${name}: ${i.role} ragt durch ${a.role}, ${r.m} von ${r.n} Punkten, höchstens ${r.worst.toFixed(2)} cm bei ${r.wo}`); }
  // Der Kragen darunter steckt im Bündchen, im Rollkragen oder unter dem Stehkragen und liegt nicht außen auf
  const Q = G.plan(spec, photos).tops; Q.forEach((a, i) => {
    const e = Q[i - 1]; if (!e || a.ghost || e.type === 'kapuze' || !['bund', 'vbund', 'steh', 'roll', 'kapuze'].includes(a.c.collar)) return; let n = 0, worst = 0;
    for (const p of von(e.id)) for (let k = 0; k < p.pos.length / 3; k++) { const x = p.pos[k * 3], y = p.pos[k * 3 + 1], z = p.pos[k * 3 + 2]; if (y < 140 || p.ex[k * 4 + 3] > 0.5 || Math.min(a.hole(x, y, z), z < 3 ? 99 : a.VX ? Math.abs(x) - a.VX(y) : a.c.front === 'offen' ? Math.abs(x) - a.edge(y, x) : 99) < 0.5) continue; const d = a.f(x, y, z); if (d > 0.3) { n++; worst = Math.max(worst, d); } }
    if (zeig) console.log('  Kragen von', e.role, 'unter', a.role + ':', n, 'Punkte außen, höchstens', worst.toFixed(2), 'cm'); ok(n < 6, `${name}: Kragen von ${e.role} liegt auf ${a.role}, ${n} Punkte, höchstens ${worst.toFixed(2)} cm`);
  });
  // Äußere Lagen drücken nach innen: Hosenfalten bleiben unter dem Hemdsaum, der Pullover unter dem Jackenbund
  const pl = G.plan(spec, photos); for (const e of pl.tops.concat(pl.b || [])) for (const a of e.druck || []) {
    let n = 0, worst = 0; for (const p of von(e.id)) for (let k = 0; k < p.pos.length / 3; k++) { const x = p.pos[k * 3], y = p.pos[k * 3 + 1], z = p.pos[k * 3 + 2]; if (y < a.saum(x, z) + 0.5 || y > 134 || p.ex[k * 4 + 3] > 0.5 || (Math.abs(x) > 16 && Form3D.ARM(Math.abs(x), y, z) < 4) || (e.type === 'kapuze' && z < -9)) continue; const d = a.body(x, y, z); if (d > (a.over ? -0.05 : 0.2)) { n++; worst = Math.max(worst, d); } } // ohne Ärmel, Manschetten und Kapuze; eine verdeckte Lage wirft selbst keine Falten, da zählt jeder Millimeter
    if (zeig) console.log('  Druck von', a.role, 'auf', e.role + ':', n, 'Punkte außen, höchstens', worst.toFixed(2), 'cm'); ok(n < 6, `${name}: ${e.role} drückt durch ${a.role}, ${n} Punkte, höchstens ${worst.toFixed(2)} cm`);
  }
  return L;
}
const zeiten = {};
for (const [name, x] of Object.entries(F)) { if (nurDiese && name !== nurDiese) continue; const t1 = Date.now(); if (zeig) console.log(name); pruefe(name, Figure.spec(x)); zeiten[name] = Date.now() - t1; }
for (const [name, x] of Object.entries(P)) { if (nurDiese && name !== nurDiese) continue; const t1 = Date.now(); if (zeig) console.log(name); const s = Figure.spec(x.o, { photo: x.photo }); pruefe(name, s, FOTO); zeiten[name] = Date.now() - t1; }

if (!nurDiese) {
  // Das Foto kommt an: Auf dem Vorderteil stehen seine Farben, das Muster auf dem Rücken hat denselben Abstand
  const s = Figure.spec(P['Foto T-Shirt und Hose'].o, { photo: P['Foto T-Shirt und Hose'].photo }), L = teile(s, FOTO), m = L.find(p => p.color && p.id === s.tops[0].id), D = m.color.D, S = Schnitt3D, sh = m.sheet;
  const an = (col, u, v) => { const k = (clampI((v - sh.v0) * sh.PY, S.MH) * S.MW + clampI(sh.X(u, col), S.MW)) * 4; return [D[k], D[k + 1], D[k + 2], D[k + 3]]; }, clampI = (v, n) => Math.max(0, Math.min(n - 1, v | 0));
  const wechsel = col => { let n = 0, alt = null; for (let v = 100; v < 130; v += 0.25) { const c = an(col, 5, v)[0] < 130; if (alt != null && c !== alt) n++; alt = c; } return n; }; ok(an(0, 5, 120)[3] > 200, 'vorn liegt das Foto'); ok(Math.abs(wechsel(0) - 15) <= 2, 'Streifen vorn: ' + wechsel(0)); ok(Math.abs(wechsel(1) - 15) <= 2, 'Streifen hinten: ' + wechsel(1));
  // Kurze oder lange Ärmel entscheidet das Foto, nicht der Name
  const tief = name => { const s1 = Figure.spec(P[name].o, { photo: P[name].photo }); let y = 999; for (const p of teile(s1, FOTO)) if (p.id === s1.tops[0].id) for (let i = 0; i < p.pos.length; i += 3) if (Math.abs(p.pos[i]) > 24 && p.pos[i + 1] < y) y = p.pos[i + 1]; return y; }, kz = tief('Foto Kurzarmhemd'), lg = tief('Foto Longsleeve'); ok(kz > 124 && kz < 140, 'Kurzarmhemd endet bei ' + kz.toFixed(0)); ok(lg < 95, 'Longsleeve endet bei ' + lg.toFixed(0));
  // Gleiche Angaben, gleiche Figur; fertig gepackt und mit Verdeckung
  const spec = Figure.spec(F['Overshirt offen']), a = G.build(spec), b = G.build(JSON.parse(JSON.stringify(spec))), gleich = (x, y) => x.parts.length === y.parts.length && x.parts.every((p, i) => Buffer.compare(Buffer.from(p.V), Buffer.from(y.parts[i].V)) === 0 && Buffer.compare(Buffer.from(p.I.buffer), Buffer.from(y.parts[i].I.buffer)) === 0); ok(gleich(a, b), 'zweimal dasselbe');
  ok(a.parts.every(p => p.V.byteLength % 28 === 0 && p.mat && /^#[0-9a-f]{6}$/i.test(p.mat.hex)) && a.maps.every(x => x.D.length === x.w * x.h * 4) && a.feet.length === 8 && Object.keys(a.tiles).length >= 3, 'fertige Figur vollständig');
  // Verteilt auf drei Worker: jeder baut einen Teil, die Raster werden verbunden
  const W = [[], [], []]; G.jobs(G.plan(spec, {})).forEach((j, i) => W[i % 3].push(...j.fn(G.env({})))); const R = W.map(w => Bild3D.raster(w)), M = R[0]; R.slice(1).forEach(x => { for (let i = 0; i < M.length; i++) M[i] |= x[i]; }); W.forEach(w => Bild3D.occlude(w, M));
  const c = [].concat(...W.map(w => G.finish(w).parts)), sort = L => L.map(p => p.slot + p.V.byteLength + Buffer.from(p.V).toString('base64', 0, 6000)).sort().join(); ok(sort(c) === sort(a.parts), 'drei Worker rechnen dasselbe wie einer');
  // Angedeutete Jacke ist nur ein Hauch: kein Schatten auf den Teilen darunter
  const h = G.build(Figure.spec(F['Mantel angedeutet'])); ok(h.parts.some(p => p.ghost && p.id === 'hint') && h.parts.some(p => !p.ghost), 'angedeutete Jacke');
  const lang = Object.entries(zeiten).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k} ${v} ms`).join(', '); console.log(`${checks} Prüfungen, ${Object.keys(F).length + Object.keys(P).length} Outfits in ${Math.round((Date.now() - t0) / 1000)} s, am längsten ${lang}`);
}
if (bad) { console.log(bad + ' Fehler'); process.exit(1); } console.log('OK');
