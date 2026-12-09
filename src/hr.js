/* Live heart rate (2.24, K76): values of a Bluetooth heart rate monitor (a fitness band or watch that shares its heart
   rate, any chest strap with the standard Heart Rate Service) and what a session keeps of them. Pure logic, also
   runs in Node; the Bluetooth connection itself lives in ui-pulse.js. */
(function (root) {
  'use strict';
  const MIN = 30, MAX = 230;   // plausible beats per minute; everything else is a sensor hiccup
  const GAP = 5000;            // a gap longer than 5 s counts as 5 s in the mean, so a lost connection does not weigh in
  const AFTER = 15000;         // the pulse of a set often peaks a few seconds after the last repetition
  const BEFORE = 90000;        // a set rarely takes longer than 90 s
  const FRESH = 10000;         // a value older than 10 s is no longer shown as the current pulse

  // Heart Rate Measurement (GATT characteristic 0x2A37): a flags byte, the beats per minute as 8 or 16 bits,
  // optionally the energy expended (16 bits) and RR intervals in 1/1024 s. Returns null for broken packets.
  function parse(dv) {
    if (!dv || dv.byteLength < 2) return null;
    const f = dv.getUint8(0), wide = (f & 1) === 1;
    if (wide && dv.byteLength < 3) return null;
    const bpm = wide ? dv.getUint16(1, true) : dv.getUint8(1);
    let i = wide ? 3 : 2;
    const contact = (f & 4) ? (f & 2) === 2 : null;
    if (f & 8) i += 2;
    const rr = [];
    if (f & 16) for (; i + 1 < dv.byteLength; i += 2) rr.push(Math.round(dv.getUint16(i, true) * 1000 / 1024));
    return { bpm, contact, rr };
  }
  const plausible = b => typeof b === 'number' && isFinite(b) && b >= MIN && b <= MAX;

  // Running numbers of one session, kept in S.training.active.hr so they survive a reload of the page:
  // time-weighted sum and duration for the mean, peak, lowest value, count and one bin per minute { minute: [sum, n] }
  function add(agg, t, bpm, start) {
    if (!plausible(bpm)) return agg || null;
    const a = agg || { last: 0, wsum: 0, wdur: 0, max: 0, min: 0, n: 0, bins: {} };
    if (a.last && t > a.last) { const dt = Math.min(GAP, t - a.last); a.wsum += bpm * dt; a.wdur += dt; }
    a.last = t; a.n++;
    a.max = Math.max(a.max || 0, bpm);
    a.min = a.min ? Math.min(a.min, bpm) : bpm;
    const m = Math.max(0, Math.floor((t - (start || t)) / 60000));
    const b = a.bins[m] || (a.bins[m] = [0, 0]);
    b[0] += bpm; b[1]++;
    return a;
  }
  // What a finished session keeps: mean, peak, lowest value and one mean per minute (null where nothing came).
  // Less than 30 seconds of pulse is not worth keeping.
  function summary(agg) {
    if (!agg || !(agg.wdur >= 30000)) return null;
    const keys = Object.keys(agg.bins || {}).map(Number).filter(k => k >= 0);
    const len = keys.length ? Math.max(...keys) + 1 : 0;
    const m = Array.from({ length: len }, (_, i) => agg.bins[i] ? Math.round(agg.bins[i][0] / agg.bins[i][1]) : null);
    return { avg: Math.round(agg.wsum / agg.wdur), max: agg.max, min: agg.min, m };
  }
  // Highest value of the live samples [{ t, b }] between from and to (both in ms)
  function peak(samples, from, to) {
    let p = 0;
    for (const s of samples || []) if (s.t >= from && s.t <= to && s.b > p) p = s.b;
    return p || null;
  }
  // The window that belongs to a set ticked off at doneAt: from the end of the previous set plus its after-peak,
  // at most 90 s back and never before the start, to 15 s after ticking it off
  function setWindow(doneAt, prevDone, start) {
    const from = Math.max(start || 0, doneAt - BEFORE, prevDone ? prevDone + AFTER : 0);
    return [Math.min(from, doneAt), doneAt + AFTER];
  }
  // The latest value, if it is fresh enough to show as the current pulse
  function current(samples, now) {
    const s = samples && samples[samples.length - 1];
    return s && now - s.t <= FRESH ? s.b : null;
  }
  // Highest set pulse of a saved session and the exercise it belongs to: { hr, ex } or null
  function topSet(sess) {
    let best = null;
    for (const e of (sess && sess.entries) || []) for (const s of e.sets || []) if (plausible(s.hr) && (!best || s.hr > best.hr)) best = { hr: s.hr, ex: e.ex };
    return best;
  }

  const api = { MIN, MAX, GAP, AFTER, BEFORE, FRESH, parse, plausible, add, summary, peak, setWindow, current, topSet };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.HeartRate = api;
})(typeof window !== 'undefined' ? window : globalThis);
