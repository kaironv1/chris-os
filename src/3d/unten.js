/* Chris OS, Figur in 3D: Hosen, Schuhe, Gürtel (Unten3D). Passformen wie PANTS in src/figure.js, Höhen in cm über dem Boden. */
(function (root) {
  'use strict';
  const F = root.Form3D, S = root.Schnitt3D, B = root.Foto3D, O = root.Oben3D, { clamp, mix, sstep, smin, loft, noise3 } = F, { TAU, trim, seam } = S, { tab, settle, onFront, onTop, face, norm, wild, plain } = O;

  // Beine je Passform: Höhe, außen, innen (Abstand zur Mitte)
  const LEG = {
    Slim: { o: [[4.4, 14.6], [22, 15.0], [38, 16.0], [53, 15.4], [74, 16.8], [90, 17.7], [97.5, 17.6], [109.2, 15.4]], i: [[4.4, 5.8], [22, 5.2], [38, 4.4], [53, 4.8], [73, 2.8], [81, 1.5], [85.4, 0]] },
    Regular: { o: [[4.4, 15.4], [22, 15.9], [38, 16.3], [53, 16.0], [74, 17.4], [90, 18.1], [97.5, 18.0], [109.2, 15.6]], i: [[4.4, 5.0], [22, 4.6], [38, 3.9], [53, 4.2], [73, 2.6], [81, 1.4], [85.4, 0]] },
    Relaxed: { o: [[4.4, 16.8], [22, 17.4], [38, 17.8], [53, 17.8], [74, 18.7], [90, 18.9], [97.5, 18.7], [109.2, 15.9]], i: [[4.4, 3.8], [22, 3.4], [38, 3.0], [53, 3.2], [73, 1.9], [81, 1.0], [85.2, 0]] },
    Tapered: { o: [[4.4, 14.6], [22, 15.3], [38, 16.1], [53, 16.2], [74, 17.9], [90, 18.5], [97.5, 18.3], [109.2, 15.7]], i: [[4.4, 5.8], [22, 5.0], [38, 4.0], [53, 4.1], [73, 2.3], [81, 1.2], [85.4, 0]] }
  };
  const DEPTH = [[-2, 7.4], [5, 7.3], [22, 7.0], [38, 7.1], [53, 7.1], [66, 8.1], [77, 9.5], [84, 10.7], [91, 11.9]], CZ = [[-2, -1.1], [5, -1.1], [22, -0.9], [38, -0.7], [53, 0.3], [66, 0.4], [77, 0.1], [84, -0.3], [91, -0.7]];
  const JL = [[-9, 84, 2, 89, 1.1, 0.75], [-9, 81.5, 4, 82, 1.1, 0.9], [-9, 78, 3, 73.5, 1.2, 0.75], [-8, 73, 1, 66, 1.4, 0.6], [17, 59, 27, 58, 1.2, 1.12], [14, 55, 26, 53, 1.2, 1.42], [15, 49.5, 27, 48.5, 1.2, 1.2], [-17, 57, -6, 62, 1.4, 0.9], [-16, 51, -4, 46.5, 1.5, 1.05], [7, 56, 15, 60, 1.4, 0.82], [6, 48, 14, 43, 1.5, 0.9], [-3, 25, 10, 20.5, 1.3, 0.9], [12, 28, 22, 23.5, 1.3, 0.9], [-15, 23, -5, 17.5, 1.2, 0.98], [2, 14.5, 14, 11, 1.2, 0.98], [-12, 12.5, 0, 9.5, 1.1, 0.98], [18, 78, 28, 80.5, 1.4, 0.98], [17, 84, 27, 87, 1.4, 0.9], [6, 82, 9, 66, 1.8, 0.6]];

  /* l: { type: jeans|stoff|chino, fit, kurz, falte (Bügelfalte), bund (Bund sichtbar), photo } */
  function geom(l) {
    const T = LEG[l.fit] || LEG.Regular, P = l.photo && !l.photo.top ? l.photo : null, at = (E, y) => E[clamp(Math.round((194 - y) * 4), 0, 799)], kurz = l.kurz;
    // Breite aus dem Foto, solange sie zu einer Hose passt
    const side = (k, y) => { let v = tab(T[k], y); if (kurz) v = k === 'o' ? Math.max(v, tab([[52, 18.9], [74, 18.8], [90, 18.5]], Math.min(y, 90))) - (y > 90 ? 0 : 0) : Math.min(v, tab([[52, 1.7], [74, 1.6], [85, 0]], y)); if (P && y < 100 && (k === 'o' || y < 80)) { const e = P.E.map(E => at(k === 'o' ? E.out : E.side, y)), m = (e[0] + e[1]) / 2; v = clamp(m, v - 1.2, v + 1.8); } return v; };
    const hem = kurz ? clamp(P ? 194 - P.hem : 57, 42, 74) : P ? clamp(194 - P.hem, 2.6, 14) : l.type === 'jeans' ? 3.5 : 4.2, ys = [-2, 5, 13, 22, 38, 53, 66, 77, 84, 91], R = ys.map(y => { const o = side('o', Math.max(y, 4.4)), i = y >= 85 ? 0 : side('i', Math.max(y, 4.4)), a = (o - i) / 2, a0 = (tab(LEG.Regular.o, y) - tab(LEG.Regular.i, y)) / 2; return [y, (o + i) / 2 - (y > 88 ? 0.2 : 0), tab(CZ, y), a, Math.max(tab(DEPTH, y) * Math.pow(a / a0, 0.85), kurz ? 0 : tab([[4, 7.8], [8, 7.5], [16, 6.2], [22, 0]], y)) + (kurz && y < 80 ? 1.0 : 0)]; });
    const w = side('o', 94) - 18.05, leg = loft(R), hips = loft([[82, 0, -0.7, 16.6 + w, 11.4 + w * 0.5], [88, 0, -0.9, 17.7 + w, 12.7 + w * 0.6], [94, 0, -1.1, 17.8 + w, 13.0 + w * 0.6], [100, 0, -0.8, 17.3 + w * 0.8, 12.3 + w * 0.5], [105, 0, -0.35, 16.4 + w * 0.4, 11.45 + w * 0.2], [109.4, 0, -0.1, 16.0, 11.0], [112, 0, 0, 15.8, 10.8]], 2.3);
    const f = (x, y, z) => { const b = leg(Math.abs(x), y, z); return y > 78 ? smin(hips(x, y, z), b, 2.6) : Math.min(b, y > 74 ? hips(x, y, z) : 99); };
    return Object.assign(l, { f, leg, hips, R, hem, top: l.bund ? 109.2 : 101, wall: 1.0 });
  }

  function build(l, env) {
    const { f, leg, hips } = l, q = env.q, box = [-26, Math.max(-1, l.hem - 4), -18, 26, l.top + 3, 27], mat = env.mat(l, l.type === 'jeans' ? 'denim' : 'twill'), jeans = l.type === 'jeans', kurz = l.kurz, photo = l.photo;
    let m = F.surface(f, box, q ? 1.7 : 1.1); const cor = F.bake(f, box, 1.6); m = F.relax(m, f, 6, cor);
    m = trim(m, (x, y) => l.top - y, f); m = F.largest(trim(m, (x, y, z) => y - l.hem - (kurz ? 0 : (z + 8) * 0.13), f)); m = seam(m, (x, y, z) => z + 0.6, f); m = seam(m, x => x, f);
    const rest = Float64Array.from(m.P), inn = F.bake((x, y, z) => Math.min(F.TORSO(x, y, z), F.LEG(Math.abs(x), y, z), y < 21 && !kurz ? env.shoe(x, y, z) + 0.1 : 99), box, 1.2), a1 = leg.at(3, 45), b1 = leg.at(4, 45), Al = S.arc(a1 + 0.3, b1 + 0.5), Ul = 2 * Al(Math.PI), k = Ul / 43.6;
    const fm = kurz ? 0.7 : jeans ? 1 : l.falte ? 0.45 : 0.72, list = JL.filter(c => c[1] > l.hem + 6 && c[3] > l.hem + 4).map(c => [c[0] * k, c[1], c[2] * k, c[3], c[4], c[5]]);
    for (const s of [1, -1]) F.crease(m, f, (x, y, z) => (s * x < 0.2 || y > 90 ? null : [Al(Math.atan2((s * x - leg.at(1, y)) / (a1 + 0.3), (z - leg.at(2, y)) / (b1 + 0.5))), y, Ul]), wild(list, s > 0 ? 61 : 83, fm));
    F.drape(m, { field: f, inner: [inn, 0.42], outer: [cor, l.falte ? 0.9 : 1.25], floor: 0.9, seed: 5, jitter: l.falte ? 0.15 : 0.35, steps: q ? 60 : 92, bend: jeans ? 0.42 : 0.5, grav: 0.9, ease: (x, y, z, dx, dy) => 1 + dy * dy * (kurz ? 0.004 : (0.006 + 0.03 * sstep(30, 8, y)) * (jeans ? 1 : 0.6)), hold: (x, y) => (y > 96 ? 0.6 : 0) }); F.press(F.fair(m, 2), l.druck);
    // Bügelfalte: feiner Grat vorn und hinten auf der Beinmitte
    if (l.falte) { const P = m.P; for (let i = 0; i < P.length; i += 3) { const y = rest[i + 1], ax = Math.abs(rest[i]), dx = ax - leg.at(1, y), k0 = Math.exp(-Math.pow(dx / 0.9, 2)) * sstep(92, 74, y); if (k0 > 0.01) P[i + 2] += (rest[i + 2] > -0.6 ? 0.55 : -0.4) * k0; } }
    const A = S.arc(a1, b1), H = S.arc(17.6, 12.6), wide = 13 + A(2.4), v0 = Math.max(0, Math.floor(l.hem) - 6), sh = S.sheet(v0, 112 - v0, Math.max(54, wide * 2 + 2));
    const place = (t, x, y, z) => { const front = t & 2, s = t & 1 ? 1 : -1, ax = s * x, cx = leg.at(1, y), cz = leg.at(2, y), a = leg.at(3, y), b = leg.at(4, y), w = Math.atan2((ax - cx) / a, (front ? z - cz : cz - z) / b), k = sstep(78, 90, y); let g = 13 + A(clamp(w, -2.6, 2.6)); if (k) g = mix(g, 0.6 + H(Math.atan2(ax / 17.6, (front ? z + 0.8 : -z - 0.8) / 12.6)), k); const u = s * g * (front ? 1 : -1), r = sh.at(front ? 0 : 1, u, y); return [u, y, r[0], r[1]]; };
    // Nähte
    const fr = photo ? [1] : [0, 1], X = wide + 1, saum = l.hem + (kurz ? 1.9 : 2.2);
    if (jeans || kurz || l.type === 'chino') for (const c of fr) for (const s of [1, -1]) sh.stitch(c, [[s * 0.4, saum + (kurz ? 0 : c ? -0.9 : 0.4)], [s * X, saum + (kurz ? 0 : c ? -0.9 : 0.4)]]);
    if (jeans) for (const s of [1, -1]) { const P = [[5.6, 101], [5.3, 87.8], [12.4, 84.6], [19.6, 87.8], [19.6, 101]].map(p => [s * p[0], p[1]]), i2 = d => [[5.6 + d, 101], [5.3 + d, 87.8 + d * 0.7], [12.4, 84.6 + d * 1.05], [19.6 - d, 87.8 + d * 0.7], [19.6 - d, 101]].map(p => [s * p[0], p[1]]); sh.fill(1, P, 20, -6); sh.groove(1, P, 0.22, 0.7); sh.stitch(1, i2(0.4)); sh.stitch(1, i2(1.05)); if (l.bund) sh.stitch(1, [[s * 5.6, 101], [s * 19.6, 101]]); }
    else for (const s of [1, -1]) { sh.groove(1, [[s * 6, 97.6], [s * 19, 97.6]], 0.28, 0.9); sh.groove(1, [[s * 6, 98.8], [s * 19, 98.8]], 0.18, 0.5); }
    const st = jeans ? (c, p) => { sh.stitch(c, p); } : () => {};
    if (!photo) { st(0, [[0.9, 101], [0.9, 85]]); if (jeans && l.bund) { st(0, [[4.2, 105], [4.2, 93], [2.4, 88.6], [0.6, 87]]); st(0, [[3.7, 105], [3.7, 93], [2.1, 89.2], [0.6, 87.6]]); } sh.groove(0, [[0.3, 105], [0.3, 84]], 0.25, 0.5); if (l.bund) for (const s of [1, -1]) { const p = jeans ? [[8, 105.4], [9.4, 102.6], [13, 101], [18, 100.4], [24, 100.2]] : [[12.6, 105.4], [21.4, 92]]; sh.groove(0, p.map(a => [s * a[0], a[1]]), 0.24, 0.8); st(0, p.map(a => [s * a[0], a[1] - 0.5])); st(0, p.map(a => [s * a[0], a[1] - 1.1])); } }
    sh.stitch(1, [[0.8, 101], [0.8, 84]]); sh.groove(1, [[0.2, 105], [0.2, 84]], 0.25, 0.5);
    if (l.bund) for (const c of fr) { sh.groove(c, [[-X, 105.3], [X, 105.3]], 0.2, 0.7); if (jeans) { sh.stitch(c, [[-X, 105.8], [X, 105.8]]); sh.stitch(c, [[-X, 108.7], [X, 108.7]]); } if (jeans && c) for (const s of [1, -1]) { sh.groove(1, [[s * 0.2, 101.4], [s * 24, 104]], 0.2, 0.5); sh.stitch(1, [[s * 0.2, 101], [s * 24, 103.6]]); } }
    // Farbkarte
    let color = null; const pat = l.stoff && l.stoff.pat; if (photo || pat) {
      const panels = []; if (photo) for (const s of [1, -1]) { const b = sh.bounds(), seen = new Uint8Array(m.P.length / 3); for (let i = 0; i < m.T.length; i++) { const t = m.tag[(i / 3) | 0], v = m.T[i]; if (!(t & 2) || (t & 1 ? 1 : -1) !== s || seen[v]) continue; seen[v] = 1; const w = place(t, rest[v * 3], rest[v * 3 + 1], rest[v * 3 + 2]); b.put(w[1], Math.abs(w[0])); } b.lo.forEach((x, j) => { if (x === x && v0 + j / sh.PY > 88) b.lo[j] = 0; }); panels.push({ col: 0, s, kind: 'bein', lo: b.lo, hi: b.hi }); }
      const y0 = kurz ? l.hem + 3 : 44; color = B.paint({ sh, photo, cloth: photo ? null : B.pattern(pat, l.stoff.hex, l.stoff.hex2, false), panels, find: [[6, y0, 20, 80], [-20, y0, -6, 80]] }); if (color.hex) { mat.hex = color.hex; if (jeans) mat.hex2 = lighter(color.hex); }
    }
    const out = S.mesh(l.slot, mat); out.sheet = sh; out.color = color; out.id = l.id;
    const wear = jeans ? (x, y, z) => { const ax = Math.abs(x), cx = leg.at(1, y), n = noise3(x * 0.22, y * 0.07, z * 0.2) * 0.5 + 0.5; const thigh = Math.exp(-Math.pow((ax - cx + 0.6) / 4.2, 2)) * sstep(34, 62, y) * (1 - sstep(82, 96, y)) * (z > 0 ? 1 : 0.25), seat = z < 0 ? Math.exp(-Math.pow((ax - 9) / 5, 2)) * sstep(72, 84, y) * 0.55 : 0; return clamp((thigh * 0.40 + seat * 0.7) * (0.6 + 0.6 * n) + 0.02, 0, 0.7); } : null;
    S.cloth(out, m, rest, place, { thick: jeans ? 0.36 : 0.28, edgeWear: jeans ? 0.45 : 0, wear, seams: 3, inside: kurz }); const parts = [out];
    if (l.bund) {
      const on = S.follow(m, rest), ring = (w, y) => { const p = [hips.at(3, y) * Math.sin(w), y, hips.at(2, y) + hips.at(4, y) * Math.cos(w)]; return settle(f, p, 0); }, loop = (w, hi) => { const g = S.grid(4, 12, (i, j) => { const y = mix(109.6, 104.8, j), a = w + (i - 0.5) * 0.062, p = ring(a, Math.min(y, 109)), h = on(p[0], p[1], p[2], 0.16 + hi * Math.sin(Math.PI * j)); return h ? [h.p[0], y, h.p[2]] : p; }); face(g, (x, y, z) => [x, 0, z]); S.cloth(out, g, g.P, (t, x, y, z) => { const r = sh.at(1, 24, y); return [x + z, y, r[0], r[1]]; }, { thick: 0.2, flat: true, edgeWear: 0.4 }); };
      for (const w of [0.62, -0.62, 1.5, -1.5, 2.45, -2.45, Math.PI]) loop(w, l.guertel ? 0.75 : 0.3);
      if (!l.guertel) { const h = on(0, 107.2, onFront(f, 0, 107.2), 0.05), k = S.mesh(l.slot, jeans ? O.METALL : O.KNOPF); if (h) S.disc(k, h.p, h.n, 0.85, 0.3); k.id = l.id; parts.push(k); }
      if (l.guertel) parts.push(...belt(l.guertel, env, ring, on, f));
    }
    return parts;
  }
  const lighter = h => B.hexOf(B.rgbOf(h).map((v, i) => mix(v, [205, 214, 226][i], 0.55)));

  function belt(l, env, ring, on, f) {
    const q = env.q, m = S.mesh(l.slot, env.mat(l, 'leather')), k = S.mesh(l.slot, O.METALL), g = S.grid(q ? 60 : 110, 6, (s, t) => { const w = s * TAU, y = mix(108.9, 105.6, t), p = ring(w, y), h = on(p[0], p[1], p[2], 0.3 + 0.1 * Math.sin(Math.PI * t)); return h ? [h.p[0], y, h.p[2]] : p; }, true); m.id = k.id = l.id;
    face(g, (x, y, z) => [x, 0, z]); S.cloth(m, g, g.P, (t, x, y, z) => [Math.atan2(x, z) * 14, y, 0, 0], { thick: 0.3, flat: true });
    const h = on(0, 107.25, onFront(f, 0, 107.25), 0.62); if (h) { const c = h.p; S.tube(k, [[-2.1, 1.9], [0, 2.0], [2.1, 1.9], [2.35, 0], [2.1, -1.9], [0, -2.0], [-2.1, -1.9], [-2.35, 0], [-2.1, 1.9]].map(p => [c[0] + p[0], c[1] + p[1], c[2] - Math.abs(p[0]) * 0.06]), 0.28, 0.2, () => [0, 0, 1]); S.tube(k, [[-2.2, 0], [0, 0.05], [2.4, 0]].map(p => [c[0] + p[0], c[1] + p[1], c[2] + 0.12]), 0.16, 0.14, () => [0, 0, 1]); }
    return [m, k];
  }

  // ---------- Schuhe: eigene Achse von der Ferse (−8) zur Spitze (21,6), Form je Art ----------
  const SCHUH = {
    sneaker: { H: S.upH, sole: 2.7, w: () => 1, heel: 0, up: 1.6 },
    derby: { H: F.curve([[-8, 4.6], [-7, 6.4], [-5, 7.3], [-1, 7.2], [2.5, 8.0], [4.6, 8.8], [6.2, 8.0], [8.5, 6.2], [11, 4.8], [14, 3.9], [17, 3.35], [19.3, 2.8], [20.8, 2.1], [21.6, 1.1], [21.9, 0.2]]), sole: 1.0, w: w => 0.97 - 0.13 * sstep(13, 20, w), heel: 1.3, up: 0.9 },
    loafer: { H: F.curve([[-8, 4.0], [-7, 5.4], [-5, 5.9], [-1, 5.6], [2.5, 6.0], [4.6, 6.8], [6.4, 6.5], [8.5, 5.7], [11, 4.7], [14, 3.85], [17, 3.3], [19.3, 2.75], [20.8, 2.0], [21.6, 1.0], [21.9, 0.2]]), sole: 1.0, w: w => 0.98 - 0.1 * sstep(13, 20, w), heel: 1.0, up: 0.9 },
    boot: { H: F.curve([[-8, 5.6], [-7, 7.6], [-5, 8.6], [-1, 9.0], [2.5, 9.8], [4.6, 10.0], [6.2, 8.9], [8.5, 7.0], [11, 5.6], [14, 4.6], [17, 4.05], [19.3, 3.4], [20.6, 2.5], [21.4, 1.3], [21.9, 0.2]]), sole: 1.7, w: () => 0.99, heel: 1.2, up: 1.2, shaft: 17 }
  };
  const lift = (K, w) => K.heel * sstep(10, 1, w);
  function upper(K) {
    const SW = S.soleW, SC = S.soleC, shaft = K.shaft ? loft([[2, 0, -2.0, 3.9, 6.0], [9, 0, -2.0, 4.0, 5.9], [13, 0, -1.9, 3.95, 5.5], [K.shaft, 0, -1.8, 4.0, 5.5]]) : null;
    return (u, y, w) => { const W = Math.max(0.08, SW(w) * K.w(w)), H = Math.max(0.3, K.H(w)), y0 = K.up + lift(K, w), t = (y - y0) / (H - 0.2), a = Math.abs(u - SC(w)) / W, q = Math.max(t, 0), p = 2.7, s = Math.pow(Math.pow(a, p) + Math.pow(q, p), 1 / p); let d = (s - 1) * Math.min(W, H) * 0.85; if (shaft) d = smin(d, Math.max(shaft(u, y, w), y - K.shaft), 2.4); return Math.max(d, y0 - 0.4 - y) + Math.max(0, w - 21.9, -8.2 - w); };
  }
  const typeOf = l => SCHUH[l.type] ? l.type : 'sneaker';
  // Zum Anstoßen für den Hosensaum; auf der Schnürung liegt er etwas höher, sonst stößt sie durch den Stoff
  function hit(l) { l = l || { type: 'loafer' }; const type = typeOf(l), K = SCHUH[type], U = upper(K), ls = type === 'sneaker' ? 0.42 : type === 'loafer' ? 0 : 0.3; return (x, y, z) => { const s = x < 0 ? -1 : 1, q = S.toFoot(x, z, s), a = 4.15 + (K.shaft ? 0.25 : 0), b = 6.75, u = q[0] / a, w = (q[1] + 2.0) / b, k = Math.sqrt(u * u + w * w), g = Math.sqrt(u * u / (a * a) + w * w / (b * b)), d = g < 1e-5 ? -a : k * (k - 1) / g, t = y - (K.shaft || (l.type === 'loafer' ? 8.2 : 10.4)), col = t > 0 ? (d > 0 ? Math.hypot(d, t) : t) : d; return Math.min(col, q[1] > 1 ? U(q[0], y, q[1]) - (ls && y > 4 ? ls * sstep(4, 2.6, Math.abs(q[0])) * sstep(2.6, 4.6, q[1]) * sstep(17, 14.5, q[1]) : 0) : 99); }; }

  function shoes(l, env) {
    const q = env.q, type = typeOf(l), K = SCHUH[type], h = q ? 0.8 : 0.5, U0 = upper(K), up = (x, y, z) => { const a = S.toFoot(x, z, 1); return U0(a[0], y, a[1]); }, box = [2, -0.4, -12, 20.5, (K.shaft || 11) + 2, 24.5];
    const mat = env.mat(l, 'leather'), sneaker = type === 'sneaker', dark = B.rgbOf(mat.hex).reduce((a, v) => a + v, 0) < 330, mk = (o) => { const m = S.mesh(l.slot, Object.assign({}, mat, o)); m.id = l.id; return m; };
    const U = mk({}), L = mk({ fabric: 'jersey', hex: sneaker ? (dark ? '#E9E6DF' : '#F6F4EF') : B.hexOf(B.rgbOf(mat.hex).map(v => v * 0.6)), tile: 3, bump: 1.4, gloss: 0, sheen: 0.3 }), Sm = mk({ fabric: 'rubber', hex: sneaker ? '#ECE8DF' : B.hexOf(B.rgbOf(mat.hex).map(v => v * 0.34 + 14)), gloss: sneaker ? 0.22 : 0.3, rough: 0.5, bump: 0.3 });
    const uv = (t, x, y, z) => [x + y * 0.4, z + y * 0.3, 0, 0], m1 = trim(F.relax(F.surface(up, box, h), up, 8), (x, y, z) => { const a = S.toFoot(x, z, 1); return y - (sneaker ? 2.2 : K.sole + lift(K, a[1]) - 0.15); }, up);
    const top = (u, w) => { const P = S.fromFoot(u, w, 1), y = onTop(up, P[0], P[1], 2.0, 12.5); return [P[0], y, P[1]]; }, side = (a, y) => { let lo = 0, hi = 9; for (let i = 0; i < 24; i++) { const k = (lo + hi) / 2, P = S.fromFoot(Math.sin(a) * k + S.soleC(-2), -2.2 - Math.cos(a) * k, 1); if (up(P[0], y, P[1]) < 0) lo = k; else hi = k; } const P = S.fromFoot(Math.sin(a) * lo + S.soleC(-2), -2.2 - Math.cos(a) * lo, 1); return [P[0], y, P[1]]; };
    const out = g => { const N = F.normals(g), k = Math.floor(g.P.length / 6) * 3, G = [0, 0, 0, 0]; F.grad(up, g.P[k], g.P[k + 1], g.P[k + 2], G); return N[k] * G[0] + N[k + 1] * G[1] + N[k + 2] * G[2] < 0 ? O.turn(g) : g; }, add = [], lace = [];
    // Ösenleiste als Bogen um die Schnürung, Fersenkappe
    if (type !== 'loafer') { const a = sneaker ? 9.6 : 6.6, r0 = sneaker ? 1.55 : 1.0, r1 = sneaker ? 3.55 : 3.0, w0 = 4.4; add.push(out(S.grid(q ? 40 : 84, 6, (s, t) => { const r = mix(r0, r1, t), tot = 2 * a + Math.PI * 2.4, d = s * tot; let u, w; if (d < a) { u = r; w = w0 + d; } else if (d > tot - a) { u = -r; w = w0 + tot - d; } else { const k = (d - a) / 2.4; u = r * Math.cos(k); w = w0 + a + r * 0.72 * Math.sin(k); } return settle(up, top(u + S.soleC(w) * 0.6, w), 0.04); }))); const n = sneaker ? 5 : 4; for (let i = 0; i < n; i++) { const w = (sneaker ? 6.5 : 5.6) + i * (sneaker ? 1.83 : 1.5), c = S.soleC(w) * 0.6; lace.push(Array.from({ length: 9 }, (_, j) => { const u = c + mix(-1, 1, j / 8) * (sneaker ? 2.25 : 1.7), k = Math.abs(j / 4 - 1), P = S.fromFoot(u, w, 1); return settle(up, [P[0], onTop(up, P[0], P[1], 2.4, 12.5), P[1]], (sneaker ? 0.36 : 0.26) * (1 - Math.pow(k, 4)) + 0.02); })); } }
    if (sneaker) add.push(out(S.grid(q ? 26 : 52, 7, (s, t) => { const a = mix(-2.05, 2.05, s); return side(a, mix(2.7, 7.2 - 1.2 * Math.abs(a), t)); })));
    // Loafer: Steg über dem Blatt, umlaufende Naht; Derby und Stiefel: Kappe vorn als feine Linie
    const ridge = []; if (type === 'loafer') { add.push(out(S.grid(q ? 16 : 30, 5, (s, t) => { const w = 7.4 + t * 2.5, W = S.soleW(w) * K.w(w) * 0.94, u = mix(-W, W, s) + S.soleC(w), P = S.fromFoot(u, w, 1); return settle(up, [P[0], onTop(up, P[0], P[1], 1.6, 12), P[1]], 0.05); }))); const p = []; for (let i = 0; i <= 30; i++) { const k = Math.PI * i / 30, w = 10.4 + 7.4 * Math.sin(k), u = 3.3 * Math.cos(k) + S.soleC(w), P = S.fromFoot(u, w, 1); p.push(settle(up, [P[0], onTop(up, P[0], P[1], 1.4, 12), P[1]], 0.03)); } ridge.push(p); }
    else if (!sneaker) { const p = []; for (let i = 0; i <= 20; i++) { const w = 15.2 + 0.7 * Math.sin(Math.PI * i / 20), W = S.soleW(w) * K.w(w) * 0.97, u = mix(-W, W, i / 20) + S.soleC(w), P = S.fromFoot(u, w, 1); p.push(settle(up, [P[0], onTop(up, P[0], P[1], 1.2, 12), P[1]], 0.0)); } ridge.push(p); }
    const outsole = sneaker ? null : S.grid(q ? 60 : 96, 10, (s, t) => { const a = s * TAU, K0 = K.sole, prof = [[-2.6, 0], [-0.3, 0], [0.12, 0.1], [0.2, 0.34], [0.2, K0 - 0.3], [0.1, K0 - 0.06], [-0.3, K0], [-1.6, K0], [-2.4, K0], [-2.6, K0], [-2.8, K0]], j = t * 10 | 0, [d, y] = prof[j], w = 6.85 - 15.05 * Math.cos(a), W = (S.soleW(clamp(w, -8.1, 21.8)) * K.w(w)) * (Math.sin(a) >= 0 ? 1 : -1) * Math.min(1, Math.abs(Math.sin(a)) * 3 + 0.0), n = norm([W, 0, (w - 6.85) * 0.25]), P = S.fromFoot(S.soleC(clamp(w, -8.1, 21.8)) + W + n[0] * d, w + n[2] * d, 1), hl = lift(K, w); return [P[0], y + (y > 0.05 || w > 3.2 ? hl * (w > 3.2 ? 1 : y / K0) : 0), P[1]]; }, true);
    for (const s of [1, -1]) {
      const flip = m => { const M = { P: Float64Array.from(m.P), T: Uint32Array.from(m.T), h: m.h }; if (s < 0) { for (let i = 0; i < M.P.length; i += 3) M.P[i] = -M.P[i]; O.turn(M); } return M; }, tubeUp = p => { const g = [0, 0, 0, 0]; F.grad(up, Math.abs(p[0]), p[1], p[2], g); return [s * g[0], g[1], g[2]]; };
      plain(U, flip(m1), uv); if (sneaker) S.sole(Sm, s, (x, y, z) => [z + x * 0.4, y]); else { const M = flip(face(outsole, (x, y, z) => [x - 10.4, 0, z - 7])); plain(Sm, M, uv, { thick: 0.05 }); }
      for (const g of add) { const M = flip(g); S.cloth(U, M, M.P, uv, { thick: 0.18, lift: sneaker ? 0.17 : 0.13, flat: true }); }
      for (const p of lace) S.tube(L, p.map(v => [s * v[0], v[1], v[2]]), sneaker ? 0.42 : 0.2, sneaker ? 0.17 : 0.14, tubeUp); for (const p of ridge) S.tube(U, p.map(v => [s * v[0], v[1], v[2]]), 0.13, 0.1, tubeUp);
    }
    return [U, Sm, L].filter(m => m.idx.length);
  }
  // Fuß der Puppe, wenn keine Schuhe dabei sind
  function feet(env, mat) { const U0 = upper(Object.assign({}, SCHUH.loafer, { up: 0.1, heel: 0, w: () => 0.86 })), f = (x, y, z) => { const a = S.toFoot(x, z, 1); return smin(U0(a[0], y, a[1]), F.LEG(x, y, z), 2); }, m = F.relax(F.surface(f, [2, -0.3, -12, 20.5, 16, 24.5], env.q ? 0.9 : 0.6), f, 6), o = S.mesh('body', mat); for (const s of [1, -1]) { const M = { P: Float64Array.from(m.P), T: Uint32Array.from(m.T), h: m.h }; if (s < 0) { for (let i = 0; i < M.P.length; i += 3) M.P[i] = -M.P[i]; O.turn(M); } plain(o, M); } return o; }

  root.Unten3D = { geom, build, shoes, hit, feet, typeOf };
})(typeof window !== 'undefined' ? window : globalThis);
