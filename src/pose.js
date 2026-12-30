/* Chris OS – gezeichnete Figur für Dehnen und Mobilität (2.32, K86), seit 2.33 auch die sieben Bilder des Beweglichkeits-Checks.
   Jede Übung ist eine Funktion von q (0 = Ausgangsstellung, 1 = Endstellung) und liefert Gelenkpunkte und Winkel; Knie und
   Ellbogen rechnet ik aus. Einheiten: die stehende Figur ist 224 hoch, Boden y = 0, y zeigt nach oben, Blick nach rechts.
   Winkel in Grad: 0 rechts, 90 oben. Ansichten: s Seite, f vorn, t von oben (liegend), dazu ein Fuß groß und frei Gezeichnetes (d).
   Bilder des Checks kennen dazu lv: 0 frei, 1 etwas eng, 2 eng, also dieselbe Endstellung in drei Weiten.
   Läuft im Browser (window.Pose) und in Node (require). */
(function (root) {
  'use strict';
  const RAD = Math.PI / 180, W = 320, HT = 212, FLOOR = 199;
  // Thigh, shank, trunk, neck to head centre, upper arm, forearm, head
  const T = 62, S = 56, B = 60, N = 25, U = 38, F = 33, HR = 13;
  const pt = (p, d, a) => [p[0] + d * Math.cos(a * RAD), p[1] + d * Math.sin(a * RAD)];
  const add = (p, x, y) => [p[0] + x, p[1] + y];
  const l = (a, b, q) => a + (b - a) * q;
  const l2 = (a, b, q) => [l(a[0], b[0], q), l(a[1], b[1], q)];
  const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
  // Joint between a and b with the segment lengths l1 and l2; s = 1 bends to the left of the direction a to b
  function ik(a, b, l1, l2_, s) {
    const dx = b[0] - a[0], dy = b[1] - a[1], d0 = Math.hypot(dx, dy) || 0.01, d = Math.max(Math.abs(l1 - l2_) + 0.5, Math.min(d0, l1 + l2_ - 0.01));
    const k = (l1 * l1 - l2_ * l2_ + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), ux = dx / d0, uy = dy / d0;
    return [a[0] + ux * k - uy * h * s, a[1] + uy * k + ux * h * s];
  }

  // ---------- Shapes in body units: c capsule with two radii, t tube along points, o circle, l line, r rectangle ----------
  const cap = (a, b, ra, rb, c) => ({ s: 'c', a, b, ra, rb, c });
  const dot = (p, r, c) => ({ s: 'o', p, r, c });
  const line = (p, w, c) => ({ s: 'l', p, w, c });
  const rect = (x, y, w, h, r, c) => ({ s: 'r', x, y, w, h, r, c });
  const edge = (a, b, s, off, t0, t1) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * s * off, ny = (b[0] - a[0]) / d * s * off; return [t0, t1].map(t => [l(a[0], b[0], t) + nx, l(a[1], b[1], t) + ny]); };

  // A leg or arm: { a, s, f } reaches the point a, { u, l, f } goes by angles, { k, a, f } has fixed points, { a, st } stays straight
  function limb(o, p, l1, l2_, dir) {
    if (p.k) return { o, k: p.k, a: p.a, f: p.f };
    if (p.st) return { o, k: l2(o, p.a, l1 / (l1 + l2_)), a: p.a, f: p.f };
    if (p.u != null) { const k = pt(o, l1, p.u); return { o, k, a: pt(k, l2_, p.l == null ? p.u : p.l), f: p.f }; }
    const s = p.s == null ? dir : p.s, k = ik(o, p.a, l1, l2_, s), d = Math.hypot(p.a[0] - o[0], p.a[1] - o[1]);
    return { o, k, a: d > l1 + l2_ ? pt(k, l2_, ang(k, p.a)) : p.a, f: p.f };
  }
  function legShapes(g, c) {
    const f = g.f == null ? 0 : g.f, r = f * RAD, foot = (x, y) => [g.a[0] + x * Math.cos(r) - y * Math.sin(r), g.a[1] + x * Math.sin(r) + y * Math.cos(r)];
    const m = g.turn ? -1 : 1; // foot pointing the other way
    return [cap(foot(-4 * m, -3.6), foot(15 * m, -4.6), 4, 3.3, c), cap(g.k, g.a, 7.4, 4.8, c), cap(g.o, g.k, 10.6, 7.8, c)];
  }
  function armShapes(g, c) {
    const h = g.f == null ? ang(g.k, g.a) : g.f;
    return [cap(g.a, pt(g.a, 8, h), 3.6, 3, c), cap(g.k, g.a, 4.7, 3.5, c), cap(g.o, g.k, 6, 4.8, c)];
  }
  // Trunk as a curve from hip to shoulder; c > 0 rounds the back, c < 0 arches it
  function spine(h, sh, c) {
    const d = Math.hypot(sh[0] - h[0], sh[1] - h[1]) || 1, u = [(sh[0] - h[0]) / d, (sh[1] - h[1]) / d], m = [(h[0] + sh[0]) / 2 - u[1] * 2 * c, (h[1] + sh[1]) / 2 + u[0] * 2 * c];
    const at = t => { const a = 1 - t; return [a * a * h[0] + 2 * a * t * m[0] + t * t * sh[0], a * a * h[1] + 2 * a * t * m[1] + t * t * sh[1]]; };
    const off = (t, o) => { const p = at(t), a = at(Math.max(0, t - 0.04)), b = at(Math.min(1, t + 0.04)), e = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / e * o, p[1] + (b[0] - a[0]) / e * o]; };
    return { at, off };
  }

  // ---------- Side view ----------
  function side(p) {
    const H = p.h, Sh = pt(H, B, p.t), n = p.n == null ? p.t : p.n, Hd = pt(Sh, N, n), sp = spine(H, Sh, p.c || 0), J = sp.at(0.94);
    const L = p.L && limb(H, p.L, T, S, 1), M = p.M && limb(H, p.M, T, S, 1), A = p.A && limb(J, p.A, U, F, -1), C = p.B && limb(J, p.B, U, F, -1);
    if (L) L.turn = p.L.turn; if (M) M.turn = p.M.turn;
    const out = [], face = n - 90, nr = p.nr == null ? 1 : p.nr;
    if (C) out.push(...armShapes(C, 'f'));
    if (M) out.push(...legShapes(M, 'f'));
    const bl = p.belly || 0, R = [12, 11.8 + bl * 0.6, 10.8 + bl, 11.4 + bl * 0.7, 13, 12.4, 9.6];
    out.push(cap(Sh, Hd, 6.4, 6, 'n'), dot(pt(Hd, 12.6 * nr, face + 4), 2.5, 'n'), dot(pt(Hd, 7.4, face - 90 + 44 * nr), 6.9, 'n'), dot(Hd, HR - 0.6, 'n'));
    out.push({ s: 't', p: [0, 1, 2, 3, 4, 5, 6].map(i => bl ? sp.off(i / 6, -[0, 0.5, 1, 0.7, 0, 0, 0][i] * bl * 0.55) : sp.at(i / 6)), r: R, c: 'n' });
    if (L) out.push(...legShapes(L, 'n h'));
    const g = { H, Sh, Hd, L, M, A, C, sp, t: p.t, n };
    if (A && !p.armBack) { out.push(...armShapes(A, 'n h')); }
    return { g, out };
  }
  // ---------- Front view; A and L stand on the left of the picture, C and M on the right ----------
  function front(p) {
    const c = p.c, t = p.t == null ? 90 : p.t, Sc = pt(c, p.b || B, t), r = [Math.cos((t - 90) * RAD), Math.sin((t - 90) * RAD)], u = [-r[1], r[0]];
    const on = (o, x, y) => [o[0] + r[0] * x + u[0] * y, o[1] + r[1] * x + u[1] * y], up = p.up || [0, 0], sw = p.sw || 20.5;
    const SL = on(Sc, -sw, up[0] - 3), SR = on(Sc, sw, up[1] - 3), Hd = p.hd ? on(Sc, p.hd[0], p.hd[1]) : on(Sc, 0, N), HL = on(c, -8.5, -1), HR_ = on(c, 8.5, -1);
    const L = p.L && limb(HL, p.L, T, S, -1), M = p.M && limb(HR_, p.M, T, S, 1), A = p.A && limb(SL, p.A, U, F, -1), C = p.B && limb(SR, p.B, U, F, 1);
    const foot = (g, m) => [cap(g.a, add(g.a, 2 * m, -3.5), 4.6, 4.2, 'n'), cap(add(g.a, 2 * m, -3.5), add(g.a, 7 * m, -4.4), 4.2, 3.4, 'n')];
    const leg = (g, m, sp) => [...(sp.foot === false ? [] : sp.f != null ? [cap(g.a, pt(g.a, 13, sp.f), 4.4, 3.3, 'n')] : foot(g, m)), cap(g.k, g.a, 7.2, 4.8, 'n h'), cap(g.o, g.k, 10.4, 7.8, 'n h')];
    const legs = [], nx = p.nx || 0, ny = p.ny || 0, out = [];
    if (L) legs.push(...leg(L, -1, p.L)); if (M) legs.push(...leg(M, 1, p.M));
    if (!p.legsTop) out.push(...legs);
    if (p.armsBack) { if (A) out.push(...armShapes(A, 'f')); if (C) out.push(...armShapes(C, 'f')); }
    const nb = on(Sc, 0, 2);
    out.push(cap(nb, Hd, 6.4, 6.2, 'n'));
    const back = p.back;
    if (!p.noEar) out.push(dot(add(Hd, -HR * (1 - Math.max(0, nx) * 0.75), -1), 2.6, 'n'), dot(add(Hd, HR * (1 - Math.max(0, -nx) * 0.75), -1), 2.6, 'n'));
    if (Math.abs(nx) > 0.55) out.push(dot(add(Hd, nx * 13, -1.5 + ny * 6), 2.5, 'n'));
    out.push(dot(Hd, HR - 0.6, 'n'), dot(add(Hd, nx * 3.6 + (Hd[0] - nb[0]) * -0.24, -5.6 + ny * 1.5), 9, 'n'));
    out.push(cap(on(Sc, -2, 6), on(Sc, -15, up[0]), 5, 5.4, 'n'), cap(on(Sc, 2, 6), on(Sc, 15, up[1]), 5, 5.4, 'n'));
    if (!back && Math.abs(nx) <= 0.75) out.push(dot(add(Hd, nx * 9, -1.5 + ny * 6), 2, 'e'));
    const sh2 = p.b ? p.b / B : 1;
    out.push({ s: 't', p: [0, 0.2, 0.4, 0.6, 0.8, 0.95].map(k => [l(c[0], Sc[0], k), l(c[1], Sc[1], k)]), r: [13.6, 12.8, 12, 13.4, 15.6, 14].map(x => x * (0.9 + 0.1 * sh2)), c: 'n' });
    out.push(cap(SL, SR, 7.6, 7.6, 'n'));
    if (p.legsTop) out.push(...legs);
    if (!p.armsBack) { if (A) out.push(...armShapes(A, 'n h')); if (C) out.push(...armShapes(C, 'n h')); }
    return { g: { c, Sc, SL, SR, Hd, HL, HR: HR_, L, M, A, C, on, u, r }, out };
  }

  // ---------- Highlighted zone: lines inside the body, near the edge that is stretched or works ----------
  const ZS = {
    hueft: (g, k) => { const G = g[k || 'L']; const [a, b] = edge(G.o, G.k, 1, 5, 0.02, 0.66); return [[g.sp.off(0.2, -6.4), a, b]]; },
    beinrueck: (g, k) => { const G = g[k || 'L']; return [edge(G.o, G.k, -1, 4.8, 0.2, 0.92)]; },
    wade: (g, k) => { const G = g[k || 'L']; return [edge(G.k, G.a, -1, 3, 0.06, 0.66)]; },
    quad: (g, k) => { const G = g[k || 'L']; return [edge(G.o, G.k, 1, 4.8, 0.2, 0.9)]; },
    gesaess: (g, k) => { const G = g[k || 'L']; const [a, b] = edge(G.o, G.k, -1, 5.2, 0, 0.34); return [[g.sp.off(0.12, 7), pt(G.o, 7.4, (ang(G.o, G.k) + 180 + g.t + 90 + 360) % 360 > 0 ? mid(ang(G.o, G.k) - 90, g.t + 90) : 0), a, b]]; },
    brust: g => [[g.sp.off(0.66, -7.6), g.sp.off(0.82, -8), g.sp.off(0.98, -5.4)]],
    bws: g => [[g.sp.off(0.46, 5.6), g.sp.off(0.66, 7), g.sp.off(0.84, 7), g.sp.off(0.98, 5)]],
    schulter: g => [[g.sp.off(0.62, 6.8), g.sp.off(0.8, 7), g.sp.off(0.97, 4.6)]],
    nacken: g => [edge(g.Sh, g.Hd, 1, 3.6, -0.3, 0.42)],
    bauch: g => [[g.sp.off(0.2, -5.6), g.sp.off(0.42, -5.6), g.sp.off(0.6, -7)]]
  };
  // Mean direction of two angles, the short way round
  function mid(a, b) { const d = ((b - a) % 360 + 540) % 360 - 180; return a + d / 2; }
  const ZF = {
    brustL: g => [[g.on(g.Sc, -5, -15), g.on(g.Sc, -13, -10), g.on(g.Sc, -20, -5)]],
    brust: g => [[g.on(g.Sc, -4, -15), g.on(g.Sc, -12, -10.5), g.on(g.Sc, -19, -5)], [g.on(g.Sc, 4, -15), g.on(g.Sc, 12, -10.5), g.on(g.Sc, 19, -5)]],
    nackenL: g => { const s = [g.SL[0] + 6.5, g.SL[1] + 6], d = ang(g.on(g.Sc, 0, 2), g.Hd), e = pt(g.on(g.Sc, 0, 4), 9.5, d + 34); return [[s, [l(s[0], e[0], 0.62), l(s[1], e[1], 0.4)], e]]; },
    schulterb: g => [[g.on(g.Sc, -14, -6), g.on(g.Sc, -8, -17)], [g.on(g.Sc, 14, -6), g.on(g.Sc, 8, -17)]],
    bws: g => [[g.on(g.Sc, -4.5, -8), g.on(g.Sc, -4.5, -32)], [g.on(g.Sc, 4.5, -8), g.on(g.Sc, 4.5, -32)]],
    innen: g => [edge(g.L.o, g.L.k, 1, 4.6, 0.12, 0.86), edge(g.M.o, g.M.k, -1, 4.6, 0.12, 0.86)],
    innenM: g => [edge(g.M.o, g.M.k, -1, 4.6, 0.12, 0.86)],
    gesaessL: g => [edge(g.L.o, g.L.k, -1, 4.8, -0.06, 0.62)],
    huefte: g => [edge(g.L.o, g.L.k, -1, 4.4, -0.1, 0.42), edge(g.M.o, g.M.k, 1, 4.4, -0.1, 0.42)]
  };

  // ---------- Props ----------
  const mat = (x0, x1) => rect(x0, -4, x1 - x0, 4, 2, 'm');
  const wall = (x, h) => rect(x, 0, 9, h || 232, 1.5, 'p');
  // Chair seen from the side: seat height 52; m = -1 has the back on the left
  const chair = (x, m) => [line([[x - 20 * m, 0], [x - 18 * m, 50]], 4, 'p'), line([[x + 19 * m, 0], [x + 17 * m, 50]], 4, 'p'), line([[x - 21 * m, 51], [x + 20 * m, 51]], 5.5, 'p'), line([[x + 18 * m, 51], [x + 23 * m, 106]], 5, 'p')];
  const chairF = x => [line([[x - 23, 0], [x - 21, 50]], 4, 'p'), line([[x + 23, 0], [x + 21, 50]], 4, 'p'), rect(x - 25, 47, 50, 8, 3, 'p')];
  const FB = [90, 84]; // hips and knees of the all-fours position

  // ---------- Exercises. v: view, m: movement (h hold, l to and fro, s round, b breath), z: zone, w: zone works instead of being stretched ----------
  const lie = (h, o) => Object.assign({ h, t: 180, n: 178 }, o);
  // Half-kneeling: hip moves forward over the front foot
  function kneel(q, o) {
    const h = [l(118, 143, q), l(68, 64, q)], M = { a: [186, 8] }, k = ik(h, [186, 8], T, S, 1);
    return Object.assign({ h, t: l(86, 91, q), n: l(84, 90, q), L: { k: [116, 9], a: [62, 10], f: 180, turn: false }, M, B: { a: [k[0] - 12, k[1] + 11] } }, o(h, k));
  }
  const EX = {
    // Hip flexors
    hueftbeuger: { v: 's', z: 'hueft', p: q => kneel(q, (h, k) => ({ A: { a: [k[0] - 14, k[1] + 9] } })), x: () => [mat(48, 210)] },
    hueft_arm: { v: 's', z: 'hueft', p: q => Object.assign(kneel(Math.min(1, q * 1.4), () => ({})), { A: { u: l(-80, 98, q), l: l(-60, 106, q) }, t: l(86, 95, q), n: l(84, 95, q) }), x: () => [mat(48, 210)] },
    hueft_sofa: { v: 's', z: 'hueft', p: q => { const h = [l(112, 116, q), l(66, 69, q)]; return { h, t: l(48, 92, q), n: l(56, 90, q), L: { k: [108, 9], a: [95, 55], f: 184 }, M: { a: [178, 8] }, A: { a: [l(166, 150, q), l(68, 76, q)] }, B: { a: [l(170, 158, q), l(66, 74, q)] } }; },
      x: () => [rect(28, 3, 65, 49, 8, 'p'), rect(18, 28, 22, 66, 9, 'p'), mat(96, 206)] },
    hueft_stand: { v: 's', z: 'hueft', p: q => { const h = [l(132, 146, q), l(116, 103, q)]; return { h, t: 90, n: 90, L: { a: [80, 15], f: -32 }, M: { a: [192, 8] }, A: { a: [h[0] + 5, h[1] + 9] }, B: { a: [h[0] + 8, h[1] + 8] } }; } },
    // Chest and front of the shoulder
    tuer: { v: 's', z: 'brust', p: q => { const h = [l(132, 158, q), l(122, 119, q)]; return { h, t: l(90, 87, q), n: 90, L: { a: [118, l(8, 11, q)], f: l(0, -16, q) }, M: { a: [176, 8] }, A: { k: [131, 176], a: [131, 209], f: 90 }, B: { u: l(-98, -92, q), l: l(-80, -78, q) } }; },
      x: () => [rect(121, 0, 10, 232, 1.5, 'p')] },
    tuer2: { v: 's', z: 'brust', p: q => { const h = [l(130, 160, q), l(122, 118, q)]; return { h, t: l(90, 86, q), n: 90, L: { a: [112, l(8, 12, q)], f: l(0, -20, q) }, M: { a: [182, 8] }, A: { k: [131, 172], a: [131, 205], f: 90 }, B: { k: [138, 181], a: [138, 214], f: 90 } }; },
      x: () => [rect(128, 0, 10, 232, 1.5, 'p'), rect(118, 0, 10, 232, 1.5, 'p')] },
    rolle: { v: 't', z: 'brust', p: q => ({ c: [0, 100], L: { u: -97, l: -91 }, M: { u: -83, l: -89 }, A: { u: l(-118, -188, q), l: l(-100, -205, q) }, B: { u: l(-62, 8, q), l: l(-80, 25, q) } }), x: () => [rect(-62, -28, 124, 236, 9, 'm'), rect(-9, 84, 18, 132, 9, 'p')] },
    haende: { v: 's', z: 'brust', p: q => ({ h: [100, 126], t: l(90, 93, q), n: l(88, 95, q), c: l(0, -2, q), L: { a: [100, 8] }, M: { a: [106, 8] }, A: { u: l(-104, -146, q), l: l(-98, -152, q) }, B: { u: l(-100, -142, q), l: l(-96, -150, q) } }) },
    // Upper back
    thorax: { v: 's', z: 'bws', p: q => { const h = [84, 71], Sh = pt(h, B, 4), n = l(2, 10, q), Hd = pt(Sh, N, n), e = Math.sin((q - 0.5) * Math.PI); return { h, t: 4, n, nr: l(1, -0.75, q), L: { k: [84, 9], a: [30, 9], f: 180 }, M: { k: [88, 9], a: [34, 9], f: 180 }, A: { k: [Sh[0] + 5, Sh[1] + 36 * e], a: [Hd[0] - 6, Hd[1] + 5], f: 20 }, B: { a: [146, 4], f: 0 } }; }, x: () => [mat(16, 172)] },
    buch: { v: 'u', z: 'bws', p: q => { const h = [150, 0], e = Math.sin((q - 0.5) * Math.PI), Sh = pt(h, B, 180); return { h, t: 180, n: 180, nr: -e, L: { u: 72, l: -28, f: 60 }, M: { u: 66, l: -34, f: 56 }, A: { k: [Sh[0] + 2, -36 * e], a: [Sh[0] + l(4, -4, q), -70 * e] }, B: { u: 90, l: 90 } }; }, x: () => [rect(40, -86, 206, 172, 9, 'm')] },
    nadel: { v: 's', z: 'bws', p: q => { const h = [l(84, 78, q), l(71, 66, q)], t = l(4, -50, q), Sh = pt(h, B, t); return { h, t, c: l(0, 5, q), n: l(4, -12, q), nr: l(1, 0.2, q), L: { k: [84, 9], a: [30, 9], f: 180 }, M: { k: [88, 9], a: [34, 9], f: 180 }, A: { a: [l(146, 176, q), 4], f: 0, s: 1 }, B: { k: [l(145, Sh[0] - 14, q), l(40, 8, q)], a: [l(146, Sh[0] - 30, q), l(5, 5, q)], f: l(-10, 186, q) } }; }, x: () => [mat(16, 196)] },
    lehne: { v: 's', z: 'bws', p: q => { const h = [104, 64], t = l(91, 113, q), c = l(1, -8, q), Sh = pt(h, B, t), n = l(86, 136, q), Hd = pt(Sh, N, n), b = pt(Hd, 11.5, n + 96); return { h, t, c, n, L: { a: [162, 8] }, M: { a: [167, 8] }, A: { k: pt(Sh, l(27, 22, q), l(44, 92, q)), a: b, f: n + 70 }, B: { k: pt(Sh, 36, l(34, 78, q)), a: b } }; }, x: () => chair(110, -1) },
    katzekuh: { v: 's', z: 'bws', m: 'l', per: 6, p: q => ({ h: [84, l(70, 73, q)], t: l(6, 2, q), c: l(-8, 12, q), n: l(34, -48, q), L: { k: [84, 9], a: [30, 9], f: 180 }, M: { k: [88, 9], a: [34, 9], f: 180 }, A: { a: [144, 4], f: 0 }, B: { a: [149, 4], f: 0 } }), x: () => [mat(16, 172)] },
    // Neck: head and shoulders large
    nackenseite: { v: 'f', bust: 1, z: 'nackenL', p: q => { const a = l(90, 54, q); return { c: [0, 0], up: [l(0, -4, q), 0], hd: [25 * Math.cos(a * RAD), 2 + 23 * Math.sin(a * RAD)], nx: l(0, 0.1, q), A: { u: -98, l: -92 }, B: { u: -82, l: -88 } }; } },
    trapez: { v: 'f', bust: 1, z: 'nackenL', p: q => { const a = l(90, 60, q), hd = [24 * Math.cos(a * RAD), 2 + l(23, 18, q) * Math.sin(a * RAD)]; return { c: [0, 0], up: [l(0, -4, q), 0], hd, nx: l(0, 0.55, q), ny: l(0, -1.3, q), A: { u: -98, l: -92 }, B: { k: [l(28, 47, q), l(20, 78, q)], a: [l(24, hd[0] + 4, q), l(-12, 60 + hd[1] + 12, q)], f: l(-90, 200, q) } }; } },
    nackendreh: { v: 'f', bust: 1, z: 'nackenL', p: q => ({ c: [0, 0], hd: [l(0, 1.5, q), 25], nx: l(0, 1, q), A: { u: -98, l: -92 }, B: { u: -82, l: -88 } }) },
    kinn: { v: 's', bust: 1, z: 'nacken', w: 1, m: 'l', per: 5, p: q => { const Sh = [0, 60], Hd = [l(13, -1, q), l(83, 85.5, q)]; return { h: [0, 0], t: 90, n: 90, head: Hd, L: null, A: { u: -92, l: -84 } }; } },
    // Buttocks and hip rotation
    vier: { v: 's', z: 'gesaess', p: q => { const h = [150, 12], u = l(78, 122, q), k = pt(h, T, u), M = { k, a: pt(k, S, l(-66, 6, q)), f: l(0, 80, q) }, K = [l(182, 164, q), l(48, 50, q)], g = pt(h, 44, u); return lie(h, { L: { k: K, a: add(k, l(-8, -7, q), l(3, 6, q)), f: l(110, 140, q) }, M, A: { k: l2([120, 8], [116, 26], q), a: l2([150, 8], add(g, -6, -8), q) }, B: { k: l2([122, 8], [118, 30], q), a: l2([152, 8], add(g, -2, -4), q) } }); }, x: () => [mat(38, 236)] },
    taube: { v: 's', z: 'gesaess', p: q => ({ h: [122, 18], t: l(84, 14, q), c: l(0, 5, q), n: l(86, 4, q), L: { k: [180, 10], a: [146, 7], f: 184 }, M: { k: [64, 9], a: [10, 9], f: 180 }, A: { a: [l(158, 240, q), 5], f: 0, s: 1 }, B: { a: [l(166, 246, q), 5], f: 0, s: 1 } }), x: () => [mat(-6, 260)] },
    wechsel90: { v: 'f', z: 'huefte', m: 'l', per: 6, p: q => { const f = l(-1, 1, q), y = 46 * (1 - f * f) + 10; return { c: [0, 14], t: 90 - 4 * f, legsTop: 1, armsBack: 1, L: { k: [-30 + 34 * f, y], a: [-42, 6] }, M: { k: [30 + 34 * f, y], a: [42, 6] }, A: { a: [-46, 5], f: -100 }, B: { a: [46, 5], f: -80 } }; }, x: () => [mat(-86, 86)] },
    vier_sitz: { v: 'f', z: 'gesaessL', p: q => ({ c: [0, 62], b: l(60, 46, q), legsTop: 1, hd: [0, l(25, 17, q)], ny: l(0, -0.9, q), L: { k: [-43, l(64, 60, q)], a: [12, 66], f: 10 }, M: { k: [15, 62], a: [15, 9] }, A: { a: [l(-34, -30, q), l(70, 68, q)], f: -60 }, B: { a: [l(14, 6, q), l(74, 72, q)], f: -110 } }), x: () => chairF(0) },
    // Back of the thigh
    hamstring: { v: 's', z: 'beinrueck', p: q => { const h = [150, 12], u = l(42, 82, q), ft = pt(pt(h, T + S, u), 6, u), hand = l2([146, 66], [124, 70], q); return lie(h, { L: { u, l: u, f: u + 84 }, M: { u: 1, l: -2, f: 84 }, A: { a: hand, f: ang(hand, ft) }, B: { a: add(hand, 2, 2), f: ang(hand, ft) }, tow: [hand, ft] }); }, x: g => [mat(38, 290), line(g.tow, 2.6, 'q')] },
    ferse_stuhl: { v: 's', z: 'beinrueck', p: q => { const h = [110, 125], t = l(88, 44, q), Sh = pt(h, B, t); return { h, t, c: l(0, 2, q), n: l(88, 50, q), L: { a: [204, 62], f: 80 }, M: { a: [112, 8] }, A: { a: l2([140, 122], [168, 98], q) }, B: { a: l2([144, 122], [172, 98], q) }, Sh }; }, x: () => chair(214, 1) },
    vorbeuge: { v: 's', z: 'beinrueck', p: q => ({ h: [92, 14], t: l(90, 50, q), c: l(0, 7, q), n: l(90, 34, q), L: { k: [154, 13], a: [208, 9], f: 84 }, M: { k: [155, 13], a: [210, 9], f: 84 }, A: { a: l2([146, 30], [198, 26], q) }, B: { a: l2([150, 30], [202, 27], q) } }), x: () => [mat(72, 232)] },
    // Calf and ankle
    wade: { v: 's', z: 'wade', p: q => ({ h: [l(140, 152, q), l(113, 108, q)], t: l(80, 74, q), n: 84, L: { a: [94, 8] }, M: { a: [186, 8] }, A: { a: [225, l(160, 158, q)], f: 80 }, B: { a: [225, l(166, 164, q)], f: 80 } }), x: () => [wall(230)] },
    wade_knie: { v: 's', z: 'wade', p: q => ({ h: [l(146, 152, q), l(110, 94, q)], t: l(82, 78, q), n: 86, L: { a: [132, 8] }, M: { a: [192, 8] }, A: { a: [225, l(158, 148, q)], f: 80 }, B: { a: [225, l(164, 154, q)], f: 80 } }), x: () => [wall(230)] },
    knie_wand: { v: 's', z: 'wade', m: 'l', per: 4, p: q => { const k = [l(196, 221, q), l(63, 54, q)], h = [l(138, 160, q), l(68, 64, q)]; return { h, t: 88, n: 88, L: { k, a: [190, 8] }, M: { k: [128, 9], a: [74, 10], f: 180 }, A: { a: [225, 126], f: 80 }, B: { a: [225, 132], f: 80 } }; }, x: () => [wall(230, 200), mat(60, 170)] },
    hocke: { v: 's', z: 'wade', p: q => { const h = [l(104, 97, q), l(76, 35, q)], t = l(66, 62, q), Sh = pt(h, B, t); return { h, t, c: l(0, 2, q), n: l(74, 78, q), L: { a: [120, 8] }, M: { a: [127, 8] }, A: { a: [Sh[0] + 40, Sh[1] - l(6, 12, q)], f: 20 }, B: { a: [Sh[0] + 42, Sh[1] - l(4, 10, q)], f: 20 } }; } },
    // Strengthening
    wandengel: { v: 'f', z: 'schulterb', w: 1, m: 'l', per: 5, p: q => { const u = l(-22, 62, q), f = l(92, 78, q); return { c: [0, 126], L: { a: [-13, 9], st: 1 }, M: { a: [13, 9], st: 1 }, A: { u: 180 - u, l: 180 - f }, B: { u, l: f } }; }, x: () => [rect(-92, 0, 184, 256, 3, 'm')] },
    yheben: { v: 's', z: 'schulter', w: 1, m: 'l', per: 4, p: q => ({ h: [110, 13], t: l(0, 5, q), c: l(0, -2, q), n: l(-2, 4, q), L: { u: 181, l: 180, f: 184 }, M: { u: 180, l: 180, f: 184 }, A: { u: l(-4, 20, q), l: l(-2, 22, q) }, B: { u: l(-4, 24, q), l: l(-2, 26, q) } }), x: () => [mat(-28, 272)] },
    bridge: { v: 's', z: 'gesaess', w: 1, m: 'l', per: 4, p: q => { const Sh = [72, 12], a = l(0, 37, q), h = pt(Sh, B, a); return { h, t: a + 180, n: 178, L: { a: [178, 8] }, M: { a: [182, 8] }, A: { u: -5, l: -1 }, B: { u: -4, l: 0 } }; }, x: () => [mat(30, 212)] },
    deadbug: { v: 's', z: 'bauch', w: 1, m: 'a', per: 4.5, p: q => { const o = q > 1, e = o ? q - 1 : q, leg = { u: l(88, 24, e), l: l(2, 10, e), f: l(88, 80, e) }, up = { u: 88, l: 2, f: 88 }, arm = { u: l(90, 158, e), l: l(90, 164, e) }, st = { u: 90, l: 90 }; return lie([146, 12], { L: o ? up : leg, M: o ? leg : up, A: o ? arm : st, B: o ? st : arm }); }, x: () => [mat(22, 268)] },
    kurzfuss: { v: 'x', w: 1, m: 'l', per: 5 },
    schulterblatt: { v: 'f', bust: 1, z: 'schulterb', w: 1, m: 'l', per: 5, p: q => ({ c: [0, 0], back: 1, up: [l(7, -4, q), l(7, -4, q)], sw: l(20.5, 21.5, q), A: { u: l(-96, -102, q), l: l(-90, -86, q) }, B: { u: l(-84, -78, q), l: l(-90, -94, q) } }) },
    wadenheben: { v: 's', z: 'wade', w: 1, m: 'l', per: 4, p: q => { const y = l(8, 23, q), x = l(0, 5, q), f = l(0, -44, q); return { h: [130 + x, 118 + y], t: 90, n: 90, L: { a: [130 + x, y], f }, M: { a: [134 + x, y], f }, A: { a: [185, 176 + y / 2], f: 80 }, B: { u: -94, l: -86 } }; }, x: () => [wall(190)] },
    // Moving, before sport or in the morning
    worlds: { v: 's', z: 'bws', m: 'l', per: 6, p: q => { const h = [130, 56], Sh = pt(h, B, 20), e = Math.sin((q - 0.5) * Math.PI); return { h, t: 20, n: l(16, 30, q), nr: l(1, -0.75, q), L: { k: [180, 66], a: [188, 8] }, M: { a: [22, 16], f: -40 }, A: { k: [Sh[0] + 3, Sh[1] + 37 * e], a: [Sh[0] + 5, Sh[1] + 70 * e], f: 90 * (e < 0 ? -1 : 1) }, B: { a: [200, 4], f: 0 } }; }, x: () => [mat(4, 222)] },
    beinpendel: { v: 's', z: 'hueft', m: 'l', per: 2.6, p: q => ({ h: [120, 126], t: l(84, 94, q), n: 90, L: { u: l(-124, -58, q), l: l(-138, -52, q), f: l(-40, 24, q) }, M: { a: [122, 8] }, A: { u: l(-60, -112, q), l: l(-40, -92, q) }, B: { u: 6, l: 14 } }), x: () => [rect(178, 0, 9, 232, 1.5, 'p')] },
    hueftkreis: { v: 'f', z: 'huefte', m: 's', per: 4, p: q => { const a = q * 2 * Math.PI, c = [11 * Math.cos(a), 124 + 3 * Math.sin(a)], Sc = [0, 185]; return { c, t: ang(c, Sc), b: Math.hypot(Sc[0] - c[0], Sc[1] - c[1]), L: { a: [-21, 9], st: 1 }, M: { a: [21, 9], st: 1 }, A: { a: [c[0] - 14, c[1] + 6], f: -40 }, B: { a: [c[0] + 14, c[1] + 6], f: -140 } }; }, x: () => [{ s: 'a', p: [0, 112], rx: 46, ry: 11, c: 'q' }] },
    armkreis: { v: 's', z: 'brust', m: 's', per: 3.4, p: q => ({ h: [120, 126], t: 90, n: 90, L: { a: [120, 8] }, M: { a: [125, 8] }, A: { u: -90 + 360 * q, l: -84 + 360 * q }, B: { u: 90 + 360 * q, l: 96 + 360 * q } }), x: () => [{ s: 'a', p: [120, 182], rx: 62, ry: 62, full: 1, c: 'm' }] },
    seitschritt: { v: 'f', z: 'innenM', m: 'l', per: 4.5, p: q => ({ c: [l(0, -30, q), l(108, 82, q)], t: l(90, 82, q), L: { a: [-62, 9] }, M: { a: [62, 9] }, A: { a: [l(-6, -34, q), l(146, 116, q)], f: 20 }, B: { a: [l(6, -22, q), l(146, 116, q)], f: 160 } }) },
    kniebeuge: { v: 's', z: 'quad', w: 1, m: 'l', per: 4, p: q => { const h = [l(118, 88, q), l(125, 70, q)], t = l(90, 58, q), Sh = pt(h, B, t); return { h, t, n: l(90, 76, q), L: { a: [118, 8] }, M: { a: [124, 8] }, A: { a: [Sh[0] + l(6, 66, q), Sh[1] + l(-70, 2, q)] }, B: { a: [Sh[0] + l(9, 68, q), Sh[1] + l(-70, 5, q)] } }; } },
    hueftbeuge: { v: 's', z: 'beinrueck', m: 'l', per: 4.5, p: q => { const h = [l(118, 88, q), l(125, 117, q)], t = l(90, 22, q), Sh = pt(h, B, t); return { h, t, n: l(90, 34, q), L: { a: [118, 8] }, M: { a: [123, 8] }, A: { a: [l(Sh[0] + 5, Sh[0] - 16, q), Sh[1] - l(70, 67, q)] }, B: { a: [l(Sh[0] + 8, Sh[0] - 11, q), Sh[1] - l(70, 67, q)] } }; } },
    armoeffnen: { v: 'f', z: 'brust', m: 'l', per: 3.2, p: q => ({ c: [0, 126], L: { a: [-15, 9], st: 1 }, M: { a: [15, 9], st: 1 }, A: { k: [l(-17, -58, q), l(156, 184, q)], a: [l(15, -91, q), l(173, 190, q) + 9 * Math.sin(q * Math.PI)] }, B: { k: [l(17, 58, q), l(153, 184, q)], a: [l(-15, 91, q), l(168, 190, q) + 9 * Math.sin(q * Math.PI)] } }) },
    // Winding down
    atmung: { v: 's', m: 'b', p: q => lie([140, 12], { belly: 5.5 * q, n: 176, L: { a: [186, 8] }, M: { a: [191, 8] }, A: { k: [110, 8], a: [116, 26 + 5.5 * q], f: 12 }, B: { u: -5, l: -1 } }), x: () => [rect(34, 0, 34, 7, 3, 'p'), mat(26, 214)] },
    kind: { v: 's', z: 'bws', p: q => ({ h: [l(126, 84, q), l(71, 29, q)], t: l(4, -10, q), c: l(0, 7, q), n: l(4, -16, q), L: { k: [126, 9], a: [72, 8], f: 180 }, M: { k: [129, 9], a: [75, 8], f: 180 }, A: { a: [206, 5], f: 0, s: 1 }, B: { a: [212, 5], f: 0, s: 1 } }), x: () => [mat(54, 232)] },
    drehung: { v: 't', z: 'bws', p: q => ({ c: [0, 100], nx: l(0, -0.9, q), legsTop: 1, L: { k: [l(-9, 40, q), l(82, 84, q)], a: [l(-11, 54, q), l(52, 34, q)], foot: false }, M: { k: [l(9, 56, q), l(82, 92, q)], a: [l(9, 68, q), l(52, 42, q)], foot: false }, A: { u: 183, l: 180 }, B: { u: -3, l: 0 } }), x: () => [rect(-84, 14, 168, 196, 9, 'm')] },
    schmetterling: { v: 'f', z: 'innen', p: q => ({ c: [0, 14], legsTop: 1, L: { k: [l(-42, -56, q), l(42, 14, q)], a: [-7, 8], foot: false }, M: { k: [l(42, 56, q), l(42, 14, q)], a: [7, 8], foot: false }, A: { a: [-8, 16], f: -80 }, B: { a: [8, 16], f: -100 } }), x: () => [mat(-76, 76)] }
  };

  // ---------- Mobility check (2.33): one picture per zone, the same end position in three widths ----------
  // lv: 0 free, 1 a little tight, 2 tight. box: fixed frame [x0, y0, x1, y1] for close-ups and views from above
  const turned = (a, x, y) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); return [x * c - y * s, x * s + y * c]; };
  const arc = (r, a0, a1) => { const n = 12, p = []; for (let i = 0; i <= n; i++) p.push(turned(l(a0, a1, i / n), 0, r)); return p; };
  const dash = (p, w, c) => Object.assign(line(p, w, c), { da: 1 });
  const CK = {
    // On the bed, one knee pulled in: does the other thigh stay down?
    c_hueft: { v: 's', z: 'hueft', p: (q, lv) => { const h = [150, 70], u = l(118, [0, 11, 27][lv], q), k = [104, 112]; return lie(h, { L: { u, l: l(-24, -84, q), f: l(60, -28, q) }, M: { k, a: [158, 98], f: 50 }, A: { k: [98, 84], a: [116, 108], f: 60 }, B: { k: [96, 88], a: [112, 114], f: 60 } }); }, x: () => [rect(24, 46, 182, 12, 5, 'p'), rect(24, 20, 178, 26, 4, 'm'), rect(30, 0, 6, 20, 1, 'm'), rect(190, 0, 6, 20, 1, 'm')] },
    // Back against the wall, elbows at shoulder height: what touches it?
    c_brust: { v: 's', bust: 1, z: 'brust', p: (q, lv) => { const k = [[-8.6, 61], [-8.6, 61], [14, 57]][lv], a = pt(k, F + 3, [92, 60, 36][lv]); return { h: [0, 0], t: 90, n: 90, A: { k: l2([0, 20], k, q), a: l2([3, -12], a, q) } }; }, x: () => [rect(-23, -30, 9, 150, 0, 'p')] },
    // Seen from above, sitting: how far does the breastbone turn?
    c_bws: { v: 'd', box: [-74, -36, 46, 74], d: (q, lv) => { const a = l(0, [60, 42, 20][lv], q), R = (x, y) => turned(a, x, y);
      return [rect(-28, -30, 56, 50, 9, 'm'), rect(-26, -34, 52, 7, 3, 'p'), dash(arc(62, 0, 90), 2, 'p'), dash([[0, 16], [0, 62]], 1.6, 'p'), line([turned(45, 0, 54), turned(45, 0, 70)], 2.4, 'q'),
        cap([-10, -6], [-10, 40], 10, 8, 'f'), cap([10, -6], [10, 40], 10, 8, 'f'), cap([-10, 42], [-10, 53], 5, 4, 'f'), cap([10, 42], [10, 53], 5, 4, 'f'),
        cap(R(-20, -1), R(20, -1), 9, 9, 'n h'), cap(R(-8, 2), R(8, 2), 11, 11, 'n'), cap(R(-24, 0), R(-17, 15), 6, 5, 'n h'), cap(R(24, 0), R(17, 15), 6, 5, 'n h'), cap(R(17, 15), R(-11, 12), 4.8, 3.6, 'n h'), cap(R(-17, 15), R(11, 18), 4.8, 3.6, 'n h'),
        dot(R(0, 12.5), 2.6, 'n'), dot(R(-11.6, 0), 2.4, 'n'), dot(R(11.6, 0), 2.4, 'n'), dot(R(0, 0), 11.6, 'n h'), { s: 'z', c: 'z', w: 3.6, p: [R(0, 27), R(0, 60)] }]; } },
    // Seen from above: how far does the chin come?
    c_nacken: { v: 'd', box: [-52, -20, 40, 42], d: (q, lv) => { const a = l(0, [80, 58, 34][lv], q), R = (x, y) => turned(a, x, y);
      return [dash(arc(34, 0, 90), 1.3, 'p'), dash([[0, 15], [0, 34]], 1, 'p'), cap([-28, -2], [28, -2], 9.5, 9.5, 'f'), cap([-14, 0], [14, 0], 11, 11, 'f'), { s: 'l', p: [[-3, 8], [-17, 6.4], [-30, 1]], w: 2, c: 'q' }, { s: 'l', p: [[3, 8], [17, 6.4], [30, 1]], w: 2, c: 'q' },
        dot(R(0, 12.6), 2.6, 'n'), dot(R(-11.8, 0), 2.5, 'n'), dot(R(11.8, 0), 2.5, 'n'), dot(R(0, 0), 11.8, 'n h'), { s: 'z', c: 'z', w: 2.4, p: [R(0, 17), R(0, 33)] }]; } },
    // Ankle on the other knee: how level is the shin?
    c_gesaess: { v: 'f', z: 'gesaessL', p: (q, lv) => { const y = l(108, [68, 82, 98][lv], q), d = y - 70, k = [12 - Math.sqrt(Math.max(400, 54 * 54 - d * d)), y]; return { c: [0, 62], legsTop: 1, armsBack: 1, L: { k, a: [12, 70], f: 8 }, M: { k: [15, 62], a: [15, 9] }, A: { a: [-37, 57], f: -90 }, B: { a: [37, 57], f: -90 } }; }, x: () => [...chairF(0), dash([[30, 70], [-62, 70]], 1.6, 'q')] },
    // Bending down with straight knees: how far do the fingertips get?
    c_beinrueck: { v: 's', z: 'beinrueck', box: [28, -8, 218, 168], floor: 1, p: (q, lv) => { const h = [l(104, 98, q), l(126, 125, q)], t = l(16, [-40, -24, 2][lv], q), Sh = pt(h, B, t), a = [[134, 11], [128, 23], [127, 50]][lv]; return { h, t, c: l(4, [9, 8, 6][lv], q), n: l(6, [-62, -46, -22][lv], q), L: { a: [112, 8] }, M: { a: [117, 8] }, A: { a: l2(add(Sh, 4, -70), a, q), f: l(-88, -92, q) }, B: { a: l2(add(Sh, 8, -70), add(a, 5, 0), q), f: l(-88, -92, q) } }; } },
    // Close-up, knee to the wall with the heel down: how much room is left in front of the toes? Shown in fingers
    c_wade: { v: 'd', floor: 1, box: [-74, -4, 12, 80], d: (q, lv) => { const g = [10.4, 5.6, 1.6][lv], an = [-g - 22, 8.5], x = l(an[0] + 6, -8.6, q), k = [x, an[1] + Math.sqrt(56 * 56 - (x - an[0]) * (x - an[0]))], n = [4, 2, 0][lv], out = [wall(0, 90), rect(9, 0, 20, 90, 0, 'm')];
      for (let i = 0; i < n; i++) out.push(rect(-g + 0.5 + i * 2.5, 0.8, 1.9, 8, 0.9, 'q'));
      out.push(cap(add(an, -5, -3.2), add(an, 17, -5), 5, 3.4, 'n'), cap(k, an, 7.6, 5, 'n h'), cap(pt(k, 48, l(118, 152, q)), k, 10, 8, 'n h'), { s: 'z', c: 'z', w: 5, p: edge(k, an, -1, 3.2, 0.1, 0.72) }); return out; } }
  };
  const ALL = Object.assign({}, EX, CK);

  // ---------- The short foot, drawn large ----------
  function foot(q) {
    const a = l(2, 13, q), s = l(0, -7, q); // arch and shortening
    return [{ s: 'g', c: 'n', d: [['M', 46, 6], ['C', 30, 6, 26, 26, 36, 40], ['C', 42, 52, 44, 66, 42, 96], ['L', 84, 96], ['C', 83, 74, 90, 62, 106, 54], ['C', 128, 44, 146, 36, 168 + s, 24], ['C', 180 + s, 18, 196 + s, 18, 204 + s, 13], ['C', 211 + s, 8, 206 + s, 2, 198 + s, 2], ['L', 158 + s, 2], ['C', 146 + s, 2, 142 + s, 6 + a, 118, 6 + a], ['C', 96, 6 + a, 84, 4, 74, 2], ['L', 54, 2], ['C', 50, 2, 47, 3, 46, 6], ['Z']] },
      { s: 'z', c: 'w', w: 7, p: [[88, 13 + a * 0.75], [112, 16 + a], [138 + s * 0.6, 11 + a * 0.75]] }];
  }

  // ---------- Building one picture ----------
  function build(id, q, lv) {
    const x = ALL[id]; if (!x) return null;
    if (x.v === 'x') return { shapes: foot(q), floor: true };
    if (x.v === 'd') return { shapes: x.d(q, lv || 0), floor: !!x.floor };
    const p = x.p(q, lv || 0), v = x.v, R = v === 'f' || v === 't' ? front(p) : side(p);
    if (p.head) headTo(R, p.head);
    const zf = v === 'f' || v === 't' ? ZF[x.z] : ZS[x.z], zone = zf ? zf(R.g).map(pts => ({ s: 'z', c: x.w ? 'w' : 'z', w: x.bust ? 5.5 : 7, p: pts })) : [];
    const props = x.x ? x.x(p) : [];
    return { shapes: props.concat(R.out, zone), floor: v === 's' && !x.bust || v === 'f' && !x.bust, bust: x.bust };
  }
  // Chin tuck: the head slides back while the trunk stays
  function headTo(R, Hd) {
    const d = [Hd[0] - R.g.Hd[0], Hd[1] - R.g.Hd[1]], old = R.g.Hd;
    R.out.forEach(s => { if (s.s === 'o') s.p = add(s.p, d[0], d[1]); else if (s.s === 'c' && s.b[0] === old[0] && s.b[1] === old[1]) s.b = Hd; });
    R.g.Hd = Hd;
  }

  // ---------- Fitting: the same scale for the whole movement, so that nothing jumps ----------
  const FIT = {};
  const map = (v, p) => v === 't' ? [-p[1], p[0]] : v === 'u' ? [p[0], -p[1]] : p;
  function bounds(id) {
    const x = ALL[id], b = [1e9, 1e9, -1e9, -1e9];
    if (x.box) return x.box.slice();
    const inc = (p, r) => { const m = map(x.v, p); b[0] = Math.min(b[0], m[0] - r); b[1] = Math.min(b[1], m[1] - r); b[2] = Math.max(b[2], m[0] + r); b[3] = Math.max(b[3], m[1] + r); };
    for (const lv of CK[id] ? [0, 1, 2] : [0]) for (const q of [0, 0.25, 0.5, 0.75, 1]) for (const s of build(id, q, lv).shapes) {
      if (s.s === 'c') { inc(s.a, s.ra); inc(s.b, s.rb); } else if (s.s === 'o') inc(s.p, s.r); else if (s.s === 't') s.p.forEach((p, i) => inc(p, s.r[i]));
      else if (s.s === 'l') s.p.forEach(p => inc(p, s.w / 2)); else if (s.s === 'r') { inc([s.x, s.y], 0); inc([s.x + s.w, s.y + s.h], 0); } else if (s.s === 'g') s.d.forEach(c => { for (let i = 1; i < c.length; i += 2) inc([c[i], c[i + 1]], 0); });
    }
    return b;
  }
  function fit(id) {
    if (FIT[id]) return FIT[id];
    const x = ALL[id], b = bounds(id), one = build(id, 1);
    if (x.box) { const k = Math.min(W / (b[2] - b[0]), HT / (b[3] - b[1])); return (FIT[id] = { k, ox: W / 2 - (b[0] + b[2]) / 2 * k, oy: HT / 2 + (b[1] + b[3]) / 2 * k }); }
    if (x.bust) { const k = 1.92; return (FIT[id] = { k, ox: W / 2 - (x.v === 's' ? 4 : 0) * k, oy: 14 + 101 * k }); }
    if (x.v === 't' || x.v === 'u') { const k = Math.min(1.12, (W - 16) / (b[2] - b[0]), (HT - 12) / (b[3] - b[1])); return (FIT[id] = { k, ox: W / 2 - (b[0] + b[2]) / 2 * k, oy: HT / 2 + (b[1] + b[3]) / 2 * k }); }
    const k = Math.min(x.v === 'x' ? 1.35 : 1.24, (W - 24) / (b[2] - b[0]), (FLOOR - 6) / b[3]), up = Math.min(44, Math.max(0, FLOOR - 6 - b[3] * k) * 0.42);
    return (FIT[id] = { k, ox: W / 2 - (b[0] + b[2]) / 2 * k, oy: one.floor ? FLOOR - up : HT / 2 });
  }

  // ---------- SVG ----------
  const f1 = v => String(Math.round(v * 10) / 10);
  function capPath(a, b, ra, rb) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= Math.abs(ra - rb) + 0.05) { const c = ra > rb ? a : b, r = Math.max(ra, rb); return `M${f1(c[0] - r)} ${f1(c[1])}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`; }
    const th = Math.atan2(b[1] - a[1], b[0] - a[0]), ph = Math.acos((ra - rb) / d), P = (c, r, w) => f1(c[0] + r * Math.cos(w)) + ' ' + f1(c[1] + r * Math.sin(w));
    return `M${P(a, ra, th - ph)}L${P(b, rb, th - ph)}A${f1(rb)} ${f1(rb)} 0 ${ph > Math.PI / 2 ? 1 : 0} 1 ${P(b, rb, th + ph)}L${P(a, ra, th + ph)}A${f1(ra)} ${f1(ra)} 0 ${ph < Math.PI / 2 ? 1 : 0} 1 ${P(a, ra, th - ph)}Z`;
  }
  function smooth(p) {
    let d = '';
    for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || p[i + 1]; d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`; }
    return d;
  }
  function tubePath(p, r) {
    const n = p.length, L = [], R = [];
    for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; L.push([p[i][0] + nx * r[i], p[i][1] + ny * r[i]]); R.push([p[i][0] - nx * r[i], p[i][1] - ny * r[i]]); }
    R.reverse();
    return `M${f1(L[0][0])} ${f1(L[0][1])}${smooth(L)}A${f1(r[n - 1])} ${f1(r[n - 1])} 0 0 0 ${f1(R[0][0])} ${f1(R[0][1])}${smooth(R)}A${f1(r[0])} ${f1(r[0])} 0 0 0 ${f1(L[0][0])} ${f1(L[0][1])}Z`;
  }
  // Inner markup of the picture. o.flip: the left side of the body is meant, the figure looks the other way
  function inner(id, q, o) {
    const x = ALL[id]; if (!x) return '';
    o = o || {};
    const B_ = build(id, q, o.lv), t = fit(id), sg = o.flip ? -1 : 1, k = t.k;
    const P = p => { const m = map(x.v, p), X = t.ox + m[0] * k; return [sg < 0 ? W - X : X, t.oy - m[1] * k]; };
    const cls = c => 'po-' + c.split(' ').join(' po-');
    let d = B_.floor ? `<path class="po-l" d="M10 ${f1(t.oy)}H${W - 10}"/>` : '';
    for (const s of B_.shapes) {
      if (s.s === 'c') d += `<path class="${cls(s.c)}" d="${capPath(P(s.a), P(s.b), s.ra * k, s.rb * k)}"/>`;
      else if (s.s === 'o') { const p = P(s.p); d += `<circle class="${cls(s.c)}" cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(s.r * k)}"/>`; }
      else if (s.s === 't') { const pp = s.p.map(P); d += `<path class="${cls(s.c)}" d="${tubePath(pp, s.r.map(v => v * k))}"/>`; }
      else if (s.s === 'l') d += `<path class="po-line ${cls(s.c)}" stroke-width="${f1(s.w * k)}"${s.da ? ` stroke-dasharray="${f1(s.w * k * 1.2)} ${f1(s.w * k * 2.4)}"` : ''} d="M${s.p.map(p => P(p).map(f1).join(' ')).join('L')}"/>`;
      else if (s.s === 'r') { const a = P([s.x, s.y]), b = P([s.x + s.w, s.y + s.h]); d += `<rect class="${cls(s.c)}" x="${f1(Math.min(a[0], b[0]))}" y="${f1(Math.min(a[1], b[1]))}" width="${f1(Math.abs(b[0] - a[0]))}" height="${f1(Math.abs(b[1] - a[1]))}" rx="${f1(s.r * k)}"/>`; }
      else if (s.s === 'a') { const p = P(s.p), rx = s.rx * k, ry = s.ry * k; d += `<path class="po-line po-da ${cls(s.c)}" stroke-width="2.4" stroke-dasharray="5 6" d="M${f1(p[0] - rx)} ${f1(p[1])}a${f1(rx)} ${f1(ry)} 0 0 0 ${f1(2 * rx)} 0${s.full ? `a${f1(rx)} ${f1(ry)} 0 0 0 ${f1(-2 * rx)} 0` : ''}"/>`; }
      else if (s.s === 'g') d += `<path class="${cls(s.c)}" d="${s.d.map(c => { let r = c[0]; for (let i = 1; i < c.length; i += 2) r += (i > 1 ? ' ' : '') + P([c[i], c[i + 1]]).map(f1).join(' '); return r; }).join('')}"/>`;
      else if (s.s === 'z') { const pp = s.p.map(P), dd = 'M' + pp[0].map(f1).join(' ') + (pp.length > 2 ? smooth(pp) : 'L' + pp[1].map(f1).join(' ')); d += `<path class="po-line po-hz" stroke-width="${f1(s.w * k + 3)}" d="${dd}"/><path class="po-line po-${s.c}" stroke-width="${f1(s.w * k)}" d="${dd}"/>`; }
    }
    return d;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function svg(id, q, o) {
    o = o || {};
    if (!ALL[id]) return '';
    return `<svg viewBox="0 0 ${W} ${HT}" class="pose${o.cls ? ' ' + o.cls : ''}" ${o.label ? `role="img" aria-label="${esc(o.label)}"` : 'aria-hidden="true"'} focusable="false"${o.attr ? ' ' + o.attr : ''}>${inner(id, q, o)}</svg>`;
  }
  // Which way the figure looks for the left (0) or right (1) side of the body: from the side the near half is meant, from the
  // front it is a mirror, lying and the short foot are drawn for the left side
  const flip = (id, s) => s != null && !!ALL[id] && (ALL[id].v === 's' ? s === 0 : s === 1);
  // Movement of an exercise: h hold, l to and fro, a to and fro with the other side next (q from 1 to 2), s round, b breath; per: seconds for one round
  const move = id => { const x = ALL[id]; return x ? { m: x.m || 'h', per: x.per || (x.m === 'b' ? 10 : 4), work: !!x.w } : null; };
  const ease = t => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, t)))) / 2;
  // Where the movement is after t seconds. Phase 'vor' shows the way into the position again and again, 'halt' is the exercise itself
  function at(id, t, phase) {
    const M = move(id); if (!M) return 1;
    if (M.m === 'l' || M.m === 'a') { const u = (t % M.per) / M.per * 2, e = ease(u > 1 ? 2 - u : u); return M.m === 'a' && t % (2 * M.per) >= M.per ? 1 + Math.max(1e-4, e) : e; }
    if (M.m === 's') return (t % M.per) / M.per;
    if (M.m === 'b') { const u = t % 10; return u < 4 ? ease(u / 4) : 1 - ease((u - 4) / 6); }
    if (phase === 'halt') return t < 1.4 ? ease(t / 1.4) : 1 - 0.05 * (1 - Math.cos((t - 1.4) * 2 * Math.PI / 5)) / 2;
    const u = t % 5.2; return u < 0.5 ? 0 : u < 2.6 ? ease((u - 0.5) / 2.1) : u < 4.2 ? 1 : 1 - ease((u - 4.2) / 1);
  }

  // Joints of a pose, for the tests: segment lengths and jumps between two moments
  function joints(id, q, lv) {
    const x = ALL[id]; if (!x || x.v === 'x' || x.v === 'd') return null;
    const p = x.p(q, lv || 0), g = (x.v === 'f' || x.v === 't' ? front(p) : side(p)).g, o = {};
    ['L', 'M', 'A', 'C'].forEach(k => { if (g[k]) { o[k + 'k'] = g[k].k; o[k + 'a'] = g[k].a; o[k + 'o'] = g[k].o; } });
    o.head = p.head || g.Hd; o.sh = g.Sh || g.Sc; o.hip = g.H || g.c;
    return o;
  }
  const api = { svg, inner, at, move, flip, has: id => !!ALL[id], ids: Object.keys(EX), checks: Object.keys(CK), W, HT, bounds, joints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pose = api;
})(typeof window !== 'undefined' ? window : globalThis);
