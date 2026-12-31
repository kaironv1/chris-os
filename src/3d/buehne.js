/* Chris OS, Figur in 3D: Bühne (Buehne3D). Rechnet die Figur in bis zu drei Workern, merkt sich die letzten auf dem Gerät und zeigt sie
   zum Drehen. Dieselbe Datei läuft im Worker; ohne Worker rechnet sie in Schritten auf der Seite. Nichts verlässt das Gerät. */
(function (root) {
  'use strict';
  const S = root.Schnitt3D, B = root.Foto3D, P = root.Bild3D, G = root.Figur3D, { clamp, mix } = root.Form3D;

  // ---------- Merken: die letzten Figuren, fertig gerechnet, in einer eigenen Ablage neben den Fotos. Nicht Teil des Backups ----------
  // f:<Schlüssel> eine Figur, k:<Fassung>|<Stoff> eine Stoffkachel für alle Figuren, liste die Reihenfolge
  const ABLAGE = 'chrisos-figur', HOECHSTENS = 5;
  const ablage = () => new Promise((ok, no) => { const r = indexedDB.open(ABLAGE, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const lauf = (db, mode, fn) => new Promise((ok, no) => { const t = db.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => ok(q && 'result' in q ? q.result : undefined); t.onerror = t.onabort = () => no(t.error); });
  // Karten verlustfrei klein machen: erst nur die Unterschiede zum Nachbarpunkt, dann gepackt
  const strom = async (D, T) => new Uint8Array(await new Response(new Blob([D]).stream().pipeThrough(T)).arrayBuffer());
  async function pack(D) { const E = new Uint8Array(D.length); for (let i = 0; i < 4; i++) E[i] = D[i]; for (let i = 4; i < D.length; i++) E[i] = D[i] - D[i - 4]; return strom(E, new CompressionStream('deflate-raw')); }
  async function unpack(z) { const D = await strom(z, new DecompressionStream('deflate-raw')); for (let i = 4; i < D.length; i++) D[i] = D[i] + D[i - 4]; return D; }
  const stoff = k => 'k:' + G.FASSUNG + '|' + k;
  async function merken(key, r) {
    if (typeof CompressionStream !== 'function') return false; const db = await ablage();
    try {
      const maps = []; for (const m of r.maps) maps.push({ w: m.w, h: m.h, z: await pack(m.D) }); const namen = Object.keys(r.tiles), L = (await lauf(db, 'readonly', s => s.get('liste'))) || [], da = (await lauf(db, 'readonly', s => s.getAllKeys())) || [];
      const liste = [{ key, at: Date.now() }].concat(L.filter(e => e.key !== key && e.key.startsWith(G.FASSUNG + '|'))).slice(0, HOECHSTENS), weg = da.filter(k => (k.startsWith('f:') && !liste.some(e => 'f:' + e.key === k)) || (k.startsWith('k:') && !k.startsWith(stoff(''))));
      await lauf(db, 'readwrite', s => { weg.forEach(k => s.delete(k)); s.put(liste, 'liste'); namen.forEach(k => { if (!da.includes(stoff(k))) s.put(r.tiles[k], stoff(k)); }); s.put({ parts: r.parts, namen, maps }, 'f:' + key); }); return true;
    } finally { db.close(); }
  }
  const kachel = async k => { let t = null; try { const db = await ablage(); try { t = await lauf(db, 'readonly', s => s.get(stoff(k))); } finally { db.close(); } } catch (e) { /* ohne Ablage wird gerechnet */ } return t || P.tile(k); };
  async function holen(key) {
    if (typeof DecompressionStream !== 'function') return null; const db = await ablage();
    try {
      const e = await lauf(db, 'readonly', s => s.get('f:' + key)); if (!e) return null; const maps = [], tiles = {}; for (const m of e.maps) maps.push({ w: m.w, h: m.h, D: await unpack(m.z) }); for (const k of e.namen) tiles[k] = await kachel(k);
      await lauf(db, 'readwrite', s => { const q = s.get('liste'); q.onsuccess = () => s.put([{ key, at: Date.now() }].concat((q.result || []).filter(x => x.key !== key)), 'liste'); }); return { parts: e.parts, tiles, maps };
    } finally { db.close(); }
  }
  const vergessen = () => new Promise(ok => { try { const r = indexedDB.deleteDatabase(ABLAGE); r.onsuccess = r.onerror = r.onblocked = () => ok(); } catch (e) { ok(); } });
  // Alles, was sich ohne Kopie verschieben lässt
  const last = r => [].concat(r.parts.map(p => p.V), r.parts.map(p => p.I.buffer), r.maps.map(m => m.D.buffer), r.tiles ? Object.values(r.tiles).map(t => t.D.buffer) : []);

  // ---------- Im Worker: einzelne Aufträge von der Seite ----------
  function dienst(self) {
    const eigen = {}; let J = null, teile = [], ghost = null;
    const A = {
      holen: async m => { const r = await holen(m.key); return r ? [r, last(r)] : [null]; },
      merken: async m => [await merken(m.key, m.r)],
      foto: m => { const r = eigen[m.key] = B.read(new Uint8ClampedArray(m.buf), m.kind); return [Object.assign({}, r, { D: null })]; },
      plan: m => { J = G.jobs(G.plan(m.spec, Object.assign({}, m.photos, eigen))); ghost = G.ghostOf(m.spec); return [J.map(j => ({ w: j.w, key: j.key }))]; },
      teil: m => { const L = J[m.i].fn(G.env({})); for (const p of L) if (ghost && p.id === ghost) p.ghost = 1; teile.push(...L); return [0]; },
      raster: () => { const R = P.raster(teile); return [R, [R.buffer]]; },
      fertig: m => { P.occlude(teile, m.R); const r = G.finish(teile, ghost); teile = []; return [r, last(r)]; },
      kachel: async m => { const t = await kachel(m.k); return [t, [t.D.buffer]]; }
    };
    self.onmessage = async e => { const m = e.data; try { const r = await A[m.a](m); self.postMessage({ n: m.n, r: r[0] }, r[1] || []); } catch (x) { self.postMessage({ n: m.n, err: String((x && x.message) || x) }); } };
  }
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) { dienst(root); return; }

  // ---------- Auf der Seite: Worker verteilen ----------
  function mannschaft(url, n) {
    return Array.from({ length: n }, () => {
      const w = new Worker(url), offen = new Map(); let nr = 0, aus = null;
      const ende = e => { aus = e; for (const p of offen.values()) p.no(e); offen.clear(); };
      w.onmessage = e => { const p = offen.get(e.data.n); if (!p) return; offen.delete(e.data.n); if (e.data.err) p.no(new Error(e.data.err)); else p.ok(e.data.r); }; w.onerror = e => { e.preventDefault(); ende(new Error(e.message || 'Worker startet nicht')); };
      return { frag: (a, m, t) => new Promise((ok, no) => { if (aus) { no(aus); return; } offen.set(++nr, { ok, no }); w.postMessage(Object.assign({ a, n: nr }, m), t || []); }), ende: () => { ende(new Error('beendet')); w.terminate(); } };
    });
  }
  // Fotos: jedes bleibt bei einem Worker, die anderen bekommen nur seine Kanten. Aufträge: große zuerst, jeder Worker nimmt sich den nächsten
  async function verteilt(W, spec, fotos, meld) {
    const bei = {}, kanten = {}; await Promise.all(fotos.map(async (f, i) => { bei[f.key] = i % W.length; const D = f.data; kanten[f.key] = await W[bei[f.key]].frag('foto', { key: f.key, kind: f.kind, buf: D.buffer }, [D.buffer]); }));
    const J = (await Promise.all(W.map(w => w.frag('plan', { spec, photos: kanten }))))[0], offen = J.map((j, i) => ({ i, w: j.w, bei: j.key == null ? -1 : bei[j.key] })).sort((a, b) => b.w - a.w), summe = offen.reduce((a, j) => a + j.w, 0) + 4; let da = 0;
    await Promise.all(W.map(async (w, k) => { for (;;) { let q = offen.findIndex(j => j.bei === k); if (q < 0) q = offen.findIndex(j => j.bei < 0); if (q < 0) return; const j = offen.splice(q, 1)[0]; await w.frag('teil', { i: j.i }); da += j.w; meld(da / summe); } }));
    const L = await Promise.all(W.map(w => w.frag('raster'))), R = L[0]; for (const X of L.slice(1)) for (let i = 0; i < R.length; i++) R[i] |= X[i];
    const E = await Promise.all(W.map(w => w.frag('fertig', { R }))), r = { parts: [], maps: [], tiles: {} }; meld((da + 2) / summe);
    for (const e of E) { const o = r.maps.length; for (const p of e.parts) { if (p.naht != null) p.naht += o; if (p.farbe != null) p.farbe += o; r.parts.push(p); } r.maps.push(...e.maps); }
    const K = [...new Set(r.parts.map(p => P.kachelOf(p.mat.fabric)))]; await Promise.all(K.map(async (k, i) => { r.tiles[k] = await W[i % W.length].frag('kachel', { k }); })); return r;
  }
  async function allein(spec, fotos, meld, lebt) { const pics = {}; for (const f of fotos) pics[f.key] = B.read(f.data, f.kind); const g = G.steps(spec, pics, {}); let r = g.next(); while (!r.done) { meld(r.value); await new Promise(f => setTimeout(f, 16)); if (!lebt()) throw new Error('beendet'); r = g.next(); } return r.value; }
  // Freisteller in Punkte wandeln, 800 × 1600
  async function punkte(f) { const b = await createImageBitmap(f.blob), c = document.createElement('canvas'); c.width = 800; c.height = 1600; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, 800, 1600); b.close(); return { key: f.key, kind: f.kind, data: x.getImageData(0, 0, 800, 1600).data }; }

  /* Eine Figur besorgen: gemerkt oder neu gerechnet. o: { spec, fotos: [{ key, kind, blob }], worker (Adresse der Datei), meld(0 … 1) }
     Ergebnis: { r, quelle, ms, merk() }, abbrechen über o.halt = fn */
  async function besorgen(o) {
    const t0 = performance.now(), key = G.FASSUNG + '|' + JSON.stringify(o.spec) + '|' + o.fotos.map(f => f.key + ':' + f.blob.size).join(), n = clamp((navigator.hardwareConcurrency || 2) - 1, 1, 3), meld = v => o.meld && o.meld(clamp(v, 0, 1)); let lebt = true, W = [];
    o.halt = () => { lebt = false; W.forEach(w => w.ende()); }; const fertig = (r, quelle, merk) => ({ r: Object.assign(r, { feet: G.feetOf() }), quelle, ms: Math.round(performance.now() - t0), merk });
    try {
      W = mannschaft(o.worker, 1); const da = await W[0].frag('holen', { key }).catch(e => { if (!lebt || /startet nicht/.test(e.message)) throw e; return null; });
      if (da) { W[0].ende(); return fertig(da, 'gemerkt', () => {}); }
      const F = []; for (const f of o.fotos) F.push(await punkte(f)); if (!lebt) throw new Error('beendet'); W = W.concat(mannschaft(o.worker, n - 1));
      const r = await verteilt(W, o.spec, F, meld); W.slice(1).forEach(w => w.ende());
      // Merken erst, wenn die Grafik ihre Kopie hat: Die Daten wandern dafür zurück in den Worker
      return fertig(r, 'gerechnet', () => W[0].frag('merken', { key, r: { parts: r.parts, maps: r.maps, tiles: r.tiles } }, last(r)).catch(() => false).finally(() => W[0].ende()));
    } catch (e) {
      W.forEach(w => w.ende()); if (!lebt) throw e; const F = []; for (const f of o.fotos) F.push(await punkte(f)); return fertig(await allein(o.spec, F, meld, () => lebt), 'seite', () => {});
    }
  }

  // ---------- Zeigen und Drehen ----------
  /* canvas liegt in einem Element, das die Größe vorgibt. o: { teil(id): angetippt, ruhig: ohne Bewegung, weg(): Grafik verloren } */
  function buehne(canvas, o) {
    const R = P.create(canvas); if (!R) return null; const V = R.view, Z = new Map(), HEIM = { yaw: -0.44, pitch: 0.07, zoom: 1, x: 0, y: 0 }; let da = false, zu = false, spin = 0, anim = null, neu = true, raf = 0, last = 0, tap = null, weit = 0, soft = 1, slow = 0, fein = 0;
    const box = () => canvas.parentElement || canvas, ask = () => { neu = true; if (!raf && !zu) raf = requestAnimationFrame(bild); }, busy = () => Z.size > 0 || !!anim || Math.abs(spin) > 0.03;
    // Dauert ein Bild beim Drehen zu lange, sinkt die Auflösung, bis es wieder ruht
    function bild(t) {
      raf = 0; if (zu) return; const dt = clamp((t - last) / 1000, 0.001, 0.05); if (busy() && t - last > 0 && t - last < 200) { slow = mix(slow, t - last, 0.12); if (slow > 30) soft = Math.max(0.5, soft - 0.03); } last = t;
      if (anim) { const k = anim.ms ? clamp((t - (anim.t0 = anim.t0 || t)) / anim.ms, 0, 1) : 1, e = 1 - Math.pow(1 - k, 3); for (const p in anim.to) V[p] = mix(anim.from[p], anim.to[p], e); if (k === 1) anim = null; neu = true; }
      else if (!Z.size) { if (Math.abs(spin) > 0.03) { V.yaw += spin * dt; spin *= Math.exp(-3 * dt); neu = true; } else spin = 0; }
      if (neu && da) { neu = false; const r = box().getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2.6) * (busy() ? soft : 1), w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (r.width && r.height) { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } R.draw(); } }
      if (busy()) { fein = 1; if (!raf) raf = requestAnimationFrame(bild); } else if (fein && soft < 1) { fein = 0; ask(); }
    }
    const go = (to, ms) => { spin = 0; anim = { from: Object.assign({}, V), to, ms: o.ruhig ? 0 : ms, t0: 0 }; ask(); };
    // Zentimeter je Bildpunkt, damit das Bild unter dem Finger bleibt
    const cm = () => { const c = R.cam(); return 2 * c.half * c.dist / (box().clientHeight || 1); }, rand = () => { const k = clamp((V.zoom - 1) / 1.2, 0, 1); V.x = clamp(V.x, -34 * k, 34 * k); V.y = clamp(V.y, -92 * k, 92 * k); };
    const zoom = (z, px, py) => { const r = box().getBoundingClientRect(), a = cm(); V.zoom = clamp(z, 1, 6); const b = cm(); V.x += (px - r.left - r.width / 2) * (a - b); V.y -= (py - r.top - r.height / 2) * (a - b); rand(); };
    const mitte = () => { const [a, b] = [...Z.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    const H = {
      pointerdown: e => { if (!da || e.button) return; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* Finger schon weg */ } Z.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); anim = null; spin = 0; weit = Z.size === 1 ? 0 : 99; tap = Z.size === 1 ? e.timeStamp : 0; },
      pointermove: e => {
        const p = Z.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (Z.size === 1) { weit += Math.hypot(dx, dy); if (weit > 6) { const k = 0.0105 / Math.sqrt(V.zoom); V.yaw += dx * k; V.pitch = clamp(V.pitch + dy * 0.0035, -0.02, 0.7); spin = mix(spin, clamp(dx * k / (Math.max(1, e.timeStamp - p.t) / 1000), -9, 9), 0.45); } }
        else if (Z.size === 2) { const a = mitte(); p.x = e.clientX; p.y = e.clientY; const b = mitte(), q = cm(); V.x -= (b.x - a.x) * q; V.y += (b.y - a.y) * q; zoom(V.zoom * b.d / a.d, b.x, b.y); }
        p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp; ask();
      },
      pointerup: e => {
        const p = Z.get(e.pointerId); if (!p) return; Z.delete(e.pointerId); if (e.timeStamp - p.t > 70 || o.ruhig) spin = 0;
        if (e.type === 'pointerup' && tap && weit <= 6 && e.timeStamp - tap < 500) { spin = 0; const r = canvas.getBoundingClientRect(), s = R.pick(Math.round((e.clientX - r.left) * canvas.width / r.width), Math.round((e.clientY - r.top) * canvas.height / r.height)); if (s && s.id && s.slot !== 'body') { V.mark = s.id; setTimeout(() => { V.mark = null; ask(); }, 420); if (o.teil) o.teil(s.id); } } tap = 0; ask();
      },
      wheel: e => { if (!da) return; e.preventDefault(); anim = null; zoom(V.zoom * Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); ask(); },
      keydown: e => { const k = { ArrowLeft: { yaw: V.yaw - 0.35 }, ArrowRight: { yaw: V.yaw + 0.35 }, ArrowUp: { pitch: clamp(V.pitch + 0.12, -0.02, 0.7) }, ArrowDown: { pitch: clamp(V.pitch - 0.12, -0.02, 0.7) }, '+': { zoom: clamp(V.zoom * 1.35, 1, 6) }, '-': { zoom: clamp(V.zoom / 1.35, 1, 6) }, Home: Object.assign({}, HEIM, { yaw: 0 }) }[e.key]; if (!k || !da) return; e.preventDefault(); go(k, 260); }
    };
    H.pointercancel = H.pointerup; for (const k in H) canvas.addEventListener(k, H[k], k === 'wheel' ? { passive: false } : undefined);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!zu) { da = false; if (o.weg) o.weg(); } });
    const RO = typeof ResizeObserver === 'function' ? new ResizeObserver(ask) : null; if (RO) RO.observe(canvas);
    return {
      view: V, gl: R.gl, busy: () => !!(busy() || raf), malen: ask,
      zeig(r, dunkel) { R.load(r); V.dark = dunkel ? 1 : 0; const erst = !da; da = true; if (erst) { Object.assign(V, HEIM, { yaw: o.ruhig ? HEIM.yaw : -1.5 }); if (!o.ruhig) go({ yaw: HEIM.yaw }, 1400); } ask(); },
      dunkel(d) { V.dark = d ? 1 : 0; ask(); },
      weiter() { if (da) go({ yaw: ((anim && anim.to.yaw != null) ? anim.to.yaw : V.yaw) + Math.PI / 2 }, 700); },
      ende() { zu = true; da = false; if (raf) cancelAnimationFrame(raf); if (RO) RO.disconnect(); const x = R.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    };
  }

  root.Buehne3D = { besorgen, buehne, vergessen, holen, merken, ABLAGE, S };
})(typeof window !== 'undefined' ? window : globalThis);
