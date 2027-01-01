/* Morgen steht bereit (2.40), ohne Netz, mit erfundenem Wetter: node tests/ahead_test.js */
const assert = require('assert');
const A = require('../src/ahead.js'), E = require('../src/engine.js');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };
const D = ['2027-01-05', '2027-01-06', '2027-01-07'], pad = h => String(h).padStart(2, '0'), X = o => Object.assign({ d: D[1], k: 'buero', go: '06:45', by: 'auto', bag: [], w: { below: 3, n: 'Winterjacke' }, c: { below: 12, n: 'Mantel' } }, o);
// Werte als Funktion der Stunde des 6. Januar, negativ am Abend davor; Regen gilt für die Stunde davor
function wx(o) {
  o = o || {}; const time = D.flatMap(d => Array.from({ length: 24 }, (_, h) => d + 'T' + pad(h) + ':00')), f = (g, v) => time.map((t, i) => (g ? g(i - 24) : v));
  const t = f(o.t, 6); return { hourly: { time, temperature_2m: t, apparent_temperature: o.a ? f(o.a) : t.map(v => v - 3), precipitation_probability: f(o.p, 5), precipitation: f(o.mm, 0), weather_code: f(o.c, 3), relative_humidity_2m: f(o.rh, 70) }, daily: { time: D, temperature_2m_max: D.map(() => 8), temperature_2m_min: D.map(() => 1), weather_code: [3, 3, 3] } };
}
const look = (o, far, x) => A.look(wx(o), far ? wx(far) : null, X(x)), say = (o, far, x) => { const l = A.line(X(x), look(o, far, x), D[0]); return l && l.h + (l.b ? ': ' + l.b : ''); };

// 1. Glätte: gefrierender Regen sicher, Schnee, solange er fällt oder liegt, sonst Frost auf Nässe oder in sehr feuchter Luft
const sl = (o, a, b) => A.slip(A.hours(wx(o), D[1]), a == null ? 6 : a, b == null ? 8 : b);
eq(sl({ t: () => -3 }), '', 'kalt und trocken ist nicht glatt'); eq(sl({ t: () => -3, rh: () => 93 }), 'glatt', 'Reif'); eq(sl({ t: h => (h < 0 ? 4 : -2), mm: h => (h === -1 ? 0.8 : 0) }), 'glatt', 'Regen am Abend, Frost in der Nacht');
eq(sl({ t: h => (h < 0 ? 4 : -2), mm: h => (h === -11 ? 2 : 0) }), '', 'der Regen ist lange her'); eq(sl({ t: () => 4, mm: () => 1 }), '', 'nass, aber mild'); eq(sl({ t: () => 0, c: () => 66 }), 'eis'); eq(sl({ t: () => 5, c: () => 66 }), '');
eq(sl({ t: () => -1, c: h => (h === 2 ? 73 : 3), mm: h => (h === 2 ? 1 : 0) }), 'schnee', 'nachts geschneit'); eq(sl({ t: () => 4, c: () => 73, mm: () => 1 }), '', 'bleibt nicht liegen'); eq(sl({ t: () => 0, c: h => (h === 7 ? 67 : 73), mm: () => 1 }), 'eis', 'das Schlimmere zählt');
// 2. Scheiben kratzen nur beim Auto, das draußen steht
const kr = (o, x) => look(o, null, x).scrape; eq([kr({ t: () => -2, rh: () => 80 }), kr({ t: () => -2, rh: () => 80 }, { by: 'garage' }), kr({ t: () => -2, rh: () => 80 }, { by: 'bahn' }), kr({ t: () => -2, rh: () => 50 }), kr({ t: () => 1, rh: () => 95 }), kr({ t: () => 3, rh: () => 95 }), kr({ t: () => 1, c: h => (h === 3 ? 71 : 3), mm: h => (h === 3 ? 1 : 0) }), kr({ t: () => -2, rh: () => 80 }, { k: 'ho' })], [true, false, false, false, true, false, true, false]);
// 3. Regen: am Bürotag zählen Hin- und Rückweg, sonst steht die Uhrzeit da
const re = (p, q, x) => look({ p }, q ? { p: q } : null, x).rain; eq([re(h => (h === 7 ? 70 : 5)), re(h => (h === 12 ? 70 : 5)), re(h => (h === 18 ? 70 : 5)), re(() => 5, h => (h === 8 ? 70 : 5)), re(() => 5, h => (h === 17 ? 70 : 5)), re(() => 5, h => (h === 13 ? 70 : 5)), re(() => 90, null, { k: 'ho' })], [true, false, true, true, true, false, false]);
const we = (p, c) => look({ p, c }, null, { k: 'frei' }).wet; eq([we(h => (h >= 12 && h <= 16 ? 60 : 5)), we(() => 90), we(h => (h === 9 || h === 17 ? 60 : 5)), we(h => (h >= 12 && h <= 14 ? 60 : 5), () => 73), we(h => (h >= 12 && h <= 14 ? 60 : 5), h => (h === 13 ? 95 : 61)), we(h => (h === 3 || h === 22 ? 90 : 5)), we(() => 40)], ['Regen 11 bis 16 Uhr', 'Regen den ganzen Tag', 'zeitweise Regen 8 bis 17 Uhr', 'Schnee 11 bis 14 Uhr', 'Gewitter 11 bis 14 Uhr', '', '']);

