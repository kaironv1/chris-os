/* Chris OS, Figur in 3D: Schnitte (Schnitt3D). Macht aus einem Outfit fertige Netze für die Zeichnung (bild.js).
   Jedes Teil: { slot, mat, pos, nrm, uv (cm im Stoff), at (Platz in der Nahtkarte), ex (Verdeckung, Falte, Abrieb, innen), idx }. */
(function (root) {
  'use strict';
  const F = root.Form3D, { clamp, mix, sstep, smin, smax, loft, seg, noise3 } = F;
  const TAU = Math.PI * 2;

  // ---------- Schnitte: [Höhe, Mitte x, Mitte z, halbe Breite, halbe Tiefe] ----------
  const TEE = loft([[84, 0, -0.6, 17.7, 13.0], [93, 0, -0.6, 17.6, 12.9], [100, 0, -0.5, 17.4, 12.7], [113, 0, 0, 16.9, 12.2], [128, 0, 0.1, 17.1, 12.6], [135, 0, 0, 17.6, 12.9], [140, 0, -0.2, 18.0, 12.4], [145, 0, -0.8, 18.3, 11.3], [148.9, 0, -1.4, 17.6, 9.5], [151.2, 0, -1.7, 15.6, 8.1], [153.1, 0, -1.9, 12.8, 7.4], [154.9, 0, -1.9, 9.9, 7.1], [156.4, 0, -1.7, 8.2, 6.9], [157.6, 0, -1.5, 7.4, 6.8], [158.4, 0, -1.3, 7.1, 6.7]], 2.3);
  const OVER = loft([[82, 0, -0.5, 20.0, 14.8], [88, 0, -0.5, 19.8, 14.7], [100, 0, -0.4, 19.2, 14.3], [113, 0, 0.1, 18.7, 13.9], [128, 0, 0.1, 18.8, 14.2], [135, 0, 0, 19.2, 14.3], [140, 0, -0.3, 19.7, 14.0], [145, 0, -0.9, 19.9, 12.9], [149, 0, -1.5, 19.2, 11.0], [151.6, 0, -1.8, 17.2, 9.6], [153.6, 0, -2.0, 14.2, 8.9], [155.5, 0, -2.0, 11.2, 8.6], [157.2, 0, -1.9, 9.4, 8.3], [158.6, 0, -1.7, 8.6, 8.1]], 2.3);
  const OVERARM = loft([[84, 32.8, 5.7, 3.7, 4.3], [89, 31.9, 4.9, 3.85, 4.45], [94, 31.0, 4.1, 4.5, 5.0], [100, 29.7, 3.1, 5.0, 5.5], [108, 27.8, 1.6, 5.5, 6.0], [116, 25.9, 0.2, 5.7, 6.2], [124, 24.3, -0.5, 6.0, 6.7], [132, 22.7, -0.9, 6.4, 7.4], [139, 21.4, -1.1, 6.6, 7.8], [144, 20.4, -1.2, 6.6, 7.5], [147.5, 19.4, -1.4, 5.7, 6.6], [150, 18.4, -1.6, 3.9, 5.0], [151.4, 17.7, -1.7, 1.6, 2.6]]);
  const HIPS = loft([[82, 0, -0.7, 16.6, 11.4], [88, 0, -0.9, 17.7, 12.7], [94, 0, -1.1, 17.8, 13.0], [100, 0, -0.8, 17.3, 12.3], [109, 0, 0, 15.9, 11.0]], 2.3);
  const JLEG = loft([[-2, 10.3, -0.9, 5.2, 7.4], [5, 10.3, -0.9, 5.2, 7.3], [22, 10.2, -0.9, 5.4, 7.0], [38, 10.1, -0.7, 5.9, 7.1], [53, 10.0, 0.3, 5.9, 7.1], [66, 9.9, 0.4, 6.8, 8.1], [77, 9.7, 0.1, 7.8, 9.5], [84, 9.3, -0.3, 8.5, 10.7], [91, 8.8, -0.7, 8.8, 11.9]]);

  const neckHole = (a, b, cz) => (x, y, z) => { const u = x / a, w = (z - cz) / b, k = Math.sqrt(u * u + w * w), g = Math.sqrt(u * u / (a * a) + w * w / (b * b)); return g < 1e-5 ? -a : k * (k - 1) / g; };
  const teeF = (x, y, z) => TEE(x, y, z);
  const overF = (x, y, z) => { const ax = Math.abs(x), a = OVER(x, y, z), b = OVERARM(ax, y, z); return y > 112 ? smin(a, b, 2.6 * sstep(112, 126, y) + 0.01) : Math.min(a, b); };
  const jeansF = (x, y, z) => { const b = JLEG(Math.abs(x), y, z); return y > 78 ? smin(HIPS(x, y, z), b, 2.6) : Math.min(b, HIPS(x, y, z)); };

  // ---------- Schuh: eigene Achse von der Ferse (−8) zur Spitze (21,6) ----------
  const TOE = 9 * Math.PI / 180, CT = Math.cos(TOE), ST = Math.sin(TOE), FX = 10.4, FZ = 0.5;
  const toFoot = (x, z, s) => { const a = s * x - FX, b = z - FZ; return [a * CT - b * ST, a * ST + b * CT]; };
  const fromFoot = (u, w, s) => [s * (u * CT + w * ST + FX), -u * ST + w * CT + FZ];
  const soleW = F.curve([[-8.2, 0.2], [-7.6, 1.9], [-6.4, 2.95], [-4, 3.5], [0, 3.62], [4, 3.7], [8, 4.15], [12, 4.72], [15, 4.85], [17.5, 4.5], [19.6, 3.55], [21.1, 2.0], [21.9, 0.2]]);
  const soleC = F.curve([[-8.2, 0], [0, 0.1], [8, 0.35], [14, 0.15], [18, -0.35], [21.9, -1.0]]);
  const upH = F.curve([[-8, 5.6], [-7, 7.4], [-5, 8.1], [-1, 7.7], [2.5, 8.6], [4.6, 9.6], [6.2, 8.9], [8.5, 7.2], [11, 5.75], [14, 4.75], [17, 4.25], [19.3, 3.55], [20.6, 2.5], [21.4, 1.2], [21.9, 0.2]]);
  const SOLE = 2.7;
  function soleF(u, y, w) { const d = Math.abs(u - soleC(w)) - soleW(w) - 0.28 + Math.max(0, w - 21.9, -8.2 - w), v = Math.abs(y - SOLE / 2) - SOLE / 2, r = 0.45; return Math.min(Math.max(d + r, v + r), 0) + Math.hypot(Math.max(d + r, 0), Math.max(v + r, 0)) - r; }
  function upperF(u, y, w) {
    const W = soleW(w), H = upH(w), t = (y - 1.6) / (H - 0.2), a = Math.abs(u - soleC(w)) / W, q = Math.max(t, 0), p = 2.7;
    const s = Math.pow(Math.pow(a, p) + Math.pow(q, p), 1 / p), d = (s - 1) * Math.min(W, H) * 0.85;
    return Math.max(d, 1.2 - y) + Math.max(0, w - 21.9, -8.2 - w);
  }
  function shoeF(x, y, z) { const s = x < 0 ? -1 : 1, q = toFoot(x, z, s); return Math.min(soleF(q[0], y, q[1]), upperF(q[0], y, q[1])); }
  // Zum Anstoßen für den Hosensaum: Ferse und Schaft als glatte Säule
  function shoeHit(x, y, z) { const s = x < 0 ? -1 : 1, q = toFoot(x, z, s), a = 4.0, b = 6.35, u = q[0] / a, w = (q[1] + 2.0) / b, k = Math.sqrt(u * u + w * w), g = Math.sqrt(u * u / (a * a) + w * w / (b * b)), d = g < 1e-5 ? -a : k * (k - 1) / g, t = y - 7.4, col = t > 0 ? (d > 0 ? Math.hypot(d, t) : t) : d; return Math.min(col, q[1] > 1 ? shoeF(x, y, z) : 99); }

  // ---------- Hand ----------
  const HAND = (() => {
    const O = [31.7, 90.6, 4.7], n = v => { const l = Math.hypot(...v); return v.map(k => k / l); }, D = n([0.12, -1, 0.14]), Y = 40 * Math.PI / 180;
    let N = [-Math.cos(Y), 0, -Math.sin(Y)]; const k = N[0] * D[0] + N[1] * D[1] + N[2] * D[2]; N = n(N.map((v, i) => v - k * D[i]));
    const U = [-(D[1] * N[2] - D[2] * N[1]), -(D[2] * N[0] - D[0] * N[2]), -(D[0] * N[1] - D[1] * N[0])];
    const pt = (u, v, t) => [O[0] + U[0] * u + D[0] * v + N[0] * t, O[1] + U[1] * u + D[1] * v + N[1] * t, O[2] + U[2] * u + D[2] * v + N[2] * t];
    const fingers = [[2.95, 9.0, 7.0, 0.86, 0.02], [1.02, 9.5, 7.7, 0.9, 0.05], [-0.9, 9.2, 7.1, 0.86, 0.09], [-2.7, 8.4, 5.6, 0.76, 0.16]].map(([u, v, l, r, c]) => {
      const a = pt(u * 0.94, v - 1.4, 0.05), b = pt(u, v + l * 0.36, 0.5 + c * 2), e = pt(u * 0.97, v + l * 0.7, 1.45 + c * 6), f = pt(u * 0.93, v + l * 0.95, 2.6 + c * 9);
      return [[a, b, r * 1.08, r], [b, e, r, r * 0.94], [e, f, r * 0.94, r * 0.78]];
    });
    const thumb = [[pt(2.2, 1.8, 0.4), pt(4.5, 5.0, 1.2), 1.35, 1.12], [pt(4.5, 5.0, 1.2), pt(5.0, 8.0, 1.9), 1.12, 0.98], [pt(5.0, 8.0, 1.9), pt(4.7, 10.4, 2.3), 0.98, 0.78]];
    const f = (x, y, z) => {
      const px = x - O[0], py = y - O[1], pz = z - O[2], u = px * U[0] + py * U[1] + pz * U[2], v = px * D[0] + py * D[1] + pz * D[2], t = px * N[0] + py * N[1] + pz * N[2];
      const w = 3.55 - sstep(5, 0, v) * 0.95, h = 1.35 + sstep(4, 0, v) * 0.55, r = 1.15, a = Math.abs(u) - w + r, b = Math.abs(v - 4.2) - 5.4 + r, c = Math.abs(t - 0.05) - h + r;
      let d = Math.min(Math.max(a, b, c), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) - r;
      for (const g of fingers) { let q = 9; for (const s of g) q = Math.min(q, seg(x, y, z, s[0], s[1], s[2], s[3])); d = smin(d, q, 0.75); }
      let q = 9; for (const s of thumb) q = smin(q, seg(x, y, z, s[0], s[1], s[2], s[3]), 0.5); d = smin(d, q, 1.5);
      return smin(d, F.ARM(x, y, z), 1.6);
    };
    return f;
  })();

  // ---------- Fertige Teile ----------
  const mesh = (slot, mat) => ({ slot, mat, pos: [], nrm: [], uv: [], at: [], ex: [], idx: [] });
  const ident = () => [0, 0, 0, 0];
  // Stoffbahn: Außenseite, auf Wunsch Innenseite, Kanten mit Dicke. uvOf(tag, x, y, z) → [u, v, Karte x, Karte y]
  function cloth(out, m, rest, uvOf, o) {
    o = o || {};
    const P = m.P, N = F.normals(m), n = P.length / 3, th = o.thick || 0.3, M = new Map(), cav = o.flat ? new Float64Array(n) : cavity(m, N, o.seams), IN = new Map();
    const base = () => out.pos.length / 3;
    const vert = (v, tag, s, off) => {
      const map = s > 0 ? M : IN, key = v * 64 + tag; let q = map.get(key); if (q != null) return q; q = base();
      const k = v * 3, w = uvOf(tag, rest[k], rest[k + 1], rest[k + 2]), d = off || 0;
      out.pos.push(P[k] + N[k] * d, P[k + 1] + N[k + 1] * d, P[k + 2] + N[k + 2] * d); out.nrm.push(s * N[k], s * N[k + 1], s * N[k + 2]); out.uv.push(w[0], w[1]); out.at.push(w[2], w[3]); out.ex.push(1, s * cav[v], o.wear ? o.wear(rest[k], rest[k + 1], rest[k + 2]) : 0, s > 0 ? 0 : 1); map.set(key, q); return q;
    };
    const E = new Map(), lift = o.lift || 0;
    for (let i = 0; i < m.T.length; i += 3) {
      const g = m.tag ? m.tag[i / 3] : 0, t = [m.T[i], m.T[i + 1], m.T[i + 2]];
      out.idx.push(...t.map(v => vert(v, g, 1, lift)));
      if (o.inside) { const r = t.map(v => vert(v, g, -1, lift - th)); out.idx.push(r[0], r[2], r[1]); }
      for (let c = 0; c < 3; c++) { const a = t[c], b = t[(c + 1) % 3], k = a < b ? a * 4194304 + b : b * 4194304 + a; if (E.has(k)) E.set(k, null); else E.set(k, [a, b, g, t[(c + 2) % 3]]); }
    }
    // Kante: außen, Rundung, innen
    const edge = new Map(), O = new Float64Array(n * 3);
    for (const e of E.values()) if (e) { const [a, b, , c] = e, ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2]; let x = ay * N[a * 3 + 2] - az * N[a * 3 + 1], y = az * N[a * 3] - ax * N[a * 3 + 2], z = ax * N[a * 3 + 1] - ay * N[a * 3]; const cx = P[c * 3] - P[a * 3], cy = P[c * 3 + 1] - P[a * 3 + 1], cz = P[c * 3 + 2] - P[a * 3 + 2]; if (x * cx + y * cy + z * cz > 0) { x = -x; y = -y; z = -z; } for (const v of [a, b]) { O[v * 3] += x; O[v * 3 + 1] += y; O[v * 3 + 2] += z; } }
    const ring = (v, tag) => {
      const key = v * 64 + tag; let r = edge.get(key); if (r) return r; const k = v * 3, l = Math.hypot(O[k], O[k + 1], O[k + 2]) || 1, w = uvOf(tag, rest[k], rest[k + 1], rest[k + 2]), q = base(), ex = o.wear ? o.wear(rest[k], rest[k + 1], rest[k + 2]) : 0;
      for (const [d, e, a, b] of [[0, 0, 1, 0], [-0.18, 0.36, 0.72, 0.69], [-0.5, 0.5, 0, 1], [-0.82, 0.36, -0.72, 0.69], [-1, 0, -1, 0]]) {
        for (let c = 0; c < 3; c++) out.pos.push(P[k + c] + N[k + c] * (d * th + lift) + O[k + c] / l * e * th); for (let c = 0; c < 3; c++) out.nrm.push(N[k + c] * a + O[k + c] / l * b);
        out.uv.push(w[0], w[1]); out.at.push(w[2], w[3]); out.ex.push(1, -0.2, ex + (o.edgeWear || 0), 0);
      }
      edge.set(key, q); return q;
    };
    for (const e of E.values()) if (e) { const a = ring(e[0], e[2]), b = ring(e[1], e[2]); for (let i = 0; i < 4; i++) out.idx.push(b + i, a + i, a + i + 1, b + i, a + i + 1, b + i + 1); }
    return out;
  }
  // Falten: positiv im Tal, negativ auf dem Kamm (Bogen gegen die Nachbarn), leicht geglättet
  function cavity(m, N, mask) {
    const { deg, A, rim } = F.nbrs(m), P = m.P, n = P.length / 3; let C = new Float64Array(n);
    for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0, l = 0; for (let j = deg[i]; j < deg[i + 1]; j++) { const q = A[j] * 3; x += P[q] - P[i * 3]; y += P[q + 1] - P[i * 3 + 1]; z += P[q + 2] - P[i * 3 + 2]; l++; } if (l && !rim[i]) C[i] = (x * N[i * 3] + y * N[i * 3 + 1] + z * N[i * 3 + 2]) / l / m.h; }
    for (let s = 0; s < 2; s++) { const D = new Float64Array(n); for (let i = 0; i < n; i++) { let a = C[i] * 2, l = 2; for (let j = deg[i]; j < deg[i + 1]; j++) { a += C[A[j]]; l++; } D[i] = a / l; } C = D; }
    C = C.map(v => clamp(v * 9, -1, 1));
    // Nähte zwischen zwei Teilen liegen etwas tiefer
    if (mask && m.tag) { const S = new Int16Array(n).fill(-1); for (let i = 0; i < m.T.length; i++) { const v = m.T[i], t = m.tag[(i / 3) | 0] & mask; if (S[v] === -1) S[v] = t; else if (S[v] !== t) S[v] = -2; } for (let i = 0; i < n; i++) if (S[i] === -2) C[i] = 0.75; }
    return C;
  }
  const seam = (m, t, f) => { const r = F.cut(m, t, f, false), tag = new Uint8Array(r.side.length); for (let i = 0; i < tag.length; i++) tag[i] = (r.tag ? r.tag[i] : 0) * 2 + r.side[i]; r.tag = tag; return r; };
  const trim = (m, t, f) => F.cut(m, t, f, true);
  // Teilnetz: nur Dreiecke, deren Merkmal passt; die Ausgangslage geht mit
  function sub(m, rest, test) {
    const n = m.P.length / 3, M = new Int32Array(n).fill(-1), P = [], R = [], T = [], G = []; let q = 0;
    for (let i = 0; i < m.T.length; i += 3) { if (!test(m.tag[i / 3])) continue; G.push(m.tag[i / 3]); for (let c = 0; c < 3; c++) { const v = m.T[i + c]; if (M[v] < 0) { M[v] = q++; for (let k = 0; k < 3; k++) { P.push(m.P[v * 3 + k]); R.push(rest[v * 3 + k]); } } T.push(M[v]); } }
    return { m: { P: Float64Array.from(P), T: Uint32Array.from(T), tag: Uint8Array.from(G), h: m.h }, rest: R };
  }
  // Gitter aus fn(s, t) → Punkt, s und t von 0 bis 1
  function grid(ns, nt, fn, loop) {
    const P = [], T = []; for (let i = 0; i <= ns - (loop ? 1 : 0); i++) for (let j = 0; j <= nt; j++) P.push(...fn(i / ns, j / nt));
    for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) { const a = i * (nt + 1) + j, b = (loop ? (i + 1) % ns : i + 1) * (nt + 1) + j; T.push(a, b, a + 1, b, b + 1, a + 1); }
    return { P: Float64Array.from(P), T: Uint32Array.from(T), h: 1, tag: new Uint8Array(T.length / 3) };
  }

  // Bogenlänge um eine Ellipse, von der Mitte vorn (Winkel 0) aus
  function arc(a, b) { const n = 180, T = [0]; let px = 0, pz = b; for (let i = 1; i <= n; i++) { const w = Math.PI * i / n, x = a * Math.sin(w), z = b * Math.cos(w); T.push(T[i - 1] + Math.hypot(x - px, z - pz)); px = x; pz = z; } return w => { const s = w < 0 ? -1 : 1, q = Math.min(Math.abs(w) / Math.PI * n, n - 1e-6), i = q | 0; return s * (T[i] + (T[i + 1] - T[i]) * (q - i)); }; }

  // Nahtkarte: vier Spalten zu 54 cm (vorn, hinten, Ärmel oder Beine), 9,48 Punkte je cm
  const PX = 512 / 54, MW = 2048, MH = 1024;
  const mapAt = (col, u, v, v0) => [(col * 512 + 256 + u * PX) / MW, (v - v0) * PX / MH];
  function sheet() {
    const D = new Uint8Array(MW * MH * 4); for (let i = 0; i < D.length; i += 4) { D[i] = 255; D[i + 1] = 0; D[i + 2] = 128; D[i + 3] = 128; }
    const S = { D, v0: 0 };
    // Punkte rund um eine Linie besuchen: fn(Index, Abstand in cm)
    const along = (col, pts, reach, fn) => {
      for (let s = 0; s < pts.length - 1; s++) {
        const a = pts[s], b = pts[s + 1], ax = col * 512 + 256 + a[0] * PX, ay = (a[1] - S.v0) * PX, bx = col * 512 + 256 + b[0] * PX, by = (b[1] - S.v0) * PX, R = reach * PX + 1, l = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const x0 = Math.max(col * 512, Math.floor(Math.min(ax, bx) - R)), x1 = Math.min(col * 512 + 511, Math.ceil(Math.max(ax, bx) + R)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - R)), y1 = Math.min(MH - 1, Math.ceil(Math.max(ay, by) + R));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = clamp(((x + 0.5 - ax) * (bx - ax) + (y + 0.5 - ay) * (by - ay)) / l, 0, 1), d = Math.hypot(x + 0.5 - ax - (bx - ax) * t, y + 0.5 - ay - (by - ay) * t) / PX; if (d <= reach) fn((y * MW + x) * 4, d, Math.abs(bx - ax) > Math.abs(by - ay)); }
      }
    };
    // Steppnaht: Abstand (0 bis 0,64 cm) in Rot, Laufrichtung in Grün
    S.stitch = (col, pts) => along(col, pts, 0.64, (i, d, h) => { const v = Math.round(d / 0.64 * 255); if (v < D[i]) { D[i] = v; D[i + 1] = h ? 255 : 0; } });
    // Kante oder Naht: Höhe in Blau (128 = eben)
    S.groove = (col, pts, w, k) => along(col, pts, w * 2.2, (i, d) => { D[i + 2] = clamp(Math.min(D[i + 2], 128 - k * Math.exp(-(d / w) * (d / w)) * 127), 0, 255); });
    // Fläche anheben oder tönen
    S.fill = (col, poly, dh, dt) => {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const Q = poly.map(p => [col * 512 + 256 + p[0] * PX, (p[1] - S.v0) * PX]); for (const p of Q) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(MH - 1, y1); y++) for (let x = Math.max(col * 512, Math.floor(x0)); x <= Math.min(col * 512 + 511, x1); x++) { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > y + 0.5) !== (Q[j][1] > y + 0.5) && x + 0.5 < (Q[j][0] - Q[i][0]) * (y + 0.5 - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; if (c) { const i = (y * MW + x) * 4; D[i + 2] = clamp(D[i + 2] + dh, 0, 255); D[i + 3] = clamp(D[i + 3] + dt, 0, 255); } }
    };
    return S;
  }

  // Aufsetzen: findet zu einem Punkt der Ausgangslage die Stelle auf dem gefalteten Stoff
  function follow(m, rest) {
    const c = 1.6, H = new Map(), key = (x, y, z) => Math.floor(x / c) * 73856093 ^ Math.floor(y / c) * 19349663 ^ Math.floor(z / c) * 83492791, N = F.normals(m), T = m.T;
    for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, d = T[i + 2] * 3, k = key((rest[a] + rest[b] + rest[d]) / 3, (rest[a + 1] + rest[b + 1] + rest[d + 1]) / 3, (rest[a + 2] + rest[b + 2] + rest[d + 2]) / 3); (H.get(k) || H.set(k, []).get(k)).push(i); }
    return (x, y, z, lift) => {
      let best = 1e9, r = null;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const t of H.get(key(x + i * c, y + j * c, z + k * c)) || []) {
        const A = T[t] * 3, B = T[t + 1] * 3, C = T[t + 2] * 3, ux = rest[B] - rest[A], uy = rest[B + 1] - rest[A + 1], uz = rest[B + 2] - rest[A + 2], vx = rest[C] - rest[A], vy = rest[C + 1] - rest[A + 1], vz = rest[C + 2] - rest[A + 2], wx = x - rest[A], wy = y - rest[A + 1], wz = z - rest[A + 2];
        const uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, wu = wx * ux + wy * uy + wz * uz, wv = wx * vx + wy * vy + wz * vz, D = uu * vv - uv * uv || 1e-9; let s = (vv * wu - uv * wv) / D, q = (uu * wv - uv * wu) / D; const out = Math.max(0, -s, -q, s + q - 1); s = clamp(s, 0, 1); q = clamp(q, 0, 1 - s); const d = Math.hypot(wx - ux * s - vx * q, wy - uy * s - vy * q, wz - uz * s - vz * q) + out * 0.01;
        if (d < best) { best = d; const p = 1 - s - q, n = [0, 1, 2].map(e => N[A + e] * p + N[B + e] * s + N[C + e] * q), l = Math.hypot(...n) || 1; r = { p: [0, 1, 2].map(e => m.P[A + e] * p + m.P[B + e] * s + m.P[C + e] * q + n[e] / l * (lift || 0)), n: n.map(e => e / l) }; }
      }
      return r;
    };
  }
  // Sohle aus Umriss und Seitenprofil, damit die Kante sauber läuft. Rechter Fuß, eigene Achse
  function sole(out, s, mapUv) {
    const O = [], K = 46; for (let i = 0; i <= K; i++) { const t = i / K, w = -8.2 + 30.1 * (0.5 - 0.5 * Math.cos(Math.PI * t)); O.push([soleC(w) + soleW(w), w]); } for (let i = K - 1; i > 0; i--) { const t = i / K, w = -8.2 + 30.1 * (0.5 - 0.5 * Math.cos(Math.PI * t)); O.push([soleC(w) - soleW(w), w]); }
    // Umriss glätten, dann nach außen versetzen
    for (let r = 0; r < 3; r++) { const Q = O.map((p, i) => { const a = O[(i + O.length - 1) % O.length], b = O[(i + 1) % O.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; }); Q.forEach((q, i) => { O[i] = q; }); }
    const n = O.length, NO = O.map((p, i) => { const a = O[(i + n - 1) % n], b = O[(i + 1) % n], x = b[1] - a[1], y = -(b[0] - a[0]), l = Math.hypot(x, y) || 1; return [-x / l, -y / l]; }), cx = O.reduce((a, p) => a + p[0], 0) / n, cz = O.reduce((a, p) => a + p[1], 0) / n, sg = NO[0][0] * (O[0][0] - cx) + NO[0][1] * (O[0][1] - cz) > 0 || NO[Math.floor(n / 4)][0] * (O[Math.floor(n / 4)][0] - cx) > 0 ? 1 : -1;
    const prof = [[-3, 0], [-0.35, 0], [0.02, 0.16], [0.2, 0.5], [0.26, 1.0], [0.27, 1.72], [0.17, 1.82], [0.17, 1.92], [0.27, 2.02], [0.24, 2.45], [0.08, 2.72], [-0.25, 2.86], [-0.9, 2.86]], b = out.pos.length / 3, pt = (i, j) => { const [d, y] = prof[j], toe = 0.7 * sstep(15.5, 22.4, O[i][1]) * (1 - y / 3.2), q = fromFoot(O[i][0] + NO[i][0] * sg * d, O[i][1] + NO[i][1] * sg * d, 1); return [q[0], y + toe, q[1]]; };
    const M = { P: [], T: [] }; for (let i = 0; i < n; i++) for (let j = 0; j < prof.length; j++) M.P.push(...pt(i, j)); for (let i = 0; i < n; i++) for (let j = 0; j < prof.length - 1; j++) { const a = i * prof.length + j, c = ((i + 1) % n) * prof.length + j; M.T.push(...(sg > 0 ? [a, a + 1, c, c, a + 1, c + 1] : [a, c, a + 1, c, c + 1, a + 1])); }
    M.P = Float64Array.from(M.P); M.T = Uint32Array.from(M.T); const N = F.normals(M); let flip = 0; { const k = (Math.floor(n / 4) * prof.length + 5) * 3; flip = N[k] * (M.P[k] - FX) + N[k + 2] * 0 < 0 ? -1 : 1; }
    for (let i = 0; i < M.P.length; i += 3) { out.pos.push(s * M.P[i], M.P[i + 1], M.P[i + 2]); out.nrm.push(s * flip * N[i], flip * N[i + 1], flip * N[i + 2]); out.uv.push(...mapUv(M.P[i], M.P[i + 1], M.P[i + 2])); out.at.push(0, 0); out.ex.push(1, 0, 0, 0); }
    for (let i = 0; i < M.T.length; i += 3) out.idx.push(b + M.T[i], b + M.T[i + 1], b + M.T[i + 2]);
  }

  // Runde Teile: Knopf, Niete
  function disc(out, p, n, r, h, o) {
    o = o || {}; const b = out.pos.length / 3, l = Math.hypot(...n); n = n.map(v => v / l); let t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const d = t[0] * n[0] + t[1] * n[1] + t[2] * n[2]; t = t.map((v, i) => v - d * n[i]); const tl = Math.hypot(...t); t = t.map(v => v / tl); const s = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], K = 20, rings = [[r, 0, 1, 0], [r, h * 0.6, 0.85, 0.5], [r * 0.9, h, 0.35, 0.94], [r * 0.74, h * 0.98, 0.1, 1], [r * 0.62, h * 0.72, -0.3, 0.95], [0.001, h * 0.68, 0, 1]];
    rings.forEach(([q, z, a, c]) => { for (let i = 0; i < K; i++) { const w = TAU * i / K, x = Math.cos(w), y = Math.sin(w); for (let k = 0; k < 3; k++) out.pos.push(p[k] + (t[k] * x + s[k] * y) * q + n[k] * z); for (let k = 0; k < 3; k++) out.nrm.push((t[k] * x + s[k] * y) * a + n[k] * c); out.uv.push(x * q, y * q); out.at.push(0, 0); out.ex.push(1, 0, o.v || 0, 0); } });
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < K; i++) { const a = b + j * K + i, c = b + j * K + (i + 1) % K; out.idx.push(a, c, a + K, c, c + K, a + K); }
    return out;
  }
  // Schlauch entlang einer Punktfolge (Schnürsenkel)
  function tube(out, pts, a, c, up) {
    const K = 8, b = out.pos.length / 3; pts.forEach((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)], t = [q[0] - r[0], q[1] - r[1], q[2] - r[2]], l = Math.hypot(...t); for (let k = 0; k < 3; k++) t[k] /= l; const u = up(p), s = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]; for (let j = 0; j < K; j++) { const w = TAU * j / K, x = Math.cos(w), y = Math.sin(w); for (let k = 0; k < 3; k++) out.pos.push(p[k] + s[k] * x * a + u[k] * y * c); for (let k = 0; k < 3; k++) out.nrm.push(s[k] * x * c / a + u[k] * y); out.uv.push(i * 0.3, x * a); out.at.push(0, 0); out.ex.push(1, 0, 0, 0); } });
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < K; j++) { const p = b + i * K + j, q = b + i * K + (j + 1) % K; out.idx.push(p, q, p + K, q, q + K, p + K); }
  }

  root.Schnitt3D = { TAU, TEE, OVER, OVERARM, HIPS, JLEG, teeF, overF, jeansF, shoeF, shoeHit, soleF, upperF, sole, follow, soleW, soleC, upH, SOLE, toFoot, fromFoot, HAND, neckHole, mesh, ident, cloth, cavity, seam, trim, sub, grid, arc, mapAt, sheet, disc, tube, PX, MW, MH };
})(typeof window !== 'undefined' ? window : globalThis);
