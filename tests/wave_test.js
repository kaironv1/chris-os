/* Erkältungswelle (2.40), ohne Netz, mit erfundenen Zahlen im Format des RKI: node tests/wave_test.js */
const assert = require('assert');
const W = require('../src/wave.js'), H = require('../src/health.js'), E = require('../src/engine.js');
let n = 0; const ok = (c, m) => { n++; assert.ok(c, m); }, eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

// 1. Kalenderwochen, auch die 53. und der Jahreswechsel
eq([W.monday('2026-W53'), W.sunday('2026-W51'), W.weekOf('2027-01-01'), W.weekOf('2027-01-03'), W.weekOf('2027-01-04'), W.weekOf('2026-01-01')], ['2026-12-28', '2026-12-20', '2026-W53', '2026-W53', '2027-W01', '2026-W01']);
eq(['2026-W40', '2026-W53', '2027-W01', '2026-W01', '2026-W39'].map(W.winter), [2026, 2026, 2026, 2025, 2025]); eq(['2026-W40', '2026-W53', '2027-W01', '2026-W01', '2026-W20'].map(W.place), [0, 13, 14, 13, 32]);
for (let d = '2020-01-01'; d < '2030-01-01'; d = E.addDays(d, 5)) { const w = W.weekOf(d); ok(W.monday(w) <= d && W.sunday(w) >= d && W.place(w) >= 0 && W.place(w) < 53, d + ' ' + w); }
// Neue Zahlen kommen donnerstags für die Woche davor
eq(['2026-12-30', '2026-12-31', '2027-01-03', '2027-01-06', '2027-01-07'].map(W.newest), ['2026-W51', '2026-W52', '2026-W52', '2026-W52', '2026-W53']);

// 2. Die Datei: Spalten nach ihrem Namen, nur neue Atemwegsinfekte aller Altersgruppen je Region und der Jüngsten bundesweit
const HEAD = ['Meldungen', 'Saison', 'Erkrankung', 'Altersgruppe', 'Region', 'Kalenderwoche', 'Inzidenz'];
function file(last, f, o) {
  o = o || {}; const rows = [], head = o.head || HEAD, put = (ill, age, reg, w, v) => { const x = { Meldungen: 100, Saison: 'egal', Erkrankung: ill, Altersgruppe: age, Region: reg, Kalenderwoche: w, Inzidenz: v }; rows.push(head.map(k => (k in x ? x[k] : '')).join('\t')); };
  for (let d = '2019-06-03'; W.weekOf(d) <= last; d = E.addDays(d, 7)) { const w = W.weekOf(d), v = f(w); W.REGIONS.forEach((r, i) => put('ARE', '00+', r.f, w, v === 'NA' ? v : v + i * 100)); put('ILI', '00+', 'Bundesweit', w, 99999); put('ARE', '0-4', 'Bundesweit', w, 20000); put('ARE', '5-14', 'Bundesweit', w, 77777); put('ARE', '35-59', 'Bundesweit', w, 88888); }
  if (o.mix) rows.sort((a, b) => (a.length % 7) - (b.length % 7) || (a < b ? 1 : -1));
  return [head.join('\t')].concat(rows).join(o.eol || '\n') + '\n';
}
// Jeder Winter steigt bis Platz 11 von 3000 auf 8000 und fällt dann wieder
const wave = w => { const p = W.place(w); return p < 33 ? 3000 + Math.round(5000 * (p <= 11 ? p / 11 : Math.max(0, (33 - p) / 22))) : 2000; };
const D = W.parse(file('2026-W51', wave)); ok(W.ok(D)); eq([D.week, D.W[0], D.R.de.length, D.R.mitte[D.W.length - 1], D.R.kind[0]], ['2026-W51', '2022-W40', D.W.length, 8200, 20000]); ok(JSON.stringify(D).length < 12000, 'passt neben alles andere in den Speicher');
eq(W.parse(file('2026-W51', wave, { mix: true, eol: '\r\n', head: HEAD.slice().reverse() })), D, 'Reihenfolge von Zeilen und Spalten ist egal');
eq([W.parse(''), W.parse('<html>nicht da</html>'), W.parse('a\tb\n1\t2'), W.parse(null), W.ok(null), W.ok({ v: 1 })], [null, null, null, null, false, false]);

// 3. Wie hoch sie steht, im Vergleich zu den kalten Wochen der letzten vier Winter
const lv = (v, k) => { const d = JSON.parse(JSON.stringify(D)), i = d.W.length - 1; Object.values(d.R).forEach(x => { x[i] = v; }); return W.level(d, k || 'de'); };
eq([9500, 7600, 7200, 6500, 5000, 4000, 2500].map(v => lv(v).word), ['sehr hoch', 'sehr hoch', 'hoch', 'hoch', 'mittel', 'niedrig', 'niedrig']); eq(W.level(null, 'de'), null); eq(W.level({ v: 1, week: '2026-W51', W: ['2026-W51'], R: { de: [5000] } }, 'de'), null, 'zu wenig zum Vergleichen');
const P = JSON.parse(JSON.stringify(D)), last = P.W.length - 1; P.R.de[last - 1] = 6000; eq([7000, 6300, 5000].map(v => { P.R.de[last] = v; return W.level(P, 'de').trend; }), [1, 0, -1]); P.R.de[last - 1] = null; eq(W.level(P, 'de').trend, null);
const Q = JSON.parse(JSON.stringify(D)); Q.R.ost[Q.W.length - 1] = null; eq(W.level(Q, 'ost').k, 'de', 'fehlt die Region in dieser Woche, zählt das ganze Land');
// Frisch drei Wochen lang; gefragt wird erst, wenn es Neues geben muss, und nach einem Versuch zwölf Stunden nicht
eq([W.fresh(D, '2026-12-24'), W.fresh(D, '2027-01-10'), W.fresh(D, '2027-01-11'), W.fresh(null, '2027-01-01')], [true, true, false, false]);
const T = 1e12; eq([W.stale(null, '2026-12-30', T), W.stale({ at: T - 36e5 }, '2026-12-30', T), W.stale(D, '2026-12-30', T), W.stale(D, '2026-12-31', T), W.stale(Object.assign({ at: T - 36e5 }, D), '2026-12-31', T), W.stale(Object.assign({ at: T - 50e6 }, D), '2026-12-31', T)], [true, false, false, true, false, true]);

