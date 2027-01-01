/* Chris OS, Figur in 3D: Oberteile (Oben3D). Ein Baukasten: Rumpf und Ärmel aus Weite und Passform, dazu Ausschnitt, Kragen, Vorderkante,
   Bündchen, Taschen und Knöpfe nach der Art des Teils. Maße wie in src/figure.js, Höhen in cm über dem Boden (dort von oben: 194 − y). */
(function (root) {
  'use strict';
  const F = root.Form3D, S = root.Schnitt3D, B = root.Foto3D, { clamp, mix, sstep, smin, loft, noise3 } = F, { TAU, trim, seam } = S;
  const tab = (t, y) => { if (y <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (y <= t[i][0]) return mix(t[i - 1][1], t[i][1], (y - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // ---------- Hilfen ----------
  const onTop = (f, x, z, y0, y1) => { let a = y0, b = y1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (f(x, m, z) < 0) a = m; else b = m; } return (a + b) / 2; };
  const onFront = (f, x, y, back) => { let a = -0.5, b = back ? -34 : 34; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(x, y, m) < 0) a = m; else b = m; } return (a + b) / 2; };
  const settle = (f, p, d) => { const g = [0, 0, 0, 0]; for (let i = 0; i < 6; i++) { F.grad(f, p[0], p[1], p[2], g); const w = (f(p[0], p[1], p[2]) - d) / Math.max(0.5, g[3]); p = [p[0] - g[0] * w, p[1] - g[1] * w, p[2] - g[2] * w]; } return p; };
  const plain = (out, m, uv, o) => S.cloth(out, m, m.P, uv || ((t, x, y, z) => [x + z * 0.5, y, 0, 0]), Object.assign({ thick: 0.02, flat: true }, o || {}));
  const line = pts => { const k = [0, 1, 2].map(c => F.curve(pts.map((p, i) => [i / (pts.length - 1), p[c]]))); return s => k.map(g => g(s)); };
  const turn = m => { for (let k = 0; k < m.T.length; k += 3) { const t = m.T[k]; m.T[k] = m.T[k + 1]; m.T[k + 1] = t; } return m; };
  // Zeigt die Außenseite eines Gitters nach außen? Sonst umdrehen
  const face = (m, dir) => { const N = F.normals(m); let s = 0; for (let i = 0; i < N.length; i += 3) { const d = dir(m.P[i], m.P[i + 1], m.P[i + 2]); s += N[i] * d[0] + N[i + 1] * d[1] + N[i + 2] * d[2]; } return s < 0 ? turn(m) : m; };
  const wild = (list, seed, m, both) => { const r = F.rng(seed), o = []; for (const s of both ? [1, -1] : [1]) for (const c of list) { const j = k => (r() - 0.5) * k; o.push([s * (c[0] + j(1.8)), c[1] + j(2.4), s * (c[2] + j(1.8)), c[3] + j(2.4), c[4] * (0.85 + r() * 0.35), c[5] * m * (0.65 + r() * 0.7)]); } return o; };

  // ---------- Halsausschnitt: eine geschlossene Linie auf dem Stoff, für Loch, Bündchen und Kragen. Winkel 0 vorn, π hinten ----------
  const radius = (g, cz, w, y, r1) => { const s = Math.sin(w), c = Math.cos(w); let a = 1, b = r1 || 26; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (g(m * s, y, cz + m * c) < 0) a = m; else b = m; } return (a + b) / 2; };
  const halsR = (cz, w, y) => radius(F.HALS, cz, w, Math.min(y, 160.4), 12);
  // Vorn gelten Breite und Tiefe (a, b), hinten die Höhe im Nacken (nb): Dort ist der Stoff so steil, dass die Tiefe nichts festlegt
  function rimOf(f, a, b, cz, nb) {
    const n = 48, R = new Float64Array(n + 1), Y = new Float64Array(n + 1), top = (w, r) => onTop(f, r * Math.sin(w), cz + r * Math.cos(w), 138, 160), y90 = top(Math.PI / 2, a);
    for (let i = 0; i <= n; i++) { const w = Math.PI * i / n; if (i <= n / 2) { R[i] = 1 / Math.hypot(Math.sin(w) / a, Math.cos(w) / b); Y[i] = top(w, R[i]); } else { Y[i] = mix(y90, nb, 0.5 - 0.5 * Math.cos((w - Math.PI / 2) * 2)); R[i] = radius(f, cz, w, Y[i]); } }
    for (const T of [R, Y]) for (let k = 0; k < 2; k++) { const Q = T.slice(); for (let i = n / 2 - 4; i < n; i++) T[i] = (Q[i - 1] + 2 * Q[i] + Q[i + 1]) / 4; }
    const at = w => { w = Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) / Math.PI * n; const i = Math.min(w | 0, n - 1), t = w - i; return [mix(R[i], R[i + 1], t), mix(Y[i], Y[i + 1], t)]; };
    return { cz, a, b, at, y0: Y[0], point: (w, d) => { const q = at(w); return settle(f, [q[0] * Math.sin(w), q[1], cz + q[0] * Math.cos(w)], d || 0); },
      hole: (x, y, z) => { const w = Math.atan2(x, z - cz), q = at(w), r = Math.hypot(x, z - cz) - q[0], k = sstep(1.1, 1.9, Math.abs(w)); return k ? mix(r, (q[1] - y) * 0.8, k) : r; } };
  }
  // Auf der Fläche in Richtung dir gehen, s cm weit
  function walk(f, p, dir, s) { const g = [0, 0, 0, 0], n = Math.max(1, Math.ceil(Math.abs(s) / 0.7)); for (let i = 0; i < n; i++) { F.grad(f, p[0], p[1], p[2], g); const d = dir[0] * g[0] + dir[1] * g[1] + dir[2] * g[2], t = norm([dir[0] - g[0] * d, dir[1] - g[1] * d, dir[2] - g[2] * d]); p = settle(f, p.map((v, k) => v + t[k] * s / n), 0); } return p; }

  // ---------- Schnitt: Rumpf bei Weite 0,4 [Höhe, Mitte x, Mitte z, halbe Breite, halbe Tiefe]; mehr Weite kommt ringsum dazu ----------
  const BASE = [[84, 0, -0.6, 17.7, 13.0], [93, 0, -0.6, 17.6, 12.9], [100, 0, -0.5, 17.4, 12.7], [113, 0, 0, 16.9, 12.2], [128, 0, 0.1, 17.1, 12.6], [135, 0, 0, 17.6, 12.9], [140, 0, -0.2, 18.0, 12.4], [145, 0, -0.8, 18.3, 11.3], [148.9, 0, -1.4, 17.6, 9.5], [151.2, 0, -1.7, 15.6, 8.1], [153.1, 0, -1.9, 12.8, 7.4], [154.9, 0, -1.9, 9.9, 7.1], [156.4, 0, -1.7, 8.2, 6.9], [157.6, 0, -1.5, 7.4, 6.8], [158.4, 0, -1.3, 7.1, 6.7]];
  // Faltenbilder im Stoff [u0, v0, u1, v1, Breite, Höhe]
  const FB = { eng: [[17, 130, 7, 139, 1.2, 0.45], [18, 125, 6, 131, 1.3, 0.5], [7, 127, 4.5, 96, 1.7, 0.6], [13, 122, 11, 94, 1.9, 0.6], [2, 116, 0.5, 95, 1.6, 0.35], [36, 128, 33, 94, 2, 0.5]], weit: [[21, 129, 12, 139, 1.3, 1.08], [22, 124, 11, 131, 1.5, 1.16], [14, 125, 16, 89, 2.1, 1.24], [21, 119, 21.5, 88, 2.3, 1.7], [9.6, 113, 9.2, 88, 1.6, 0.85], [31, 128, 42, 138, 1.4, 1.08], [31, 122, 45, 129, 1.6, 1.24], [40, 131, 37, 88, 2.4, 1.7], [47, 127, 48, 88, 2.2, 1.16], [29, 115, 29.5, 88, 2.2, 1.4], [33, 113, 49, 108, 1.7, 0.78]], lang: [[8, 100, 9, 56, 2.6, 1.1], [17, 104, 19, 56, 3, 1.4], [26, 106, 27, 56, 3, 1.6], [38, 104, 39, 56, 2.8, 1.4], [49, 102, 49, 56, 2.6, 1.0]] };
  const FA = [[4, 141, 11, 129, 1.4, 0.84], [13, 135, 3, 124, 1.5, 0.96], [15, 121, 2, 127, 1.3, 1.08], [16.5, 117, 0, 118, 1.3, 1.2], [15, 113, 1, 108, 1.3, 1.14], [12, 107, -3, 103, 1.2, 0.84], [-8, 109, 6, 101, 1.3, 0.9], [-14, 104, -3, 98, 1.2, 0.84], [14, 101, 0, 96.5, 1.1, 0.72], [-5, 125, -14, 117, 1.5, 0.96], [-4, 113, -15, 108, 1.4, 0.96], [-6, 138, -13, 128, 1.6, 0.84]];
  const FK = [[3, 145, 9, 134, 1.3, 0.5], [12, 141, 4, 133, 1.2, 0.45], [-5, 144, -11, 134, 1.4, 0.5]];

  // ---------- Arten ----------
  const EDGE = { hemd: [[84, 8.6], [88, 8.3], [100, 7.4], [115, 6.4], [130, 5.7], [142, 5.3], [149, 5.6], [156, 7.0]], jacke: [[84, 7.0], [96, 6.2], [112, 5.2], [130, 4.6], [146, 4.4], [156, 5.6]], mantel: [[50, 12.4], [70, 11.2], [92, 9.4], [117.6, 6.6], [135, 5.6], [152.8, 5.2], [157, 6.4]], winter: [[70, 9.2], [92, 7.6], [115, 6.0], [135, 5.0], [156, 5.4]] };
  // hem: Saum Mitte und Seite, end: Ärmelende, neck: Halsloch [halbe Breite, halbe Tiefe, Mitte z], loose: Spiel für Falten
  const ART = {
    tee: l => { const lang = l.type === 'lang', big = l.drop > 1; return { hem: [93.4 - (big ? 1.8 : 0), 93.7 - (big ? 1.8 : 0)], end: lang ? 93.4 : big ? 121 : 132.2, cuff: lang ? 'rib' : 'naht', cuffTo: 88.7, se: lang ? 0 : 0.62, neck: [9.0, 8.0, -0.6, 153.5], collar: 'bund', loose: 0.75, bend: 0.16, fb: 'eng', fm: 1, thick: 0.22, fabric: 'jersey' }; },
    polo: () => ({ hem: [93.2, 93.6], end: 132.4, cuff: 'naht', se: 0.55, neck: [8.0, 7.7, -0.8, 153.6], collar: 'polo', op: 0.75, loose: 0.7, bend: 0.2, fb: 'eng', fm: 0.9, thick: 0.24, fabric: 'pique', leiste: 136.6, knopf: [145.6, 140.4] }),
    shirt: l => ({ hem: l.tucked ? [104.5, 104.5] : [89.4, 93.6], end: 88.6, cuff: 'hemd', se: 0, neck: l.open ? [8.8, 10.8, -0.9, 153.9] : [7.7, 7.7, -0.9, 154.2], collar: 'hemd', op: l.open ? 1 : l.type === 'business' ? 0 : 0.45, front: l.open ? 'offen' : 'zu', edge: EDGE.hemd, loose: l.open ? 1.5 : 1.05, bend: 0.24, fb: l.open ? 'weit' : 'eng', fm: l.open ? 0.8 : 1.35, thick: 0.24, fabric: 'webe', leiste: 0, knopf: [144.4, 136, 127.6, 119.2, 110.8, 102.4, 94] }),
    overshirt: l => ({ hem: [88.2, 88.5], end: 88.9, cuff: 'hemd', se: 0, neck: l.open ? [9.0, 11.2, -0.9, 153.7] : [8.6, 8.8, -0.9, 153.9], collar: 'hemd', op: l.open ? 1 : 0.45, front: l.open ? 'offen' : 'zu', edge: EDGE.hemd, loose: l.open ? 1.7 : 1.3, bend: 0.32, fb: 'weit', fm: l.open ? 1 : 0.8, thick: 0.34, fabric: 'twill', leiste: 0, knopf: [141.5, 132.5, 123.2, 113.9, 104.6, 95.3], tasche: 'klappe' }),
    knit: l => ({ hem: [96.4, 96.4], band: 92.1, end: 93.8, cuff: 'rib', cuffTo: 88.6, se: 0.2, neck: l.type === 'v' ? [8.0, 7.8, -0.9, 153.2] : l.type === 'roll' || l.type === 'zip' ? [7.9, 7.9, -0.9, 153.2] : [9.3, 8.5, -0.7, 153.5], vy: l.type === 'v' ? 135.6 : 0, collar: { v: 'vbund', roll: 'roll', kapuze: 'kapuze', zip: 'steh' }[l.type] || 'bund', loose: 1.15, bend: 0.5, fb: 'eng', fm: 1.25, thick: 0.42, fabric: 'strick', leiste: l.type === 'zip' ? 137.4 : null, tasche: l.type === 'kapuze' ? 'bauch' : '' }),
    cardigan: l => ({ hem: [96, 96], band: 91.6, end: 93.8, cuff: 'rib', cuffTo: 88.6, se: 0.2, neck: [8.2, 8.0, -0.9, 153.2], vy: l.open ? 0 : 131.4, front: l.open ? 'offen' : 'zu', edge: EDGE.hemd, collar: l.open ? '' : 'vbund', loose: 1.2, bend: 0.5, fb: 'eng', fm: 1.3, thick: 0.44, fabric: 'strick', knopf: [127.8, 120.6, 113.4, 106.2, 99] }),
    blazer: () => ({ hem: [80.6, 81.4], end: 89.9, cuff: 'glatt', se: 0.1, sb: 1.1, fl: 1.4, neck: [8.6, 9.6, -1.2, 153.0], front: 'sakko', collar: 'revers', loose: 0.9, bend: 0.62, fb: 'weit', fm: 0.34, fa: 0.6, thick: 0.4, fabric: 'webe', knopf: [112, 102.4], tasche: 'paspel' }),
    jacket: l => { const t = l.type; return Object.assign({ end: 88.6, cuff: 'glatt', se: 0.2, neck: [8.7, 9.4, -1.0, 153.2], front: l.zu ? 'zu' : 'offen', edge: EDGE.jacke, collar: 'steh', loose: 1.4, bend: 0.5, fb: 'weit', fm: 0.7, thick: 0.4, fabric: 'webe', zip: true }, { denim: { hem: [100.4, 100.4], band: 96.4, bandArt: 'stoff', collar: 'hemd', op: 1, cuff: 'hemd', fabric: 'denim', zip: false, tasche: 'jeansjacke', knopf: [146, 134, 122, 110], fm: 0.6 }, bomber: { hem: [98.4, 98.4], band: 94.0, cuff: 'rib', end: 93.8, cuffTo: 88.8 }, field: { hem: [87.6, 87.8], tasche: 'field', zip: true }, quilt: { hem: [90.8, 91], quilt: 'raute', fm: 0.4 }, zip: { hem: [91.4, 91.6], tasche: 'schraeg' } }[t] || {}); },
    coat: l => ({ hem: [55.4, 55.6], end: 89.4, cuff: 'glatt', se: 0.5, sb: 0.6, fl: 2.6, neck: [9.0, 10.4, -1.2, 153.2], front: 'offen', edge: EDGE.mantel, collar: 'revers', loose: 1.4, bend: 0.62, fb: 'weit', fm: 0.5, fa: 0.7, thick: 0.5, fabric: 'wolle', knopf: [130, 116, 102], tasche: 'mantel', guertel: l.type === 'trench' }),
    winter: l => l.type === 'daune' ? { hem: [83.4, 83.6], end: 88.6, cuff: 'glatt', se: 0.4, fl: 0.6, neck: [8.9, 9.8, -1.0, 153.2], front: 'offen', edge: EDGE.winter, collar: 'steh', dick: true, loose: 0.6, bend: 0.4, fb: 'weit', fm: 0, fa: 0, thick: 0.6, fabric: 'nylon', quilt: 'kammer', zip: true } : { hem: [75.4, 75.8], end: 88.6, cuff: 'glatt', se: 0.4, fl: 1.6, neck: [8.9, 9.8, -1.0, 153.2], front: 'offen', edge: EDGE.winter, collar: 'kapuze', loose: 1.3, bend: 0.55, fb: 'weit', fm: 0.7, thick: 0.5, fabric: 'webe', zip: true, tasche: 'parka' }
  };

  /* Felder und Maße einer Lage. l: { role, type, e (Weite), drop, ws, open, tucked, zu, arms (Ärmel bauen), photo } */
  function geom(l) {
    const c = Object.assign({ front: 'zu', se: 0, sb: 0, fl: 0, fa: 1, op: 0 }, ART[l.role] ? ART[l.role](l) : ART.tee(l), l.kurz ? { end: 131.6, cuff: 'naht', cuffTo: 0, se: 0.7 } : l.lang ? { end: 93.4, cuff: 'rib', cuffTo: 88.7, se: 0 } : null), P = l.photo, k = l.e - 0.4;
    // Was das Foto zeigt, gilt: Saum, Ärmelende, Halsausschnitt, in vernünftigen Grenzen
    if (P && P.top) { const d = clamp(194 - P.hem - (c.band || c.hem[0]), -9, 9), s = clamp(194 - P.side - (c.band || c.hem[1]), -9, 9); if (!l.tucked) { if (c.band) { c.band += d; c.hem = [c.hem[0] + d, c.hem[1] + d]; } else c.hem = [c.hem[0] + d, c.hem[1] + s]; } if (P.end) { const q = 194 - P.end, z = c.cuffTo && c.cuff === 'rib' ? c.cuffTo : c.end, t = clamp(q - z, P.kind === 'kurz' ? -14 : -5, P.kind === 'kurz' ? 6 : 4); c.end += t; if (c.cuffTo) c.cuffTo += t; } }
    const low = Math.min(c.hem[0], c.hem[1], c.band || 999), adj = y => tab([[54, 0.7 + c.fl], [78, 0.3 + c.fl * 0.8], [94, c.fl * 0.55], [104, l.ws * 0.4 + c.fl * 0.3], [113, l.ws], [122, l.ws * 0.5], [130, 0]], y);
    const kn = Math.min(k, 0.18 + k * 0.28), kk = y => mix(k, kn, sstep(148.5, 153.5, y)), wide = (y, a) => a + kk(y) * (1.28 + 0.35 * sstep(113, 88, y)) + adj(y), deep = (y, b) => b + kk(y) * (1.08 + 0.25 * sstep(113, 88, y)) + adj(y) * 0.6; c.neck = [Math.max(c.neck[0], 7.7 + 1.28 * kn), Math.max(c.neck[1], 7.4 + 1.08 * kn), c.neck[2], c.neck[3] || 153.4];
    let R = BASE.map(([y, x, z, a, b]) => [y + k * 0.24 * sstep(146, 151, y) + kn * 0.4 * sstep(152, 158.4, y), x, z - 0.12 * k * sstep(140, 158, y), wide(y, a) + (l.sb || c.sb) * 0.9 * sstep(140, 148, y) * sstep(154, 150, y) + l.drop * 0.35 * sstep(134, 146, y) * sstep(154, 150, y), deep(y, b)]);
    if (low < 86) { const y0 = low - 4, m = (y0 + 84) / 2; R = [[y0, 0, -0.6, wide(y0, 17.7), deep(y0, 13.0)], [m, 0, -0.6, wide(m, 17.7), deep(m, 13.0)]].concat(R); }
    // Bündchen am Saum und in der Hose: unten enger
    if (c.band) { const y1 = c.hem[0]; R = R.filter(r => r[0] > y1 + 6); const a = 17.5 + k * 1.1, b = 13.0 + k * 1.0; R = [[y1 - 6, 0, -1.0, a - 0.6, b - 0.3], [y1, 0, -0.95, a - 0.5, b - 0.3], [y1 + 2.4, 0, -0.7, wide(100, 17.3) + 0.15, deep(100, 12.7) + 0.15]].concat(R); }
    if (l.tucked) { R = R.filter(r => r[0] > 114); R = [[100, 0, -0.7, 15.3, 10.6], [105, 0, -0.5, 15.1, 10.3], [108.6, 0, -0.2, 15.25, 10.4], [111.4, 0, 0, 16.6, 11.7]].concat(R); }
    const body = loft(R, 2.3), so = 0.45 + 0.85 * l.e + c.se, end = c.end, rib = c.cuff === 'rib';
    let A = F.ARMROWS.map(([y, x, z, a, b]) => { const p = end > 100 ? (y > 146 ? 0.42 : y > 141 ? 0.66 : y > 136 ? 0.88 : 1) : y > 146 ? 0.72 : y > 141 ? 0.88 : 1, n = y < 93 && !rib ? 0.76 : 1; return [y + sstep(142, 149, y) * ((so - 1.1) * 1.2 - 0.9), x + (l.drop + c.sb) * 0.2 * sstep(120, 140, y), z, a + so * p * n, b + so * (p > 0.9 ? 1.08 : p) * n]; });
    const A0 = A.slice(), cAt = (c, y) => { let i = 0; while (i < A0.length - 2 && y > A0[i + 1][0]) i++; const a = A0[i], b = A0[i + 1]; return a[c] + (b[c] - a[c]) * (y - a[0]) / (b[0] - a[0]); };
    // Kurzer Ärmel: endet als Röhre, steht unten etwas vom Rumpf ab
    if (end > 100) {
      const y0 = end - 2.6, eng = clamp((0.9 - (cAt(1, end) + 0.55 - cAt(3, end) - body.at(3, end))) / 2, 0, 1.1), sl = y => eng * sstep(end + 6.5, end + 1.5, y);
      A = [[y0, cAt(1, y0) + 0.55 + eng, cAt(2, y0), cAt(3, y0) + 0.1 - eng, cAt(4, y0) + 0.25]].concat(A.filter(r => r[0] > y0 + 1.5).map(r => [r[0], r[1] + 0.55 * sstep(140, 132, r[0]) + sl(r[0]), r[2], r[3] - sl(r[0]), r[4]]));
    }
    else if (rib) { const y0 = end - 6; A = [[y0, cAt(1, y0), cAt(2, y0), 3.05, 3.65], [end, cAt(1, end), cAt(2, end), 3.3, 3.95], [end + 2.6, cAt(1, end + 2.6), cAt(2, end + 2.6), cAt(3, end + 2.6), cAt(4, end + 2.6)]].concat(A.filter(r => r[0] > end + 5)); }
    else { const y0 = Math.min(end - 5, 84); A = [[y0, cAt(1, y0), cAt(2, y0), cAt(3, 88), cAt(4, 88)]].concat(A.filter(r => r[0] > y0 + 1)); }
    const arm = loft(A), lo = end > 100 ? 131.5 : 112, hi = end > 100 ? 139 : 126, sk = 2.2 + Math.min(0.8, l.e * 0.25);
    const f = l.arms === false ? body : (x, y, z) => { const a = body(x, y, z), b = arm(Math.abs(x), y, z); return y > lo ? smin(a, b, sk * sstep(lo, hi, y) + 1.6 * sstep(143, 149, y) + 0.01) : Math.min(a, b); };
    const px = 17.9 + (l.e - 1.7) * 0.85 + c.sb * 0.9 + l.drop * 0.9, isArm = (x, y, z) => { const ax = Math.abs(x), q = sstep(126, 133, y); return (q < 1 ? (1 - q) * clamp(body(x, y, z) - arm(ax, y, z), -6, 6) : 0) + (q ? q * (ax - px - 0.145 * (y - 125)) : 0); };
    // Vorderkante offener Teile, je Seite etwas anders
    const EF = c.edge && F.curve(c.edge), SW = F.curve([[60, 1.2], [84, 1], [96, 0.8], [112, 0.3], [126, 0], [160, 0]]), WV = F.curve([[60, 0.3], [84, 0.2], [93, -0.35], [103, 0.35], [114, -0.2], [124, 0.1], [130, 0], [160, 0]]), edge = (y, s) => EF(y) + (s > 0 ? 1.4 : -0.4) * SW(y) + (s > 0 ? 1 : -1) * WV(y);
    if (P && P.top && !c.vy && c.collar === 'bund' && P.neck) { const y = clamp(194 - P.neck, 144.5, 151.6), z = onFront(f, 0, y); c.neck = [c.neck[0] + clamp((151 - y) * 0.12, 0, 0.8), clamp(z - c.neck[2], 6.5, 13), c.neck[2], c.neck[3]]; }
    const rim = c.rim = rimOf(f, c.neck[0], c.neck[1], c.neck[2], c.neck[3]), hole = rim.hole;
    // V-Ausschnitt: Kante in der Vorderansicht
    const VX = c.vy ? F.curve([[c.vy, 0], [c.vy + (155.6 - c.vy) * 0.42, 7.6 * 0.42], [c.vy + (155.6 - c.vy) * 0.82, 7.6 * 0.8], [155.6, 7.6], [160, 8]]) : null;
    // Sakko: offen bis zum Knopf, darunter zur Seite geschwungen
    const SX = c.front === 'sakko' ? F.curve([[76, 9.6], [80.6, 7.6], [84, 5.4], [90, 3.2], [98, 1.4], [106, 0.1], [108, -0.6], [111, -0.6], [113.2, 0.1], [122, 1.7], [135, 4.2], [146.4, 6.2], [153.8, 7.2], [158, 7.8]]) : null;
    const wa = Math.max(...R.map(r => r[3])), wb = Math.max(...R.map(r => r[4])), ao = l.arms === false ? 0 : Math.max(...A.map(r => r[1] + r[3]));
    const hemAt = (x, z) => mix(c.hem[0], c.hem[1], Math.pow(Math.abs(Math.sin(Math.atan2(Math.abs(x) / 17, (z + 0.5) / 12))), 2.4));
    return Object.assign(l, { c, f, body, arm, isArm, edge, hole, VX, SX, R, A, cAt, so, k, px, hemAt, saum: c.band ? () => c.band : hemAt, eng: c.band ? c.hem[0] + 0.8 : -99, box: [-Math.max(wa, ao) - 2.5, Math.min(low, l.arms === false ? low : Math.min(c.end, c.cuffTo || 999)) - 3.5, -wb - 3.5, Math.max(wa, ao) + 2.5, 163.5, wb + 3.5], wall: c.loose });
  }

  // ---------- Bauen ----------
  /* env: { q (grob), inner: Feld alles dessen, was darunter liegt, zone: nur sichtbare Ränder bauen (verdeckte Lage) } → fertige Teile */
  function build(l, env) {
    const { c, f, body, arm, isArm, edge, hole, VX, SX, box, cAt } = l, q = env.q, slot = l.slot, arms = l.arms !== false, photo = l.photo, mat = env.mat(l, c.fabric), rib = env.mat(l, 'rib'), parts = [], open = c.front === 'offen', sakko = c.front === 'sakko';
    const zf = (x, y) => (y < 100 && Math.abs(x) > 6 ? 3 : 3), cor = F.bake(f, box, 1.6), inn = F.bake(env.inner, box, 1.6);
    let m = F.relax(F.surface(f, box, q ? 1.7 : 1.1), f, 6, cor);
    // Halsloch, Saum mit Ärmelenden, Vorderkante
    m = trim(m, (x, y, z) => (y < 128 ? 6 : VX && z > 0 && y > c.vy - 6 ? Math.min(y > 140 ? hole(x, y, z) : 9, (Math.abs(x) - VX(y)) * 0.86) : y < 140 ? 6 : hole(x, y, z)), f);
    const ex = cAt(1, c.end), ez = cAt(2, c.end), up = norm([(cAt(1, c.end + 3) - cAt(1, c.end - 3)) / 6, 1, (cAt(2, c.end + 3) - cAt(2, c.end - 3)) / 6]), hemAt = l.hemAt;
    m = F.largest(trim(m, (x, y, z) => (arms && isArm(x, y, z) > 0 ? (y < c.end + 9 ? (Math.abs(x) - ex) * up[0] + (y - c.end) * up[1] + (z - ez) * up[2] : 6) : y > 112 ? 6 : y - hemAt(x, z)), f));
    if (open) m = F.largest(trim(m, (x, y, z) => (z < zf(x, y) ? 20 : Math.abs(x) - edge(y, x)), f)); else if (sakko) m = F.largest(trim(m, (x, y, z) => (z < 3 ? 20 : (Math.abs(x) - SX(y)) * 0.92), f));
    // Verdeckte Lage: nur die Ränder, die unter der Lage darüber hervorschauen
    if (env.zone) { m = trim(m, env.zone, f); if (m.T.length < 60) return []; }
    if (arms) m = seam(m, isArm, f);
    m = seam(m, arms ? (x, y, z) => z - mix(-0.4, arm.at(2, y), sstep(-1.2, 1.2, isArm(x, y, z))) : (x, y, z) => z + 0.4, f);

    // Lage im Stoff: vorn und hinten Bogenlänge ab der Mitte, Ärmel ringsum; v ist die Höhe, über der Schulter weiter gemessen
    const rest = Float64Array.from(m.P), a0 = body.at(3, 116), b0 = body.at(4, 116), A = S.arc(a0, b0), half = A(Math.PI / 2), RA = (cAt(3, 118) + cAt(4, 118)) / 2, WU = Math.max(54, half * 2 + 3), v0 = Math.min(82, Math.floor(box[1])), sh = S.sheet(v0, 190 - v0, WU);
    const dx = y => (cAt(1, y + 2) - cAt(1, y - 2)) / 4, dz = y => (cAt(2, y + 2) - cAt(2, y - 2)) / 4;
    const GR = Float32Array.from({ length: 30 }, (_, i) => (onTop(body, clamp(i, 9.5, body.at(3, 146) - 0.6), -1.5, 138, 162) - 138) * 1.15), ridge = x => { x = clamp(Math.abs(x), 0, 28.9); const i = x | 0; return GR[i] + (GR[i + 1] - GR[i]) * (x - i); };
    const flat = (front, x, y, z) => { const p = z + 0.4, w = Math.atan2(x / a0, (front ? p : -p) / b0), k = sstep(137, 147, y); let u = A(w); if (k) u = mix(u, x * 1.06, k); return [front ? u : -u, y > 138 ? 138 + ridge(x) * Math.atan2(y - 138, Math.abs(z + 1.5)) / (Math.PI / 2) : y]; };
    const place = (t, x, y, z) => {
      if (t & 2) { const ax = Math.abs(x), cx = cAt(1, y), cz = cAt(2, y); let w = Math.atan2(z - cz, ax - cx); if ((t & 1) && w < -1) w = Math.PI; if (!(t & 1) && w > 1) w = -Math.PI; const v = y > 143 ? 143 + 7 * Math.atan2(y - 143, Math.max(0.5, ax - cx + 3)) : y + ((ax - cx) * dx(y) + (z - cz) * dz(y)) * sstep(143, 136, y), r = sh.at(x > 0 ? 2 : 3, w * RA, v); return [w * RA, v, r[0], r[1]]; }
      const w = flat(t & 1, x, y, z), r = sh.at(t & 1 ? 0 : 1, w[0], w[1]); return [w[0], w[1], r[0], r[1]];
    };

    // Falten vorzeichnen, dann fallen lassen
    if (!env.zone || env.fall) {
      const Ut = 2 * A(Math.PI), at = (x, y, z) => (arms && (Math.abs(x) > 22.5 && y < 122 || isArm(x, y, z) > 0) || y > 143 ? null : [A(Math.atan2(x / a0, (z + 0.4) / b0)), y, Ut]), su = Ut / (c.fb === 'eng' ? 95 : 106);
      const list = FB[c.fb].concat(c.hem[0] < 78 ? FB.lang : []).map(r => [r[0] * su, r[1], r[2] * su, Math.max(r[3], c.hem[0] + 1), r[4], r[5]]);
      if (c.fm) F.crease(m, f, at, wild(list, 21 + l.seed * 7, c.fm, true));
      if (arms && c.fa && (c.fm || c.fa !== 1)) for (const s of [1, -1]) F.crease(m, f, (x, y, z) => (s * x < 14 || isArm(x, y, z) <= 0 ? null : [Math.atan2(z - cAt(2, y), s * x - cAt(1, y)) * RA, y, RA * TAU]), wild(c.end > 100 ? FK : FA, (s > 0 ? 41 : 57) + l.seed * 5, c.fa * (c.fm > 1.2 ? 1 : 0.75 + c.fm * 0.25)));
      if (c.quilt === 'kammer') puff(m, f, l);
      const band = c.band ? c.hem[0] : 0, ribEnd = c.cuff === 'rib' && arms;
      F.drape(m, {
        field: f, inner: [inn, 0.4], outer: [cor, c.quilt === 'kammer' ? 2.4 : c.loose], seed: 3 + l.seed * 8, jitter: c.fm ? 0.36 : 0.1, steps: c.quilt === 'kammer' ? 24 : Math.round((q ? 60 : 92) * (c.fb === 'eng' ? 0.92 : 1)), bend: c.bend, grav: 0.85,
        ease: (x, y, z, ex, ey) => (arms && Math.abs(x) > 21 && y < 140 ? 1 + 0.035 * ey * ey * (0.5 + 0.5 * c.fa) : y < 138 ? (c.fb === 'eng' ? 1.028 - 0.018 * Math.abs(ey) : 1.008) : 1.001),
        hold: (x, y, z) => {
          const ax = Math.abs(x); let k = 0; if (y > 140) k = Math.max(k, sstep(3.5, 0, hole(x, y, z)) * 0.5); if (VX && z > 0 && y > c.vy - 3) k = Math.max(k, sstep(2.4, 0.4, ax - VX(y)) * 0.3);
          if (band && y < band + 1.6 && !(arms && isArm(x, y, z) > 0)) k = Math.max(k, sstep(band + 1.6, band + 0.4, y)); if (arms && ax > 17) { const d = (ax - ex) * up[0] + (y - c.end) * up[1] + (z - ez) * up[2]; if (d < 6 && isArm(x, y, z) > 0) k = Math.max(k, ribEnd ? sstep(2, 0.4, d) : sstep(5, 0.5, d) * 0.35); }
          if (l.tucked && y < 109.6) k = 1;
          if (open && z > 3 && ax < edge(y, x) + 1.6) k = Math.max(k, 0.02 + 0.25 * sstep(132, 146, y) + (c.zip ? 0.05 : 0)); if (sakko && z > 3) k = Math.max(k, sstep(3.4, 0.6, ax - SX(y)) * 0.32, y > 104 && y < 114 && ax < 4 ? 0.4 : 0); return k;
        }
      }); F.fair(m, 2);
    }
    F.press(m, l.druck, arms ? (x, y, z) => isArm(x, y, z) > 0 : null);
    const on = S.follow(m, rest), dressed = { l, c, f, on, place, sh, flat, A, a0, b0, half, RA, parts, mat, rib, env, open, sakko };
    if (c.quilt === 'raute') rhombus(m, f, dressed);

    // Nähte; auf dem Vorderteil zeigt sie bei Fotos schon das Foto
    const F0 = photo ? null : 0; stitches(dressed, F0);
    // Farbkarte: Foto oder Muster
    let color = null; const pat = l.stoff && l.stoff.pat;
    if (photo || pat) {
      const panels = []; if (photo) {
        const b = {}, sideOf = (col, s) => b[col + '|' + s] || (b[col + '|' + s] = sh.bounds()), seen = new Uint8Array(m.P.length / 3 * 4);
        for (let i = 0; i < m.T.length; i++) { const t = m.tag[(i / 3) | 0], v = m.T[i]; if (!(t & 1) || seen[v * 4 + t]) continue; seen[v * 4 + t] = 1; const x = rest[v * 3], w = place(t, x, rest[v * 3 + 1], rest[v * 3 + 2]); if (t & 2) continue; sideOf(0, x >= 0 ? 1 : -1).put(w[1], Math.abs(w[0])); if (Math.abs(x) < 0.02) sideOf(0, x >= 0 ? -1 : 1).put(w[1], Math.abs(w[0])); }
        for (const s of [1, -1]) { const k = sideOf(0, s); even(k, sh, open || sakko || VX ? 146 : 0); panels.push({ col: 0, s, kind: 'rumpf', lo: k.lo, hi: k.hi }); if (arms) { const lo = new Float32Array(S.MH).fill(NaN), hi = lo.slice(); for (let j = 0; j < S.MH; j++) { const v = v0 + j / sh.PY; if (v > Math.min(c.end, c.cuffTo || 999) - 4 && v < 154) { lo[j] = 0; hi[j] = Math.PI * RA; } } panels.push({ col: s > 0 ? 2 : 3, s, kind: 'arm', lo, hi }); } }
      }
      const e0 = open ? 9 : 4, y0 = Math.max(c.hem[0], c.band || 0) + 3; color = B.paint({ sh, photo, cloth: photo ? null : B.pattern(pat, l.stoff.hex, l.stoff.hex2, ['tee', 'knit', 'polo', 'cardigan'].includes(l.role)), panels, collar: { hemd: 1, polo: 1, kapuze: 1, steh: 2, roll: 2, revers: 0 }[c.collar] || 0, rib: c.collar === 'bund' ? 2.1 : 0, ridge: u => ridge(u / 1.06), edge: photo ? clamp(194 - c.rim.y0, 40, 60) : 0, find: [[e0, y0, half - 2, 136], [-half + 2, y0, -e0, 136]] });
      if (color.hex) { mat.hex = color.hex; if (!l.stoff.ribHex) rib.hex = B.hexOf(neckTint(photo, c) || B.rgbOf(color.hex)); }
    }
    const main = S.mesh(slot, mat); main.sheet = sh; main.color = color; main.id = l.id; parts.unshift(main);
    S.cloth(main, m, rest, place, { thick: c.thick, inside: open || sakko || !!VX, edgeWear: 0.35, seams: 2 });
    collars(dressed); if (!env.zone) { bands(dressed); if (!photo) extras(dressed); else if (c.zip && !photo) extras(dressed); }
    return parts;
  }
  // Grenzen einer Bahn beruhigen; über der Höhe v1 gilt die innere Grenze von dort (0: innen ist die Mitte)
  function even(k, sh, v1) {
    const n = S.MH, j1 = clamp(Math.round((v1 - sh.v0) * sh.PY), 0, n - 1); if (!v1) k.lo.forEach((x, j) => { if (x === x) k.lo[j] = 0; }); else for (let j = j1 + 1; j < n; j++) if (k.lo[j] === k.lo[j]) k.lo[j] = k.lo[j1];
    const top = clamp(Math.round((151 - sh.v0) * sh.PY), 0, n - 1); for (let j = top + 1; j < n; j++) if (k.hi[j] === k.hi[j]) k.hi[j] = k.hi[top]; for (const T of [k.lo, k.hi]) { const Q = T.slice(), r = Math.round(sh.PY); for (let j = 0; j < n; j++) { if (!(Q[j] === Q[j])) continue; let s = 0, m = 0; for (let i = -r; i <= r; i++) { const q = Q[j + i]; if (q === q && q !== undefined) { s += q; m++; } } T[j] = s / m; } }
  }
  // Farbe des Bündchens am Hals, wie das Foto sie zeigt
  function neckTint(P, c) { if (!P || !P.neck) return null; return c.collar === 'bund' ? B.tint(P, -2.6, P.neck + 0.2, 2.6, P.neck + 1.3) : c.collar === 'steh' || c.collar === 'roll' ? B.tint(P, -3, P.neck + 0.6, 3, P.neck + 3.4) : null; }

  // ---------- Kragen ----------
  // Wie weit ein Punkt schon unter dem Halsbündchen oder dem Stehkragen der Lage darüber liegt, 0 bis 1. Revers und Hemdkragen liegen lose
  // genug auf, da braucht es das nicht
  function unter(o) {
    const wd = o && { bund: o.role === 'knit' ? 2.3 : 1.9, vbund: 2.3, kapuze: o.role === 'knit' ? 1.6 : 0.5, steh: 0.5 }[o.c.collar]; if (!wd) return null;
    return (x, y, z) => sstep(-wd - 0.7, -wd + 0.2, Math.min(o.hole(x, y, z), z < 3 ? 99 : o.VX ? Math.abs(x) - o.VX(y) : o.c.front === 'offen' ? Math.abs(x) - o.edge(y, x) : 99));
  }
  /* Oberkante eines Kragens: Der Ansatz liegt an den Seiten bis zu 4 cm höher als im Nacken. Folgte sie ihm, stünden dort zwei Zipfel. Also läuft
     sie hinten fast waagerecht und fällt erst vorn ab, an den Seiten ist der Kragen dafür niedriger. vorn und hinten: Höhe der Kante dort,
     mind: was an jeder Stelle über dem Ansatz b stehen bleibt */
  const kante = (vorn, hinten, mind) => (w, b) => F.smax(mix(hinten, vorn, Math.pow(0.5 + 0.5 * Math.cos(w), 1.6)), b + mind, 1.6);
  /* Kragen mit Steg und Blatt: Der Steg steht auf dem Ausschnitt und folgt dem Hals, das Blatt fällt darüber auf den Stoff.
     o: w0 Beginn vorn (Winkel), steg [vorn, hinten], blatt [Spitze, Schulter, Nacken] (cm auf dem Stoff ab der Ansatznaht), dreh (Spitze zur Seite),
     luft [vorn, hinten] zum Hals, lift über dem Stoff. Unter einem Pullover verschwindet das Blatt im Ausschnitt */
  function shirtCollar(d, o) {
    const { f, sh, parts, l, c } = d, ueb = unter(d.env.zone ? l.over : l.aussen), q = d.env.q, R = c.rim, ns = q ? 40 : 72, mehr = l.hals || 0, bu = ueb || o.lift < 0.2 ? 0.35 : 1, BL = F.curve([[0, o.blatt[0]], [0.3, mix(o.blatt[0], o.blatt[1], 0.72)], [0.55, o.blatt[1]], [1, o.blatt[2]]]), ob = kante(R.at(o.w0)[1] + o.steg[0], R.at(Math.PI)[1] + o.steg[1] * 1.35, o.steg[1] * 0.5);
    const col = k => {
      const w = mix(o.w0, Math.PI, k), n = R.point(w, 0.08), y = n[1] + mix(o.steg[0], ob(w, n[1]) - n[1], sstep(0.05, 0.5, k)), r0 = Math.hypot(n[0], n[2] - R.cz), r = clamp(halsR(R.cz, w, y) + mix(o.luft[0], o.luft[1], sstep(0, 0.6, k)) + mehr, r0 - 2.6, r0 + 0.4), fo = [r * Math.sin(w), y, R.cz + r * Math.cos(w)];
      const we = w + o.dreh * sstep(0.42, 0, k), a = R.point(we, 0), e = walk(f, a, [Math.sin(we) * 0.35, -1, Math.cos(we) * 0.35], BL(k)), ed = settle(f, e, o.lift); return { n, fo, ed, w };
    };
    const C = Array.from({ length: ns / 2 + 1 }, (_, i) => col(i / (ns / 2)));
    const g = S.grid(ns, 14, (s, t) => {
      const e = s < 0.5 ? 1 : -1, i = Math.round((s < 0.5 ? s * 2 : 2 - s * 2) * ns / 2), { n, fo, ed, w } = C[i], ox = Math.sin(w), oz = Math.cos(w); let p;
      if (t < 0.36) { const a = t / 0.36, b = 0.35 * Math.sin(Math.PI * a); p = n.map((v, j) => mix(v, fo[j], a)); p[0] += ox * b * 0.4; p[2] += oz * b * 0.4; }
      else { const a = (t - 0.36) / 0.64, h = Math.hypot(ed[0] - fo[0], ed[1] - fo[1], ed[2] - fo[2]), c1 = [fo[0] + ox * 0.9 * bu, fo[1] + 0.75 * bu, fo[2] + oz * 0.9 * bu], c2 = [mix(fo[0], ed[0], 0.55) + ox * h * 0.12 * bu, mix(fo[1], ed[1], 0.55) + h * 0.1 * bu, mix(fo[2], ed[2], 0.55) + oz * h * 0.12 * bu], u = 1 - a; p = fo.map((v, j) => u * u * u * v + 3 * u * u * a * c1[j] + 3 * u * a * a * c2[j] + a * a * a * ed[j]);
        if (ueb) { const k2 = ueb(p[0], p[1], p[2]); if (k2) { const g0 = settle(f, p, 0.03); p = p.map((v, j) => mix(v, g0[j], k2)); } } }
      return [e * p[0], p[1], p[2]];
    });
    const K = [], ku = s => (s - 0.5) * 50, kv = t => 166 + t * 9; for (let i = 0; i <= ns; i++) for (let j = 0; j <= 14; j++) K.push(i / ns, j / 14, 0);
    if (o.stitch !== false) sh.stitch(0, [[ku(0.012), kv(0.4)], [ku(0.012), kv(0.945)], [ku(0.988), kv(0.945)], [ku(0.988), kv(0.4)]]);
    const out = o.mat ? S.mesh(l.slot, o.mat) : parts[0]; S.cloth(out, face(g, (x, y, z) => [x, 0.3, z - R.cz]), K, (t, a, b) => { const r = sh.at(0, ku(a), kv(b)); return [ku(a) * 1.05, kv(b), r[0], r[1]]; }, { thick: o.thick || 0.34, inside: true, flat: true, edgeWear: 0.3 }); if (o.mat) { out.id = l.id; parts.push(out); }
  }
  // Bündchen am Ausschnitt: liegt auf dem Stoff und läuft an ihm zum Hals hinauf
  function ribBand(d, wd, th) {
    const { f, c, l } = d, q = d.env.q, R = c.rim, out = S.mesh(l.slot, d.rib), ns = q ? 48 : 84, nt = 5, L = [], g4 = [0, 0, 0, 0], ring = S.arc(R.a - 0.5, R.b - 0.5);
    for (let i = 0; i < ns; i++) { const w = i / ns * TAU, e = [Math.sin(w), 0, Math.cos(w)]; let p = walk(f, R.point(w, 0), [e[0] * 0.3, -1, e[2] * 0.3], 0.35); const row = []; for (let j = 0; j <= nt; j++) { F.grad(f, p[0], p[1], p[2], g4); const t = j / nt, li = 0.1 + th * (0.35 + 0.65 * Math.sin(Math.PI * clamp(0.1 + t * 0.86, 0, 1))) - 0.35 * t * t; row.push(p.map((v, k) => v + g4[k] * li)); p = walk(f, p, [-e[0] * 0.5, 1, -e[2] * 0.5], (wd + 0.35) / nt); } L.push(row); }
    const g = S.grid(ns, nt, (s, t) => L[Math.round(s * ns) % ns][Math.round(t * nt)], true);
    S.cloth(out, face(g, (x, y, z) => [x, 0.4, z - R.cz]), g.P, (t, x, y, z) => [ring(Math.atan2(x, z - R.cz)), y, 0, 0], { thick: 0.24 + th * 0.4, flat: true }); out.id = l.id; d.parts.push(out);
  }
  // Stehender Kragen, auch umgeschlagen: rows [Höhe über dem Ansatz, Abstand zum Hals] von unten nach oben (und wieder herunter)
  function neckRing(d, rows, o) {
    const { f, c, l } = d, q = d.env.q, R = c.rim, out = S.mesh(l.slot, o.mat || d.rib), ring = S.arc(R.a - 0.5, R.b - 0.5), n = rows.length - 1, gap = o.gap || 0, y = F.curve(rows.map((r, i) => [i, r[0]])), a = F.curve(rows.map((r, i) => [i, r[1]])), ns = q ? 48 : 84, mehr = l.hals || 0, tilt = o.tilt == null ? 0.5 : o.tilt;
    const hoch = Math.max(...rows.map(r => r[0])), ob = kante(R.at(0)[1] + hoch * (1 - tilt * 0.36), R.at(Math.PI)[1] + hoch * (o.hinten || 1.3), hoch * 0.34);
    const B0 = Array.from({ length: ns + 1 }, (_, i) => R.point(gap ? mix(gap, TAU - gap, i / ns) : i / ns * TAU, 0.1));
    const g = S.grid(ns, o.nt || n * 3, (s, t) => { const w = gap ? mix(gap, TAU - gap, s) : s * TAU, k = t * n, b = B0[Math.round(s * ns)], cx = Math.cos(w), sx = Math.sin(w), Y = b[1] + (ob(w, b[1]) - b[1]) * y(k) / hoch, r0 = Math.hypot(b[0], b[2] - R.cz), r = halsR(R.cz, w, Y) + a(k) + mehr + (gap ? (o.weit || 0) * sstep(0.2, 1, cx) * sstep(0, 1.5, k) : 0), q0 = mix(r0, r, sstep(0, 1, k)); return [q0 * sx, Y, R.cz + q0 * cx]; }, !gap);
    if (o.um) { const N = F.normals(g), nt = o.nt; let k = 0; for (let i = 0; i < ns; i++) for (let j = Math.ceil(nt * 0.75); j <= nt; j++) { const v = (i * (nt + 1) + j) * 3; k += N[v] * g.P[v] + N[v + 2] * (g.P[v + 2] - R.cz); } if (k < 0) turn(g); } else face(g, (x, y2, z) => [x, 0, z - R.cz]);
    S.cloth(out, g, g.P, (t, x, y2, z) => [ring(Math.atan2(x, z - R.cz)), y2, 0, 0], { thick: o.thick || 0.3, flat: true, inside: !!gap || !!o.um }); out.id = l.id; d.parts.push(out); return out;
  }
  // Bündchen am V: folgt der Kante bis hinter den Hals
  function vBand(d, wd) {
    const { f, c, l, on } = d, R = c.rim, cz = R.cz, vx = l.VX, out = S.mesh(l.slot, d.rib), q = d.env.q, P = []; let top = 154.4;
    for (let y = 145; y < 156; y += 0.25) if (R.hole(vx(y), y, onFront(f, vx(y), y)) < 0) { top = y; break; }
    for (let i = 0; i <= 12; i++) { const y = mix(c.vy, top, i / 12), x = vx(y); P.push([x, y, onFront(f, x, y)]); }
    const w0 = Math.atan2(P[12][0], P[12][2] - cz); for (let i = 1; i <= 10; i++) P.push(R.point(mix(w0, Math.PI, i / 10), 0));
    const C = line(P), g0 = [0, 0, 0, 0], ns = q ? 40 : 76;
    for (const s of [1, -1]) {
      const g = S.grid(ns, 5, (u, t) => { const p = C(u), e = 0.012, p1 = C(Math.min(1, u + e)), p2 = C(Math.max(0, u - e)), T = norm([p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]]); F.grad(f, p[0], p[1], p[2], g0); const N = [g0[0], g0[1], g0[2]]; let D = norm(cross(N, T)); if (D[0] * -p[0] + D[2] * (cz - p[2]) < 0 && u > 0.05 || u <= 0.05 && D[0] > 0) D = D.map(v => -v); const h = on(p[0], p[1], p[2], 0), r = h ? mix2(h.p, p, sstep(0.5, 0.62, u)) : p, k = t * wd - 0.5, li = 0.2 + 0.16 * Math.sin(Math.PI * t); const x = r[0] + D[0] * k + N[0] * li; return [s * Math.max(0, x), r[1] + D[1] * k + N[1] * li + 0.25 * t * sstep(0.55, 0.8, u), r[2] + D[2] * k + N[2] * li]; });
      face(g, (x, y, z) => [x * 0.6, 0.5, y < 150 ? 1 : z - cz]); const R = []; for (let i = 0; i <= ns; i++) for (let j = 0; j <= 5; j++) R.push(i / ns * 34, j / 5 * wd, 0); S.cloth(out, g, R, (t, u, v) => [v * 1.3, u, 0, 0], { thick: 0.42, flat: true });
    }
    out.id = l.id; d.parts.push(out);
  }
  const mix2 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // Revers: vom Knopf zur Schulter, liegt auf dem Vorderteil und rollt an der Kante
  function lapel(d, roll, outer, y0, y1) {
    const { f, on, l, sh, parts } = d, q = d.env.q, ns = q ? 26 : 46, nt = 12, O = [0, 1].map(k => F.curve(outer.map((p, i) => [i / (outer.length - 1), p[k]])));
    for (const s of [1, -1]) {
      const g = S.grid(ns, nt, (a, t) => { const ya = mix(y0, y1, a), xr = roll(ya, s), xo = O[0](a), yo = O[1](a), x = mix(xr + 0.1, xo, t), y = mix(ya, yo, t), z = onFront(f, x, y), h = on(s * x, y, z, 0) || { p: [s * x, y, z], n: [0, 0, 1] }, li = 0.12 + 1.0 * Math.sin(Math.PI * Math.pow(clamp(t * 1.02, 0, 1), 0.55)) * (0.45 + 0.55 * sstep(0, 0.5, a)) + 0.34 * t; return h.p.map((v, i) => v + h.n[i] * li); });
      face(g, () => [0, 0, 1]); const R = []; for (let i = 0; i <= ns; i++) for (let j = 0; j <= nt; j++) R.push(i / ns * 40, j / nt * 12, 0);
      S.cloth(parts[0], g, R, (t, u, v) => { const r = sh.at(s > 0 ? 2 : 3, v - 22, 158 + u * 0.7); return [v, u, r[0], r[1]]; }, { thick: 0.36, inside: true, flat: true, edgeWear: 0.2 });
    }
  }
  function hood(d, big) {
    const { l } = d, k = (l.kapuze || l.k) * 0.9 + (big ? 0.8 : 0), pts = [[[4.6 + k * 0.4, 147.6, 9.2 + k], 1.7], [[8.6 + k * 0.6, 152.6, 6.4 + k * 0.6], 2.5], [[11.2 + k * 0.8, 156.6, 0.4], 3.2], [[9.2 + k * 0.6, 159.0, -6.6 - k * 0.4], 3.5], [[4.6, 159.6, -10.6 - k * 0.8], 3.6], [[0, 159.4, -11.6 - k * 0.8], 3.6]];
    const pouch = loft([[131, 0, -13.2 - k, 2.4, 1.2], [134, 0, -13.7 - k, 6.6, 2.2], [139, 0, -14.4 - k, 10.4, 3.2], [146, 0, -14.6 - k, 12.6, 4.0], [153, 0, -13.4 - k, 12.8, 4.6], [159, 0, -11.8 - k, 10.4, 4.0], [162.4, 0, -11.2 - k, 6.4, 2.0]]);
    const f = (x, y, z) => { const ax = Math.abs(x); let a = 99; for (let i = 0; i < pts.length - 1; i++) a = smin(a, F.seg(ax, y, z, pts[i][0], pts[i + 1][0], pts[i][1], pts[i + 1][1]), 0.8); const n = noise3(x * 0.16, y * 0.13 + 4, z * 0.16) * 0.55 + noise3(x * 0.34 + 9, y * 0.2, z * 0.3) * 0.22; return smin(a, pouch(x, y, z), 3.4) + n; };
    const m = F.relax(F.surface(f, [-20 - k, 128, -22 - k, 20 + k, 167, 14 + k], d.env.q ? 1.7 : 1.1), f, 5), mat = Object.assign({}, d.mat), out = S.mesh(l.slot, mat); out.id = l.id; F.crease(m, f, (x, y, z) => [x, y, 0], [[0, 158, 0, 136, 0.7, -0.5], [6, 156, 3, 138, 1.6, 0.7], [-7, 155, -3, 140, 1.7, 0.7], [11, 153, 7, 143, 1.5, 0.5], [-11, 152, -7, 143, 1.4, 0.5]]); F.fair(m, 1);
    const sh = d.sh; out.color = d.parts[0].color; out.sheet = d.parts[0].color ? sh : null; S.cloth(out, m, m.P, (t, x, y, z) => { const u = clamp(x * 1.1 + z * 0.3, -26, 26), r = sh.at(1, u, 160 + (y - 128) * 0.7); return [u, y + z * 0.4, r[0], r[1]]; }, { thick: 0.02 }); d.parts.push(out);
    if (l.role === 'knit') { const L = S.mesh(l.slot, Object.assign({}, d.rib, { fabric: 'jersey', tile: 3 })); for (const s of [1, -1]) { const p = []; for (let i = 0; i <= 14; i++) { const t = i / 14, x = s * (3.6 - t * 0.5 + 0.35 * Math.sin(t * 5 + s)), y = 148.4 - t * 13.5, h = d.on(x, y, onFront(d.f, x, y), 0.42); p.push(h ? h.p : [x, y, onFront(d.f, x, y) + 0.4]); } S.tube(L, p, 0.32, 0.32, () => [0, 0, 1]); } L.id = l.id; d.parts.push(L); }
  }
  function collars(d) {
    const { c, l, env } = d, low = env.zone ? 0.06 : 0.75; if (l.weg) return; // unter einem Rollkragen sieht man ihn nicht
    if (c.collar === 'bund') ribBand(d, l.role === 'knit' ? 2.3 : 1.9, l.role === 'knit' ? 0.3 : 0.16);
    else if (c.collar === 'hemd') { const op = clamp(c.op, 0, 1), jk = l.role === 'shirt' ? 0 : 0.5; shirtCollar(d, { w0: mix(0.045, 0.56, op), steg: [mix(2.3, 1.5, op), 3.0 + jk * 0.4], blatt: [mix(6.0, 6.6, op) + jk, 2.0 + jk, 1.0 + jk], dreh: mix(0.36, 0.2, op), luft: [mix(0.55, 2.2, op), mix(0.55, 0.9, op)], lift: low, thick: env.zone ? 0.18 : c.thick }); }
    else if (c.collar === 'polo') shirtCollar(d, { w0: 0.16, steg: [1.7, 2.9], blatt: [5.0, 1.7, 0.9], dreh: 0.3, luft: [0.9, 0.5], lift: 0.42, thick: 0.3, stitch: false });
    else if (c.collar === 'roll') neckRing(d, [[0, 0.6], [2.4, 0.7], [5.0, 0.55], [6.3, 0.6], [6.6, 0.95], [6.0, 1.35], [3.9, 1.55], [1.6, 1.65]], { thick: 0.4, nt: 24, tilt: 0.25, hinten: 1.16, um: true });
    else if (c.collar === 'steh') { const k = c.dick ? 0.8 : 0; neckRing(d, [[0, 0.9 + k], [1.9, 1.05 + k], [3.8, 0.85 + k], [c.dick ? 6.0 : 4.9, 0.6 + k * 0.7]], { mat: l.role === 'jacket' && l.type !== 'bomber' || c.dick ? d.mat : null, gap: d.open ? 0.55 : c.leiste ? 0.05 : 0.03, weit: d.open ? 2.2 : 0, thick: c.dick ? 1.1 : 0.42, nt: 10, tilt: 0.7 }); }
    else if (c.collar === 'vbund') vBand(d, c.leiste === undefined && l.role === 'cardigan' ? 2.6 : 2.3);
    else if (c.collar === 'kapuze') { hood(d, l.role === 'winter'); if (l.role === 'knit') ribBand(d, 1.6, 0.26); else neckRing(d, [[0, 0.9], [2.2, 1.1], [4.4, 1.0]], { mat: d.mat, gap: 0.55, weit: 2.0, thick: 0.5, nt: 8, tilt: 0.7 }); }
    else if (c.collar === 'revers') {
      const coat = l.role === 'coat'; shirtCollar(d, { w0: 0.7, steg: [1.4, 2.9], blatt: [4.4, 3.2, 2.0], dreh: 0.16, luft: [1.3, 0.8], lift: 0.8, thick: 0.42, stitch: false });
      if (coat) lapel(d, (y, s) => d.l.edge(y, s), [[7.0, 118.4], [10.2, 125], [13.6, 133.6], [15.4, 142.0], [15.2, 143.6]], 118, 151.6); else lapel(d, y => Math.max(0.2, l.SX(y)), [[0.7, 113.6], [4.4, 119.4], [9.2, 128.4], [12.6, 137.4], [14.4, 145.2]], 113.2, 151.6);
    }
  }

  // ---------- Bündchen an Saum und Ärmeln ----------
  function bands(d) {
    const { c, l, place, body } = Object.assign({ body: d.l.body }, d), q = d.env.q, { arm, cAt } = l;
    const mt = f => { const m = Object.assign({}, d.mat); if (f === 'rib') Object.assign(m, { fabric: 'rib', tile: d.rib.tile, bump: d.rib.bump }); return m; }, add = (g, m) => { const out = S.mesh(l.slot, m); out.id = l.id; out.sheet = d.parts[0].color ? d.sh : null; out.color = d.parts[0].color; S.cloth(out, g, g.P, place, { thick: c.thick + 0.06, flat: true, inside: d.open }); d.parts.push(out); };
    const tagged = (g, arms) => { for (let i = 0; i < g.T.length; i += 3) { let z = 0, x = 0, y = 0; for (let k = 0; k < 3; k++) { x += g.P[g.T[i + k] * 3] / 3; y += g.P[g.T[i + k] * 3 + 1] / 3; z += g.P[g.T[i + k] * 3 + 2] / 3; } g.tag[i / 3] = arms ? 2 + (z > cAt(2, y) ? 1 : 0) : z > -0.4 ? 1 : 0; } return g; };
    if (c.band) {
      const y1 = c.hem[0] + 0.5, y0 = c.band, n = q ? 60 : 108, stoff = c.bandArt === 'stoff', a = y => body.at(3, y) + 0.16, b = y => body.at(4, y) + 0.16, e = d.open ? s => Math.asin(clamp((l.edge(c.hem[0], s) + 0.1) / a(y1), 0, 0.9)) : null;
      const g = S.grid(n, 7, (s, t) => { const w = e ? mix(e(1), TAU - e(-1), s) : s * TAU, y = mix(y1, y0, t), p = 2 / 2.3, cs = Math.cos(w), sn = Math.sin(w), bu = 0.22 * Math.sin(Math.PI * t) - 0.55 * sstep(0.7, 1, t) * (stoff ? 0 : 1); return [Math.sign(sn) * Math.pow(Math.abs(sn), p) * (a(c.hem[0]) + bu), y, body.at(2, y) + Math.sign(cs) * Math.pow(Math.abs(cs), p) * (b(c.hem[0]) + bu)]; }, !e);
      tagged(face(g, (x, y, z) => [x, 0, z]), false); add(g, mt(stoff ? c.fabric : 'rib'));
    }
    if (c.cuff === 'rib' && l.arms !== false) for (const s of [1, -1]) {
      const y1 = c.end + 0.5, y0 = c.cuffTo; const g = S.grid(q ? 26 : 44, 7, (u, t) => { const w = u * TAU, y = mix(y1, y0, t), cx = cAt(1, y), cz = cAt(2, y), r = 0.2 + 0.16 * Math.sin(Math.PI * t), px = (3.3 + r - 0.25 * t) * Math.cos(w), pz = (3.95 + r - 0.3 * t) * Math.sin(w), dx = (cAt(1, y + 2) - cAt(1, y - 2)) / 4, dz = (cAt(2, y + 2) - cAt(2, y - 2)) / 4; return [s * (cx + px), y - px * dx - pz * dz, cz + pz]; }, true);
      tagged(face(g, (x, y, z) => [x - s * cAt(1, y), 0, z - cAt(2, y)]), true); add(g, mt('rib'));
    }
  }

  // ---------- Nähte ----------
  function stitches(d, V) {
    const { c, l, sh, flat, open, sakko, half, RA } = d, hem = c.band ? 0 : c.hem[0], X = half + 1, bs = V === 0 ? [0, 1] : [1], tail = c.hem[1] - c.hem[0], hl = (o, n) => Array.from({ length: n }, (_, i) => { const u = mix(-X, X, i / (n - 1)); return [u, mix(c.hem[0], c.hem[1], Math.pow(Math.abs(Math.sin(u / half * Math.PI / 2)), 2.4)) + o]; }), jersey = l.role === 'tee' || l.role === 'polo', E = (y, s, e) => { const x = l.edge(y, s) + e, w = flat(1, x, y, onFront(l.body, x, Math.min(y, 150))); return [s * w[0], w[1]]; }, line2 = (n, a, b, fn) => Array.from({ length: n }, (_, i) => fn(mix(a, b, i / (n - 1))));
    if (hem && !sakko && l.role !== 'coat' && c.quilt !== 'kammer') { const o = jersey ? [1.7, 2.1] : [tail > 2 ? 0.7 : 1.9]; for (const b of bs) { for (const k of o) sh.stitch(b, hl(k, tail > 1 ? 21 : 2)); sh.groove(b, hl(o[o.length - 1] + 0.25, tail > 1 ? 21 : 2), 0.18, 0.25); } }
    if (open && V === 0) for (const s of [1, -1]) { const ys = [Math.max(c.hem[0], c.band || 0) + 0.4, 150], w = c.zip ? 1.1 : l.role === 'coat' ? 0.8 : 3.1, p = e => line2(16, ys[0], ys[1], y => E(y, s, e)); if (!c.zip && l.role !== 'coat') sh.stitch(0, p(0.55)); sh.stitch(0, p(w)); sh.groove(0, p(w + 0.25), 0.18, 0.28); }
    // Knopfleiste geschlossener Hemden, kurze Leiste am Kragenshirt und Troyer
    if (!open && V === 0 && c.leiste != null) { const y0 = c.leiste || c.hem[0] + 0.4, w = c.zip ? 0.5 : 1.55; for (const s of [1, -1]) sh.stitch(0, [[s * w, y0], [s * w, 152]]); sh.groove(0, [[w + 0.28, y0], [w + 0.28, 152]], 0.2, 0.5); if (c.leiste) { sh.stitch(0, [[-w, y0], [w, y0]]); sh.groove(0, [[-w, y0 - 0.2], [w, y0 - 0.2]], 0.18, 0.5); } if (l.type === 'zip') sh.groove(0, [[0, y0], [0, 152]], 0.3, 0.9); }
    const woven = ['shirt', 'overshirt'].includes(l.role) || l.role === 'jacket' && ['denim', 'field'].includes(l.type);
    if (woven) { sh.stitch(1, [[-X, 145], [X, 145]]); sh.groove(1, [[-X, 145.4], [X, 145.4]], 0.18, 0.4); if (V === 0) { sh.stitch(0, [[-X, 154.4], [X, 154.4]]); sh.groove(0, [[-X, 154.9], [X, 154.9]], 0.18, 0.4); } }
    if (l.role === 'shirt') for (const s of [1, -1]) sh.groove(1, [[s * 1.6, 145], [s * 1.6, 128]], 0.3, 0.35);
    if (sakko || l.role === 'coat') { sh.groove(1, [[0, 158], [0, c.hem[0]]], 0.2, 0.55); for (const s of [1, -1]) sh.groove(1, line2(14, c.hem[0], 146, y => [s * (10.5 + 2.4 * sstep(112, 140, y) - 0.8 * sstep(100, 112, y)), y]), 0.18, 0.35); if (V === 0) for (const s of [1, -1]) sh.groove(0, line2(8, 97, 128, y => [s * (11.8 - 1.4 * Math.sin((y - 97) / 31 * Math.PI)), y]), 0.16, 0.3); }
    // Ärmelsaum und Manschette
    for (const b of [2, 3]) { const Y = Math.PI * RA + 1, e = c.end; if (c.cuff === 'naht') { for (const k of [1.6, 2.0]) sh.stitch(b, [[-Y, e + k], [Y, e + k]]); sh.groove(b, [[-Y, e + 2.2], [Y, e + 2.2]], 0.16, 0.25); } else if (c.cuff === 'hemd') { if (V === 0) { sh.stitch(b, [[-Y, e + 6.3], [Y, e + 6.3]]); sh.stitch(b, [[-Y, e + 0.9], [Y, e + 0.9]]); sh.groove(b, [[-Y, e + 6.7], [Y, e + 6.7]], 0.22, 0.6); } else { sh.stitch(b, [[-Y, e + 6.3], [-0.6, e + 6.3]]); sh.groove(b, [[-Y, e + 6.7], [-0.6, e + 6.7]], 0.22, 0.6); } } else if (c.cuff === 'glatt' && l.role !== 'coat' && l.role !== 'blazer') { sh.stitch(b, [[-Y, e + 2.2], [Y, e + 2.2]]); sh.groove(b, [[-Y, e + 2.5], [Y, e + 2.5]], 0.2, 0.3); } }
    if (l.type === 'denim' && V === 0) for (const s of [1, -1]) for (const x of [7.6, 14.2]) sh.stitch(0, [[s * (x + 1.4), 141], [s * x, c.hem[0]]]);
    if (V === 0 && l.stoff && l.stoff.print) { const p = []; for (let i = 0; i <= 24; i++) p.push([8.6 + 2.1 * Math.cos(i / 24 * TAU), 141 + 2.1 * Math.sin(i / 24 * TAU)]); sh.stitch(0, p); }
  }

  // ---------- Taschen, Knöpfe, Reißverschluss (nur ohne Foto, sonst zeigt sie das Foto) ----------
  const KNOPF = { fabric: 'rubber', hex: '#4A4334', hex2: '#6B634F', tile: 6, bump: 0.3, sheen: 0.1, gloss: 0.5, rough: 0.35 }, METALL = { fabric: 'metall', hex: '#A9A498', hex2: '#D9D5CB', tile: 6, bump: 0.2, sheen: 0, gloss: 1, rough: 0.3 };
  const knopfOf = (l, hex) => { if (l.role !== 'shirt' && l.role !== 'polo') return {}; const c = B.rgbOf(hex), h = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; return h > 0.55 ? { hex: '#EFEBE1', hex2: '#FFFFFF' } : { hex: B.hexOf(c.map(v => mix(v, 226, 0.34))), hex2: B.hexOf(c.map(v => mix(v, 240, 0.5))) }; };
  function extras(d) {
    const { c, l, on, sh, parts, A, a0, b0, f, env } = d, V0 = 176, q = env.q;
    const inv = u => { let a = 0, b = Math.PI; for (let i = 0; i < 28; i++) { const k = (a + b) / 2; if (A(k) < Math.abs(u)) a = k; else b = k; } return Math.sign(u) * (a + b) / 2; };
    const spot = (u, y) => { const w = inv(u), dx = a0 * Math.sin(w), dz = b0 * Math.cos(w); let a = 0.55, b = 1.6; for (let i = 0; i < 24; i++) { const k = (a + b) / 2; if (l.body(dx * k, y, dz * k - 0.4) < 0) a = k; else b = k; } const k = (a + b) / 2; return [dx * k, y, dz * k - 0.4]; };
    // Aufgesetztes Stück: Umriss als [b, links, rechts] von oben nach unten, u0 ist die Mitte im Stoff
    const patch = (rows, u0, top, lift, s, o) => {
      o = o || {}; const n = rows.length - 1, L = F.curve(rows.map((r, i) => [i / n, r[1]])), Q = F.curve(rows.map((r, i) => [i / n, r[2]])), Y = F.curve(rows.map((r, i) => [i / n, r[0]])), nx = o.nx || 14, ny = o.ny || 12, R = [];
      const g = S.grid(nx, ny, (i, j) => { const b = Y(j), a = mix(L(j), Q(j), i), p = spot(s * (u0 + a), top + b), h = on(p[0], p[1], p[2], lift * (0.5 + 0.5 * sstep(0, 0.12, j))); R.push(a, b, 0); return h ? h.p : p; }); face(g, () => [0, 0, 1]);
      const col = o.col || 2; S.cloth(parts[0], g, R, (t, a, b) => { const r = o.karte ? sh.at(col, a + (o.ku || 0), V0 + (o.kv || 0) + b) : sh.at(0, s * (u0 + a), top + b); return [s * (u0 + a), top + b, r[0], r[1]]; }, { thick: o.thick || 0.24, edgeWear: 0.4, flat: true });
    };
    const box = (w, h, r) => [[0, -w, w], [-h * 0.5, -w, w], [-h + r, -w, w], [-h + r * 0.3, -w + r * 0.5, w - r * 0.5], [-h, -w + r, w - r]];
    // Steppung einer Tasche in ein freies Feld der Nahtkarte
    const steppen = (col, w, h, r, ku, kv, ds) => { for (const e of ds) sh.stitch(col, [[-w + e, -0.2], [-w + e, -h + r + e * 0.4], [-w + r + e * 0.4, -h + e], [w - r - e * 0.4, -h + e], [w - e, -h + r + e * 0.4], [w - e, -0.2]].map(p => [p[0] + ku, V0 + kv + p[1]])); };
    const pair = fn => { fn(1); fn(-1); }, knobs = S.mesh(l.slot, Object.assign({}, KNOPF, knopfOf(l, d.mat.hex))), knob = (h, r, t) => { if (h) S.disc(knobs, h.p, h.n, r, t); }, metal = S.mesh(l.slot, METALL), at = (u, y, li) => { const p = spot(u, y); return on(p[0], p[1], p[2], li); };
    const E = (y, s, e) => { const x = l.edge(y, s) + e; return s * d.flat(1, x, y, onFront(l.body, x, Math.min(y, 150)))[0]; };
    if (c.tasche === 'klappe') { steppen(2, 4.6, 11, 1.5, 0, 0, [0.3, 0.95]); sh.stitch(3, [[-4.4, V0 - 0.45], [4.4, V0 - 0.45]]); sh.stitch(3, [[-4.4, V0], [-4.4, V0 - 3.4], [0, V0 - 4.8], [4.4, V0 - 3.4], [4.4, V0]]); pair(s => { patch(box(4.6, 11, 1.4), 14.4, 140.4, 0.24, s, { karte: true, col: 2 }); patch([[0, -4.8, 4.8], [-1.8, -4.8, 4.8], [-3.6, -4.8, 4.8], [-4.5, -2.4, 2.4], [-5.2, -0.2, 0.2]], 14.4, 141.6, 0.5, s, { karte: true, col: 3, ny: 8 }); knob(at(s * 14.4, 137.5, 0.78), 0.55, 0.24); }); }
    if (c.tasche === 'jeansjacke') { steppen(2, 4.2, 8.4, 1.2, 0, 0, [0.35]); pair(s => { patch(box(4.2, 8.4, 1), 13.2, 139.4, 0.24, s, { karte: true, col: 2 }); patch([[0, -4.4, 4.4], [-1.4, -4.4, 4.4], [-2.8, -4.4, 4.4], [-3.8, -2, 2], [-4.4, -0.2, 0.2]], 13.2, 141.2, 0.5, s, { ny: 7 }); knob(at(s * 13.2, 138, 0.78), 0.5, 0.22); }); }
    if (c.tasche === 'field') { steppen(2, 5, 10, 1, 0, 0, [0.35]); steppen(3, 6.4, 13.2, 1, 0, 0, [0.35]); pair(s => { patch(box(5, 10, 1), 13.6, 141, 0.26, s, { karte: true, col: 2 }); patch(box(5.2, 3.4, 0.6), 13.6, 142.2, 0.55, s, { ny: 6 }); patch(box(6.4, 13.2, 1), 15.6, 103, 0.3, s, { karte: true, col: 3 }); patch(box(6.6, 4, 0.6), 15.6, 104.2, 0.6, s, { ny: 6 }); }); }
    if (c.tasche === 'parka') { steppen(3, 6.6, 12, 1, 0, 0, [0.35]); pair(s => { patch(box(6.6, 12, 1), 17, 96.4, 0.3, s, { karte: true, col: 3 }); patch(box(6.8, 4.2, 0.6), 17, 97.6, 0.62, s, { ny: 6 }); }); }
    if (c.tasche === 'bauch') { sh.stitch(2, [[-8.2, V0 - 0.5], [8.2, V0 - 0.5]]); for (const s of [1, -1]) sh.stitch(2, [[s * 8.0, V0 - 0.2], [s * 13.4, V0 - 12.4], [s * 13.4, V0 - 15.4]]); patch([[0, -8.6, 8.6], [-4, -10.4, 10.4], [-9, -12.8, 12.8], [-12.6, -14, 14], [-16, -14, 14]], 0, 113.4, 0.34, 1, { karte: true, col: 2, nx: 26, ny: 14, thick: 0.4 }); }
    if (c.tasche === 'paspel' || c.tasche === 'mantel') { const co = c.tasche === 'mantel', y = co ? 95.2 : 97.4, u = co ? 20 : 17.4, w = co ? 7.4 : 6.6; pair(s => patch([[0, -w, w], [-0.8, -w, w], [-3.4, -w, w], [-4.4, -w + 0.3, w - 0.3], [-4.8, -w + 0.8, w - 0.8]].map(r => [r[0], r[1], r[2]]), u, y, 0.42, s, { ny: 7, thick: 0.34 })); if (!co) patch([[0, -4.6, 4.6], [-0.7, -4.6, 4.6], [-1.6, -4.6, 4.6], [-2.2, -4.6, 4.6]], 14.6, 137.2, 0.3, 1, { ny: 5, thick: 0.24 }); }
    if (c.tasche === 'schraeg') pair(s => { const p = []; for (let i = 0; i <= 12; i++) { const h = at(s * (13.4 + i / 12 * 2.6), 105 - i / 12 * 11, 0.16); if (h) p.push(h.p); } S.tube(metal, p, 0.3, 0.14, p0 => norm([p0[0], 0, p0[2]])); });
    // Knöpfe: offen auf der linken Leiste, geschlossen in der Mitte
    if (c.knopf) for (const y of c.knopf) { if (y < c.hem[0] + 2.5 && !c.band) continue; const r = l.role === 'coat' ? 1.15 : l.role === 'blazer' ? 0.95 : l.role === 'shirt' ? 0.5 : 0.62, u = l.role === 'coat' ? E(y, -1, 2.4) : l.role === 'blazer' ? (y > 110 ? 0.2 : -0.6) : c.front === 'offen' ? E(y, -1, 1.8) : 0; if (l.role === 'blazer' && y < 110) { const x = l.SX(y); knob(at(-(d.flat(1, x + 1.7, y, onFront(l.body, x + 1.7, y))[0]), y, 0.05), r, 0.3); continue; } knob(at(u, y, l.role === 'cardigan' ? 0.62 : 0.03), r, l.role === 'shirt' ? 0.18 : 0.28); if (c.front === 'offen' && !photoOf(l) && l.role !== 'coat') { const e = E(y, 1, 1.8); for (const k of [-0.1, 0.1]) sh.stitch(0, [[e + k, y - 0.75], [e + k, y + 0.75]]); sh.groove(0, [[e, y - 0.7], [e, y + 0.7]], 0.14, 0.9); } }
    if (l.role === 'cardigan' && !l.open) { const y1 = c.vy + 0.8, y0 = c.band; const m = S.mesh(l.slot, d.rib); m.id = l.id; const g = S.grid(5, q ? 16 : 34, (i, j) => { const y = mix(y1, y0, j), x = mix(-1.5, 1.5, i), h = y > c.hem[0] + 0.6 ? on(x, y, onFront(f, x, y), 0.26) : null; return h ? h.p : [x, y, onFront(l.body, x, c.hem[0]) + 0.62 - 0.55 * sstep(c.hem[0] - 1, y0, y)]; }); face(g, () => [0, 0, 1]); S.cloth(m, g, g.P, (t, x, y) => [x * 1.4, y, 0, 0], { thick: 0.4, flat: true }); parts.push(m); for (const y of c.knopf) { const h = on(0, y, onFront(f, 0, y), 0.3); if (h) S.disc(knobs, h.p.map((v, i) => v + h.n[i] * 0.28), h.n, 0.72, 0.28); } }
    if (c.cuff === 'hemd') for (const s of [1, -1]) { const y = c.end + 3.4, w = -0.75, p = [s * (l.arm.at(1, y) + l.arm.at(3, y) * Math.cos(w)), y, l.arm.at(2, y) + l.arm.at(4, y) * Math.sin(w)]; knob(on(p[0], p[1], p[2], 0.02), 0.45, 0.2); }
    if (l.role === 'blazer') for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const y = c.end + 2.2 + i * 1.9, w = -1.0, p = [s * (l.arm.at(1, y) + l.arm.at(3, y) * Math.cos(w)), y, l.arm.at(2, y) + l.arm.at(4, y) * Math.sin(w)]; knob(on(p[0], p[1], p[2], 0.02), 0.5, 0.2); }
    // Reißverschluss an beiden Kanten, am Troyer in der Mitte
    if (c.zip && c.front === 'offen') for (const s of [1, -1]) { const p = [], y0 = c.band || c.hem[0]; for (let i = 0; i <= 130; i++) { const y = mix(y0 + 0.6, 150.6, i / 130), x = l.edge(y, s) + 0.1, h = on(s * x, Math.max(y, c.hem[0] + 0.5), onFront(l.body, x, Math.max(y, c.hem[0] + 0.5)), 0.17); if (h) p.push(y < c.hem[0] + 0.5 ? [h.p[0], y, h.p[2]] : h.p); } S.tube(metal, p, 0.24, 0.16, () => [0, 0, 1]); }
    if (l.type === 'zip' && l.role === 'knit') { const p = []; for (let i = 0; i <= 20; i++) { const y = mix(c.leiste, 150.4, i / 20), h = on(0, y, onFront(f, 0, y), 0.06); if (h) p.push(h.p); } S.tube(metal, p, 0.26, 0.14, () => [0, 0, 1]); const h = p[0]; if (h) S.tube(metal, [h, [h[0], h[1] - 1, h[2] + 0.16], [h[0], h[1] - 2.2, h[2] + 0.1]], 0.3, 0.12, () => [0, 0, 1]); }
    if (c.guertel) guertel(d, metal);
    for (const k of [knobs, metal]) if (k.idx.length) { k.id = l.id; parts.push(k); }
  }
  const photoOf = l => !!l.photo;
  // Trenchcoat: Gürtel, offen herabhängend in den Schlaufen
  function guertel(d, metal) {
    const { l, parts, on, f } = d, y = 108.8, e = s => Math.asin(clamp(l.edge(y, s) / l.body.at(3, y), 0, 0.9)), g = S.grid(d.env.q ? 40 : 80, 4, (s, t) => { const w = mix(e(1) + 0.05, TAU - e(-1) - 0.05, s), yy = y + 1.9 - 3.8 * t, x0 = l.body.at(3, yy) * Math.sin(w), z0 = l.body.at(2, yy) + l.body.at(4, yy) * Math.cos(w), p = settle(f, [x0, yy, z0], 0), h = on(p[0], p[1], p[2], 0.35); return h ? h.p : p; }); face(g, (x, y0, z) => [x, 0, z]); S.cloth(parts[0], g, g.P, (t, x, yy, z) => [x + z, yy, ...d.sh.at(1, clamp(x, -20, 20), 178 + (yy - y))], { thick: 0.4, flat: true, inside: true });
    const h = on(-l.edge(y, -1) - 1.4, y, onFront(l.body, l.edge(y, -1) + 1.4, y), 0.9); if (h) S.tube(metal, [[-1.6, 2.3], [1.6, 2.3], [1.6, -2.3], [-1.6, -2.3], [-1.6, 2.3]].map(p => [h.p[0] + p[0], h.p[1] + p[1], h.p[2] + p[0] * 0.2]), 0.3, 0.2, () => [0, 0, 1]);
  }

  // Daunenkammern: Wülste zwischen den Steppnähten, kleine Fältchen an der Naht
  function puff(m, f, l) {
    const g = [0, 0, 0, 0], P = m.P, H = 6.6; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], arm = l.arms !== false && l.isArm(x, y, z) > 0, v = arm ? y + (Math.abs(x) - l.cAt(1, y)) * -0.2 : y, q = (v - 87) / H, t = q - Math.floor(q), w = Math.atan2(x, z) * 9 + (arm ? x : 0), b = Math.pow(4 * t * (1 - t), 0.55), wr = noise3(x * 0.75, Math.floor(q) * 5.3, z * 0.75) * 0.5 + noise3(w * 0.4, v * 0.5, 3) * 0.3; F.grad(f, x, y, z, g); const k = (arm ? 0.95 : 1.25) * b * (1 + 0.28 * wr) - 0.25; for (let c = 0; c < 3; c++) P[i + c] += g[c] * k; }
  }
  // Rautensteppung: feine Wölbung zwischen den Linien, Linien als Naht
  function rhombus(m, f, d) {
    const { place, sh, half } = d, g = [0, 0, 0, 0], P = m.P, T = m.T, H = 6, done = new Uint8Array(P.length / 3); for (let i = 0; i < T.length; i++) { const v = T[i]; if (done[v]) continue; done[v] = 1; const w = place(m.tag[(i / 3) | 0], P[v * 3], P[v * 3 + 1], P[v * 3 + 2]), a = Math.abs(Math.sin((w[0] + w[1]) / H * Math.PI / 1.414)), b = Math.abs(Math.sin((w[0] - w[1]) / H * Math.PI / 1.414)); F.grad(f, P[v * 3], P[v * 3 + 1], P[v * 3 + 2], g); const k = 0.42 * Math.sqrt(a * b) - 0.1; for (let c = 0; c < 3; c++) P[v * 3 + c] += g[c] * k; }
    const D = H * 1.414, X = half + 1; for (let c = 0; c < 4; c++) { const B0 = d.c.hem[0] - 1, B1 = c > 1 ? 152 : 160, W0 = c > 1 ? Math.PI * d.RA + 0.5 : X; for (let i = 0; i < 40; i++) { const k = i * D; for (const s of [1, -1]) { const y0 = Math.max(B0, k - W0), y1 = Math.min(B1, k + W0); if (y1 - y0 < 1) continue; const p = [[s * (k - y0), y0], [s * (k - y1), y1]]; sh.stitch(c, p); sh.groove(c, p, 0.3, 0.5); } } }
  }

  // Hemdmanschette, die unter dem Ärmel der Lage darüber hervorschaut
  function cuffs(l, env) {
    const { c, cAt } = l, out = S.mesh(l.slot, env.mat(l, c.fabric)), y0 = c.end - 0.1; out.id = l.id; if (l.photo) { const t = B.tint(l.photo, 24, 100, 31, 106) || B.tint(l.photo, -31, 100, -24, 106); if (t) out.mat.hex = B.hexOf(t); }
    for (const s of [1, -1]) { const g = S.grid(env.q ? 24 : 40, 5, (u, t) => { const w = u * TAU, y = mix(y0 + 5, y0, t), cx = cAt(1, y), cz = cAt(2, y), px = 3.05 * Math.cos(w), pz = 3.65 * Math.sin(w), dx = (cAt(1, y + 2) - cAt(1, y - 2)) / 4, dz = (cAt(2, y + 2) - cAt(2, y - 2)) / 4; return [s * (cx + px), y - px * dx - pz * dz, cz + pz]; }, true); face(g, (x, y, z) => [x - s * cAt(1, y), 0, z - cAt(2, y)]); S.cloth(out, g, g.P, (t, x, y, z) => [x + z, y, 0, 0], { thick: 0.3, flat: true }); }
    return [out];
  }

  root.Oben3D = { cuffs, geom, build, onTop, onFront, settle, plain, line, turn, face, wild, tab, norm, cross, KNOPF, METALL };
})(typeof window !== 'undefined' ? window : globalThis);
