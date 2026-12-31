/* Chris OS, Figur in 3D: ein erfundenes Outfit als Muster (Muster3D). Overshirt offen über T-Shirt, Jeans, Sneaker. */
(function (root) {
  'use strict';
  const F = root.Form3D, S = root.Schnitt3D, { clamp, mix, sstep, smin, noise3 } = F, { TAU, trim, seam } = S;

  const OUTFIT = {
    overshirt: { slot: 'overshirt', label: 'Overshirt', hint: 'Oliv, offen getragen', mat: { fabric: 'twill', hex: '#6E7050', hex2: '#A9A98A', thread: '#8D8E6C', tile: 8, bump: 1.1, sheen: 0.55, rough: 0.8 } },
    tee: { slot: 'tee', label: 'T-Shirt', hint: 'Creme', mat: { fabric: 'jersey', hex: '#EFE8DA', hex2: '#FFFFFF', thread: '#E2D9C8', tile: 6, bump: 0.9, sheen: 0.35, rough: 0.85 } },
    jeans: { slot: 'jeans', label: 'Jeans', hint: 'Indigo', mat: { fabric: 'denim', hex: '#2F4160', hex2: '#8FA3BF', thread: '#C08A4E', tile: 8, bump: 1.2, sheen: 0.4, rough: 0.8 } },
    sneaker: { slot: 'sneaker', label: 'Sneaker', hint: 'Weiß', mat: { fabric: 'leather', hex: '#F1EFEA', hex2: '#FFFFFF', tile: 6, bump: 0.8, sheen: 0.15, gloss: 0.35, rough: 0.42 } }
  };
  const SKIN = { fabric: 'skin', hex: '#DCD0C0', tile: 9, bump: 0.35, sheen: 0.22, gloss: 0.12, rough: 0.55 };

  const onTop = (f, x, z, y0, y1) => { let a = y0, b = y1; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(x, m, z) < 0) a = m; else b = m; } return (a + b) / 2; };
  const settle = (f, p, d) => { const g = [0, 0, 0, 0]; for (let i = 0; i < 6; i++) { F.grad(f, p[0], p[1], p[2], g); const w = (f(p[0], p[1], p[2]) - d) / Math.max(0.5, g[3]); p = [p[0] - g[0] * w, p[1] - g[1] * w, p[2] - g[2] * w]; } return p; };
  const plain = (out, m, uv, o) => S.cloth(out, m, m.P, uv || ((t, x, y, z) => [x + z * 0.5, y, 0, 0]), Object.assign({ thick: 0.02, flat: true }, o || {}));

  // Lage im Stoff auf Vorder- und Rückenteil
  const torso = (a, b) => { const A = S.arc(a, b); return (front, x, y, z) => { const q = z + 0.4, w = Math.atan2(x / a, (front ? q : -q) / b); let u = A(w); const k = sstep(137, 147, y); if (k) u = mix(u, x * 1.06, k); const v = y > 138 ? 138 + 13 * Math.atan2(y - 138, Math.abs(z + 1.5)) : y; return [front ? u : -u, v]; }; };

  // Falten: von Hand gesetzt, je Seite leicht verschoben
  const both = (list, seed, m) => { const r = F.rng(seed), o = []; for (const s of [1, -1]) for (const c of list) { const j = k => (r() - 0.5) * k; o.push([s * (c[0] + j(1.8)), c[1] + j(2.4), s * (c[2] + j(1.8)), c[3] + j(2.4), c[4] * (0.85 + r() * 0.35), c[5] * (m || 1) * (0.65 + r() * 0.7)]); } return o; };
  const side = (list, seed, m) => { const r = F.rng(seed); return list.map(c => { const j = k => (r() - 0.5) * k; return [c[0] + j(1.6), c[1] + j(2.4), c[2] + j(1.6), c[3] + j(2.4), c[4] * (0.85 + r() * 0.35), c[5] * (m || 1) * (0.65 + r() * 0.7)]; }); };

  // ---------- Figur ----------
  function mannequin(q) {
    const out = [];
    const head = (x, y, z) => smin(F.NECK(x, y, z), F.HEAD(x, y, z), 2.4), a = S.mesh('body', SKIN); let m = F.relax(F.surface((x, y, z) => smin(head(x, y, z), F.TORSO(x, y, z), 4), [-16, 146, -13, 16, 188, 13], q ? 1.3 : 0.85), (x, y, z) => smin(head(x, y, z), F.TORSO(x, y, z), 4), 5);
    plain(a, m); out.push(a);
    const b = S.mesh('body', SKIN); m = F.relax(F.surface(S.HAND, [25, 66, -5, 43, 96.5, 20], q ? 0.7 : 0.45), S.HAND, 4);
    for (const s of [1, -1]) { const M = { P: Float64Array.from(m.P), T: Uint32Array.from(m.T), h: m.h }; if (s < 0) { for (let i = 0; i < M.P.length; i += 3) M.P[i] = -M.P[i]; for (let i = 0; i < M.T.length; i += 3) { const t = M.T[i]; M.T[i] = M.T[i + 1]; M.T[i + 1] = t; } } plain(b, M); }
    out.push(b); return out;
  }

  // ---------- T-Shirt ----------
  const teeHem = 93.4;
  function tee(it, q) {
    const f = S.teeF, hole = S.neckHole(8.1, 8.0, -0.6); let m = F.relax(F.surface(f, [-20, 88, -16, 20, 160, 15], q ? 1.7 : 1.1), f, 6);
    m = trim(m, (x, y, z) => (y < 140 ? 6 : hole(x, y, z)), f); m = F.largest(trim(m, (x, y) => y - teeHem, f)); m = seam(m, (x, y, z) => z + 0.4, f);
    const rest = Float64Array.from(m.P), inn = F.bake((x, y, z) => Math.min(F.TORSO(x, y, z), F.ARM(Math.abs(x), y, z), S.jeansF(x, y, z) + 0.1), [-24, 84, -18, 24, 162, 17], 1.5), cor = F.bake(f, [-24, 84, -18, 24, 162, 17], 1.5);
    const A = S.arc(17.5, 12.8), U = 2 * A(Math.PI);
    F.crease(m, f, (x, y, z) => (y > 142 ? null : [A(Math.atan2(x / 17.5, (z + 0.4) / 12.8)), y, U]), both([[17, 130, 7, 139, 1.2, 0.45], [18, 125, 6, 131, 1.3, 0.5], [7, 127, 4.5, 96, 1.7, 0.6], [13, 122, 11, 94, 1.9, 0.6], [2, 116, 0.5, 95, 1.6, 0.35], [36, 128, 33, 94, 2, 0.5]], 21));
    F.drape(m, { field: f, inner: [inn, 0.45], outer: [cor, 0.75], seed: 3, jitter: 0.35, steps: q ? 70 : 100, bend: 0.16, grav: 0.8, ease: (x, y, z, dx, dy) => (y < 138 ? 1.03 - 0.018 * Math.abs(dy) : 1.0), hold: (x, y, z) => (y > 140 ? sstep(3.5, 0, hole(x, y, z)) * 0.5 : 0) }); F.fair(m, 2);
    const uv = torso(17.5, 12.8), sh = S.sheet(); sh.v0 = 82; for (const c of [0, 1]) for (const v of [teeHem + 1.7, teeHem + 2.1]) sh.stitch(c, [[-27, v], [27, v]]); for (const c of [0, 1]) sh.groove(c, [[-27, teeHem + 2.3], [27, teeHem + 2.3]], 0.16, 0.25);
    const out = S.mesh('tee', it.mat); out.sheet = sh; S.cloth(out, m, rest, (t, x, y, z) => { const w = uv(t & 1, x, y, z); return [...w, ...S.mapAt(t & 1 ? 0 : 1, w[0], w[1], 82)]; }, { thick: 0.22 });
    // Bündchen am Hals
    const rib = S.mesh('tee', Object.assign({}, it.mat, { fabric: 'rib', tile: 9, bump: 1.6 })), ring = S.arc(7.6, 7.6);
    const g = S.grid(q ? 48 : 84, 6, (s, t) => { const w = s * TAU, x = 8.35 * Math.sin(w), z = -0.6 + 8.25 * Math.cos(w), b = settle(f, [x, onTop(f, x, z, 138, 159), z], 0.12), c = Math.cos(w), top = [6.75 * Math.sin(w), b[1] + 1.55 - 0.35 * c, -0.75 + 6.75 * c]; return b.map((v, i) => mix(v, top[i], t) + (i === 1 ? 0.32 : [x, 0, z + 0.6][i] / 26) * Math.sin(Math.PI * t)); }, true);
    S.cloth(rib, g, g.P, (t, x, y, z) => [ring(Math.atan2(x, z + 0.6)), y, 0, 0], { thick: 0.3, flat: true }); return [out, rib];
  }

  // ---------- Overshirt, offen ----------
  const overHem = 88.2, EDGE = F.curve([[84, 8.6], [88, 8.3], [100, 7.4], [115, 6.4], [130, 5.7], [142, 5.3], [149, 5.6], [156, 7.0]]), SWING = F.curve([[84, 1], [96, 0.8], [112, 0.3], [126, 0], [160, 0]]), WAVE = F.curve([[84, 0.2], [93, -0.35], [103, 0.35], [114, -0.2], [124, 0.1], [130, 0], [160, 0]]), edge = (y, s) => EDGE(y) + (s > 0 ? 1.4 : -0.4) * SWING(y) + (s > 0 ? 1 : -1) * WAVE(y);
  function overshirt(it, q) {
    const f = S.overF, hole = S.neckHole(8.9, 8.9, -0.9), up = (() => { const v = [-0.17, 1, -0.16], l = Math.hypot(...v); return v.map(k => k / l); })(), C = [31.9, 88.9, 4.9];
    const plane = (ax, y) => ax - 17.9 - 0.145 * (y - 125), arm = (x, y, z) => { const ax = Math.abs(x), k = sstep(126, 133, y); return (k < 1 ? (1 - k) * clamp(S.OVER(x, y, z) - S.OVERARM(ax, y, z), -6, 6) : 0) + (k ? k * plane(ax, y) : 0); };
    let m = F.relax(F.surface(f, [-40, 84, -18, 40, 163, 18], q ? 1.7 : 1.1), f, 6);
    m = trim(m, (x, y, z) => (y < 140 ? 6 : hole(x, y, z)), f);
    m = trim(m, (x, y, z) => { const ax = Math.abs(x); return ax > 23.2 ? (ax - C[0]) * up[0] + (y - C[1]) * up[1] + (z - C[2]) * up[2] : y - overHem; }, f);
    m = F.largest(trim(m, (x, y, z) => (z < 3 ? 20 : Math.abs(x) - edge(y, x)), f));
    m = seam(m, arm, f); const zs = (x, y, z) => mix(-0.6, S.OVERARM.at(2, y), sstep(-1.2, 1.2, arm(x, y, z))); m = seam(m, (x, y, z) => z - zs(x, y, z), f);
    // Merkmale: 2 Ärmel, 1 vorn
    const rest = Float64Array.from(m.P), box = [-44, 82, -20, 44, 164, 20], inn = F.bake((x, y, z) => { const a = F.ARM(Math.abs(x), y, z) - 0.2, b = Math.min(S.teeF(x, y, z) - 0.55, S.jeansF(x, y, z) - 0.2); return Math.min(a, b); }, box, 1.6), cor = F.bake(f, box, 1.6);
    const At = S.arc(19.2, 14.2), Ut = 2 * At(Math.PI), W = 5.6;
    F.crease(m, f, (x, y, z) => (Math.abs(x) > 22.5 && y < 122 || arm(x, y, z) > 0 || y > 143 ? null : [At(Math.atan2(x / 19.2, (z + 0.4) / 14.2)), y, Ut]), both([[21, 129, 12, 139, 1.3, 0.7], [22, 124, 11, 131, 1.5, 0.75], [14, 125, 16, 89, 2.1, 0.8], [21, 119, 21.5, 88, 2.3, 1.1], [9.6, 113, 9.2, 88, 1.6, 0.55], [31, 128, 42, 138, 1.4, 0.7], [31, 122, 45, 129, 1.6, 0.8], [40, 131, 37, 88, 2.4, 1.1], [47, 127, 48, 88, 2.2, 0.75], [29, 115, 29.5, 88, 2.2, 0.9], [33, 113, 49, 108, 1.7, 0.5]], 31, 1.55));
    const SL = [[4, 141, 11, 129, 1.4, 0.7], [13, 135, 3, 124, 1.5, 0.8], [15, 121, 2, 127, 1.3, 0.9], [16.5, 117, 0, 118, 1.3, 1.0], [15, 113, 1, 108, 1.3, 0.95], [12, 107, -3, 103, 1.2, 0.7], [-8, 109, 6, 101, 1.3, 0.75], [-14, 104, -3, 98, 1.2, 0.7], [14, 101, 0, 96.5, 1.1, 0.6], [-5, 125, -14, 117, 1.5, 0.8], [-4, 113, -15, 108, 1.4, 0.8], [-6, 138, -13, 128, 1.6, 0.7]];
    for (const s of [1, -1]) F.crease(m, f, (x, y, z) => (s * x < 15 || arm(x, y, z) <= 0 ? null : [Math.atan2(z - S.OVERARM.at(2, y), s * x - S.OVERARM.at(1, y)) * W, y, W * TAU]), side(SL, s > 0 ? 41 : 57, 1.2));
    F.drape(m, {
      field: f, inner: [inn, 0.55], outer: [cor, 1.7], seed: 11, jitter: 0.4, steps: q ? 70 : 105, bend: 0.32, grav: 0.9,
      ease: (x, y, z, dx, dy) => { const s = Math.abs(x) > 21 && y < 140 ? 1 : 0; return s ? 1.0 + 0.035 * dy * dy : y < 140 ? 1.008 : 1.002; },
      hold: (x, y, z) => { const ax = Math.abs(x); let k = 0; if (y > 142) k = Math.max(k, sstep(3.5, 0, hole(x, y, z)) * 0.5); if (ax > 25 && y < 94) k = Math.max(k, sstep(94, 89, y) * 0.35); if (z > 3 && ax < edge(y, x) + 1.6 && ax < 13) k = Math.max(k, 0.02 + 0.25 * sstep(132, 146, y)); return k; }
    }); F.fair(m, 2);
    const uv = torso(19.2, 14.2), sh = S.sheet(), v0 = 82; sh.v0 = v0;
    const place = (t, x, y, z) => { if (t & 2) { const ax = Math.abs(x), cx = S.OVERARM.at(1, y), cz = S.OVERARM.at(2, y); let w = Math.atan2(z - cz, ax - cx); if ((t & 1) && w < -1) w = Math.PI; if (!(t & 1) && w > 1) w = -Math.PI; const v = y > 143 ? 143 + 7 * Math.atan2(y - 143, Math.max(0.5, ax - cx + 3)) : y; const u = w * 5.6; return [u, v, ...S.mapAt(x > 0 ? 2 : 3, u, v, v0)]; } const w = uv(t & 1, x, y, z); return [...w, ...S.mapAt(t & 1 ? 0 : 1, w[0], w[1], v0)]; };
    // Nähte: Saum, Knopfleiste, Schulterpasse, Taschen, Manschetten
    const E = (y, d, s) => { const x = edge(y, s) + d, z = 13; return [s * uv(1, x, y, z)[0], y]; }, ys = Array.from({ length: 14 }, (_, i) => 88.4 + i * 4.6);
    for (const c of [0, 1]) { sh.stitch(c, [[-27, overHem + 2], [27, overHem + 2]]); sh.groove(c, [[-27, overHem + 2.2], [27, overHem + 2.2]], 0.2, 0.25); }
    for (const s of [1, -1]) { sh.stitch(0, ys.map(y => E(y, 0.55, s))); sh.stitch(0, ys.map(y => E(y, 3.1, s))); sh.groove(0, ys.map(y => E(y, 3.35, s)), 0.18, 0.28); }
    sh.stitch(1, [[-27, 145], [27, 145]]); sh.groove(1, [[-27, 145.4], [27, 145.4]], 0.18, 0.4); sh.stitch(0, [[-27, 154.4], [27, 154.4]]); sh.groove(0, [[-27, 154.9], [27, 154.9]], 0.18, 0.4);
    for (const c of [2, 3]) { sh.stitch(c, [[-27, 95.2], [27, 95.2]]); sh.stitch(c, [[-27, 89.8], [27, 89.8]]); sh.groove(c, [[-27, 95.6], [27, 95.6]], 0.22, 0.6); }
    const holes = [141.5, 132.5, 123.2, 113.9, 104.6, 95.3];
    for (const y of holes) { const u = E(y, 1.8, 1)[0]; for (const d of [-0.1, 0.1]) sh.stitch(0, [[u + d, y - 0.75], [u + d, y + 0.75]]); sh.groove(0, [[u, y - 0.7], [u, y + 0.7]], 0.14, 0.9); }
    // Umriss einer Tasche oder Klappe im eigenen Feld der Nahtkarte (oben frei)
    const pock = [[-4.6, 0], [-4.6, -9.6], [-3.2, -11], [3.2, -11], [4.6, -9.6], [4.6, 0]], flap = [[-4.8, 0], [-4.8, -3.6], [0, -5.2], [4.8, -3.6], [4.8, 0]], small = (p, d) => p.map(([a, b]) => [a - Math.sign(a) * d, b === 0 ? -d * 1.0 : b + d]);
    for (const d of [0.3, 0.95]) { sh.stitch(2, small(pock, d).map(([a, b]) => [a, 178 + b])); } sh.stitch(3, small(flap, 0.45).map(([a, b]) => [a, 178 + b])); sh.stitch(3, [[-4.8, 177.5], [4.8, 177.5]]);
    const out = S.mesh('overshirt', it.mat); out.sheet = sh; S.cloth(out, m, rest, place, { thick: 0.34, inside: true, edgeWear: 0.35, seams: 2 });
    // Auf dem gefalteten Stoff aufgesetzt: Taschen, Klappen, Knöpfe
    const on = S.follow(m, rest), arcInv = u => { let a = 0, b = Math.PI; for (let i = 0; i < 30; i++) { const k = (a + b) / 2; if (At(k) < Math.abs(u)) a = k; else b = k; } return Math.sign(u) * (a + b) / 2; };
    const spot = (u, y) => { const w = arcInv(u), dx = 19.2 * Math.sin(w), dz = 14.2 * Math.cos(w); let a = 0.6, b = 1.3; for (let i = 0; i < 26; i++) { const k = (a + b) / 2; if (f(dx * k, y, dz * k - 0.4) < 0) a = k; else b = k; } const k = (a + b) / 2; return [dx * k, y, dz * k - 0.4]; };
    const ground = (s, a, y) => spot(s * (14.4 + a), y), patch = (shape, col, top, lift) => { for (const s of [1, -1]) { const nx = 16, ny = shape === 'flap' ? 7 : 14, low = a => (shape === 'flap' ? -3.6 - 1.6 * (1 - Math.abs(a) / 4.8) : -11 + 1.4 * Math.max(0, (Math.abs(a) - 3.2) / 1.4)), half = shape === 'flap' ? 4.8 : 4.6, R = [], g = S.grid(nx, ny, (i, j) => { const a = mix(-half, half, i), b = mix(0, low(a), j), p = ground(s, a, top + b); R.push(a, b, 0); return on(p[0], p[1], p[2], lift * (0.55 + 0.45 * sstep(0, 0.12, j))).p; }); if (s > 0) for (let k = 0; k < g.T.length; k += 3) { const t = g.T[k]; g.T[k] = g.T[k + 1]; g.T[k + 1] = t; } S.cloth(out, g, R, (t, a, b) => [a, b, ...S.mapAt(col, a, 178 + b, v0)], { thick: 0.24, edgeWear: 0.4, flat: true }); } };
    patch('pocket', 2, 140.4, 0.24); patch('flap', 3, 141.6, 0.5);
    const bt = S.mesh('overshirt', { fabric: 'rubber', hex: '#4A4334', hex2: '#6B634F', tile: 6, bump: 0.3, sheen: 0.1, gloss: 0.5, rough: 0.35 }), knob = (p, r, h) => { S.disc(bt, p.p, p.n, r, h); };
    for (const y of holes) { const p = spot(E(y, 1.8, -1)[0], y); knob(on(p[0], p[1], p[2], 0.02), 0.62, 0.26); }
    for (const s of [1, -1]) { const p = ground(s, 0, 137.5); knob(on(p[0], p[1], p[2], 0.52), 0.55, 0.24); const y = 92.4, w = -0.75, q = [s * (S.OVERARM.at(1, y) + S.OVERARM.at(3, y) * Math.cos(w)), y, S.OVERARM.at(2, y) + S.OVERARM.at(4, y) * Math.sin(w)], h = on(q[0], q[1], q[2], 0.02); knob(h, 0.5, 0.22); }
    // Kragen: Ansatz am Hals, Umbruch, Außenkante auf der Schulter
    const line = pts => { const k = [0, 1, 2].map(c => F.curve(pts.map((p, i) => [i / (pts.length - 1), p[c]]))); return s => k.map(g => g(s)); };
    const NL = line([[5.7, 150.4, 8.4], [8.2, 154.2, 4.0], [8.9, 156.6, -0.9], [6.5, 157.4, -7.0], [0, 157.8, -9.9]]), FO = line([[5.3, 151.8, 8.7], [7.9, 157.0, 4.1], [8.4, 159.8, -0.9], [6.1, 160.9, -6.9], [0, 161.3, -9.6]]), ED = line([[9.4, 144.8, 11.6], [11.9, 150.4, 6.2], [12.7, 153.4, -1.2], [8.9, 155.2, -8.6], [0, 155.4, -12.6]]);
    const gr = S.grid(q ? 40 : 72, 14, (s, t) => {
      const e = s < 0.5 ? 1 : -1, k = s < 0.5 ? s * 2 : 2 - s * 2, n = settle(f, NL(k), 0.1), fo = FO(k), ed = settle(f, ED(k), 0.75); let p;
      if (t < 0.36) { const a = t / 0.36; p = n.map((v, i) => mix(v, fo[i], a)); } else { const a = (t - 0.36) / 0.64, l = Math.hypot(fo[0], fo[2] + 1.5) || 1, c = [fo[0] + fo[0] / l * 2.2, fo[1] + 0.9, fo[2] + (fo[2] + 1.5) / l * 2.2]; p = fo.map((v, i) => v * (1 - a) * (1 - a) + 2 * a * (1 - a) * mix(c[i], (v + ed[i]) / 2, 0.35) + ed[i] * a * a); }
      return [e * p[0], p[1], p[2]];
    });
    // Kragen mit eigener Naht: im Feld s (längs), t (quer)
    const KR = []; for (let i = 0; i <= (q ? 40 : 72); i++) for (let j = 0; j <= 14; j++) KR.push(i / (q ? 40 : 72), j / 14, 0);
    const ku = s => (s - 0.5) * 52, kv = t => 164 + t * 9; sh.stitch(0, [[ku(0.012), kv(0.4)], [ku(0.012), kv(0.945)], [ku(0.988), kv(0.945)], [ku(0.988), kv(0.4)]]);
    S.cloth(out, gr, KR, (t, a, b) => [ku(a) * 1.05, kv(b), ...S.mapAt(0, ku(a), kv(b), v0)], { thick: 0.36, inside: true, flat: true, edgeWear: 0.3 });
    return [out, bt];
  }

  // ---------- Jeans ----------
  function jeans(it, q) {
    const f = S.jeansF; let m = F.relax(F.surface(f, [-21, 0, -16, 21, 104, 14], q ? 1.7 : 1.1), f, 6);
    m = trim(m, (x, y) => 101 - y, f); m = F.largest(trim(m, (x, y, z) => y - 3.5 - (z + 8) * 0.13, f));
    m = seam(m, (x, y, z) => z + 0.6, f); m = seam(m, x => x, f);
    const rest = Float64Array.from(m.P), box = [-24, -1, -18, 24, 104, 26], inn = F.bake((x, y, z) => Math.min(F.TORSO(x, y, z), F.LEG(Math.abs(x), y, z), y < 16 ? S.shoeHit(x, y, z) + 0.1 : 99), box, 1.2), cor = F.bake(f, [-24, -1, -18, 24, 104, 16], 1.6);
    const Al = S.arc(6.2, 7.6), Ul = 2 * Al(Math.PI);
    const JL = [[-9, 84, 2, 89, 1.1, 0.5], [-9, 81.5, 4, 82, 1.1, 0.6], [-9, 78, 3, 73.5, 1.2, 0.5], [-8, 73, 1, 66, 1.4, 0.4], [17, 59, 27, 58, 1.2, 0.75], [14, 55, 26, 53, 1.2, 0.95], [15, 49.5, 27, 48.5, 1.2, 0.8], [-17, 57, -6, 62, 1.4, 0.6], [-16, 51, -4, 46.5, 1.5, 0.7], [7, 56, 15, 60, 1.4, 0.55], [6, 48, 14, 43, 1.5, 0.6], [-3, 25, 10, 20.5, 1.3, 0.6], [12, 28, 22, 23.5, 1.3, 0.6], [-15, 23, -5, 17.5, 1.2, 0.65], [2, 14.5, 14, 11, 1.2, 0.65], [-12, 12.5, 0, 9.5, 1.1, 0.65], [18, 78, 28, 80.5, 1.4, 0.65], [17, 84, 27, 87, 1.4, 0.6], [6, 82, 9, 66, 1.8, 0.4]];
    for (const s of [1, -1]) F.crease(m, f, (x, y, z) => (s * x < 0.2 || y > 90 ? null : [Al(Math.atan2((s * x - S.JLEG.at(1, y)) / 6.2, (z - S.JLEG.at(2, y)) / 7.6)), y, Ul]), side(JL, s > 0 ? 61 : 83, 1.5));
    F.drape(m, {
      field: f, inner: [inn, 0.42], outer: [cor, 1.25], floor: 0.9, seed: 5, jitter: 0.35, steps: q ? 70 : 105, bend: 0.42, grav: 0.9,
      ease: (x, y, z, dx, dy) => 1.0 + dy * dy * (0.006 + 0.03 * sstep(30, 8, y)),
      hold: (x, y) => (y > 96 ? 0.6 : 0)
    }); F.fair(m, 2);
    const A = S.arc(5.9, 7.1), H = S.arc(17.6, 12.6), sh = S.sheet(), v0 = 0;
    const place = (t, x, y, z) => { const front = t & 2, s = t & 1 ? 1 : -1, ax = s * x, cx = S.JLEG.at(1, y), cz = S.JLEG.at(2, y), a = S.JLEG.at(3, y), b = S.JLEG.at(4, y), w = Math.atan2((ax - cx) / a, (front ? z - cz : cz - z) / b), k = sstep(78, 90, y); let g = 13 + A(clamp(w, -2.6, 2.6)); if (k) g = mix(g, 0.6 + H(Math.atan2(ax / 17.6, (front ? z + 0.8 : -z - 0.8) / 12.6)), k); const u = s * g * (front ? 1 : -1); return [u, y, ...S.mapAt(front ? 0 : 1, u, y, v0)]; };
    for (const c of [0, 1]) for (const s of [1, -1]) { sh.stitch(c, [[s * 2, 5.7 + (c ? -0.9 : 0.4)], [s * 26, 5.7 + (c ? -0.9 : 0.4)]]); }
    // Gesäßtaschen
    for (const s of [1, -1]) { const P = [[5.6, 101], [5.3, 87.8], [12.4, 84.6], [19.6, 87.8], [19.6, 101]].map(p => [s * p[0], p[1]]); sh.fill(1, P, 20, -6); sh.groove(1, P, 0.22, 0.7); const inn2 = d => [[5.6 + d, 101], [5.3 + d, 87.8 + d * 0.7], [12.4, 84.6 + d * 1.05], [19.6 - d, 87.8 + d * 0.7], [19.6 - d, 101]].map(p => [s * p[0], p[1]]); sh.stitch(1, inn2(0.4)); sh.stitch(1, inn2(1.05)); }
    // Hosenschlitz und Schrittnähte
    sh.stitch(0, [[0.9, 101], [0.9, 85]]); sh.groove(0, [[0.3, 101], [0.3, 84]], 0.25, 0.5); sh.stitch(1, [[0.8, 101], [0.8, 84]]); sh.groove(1, [[0.2, 101], [0.2, 84]], 0.25, 0.5);
    const out = S.mesh('jeans', it.mat); out.sheet = sh;
    const wear = (x, y, z) => { const ax = Math.abs(x), cx = S.JLEG.at(1, y), n = noise3(x * 0.22, y * 0.07, z * 0.2) * 0.5 + 0.5; const thigh = Math.exp(-Math.pow((ax - cx + 0.6) / 4.2, 2)) * sstep(34, 62, y) * (1 - sstep(82, 96, y)) * (z > 0 ? 1 : 0.25), seat = z < 0 ? Math.exp(-Math.pow((ax - 9) / 5, 2)) * sstep(72, 84, y) * 0.55 : 0; return clamp((thigh * 0.40 + seat * 0.7) * (0.6 + 0.6 * n) + 0.02, 0, 0.7); };
    S.cloth(out, m, rest, place, { thick: 0.36, edgeWear: 0.45, wear, seams: 3 }); return [out];
  }

  // ---------- Sneaker ----------
  function sneaker(it, q) {
    const h = q ? 0.8 : 0.5, R = p => { const a = S.toFoot(p[0], p[2], 1); return [a[0], p[1], a[1]]; }, up = (x, y, z) => { const a = S.toFoot(x, z, 1); return S.upperF(a[0], y, a[1]); }, box = [2, -0.4, -12, 20.5, 13, 24.5];
    const U = S.mesh('sneaker', it.mat), B = S.mesh('sneaker', Object.assign({}, it.mat, { fabric: 'rubber', hex: '#ECE8DF', gloss: 0.22, rough: 0.5, bump: 0.3 })), L = S.mesh('sneaker', Object.assign({}, it.mat, { fabric: 'jersey', hex: '#F6F4EF', tile: 3, bump: 1.4, gloss: 0, sheen: 0.3 }));
    const uv = (t, x, y, z) => [x + y * 0.4, z + y * 0.3, 0, 0];
    const m1 = trim(F.relax(F.surface(up, box, h), up, 8), (x, y) => y - 2.2, up);
    // Aufgesetzte Lederteile: Ösenleiste als Bogen um die Schnürung, Fersenkappe
    const top = (u, w) => { const P = S.fromFoot(u, w, 1), y = onTop(up, P[0], P[1], 2.4, 12.5); return [P[0], y, P[1]]; };
    const bow = S.grid(q ? 40 : 84, 6, (s, t) => { const r = mix(1.55, 3.55, t), a = 9.6, tot = 2 * a + Math.PI * 2.4, d = s * tot; let u, w; if (d < a) { u = r; w = 4.4 + d; } else if (d > tot - a) { u = -r; w = 4.4 + tot - d; } else { const k = (d - a) / 2.4; u = r * Math.cos(k); w = 4.4 + a + r * 0.72 * Math.sin(k); } return settle(up, top(u + S.soleC(w) * 0.6, w), 0.04); });
    const cap = S.grid(q ? 26 : 52, 7, (s, t) => { const a = mix(-2.05, 2.05, s), y = mix(2.7, 7.2 - 1.2 * Math.abs(a), t); let lo = 0, hi = 9; for (let i = 0; i < 26; i++) { const k = (lo + hi) / 2, P = S.fromFoot(Math.sin(a) * k + S.soleC(-2), -2.2 - Math.cos(a) * k, 1); if (up(P[0], y, P[1]) < 0) lo = k; else hi = k; } const P = S.fromFoot(Math.sin(a) * lo + S.soleC(-2), -2.2 - Math.cos(a) * lo, 1); return [P[0], y, P[1]]; });
    const face = g => { const N = F.normals(g), k = Math.floor(g.P.length / 6) * 3, G = [0, 0, 0, 0]; F.grad(up, g.P[k], g.P[k + 1], g.P[k + 2], G); if (N[k] * G[0] + N[k + 1] * G[1] + N[k + 2] * G[2] < 0) for (let i = 0; i < g.T.length; i += 3) { const t = g.T[i]; g.T[i] = g.T[i + 1]; g.T[i + 1] = t; } return g; }; face(bow); face(cap);
    // Schnürung: fünf Reihen
    const rows = [6.5, 8.35, 10.2, 12.05, 13.8], lace = rows.map(w => { const c = S.soleC(w) * 0.6; return Array.from({ length: 9 }, (_, i) => { const u = c + mix(-2.25, 2.25, i / 8), k = Math.abs(i / 4 - 1), P = S.fromFoot(u, w, 1); const y = onTop(up, P[0], P[1], 2.6, 12.5); return settle(up, [P[0], y, P[1]], 0.36 * (1 - Math.pow(k, 4)) + 0.02); }); });
    for (const s of [1, -1]) {
      const flip = m => { const M = { P: Float64Array.from(m.P), T: Uint32Array.from(m.T), h: m.h }; if (s < 0) { for (let i = 0; i < M.P.length; i += 3) M.P[i] = -M.P[i]; for (let i = 0; i < M.T.length; i += 3) { const t = M.T[i]; M.T[i] = M.T[i + 1]; M.T[i + 1] = t; } } return M; };
      plain(U, flip(m1), uv); S.sole(B, s, (x, y, z) => [z + x * 0.4, y]); for (const p of [bow, cap]) { const M = flip(p); S.cloth(U, M, M.P, uv, { thick: 0.18, lift: 0.17, flat: true }); }
      for (const l of lace) S.tube(L, l.map(p => [s * p[0], p[1], p[2]]), 0.42, 0.17, p => { const g = [0, 0, 0, 0]; F.grad(up, Math.abs(p[0]), p[1], p[2], g); return [s * g[0], g[1], g[2]]; });
    }
    return [U, B, L];
  }

  // Schrittweise bauen, damit eine Seite den Fortschritt zeigen kann. Jeder Schritt meldet [Name, Anteil bis hier]
  function* steps(o) {
    o = o || {}; const q = !!o.quick, T = {}, now = () => (root.performance || Date).now(), parts = [];
    for (const [k, end, fn] of [['figur', 0.08, () => mannequin(q)], ['tshirt', 0.26, () => tee(OUTFIT.tee, q)], ['jeans', 0.5, () => jeans(OUTFIT.jeans, q)], ['sneaker', 0.55, () => sneaker(OUTFIT.sneaker, q)], ['overshirt', 0.86, () => overshirt(OUTFIT.overshirt, q)], ['verdeckung', 0.93, () => { root.Bild3D.occlude(parts); return []; }]]) { const t = now(); parts.push(...fn()); T[k] = Math.round(now() - t); yield [k, end]; }
    const t = now(), tiles = {}; for (const k of ['denim', 'twill', 'jersey', 'rib', 'leather']) tiles[k] = root.Bild3D.tile(k); T.stoffe = Math.round(now() - t);
    const f = [1, -1].map(s => { const c = S.fromFoot(0, 7, s), n = S.fromFoot(0, 8, s), l = Math.hypot(n[0] - c[0], n[1] - c[1]); return [c[0], c[1], (n[0] - c[0]) / l, (n[1] - c[1]) / l]; });
    for (const p of parts) { for (const k of ['pos', 'nrm', 'uv', 'at', 'ex']) p[k] = Float32Array.from(p[k]); p.idx = Uint32Array.from(p.idx); if (p.sheet) p.sheet = { D: p.sheet.D }; }
    return { parts, tiles, feet: [].concat(...f), times: T, tris: parts.reduce((a, p) => a + p.idx.length / 3, 0) };
  }
  const build = o => { const g = steps(o); let r = g.next(); while (!r.done) r = g.next(); return r.value; };
  // Speicherblöcke, die ein Worker ohne Kopie übergeben kann
  const buffers = r => [].concat(...r.parts.map(p => [p.pos, p.nrm, p.uv, p.at, p.ex, p.idx, p.sheet && p.sheet.D]), Object.values(r.tiles).map(t => t.D)).filter(Boolean).map(a => a.buffer);
  root.Muster3D = { OUTFIT, build, steps, buffers };
})(typeof window !== 'undefined' ? window : globalThis);
