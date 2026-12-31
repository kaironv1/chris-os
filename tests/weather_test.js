/* Wetter auf Heute und Ortssuche (2.36), ohne Netz: node tests/weather_test.js */
const assert = require('assert');
const W = require('../src/weather.js');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

// ---------- Erfundene Vorhersage: p, code, wind je Stunde als Funktion der Stunde seit dem ersten Tag, 0 Uhr ----------
const D = ['2026-12-31', '2027-01-01', '2027-01-02'], pad = h => String(h).padStart(2, '0');
function mk(o) {
  o = o || {}; const time = D.flatMap(d => Array.from({ length: 24 }, (_, h) => d + 'T' + pad(h) + ':00')), f = (g, v) => time.map((t, i) => (g ? g(i % 24, Math.floor(i / 24)) : v));
  return Object.assign({ hourly: { time, temperature_2m: f(o.t, 5), apparent_temperature: f(o.a, 2), precipitation_probability: f(o.p, 5), weather_code: f(o.c, 3), wind_speed_10m: f(o.w, 12), wind_gusts_10m: f(o.g, 25) },
    daily: { time: D, weather_code: o.day || [3, 3, 3], temperature_2m_max: [7.6, -0.4, 3], temperature_2m_min: [1.4, -5.6, -1], uv_index_max: [0.4, 3.4, 1], sunrise: D.map(d => d + 'T08:24'), sunset: D.map(d => d + 'T16:31'), wind_speed_10m_max: [20, 30, 10], wind_gusts_10m_max: [30, 60, 20] } }, o.x || {});
}
const at = (h, m) => new Date(2026, 11, 31, h, m || 0), day = (o, from, d) => W.day(mk(o), D[d || 0], from == null ? 7 : from), wet = (p, from, o) => W.wetText(day(Object.assign({ p }, o), from));

// 1. Regen mit Uhrzeit: Der Wert um 13 Uhr steht für 12 bis 13 Uhr
eq(wet(() => 5), 'Trocken'); eq(wet(h => (h === 14 ? 30 : 5)), 'Kaum Regen, 30 %');
eq(wet(h => (h >= 13 && h <= 17 ? 60 : 5)), 'Regen 12 bis 17 Uhr, 60 %');
eq(wet(h => (h >= 13 && h <= 17 ? 60 : 5), 14), 'Regen bis 17 Uhr, 60 %', 'es regnet schon');
eq(wet(h => (h >= 13 && h <= 17 ? 60 : 5), 17), 'Trocken', 'vorbei zählt nicht mehr');
eq(wet((h, d) => (h >= 19 || (d === 1 && h === 0) ? 45 : 0)), 'Regen ab 18 Uhr, 45 %');
eq(wet((h, d) => (h >= 8 || d ? 90 : 0)), 'Regen den ganzen Tag, 90 %'); eq(wet((h, d) => (h >= 8 || d ? 90 : 0), 19), 'Regen bis in die Nacht, 90 %');
eq(wet(h => ([9, 10, 18, 19, 20].includes(h) ? 70 : 0)), 'Regen 8 bis 10 und 17 bis 20 Uhr, 70 %');
eq(wet(h => ([9, 10, 12, 13].includes(h) ? 70 : 0)), 'Regen 8 bis 13 Uhr, 70 %', 'eine trockene Stunde dazwischen trennt nicht');
eq(wet(h => ([9, 13, 17, 21].includes(h) ? 55 : 0)), 'Zeitweise Regen 8 bis 21 Uhr, 55 %');
// Schnee und Gewitter aus den Stunden, in denen es nass wird, sonst aus dem Tag
eq(wet(h => (h >= 13 && h <= 15 ? 60 : 5), 7, { c: () => 73 }), 'Schnee 12 bis 15 Uhr, 60 %');
eq(wet(h => (h >= 13 && h <= 15 ? 60 : 5), 7, { c: h => (h === 13 ? 73 : 61) }), 'Schnee oder Regen 12 bis 15 Uhr, 60 %');
eq(wet(h => (h >= 13 && h <= 15 ? 60 : 5), 7, { c: h => (h === 14 ? 95 : 61) }), 'Gewitter 12 bis 15 Uhr, 60 %');
eq(wet(h => (h >= 13 && h <= 15 ? 60 : 5), 7, { day: [75, 3, 3] }), 'Schnee 12 bis 15 Uhr, 60 %');

