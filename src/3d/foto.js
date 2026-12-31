/* Chris OS, Figur in 3D: Fotos und Muster (Foto3D). Bemalt den Stoff eines Teils, Punkt für Punkt in Zentimetern im Stoff.
   Mit Foto (Freisteller, 800 × 1600 Punkte, deckungsgleich mit der flachen Figur, 8 Punkte je cm): Vorderteil, Ärmel und Hosenbeine
   zeigen das Foto. Rücken, Seiten und Kragen entstehen aus dem Stoff im Foto, bei Karo und Streifen mit demselben Rapport.
   Ohne Foto: Karo, Streifen, Punkte oder Rippe aus den Farben des Kleiderschranks. Alles rechnet auf dem Gerät. */
(function (root) {
  'use strict';
  const F = root.Form3D, { clamp, mix, sstep } = F;
  const W = 800, H = 1600, K = 8, NR = 800, QW = 200, QH = 400; // Zeilen zu 0,25 cm, Viertelbild für Licht und Deckung
  const tab = (t, y) => { if (y <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (y <= t[i][0]) return mix(t[i - 1][1], t[i][1], (y - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
  // Erwartete Kanten der flachen Figur, Abstand zur Mitte in cm (Höhe von oben)
  const SIDE = [[43, 18.2], [58, 18.1], [72, 17.7], [81, 17.3], [90, 17.4], [100, 17.8], [116, 18.3], [140, 18.8]], HOLE = [[43.6, 21], [46, 19.8], [48.6, 18.7], [54.5, 17.5], [60, 17.4]];
  const ARMI = [[56, 17.3], [65, 17.2], [72.5, 18.1], [80.5, 19.4], [88.5, 21.2], [97, 23.4], [104.4, 25], [112, 25.6]], LEGI = [[108, 0], [113, 1.4], [121, 2.6], [141, 4.2], [156, 3.9], [172, 4.6], [190, 5]], TOPL = [[0, 38], [6.6, 38], [13, 40.6], [20.8, 43.8], [25, 48]];

  // Weichzeichnen: drei Durchgänge Kastenfilter, am Rand mit dem Randwert fortgesetzt
  function blur(A, w, h, r) {
    const B = new Float32Array(A.length), n = 2 * r + 1;
    for (let k = 0; k < 3; k++) {
      for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let i = -r; i <= r; i++) s += A[o + clamp(i, 0, w - 1)]; for (let x = 0; x < w; x++) { B[o + x] = s / n; s += A[o + Math.min(x + r + 1, w - 1)] - A[o + Math.max(x - r, 0)]; } }
      for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += B[x + clamp(i, 0, h - 1) * w]; for (let y = 0; y < h; y++) { A[x + y * w] = s / n; s += B[x + Math.min(y + r + 1, h - 1) * w] - B[x + Math.max(y - r, 0) * w]; } }
    }
    return A;
  }

  // Lücken füllen, Ausreißer entfernen, glätten
  function tidy(T, a, b) {
    let p = -1; for (let i = a; i < b; i++) if (T[i] === T[i]) { if (p < 0) for (let j = a; j < i; j++) T[j] = T[i]; else for (let j = p + 1; j < i; j++) T[j] = mix(T[p], T[i], (j - p) / (i - p)); p = i; }
    if (p < 0) return false; for (let j = p + 1; j < b; j++) T[j] = T[p];
    const M = T.slice(), v = []; for (let i = a; i < b; i++) { v.length = 0; for (let j = -5; j <= 5; j++) v.push(M[clamp(i + j, a, b - 1)]); v.sort((x, y) => x - y); T[i] = v[5]; }
    for (let k = 0; k < 2; k++) { M.set(T); for (let i = a; i < b; i++) { let s = 0; for (let j = -3; j <= 3; j++) s += M[clamp(i + j, a, b - 1)]; T[i] = s / 7; } }
    return true;
  }
  // Kanten laufen ruhig: höchstens k cm je cm Höhe zur Seite, damit das Muster nirgends springt
  function calm(T, a, b, k) { const U = T.slice(), D = T.slice(), d = k / 4; for (let i = a + 1; i < b; i++) U[i] = clamp(U[i], U[i - 1] - d, U[i - 1] + d); for (let i = b - 2; i >= a; i--) D[i] = clamp(D[i], D[i + 1] - d, D[i + 1] + d); for (let i = a; i < b; i++) T[i] = (U[i] + D[i]) / 2; }
  const at = (T, y) => { const q = clamp(y * 4 - 0.5, 0, NR - 1.001), i = q | 0; return T[i] + (T[i + 1] - T[i]) * (q - i); };

  /* Freisteller lesen: D sind die Punkte (RGBA), kind lang, kurz, hose oder shorts. Ergebnis: Kanten je Seite und Zeile, Halsausschnitt,
     Saum, Ärmelende und ob das Teil offen liegt */
  function read(D, kind) {
    const top = kind === 'lang' || kind === 'kurz', mk = () => new Float32Array(NR).fill(NaN), E = [], runs = [];
    const opaque = (x, y) => x >= 0 && x < W && y >= 0 && y < H && D[(y * W + x) * 4 + 3] > 110;
    for (const s of [1, -1]) {
      const e = { s, out: mk(), side: mk(), arm: mk(), front: mk(), end: 0 }; E.push(e);
      for (let r = 0; r < NR; r++) {
        const y = (r + 0.5) / 4, py = r * 2 + 1; runs.length = 0; let a = -1;
        for (let i = 0; i <= 390; i++) { const v = i < 390 && opaque(s > 0 ? 400 + i : 399 - i, py); if (v && a < 0) { if (runs.length && i - runs[runs.length - 1][1] < 4) a = runs.pop()[0]; else a = i; } else if (!v && a >= 0) { if (i - a > 5) runs.push([a, i]); a = -1; } }
        if (!runs.length) continue; const out = runs[runs.length - 1][1] / K;
        e.front[r] = runs[0][0] / K;
        if (!top) { e.out[r] = out; e.side[r] = runs[0][0] / K; continue; }
        if (y < 56) { e.out[r] = out; e.side[r] = e.arm[r] = Math.min(tab(HOLE, y), out - 0.6); continue; }
        const te = tab(SIDE, y), ai = tab(ARMI, y); let g = null;
        for (let j = 0; j < runs.length - 1; j++) { const m = (runs[j][1] + runs[j + 1][0]) / 2 / K; if (m > te - 5 && m < Math.max(te, ai) + 5 && (!g || runs[j + 1][0] - runs[j][1] > g[1] - g[0])) g = [runs[j][1], runs[j + 1][0]]; }
        if (g) { e.side[r] = g[0] / K; e.arm[r] = g[1] / K; e.out[r] = out; e.end = y; }
        else if (out > te + 3.4 && y < 112) { e.side[r] = e.arm[r] = clamp((te + ai) / 2, 14, out - 3); e.out[r] = out; e.end = y; }
        else e.side[r] = out;
      }
    }
    // Das schräge Ärmelende gehört nicht zur Außenkante
    if (top) for (const e of E) { const r1 = Math.round(e.end * 4); let m = 0, r = Math.max(0, r1 - 20); for (; r <= r1; r++) { if (e.out[r] < m - 0.45) break; if (e.out[r] > m) m = e.out[r]; } for (let i = r; i < NR; i++) e.out[i] = NaN; if (e.end) e.end = (r + r1) / 8; }
    const first = r0 => { for (let r = r0; r < NR; r++) if (opaque(400 + 4, r * 2 + 1) || opaque(400 - 4, r * 2 + 1)) return (r + 0.5) / 4; return 0; };
    let last = 0; for (let r = NR - 1; r > 0 && !last; r--) for (const x of [-44, -28, 28, 44]) if (opaque(400 + x, r * 2 + 1)) { last = (r + 1) / 4; break; }
    let sideEnd = last; if (top) { const c = E.map(e => { const x = Math.round(0.86 * tab(SIDE, last - 6) * K); for (let r = Math.round(last * 4) + 8; r > 200; r--) if (opaque(400 + e.s * x, Math.min(H - 1, r * 2 + 1))) return (r + 1) / 4; return last; }); sideEnd = (c[0] + c[1]) / 2; }
    // Liegt das Teil offen? Dann ist die Mitte über weite Strecken leer
    let gap = 0, rows = 0; for (let r = 210; r < Math.min(NR, last * 4 - 8); r++) { rows++; if (E[0].front[r] > 0.7 && E[1].front[r] > 0.7) gap++; }
    const out = { D, kind, top, E, neck: top ? first(120) : 0, hem: last, side: sideEnd, open: top && gap > rows * 0.6, end: top ? Math.min(E[0].end || 0, E[1].end || 0) || 0 : last };
    for (const e of E) { const n = top ? Math.max(40, Math.round(last * 4)) : NR; tidy(e.out, 120, NR); tidy(e.side, 120, n); for (let r = n; r < NR; r++) e.side[r] = e.side[n - 1]; if (!tidy(e.arm, 120, NR)) e.arm.fill(20); if (!tidy(e.front, 120, NR)) e.front.fill(0); if (top) { calm(e.side, 210, NR, 0.16); calm(e.arm, 210, NR, 0.26); calm(e.out, 210, NR, 0.3); } else { calm(e.side, 460, NR, 0.3); calm(e.out, 360, NR, 0.3); } }
    // Obere Kante je Spalte (Schulterlinie)
    out.topY = E.map(e => { const T = new Float32Array(26); for (let i = 0; i < 26; i++) { const w = tab(TOPL, i); let y = w; for (let r = 130; r < 230; r++) if (opaque(400 + e.s * i * K, r * 2 + 1)) { y = (r + 0.5) / 4; break; } T[i] = clamp(y, w - 2.4, w + 2.4); } const d = [10, 11, 12, 13, 14].reduce((a, i) => a + T[i] - tab(TOPL, i), 0) / 5; for (let i = 0; i < 10; i++) T[i] = tab(TOPL, i) + d; const Q = T.slice(); for (let i = 1; i < 25; i++) T[i] = (Q[i - 1] + 2 * Q[i] + Q[i + 1]) / 4; return T; });
    return out;
  }

  // Licht und Schatten im Foto: Viertelbild mit weicher Helligkeit, daraus ein Ausgleich je Punkt; dazu Deckung mit etwas Abstand zum Rand
  function light(P) {
    const D = P.D, n = QW * QH, C = [0, 1, 2].map(() => new Float32Array(n)), M = new Float32Array(n), V = new Float32Array(n);
    for (let y = 0; y < QH; y++) for (let x = 0; x < QW; x++) { let a = 0, r = 0, g = 0, b = 0, v = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const p = ((y * 4 + j) * W + x * 4 + i) * 4, q = D[p + 3]; v += q; if (q > 200) { a++; r += D[p]; g += D[p + 1]; b += D[p + 2]; } } const o = y * QW + x; V[o] = v / 4080; if (a > 8) { M[o] = 1; C[0][o] = r / a; C[1][o] = g / a; C[2][o] = b / a; } }
    const raw = C.map(c => c.slice()), L = new Float32Array(n), mean = [0, 0, 0]; let m = 0; for (let i = 0; i < n; i++) if (M[i]) { m++; for (let c = 0; c < 3; c++) mean[c] += C[c][i]; L[i] = 0.3 * C[0][i] + 0.59 * C[1][i] + 0.11 * C[2][i]; }
    for (let c = 0; c < 3; c++) mean[c] /= m || 1; const ml = 0.3 * mean[0] + 0.59 * mean[1] + 0.11 * mean[2] || 1, wide = M.slice(); blur(wide, QW, QH, 6); C.forEach(c => blur(c, QW, QH, 6)); const G = new Float32Array(n);
    // Ändert sich nur die Helligkeit, war es Licht; ändert sich auch der Farbton, war es der Stoff
    for (let i = 0; i < n; i++) { G[i] = 1; if (wide[i] < 0.02) continue; const c = [0, 1, 2].map(k => C[k][i] / wide[i]), l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] || 1; let d = 0; for (let k = 0; k < 3; k++) d += Math.abs(c[k] / l - mean[k] / ml); G[i] = Math.pow(clamp(ml / l, 0.6, 1.7), Math.exp(-Math.pow(d / 0.16, 2))); }
    blur(V, QW, QH, 1); P.V = V; P.G = G; P.mean = mean; P.raw = raw; P.M = M;
  }
  // Mittlere Farbe eines Ausschnitts (cm), Ausreißer zählen wenig
  function tint(P, x0, y0, x1, y1) {
    const v = [[], [], []]; for (let y = Math.round(y0 * 2); y < y1 * 2; y++) for (let x = Math.round((x0 + 50) * 2); x < (x1 + 50) * 2; x++) { const i = y * QW + x; if (P.M[i] && P.V[i] > 0.45) for (let c = 0; c < 3; c++) v[c].push(P.raw[c][i]); }
    if (v[0].length < 6) return null; return v.map(a => { a.sort((x, y) => x - y); return a[a.length >> 1]; });
  }
  const hexOf = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

  /* Wie der Stoff aussieht, wenn man ihn weiterlaufen lässt: sucht im fertigen Vorderteil den Rapport und die ruhigste Stelle.
     C: Farbkarte (RGBA, A = Foto), sh: { MW, PX, PY, v0 }, box: [u0, v0, u1, v1] in cm. Ergebnis: tile { D, w, h, u, v, W, H } */
  function weave(C, sh, box) {
    const st = 2, X0 = Math.round(sh.X(box[0])), Y0 = Math.max(0, Math.round((box[1] - sh.v0) * sh.PY)), w = Math.floor((sh.X(box[2]) - X0) / st), h = Math.floor(((box[3] - box[1]) * sh.PY) / st), n = w * h, I = new Float32Array(n * 3), M = new Uint8Array(n), cu = st / sh.PX, cv = st / sh.PY;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; let a = 255; for (let j = 0; j < st; j++) for (let i = 0; i < st; i++) { const p = ((Y0 + y * st + j) * sh.MW + X0 + x * st + i) * 4; a = Math.min(a, C[p + 3]); for (let c = 0; c < 3; c++) I[o * 3 + c] += C[p + c] / (st * st); } M[o] = a > 250 ? 1 : 0; }
    const med = [0, 1, 2].map(c => { const v = []; for (let i = 0; i < n; i += 3) if (M[i]) v.push(I[i * 3 + c]); v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 128; }); let vr = 0, k = 0; const mu = [0, 0, 0];
    for (let i = 0; i < n; i++) if (M[i]) { k++; for (let c = 0; c < 3; c++) mu[c] += I[i * 3 + c]; } if (k < 400) return null; for (let c = 0; c < 3; c++) mu[c] /= k; for (let i = 0; i < n; i++) if (M[i]) for (let c = 0; c < 3; c++) vr += (I[i * 3 + c] - mu[c]) ** 2; vr /= k;
    const corr = (dx, dy) => { let s = 0, m = 0; for (let y = 0; y < h - dy; y += 2) for (let x = 0; x < w - dx; x++) { const p = y * w + x, q = p + dy * w + dx; if (M[p] && M[q]) { m++; for (let c = 0; c < 3; c++) s += (I[p * 3 + c] - mu[c]) * (I[q * 3 + c] - mu[c]); } } return m > 200 ? s / m / vr : -1; };
    // Erste deutliche Spitze nach dem ersten Tal; am Vielfachen genauer nachmessen
    const period = (max, f) => {
      const c = []; for (let d = 0; d <= max; d++) c.push(f(d)); let i = 1; while (i < max && c[i + 1] <= c[i]) i++; const low = c[i]; if (1 - low < 0.18) return { p: 0, even: true }; let b = -1;
      for (i++; i < max; i++) if (c[i] >= c[i - 1] && c[i] >= c[i + 1] && (b < 0 || c[i] - low > (c[b] - low) * 1.25)) b = i; if (b < 0 || c[b] < 0.5 || (c[b] - low) / (1 - low) < 0.42) return { p: 0, even: false }; // Falten täuschen höchstens 0,4 vor, echte Muster liegen über 0,6
      const fine = q => { const a = c[q - 1], m = c[q], e = c[q + 1], d = a - 2 * m + e; return q + (d < 0 ? clamp(0.5 * (a - e) / d, -0.5, 0.5) : 0); }; let p = fine(b);
      for (let m = 2; p * m < max - 1; m++) { let q = Math.round(p * m); if (c[q - 1] > c[q]) q--; else if (c[q + 1] > c[q]) q++; if (q > 0 && q < max && c[q] >= c[q - 1] && c[q] >= c[q + 1]) p = fine(q) / m; else break; } return { p, even: false };
    };
    const spread = Math.sqrt(vr / 3), px = spread > 5 ? period(Math.min(w - 6, Math.round(14 / cu)), d => corr(d, 0)) : { p: 0, even: true }, py = spread > 5 ? period(Math.min(h - 6, Math.round(16 / cv)), d => corr(0, d)) : { p: 0, even: true };
    const TW = px.p ? px.p * cu * Math.max(1, Math.round(5 / (px.p * cu))) : 7, TH = py.p ? py.p * cv * Math.max(1, Math.round(5 / (py.p * cv))) : 7, bu = px.p ? 0.5 : 2, bv = py.p ? 0.5 : 2;
    // Ruhigste Stelle: wenig Abweichung zum nächsten Rapport, bei glattem Stoff zur mittleren Farbe
    const ww = Math.ceil((TW + bu) / cu), hh = Math.ceil((TH + bv) / cv); let best = null; if (ww >= w || hh >= h) return null;
    for (let y = 0; y + hh < h; y += 3) for (let x = 0; x + ww < w; x += 3) {
      let s = 0, m = 0, bad = 0; for (let j = 0; j < hh; j += 3) for (let i = 0; i < ww; i += 3) { const p = (y + j) * w + x + i; if (!M[p]) { bad++; continue; } m++; const q = px.p || py.p ? (y + (j + Math.round(py.p) < h - y ? j + Math.round(py.p) : j - Math.round(py.p))) * w + (x + i + Math.round(px.p) < w ? x + i + Math.round(px.p) : x + i - Math.round(px.p)) : -1; for (let c = 0; c < 3; c++) s += Math.abs(I[p * 3 + c] - (q >= 0 && q < n && M[q] ? I[q * 3 + c] : med[c])); }
      if (bad > 0 || !m) continue; s = s / m; if (!best || s < best.s) best = { s, x, y };
    }
    if (!best) return null;
    const tw = Math.max(8, Math.round(TW * sh.PX)), th = Math.max(8, Math.round(TH * sh.PY)), T = new Float32Array(tw * th * 3), u = box[0] + best.x * cu, v = (Y0 + best.y * st) / sh.PY + sh.v0, o = [0, 0, 0];
    const get = (a, b) => { const x = clamp(sh.X(u + a) - 0.5, 0, sh.MW - 2), y = clamp((v + b - sh.v0) * sh.PY - 0.5, 0, sh.MH - 2), i = x | 0, j = y | 0, fx = x - i, fy = y - j, p = (j * sh.MW + i) * 4, q = p + sh.MW * 4; for (let c = 0; c < 3; c++) o[c] = (C[p + c] * (1 - fx) + C[p + 4 + c] * fx) * (1 - fy) + (C[q + c] * (1 - fx) + C[q + 4 + c] * fx) * fy; return o; };
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      const a = (i + 0.5) / tw * TW, b = (j + 0.5) / th * TH, fa = a < bu ? sstep(0, bu, a) : 1, fb = b < bv ? sstep(0, bv, b) : 1, p = (j * tw + i) * 3; let g = get(a, b), r = [g[0], g[1], g[2]];
      const add = (x, y, k0) => { g = get(x, y); for (let c = 0; c < 3; c++) r[c] = mix(g[c], r[c], k0); }; if (fa < 1) add(a + TW, b, fa); if (fb < 1) { const s = r.slice(); r = [0, 0, 0]; g = get(a, b + TH); for (let c = 0; c < 3; c++) r[c] = g[c]; if (fa < 1) add(a + TW, b + TH, fa); for (let c = 0; c < 3; c++) r[c] = mix(r[c], s[c], fb); }
      for (let c = 0; c < 3; c++) T[p + c] = r[c];
    }
    // Was sich nicht mit dem Rapport wiederholt und langsam verläuft, war Licht auf dem Foto: raus damit, sonst sieht man die Kachel
    const kx = px.p ? Math.round(TW / (px.p * cu)) : 0, ky = py.p ? Math.round(TH / (py.p * cv)) : 0;
    if (kx * ky !== 1) {
      const bx = kx ? Math.max(1, Math.round(tw / kx)) : 1, by = ky ? Math.max(1, Math.round(th / ky)) : 1, Q = new Float32Array(bx * by * 3), N = new Float32Array(bx * by), bin = (x, y) => (kx ? Math.min(bx - 1, ((x / tw * kx) % 1) * bx | 0) : 0) + bx * (ky ? Math.min(by - 1, ((y / th * ky) % 1) * by | 0) : 0);
      for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const q = bin(x, y); N[q]++; for (let c = 0; c < 3; c++) Q[q * 3 + c] += T[(y * tw + x) * 3 + c]; } const soll = (x, y, c) => { const q = bin(x, y); return kx || ky ? Q[q * 3 + c] / N[q] : med[c]; };
      const A = [0, 1, 2].map(c => { const a = new Float32Array(tw * th * 9); for (let y = 0; y < th * 3; y++) for (let x = 0; x < tw * 3; x++) a[y * tw * 3 + x] = T[((y % th) * tw + x % tw) * 3 + c] - soll(x % tw, y % th, c); return blur(a, tw * 3, th * 3, Math.round(0.9 * sh.PX)); });
      for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) for (let c = 0; c < 3; c++) { const p = (y * tw + x) * 3 + c, z = soll(x, y, c); T[p] = z + clamp(T[p] - z - A[c][(y + th) * tw * 3 + x + tw], -26, 26); }
    }
    return { D: T, w: tw, h: th, u, v, W: TW, H: TH, per: [px.p * cu, py.p * cv], med };
  }
  const runOn = t => (u, v, o) => { let x = (u - t.u) / t.W, y = (v - t.v) / t.H; x = (x - Math.floor(x)) * t.w - 0.5; y = (y - Math.floor(y)) * t.h - 0.5; if (x < 0) x += t.w; if (y < 0) y += t.h; const i = x | 0, j = y | 0, a = x - i, b = y - j, i1 = (i + 1) % t.w, j1 = (j + 1) % t.h, p = (j * t.w + i) * 3, q = (j * t.w + i1) * 3, r = (j1 * t.w + i) * 3, s = (j1 * t.w + i1) * 3, D = t.D; for (let c = 0; c < 3; c++) o[c] = (D[p + c] * (1 - a) + D[q + c] * a) * (1 - b) + (D[r + c] * (1 - a) + D[s + c] * a) * b; };

  // Muster ohne Foto, Maße wie an der flachen Figur
  function pattern(pat, hex, hex2, across) {
    const A = rgbOf(hex), B = rgbOf(hex2), band = (x, p, w) => { x = x - Math.floor(x / p) * p; return clamp((x + 0.05) * 10, 0, 1) * clamp((w - x + 0.05) * 10, 0, 1); }, put = (o, k) => { for (let c = 0; c < 3; c++) o[c] += (B[c] - o[c]) * k; };
    return (u, v, o) => {
      o[0] = A[0]; o[1] = A[1]; o[2] = A[2];
      if (pat === 'kariert') { const a = band(u + 1, 6, 2), b = band(v + 1, 6, 2); put(o, Math.max(a, b) * 0.5 + a * b * 0.35); put(o, Math.max(band(u - 1.4, 6, 0.18), band(v - 1.4, 6, 0.18)) * 0.75); }
      else if (pat === 'gestreift') put(o, across ? band(v, 3, 1.1) : band(u + 0.35, 2.2, 0.7));
      else if (pat === 'gepunktet') { const a = u - Math.round(u / 1.8) * 1.8, b = v - Math.round(v / 1.8) * 1.8; put(o, clamp((0.33 - Math.hypot(a, b)) * 10, 0, 1)); }
      else if (pat === 'rippe') put(o, band(u + 0.3, 1.6, 0.6) * 0.85);
    };
  }

  /* Farbkarte eines Teils (Spalten wie die Nahtkarte: vorn, hinten, Ärmel rechts, Ärmel links).
     o: { sh, photo (aus read), cloth (Funktion ohne Foto), panels: [{ col, s, kind: rumpf|arm|bein, lo, hi (Grenzen je Zeile in cm) }],
          collar (Kragen liegt darüber), rib (Breite des Bündchens am Hals), edge (Halsausschnitt des Schnitts, Höhe von oben) } */
  function paint(o) {
    const sh = o.sh, { MW, MH, PX, PY, v0 } = sh, C = new Uint8Array(MW * MH * 4), P = o.photo, c3 = [0, 0, 0], N = sh.CW; let cloth = o.cloth, hex = null; const ramps = [null, null, null, null];
    if (P) {
      if (!P.G) light(P); const D = P.D, V = P.V, G = P.G; let r = 0, g = 0, b = 0, w = 0;
      const smp = (X, Y) => {
        const x = clamp((50 + X) * K - 0.5, 0, W - 1.01), y = clamp(Y * K - 0.5, 0, H - 1.01), i = x | 0, j = y | 0, a = x - i, d = y - j, p = (j * W + i) * 4, q = p + W * 4, wa = (1 - a) * (1 - d), wb = a * (1 - d), wc = (1 - a) * d, wd = a * d;
        const qx = clamp((50 + X) * 2 - 0.5, 0, QW - 1.01), qy = clamp(Y * 2 - 0.5, 0, QH - 1.01), k = qx | 0, l = qy | 0, e = qx - k, f = qy - l, t = l * QW + k, m = t + QW, mixq = T => (T[t] * (1 - e) + T[t + 1] * e) * (1 - f) + (T[m] * (1 - e) + T[m + 1] * e) * f, gain = mixq(G);
        w = sstep(0.8, 0.98, mixq(V)); r = (D[p] * wa + D[p + 4] * wb + D[q] * wc + D[q + 4] * wd) * gain; g = (D[p + 1] * wa + D[p + 5] * wb + D[q + 1] * wc + D[q + 5] * wd) * gain; b = (D[p + 2] * wa + D[p + 6] * wb + D[q + 2] * wc + D[q + 6] * wd) * gain;
      };
      const neck = clamp(P.neck || 43.6, 40, 60);
      for (const pn of o.panels) {
        const E = P.E[pn.s > 0 ? 0 : 1], TY = P.topY[pn.s > 0 ? 0 : 1];
        for (let j = 0; j < MH; j++) {
          const lo = pn.lo[j], hi = pn.hi[j]; if (!(hi > lo)) continue; const v = v0 + (j + 0.5) / PY, sg = pn.kind === 'arm' ? 1 : pn.s, i0 = Math.max(pn.col * N, Math.floor(Math.min(sh.X(sg * lo, pn.col), sh.X(sg * hi, pn.col))) - 6), i1 = Math.min(pn.col * N + N - 1, Math.ceil(Math.max(sh.X(sg * lo, pn.col), sh.X(sg * hi, pn.col))) + 6);
          for (let i = i0; i <= i1; i++) {
            const u = sg * ((i + 0.5 - pn.col * N - N / 2) / PX); let t = clamp((u - lo) / (hi - lo), 0, 1), X, Y, k = 1;
            if (pn.kind === 'arm') {
              t = 1 - t; const y0 = v <= 143 ? 194 - v : 51 - (v - 143) / 9.5 * 6.8, a = at(E.arm, y0) + 0.35, b1 = at(E.out, y0) - 0.35, sl = 0.13, c0 = (a + b1) / 2, d = (t - 0.5) * (b1 - a); X = c0 + d; Y = y0 - sl * d; k = sstep(0, 0.07, t) * sstep(1, 0.93, t);
            } else if (pn.kind === 'bein') {
              const y0 = 194 - v, a = at(E.side, y0), b1 = at(E.out, y0) - 0.35; X = mix(a + (a > 0.6 ? 0.35 : 0.05), b1, t); Y = y0; k = sstep(1, 0.95, t) * (a > 0.6 ? sstep(0, 0.05, t) : 1);
            } else {
              const y0 = Math.min(v <= 138 ? 194 - v : 56 - (v - 138) * 0.6, P.hem - 0.35), shoulder = X => { const q = clamp(X, 0, 24.99), z = q | 0; return TY[z] + (TY[z + 1] - TY[z]) * (q - z); }, a = P.open ? at(E.front, y0) + 0.3 : 0.02, b1 = Math.max(a + 1, at(E.side, y0) - 0.35); X = mix(a, b1, t); Y = y0;
              if (v > 138) Y = 56 - clamp((v - 138) / (o.ridge ? o.ridge(u) : 19.5), 0, 1) * (56 - shoulder(X) - 0.4);
              k = sstep(1, 0.955, t);
              // Der Kragen aus dem Foto weicht dem gebauten, das Bündchen am Hals rückt nach oben aus dem Bild
              if (o.collar) k *= sstep(0, 1.6, Math.max((X - 10.6) * 0.8, Y - (o.collar === 2 ? 46.5 : 50.4) + X * 0.42)); else if (o.rib) { const q = Math.hypot(X / 1.15, Math.max(0, Y - 37)) - (o.edge - 37), s = o.rib + clamp(neck - o.edge, -1.5, 3); if (q < 9) { const f = Math.exp(-Math.max(0, q) / 3.4) * s, l = Math.hypot(X, Y - 37) || 1; X += X / l * f; Y = Math.max(Y + (Y - 37) / l * f, shoulder(X) + 0.9); } }
            }
            smp(pn.s * X, Y); k *= w; const p = (j * MW + i) * 4; C[p] = clamp(r, 0, 255); C[p + 1] = clamp(g, 0, 255); C[p + 2] = clamp(b, 0, 255); C[p + 3] = Math.round(k * 255);
          }
        }
      }
      const t = o.find ? o.find.map(b => weave(C, sh, b)).filter(Boolean).sort((a, b) => (b.per[0] > 0) + (b.per[1] > 0) - (a.per[0] > 0) - (a.per[1] > 0))[0] : null, med = t ? t.med : P.mean; hex = hexOf(med); cloth = t ? runOn(t) : (u, v, q) => { q[0] = med[0]; q[1] = med[1]; q[2] = med[2]; }; if (t) P.tile = t;
      // Farbverlauf von oben nach unten: abgesetzte Blöcke, dunklere Bünde und Waschungen laufen hinten weiter
      for (const col of [0, 2, 3]) {
        const pn = o.panels.filter(p => p.col === col); if (!pn.length) continue; const A3 = [0, 1, 2].map(() => new Float32Array(MH)), B3 = [0, 1, 2].map(() => new Float32Array(MH)), n = new Float32Array(MH), q = [0, 0, 0], mid = v => { v.sort((a, b) => a - b); return v[v.length >> 1]; };
        for (let j = 0; j < MH; j++) { const A = [[], [], []], B = [[], [], []]; for (const p of pn) { if (!(p.hi[j] > p.lo[j])) continue; const sg = p.kind === 'arm' ? 1 : p.s; for (let a = 0.45; a < 0.93; a += 0.035) { const u = sg * mix(p.lo[j], p.hi[j], p.kind === 'arm' ? 1 - a : a), i = clamp(Math.floor(sh.X(u, col)), 0, MW - 1), z = (j * MW + i) * 4; if (C[z + 3] < 250) continue; cloth(u, v0 + (j + 0.5) / PY, q); for (let c = 0; c < 3; c++) { A[c].push(C[z + c]); B[c].push(q[c]); } } } if (A[0].length > 5) { n[j] = 1; for (let c = 0; c < 3; c++) { A3[c][j] = mid(A[c]); B3[c][j] = mid(B[c]); } } }
        // Über einen Rapport gemittelt: so zählt der Stoff und nicht, ob ein Streifen um einen Millimeter versetzt ist
        const per = t && t.per[1] ? t.per[1] : 0.5, rad = Math.max(1, Math.round(per * PY / 2)), ok = n.some(x => x); if (!ok) continue; const nb = blur(n.slice(), 1, MH, rad), R = A3.map((a, c) => { const x = blur(a, 1, MH, rad), y = blur(B3[c], 1, MH, rad), r = new Float32Array(MH); let l = NaN; for (let j = 0; j < MH; j++) { if (nb[j] > 0.3 && n[j]) l = clamp((x[j] / nb[j] + 6) / (y[j] / nb[j] + 6), 0.25, 4); r[j] = l; } l = r.find(x => x === x); for (let j = 0; j < MH && !(r[j] === r[j]); j++) r[j] = l; for (let j = 0; j < MH; j++) { const d = r[j] - 1; r[j] = 1 + Math.sign(d) * Math.max(0, Math.abs(d) - 0.04); } return r; });
        if (ok) ramps[col] = R;
      }
      ramps[1] = ramps[0];
    }
    // Rapport der Ärmel so verschieben, dass er an das Foto anschließt
    const off = [0, 1, 2, 3].map(col => { const t = P && P.tile, pn = P && o.panels.find(p => p.col === col && p.kind === 'arm'); if (!t || !pn || !(t.per[0] || t.per[1])) return [0, 0]; const Q = [], q = [0, 0, 0]; for (let j = 4; j < MH; j += 5) if (pn.hi[j] > pn.lo[j]) for (const a of [0.09, 0.14, 0.19, 0.25, 0.32]) { const u = mix(pn.lo[j], pn.hi[j], a), z = (j * MW + clamp(Math.floor(sh.X(u, col)), 0, MW - 1)) * 4; if (C[z + 3] > 250) Q.push([u, v0 + (j + 0.5) / PY, C[z], C[z + 1], C[z + 2]]); } if (Q.length < 40) return [0, 0]; const cost = (a, b) => { let s = 0; for (const p of Q) { cloth(p[0] + a, p[1] + b, q); s += Math.abs(p[2] - q[0]) + Math.abs(p[3] - q[1]) + Math.abs(p[4] - q[2]); } return s; }; let best = [0, 0], bc = cost(0, 0); const nu = t.per[0] ? 14 : 1, nv = t.per[1] ? 18 : 1; for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) { const a = i / nu * t.per[0], b = k / nv * t.per[1], c = cost(a, b); if (c < bc) { bc = c; best = [a, b]; } } return best; });
    for (let col = 0; col < 4; col++) for (let j = 0; j < MH; j++) { const v = v0 + (j + 0.5) / PY, R = ramps[col], [ou, ov] = off[col]; for (let i = 0; i < N; i++) { const p = (j * MW + col * N + i) * 4, a = C[p + 3]; if (a === 255) continue; cloth((i + 0.5 - N / 2) / PX + ou, v + ov, c3); const k = a / 255; for (let c = 0; c < 3; c++) C[p + c] = clamp(mix(R ? c3[c] * R[c][j] : c3[c], C[p + c], k), 0, 255); } }
    return { D: C, hex };
  }

  root.Foto3D = { W, H, read, light, tint, weave, pattern, paint, hexOf, rgbOf, blur };
})(typeof window !== 'undefined' ? window : globalThis);
