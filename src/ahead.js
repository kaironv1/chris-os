/* Morgen steht bereit (2.40): what the next morning asks for, in words. The app shows it on the page „Morgen“, the service worker (embedded
   there at build time) puts it under the last reminder of the evening, with weather fetched at that moment. Pure logic, also in Node. */
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5), show = t => String(+t.slice(0, 2)) + t.slice(2);
  const deg = v => { const n = Math.round(v); return (n < 0 ? '−' + -n : String(n === 0 ? 0 : n)) + '°'; };
  const list = L => (L.length > 1 ? L.slice(0, -1).join(', ') + ' und ' + L[L.length - 1] : L.join(''));
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  // How he gets to the office. Only a car that stands outside has to be scraped free
  const BY = [['auto', 'Auto, steht draußen'], ['garage', 'Auto, steht in der Garage'], ['bahn', 'Bahn oder Bus'], ['rad', 'Rad'], ['fuss', 'Zu Fuß']];
  const DRIVE = ['auto', 'garage', ''];
  const url = p => 'https://api.open-meteo.com/v1/forecast?latitude=' + p.lat + '&longitude=' + p.lon + '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,relative_humidity_2m&timezone=Europe%2FBerlin&forecast_days=3';

  // ---------- The hours around a morning ----------
  // By the hour of the day d; negative ones belong to the evening before. Rain is the sum of the hour before
  function hours(w, d) {
    const H = (w && w.hourly) || {}, T = H.time || [], L = {}, y = addDays(d, -1);
    T.forEach((t, i) => {
      const day = t.slice(0, 10), h = +t.slice(11, 13) + (day === d ? 0 : day === y ? -24 : NaN); if (isNaN(h)) return;
      const v = k => num((H[k] || [])[i]); L[h] = { t: v('temperature_2m'), a: v('apparent_temperature'), p: v('precipitation_probability') || 0, mm: v('precipitation') || 0, c: v('weather_code'), rh: v('relative_humidity_2m') };
    });
    return L;
  }
  const span = (L, a, b) => { const out = []; for (let h = Math.floor(a); h <= b; h++) if (L[h] && L[h].t != null) out.push(Object.assign({ h }, L[h])); return out; };
  function at(L, k, m) { const h = Math.floor(m / 60), x = L[h], y = L[h + 1], f = (m % 60) / 60; if (!x || x[k] == null) return null; return y && y[k] != null ? x[k] + (y[k] - x[k]) * f : x[k]; }
  const mean = (L, k) => { const v = L.map(x => x[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  // ---------- Slippery? ----------
  const FREEZE = [56, 57, 66, 67], SNOW = [71, 73, 75, 77, 85, 86];
  // Freezing rain for certain; snow while it falls or lies; otherwise frost on what was wet before or in very damp air
  function slip(L, a, b) {
    let s = '';
    span(L, a, b).forEach(x => {
      const before = span(L, x.h - 10, x.h), wet = before.reduce((n, y) => n + y.mm, 0);
      if (FREEZE.includes(x.c) && x.t <= 2) s = 'eis';
      else if (s !== 'eis' && x.t <= 1.5 && before.some(y => SNOW.includes(y.c) && y.mm > 0)) s = 'schnee';
      else if (!s && x.t <= 1 && (wet >= 0.2 || x.rh >= 90)) s = 'glatt';
    });
    return s;
  }
  const SLIP = { eis: 'Eisglätte', schnee: 'Schnee', glatt: 'glatt möglich' };
  // Frost on the windscreen: a clear or damp night around zero, or snow on it
  const frost = (L, m) => span(L, -3, m / 60).some(x => (x.t <= 0 && x.rh >= 75) || (x.t <= 1.5 && x.rh >= 92) || (x.t <= 1.5 && SNOW.includes(x.c) && x.mm > 0));
  // „Regen 11 bis 16 Uhr“ between seven and twenty, from 50 percent on
  function wet(L) {
    const W = span(L, 8, 20).filter(x => x.p >= 50); if (!W.length) return '';
    const a = W[0].h - 1, b = W[W.length - 1].h, name = W.every(x => SNOW.includes(x.c)) ? 'Schnee' : W.some(x => x.c >= 95) ? 'Gewitter' : 'Regen';
    return b - a >= 11 ? name + ' den ganzen Tag' : (W.length < (b - a) * 0.6 ? 'zeitweise ' : '') + name + ' ' + a + ' bis ' + b + ' Uhr';
  }

  // ---------- The morning ----------
  // home, office: answers of Open-Meteo. x, a day from the app: { d, k: buero|ho|frei, go: „06:45“, by, bag: [what to take], w, c: { below, n:
  // name of winter jacket and coat }, fix: degrees set by hand, ready, away, leave }
  function look(home, office, x) {
    const L = hours(home, x.d), go = x.k === 'buero' ? mins(x.go || '07:00') : 480, h = go / 60; if (!span(L, 6, 20).length) return null;
    const O = x.k === 'buero' && office ? hours(office, x.d) : null, far = O && span(O, 6, 20).length ? O : null, S1 = slip(L, h - 1, h + 1), S2 = far ? slip(far, h, h + 2) : '', rank = ['', 'glatt', 'schnee', 'eis'];
    // The jacket by the same rule as the outfit (Engine.context): the colder of the way there and back
    const m = mean(span(L, 7, 9), 'a'), day = mean(span(L, 9, 18), 'a'), eve = far ? mean(span(far, 17, 19), 'a') : null, out = x.fix != null ? x.fix : Math.min(...[m, far ? eve : day].filter(v => v != null));
    const way = span(L, h, h + 1.3).concat(far ? span(far, h, h + 2).concat(span(far, 16, 19)) : x.k === 'buero' ? span(L, 16, 19) : []), T = span(L, 0, 23).map(y => y.t);
    return { t: at(L, 't', go), a: at(L, 'a', go), lo: Math.min(...T), hi: Math.max(...T), slip: rank[Math.max(rank.indexOf(S1), rank.indexOf(S2))], scrape: x.k === 'buero' && x.by === 'auto' && frost(L, go),
      wet: wet(L), rain: x.k === 'buero' && Math.max(0, ...way.map(y => y.p)) >= 50, coat: x.w && out < x.w.below ? x.w.n : x.c && out < x.c.below ? x.c.n : '' };
  }
  const bag = (x, W) => (x.bag || []).concat(W && W.rain ? [x.by === 'rad' ? 'Regenzeug' : 'Schirm'] : []);
  // „−2°, glatt möglich, Scheiben kratzen“ when he leaves the house, otherwise „3° bis 11°, Regen 11 bis 16 Uhr“
  function facts(x, W) {
    if (!W) return [];
    const ice = W.slip ? [SLIP[W.slip]] : [];
    return x.k === 'buero' ? [W.t == null ? '' : deg(W.t)].concat(ice, W.scrape ? ['Scheiben kratzen'] : []).filter(Boolean) : [deg(W.lo) === deg(W.hi) ? deg(W.lo) : deg(W.lo) + ' bis ' + deg(W.hi)].concat(W.wet ? [W.wet] : [], ice);
  }
  const KIND = { buero: 'Büro', ho: 'Homeoffice', frei: 'frei' };
  const leaves = x => (DRIVE.includes(x.by || '') ? 'Losfahren' : 'Losgehen') + ' um ' + show(x.go);
  // The second line of the evening message in two parts, { h: „Morgen Büro, 6:45 los“, b: „−2°, glatt möglich. Winterjacke und Essen.“ }, or null.
  // today: the day it is shown, after midnight the morning is no longer „morgen“
  function line(x, W, today) {
    if (!x || x.ready || x.away) return null;
    const when = x.d === today ? 'Heute' : 'Morgen';
    if (x.leave != null) return { h: when + ' Abreise', b: x.leave > 0 ? 'Noch ' + (x.leave === 1 ? 'ein Ding' : x.leave + ' Dinge') + ' zu packen.' : 'Alles ist gepackt.' };
    const B = bag(x, W), take = (W && W.coat && x.k === 'buero' ? [W.coat] : []).concat(B);
    return { h: when + ' ' + KIND[x.k] + (x.k === 'buero' && x.go ? ', ' + show(x.go) + ' los' : ''), b: [facts(x, W).join(', '), list(take)].filter(Boolean).map(s => s + '.').join(' ') };
  }

  const api = { BY, url, hours, slip, SLIP, frost, wet, look, bag, facts, KIND, leaves, line, show, list, addDays, iso };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ahead = api;
})(typeof window !== 'undefined' ? window : globalThis);