// 2. Grad, Wind, Sonne, UV
eq([W.deg(-0.4), W.deg(-2.6), W.deg(7.5), W.span(1.4, 7.6), W.span(-5.6, -0.4), W.span(2.1, 2.4)], ['0°', '−3°', '8°', '1° bis 8°', '−6° bis 0°', '2°']);
eq([W.windText(14.4, 31), W.windText(14.4, 44.6), W.windText(30, 36), W.windText(22, 50, true), W.windText(null, 50)], ['Wind 14 km/h', 'Wind 14 km/h, Böen 45', 'Wind 30 km/h', 'Wind bis 22 km/h, Böen 50', '']);
eq([W.sunText({ rise: '08:24', set: '16:31' }), W.sunText(null), W.uvText(2.4), W.uvText(2.5), W.uvText(null)], ['Sonne 8:24 bis 16:31', '', '', 'UV-Index 3, Sonnenschutz', '']);
const x = day({ w: h => (h === 15 ? 28 : 10), g: h => (h === 6 ? 90 : 40) }, 7); eq([x.lo, x.hi, x.wind, x.gust, x.sun.rise, x.uv], [1.4, 7.6, 28, 40, '08:24', 0.4], 'Wind und Böen nur ab jetzt');

// 3. Jetzt: gemessen, solange es frisch ist, danach die Vorhersage dieser Stunde
const cur = { x: { current: { temperature_2m: 8.2, apparent_temperature: 4.9, weather_code: 0, is_day: 0, wind_speed_10m: 9 } }, t: h => h, a: h => h - 3, c: () => 2, w: () => 17 };
eq(W.now(mk(cur), at(6, 30).getTime(), at(7, 10)), { t: 8.2, a: 4.9, code: 0, night: true, wind: 9 });
eq(W.now(mk(cur), at(6, 30).getTime(), at(10, 40)), { t: 10, a: 7, code: 2, night: false, wind: 17 }, 'nach zwei Stunden ohne Netz');
eq(W.now(mk(cur), at(6).getTime(), at(16, 45)).night, true); eq(W.now(mk(cur), at(6).getTime(), at(8, 10)).night, true); eq(W.now(mk(cur), at(6).getTime(), new Date(2027, 0, 9, 10)), null, 'zu alt');
// Gespeichertes von vor 2.36 hat nur Temperatur, Regen und UV: Lücken fehlen einfach
const old = mk({ p: h => (h >= 13 && h <= 17 ? 60 : 5) }); ['weather_code', 'wind_speed_10m', 'wind_gusts_10m'].forEach(k => delete old.hourly[k]); ['sunrise', 'sunset', 'wind_speed_10m_max', 'wind_gusts_10m_max'].forEach(k => delete old.daily[k]);
const o = W.day(old, D[0], 7); eq([W.wetText(o), W.windText(o.wind, o.gust), W.sunText(o.sun)], ['Regen 12 bis 17 Uhr, 60 %', '', '']); eq(W.now(old, 0, at(9)), { t: 5, a: 2, code: null, night: false, wind: null });
eq(W.day(mk(), '2027-02-01', 0), null); eq(W.day(null, D[0], 0), null); eq(W.now(null, 0, at(9)), null); eq(W.wetText(null), '');
// Morgen zählt ab 6 Uhr
eq(W.wetText(W.day(mk({ p: (h, d) => (d === 1 && (h === 3 || h === 7) ? 80 : 0) }), D[1], 6)), 'Regen bis 7 Uhr, 80 %');
const u = new URL(W.url({ lat: 50.1, lon: 8.6 })); eq([u.host, u.searchParams.get('latitude'), u.searchParams.get('timezone')], ['api.open-meteo.com', '50.1', 'Europe/Berlin']); ok(/sunrise,sunset/.test(u.searchParams.get('daily')) && /is_day/.test(u.searchParams.get('current')));

// ---------- 4. Orte: viele Dörfer heißen gleich, die Gemeinde kennt der Dienst nicht als Suchwort ----------
const P = (id, name, a4, a3, a1, lat, lon, country) => ({ id, name, latitude: lat, longitude: lon, country: country || 'Deutschland', admin1: a1, admin3: a3, admin4: a4 });
const ORTE = [P(1, 'Beispieldorf', 'Musterwald', 'Nordkreis', 'Bayern', 48.1, 11.5), P(2, 'Beispieldorf', 'Mustergrund', 'Muster-Tal-Kreis', 'Hessen', 50.3, 9.4), P(3, 'Beispieldorf', 'Mußterau', 'Südkreis', 'Hessen', 50.9, 8.7), P(4, 'Beispieldorf am See', 'Seegemeinde', 'Seekreis', 'Hessen', 50.21, 8.61),
  P(5, 'Musterstadt', 'Musterstadt', 'Landkreis Musterstadt', 'Hessen', 50.2, 8.6), P(6, 'Beispieldorf', 'Bergen', null, 'Tirol', 47.3, 11.4, 'Österreich'), P(7, 'Hafenstadt', null, null, 'Hafenstadt', 38.7, -9.1, 'Portugal')];
