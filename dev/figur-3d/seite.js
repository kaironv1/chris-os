/* Chris OS, Figur in 3D: Bedienung der Musterseite. Ziehen dreht, zwei Finger vergrößern und schieben, Antippen zeigt das Teil. */
{
  const $ = id => document.getElementById(id), canvas = $('figur'), stage = $('stage'), wait = $('wait'), OUTFIT = Muster3D.OUTFIT;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, night = matchMedia('(prefers-color-scheme: dark)');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  const fail = () => { wait.hidden = false; wait.textContent = 'Dieser Browser zeigt hier kein 3D. Öffne die Seite in Chrome, Edge oder Safari.'; };

  let B = null, ready = false;
  try { B = Bild3D.create(canvas); } catch (e) { console.error(e); }
  if (!B) fail(); else start();

  function start() {
    const V = B.view, P = new Map(), HOME = { yaw: -0.44, pitch: 0.07, zoom: 1, x: 0, y: 0 };
    let spin = 0, anim = null, need = true, raf = 0, last = 0, tap = null, moved = 0, soft = 1, slow = 0, fine = 0;
    const theme = () => { const t = document.documentElement.dataset.theme; V.dark = (t ? t === 'dark' : night.matches) ? 1 : 0; ask(); };
    const ask = () => { need = true; if (!raf) raf = requestAnimationFrame(frame); };
    const busy = () => P.size > 0 || anim || Math.abs(spin) > 0.03;

    function frame(t) {
      raf = 0; const dt = clamp((t - last) / 1000, 0.001, 0.05); if (busy() && t - last > 0 && t - last < 200) { slow = mix(slow, t - last, 0.12); if (slow > 30) soft = Math.max(0.55, soft - 0.03); } last = t;
      if (anim) { const k = anim.ms ? clamp((t - (anim.t0 = anim.t0 || t)) / anim.ms, 0, 1) : 1, e = 1 - Math.pow(1 - k, 3); for (const p in anim.to) V[p] = mix(anim.from[p], anim.to[p], e); if (k === 1) anim = null; need = true; }
      else if (!P.size) { if (Math.abs(spin) > 0.03) { V.yaw += spin * dt; spin *= Math.exp(-3 * dt); need = true; } else spin = 0; }
      if (need && ready) {
        need = false; const r = stage.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2.6) * (busy() ? soft : 1), w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } B.draw();
      }
      if (busy()) { fine = 1; if (!raf) raf = requestAnimationFrame(frame); } else if (fine && soft < 1) { fine = 0; ask(); }
    }
    const go = (to, ms) => { spin = 0; if (to.yaw != null) { const q = Math.PI * 2; to.yaw = V.yaw + ((to.yaw - V.yaw + Math.PI) % q + q) % q - Math.PI; } anim = { from: Object.assign({}, V), to, ms: calm ? 0 : ms, t0: 0 }; views(); ask(); };

    // Zentimeter je Bildpunkt, damit das Bild unter dem Finger bleibt
    const cm = () => { const c = B.cam(); return 2 * c.half * c.dist / stage.clientHeight; };
    const zoomAt = (z, px, py) => { const r = stage.getBoundingClientRect(), a = cm(); V.zoom = clamp(z, 1, 5); const b = cm(); V.x += (px - r.left - r.width / 2) * (a - b); V.y -= (py - r.top - r.height / 2) * (a - b); keep(); };
    const keep = () => { const k = clamp((V.zoom - 1) / 1.2, 0, 1); V.x = clamp(V.x, -34 * k, 34 * k); V.y = clamp(V.y, -92 * k, 92 * k); };
    const mid = () => { const p = [...P.values()], a = p[0], b = p[1]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };

    canvas.addEventListener('pointerdown', e => { if (!ready) return; canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); anim = null; spin = 0; moved = P.size === 1 ? 0 : 99; tap = P.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; views(); });
    canvas.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (P.size === 1) { moved += Math.hypot(dx, dy); if (moved > 6) { const k = 0.0105 / Math.sqrt(V.zoom); V.yaw += dx * k; V.pitch = clamp(V.pitch + dy * 0.0035, -0.02, 0.7); const dt = Math.max(1, e.timeStamp - p.t) / 1000; spin = mix(spin, clamp(dx * k / dt, -9, 9), 0.45); } }
      else if (P.size === 2) { const a = mid(); p.x = e.clientX; p.y = e.clientY; const b = mid(), q = cm(); V.x -= (b.x - a.x) * q; V.y += (b.y - a.y) * q; zoomAt(V.zoom * b.d / a.d, b.x, b.y); }
      p.x = e.clientX; p.y = e.clientY; p.t = e.timeStamp; ask();
    });
    const up = e => {
      const p = P.get(e.pointerId); if (!p) return; P.delete(e.pointerId);
      if (e.type === 'pointerup' && tap && moved <= 6 && e.timeStamp - tap.t < 500) { const r = canvas.getBoundingClientRect(), s = B.pick(Math.round((e.clientX - r.left) * canvas.width / r.width), Math.round((e.clientY - r.top) * canvas.height / r.height)); mark(s && s !== 'body' && s !== V.mark ? s : null); spin = 0; }
      if (e.timeStamp - p.t > 70 || calm) spin = 0; tap = null; ask();
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); if (ready) { anim = null; zoomAt(V.zoom * Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); ask(); } }, { passive: false });
    canvas.addEventListener('keydown', e => { const k = { ArrowLeft: { yaw: V.yaw - 0.35 }, ArrowRight: { yaw: V.yaw + 0.35 }, '+': { zoom: clamp(V.zoom * 1.35, 1, 5) }, '-': { zoom: clamp(V.zoom / 1.35, 1, 5) }, Home: Object.assign({}, HOME, { yaw: 0 }) }[e.key]; if (!k) return; e.preventDefault(); go(k, 260); });

    // Teile und Ansichten
    const chips = $('parts'), name = $('name'), TIP = name.textContent;
    for (const k of ['overshirt', 'tee', 'jeans', 'sneaker']) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.slot = k; b.setAttribute('aria-pressed', 'false'); b.textContent = OUTFIT[k].label; b.addEventListener('click', () => mark(V.mark === k ? null : k)); chips.append(b); }
    function mark(s) { V.mark = s; for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.slot === s)); name.textContent = s ? OUTFIT[s].label + ', ' + OUTFIT[s].hint : TIP; name.classList.toggle('tip', !s); ask(); }
    const VIEW = { vorn: 0, seite: -Math.PI / 2, hinten: Math.PI };
    for (const b of $('views').children) b.addEventListener('click', () => go(Object.assign({}, HOME, { yaw: VIEW[b.dataset.view] }), 620));
    function views() { const y = anim && anim.to.yaw != null ? anim.to.yaw : null; for (const b of $('views').children) b.setAttribute('aria-pressed', String(y != null && Math.abs(Math.cos(y - VIEW[b.dataset.view]) - 1) < 1e-3)); }

    new ResizeObserver(ask).observe(stage); night.addEventListener('change', theme); new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; }); canvas.addEventListener('webglcontextrestored', () => location.reload());

    const bar = $('bar'), show = n => { bar.style.transform = 'scaleX(' + n + ')'; };
    make(show).then(r => {
      B.load(r.parts, r); ready = true; wait.hidden = true; canvas.classList.add('on'); window.Probe = { times: r.times, tris: r.tris, view: V, busy: () => !!(busy() || raf) };
      Object.assign(V, HOME, { yaw: calm ? HOME.yaw : -1.5 }); theme(); if (!calm) go({ yaw: HOME.yaw }, 1500);
    }).catch(e => { console.error(e); fail(); });
  }

  // Bauen im Hintergrund, sonst in Schritten auf der Seite
  function make(show) {
    const here = async () => { const g = Muster3D.steps({}); let r = g.next(); while (!r.done) { show(r.value[1]); await new Promise(f => setTimeout(f, 20)); r = g.next(); } return r.value; };
    return new Promise((ok, no) => {
      let w = null; const alone = () => { if (w) w.terminate(); w = null; here().then(ok, no); };
      try {
        const code = ['js-form', 'js-schnitt', 'js-bild', 'js-muster'].map(i => $(i).textContent).join('\n;\n') + '\n;onmessage = () => { const g = Muster3D.steps({}); let r = g.next(); while (!r.done) { postMessage({ n: r.value[1] }); r = g.next(); } postMessage({ r: r.value }, Muster3D.buffers(r.value)); };';
        w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); w.onerror = e => { e.preventDefault(); alone(); }; w.onmessage = e => { if (e.data.r) { ok(e.data.r); w.terminate(); } else show(e.data.n); }; w.postMessage(0);
      } catch (e) { alone(); }
    });
  }
}
