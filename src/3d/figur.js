/* Chris OS, Figur in 3D: Ablauf (Figur3D). Aus der Beschreibung eines Outfits (Figure.spec in src/figure.js) werden Lagen, daraus
   Aufträge, daraus fertige Teile. Die Aufträge sind unabhängig und lassen sich auf mehrere Worker verteilen: Jede Lage kennt die
   Form der Lagen darunter, nicht deren Falten. Diese Datei läuft auf der Seite und im Worker. */
(function (root) {
  'use strict';
  const F = root.Form3D, S = root.Schnitt3D, B = root.Foto3D, O = root.Oben3D, U = root.Unten3D, D = root.Dazu3D, P = root.Bild3D, { clamp, mix } = F;
  const FASSUNG = 2; // gehört zum Schlüssel gespeicherter Figuren: bei jeder sichtbaren Änderung an den Schnitten hochzählen
  const now = () => (root.performance || Date).now();

  // ---------- Stoff aus den Angaben im Kleiderschrank ----------
  const TEX = { denim: 'denim', cord: 'cord', rib: 'rib', fine: 'fein', knit: 'strick', chunky: 'grob', twill: 'twill', wool: 'wolle', linen: 'leinen', pique: 'pique', quilt: 'nylon', wild: 'wild', leder: 'leather' };
  const blend = (a, b, t) => B.hexOf(B.rgbOf(a).map((v, i) => mix(v, B.rgbOf(b)[i], t))), hell = h => { const c = B.rgbOf(h); return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255; };
  function mat(l, fallback) {
    const c = l.stoff || {}, hex = /^#[0-9a-f]{6}$/i.test(c.hex || '') ? c.hex : '#8C877F', dark = hell(hex) < 0.32, rib = fallback === 'rib' || fallback === 'leather' && l.role !== 'shoes', fabric = rib ? fallback : TEX[c.tex] || fallback;
    return { fabric, hex, hex2: fabric === 'denim' ? blend(hex, '#CDD6E2', 0.55) : blend(hex, '#FFFFFF', dark ? 0.3 : 0.42), thread: fabric === 'denim' || l.role === 'bottom' && l.type === 'jeans' ? blend(hex, '#D9A860', 0.68) : blend(hex, dark ? '#FFFFFF' : '#000000', l.photo ? 0.06 : dark ? 0.22 : 0.16) }; // auf Fotos kennt niemand die Farbe des Fadens
  }

  // So viel Platz braucht der Kragen einer Lage unter dem Kragen darüber
  const HALS = { bund: 0.3, hemd: 1, polo: 0.8, roll: 1.2, steh: 0.7, kapuze: 1.1, vbund: 0.2 };

  /* spec: { tops: [innen … außen], outer, bottom, shoes, belt, watch, cap, beanie, scarf }, je Teil { slot, id, role, type, e, drop, ws, open,
     tucked, stoff: { hex, hex2, pat, tex, print }, ph: { key, kind } }. photos: { key: gelesenes Foto (Foto3D.read) } */
  function plan(spec, photos) {
    const pic = t => (t && t.ph && photos && photos[t.ph.key]) || null, tops = (spec.tops || []).concat(spec.outer || []).filter(Boolean).map((t, i) => { const photo = pic(t), l = Object.assign({ drop: 0, ws: -0.25, e: 1 }, t, { seed: i, photo }); l.e = Math.max(l.e, 0.45);
      // Kurze oder lange Ärmel: Das Foto weiß es besser als der Name
      if (photo && t.role === 'tee') l.type = photo.kind === 'lang' ? 'lang' : ''; else if (photo && t.role === 'polo') l.lang = photo.kind === 'lang'; else if (photo) l.kurz = photo.kind === 'kurz';
      if (t.role === 'cardigan') l.open = !!(photo && photo.open); if (t.role === 'jacket') l.zu = !!(photo && !photo.open) || (i === 0 && spec.tops.length === 1); return l; });
    const b = spec.bottom ? Object.assign({ fit: 'Regular' }, spec.bottom, { photo: pic(spec.bottom) }) : null, long = t => !(t.kurz || (t.role === 'polo' && !t.lang) || (t.role === 'tee' && t.type !== 'lang')), closed = t => ['tee', 'polo', 'knit'].includes(t.role) || (['shirt', 'overshirt', 'cardigan'].includes(t.role) && !t.open) || (t.role === 'jacket' && t.zu);
    if (b) { if (b.photo) b.kurz = b.photo.kind === 'shorts' || b.photo.hem < 160; b.bund = !tops.length || !!tops[0].tucked && !tops.slice(1).some(closed); if (b.bund && spec.belt) b.guertel = Object.assign({}, spec.belt); U.geom(b); }
    tops.forEach((l, i) => {
      const up = tops.slice(i + 1).filter(t => !t.ghost), over = up.find(closed) || null; // durch eine nur angedeutete Jacke sieht man alles darunter
      l.over = over; l.aussen = up[0] || null; l.arms = !up.some(long) || !long(l) && false; l.peek = !l.arms && l.role === 'shirt' && !l.kurz;
      const p = tops[i - 1]; if (p) l.e = Math.max(l.e, p.e + (p.wall + 0.62) / 1.28); O.geom(l); if (over) l.wall = 0.2;
    });
    // Unter Rollkragen und geschlossenem Troyer bleibt vom Kragen darunter nichts zu sehen
    tops.forEach((l, i) => { l.weg = tops.slice(i + 1).some(t => !t.ghost && closed(t) && ['roll', 'steh'].includes(t.c.collar)); }); tops.forEach((l, i) => { l.hals = tops.slice(0, i).reduce((a, t) => a + (t.weg ? 0.1 : HALS[t.c.collar] || 0), 0); });
    tops.forEach((l, i) => { l.druck = tops.slice(i + 1).filter(t => !t.ghost); }); if (b) b.druck = tops.filter(t => !t.ghost && !t.tucked);
    // Eine Kapuze hängt immer außen, auch über der Jacke
    tops.forEach((l, i) => { if (l.c.collar === 'kapuze') l.kapuze = Math.max(l.k, ...tops.slice(i + 1).filter(t => !t.ghost).map(t => t.k + 0.5)); });
    // Feld alles dessen, was unter einer Lage liegt
    tops.forEach((l, i) => { const p = tops[i - 1], sl = 0.2 + tops.slice(0, i).filter(long).length * 0.4; l.inner = (x, y, z) => { let d = F.TORSO(x, y, z); if (l.arms) d = Math.min(d, F.ARM(Math.abs(x), y, z) - sl); if (p) d = Math.min(d, p.f(x, y, z) - p.wall * (1 - 0.8 * F.sstep(147, 152, y)) - 0.28); if (b && y < 113 && !l.tucked) d = Math.min(d, b.f(x, y, z) - 0.35); return d; }; });
    return { tops, b, long, closed, spec };
  }
  // Sichtbarer Rand einer verdeckten Lage: am Ausschnitt der Lage darüber und unter ihrem Saum
  function zone(l, o) {
    const lo = o.c.band || Math.min(...o.c.hem), own = l.c.band || Math.min(...l.c.hem), tail = own < lo - 0.4 && !l.tucked;
    return (x, y, z) => { let k = -9; if (o.VX && z > 0 && y > o.c.vy - 4) k = 2.6 - (Math.abs(x) - o.VX(y)); if (y > 138) k = Math.max(k, 3.2 - o.hole(x, y, z)); if (tail) k = Math.max(k, lo + 3 - y); return k; };
  }

  // Aufträge mit geschätzter Dauer, damit sich die Arbeit gleichmäßig verteilt
  function jobs(p) {
    const { tops, b, long, spec } = p, J = [], add = (k, w, fn, l) => { const key = l && l.photo && l.ph ? l.ph.key : null; J.push({ k, w: key ? w + 4 : w, fn, key }); }, last = tops[tops.length - 1];
    const neck = tops.filter(t => !['offen', 'sakko'].includes(t.c.front)).map(t => t.c.vy || 149), arm = tops.some(long) ? 0 : tops.length ? Math.min(...tops.map(t => t.c.end)) : 146, need = { brust: tops.length ? (neck.length ? Math.max(...neck) - 5 : 110) : 80, arm, bein: b ? (b.kurz ? b.hem : 0) : 92 };
    add('puppe', 1.6, env => { const L = D.mannequin(env, need); if (!spec.shoes) L.push(U.feet(env, D.SKIN)); return L; });
    tops.forEach(l => { if (l.over) { add('lage', 1.4, env => { const L = O.build(l, Object.assign({}, env, { inner: l.inner, zone: zone(l, l.over) })); return l.peek ? L.concat(O.cuffs(l, env)) : L; }, l); return; } add('lage', l.role === 'coat' || l.role === 'winter' ? 8 : l.arms ? 6.5 : 4, env => { const L = O.build(l, Object.assign({}, env, { inner: l.inner })); return l.peek ? L.concat(O.cuffs(l, env)) : L; }, l); });
    if (b) add('hose', 5, env => U.build(b, Object.assign({}, env, { shoe: U.hit(spec.shoes) })), b);
    if (spec.shoes) add('schuhe', 1, env => U.shoes(spec.shoes, env));
    const fo = last ? last.f : F.TORSO, k = last ? Math.max(0, (last.e - 0.4) * 1.2) : 0;
    if (spec.scarf) add('schal', 1.4, env => D.scarf(spec.scarf, env, fo, k)); if (spec.beanie) add('kopf', 0.5, env => D.beanie(spec.beanie, env)); else if (spec.cap) add('kopf', 0.5, env => D.cap(spec.cap, env)); if (spec.watch) add('uhr', 0.2, env => D.watch(spec.watch, env, arm ? 92 : 87.6));
    return J;
  }
  const env = o => ({ q: !!o.quick, mat });
  // Fertige Teile übergabefertig: gepackt, Karten nur einmal
  function finish(parts, ghost) {
    const maps = [], of = (D0, w, h) => { let i = maps.findIndex(m => m.D === D0); if (i < 0) i = maps.push({ D: D0, w, h }) - 1; return i; };
    return { maps, parts: parts.map(p => { if (ghost && p.id === ghost) p.ghost = 1; const r = P.pack(p); if (p.sheet) r.naht = of(p.sheet.D, S.MW, S.MH); if (p.color) r.farbe = of(p.color.D, S.MW, S.MH); return r; }) };
  }
  const ghostOf = spec => (spec.outer && spec.outer.ghost ? spec.outer.id : null);
  const feetOf = () => [].concat(...[1, -1].map(s => { const c = S.fromFoot(0, 7, s), n = S.fromFoot(0, 8, s), l = Math.hypot(n[0] - c[0], n[1] - c[1]); return [c[0], c[1], (n[0] - c[0]) / l, (n[1] - c[1]) / l]; }));
  const kacheln = parts => { const T = {}; for (const p of parts) { const k = P.kachelOf(p.mat.fabric); if (!T[k]) T[k] = P.tile(k); } return T; };

  // Alles nacheinander, in Schritten: ohne Worker und für Tests. Jeder Schritt meldet den Anteil bis hier
  function* steps(spec, photos, o) {
    o = o || {}; const t0 = now(), p = plan(spec, photos), J = jobs(p), sum = J.reduce((a, j) => a + j.w, 0) + 2.5, parts = [], T = {}; let w = 0;
    for (const j of J) { const t = now(), L = j.fn(env(o)); for (const q of L) if (ghostOf(spec) && q.id === ghostOf(spec)) q.ghost = 1; parts.push(...L); T[j.k] = (T[j.k] || 0) + Math.round(now() - t); w += j.w; yield w / sum; }
    const t = now(); P.occlude(parts); T.verdeckung = Math.round(now() - t); yield (w + 1) / sum; const t1 = now(), tiles = kacheln(parts); T.stoffe = Math.round(now() - t1); yield (w + 2) / sum;
    const r = finish(parts, ghostOf(spec)); return Object.assign(r, { tiles, feet: feetOf(), times: Object.assign(T, { gesamt: Math.round(now() - t0) }), tris: r.parts.reduce((a, q) => a + q.I.length / 3, 0) });
  }
  const build = (spec, photos, o) => { const g = steps(spec, photos, o); let r = g.next(); while (!r.done) r = g.next(); return r.value; };

  root.Figur3D = { FASSUNG, plan, jobs, env, finish, steps, build, ghostOf, feetOf, kacheln, mat };
})(typeof window !== 'undefined' ? window : globalThis);