let asked = [];
const ask = async (name, de) => { asked.push(name + (de ? ' DE' : '')); return ORTE.filter(x => W.norm(x.name).startsWith(W.norm(name)) && (!de || x.country === 'Deutschland')); }; // wie der Dienst: nur der Name des Ortes zählt
const home = { lat: 50.2, lon: 8.6 }, find = async (q, opt) => { asked = []; const r = await W.search(q, ask, opt); return r; };
(async () => {
  for (const q of ['Beispieldorf Mustergrund', 'Mustergrund Beispieldorf', 'Beispieldorf im Mustergrund', 'Beispieldorf (Mustergrund)', 'Mustergrund-Beispieldorf', 'beispieldorf, mustergrund', 'Beispieldorf Muster-Tal-Kreis']) { const r = await find(q, { near: home }); eq([r.list.map(x => x.id), r.sure], [[2], true], q); }
  eq((await find('Beispieldorf Mussterau')).list.map(x => x.id), [3], 'ß und ss sind dasselbe');
  // Ein Wort: der genaue Name zuerst, davon der nächste zu Hause, danach Ähnliche; mit Entfernung
  const r = await find('Beispieldorf', { near: home }); eq(r.list.map(x => x.id), [2, 3, 1, 6, 4]); ok(r.list[0].km > 50 && r.list[0].km < 65 && r.list[4].km <= 2, JSON.stringify(r.list.map(x => x.km)));
  eq((await find('Beispieldorf')).list.map(x => x.id), [1, 2, 3, 6, 4], 'ohne Zuhause: Deutschland zuerst, wie der Dienst sie nennt'); eq(asked, ['Beispieldorf DE', 'Beispieldorf']);
  eq((await find('Beispieldorf Hessen')).list.map(x => x.id), [2, 3, 4], 'auch das Land zählt'); eq((await find('Beispieldorf Österreich')).list.map(x => x.id), [6]);
  // Passt nichts zusammen, stehen die Orte zum ersten Wort da, das es gibt; gar nichts bleibt leer
  const s = await find('Nirgendheim Beispieldorf', { near: home }); eq([s.sure, s.name, s.list[0].id], [false, 'Beispieldorf', 2]); eq((await find('Nirgendheim')).list, []); eq((await find('Nirgendheim Nirgendwo')).list, []);
  eq((await find('Hafenstadt', { abroad: true })).list.map(x => x.id), [7]); eq((await find('  ')).list.length, (await find('')).list.length);
  // Was in den Einstellungen und auf Heute steht
  eq(ORTE.map(W.label), ['Beispieldorf (Musterwald)', 'Beispieldorf (Mustergrund)', 'Beispieldorf (Mußterau)', 'Beispieldorf am See (Seegemeinde)', 'Musterstadt (Hessen)', 'Beispieldorf (Tirol), Österreich', 'Hafenstadt, Portugal']);
  eq(ORTE.map(W.where), ['Musterwald, Nordkreis, Bayern', 'Mustergrund, Muster-Tal-Kreis, Hessen', 'Mußterau, Südkreis, Hessen', 'Seegemeinde, Seekreis, Hessen', 'Landkreis Musterstadt, Hessen', 'Bergen, Tirol, Österreich', 'Portugal']);
  eq(['Beispieldorf (Mustergrund)', 'Hafenstadt, Portugal', 'Bad Muster am See', ''].map(W.short), ['Beispieldorf', 'Hafenstadt', 'Bad Muster am See', '']);
  eq(W.words('Beispieldorf im Mustergrund, Kreis Muster-Tal'), ['Beispieldorf', 'Mustergrund', 'Muster', 'Tal']); eq(W.norm('Mußterau, Öhringen'), 'mussterau ohringen');
  ok(Math.abs(W.km({ lat: 50.11, lon: 8.68 }, { lat: 52.52, lon: 13.4 }) - 424) < 6, 'Entfernung');
  const q = new URL(W.askUrl('Bad Muster', true)); eq([q.searchParams.get('name'), q.searchParams.get('count'), q.searchParams.get('countryCode')], ['Bad Muster', '100', 'DE']);
  console.log('weather_test: ' + n + ' Prüfungen in Ordnung');
})().catch(e => { console.error(e); process.exit(1); });
