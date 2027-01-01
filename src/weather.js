/* The weather on Heute, the best time to go outside (2.40) and the search for places (2.36), all from Open-Meteo. Pure logic, also runs
   in Node. */
(function (root) {
  'use strict';
  const E = root.Engine || (typeof require !== 'undefined' ? require('./engine.js') : null);

  // ---------- Forecast ----------
  const CURRENT = 'temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m';
  const HOURLY = 'temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,relative_humidity_2m,precipitation,sunshine_duration';
  const QUARTER = 'sunshine_duration,precipitation';
  const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset,wind_speed_10m_max,wind_gusts_10m_max';
  // fine: sun and rain by the quarter of an hour as well, for going outside from home
  const url = (loc, fine) => 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon + '&current=' + CURRENT + '&hourly=' + HOURLY + (fine ? '&minutely_15=' + QUARTER : '') + '&daily=' + DAILY + '&timezone=Europe%2FBerlin&forecast_days=3';
  const FRESH = 75 * 60e3; // the app fetches every 45 minutes; an older „current“ is no longer now
  const WET = 40, SURE = 20; // percent: from 40 on it is listed with its hours, below 20 it counts as dry
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const at = (a, i) => (a && i >= 0 ? num(a[i]) : null);
  const pad = n => String(n).padStart(2, '0');

  // Now: the measured value while it is fresh, later (without a connection) the forecast for this hour. Missing parts stay null.
  function now(w, got, t) {
    if (!w) return null;
    const c = w.current, ms = t.getTime();
    if (c && num(c.temperature_2m) != null && ms - got < FRESH && ms - got > -FRESH) return { t: num(c.temperature_2m), a: num(c.apparent_temperature), code: num(c.weather_code), night: c.is_day === 0, wind: num(c.wind_speed_10m) };
    const H = w.hourly || {}, d = E.iso(t), i = (H.time || []).indexOf(d + 'T' + pad(t.getHours()) + ':00'); if (i < 0) return null;
    const s = sun(w, d), hm = pad(t.getHours()) + ':' + pad(t.getMinutes());
    return { t: at(H.temperature_2m, i), a: at(H.apparent_temperature, i), code: at(H.weather_code, i), night: !!s && (hm < s.rise || hm >= s.set), wind: at(H.wind_speed_10m, i) };
  }
  function sun(w, d) {
    const D = w.daily || {}, i = (D.time || []).indexOf(d), hm = v => (typeof v === 'string' && v.length >= 16 ? v.slice(11, 16) : '');
    const rise = i >= 0 && D.sunrise ? hm(D.sunrise[i]) : '', set = i >= 0 && D.sunset ? hm(D.sunset[i]) : '';
    return rise && set ? { rise, set } : null;
  }
  // One day from the hour „from“ on: lowest and highest value of the whole day, when it gets wet, wind, sun.
  // Open-Meteo counts precipitation for the hour before: the value at 13:00 stands for 12 to 13
  function day(w, d, from) {
    const D = (w && w.daily) || {}, H = (w && w.hourly) || {}, i = (D.time || []).indexOf(d); if (i < 0) return null;
    const next = E.addDays(d, 1), R = [], codes = []; let top = 0, any = false, wind = null, gust = null;
    (H.time || []).forEach((t, k) => {
      const h = t.slice(0, 10) === d ? +t.slice(11, 13) : t === next + 'T00:00' ? 24 : -1; if (h < 0) return;
      const p = at(H.precipitation_probability, k), v = at(H.wind_speed_10m, k), g = at(H.wind_gusts_10m, k);
      if (h >= from && h < 24) { if (v != null) wind = Math.max(wind || 0, v); if (g != null) gust = Math.max(gust || 0, g); }
      if (h <= from || p == null) return;
      any = true; top = Math.max(top, p);
      if (p < WET) return;
      const c = at(H.weather_code, k); if (c != null) codes.push(c);
      const l = R[R.length - 1]; if (l && h - 1 - l[1] <= 1) l[1] = h; else R.push([h - 1, h]);
    });
    if (wind == null) wind = at(D.wind_speed_10m_max, i);
    if (gust == null) gust = at(D.wind_gusts_10m_max, i);
    const code = at(D.weather_code, i), kinds = new Set(codes.map(c => E.WMO(c).k).filter(k => /rain|snow|storm/.test(k))); if (!kinds.size && /rain|snow|storm/.test(E.WMO(code).k)) kinds.add(E.WMO(code).k);
    const kind = kinds.has('storm') ? 'Gewitter' : kinds.has('snow') ? (kinds.has('rain') ? 'Schnee oder Regen' : 'Schnee') : 'Regen';
    return { d, from, lo: at(D.temperature_2m_min, i), hi: at(D.temperature_2m_max, i), code, wet: R, top: any ? Math.round(top) : null, kind, wind, gust, sun: sun(w, d), uv: at(D.uv_index_max, i) };
  }

  // ---------- The best time to go outside (2.40) ----------
  // A day in quarters of an hour: share of sun, rain, chance of rain, degrees. All sums of Open-Meteo count for the time before the hour
  // or quarter they stand at. Without values by the quarter (kept from before 2.40, or another region) those of the hour count
  function quarters(w, d) {
    const H = (w && w.hourly) || {}, M = (w && w.minutely_15) || {}, T = H.time || [], first = (M.time || []).indexOf(d + 'T00:15'), I = [], out = [];
    for (let h = 0; h <= 24; h++) I.push(T.indexOf(h < 24 ? d + 'T' + pad(h) + ':00' : E.addDays(d, 1) + 'T00:00'));
    for (let q = 0; q < 96; q++) {
      const h = Math.floor(q / 4), i = I[h + 1], k = first < 0 ? -1 : first + q, f = (q % 4 + 0.5) / 4, x = at(M.sunshine_duration, k), y = at(H.sunshine_duration, i), r = at(M.precipitation, k), s = at(H.precipitation, i);
      const mix = a => { const u = at(a, I[h]), v = at(a, i); return u == null ? v : v == null ? u : u + (v - u) * f; };
      out.push({ m: q * 15, sun: x != null ? x / 900 : y != null ? y / 3600 : null, mm: r != null ? r : s != null ? s / 4 : 0, p: at(H.precipitation_probability, i) || 0, t: mix(H.temperature_2m), a: mix(H.apparent_temperature), g: at(H.wind_gusts_10m, i) || 0 });
    }
    return out;
  }
  const mins = s => +s.slice(0, 2) * 60 + +s.slice(3, 5), mean = L => (L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0);
  // The stretch with the largest sum: short weak moments in between do not cut it, long ones and rain (NO) do
  const NO = -99;
  function stretch(V) {
    let best = null, a = 0, sum = 0;
    V.forEach((v, i) => { if (sum <= 0) { a = i; sum = 0; } sum += v; if (!best || sum > best.sum) best = { a, b: i + 1, sum }; });
    return best && best.sum > 0 ? best : null;
  }
  const OUT = { least: 3, sun: 0.6, apart: 0.3, hot: 29, cool: 25, storm: 65 }; // quarters, shares of sun, felt degrees, km/h
  // Between sunrise and sunset, and only when it stands out from the rest of the day: sun on a grey day, dry on a wet one, cool on a hot
  // one. o: { lo, hi: earliest and latest minute, now: minute of the day }. Returns { from, to, why, t, now } or null
  function outside(w, d, o) {
    o = o || {}; const s = w ? sun(w, d) : null; if (!s) return null;
    const now = o.now || 0, lo = Math.max(o.lo || 0, Math.ceil(mins(s.rise) / 15) * 15, Math.floor(now / 15) * 15), hi = Math.min(o.hi || 1440, Math.floor(mins(s.set) / 15) * 15);
    const Q = quarters(w, d).filter(x => x.m >= lo && x.m < hi && x.t != null), bad = x => x.p >= WET || x.mm >= 0.1 || x.g >= OUT.storm; if (Q.length < OUT.least) return null;
    const give = (r, why) => { const L = r ? Q.slice(r.a, r.b) : []; while (L.length && bad(L[0])) L.shift(); while (L.length && bad(L[L.length - 1])) L.pop();
      if (L.length < OUT.least) return null;
      const from = L[0].m, to = L[L.length - 1].m + 15; return to - Math.max(now, from) < 30 ? null : { from, to, why, t: mean(L.map(x => x.t)), now: from <= now, end: to >= hi }; };
    if (Math.max(...Q.map(x => (x.a == null ? x.t : x.a))) >= OUT.hot) return give(stretch(Q.map(x => (bad(x) ? NO : (x.a == null ? x.t : x.a) > OUT.cool ? -2 : 1))), 'kühl');
    if (Q.every(x => x.sun != null)) {
      const r = stretch(Q.map(x => (bad(x) ? NO : x.sun - 0.5)));
      if (r) { const A = mean(Q.slice(r.a, r.b).map(x => x.sun)), B = Q.filter((x, i) => i < r.a || i >= r.b); if (A >= OUT.sun && B.length >= OUT.least && mean(B.map(x => x.sun)) <= A - OUT.apart) { const g = give(r, 'sonne'); if (g) return g; } }
    }
    return Q.filter(bad).length >= Q.length * 0.4 ? give(stretch(Q.map(x => (bad(x) ? NO : 1 - x.p / 100))), 'trocken') : null;
  }

  // ---------- In words ----------
  const deg = v => { const n = Math.round(v); return (n < 0 ? '−' + -n : String(n === 0 ? 0 : n)) + '°'; };
  const span = (lo, hi) => (lo == null || hi == null ? '' : deg(lo) === deg(hi) ? deg(lo) : deg(lo) + ' bis ' + deg(hi));
  const hm = s => s.replace(/^0/, '');
  const list = L => (L.length > 1 ? L.slice(0, -1).join(', ') + ' und ' + L[L.length - 1] : L.join(''));
  // „Regen 12 bis 17 Uhr, 60 %“; three and more spells become one („zeitweise“)
  function wetText(x) {
    if (!x || x.top == null) return '';
    if (!x.wet.length) return x.top < SURE ? 'Trocken' : 'Kaum ' + (x.kind === 'Schnee' ? 'Schnee' : 'Regen') + ', ' + x.top + ' %';
    const many = x.wet.length > 2, R = many ? [[x.wet[0][0], x.wet[x.wet.length - 1][1]]] : x.wet, tail = ', ' + x.top + ' %', name = many ? 'Zeitweise ' + x.kind : x.kind;
    if (R.length === 1 && R[0][0] <= x.from && R[0][1] >= 24) return name + (x.from >= 17 ? ' bis in die Nacht' : ' den ganzen Tag') + tail;
    const one = ([a, b]) => (a <= x.from ? 'bis ' + b : b >= 24 ? 'ab ' + a : a + ' bis ' + b);
    return name + ' ' + list(R.map(one)) + ' Uhr' + tail;
  }
  // Gusts only when they are felt: from 35 km/h and clearly above the wind itself
  function windText(v, gust, most) {
    if (v == null) return '';
    const w = Math.round(v), g = gust == null ? 0 : Math.round(gust);
    return 'Wind ' + (most ? 'bis ' : '') + w + ' km/h' + (g >= 35 && g >= w + 10 ? ', Böen ' + g : '');
  }
  const sunText = s => (s ? 'Sonne ' + hm(s.rise) + ' bis ' + hm(s.set) : '');
  // „Raus von 13:30 bis 15:45 Uhr, Sonne, 6°“, while it lasts „Jetzt raus, bis 15:45 Uhr Sonne, 6°“
  const clock = m => Math.floor(m / 60) + (m % 60 ? ':' + pad(m % 60) : '');
  function outText(x) {
    if (!x) return '';
    if (x.why === 'kühl') return (x.now ? 'Jetzt raus, bis ' + clock(x.to) + ' Uhr ist es kühl' : x.end ? 'Raus ab ' + clock(x.from) + ' Uhr, dann wird es kühler' : 'Raus von ' + clock(x.from) + ' bis ' + clock(x.to) + ' Uhr, da ist es noch kühl') + ', ' + deg(x.t);
    const what = x.why === 'sonne' ? 'Sonne' : 'trocken';
    return x.now ? 'Jetzt raus, bis ' + clock(x.to) + ' Uhr ' + what + ', ' + deg(x.t) : 'Raus von ' + clock(x.from) + ' bis ' + clock(x.to) + ' Uhr, ' + what + ', ' + deg(x.t);
  }
  const uvText = v => (v != null && Math.round(v) >= 3 ? 'UV-Index ' + Math.round(v) + ', Sonnenschutz' : '');

  // ---------- Places ----------
  // Many villages share a name, and the service knows only the name of the place itself, not its community. So the app asks for a hundred
  // places, first in Germany, then everywhere, and looks for the other words in community, district, state and country.
  const FILL = new Set('im in am an der die das den dem bei ob vor von vom zu zum zur auf unter und kreis landkreis stadt ortsteil ot'.split(' '));
  const norm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').replace(/[^a-z0-9]+/g, ' ').trim();
  const words = q => { const L = String(q || '').split(/[\s,;()\/\-]+/).filter(w => w.length > 2 && !FILL.has(w.toLowerCase())); return L.filter((w, i) => L.findIndex(x => norm(x) === norm(w)) === i); };
  const hay = x => ' ' + [x.name, x.admin4, x.admin3, x.admin2, x.admin1, x.country, ...(x.postcodes || [])].map(norm).join(' ');
  const same = (a, b) => norm(a) === norm(b);
  function km(a, b) {
    const r = v => v * Math.PI / 180, s = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  const askUrl = (name, de) => 'https://geocoding-api.open-meteo.com/v1/search?count=100&language=de&format=json' + (de ? '&countryCode=DE' : '') + '&name=' + encodeURIComponent(name);
  // Community, district, state and, abroad, the country; what repeats the name of the place is left out
  function where(x) {
    const out = [];
    [x.admin4, x.admin3, x.admin1, x.country === 'Deutschland' ? '' : x.country].forEach(v => { if (v && !norm(v).startsWith(norm(x.name)) && !out.some(o => same(o, v))) out.push(v); });
    return (out.length ? out : [x.country || '']).join(', ');
  }
  // The name kept in the settings: with the community where there is one, otherwise with the state
  function label(x) {
    const abroad = x.country && x.country !== 'Deutschland', of = [abroad ? '' : x.admin4, x.admin1].find(v => v && !norm(v).startsWith(norm(x.name)));
    return x.name + (of ? ' (' + of + ')' : '') + (abroad ? ', ' + x.country : '');
  }
  const short = n => String(n || '').replace(/\s*\(.*$/, '').replace(/,.*$/, '');
  // ask(name, de) → list of places. o.near: { lat, lon }, the closest first (the office lies near home); o.abroad: the whole world first (trips)
  async function search(q, ask, o) {
    o = o || {}; q = String(q || '').trim();
    const get = async name => {
      const [de, all] = await Promise.all([ask(name, true), ask(name, false)]), seen = new Set(), out = [];
      (o.abroad ? [all, de] : [de, all]).forEach(L => (L || []).forEach(x => { const k = x.id != null ? x.id : x.latitude + ',' + x.longitude; if (!seen.has(k)) { seen.add(k); out.push(x); } }));
      return out;
    };
    const order = (L, name) => {
      const n = norm(name), d = x => (o.near ? km(o.near, { lat: x.latitude, lon: x.longitude }) : 0), M = L.map((x, i) => ({ x, i, e: same(x.name, n) ? 0 : 1, d: d(x) }));
      return M.sort((a, b) => a.e - b.e || a.d - b.d || a.i - b.i).map(m => (o.near ? Object.assign({ km: Math.round(m.d) }, m.x) : m.x));
    };
    const W = words(q), L = await get(q);
    if (L.length || W.length < 2) return { list: order(L, q), name: q, sure: true };
    let first = null;
    for (const w of W) {
      const P = await get(w), rest = W.filter(x => x !== w).map(norm), hit = P.filter(x => rest.every(r => r.split(' ').every(p => hay(x).includes(' ' + p))));
      if (hit.length) return { list: order(hit, w), name: w, sure: true };
      if (P.length && !first) first = { list: order(P, w), name: w, sure: false };
    }
    return first || { list: [], name: q, sure: true };
  }

  const api = { url, now, day, quarters, outside, outText, clock, deg, span, wetText, windText, sunText, uvText, norm, words, km, askUrl, where, label, short, search };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Weather = api;
})(typeof window !== 'undefined' ? window : globalThis);
