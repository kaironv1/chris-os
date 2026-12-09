  // ---------- Live heart rate (2.24, K76) ----------
  // Web Bluetooth with the standard Heart Rate Service (0x180D): a fitness band or watch with heart rate sharing switched
  // on (for trackers of Google in the Google Health app) or any chest strap. Works only while the app is open; nothing leaves the phone.
  // The live samples stay in memory; S.training.active.hr keeps the running numbers, each set its peak (st.hr, st.at).
  const HRT = window.HeartRate;
  const PULSE_KEY = 'chrisos.hr';
  const pulse = { dev: null, chr: null, state: 'off', name: '', samples: [], tries: 0, user: false, timer: null, last: null, got: false };
  const btOk = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);
  const pulseNow = () => pulse.state === 'on' ? HRT.current(pulse.samples, Date.now()) : null;

  // In the session head, next to the clock
  function pulseHead() {
    const b = pulseNow();
    return `<span class="sx-hr${b ? '' : ' hidden'}" data-hr title="Puls" aria-label="Puls">${ic('heart')}<b class="num">${b || ''}</b></span>`;
  }
  // The row under the session bar: connect, connected, lost
  function pulseTool() {
    if (!btOk()) return '';
    const st = pulse.state, b = pulseNow();
    const body = st === 'on' ? `<span class="pulse-dot" aria-hidden="true">${ic('heart')}</span><span class="grow small"><b>${esc(pulse.name)}</b> verbunden${b ? ', Puls ' + b : ', warte auf den Puls'}</span><button class="btn sm ghost" data-a="hr.stop">Trennen</button>`
      : st === 'connecting' ? `<span class="pulse-dot" aria-hidden="true">${ic('heart')}</span><span class="grow small">Verbinde …</span>`
      : st === 'lost' ? `<span class="pulse-dot lost" aria-hidden="true">${ic('heart')}</span><span class="grow small">Verbindung zu ${esc(pulse.name)} weg${pulse.tries < 4 ? ', verbinde neu …' : '.'}</span><button class="btn sm" data-a="hr.connect">Neu verbinden</button>`
      : `<button class="chip" data-a="hr.connect">${ic('heart')}Puls verbinden</button><span class="small muted grow">Tracker, Uhr oder Pulsgurt per Bluetooth</span>`;
    const how = st === 'off' ? `<details class="how pulse-how"><summary>So geht’s</summary><p class="small ink2">Tracker mit Google Health: In der Google-Health-App oben links auf Verbindungen und dein Gerät tippen und das Teilen der Herzfrequenz starten. Dann hier „Puls verbinden“ und das Gerät in der Liste wählen. Ein Pulsgurt verbindet sich direkt. Der Puls bleibt auf dem Handy, und die App merkt sich je Satz den höchsten Wert.</p></details>` : '';
    return `<div class="pulse-tool" id="pulse-tool" aria-live="polite">${body}${how}</div>`;
  }
  // Repaint only the small parts; a full render on every beat would cost too much and take the focus from inputs
  function pulsePaint(full) {
    const b = pulseNow();
    document.querySelectorAll('[data-hr]').forEach(el => { el.classList.toggle('hidden', !b); const v = el.querySelector('b'); if (v) v.textContent = b || ''; });
    if (full) { const t = document.getElementById('pulse-tool'); if (t) t.outerHTML = pulseTool(); }
    pulseRestPaint();
  }
  // In the rest bar: the pulse now and the peak of the set just finished
  function pulseRestPaint() {
    const el = document.querySelector('#rest .rest-hr'); if (!el) return;
    const b = pulseNow(), L = pulse.last, end = L && L.st.done && L.st.at === L.at ? L.st.hr : null;
    el.classList.toggle('hidden', !b);
    el.textContent = b ? 'Puls\u00a0' + b + (end ? ', Satzende\u00a0' + end : '') : '';
  }
  setInterval(() => { if (pulse.state === 'on') pulsePaint(); }, 2000);

  function pulseErr(e) {
    const n = e && e.name;
    if (n === 'SecurityError') return 'Bluetooth ist für die App gesperrt. Erlaube es in den Chrome-Einstellungen der Website.';
    if (n === 'NotSupportedError') return 'Das Gerät teilt keinen Puls. Ist das Teilen der Herzfrequenz eingeschaltet?';
    if (n === 'TimeoutError') return 'Nicht gefunden. Ist das Teilen der Herzfrequenz an? Tipp noch einmal auf „Puls verbinden“.';
    return 'Die Verbindung klappt nicht. Ist das Teilen der Herzfrequenz an? Versuch es noch einmal.';
  }
  const pulseRemembered = () => { try { return JSON.parse(localStorage.getItem(PULSE_KEY) || 'null'); } catch (e) { return null; } };
  const pulseRemember = d => { try { if (d) localStorage.setItem(PULSE_KEY, JSON.stringify({ id: d.id, name: d.name || '' })); else localStorage.removeItem(PULSE_KEY); } catch (e) { /* storage blocked */ } };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), ms))]);

  async function pulseConnect() {
    if (!btOk()) { toast('Dieser Browser kann kein Bluetooth. Am Handy klappt es in Chrome.'); return; }
    if (pulse.state === 'connecting') return;
    try { if (navigator.bluetooth.getAvailability && !(await navigator.bluetooth.getAvailability())) { toast('Bluetooth ist aus. Schalte es am Handy ein.'); return; } } catch (e) { /* unknown, try anyway */ }
    pulse.user = false; pulse.tries = 0;
    let dev = pulse.dev, known = false;
    // A device allowed before needs no list, where Chrome remembers it (getDevices)
    if (!dev && navigator.bluetooth.getDevices) {
      const r = pulseRemembered();
      try { const L = r ? await navigator.bluetooth.getDevices() : []; dev = L.find(d => d.id === r.id) || null; known = !!dev; } catch (e) { dev = null; }
    }
    const fromList = !dev;
    try {
      if (!dev) dev = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
      pulse.dev = dev; pulse.name = dev.name || 'Pulsmesser';
      pulse.state = 'connecting'; pulsePaint(true);
      dev.removeEventListener('gattserverdisconnected', pulseLost);
      dev.addEventListener('gattserverdisconnected', pulseLost);
      await withTimeout(pulseAttach(), 12000);
      pulseRemember(dev);
    } catch (e) {
      // A device taken from memory that does not answer: next time the list again, maybe it is another one now
      if (!fromList) { pulse.dev = null; if (known) pulseRemember(null); }
      try { if (pulse.dev && pulse.dev.gatt.connected) pulse.dev.gatt.disconnect(); } catch (x) { /* already gone */ }
      pulse.state = 'off'; pulsePaint(true);
      if (!(e && e.name === 'NotFoundError')) toast(pulseErr(e)); // NotFoundError: the list was closed
    }
  }
  async function pulseAttach() {
    const srv = await pulse.dev.gatt.connect();
    const svc = await srv.getPrimaryService('heart_rate');
    const chr = await svc.getCharacteristic('heart_rate_measurement');
    chr.removeEventListener('characteristicvaluechanged', pulseValue);
    chr.addEventListener('characteristicvaluechanged', pulseValue);
    await chr.startNotifications();
    pulse.chr = chr; pulse.state = 'on'; pulse.tries = 0; pulse.got = false;
    pulsePaint(true);
  }
  function pulseValue(ev) {
    const r = HRT.parse(ev.target.value);
    if (!r || !HRT.plausible(r.bpm) || r.contact === false) return;
    const t = Date.now();
    pulse.samples.push({ t, b: r.bpm });
    if (pulse.samples.length > 8000) pulse.samples.splice(0, 2000);
    const a = S && S.training && S.training.active;
    if (a) a.hr = HRT.add(a.hr, t, r.bpm, a.start);
    pulsePaint(!pulse.got); pulse.got = true;
  }
  // Lost without asking for it: try again a few times (1.5, 3, 6, 12 s), then offer „Neu verbinden“
  function pulseLost() {
    pulse.chr = null;
    if (pulse.user || !S || !S.training.active) { pulse.state = 'off'; pulsePaint(true); return; }
    pulse.state = 'lost'; pulsePaint(true);
    if (pulse.tries >= 4) return;
    const wait = 1500 * Math.pow(2, pulse.tries++);
    clearTimeout(pulse.timer);
    pulse.timer = setTimeout(() => { if (pulse.dev && pulse.state === 'lost') withTimeout(pulseAttach(), 10000).catch(() => pulseLost()); }, wait);
  }
  function pulseStop() {
    pulse.user = true; clearTimeout(pulse.timer);
    try { if (pulse.chr) pulse.chr.stopNotifications().catch(() => {}); } catch (e) { /* gone */ }
    try { if (pulse.dev && pulse.dev.gatt.connected) pulse.dev.gatt.disconnect(); } catch (e) { /* gone */ }
    const was = pulse.state !== 'off';
    pulse.chr = null; pulse.state = 'off'; pulse.samples = []; pulse.last = null;
    return was;
  }
  // Ticking a set off: remember when, and its peak from the samples; 15 s later once more, because the pulse often
  // keeps rising for a few seconds after the last repetition. Undoing removes both.
  function pulseSet(a, st) {
    if (!st.done) { delete st.hr; delete st.at; return; }
    if (!pulse.samples.length) return;
    const now = Date.now(), from = HRT.setWindow(now, a.hrLast, a.start)[0];
    st.at = now; a.hrLast = now;
    const p = HRT.peak(pulse.samples, from, now);
    if (p) st.hr = p;
    pulse.last = { st, at: now };
    setTimeout(() => {
      if (!st.done || st.at !== now) return;
      const q = HRT.peak(pulse.samples, from, now + HRT.AFTER);
      if (q && q !== st.hr) { st.hr = q; if (S.training.active === a) save(true); pulseRestPaint(); }
    }, HRT.AFTER + 200);
  }
  // A set's peak in the table (on the PC; on the phone it shows in the folded line and in the rest bar)
  const setHr = st => st.done && HRT.plausible(st.hr) ? `<span class="set-hr" title="Höchster Puls in diesem Satz">${ic('heart')}${st.hr}</span>` : '';
  // For the folded line of a finished exercise: „Puls bis 152“
  function exHrText(e) { const v = e.sets.filter(x => x.done && HRT.plausible(x.hr)).map(x => x.hr); return v.length ? 'Puls bis ' + Math.max(...v) : ''; }

  Object.assign(A, {
    'hr.connect': () => pulseConnect(),
    'hr.stop': () => { pulseStop(); pulsePaint(true); toast('Puls getrennt. Das Teilen der Herzfrequenz beendest du in der App deines Trackers.'); }
  });
