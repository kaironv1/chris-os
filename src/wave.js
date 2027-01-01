/* Erkältungswelle (2.40): how many people have just caught a cold, from the open weekly figures of the Robert Koch-Institut (GrippeWeb,
   CC BY 4.0). One public file, the same for everybody: the app reads it, nothing goes out. Pure logic, also runs in Node. */
(function (root) {
  'use strict';
  const E = root.Engine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const SRC = 'https://raw.githubusercontent.com/robert-koch-institut/GrippeWeb_Daten_des_Wochenberichts/main/GrippeWeb_Daten_des_Wochenberichts.tsv';
  const PAGE = 'https://github.com/robert-koch-institut/GrippeWeb_Daten_des_Wochenberichts';
  const BACK = 4; // winters to compare with
  // Key, name in the file, name here, the states in it (Kontextmaterialien/GrippeWeb_Zuordung_Regionen.tsv), towns to tell a place by its coordinates
  const REGIONS = [
    { k: 'de', f: 'Bundesweit', l: 'Ganz Deutschland', in: 'in Deutschland', of: '', at: '' },
    { k: 'nord', f: 'Norden (West)', l: 'Nord', in: 'in der Region Nord', of: 'Bremen, Hamburg, Niedersachsen, Schleswig-Holstein', at: '53.55,9.99 53.08,8.80 52.37,9.73 54.32,10.13 54.78,9.43 53.87,10.69 53.14,8.21 52.28,8.05 51.53,9.93 52.27,10.52 53.37,7.21 53.87,8.70 53.25,10.41 52.52,7.32 52.96,10.57' },
    { k: 'mitte', f: 'Mitte (West)', l: 'Mitte', in: 'in der Region Mitte', of: 'Hessen, Nordrhein-Westfalen, Rheinland-Pfalz, Saarland', at: '50.94,6.96 51.23,6.78 51.51,7.47 51.96,7.63 52.02,8.53 50.78,6.08 50.87,8.02 51.72,8.75 50.11,8.68 51.31,9.49 50.55,9.68 50.81,8.77 49.87,8.65 50.00,8.27 50.36,7.59 49.75,6.64 49.44,7.77 49.24,6.99 51.77,9.38 51.84,6.61 49.66,8.99 50.29,9.11' },
    { k: 'sued', f: 'Sueden', l: 'Süd', in: 'in der Region Süd', of: 'Baden-Württemberg, Bayern', at: '48.78,9.18 49.49,8.47 49.01,8.40 47.99,7.85 47.66,9.18 48.40,9.99 49.14,9.22 48.14,11.58 49.45,11.08 49.79,9.95 49.98,9.15 48.37,10.90 49.02,12.10 48.57,13.43 50.32,11.92 49.95,11.58 47.73,10.32 49.89,10.89 47.49,11.10 49.62,9.66' },
    { k: 'ost', f: 'Osten', l: 'Ost', in: 'in der Region Ost', of: 'Berlin, Brandenburg, Mecklenburg-Vorpommern, Sachsen, Sachsen-Anhalt, Thüringen', at: '52.52,13.40 51.34,12.37 51.05,13.74 50.83,12.92 50.98,11.03 50.93,11.59 50.61,10.69 50.97,10.32 52.13,11.62 51.48,11.97 52.61,11.86 54.09,12.10 53.63,11.40 53.56,13.26 54.31,13.09 51.76,14.33 52.34,14.55 51.15,14.99 51.50,10.79 50.49,12.14 52.85,11.15 51.90,11.05' }
  ];
  const region = k => REGIONS.find(r => r.k === k) || REGIONS[0];
  // The region a place lies in, by the nearest town; farther than 120 km from all of them it is abroad and the whole country counts
  function regionAt(p) {
    if (!p || p.lat == null || p.lon == null) return 'de';
    let best = 'de', d = 120;
    REGIONS.forEach(r => r.at.split(' ').filter(Boolean).forEach(t => { const [a, b] = t.split(',').map(Number), km = Math.hypot((a - p.lat) * 111, (b - p.lon) * 111 * Math.cos(p.lat * Math.PI / 180)); if (km < d) { d = km; best = r.k; } }));
    return best;
  }

  // ---------- Weeks: „2026-W51“ ----------
  const monday = w => { const y = +w.slice(0, 4), d = E.weekStart(y + '-01-04'); return E.addDays(d, 7 * (+w.slice(6) - 1)); };
  const sunday = w => E.addDays(monday(w), 6);
  const weekOf = d => { const th = E.addDays(E.weekStart(d), 3); return th.slice(0, 4) + '-W' + String(E.isoWeek(d)).padStart(2, '0'); };
  // A winter begins with week 40. Weeks of different winters are compared by their place in it
  const start = y => monday(y + '-W40');
  const winter = w => (+w.slice(6) >= 40 ? +w.slice(0, 4) : +w.slice(0, 4) - 1);
  const place = w => E.diffDays(start(winter(w)), monday(w)) / 7;
  const COLD = 33; // week 40 to week 20
  // The figures come out on Thursday for the week before: the newest week there can be on a day
  const newest = d => weekOf(E.addDays(E.weekStart(d), E.weekday(d) === 0 || E.weekday(d) >= 4 ? -7 : -14));

  // ---------- The file ----------
  // Only new respiratory infections (ARE) of all ages per region, and of the youngest in the whole country; the last winters, nothing before
  function parse(text) {
    const L = String(text || '').split(/\r?\n/), h = (L.shift() || '').split('\t'), [ill, age, reg, week, inc] = ['Erkrankung', 'Altersgruppe', 'Region', 'Kalenderwoche', 'Inzidenz'].map(k => h.indexOf(k));
    if (Math.min(ill, age, reg, week, inc) < 0) return null;
    const by = {}, R = {}; REGIONS.forEach(r => { by[r.f] = r.k; R[r.k] = {}; }); R.kind = {};
    L.forEach(l => {
      const c = l.split('\t'), v = +c[inc], w = c[week]; if (c[ill] !== 'ARE' || !/^\d{4}-W\d\d$/.test(w || '') || !(v > 0)) return;
      const k = c[age] === '00+' ? by[c[reg]] : c[age] === '0-4' && c[reg] === 'Bundesweit' ? 'kind' : ''; if (k) R[k][w] = Math.round(v);
    });
    const all = Object.keys(R.de).sort(), last = all[all.length - 1]; if (all.length < 60) return null;
    const W = all.filter(w => winter(w) >= winter(last) - BACK);
    return { v: 1, week: last, W, R: Object.fromEntries(Object.entries(R).map(([k, x]) => [k, W.map(w => x[w] || null)])) };
  }
  const ok = D => !!(D && D.v === 1 && D.week && Array.isArray(D.W) && D.W.length && D.R && D.R.de);

  // ---------- How high it stands ----------
  const WORD = { 3: 'sehr hoch', 2: 'hoch', 1: 'mittel', 0: 'niedrig' };
  // Against all cold weeks (October to May) of the winters before: among the highest tenth, the highest third, the lowest third
  function level(D, k) {
    if (!ok(D)) return null;
    const S = D.R[k] && D.R[k][D.W.length - 1] ? D.R[k] : D.R.de, n = D.W.length - 1, v = S[n], y = winter(D.week), base = S.filter((x, i) => x && winter(D.W[i]) < y && place(D.W[i]) < COLD).sort((a, b) => a - b); if (!v || base.length < 30) return null;
    const share = base.filter(x => x < v).length / base.length, lv = share >= 0.9 ? 3 : share >= 0.67 ? 2 : share >= 0.33 ? 1 : 0, p = S[n - 1];
    return { k: S === D.R.de ? 'de' : k, week: D.week, v, share, lv, word: WORD[lv], trend: !p ? null : v > p * 1.1 ? 1 : v < p * 0.9 ? -1 : 0, kid: (D.R.kind || [])[n] || null };
  }
  // News counts for three weeks; over the holidays the file pauses
  const fresh = (D, today) => ok(D) && E.diffDays(sunday(D.week), today) <= 21;
  // Worth asking again? With nothing kept, or when a newer week must be out by now; after a try not for twelve hours
  const stale = (D, today, now) => !(D && D.at && now - D.at < 12 * 36e5) && (!ok(D) || D.week < newest(today));

  // ---------- In words ----------
  const NTH = ',,Zweite,Dritte,Vierte,Fünfte,Sechste,Siebte,Achte,Neunte,Zehnte,Elfte,Zwölfte,Dreizehnte,Vierzehnte,Fünfzehnte,Sechzehnte,Siebzehnte,Achtzehnte,Neunzehnte,Zwanzigste'.split(',');
  const nth = v => { const n = Math.max(2, Math.round(1e5 / v)); return n < NTH.length ? 'jeder ' + NTH[n] : 'einer von ' + n; };
  const pct = v => E.fmtNum(v / 1000, 1) + '\u00a0%';
  const day = d => E.parse(d).getDate() + '. ' + E.MON[E.parse(d).getMonth()];
  const short = L => 'Zuletzt war etwa ' + nth(L.v) + ' neu erkältet.';
  function text(L) {
    const t = L.trend == null ? '' : ' Das ' + (L.trend > 0 ? 'sind mehr als' : L.trend < 0 ? 'sind weniger als' : 'ist etwa so viel wie') + ' in der Woche davor.';
    return 'In der Woche bis ' + day(sunday(L.week)) + ' war ' + region(L.k).in + ' etwa ' + nth(L.v) + ' neu erkältet' + (L.kid ? ', bei Kindern bis vier Jahre bundesweit etwa ' + nth(L.kid).replace('jeder ', 'jedes ') : '') + '.' + t;
  }

  // ---------- The curve: this winter against the range of the last ones ----------
  // [{ i: week of the winter, w, v, lo, hi }], from October to May, in summer on to the newest week
  function curve(D, k) {
    if (!ok(D)) return [];
    const S = (D.R[k] || []).some(Boolean) ? D.R[k] : D.R.de, y = winter(D.week), last = place(D.week), out = [], first = start(y);
    for (let i = 0; i <= Math.max(COLD, last); i++) out.push({ i, d: E.addDays(first, 7 * i + 6), v: null, lo: null, hi: null });
    D.W.forEach((w, n) => { const o = out[place(w)], v = S[n]; if (!o || !v) return; if (winter(w) === y) o.v = v; else { o.lo = o.lo == null ? v : Math.min(o.lo, v); o.hi = o.hi == null ? v : Math.max(o.hi, v); } });
    return out;
  }

  // ---------- Two things that count this week, from his own entries: sleep first, then what has worked ----------
  const DO = { trinken: 'Viel trinken', tee: 'Tee oder Warmes trinken', nase_extra: 'Die Nase extra spülen', gurgeln: 'Mit Salzwasser gurgeln', warm: 'Warm einpacken', essen: 'Gesund essen' };
  function tips(S, today, H) {
    const P = S.health.profile || {}, M = S.health.measures || [], sd = H.sleepDebt(S, today), bed = H.bedtime(S).replace(/^0/, ''), out = [], h = n => E.fmtNum(n, 1);
    out.push(sd.nights >= 2 && sd.debt >= 2 ? { k: 'schlaf', t: 'Heute bis ' + bed + ' Uhr ins Bett', s: 'Dir fehlen ' + h(sd.debt) + ' h Schlaf aus ' + sd.nights + ' Nächten' + ((P.triggers || []).includes('schlaf') ? ', bei dir der häufigste Auslöser' : '') }
      : { k: 'schlaf', t: 'Genug schlafen', s: 'Bettzeit ' + bed + ' Uhr, Ziel ' + h(sd.target) + ' h' });
    const shot = (S.health.vorsorge || []).find(v => v.season && H.vorsorgeDue(S, v, today).state === 'faellig');
    if (shot) out.push({ k: 'impfung', t: shot.name + ' ist fällig', s: 'Der Schutz baut sich in etwa zwei Wochen auf', href: '#/koerper/arzt/dr-vs' });
    const best = H.measureStats(S, H.episodes(S, today)).find(x => DO[x.m.id] && x.n >= 2 && x.rate >= 0.5);
    if (best) out.push({ k: best.m.id, t: DO[best.m.id], s: 'hat bei dir ' + best.ok + ' von ' + best.n + ' Mal geholfen' });
    const own = ['nase_extra', 'trinken', 'gurgeln', 'tee', 'warm'].find(id => (P.measures || []).includes(id) && M.some(m => m.id === id) && !(best && best.m.id === id));
    if (own) out.push({ k: own, t: DO[own], s: 'eine deiner Maßnahmen' });
    out.push({ k: 'haende', t: 'Hände waschen, sobald du heimkommst', s: 'rät das Robert Koch-Institut' });
    return out.slice(0, 2);
  }

  const api = { SRC, PAGE, REGIONS, region, regionAt, monday, sunday, weekOf, winter, place, newest, parse, ok, level, fresh, stale, nth, pct, short, text, curve, tips };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Wave = api;
})(typeof window !== 'undefined' ? window : globalThis);
