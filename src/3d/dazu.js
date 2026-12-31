/* Chris OS, Figur in 3D: Puppe, Kopfbedeckung, Schal, Uhr (Dazu3D). */
(function (root) {
  'use strict';
  const F = root.Form3D, S = root.Schnitt3D, B = root.Foto3D, O = root.Oben3D, { clamp, mix, sstep, smin, loft, seg, noise3 } = F, { TAU } = S, { plain, face, onFront, onTop, turn, norm } = O;
  const SKIN = { fabric: 'skin', hex: '#DCD0C0' };

  // ---------- Puppe: nur, was zu sehen ist. need: { brust (bis zu welcher Höhe), arm (Ärmelende oder 0), bein (Hosensaum oder 0) } ----------
  function mannequin(env, need) {
    const q = env.q, out = [], f = F.HALS, y0 = Math.min(146, need.brust || 146), a = S.mesh('body', SKIN), bf = y0 < 140 ? (x, y, z) => Math.min(F.body(x, y, z), f(x, y, z)) : f;
    plain(a, F.relax(F.surface(bf, [y0 < 130 ? -30 : -18, y0, -14, y0 < 130 ? 30 : 18, 188, 14], q ? 1.3 : 0.85), bf, 5)); out.push(a);
    const both = (o, m) => { for (const s of [1, -1]) { const M = { P: Float64Array.from(m.P), T: Uint32Array.from(m.T), h: m.h }; if (s < 0) { for (let i = 0; i < M.P.length; i += 3) M.P[i] = -M.P[i]; turn(M); } plain(o, M); } };
    const b = S.mesh('body', SKIN); both(b, F.relax(F.surface(S.HAND, [25, 66, -5, 43, 96.5, 20], q ? 0.7 : 0.45), S.HAND, 4)); out.push(b);
    if (need.arm) { const c = S.mesh('body', SKIN), g = (x, y, z) => Math.min(F.ARM(x, y, z), 99); both(c, F.relax(F.surface(g, [14, 95, -9, 36, Math.min(151, need.arm + 9), 9], q ? 1.4 : 0.9), g, 4)); out.push(c); }
    if (need.bein) { const c = S.mesh('body', SKIN), top = need.bein + 12, g = (x, y, z) => F.LEG(x, y, z); both(c, F.relax(F.surface(g, [1, 5.4, -11, 19, top, 10], q ? 1.5 : 1.0), g, 4)); out.push(c); }
    return out;
  }

  // ---------- Mütze und Kappe ----------
  const rim = (rows, n, nt, fn) => face(S.grid(n, nt, fn, true), (x, y, z) => [x, 0.2, z]);
  function beanie(l, env) {
    const q = env.q, m = S.mesh(l.slot, env.mat(l, 'strick')), r = S.mesh(l.slot, env.mat(l, 'rib')), f0 = loft([[172.4, 0, -0.1, 7.9, 10.1], [176, 0, -0.3, 8.35, 10.5], [180, 0, -0.6, 8.3, 10.2], [183.6, 0, -1.0, 7.0, 8.6], [186.4, 0, -1.6, 4.7, 5.8], [188, 0, -2.2, 2.4, 3.0], [188.6, 0, -2.4, 0.8, 1.0]]), f = (x, y, z) => f0(x, y, z) + noise3(x * 0.22, y * 0.3, z * 0.22) * 0.28;
    let s = F.relax(F.surface(f, [-11, 172, -14, 11, 191, 13], q ? 1.4 : 0.9), f, 5); s = S.trim(s, (x, y) => y - 175.2, f); m.id = r.id = l.id; S.cloth(m, s, s.P, (t, x, y, z) => [Math.atan2(x, z) * 9, y, 0, 0], { thick: 0.35 });
    const g = rim(0, q ? 48 : 84, 8, (a, t) => { const w = a * TAU, y = mix(179.6, 173.6, t), k = 0.42 + 0.34 * Math.sin(Math.PI * clamp(t * 1.04, 0, 1)); return [(f0.at(3, y) + k) * Math.sin(w), y - 0.5 * Math.cos(w), f0.at(2, y) + (f0.at(4, y) + k) * Math.cos(w)]; }); S.cloth(r, g, g.P, (t, x, y, z) => [Math.atan2(x, z) * 9, y, 0, 0], { thick: 0.5, flat: true });
    return [m, r];
  }
  function cap(l, env) {
    const q = env.q, m = S.mesh(l.slot, env.mat(l, 'twill')), f = loft([[175.4, 0, -0.2, 7.95, 10.05], [178, 0, -0.3, 8.1, 10.15], [181.5, 0, -0.5, 7.7, 9.6], [184.4, 0, -0.6, 6.3, 7.9], [186.4, 0, -0.7, 4.2, 5.3], [187.4, 0, -0.7, 1.9, 2.4], [187.7, 0, -0.7, 0.6, 0.8]]); m.id = l.id;
    let s = F.relax(F.surface(f, [-11, 174, -13, 11, 190, 12], q ? 1.3 : 0.8), f, 6); s = S.trim(s, (x, y, z) => y - 176.4 + (z < 0 ? 0.6 * sstep(0, -9, z) : 0), f); S.cloth(m, s, s.P, (t, x, y, z) => [Math.atan2(x, z) * 9, y, 0, 0], { thick: 0.25 });
    // Schirm: gewölbt, leicht nach unten
    const g = S.grid(q ? 26 : 44, 10, (a, t) => { const w = mix(-1.12, 1.12, a), y0 = 177.1, bx = (f.at(3, 177) + 0.05) * Math.sin(w), bz = f.at(2, 177) + (f.at(4, 177) + 0.05) * Math.cos(w), ln = 7.4 * Math.pow(Math.cos(w * 0.98), 0.55), dir = norm([Math.sin(w) * 0.34, 0, 1]); return [bx + dir[0] * ln * t, y0 - 0.9 * t - 1.5 * Math.pow(Math.abs(Math.sin(w)), 1.6) * (0.5 + 0.7 * t) + 0.5 * Math.sin(Math.PI * t) * Math.cos(w), bz + dir[2] * ln * t]; }); face(g, () => [0, 1, 0.1]); S.cloth(m, g, g.P, (t, x, y, z) => [x, z, 0, 0], { thick: 0.34, flat: true, inside: true });
    for (let i = 0; i < 6; i++) { const w = i * TAU / 6 + (i % 3 ? 0 : 0), p = []; for (let k = 0; k <= 16; k++) { const y = mix(177, 187.3, k / 16); p.push([(f.at(3, y) + 0.03) * Math.sin(w), y, f.at(2, y) + (f.at(4, y) + 0.03) * Math.cos(w)]); } S.tube(m, p, 0.16, 0.07, c => norm([c[0], 0.3, c[2]])); } S.disc(m, [0, 187.6, -0.7], [0, 1, 0], 0.8, 0.45);
    return [m];
  }

  // ---------- Schal: einmal um den Hals, die Enden liegen vorn auf der äußersten Lage (f, Weite k) ----------
  function scarf(l, env, f, k) {
    const q = env.q, m = S.mesh(l.slot, env.mat(l, 'wolle')); m.id = l.id;
    const L1 = [[[0, 150.6, 10.6 + k], 2.7], [[5.4, 151.6, 9.4 + k], 2.8], [[9.6 + k * 0.5, 153.8, 4.4 + k * 0.5], 2.9], [[10.4 + k * 0.6, 156.0, -1.6], 2.8], [[7.4, 157.6, -7.6 - k * 0.5], 2.7], [[0, 158.2, -10.4 - k * 0.6], 2.7]], L2 = [[[0, 154.6, 8.2], 2.0], [[4.6, 155.6, 7.0], 2.1], [[8.2, 157.6, 2.6], 2.2], [[8.6, 159.4, -2.4], 2.1], [[5.8, 160.6, -6.8], 2.0], [[0, 161.0, -8.6], 2.0]];
    const tube = (L, x, y, z) => { let d = 99; for (let i = 0; i < L.length - 1; i++) d = smin(d, seg(x, y, z, L[i][0], L[i + 1][0], L[i][1], L[i + 1][1]), 0.5); return d; };
    const ZF = [0, 1].map(j => F.curve([124, 130, 136, 142, 148, 152].map(y => [y, onFront(f, j ? 2.6 : -4.4, y) + 1.0 + j * 1.3]))), end = (x, y, z, cx, w, y0, j) => { const zz = ZF[j](y), a = Math.abs(x - cx - Math.sin(y * 0.21 + j) * 0.35) - w * (1 - 0.14 * sstep(136, 150, y)) + 0.7, b = Math.abs(z - zz) - 0.95 + 0.7, c = Math.max(y0 - y, y - 153) + 0.7; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - 0.7; };
    const g = (x, y, z) => { const ax = Math.abs(x), n = Math.sin((Math.atan2(x, z + 1) * 9 + y * 1.4) * 0.85) * 0.22 + noise3(x * 0.2, y * 0.24, z * 0.2) * 0.5; let d = smin(tube(L1, ax, y + x * 0.1, z), tube(L2, ax, y - x * 0.08, z), 0.9) + n; d = smin(d, end(x, y, z, 2.8, 3.1, 131.5, 1) + Math.sin(x * 2.4 + Math.sin(y * 0.3)) * 0.14, 0.9); return Math.min(d, end(x, y, z, -4.4, 3.2, 127, 0) + Math.sin(x * 2.2 + 1) * 0.14); };
    const s = F.relax(F.surface(g, [-17 - k, 125, -16 - k, 17 + k, 166, 22 + k * 1.6], q ? 1.4 : 0.85), g, 4), pat = l.stoff && l.stoff.pat, sh = pat ? S.sheet(100, 80, 72) : null; if (pat) m.color = B.paint({ sh, panels: [], cloth: B.pattern(pat, l.stoff.hex, l.stoff.hex2, true) }); m.sheet = sh;
    S.cloth(m, s, s.P, (t, x, y, z) => { const u = y > 150 ? Math.atan2(x, z + 1) * 11 : x, r = sh ? sh.at(0, u, clamp(y + z * 0.3, 101, 179)) : [0, 0]; return [u, y + z * 0.4, r[0], r[1]]; }, { thick: 0.02 });
    for (const [cx, w, y0, j] of [[2.8, 3.1, 131.5, 1], [-4.4, 3.2, 127, 0]]) for (let i = 0; i < 9; i++) { const x = cx + mix(-w + 0.4, w - 0.4, i / 8), z = ZF[j](y0); S.tube(m, [[x, y0 + 0.5, z], [x + Math.sin(i * 2.1) * 0.12, y0 - 0.9, z + 0.05], [x + Math.sin(i * 1.7) * 0.3, y0 - 2.6, z - 0.05]], 0.2, 0.2, () => [0, 0, 1]); }
    return [m];
  }

  // ---------- Uhr am linken Handgelenk (rechts im Bild) ----------
  function watch(l, env, y) {
    const m = S.mesh(l.slot, env.mat(l, 'leather')), k = S.mesh(l.slot, O.METALL), d = S.mesh(l.slot, { fabric: 'rubber', hex: '#F2F0EA', gloss: 0.6, rough: 0.25 }), at = c => F.ARM.at(c, Math.max(y, 88)), dx = (F.ARM.at(1, 92) - F.ARM.at(1, 88)) / 4, dz = (F.ARM.at(2, 92) - F.ARM.at(2, 88)) / 4, low = Math.min(0, y - 88), cx = at(1) + dx * low, cz = at(2) + dz * low, ax = norm([dx, 1, dz]); m.id = k.id = d.id = l.id;
    const g = S.grid(env.q ? 26 : 44, 3, (a, t) => { const w = a * TAU, v = (0.5 - t) * 1.9, r = 0.3, px = (at(3) + r) * Math.cos(w), pz = (at(4) + r) * Math.sin(w); return [cx + px + dx * v, y + v - px * dx - pz * dz, cz + pz + dz * v]; }, true); face(g, (x, y0, z) => [x - cx, 0, z - cz]); S.cloth(m, g, g.P, (t, x, y0, z) => [x + z, y0, 0, 0], { thick: 0.22, flat: true, inside: true });
    const o = norm([0.77, 0, 0.64]), n = norm(o.map((v, i) => v - ax[i] * (o[0] * ax[0] + o[2] * ax[2]))), c = [cx + n[0] * (at(3) + 0.25), y + n[1] * 2.6, cz + n[2] * (at(4) + 0.05)]; S.disc(k, c, n, 1.95, 0.95); S.disc(d, c.map((v, i) => v + n[i] * 0.72), n, 1.6, 0.2);
    return [m, k, d];
  }

  root.Dazu3D = { mannequin, beanie, cap, scarf, watch, SKIN };
})(typeof window !== 'undefined' ? window : globalThis);
