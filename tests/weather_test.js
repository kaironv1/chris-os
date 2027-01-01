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
const u = new URL(W.url({ lat: 51.3, lon: 9.5 })); eq([u.host, u.searchParams.get('latitude'), u.searchParams.get('timezone')], ['api.open-meteo.com', '51.3', 'Europe/Berlin']); ok(/sunrise,sunset/.test(u.searchParams.get('daily')) && /is_day/.test(u.searchParams.get('current')));

// 3b. Rausgehen (2.40): nur, wenn es sich vom Rest des Tages abhebt. sun und mm je Viertelstunde als Funktion ihrer Startminute
const Q = (o, k) => { const d = D[k || 0], w = mk(Object.assign({ t: h => 4 + h / 4, a: h => 1 + h / 4 }, o)), T = []; for (let q = 1; q <= 96; q++) T.push(q < 96 ? d + 'T' + pad(Math.floor(q / 4)) + ':' + pad(q % 4 * 15) : D[(k || 0) + 1] + 'T00:00');
  w.minutely_15 = { time: T, sunshine_duration: T.map((t, i) => 900 * (o.sun ? o.sun(i * 15) : 0)), precipitation: T.map((t, i) => (o.mm ? o.mm(i * 15) : 0)) }; return w; };
const H = (h, m) => h * 60 + (m || 0), between = (a, b) => m => (m >= a && m < b ? 1 : 0), out = (o, p, k) => W.outside(Q(o, k), D[k || 0], p), say = (o, p, k) => W.outText(out(o, p, k));
eq(say({ sun: between(H(13, 30), H(15, 45)) }), 'Raus von 13:30 bis 15:45 Uhr, Sonne, 8°', 'Sonne an einem grauen Tag'); eq(say({ sun: between(H(13, 30), H(15, 45)) }, { now: H(14, 20) }), 'Jetzt raus, bis 15:45 Uhr Sonne, 8°');
eq(say({ sun: between(H(13, 30), H(15, 45)) }, { now: H(15, 20) }), '', 'noch 25 Minuten lohnen nicht'); eq(say({ sun: between(H(13, 30), H(14)) }), '', 'eine halbe Stunde ist zu kurz');
eq(say({ sun: () => 1 }), '', 'den ganzen Tag Sonne: nichts hebt sich ab'); eq(say({ sun: () => 0 }), '', 'den ganzen Tag grau'); eq(say({ sun: m => (m >= H(9) ? 0.9 : 0) }), '', 'fast den ganzen Tag');
eq(say({ sun: between(H(13, 30), H(15, 45)) }, { lo: H(11), hi: H(15) }), 'Raus von 13:30 bis 15 Uhr, Sonne, 8°', 'Mittagspause im Homeoffice');
eq(say({ sun: m => (m >= H(12) && m < H(12, 15) ? 0 : between(H(11), H(13))(m)) }), 'Raus von 11 bis 13 Uhr, Sonne, 7°', 'eine Wolke zwischendurch trennt nicht');
eq(say({ sun: m => between(H(11), H(12))(m) || between(H(13), H(15))(m) }), 'Raus von 13 bis 15 Uhr, Sonne, 8°', 'der längere von zwei Abschnitten');
eq(say({ sun: between(H(11), H(15)), mm: between(H(12, 45), H(13)) }), 'Raus von 13 bis 15 Uhr, Sonne, 8°', 'ein Schauer trennt'); eq(say({ sun: between(H(11), H(15)), g: h => (h >= 14 ? 80 : 20) }), 'Raus von 11 bis 13 Uhr, Sonne, 7°', 'im Sturm nicht');
// Nasser Tag mit Lücke; der Wert um 13 Uhr steht für 12 bis 13 Uhr
eq(say({ p: h => (h >= 14 && h <= 15 ? 10 : 80) }), 'Raus von 13 bis 15 Uhr, trocken, 8°'); eq(say({ p: () => 80 }), ''); eq(say({ p: h => (h === 12 ? 80 : 5) }), '', 'nur eine nasse Stunde: überall ist es trocken'); eq(say({ p: h => (h >= 14 && h <= 15 ? 10 : 80) }, { now: H(13, 5) }), 'Jetzt raus, bis 15 Uhr trocken, 8°');
// Heißer Tag: früh, später der Abend
const heiss = { t: h => (h < 11 ? 20 : h > 19 ? 24 : 33), a: h => (h < 11 ? 20 : h > 19 ? 24 : 34), sun: () => 1, x: {} }, lang = o => { const w = Q(o); w.daily.sunrise = D.map(d => d + 'T05:20'); w.daily.sunset = D.map(d => d + 'T21:35'); return w; };
eq(W.outText(W.outside(lang(heiss), D[0], { lo: H(8) })), 'Raus von 8 bis 10:15 Uhr, da ist es noch kühl, 20°'); eq(W.outText(W.outside(lang(heiss), D[0], { lo: H(8), now: H(13) })), 'Raus ab 20 Uhr, dann wird es kühler, 24°'); eq(W.outText(W.outside(lang(heiss), D[0], { now: H(8, 40) })), 'Jetzt raus, bis 10:15 Uhr ist es kühl, 20°');
// Ohne Viertelstunden zählen die Stunden; ohne beides (Gespeichertes von vor 2.40) fehlt die Zeile, außer es ist nass mit einer Lücke
const st2 = mk({ t: h => 4 + h / 4 }); st2.hourly.sunshine_duration = st2.hourly.time.map(t => (+t.slice(11, 13) >= 13 && +t.slice(11, 13) <= 15 ? 3600 : 0)); eq(W.outText(W.outside(st2, D[0])), 'Raus von 12 bis 15 Uhr, Sonne, 7°');
eq(W.outside(mk({}), D[0]), null); eq(W.outside(null, D[0]), null); eq(W.outside(old, D[0]), null, 'ohne Sonnenaufgang'); eq(W.outText(null), ''); eq(W.outText(W.outside(mk({ p: h => (h >= 12 && h <= 14 ? 5 : 90) }), D[0])), 'Raus von 11 bis 14 Uhr, trocken, 5°');
eq(say({ sun: between(H(13), H(15)) }, { now: 0 }, 1), 'Raus von 13 bis 15 Uhr, Sonne, 8°', 'morgen'); ok(/minutely_15=sunshine_duration,precipitation/.test(W.url({ lat: 1, lon: 2 }, true)) && !/minutely/.test(W.url({ lat: 1, lon: 2 })));
// Gemessene Kurve vom 01.01.2027 (Berlin, aus der echten Antwort des Dienstes)
const echt = [279.54, 456.57, 0, 532.35, 855.52, 900, 900, 0, 105.33, 683.21, 900, 63.01, 89.8, 0, 0, 0, 227.58, 393.99, 900, 900, 900, 900, 900, 900, 900, 900, 667.7, 62.5]; // ab 9:00 Uhr
eq(say({ sun: m => (echt[(m - 540) / 15] || 0) / 900 }), 'Raus von 13:30 bis 15:45 Uhr, Sonne, 8°');