// 4. In Worten
eq([9560, 18309, 5000, 4000, 60000].map(W.nth), ['jeder Zehnte', 'jeder Fünfte', 'jeder Zwanzigste', 'einer von 25', 'jeder Zweite']); eq([W.pct(9560), W.pct(10000)], ['9,6\u00a0%', '10\u00a0%']);
const L = { k: 'mitte', week: '2026-W51', v: 9560, lv: 3, word: 'sehr hoch', trend: 0, kid: 18309 }; eq(W.short(L), 'Zuletzt war etwa jeder Zehnte neu erkältet.');
eq(W.text(L), 'In der Woche bis 20. Dezember war in der Region Mitte etwa jeder Zehnte neu erkältet, bei Kindern bis vier Jahre bundesweit etwa jedes Fünfte. Das ist etwa so viel wie in der Woche davor.');
eq(W.text(Object.assign({}, L, { k: 'de', kid: null, trend: 1 })), 'In der Woche bis 20. Dezember war in Deutschland etwa jeder Zehnte neu erkältet. Das sind mehr als in der Woche davor.'); ok(!/davor/.test(W.text(Object.assign({}, L, { trend: null }))));

// 5. Die Kurve: dieser Winter gegen die Spanne der letzten vier
const C = W.curve(D, 'de'); eq([C.length, C[0].v, C[11].v, C[12].v, C[11].lo, C[11].hi, C[12].hi], [34, 3000, 8000, null, 8000, 8000, 7773]); eq(C[11].d, '2026-12-20'); eq(W.curve(null, 'de'), []);
const S2 = W.curve(W.parse(file('2026-W30', wave)), 'de'); ok(S2.length > 40 && S2[S2.length - 1].v === 2000, 'im Sommer bis zur neuesten Woche');

// 6. Die Region eines Orts, ohne dass ein Ort im Code stünde, den jemand braucht
eq([[50.11, 8.68], [49.98, 9.15], [52.5, 13.4], [48.1, 11.5], [53.5, 10], [49.7, 8.95], [48.2, 16.4], [47.37, 8.54]].map(([lat, lon]) => W.regionAt({ lat, lon })), ['mitte', 'sued', 'ost', 'sued', 'nord', 'mitte', 'de', 'sued']); eq([W.regionAt(null), W.regionAt({}), W.region('gibtsnicht').k], ['de', 'de', 'de']);

// 7. Zwei Dinge, die zählen: Schlaf zuerst, dann was bei ihm geholfen hat
const t = '2027-01-01', M = [{ id: 'schlaf', l: 'Früh ins Bett' }, { id: 'trinken', l: 'Viel getrunken' }, { id: 'nase_extra', l: 'Extra Nasenspülung' }, { id: 'pause', l: 'Training pausiert' }];
const S = (o) => ({ settings: {}, training: { sessions: [] }, health: Object.assign({ profile: { bed: '22:30', sleepGoal: 7.5, triggers: ['schlaf'], measures: ['trinken', 'nase_extra'] }, measures: M, vorsorge: [], days: {} }, o || {}) });
eq(W.tips(S(), t, H), [{ k: 'schlaf', t: 'Genug schlafen', s: 'Bettzeit 22:30 Uhr, Ziel 7,5 h' }, { k: 'nase_extra', t: 'Die Nase extra spülen', s: 'eine deiner Maßnahmen' }]);
const kurz = {}; [0, 1, 2].forEach(i => { kurz[E.addDays(t, -i)] = { sleepH: 6, sym: {} }; }); eq(W.tips(S({ days: kurz }), t, H)[0], { k: 'schlaf', t: 'Heute bis 22:30 Uhr ins Bett', s: 'Dir fehlen 4,5 h Schlaf aus 3 Nächten, bei dir der häufigste Auslöser' });
eq(W.tips(S({ vorsorge: [{ id: 'grippe', name: 'Grippeimpfung', last: '2025-11-03', every: 365, season: '10-01' }] }), t, H)[1].t, 'Grippeimpfung ist fällig'); eq(W.tips(S({ vorsorge: [{ id: 'grippe', name: 'Grippeimpfung', last: '2026-11-03', every: 365, season: '10-01' }] }), t, H)[1].k, 'nase_extra', 'schon geimpft');
const eps = {}; ['2026-10-05', '2026-11-05'].forEach(d => { eps[d] = { sym: { hals_kratzen: 1 }, meas: ['trinken', 'pause'] }; eps[E.addDays(d, 1)] = { sym: {}, none: true, meas: [] }; }); eq(W.tips(S({ days: eps }), t, H)[1], { k: 'trinken', t: 'Viel trinken', s: 'hat bei dir 2 von 2 Mal geholfen' });
eq(W.tips(S({ profile: {} }), t, H)[1].k, 'haende', 'ohne eigene Maßnahmen');
console.log('wave_test: ' + n + ' Prüfungen in Ordnung');
