/* Chris OS, Figur in 3D: Formen (Form3D).
   Körper und Schnitte sind Felder (Abstand zur Oberfläche in cm), daraus entstehen Stoffbahnen mit echten Kanten,
   und eine kleine Stoffsimulation legt sie in Falten. Alles rechnet auf dem Gerät, ohne fremde Bibliothek.
   Maße wie in src/figure.js: 185 cm, eine Einheit ist ein Zentimeter. x nach rechts, y nach oben (Boden 0), z zum Betrachter. */
(function (root) {
  'use strict';

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z); // Math.hypot ist für die großen Schleifen zu langsam

  // Wiederholbarer Zufall und weiches Rauschen
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = v => v * v * v * (v * (v * 6 - 15) + 10), u = f(x - xi), v = f(y - yi), w = f(z - zi);
    let r = 0;
    for (let i = 0; i < 8; i++) { const a = i & 1, b = (i >> 1) & 1, c = i >> 2; r += hash3(xi + a, yi + b, zi + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); }
    return r * 2 - 1;
  }

  // Glatte Kurve durch Stützstellen, ohne Überschwinger. rows: [[y, w1, w2 …]], aufsteigend
  function curve(rows, c) {
    const n = rows.length, X = rows.map(r => r[0]), V = rows.map(r => r[c || 1]), d = [], M = [];
    for (let i = 0; i < n - 1; i++) d.push((V[i + 1] - V[i]) / (X[i + 1] - X[i]));
    M[0] = d[0]; M[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) M[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (X[i + 1] - X[i - 1]) / ((2 * X[i + 1] - X[i] - X[i - 1]) / d[i - 1] + (X[i + 1] + X[i] - 2 * X[i - 1]) / d[i]);
    return y => {
      if (y <= X[0]) return V[0]; if (y >= X[n - 1]) return V[n - 1];
      let i = 0; while (y > X[i + 1]) i++;
      const h = X[i + 1] - X[i], t = (y - X[i]) / h, t2 = t * t, t3 = t2 * t;
      return V[i] * (2 * t3 - 3 * t2 + 1) + M[i] * h * (t3 - 2 * t2 + t) + V[i + 1] * (3 * t2 - 2 * t3) + M[i + 1] * h * (t3 - t2);
    };
  }
  // Potenzen als Tabelle: Math.pow bräuchte sonst ein Sechstel der ganzen Rechenzeit. Bis 4 in 4096 Schritten, darüber genau
  const POT = new Map();
  function pot(e, top) {
    const key = e + '|' + top; let f = POT.get(key); if (f) return f; const N = 4096, k = N / top, T = new Float64Array(N + 2); for (let i = 0; i < N + 2; i++) T[i] = Math.pow(i / k, e);
    f = v => { if (v >= top) return Math.pow(v, e); const q = v * k, i = q | 0; return T[i] + (T[i + 1] - T[i]) * (q - i); }; POT.set(key, f); return f;
  }
  // Gestapelte Ellipsen: rows [[y, cx, cz, a, b]]; n > 2 macht die Ecken voller
  function loft(rows, n) {
    n = n || 2; const hoch = pot(n - 1, 4), wurzel = pot(1 / n, 8);
    const st = 0.5, y0 = rows[0][0], y1 = rows[rows.length - 1][0], N = Math.ceil((y1 - y0) / st) + 2, T = new Float32Array(N * 4), C = [1, 2, 3, 4].map(c => curve(rows, c));
    for (let i = 0; i < N; i++) for (let c = 0; c < 4; c++) T[i * 4 + c] = C[c](y0 + i * st);
    const f = (x, y, z) => {
      const yc = y < y0 ? y0 : y > y1 ? y1 : y, q = (yc - y0) / st, i = q | 0, t = q - i, k = i * 4;
      const a = T[k + 2] + (T[k + 6] - T[k + 2]) * t, b = T[k + 3] + (T[k + 7] - T[k + 3]) * t;
      const u = Math.abs(x - T[k] - (T[k + 4] - T[k]) * t) / a, w = Math.abs(z - T[k + 1] - (T[k + 5] - T[k + 1]) * t) / b;
      let d;
      if (n === 2) { const k0 = Math.sqrt(u * u + w * w), k1 = Math.sqrt(u * u / (a * a) + w * w / (b * b)); d = k1 < 1e-5 ? -Math.min(a, b) : k0 * (k0 - 1) / k1; }
      else {
        const pu = hoch(u), pw = hoch(w), p = pu * u + pw * w;
        if (p < 1e-6) d = -Math.min(a, b);
        else { const k0 = p < 0.05 ? Math.pow(p, 1 / n) : wurzel(p), g = k0 / p; d = (k0 - 1) / (g * Math.sqrt(pu * pu / (a * a) + pw * pw / (b * b))); if (d < 0) d = Math.max(d, -Math.min(a, b)); }
      }
      const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
      return dy > 0 ? (d > 0 ? Math.sqrt(d * d + dy * dy) : dy) : d;
    };
    f.at = (c, y) => C[c - 1](y);
    return f;
  }
  const seg = (x, y, z, a, b, ra, rb) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    return len(px - bx * t, py - by * t, pz - bz * t) - ra - (rb - ra) * t;
  };

  // ---------- Körper ----------
  // [Höhe, Mitte x, Mitte z, halbe Breite, halbe Tiefe]
  const TORSO = loft([[84, 0, -0.6, 15.6, 10.2], [89, 0, -0.9, 16.8, 11.6], [94, 0, -1.1, 17.0, 12.1], [100, 0, -0.8, 16.5, 11.5], [107, 0, 0, 15.1, 10.3], [113, 0, 0.3, 14.5, 9.8], [120, 0, 0.4, 15.0, 10.3], [128, 0, 0.2, 16.0, 11.3], [135, 0, 0, 16.9, 12.0], [140, 0, -0.2, 17.4, 11.8], [145, 0, -0.8, 17.6, 10.6], [148.5, 0, -1.4, 16.9, 8.8], [150.8, 0, -1.7, 14.9, 7.4], [152.6, 0, -1.9, 12.2, 6.7], [154.4, 0, -1.9, 9.2, 6.4], [156.2, 0, -1.7, 7.2, 6.2], [158, 0, -1.4, 6.3, 6.1]], 2.3);
  const NECK = loft([[148, 0, -1.8, 6.6, 6.4], [154, 0, -1.7, 6.0, 6.1], [159, 0, -1.1, 5.4, 5.7], [163, 0, -0.5, 5.3, 5.7], [168, 0, 0, 5.4, 6.0]]);
  const HEAD = loft([[160.6, 0, 4.1, 1.5, 1.4], [161.4, 0, 3.8, 2.6, 2.7], [163, 0, 3.2, 3.8, 4.3], [165.5, 0, 2.2, 5.1, 6.2], [169, 0, 1.0, 6.35, 8.1], [173.5, 0, 0.2, 7.3, 9.5], [177.5, 0, -0.2, 7.55, 9.6], [181, 0, -0.4, 6.75, 8.5], [183.6, 0, -0.5, 4.6, 5.8], [185, 0, -0.5, 1.9, 2.4], [185.3, 0, -0.5, 0.7, 0.9]]);
  const HALS = (x, y, z) => smin(smin(NECK(x, y, z), HEAD(x, y, z), 2.4), TORSO(x, y, z), 4);
  const ARMROWS = [[88, 32.0, 5.0, 2.35, 2.95], [92, 31.4, 4.4, 2.5, 3.05], [98, 30.2, 3.5, 2.95, 3.4], [104, 28.9, 2.4, 3.45, 3.9], [110, 27.4, 1.2, 3.8, 4.2], [116, 25.9, 0.2, 3.8, 4.1], [122, 24.7, -0.4, 4.0, 4.4], [130, 23.1, -0.8, 4.4, 5.1], [138, 21.4, -1.0, 4.7, 5.6], [143.2, 20.0, -1.1, 4.7, 5.4], [146.2, 18.9, -1.3, 4.2, 4.9], [148.4, 17.6, -1.5, 3.0, 3.8], [149.5, 16.7, -1.6, 1.6, 2.6]];
  const ARM = loft(ARMROWS);
  const LEGROWS = [[5, 10.2, -1.8, 3.2, 4.0], [12, 10.2, -1.8, 3.4, 4.0], [22, 10.1, -1.6, 4.4, 4.7], [38, 10.1, -1.3, 5.4, 5.9], [47, 10.1, -0.4, 5.1, 5.7], [53, 9.9, 0.3, 4.9, 5.9], [66, 9.8, 0.2, 6.1, 7.2], [79, 9.4, 0, 7.6, 8.8], [86, 9.0, -0.4, 8.1, 9.6], [94, 8.6, -0.8, 8.2, 10.4]];
  const LEG = loft(LEGROWS);
  function body(x, y, z) {
    const ax = Math.abs(x);
    let d = smin(TORSO(x, y, z), NECK(x, y, z), 4);
    if (y > 76) d = smin(d, ARM(ax, y, z), 3); else d = Math.min(d, ARM(ax, y, z));
    return smin(d, LEG(ax, y, z), 2.5);
  }

  // ---------- Netze ----------
  // Oberfläche eines Feldes als Dreiecke (Surface Nets), nur dort gerechnet, wo sie verläuft
  function surface(f, box, h) {
    const [x0, y0, z0, x1, y1, z1] = box, nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, B = 4, R = B * h * 0.87 * 1.45 + h;
    const V = new Float32Array(nx * ny * nz).fill(1e3), id = (i, j, k) => i + nx * (j + ny * k), act = [];
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const c = f(x0 + (i + 1.5) * h, y0 + (j + 1.5) * h, z0 + (k + 1.5) * h), far = Math.abs(c) > R, i1 = Math.min(nx, i + B), j1 = Math.min(ny, j + B), k1 = Math.min(nz, k + B);
      if (!far) act.push(i, j, k);
      for (let kk = k; kk < k1; kk++) for (let jj = j; jj < j1; jj++) for (let ii = i; ii < i1; ii++) V[id(ii, jj, kk)] = far ? (c < 0 ? -1e3 : 1e3) : f(x0 + ii * h, y0 + jj * h, z0 + kk * h);
    }
    const I = new Int32Array(nx * ny * nz).fill(-1), P = [], T = [];
    const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const v = new Float64Array(8);
    const each = fn => { for (let a = 0; a < act.length; a += 3) for (let k = Math.max(0, act[a + 2] - 1); k < Math.min(nz - 1, act[a + 2] + B); k++) for (let j = Math.max(0, act[a + 1] - 1); j < Math.min(ny - 1, act[a + 1] + B); j++) for (let i = Math.max(0, act[a] - 1); i < Math.min(nx - 1, act[a] + B); i++) fn(i, j, k); };
    each((i, j, k) => {
      const at = id(i, j, k); if (I[at] >= 0) return;
      let m = 0; for (let c = 0; c < 8; c++) { v[c] = V[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; }
      if (m === 0 || m === 255) return;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of E) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += mix(a & 1, b & 1, t); sy += mix((a >> 1) & 1, (b >> 1) & 1, t); sz += mix(a >> 2, b >> 2, t); n++; }
      I[at] = P.length / 3; P.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
    });
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const e = (p, q) => (P[p * 3] - P[q * 3]) ** 2 + (P[p * 3 + 1] - P[q * 3 + 1]) ** 2 + (P[p * 3 + 2] - P[q * 3 + 2]) ** 2; const s = e(a, c) <= e(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d]; if (flip) for (let i = 0; i < 6; i += 3) T.push(s[i], s[i + 2], s[i + 1]); else T.push(...s); };
    const seen = new Uint8Array(nx * ny * nz);
    each((i, j, k) => {
      const at = id(i, j, k); if (seen[at]) return; seen[at] = 1;
      const a = V[at] < 0;
      if (j > 0 && k > 0 && (V[id(i + 1, j, k)] < 0) !== a) quad(I[id(i, j - 1, k - 1)], I[id(i, j, k - 1)], I[at], I[id(i, j - 1, k)], !a);
      if (i > 0 && k > 0 && (V[id(i, j + 1, k)] < 0) !== a) quad(I[id(i - 1, j, k - 1)], I[id(i - 1, j, k)], I[at], I[id(i, j, k - 1)], !a);
      if (i > 0 && j > 0 && (V[id(i, j, k + 1)] < 0) !== a) quad(I[id(i - 1, j - 1, k)], I[id(i, j - 1, k)], I[at], I[id(i - 1, j, k)], !a);
    });
    return { P: Float64Array.from(P), T: Uint32Array.from(T), h };
  }
  function grad(f, x, y, z, o) { const e = 0.08, a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = len(a, b, c) || 1; o[0] = a / l; o[1] = b / l; o[2] = c / l; o[3] = l / (2 * e); return o; }
  // Kanten und Nachbarn eines Netzes; bleibt am Netz gemerkt, solange sich die Dreiecke nicht ändern
  function nbrs(m) {
    if (m.nb && m.nb.T === m.T) return m.nb;
    const n = m.P.length / 3, T = m.T, cap = 1 << Math.ceil(Math.log2(T.length * 1.4 + 16)), KA = new Int32Array(cap).fill(-1), KB = new Int32Array(cap), KE = new Int32Array(cap), max = T.length, EA = new Uint32Array(max * 2), OP = new Int32Array(max * 2).fill(-1); let q = 0;
    for (let i = 0; i < T.length; i += 3) for (let c = 0; c < 3; c++) {
      let a = T[i + c], b = T[i + (c + 1) % 3]; if (a > b) { const t = a; a = b; b = t; } let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & (cap - 1);
      while (KA[h] >= 0 && (KA[h] !== a || KB[h] !== b)) h = (h + 1) & (cap - 1); const o = T[i + (c + 2) % 3];
      if (KA[h] < 0) { KA[h] = a; KB[h] = b; KE[h] = q; EA[q * 2] = a; EA[q * 2 + 1] = b; OP[q * 2] = o; q++; } else OP[KE[h] * 2 + 1] = o;
    }
    const edges = EA.slice(0, q * 2), opp = OP.slice(0, q * 2), deg = new Uint32Array(n + 1), A = new Uint32Array(q * 2), rim = new Uint8Array(n);
    for (let e = 0; e < q; e++) { const a = edges[e * 2], b = edges[e * 2 + 1]; if (opp[e * 2 + 1] < 0) rim[a] = rim[b] = 1; deg[a + 1]++; deg[b + 1]++; }
    for (let i = 0; i < n; i++) deg[i + 1] += deg[i];
    const at = deg.slice(); for (let i = 0; i < edges.length; i += 2) { const a = edges[i], b = edges[i + 1]; A[at[a]++] = b; A[at[b]++] = a; }
    return (m.nb = { T, deg, A, edges, opp, rim });
  }
  // Dreiecke gleichmäßiger verteilen und auf die Fläche setzen; g ist dasselbe Feld als Gitter (bake) und viel schneller, zum Schluss zählt f
  function relax(m, f, it, g) {
    const { deg, A, rim } = nbrs(m), P = m.P, n = P.length / 3, Q = new Float64Array(P.length), w = [0, 0, 0, 0];
    for (let s = 0; s < it; s++) {
      const quick = g && s < it - 2;
      for (let i = 0; i < n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let a = 0, b = 0, c = 0, k = deg[i + 1] - deg[i];
        if (rim[i] || !k) { Q[i * 3] = x; Q[i * 3 + 1] = y; Q[i * 3 + 2] = z; continue; }
        for (let j = deg[i]; j < deg[i + 1]; j++) { const q = A[j] * 3; a += P[q]; b += P[q + 1]; c += P[q + 2]; }
        a = (a / k - x) * 0.6; b = (b / k - y) * 0.6; c = (c / k - z) * 0.6; let l, d0 = 0;
        if (quick) { const G = g(x, y, z); l = len(G[1], G[2], G[3]) || 1; w[0] = G[1] / l; w[1] = G[2] / l; w[2] = G[3] / l; w[3] = l; d0 = G[0]; } else grad(f, x, y, z, w);
        const d = a * w[0] + b * w[1] + c * w[2], X = x + a - d * w[0], Y = y + b - d * w[1], Z = z + c - d * w[2], v = (quick ? d0 : f(X, Y, Z)) / Math.max(0.5, w[3]);
        Q[i * 3] = X - v * w[0]; Q[i * 3 + 1] = Y - v * w[1]; Q[i * 3 + 2] = Z - v * w[2];
      }
      P.set(Q);
    }
    return m;
  }
  // Entlang t = 0 schneiden. keep: nur t > 0 behalten, sonst beide Seiten behalten (Naht). f hält neue Punkte auf der Fläche
  function cut(m, t, f, keep) {
    const P = Array.from(m.P), n = m.P.length / 3, W = new Float64Array(n), g = [0, 0, 0, 0], n0 = [0, 0, 0, 0], s = m.h * 0.34;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let w = t(x, y, z); grad(t, x, y, z, g); const v = w / Math.max(0.2, g[3]);
      if (Math.abs(v) < s) {
        grad(f, x, y, z, n0); const d = g[0] * n0[0] + g[1] * n0[1] + g[2] * n0[2]; let a = g[0] - d * n0[0], b = g[1] - d * n0[1], c = g[2] - d * n0[2]; const l = a * a + b * b + c * c;
        if (l > 0.12) { P[i * 3] = x - v * a / l; P[i * 3 + 1] = y - v * b / l; P[i * 3 + 2] = z - v * c / l; w = 0; }
      }
      W[i] = w;
    }
    const T = [], tag = m.tag ? [] : null, S = [], E = new Map();
    const mid = (a, b) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let q = E.get(k); if (q == null) { const r = W[a] / (W[a] - W[b]); q = P.length / 3; P.push(mix(P[a * 3], P[b * 3], r), mix(P[a * 3 + 1], P[b * 3 + 1], r), mix(P[a * 3 + 2], P[b * 3 + 2], r)); E.set(k, q); } return q; };
    const put = (a, b, c, side, i) => { if (keep && !side) return; T.push(a, b, c); S.push(side); if (tag) tag.push(m.tag[i]); };
    for (let i = 0; i < m.T.length; i += 3) {
      const v = [m.T[i], m.T[i + 1], m.T[i + 2]], p = v.filter(q => W[q] > 0).length, q = v.filter(k => W[k] < 0).length;
      if (!q && p) { put(v[0], v[1], v[2], 1, i / 3); continue; }
      if (!p) { put(v[0], v[1], v[2], q ? 0 : 1, i / 3); continue; }
      const z = v.findIndex(k => W[k] === 0);
      if (z >= 0) { const a = v[z], b = v[(z + 1) % 3], c = v[(z + 2) % 3], e = mid(b, c); put(a, b, e, W[b] > 0 ? 1 : 0, i / 3); put(a, e, c, W[c] > 0 ? 1 : 0, i / 3); continue; }
      const o = v.findIndex(k => (W[k] > 0) === (p === 1)), a = v[o], b = v[(o + 1) % 3], c = v[(o + 2) % 3], e = mid(a, b), d = mid(a, c), sa = W[a] > 0 ? 1 : 0;
      put(a, e, d, sa, i / 3); put(e, b, c, 1 - sa, i / 3); put(e, c, d, 1 - sa, i / 3);
    }
    const r = compact({ P: Float64Array.from(P), T: Uint32Array.from(T), h: m.h, tag: tag ? Uint8Array.from(tag) : null }); r.side = Uint8Array.from(S); return r;
  }
  function compact(m) {
    m.nb = null;
    const n = m.P.length / 3, M = new Int32Array(n).fill(-1), P = [], T = new Uint32Array(m.T.length); let q = 0;
    for (let i = 0; i < m.T.length; i++) { const v = m.T[i]; if (M[v] < 0) { M[v] = q++; P.push(m.P[v * 3], m.P[v * 3 + 1], m.P[v * 3 + 2]); } T[i] = M[v]; }
    return Object.assign({}, m, { P: Float64Array.from(P), T });
  }
  // Nur den größten zusammenhängenden Teil behalten
  function largest(m) {
    const n = m.P.length / 3, U = new Int32Array(n).map((_, i) => i), find = a => { while (U[a] !== a) a = U[a] = U[U[a]]; return a; };
    for (let i = 0; i < m.T.length; i += 3) { U[find(m.T[i])] = find(m.T[i + 1]); U[find(m.T[i + 1])] = find(m.T[i + 2]); }
    const C = new Map(); for (let i = 0; i < m.T.length; i += 3) { const r = find(m.T[i]); C.set(r, (C.get(r) || 0) + 1); }
    const best = [...C].sort((a, b) => b[1] - a[1])[0][0], T = [], tag = []; for (let i = 0; i < m.T.length; i += 3) if (find(m.T[i]) === best) { T.push(m.T[i], m.T[i + 1], m.T[i + 2]); if (m.tag) tag.push(m.tag[i / 3]); }
    return compact(Object.assign({}, m, { T: Uint32Array.from(T), tag: m.tag ? Uint8Array.from(tag) : null }));
  }

  // ---------- Stoffsimulation ----------
  // Feld als Gitter, damit jede Abfrage billig ist
  function bake(f, box, h) {
    const [x0, y0, z0, x1, y1, z1] = box, nx = Math.ceil((x1 - x0) / h) + 2, ny = Math.ceil((y1 - y0) / h) + 2, nz = Math.ceil((z1 - z0) / h) + 2, V = new Float32Array(nx * ny * nz);
    for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[q++] = f(x0 + i * h, y0 + j * h, z0 + k * h);
    const o = new Float64Array(4);
    return (x, y, z) => {
      let a = clamp((x - x0) / h, 0, nx - 1.001), b = clamp((y - y0) / h, 0, ny - 1.001), c = clamp((z - z0) / h, 0, nz - 1.001); const i = a | 0, j = b | 0, k = c | 0; a -= i; b -= j; c -= k;
      const q = i + nx * (j + ny * k), r = q + nx, s = q + nx * ny, t = s + nx, A = V[q], B = V[q + 1], C = V[r], D = V[r + 1], E = V[s], F = V[s + 1], G = V[t], H = V[t + 1];
      const ab = A + (B - A) * a, cd = C + (D - C) * a, ef = E + (F - E) * a, gh = G + (H - G) * a, m = ab + (cd - ab) * b, n = ef + (gh - ef) * b;
      o[0] = m + (n - m) * c; o[3] = (n - m) / h; o[2] = ((cd - ab) * (1 - c) + (gh - ef) * c) / h;
      o[1] = (((B - A) * (1 - b) + (D - C) * b) * (1 - c) + ((F - E) * (1 - b) + (H - G) * b) * c) / h; return o;
    };
  }
  /* o: inner [Feld, Abstand], outer [Feld, Abstand], ease(x, y, z, dx, dy, dz) → Längenzugabe je Kante, steps, bend (0 … 1),
     grav, floor (Boden), hold(x, y, z) → 0 … 1 (wie fest ein Punkt bleibt), jitter in cm */
  function drape(m, o) {
    const P = m.P, n = P.length / 3, { edges, opp } = nbrs(m), ne = edges.length / 2, L = new Float64Array(ne), Lb = new Float64Array(ne), X = new Float64Array(P), r = rng(o.seed || 7);
    const R0 = Float64Array.from(P), H = o.hold ? new Float64Array(n) : null; if (H) for (let i = 0; i < n; i++) H[i] = o.hold(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (let e = 0; e < ne; e++) {
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = len(dx, dy, dz) || 1e-6;
      L[e] = l * o.ease((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, (P[a + 2] + P[b + 2]) / 2, dx / l, dy / l, dz / l);
      const c = opp[e * 2] * 3, d = opp[e * 2 + 1] * 3; if (d >= 0) { const ex = P[d] - P[c], ey = P[d + 1] - P[c + 1], ez = P[d + 2] - P[c + 2], k = len(ex, ey, ez) || 1e-6; Lb[e] = k * o.ease((P[c] + P[d]) / 2, (P[c + 1] + P[d + 1]) / 2, (P[c + 2] + P[d + 2]) / 2, ex / k, ey / k, ez / k); }
    }
    const g = [0, 0, 0, 0]; if (o.jitter) for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], q = o.jitter * (noise3(x * 0.16 + 3, y * 0.16, z * 0.16 + 9) + (r() - 0.5) * 0.3); grad(o.field, x, y, z, g); for (let c = 0; c < 3; c++) { P[i * 3 + c] += g[c] * q; X[i * 3 + c] = P[i * 3 + c]; } }
    const steps = o.steps || 200, bend = o.bend == null ? 0.25 : o.bend, grav = (o.grav == null ? 1 : o.grav) * 0.0032, order = new Uint32Array(ne).map((_, i) => i), stiff = Math.min(0.48, bend * 1.1);
    for (let i = ne - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    // Kanten und gegenüberliegende Punkte liegen in der gemischten Reihenfolge im Speicher, Zeiger schon mal drei
    const ea = new Uint32Array(ne), eb = new Uint32Array(ne), el = new Float64Array(ne), ba = new Uint32Array(ne), bb = new Uint32Array(ne), bl = new Float64Array(ne); let nb = 0;
    for (let u = 0; u < ne; u++) { const e = order[u]; ea[u] = edges[e * 2] * 3; eb[u] = edges[e * 2 + 1] * 3; el[u] = L[e]; if (opp[e * 2 + 1] >= 0) { ba[nb] = opp[e * 2] * 3; bb[nb] = opp[e * 2 + 1] * 3; bl[nb++] = Lb[e]; } }
    for (let s = 0; s < steps; s++) {
      const cool = s > steps * 0.8 ? 0.8 : 0.97;
      for (let i = 0; i < n; i++) { const q = i * 3; for (let c = 0; c < 3; c++) { const p = P[q + c], v = (p - X[q + c]) * cool; X[q + c] = p; P[q + c] = p + v; } P[q + 1] -= grav; }
      for (let it = 0; it < 3; it++) {
        const w = it & 1 ? -1 : 1; // hin und zurück
        for (let v = 0, u = w > 0 ? 0 : ne - 1; v < ne; v++, u += w) {
          const a = ea[u], b = eb[u], L0 = el[u]; let dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2]; const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (l - L0) / l * (l > L0 ? 0.48 : 0.3); dx *= k; dy *= k; dz *= k;
          P[a] += dx; P[a + 1] += dy; P[a + 2] += dz; P[b] -= dx; P[b + 1] -= dy; P[b + 2] -= dz;
        }
        if (it === 1) for (let u = 0; u < nb; u++) {
          const c = ba[u], D = bb[u]; let dx = P[D] - P[c], dy = P[D + 1] - P[c + 1], dz = P[D + 2] - P[c + 2]; const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (l - bl[u]) / l * stiff; dx *= k; dy *= k; dz *= k;
          P[c] += dx; P[c + 1] += dy; P[c + 2] += dz; P[D] -= dx; P[D + 1] -= dy; P[D + 2] -= dz;
        }
      }
      for (let i = 0; i < n; i++) {
        const q = i * 3; let w = o.inner[0](P[q], P[q + 1], P[q + 2]);
        if (w[0] < o.inner[1]) { const d = o.inner[1] - w[0], l = len(w[1], w[2], w[3]) || 1; P[q] += w[1] / l * d; P[q + 1] += w[2] / l * d; P[q + 2] += w[3] / l * d; const fr = 0.6; for (let c = 0; c < 3; c++) X[q + c] += (P[q + c] - X[q + c]) * fr; }
        if (o.outer) { w = o.outer[0](P[q], P[q + 1], P[q + 2]); if (w[0] > o.outer[1]) { const d = (o.outer[1] - w[0]) * 0.5, l = len(w[1], w[2], w[3]) || 1; P[q] += w[1] / l * d; P[q + 1] += w[2] / l * d; P[q + 2] += w[3] / l * d; } }
        if (H && H[i]) for (let c = 0; c < 3; c++) { const d = (R0[q + c] - P[q + c]) * H[i]; P[q + c] += d; X[q + c] += d; }
        if (o.floor != null && P[q + 1] < o.floor) P[q + 1] = o.floor;
      }
    }
    return m;
  }
  /* Falten vorzeichnen: jede ist eine Linie im Stoff [u0, v0, u1, v1, Breite, Höhe]; at(x, y, z) → [u, v, Umfang] oder null */
  function crease(m, f, at, list) {
    const P = m.P, g = [0, 0, 0, 0];
    for (let i = 0; i < P.length; i += 3) {
      const w = at(P[i], P[i + 1], P[i + 2]); if (!w) continue; let d = 0;
      for (const c of list) {
        let du = w[0] - c[0]; const U = w[2]; if (U) du -= Math.round(du / U) * U; const ex = c[2] - c[0], ey = c[3] - c[1], t = (du * ex + (w[1] - c[1]) * ey) / (ex * ex + ey * ey), q = clamp(t, 0, 1), r = Math.hypot(du - ex * q, w[1] - c[1] - ey * q) / c[4]; if (r > 4.5) continue;
        const k = sstep(-0.15, 0.3, t) * sstep(1.15, 0.6, t); d += c[5] * k * (Math.exp(-r * r) - 0.42 * Math.exp(-r * r / 5));
      }
      if (!d) continue; grad(f, P[i], P[i + 1], P[i + 2], g); for (let c = 0; c < 3; c++) P[i + c] += g[c] * d;
    }
    return m;
  }
  /* Lagen darüber drücken den Stoff nach innen: den Pullover unter dem Jackenbund, Hosenfalten unter dem Hemdsaum.
     L: [{ body, saum(x, z) unterste Höhe, eng: bis hier sitzt ein Bund }], frei(x, y, z): diese Punkte bleiben (Ärmel) */
  function press(m, L, frei) {
    const P = m.P, g = [0, 0, 0, 0]; if (!L || !L.length) return m;
    for (let i = 0; i < P.length; i += 3) {
      if (P[i + 1] > 142 || (frei && frei(P[i], P[i + 1], P[i + 2]))) continue;
      for (const o of L) for (let k = 0; k < 2; k++) {
        const x = P[i], y = P[i + 1], z = P[i + 2], u = o.saum(x, z), w = sstep(u - 1.6, u + 0.2, y) * sstep(142, 136, y), d = w ? o.body(x, y, z) + (y < o.eng ? 0.5 : 0.3) : 0; if (d <= 0) break;
        grad(o.body, x, y, z, g); P[i] -= g[0] * d * w; P[i + 1] -= g[1] * d * w; P[i + 2] -= g[2] * d * w;
      }
    }
    return m;
  }
  // Feines Zittern glätten, ohne die Falten zu verlieren
  function fair(m, it, k) {
    const { deg, A, rim, edges, opp } = nbrs(m), P = m.P, n = P.length / 3, Q = new Float64Array(P.length), rn = new Map();
    for (let e = 0; e < edges.length / 2; e++) if (opp[e * 2 + 1] < 0) { const a = edges[e * 2], b = edges[e * 2 + 1]; (rn.get(a) || rn.set(a, []).get(a)).push(b); (rn.get(b) || rn.set(b, []).get(b)).push(a); }
    for (let s = 0; s < it * 2; s++) {
      const w = s & 1 ? -(k || 0.5) * 1.04 : (k || 0.5);
      for (let i = 0; i < n; i++) {
        let a = 0, b = 0, c = 0, l = 0; const N = rim[i] ? rn.get(i) : null;
        if (N) { if (N.length === 2) for (const q of N) { a += P[q * 3]; b += P[q * 3 + 1]; c += P[q * 3 + 2]; l++; } } else for (let j = deg[i]; j < deg[i + 1]; j++) { const q = A[j] * 3; a += P[q]; b += P[q + 1]; c += P[q + 2]; l++; }
        const q = i * 3; if (!l) { Q[q] = P[q]; Q[q + 1] = P[q + 1]; Q[q + 2] = P[q + 2]; continue; }
        Q[q] = P[q] + (a / l - P[q]) * w; Q[q + 1] = P[q + 1] + (b / l - P[q + 1]) * w; Q[q + 2] = P[q + 2] + (c / l - P[q + 2]) * w;
      }
      P.set(Q);
    }
    return m;
  }
  function normals(m) {
    const P = m.P, N = new Float64Array(P.length), T = m.T;
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return N;
  }

  root.Form3D = { clamp, mix, sstep, smin, smax, rng, noise3, curve, loft, seg, body, TORSO, NECK, HEAD, HALS, ARM, LEG, ARMROWS, LEGROWS, surface, grad, nbrs, relax, cut, compact, largest, bake, drape, crease, press, fair, normals };
})(typeof window !== 'undefined' ? window : globalThis);