// 4. Die Zeile
eq(say({ t: () => -2, rh: () => 93 }, { t: () => -3 }, { bag: ['Essen', 'Sporttasche'] }), 'Morgen Büro, 6:45 los: −2°, glatt möglich, Scheiben kratzen. Winterjacke, Essen und Sporttasche.');
eq(say({ t: h => 8 + h / 10 }, null, { by: 'bahn' }), 'Morgen Büro, 6:45 los: 9°. Mantel.'); eq(say({ t: () => 20 }, null, { go: '' }), 'Morgen Büro: 20°.'); eq(say({ t: () => 20, p: () => 80 }, null, { by: 'rad', bag: ['Laptop'] }), 'Morgen Büro, 6:45 los: 20°. Laptop und Regenzeug.');
eq(say({ t: h => 3 + h / 3, p: h => (h >= 12 && h <= 16 ? 60 : 5) }, null, { k: 'ho' }), 'Morgen Homeoffice: 3° bis 11°, Regen 11 bis 16 Uhr.'); eq(say({ t: () => 4 }, null, { k: 'frei', bag: ['Sporttasche'] }), 'Morgen frei: 4°. Sporttasche.');
eq(say({ t: () => -1, c: () => 73, mm: () => 1 }, null, { k: 'frei' }), 'Morgen frei: −1°, Schnee.'); eq(A.line(X(), look({}), D[1]).h, 'Heute Büro, 6:45 los', 'nach Mitternacht'); eq(A.line(X({ bag: ['Essen'] }), null, D[0]), { h: 'Morgen Büro, 6:45 los', b: 'Essen.' }, 'ganz ohne Wetter');
eq([A.line(X({ ready: 1 }), null, D[0]), A.line(X({ away: 1 }), null, D[0]), A.line(null)], [null, null, null]); eq([A.line(X({ leave: 5 }), null, D[0]), A.line(X({ leave: 1 }), null, D[0]).b, A.line(X({ leave: 0 }), null, D[0]).b], [{ h: 'Morgen Abreise', b: 'Noch 5 Dinge zu packen.' }, 'Noch ein Ding zu packen.', 'Alles ist gepackt.']);
eq([A.leaves(X()), A.leaves(X({ by: 'bahn' })), A.leaves(X({ by: '' })), A.leaves(X({ by: 'rad', go: '07:05' }))], ['Losfahren um 6:45', 'Losgehen um 6:45', 'Losfahren um 6:45', 'Losgehen um 7:05']);
// Ort nicht da, Tag nicht da, Lücken: es fehlt einfach
eq(A.look(null, null, X()), null); eq(A.look(wx(), null, X({ d: '2027-03-01' })), null); const lk = wx(); delete lk.hourly.relative_humidity_2m; delete lk.hourly.weather_code; ok(A.look(lk, null, X()).t === 6); eq(look({}, null, { fix: -5 }).coat, 'Winterjacke', 'Grad von Hand');

// 5. Dieselbe Jacke wie im Outfit: 400 zufällige Tage gegen Engine.context
let seed = 11; const rnd = k => (seed = seed * 48271 % 2147483647) % k;
for (let i = 0; i < 400; i++) {
  const b = rnd(30) - 8, s = rnd(8), c = rnd(6), h0 = wx({ t: h => b + s * Math.sin(h / 4) }), o0 = rnd(2) ? wx({ t: h => b - c + s * Math.sin(h / 4) }) : null, k = ['buero', 'ho', 'frei'][rnd(3)], S = { settings: { week: { 3: k }, winterBelow: 3, coatBelow: 12 }, wardrobe: {} }, C = E.context(S, D[1], 'smart', { home: h0, office: o0 });
  eq(A.look(h0, o0, X({ k })).coat, C.needWinter ? 'Winterjacke' : C.needCoat ? 'Mantel' : '', JSON.stringify([b, s, c, k]));
}
const u = new URL(A.url({ lat: 1, lon: 2 })); eq([u.host, u.searchParams.get('latitude'), u.searchParams.get('forecast_days')], ['api.open-meteo.com', '1', '3']);
console.log('ahead_test: ' + n + ' Prüfungen in Ordnung');