// ---------- 4. Orte: viele Dörfer heißen gleich, die Gemeinde kennt der Dienst nicht als Suchwort ----------
const P = (id, name, a4, a3, a1, lat, lon, country) => ({ id, name, latitude: lat, longitude: lon, country: country || 'Deutschland', admin1: a1, admin3: a3, admin4: a4 });
const ORTE = [P(1, 'Beispieldorf', 'Musterwald', 'Nordkreis', 'Bayern', 48.1, 11.5), P(2, 'Beispieldorf', 'Mustergrund', 'Muster-Tal-Kreis', 'Hessen', 51.4, 10.3), P(3, 'Beispieldorf', 'Mußterau', 'Südkreis', 'Hessen', 52, 9.6), P(4, 'Beispieldorf am See', 'Seegemeinde', 'Seekreis', 'Hessen', 51.31, 9.51),
  P(5, 'Musterstadt', 'Musterstadt', 'Landkreis Musterstadt', 'Hessen', 51.3, 9.5), P(6, 'Beispieldorf', 'Bergen', null, 'Tirol', 47.3, 11.4, 'Österreich'), P(7, 'Hafenstadt', null, null, 'Hafenstadt', 38.7, -9.1, 'Portugal')];
let asked = [];
const ask = async (name, de) => { asked.push(name + (de ? ' DE' : '')); return ORTE.filter(x => W.norm(x.name).startsWith(W.norm(name)) && (!de || x.country === 'Deutschland')); }; // wie der Dienst: nur der Name des Ortes zählt
const home = { lat: 51.3, lon: 9.5 }, find = async (q, opt) => { asked = []; const r = await W.search(q, ask, opt); return r; };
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
