// Dehnen und Mobilität (2.32, K84 bis K86): Übungen und Seiten, Kraftsätze in tiefer Dehnung, Schwerpunkte, Einheiten nach
// Art und Minuten, Schmerzzonen, Stufen, Eintrag nur mit Gehaltenem, Zählen je Zone und Woche, Uhrzeiten, feste Abläufe,
// Begründung; dazu die gezeichnete Figur (Gelenke, Sprünge, Boden, Bildrand). Trainings erfunden, Testdaten aus tests/fixtures.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.Engine = require('../src/engine.js');
global.Gym = require('../src/gym.js');
const E = global.Engine, G = global.Gym;
const M = require('../src/mob.js');
const P = require('../src/pose.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };
const T = '2026-12-30'; // Mittwoch
const state = () => { const S = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'test-seed.json'), 'utf8')); S.coach = { profile: {}, hidden: [], declined: {}, declinedAlt: {} }; S.training.sessions = []; S.training.routineLog = []; M.ensure(S); return S; };
const sess = (S, date, entries) => S.training.sessions.push({ id: 's' + date, date, plan: 'A', name: 'Ganzkörper A', entries });
const set = (kg, reps, k, o) => Array.from({ length: k || 3 }, () => Object.assign({ kg, reps, done: true }, o));
const ids = Q => Q.items.map(i => i.ex);
const pos = Q => Q.items.map(i => M.ex(i.ex).pos);
const hurt = (S, day, reg) => { const d = S.health.days; d[day] = d[day] || {}; d[day].sym = Object.assign(d[day].sym || {}, { ['bm:' + reg]: 2 }); };

// 1. Übungen: vollständig, eindeutig, mit Figur, beide Seiten in Worten
eq(new Set(M.EX.map(x => x.id)).size, M.EX.length); eq(M.EX.length, 44);
eq(M.EX.map(x => x.id).sort(), P.ids.slice().sort(), 'zu jeder Übung eine Figur und umgekehrt');
M.EX.forEach(x => {
  ok(['halten', 'bewegen', 'kraft', 'ruhe'].includes(x.art) && [1, 2].includes(x.lvl) && x.pos >= 0 && x.pos <= 3 && x.sec >= 20 && x.sec <= 60, x.id);
  ok(!x.z || M.zone(x.z), x.id + ' Zone'); ok(x.cue && x.say && x.ort, x.id + ' Texte');
  if (x.art === 'halten') ok(x.e && x.z, x.id + ' leichtere Form');
  if (x.sd) { const r = M.sideText(x.id, 1); ok(r !== x.sd && M.swapSide(r) === x.sd && /[Ll]ink|[Rr]echt/.test(x.sd), x.id + ' Seiten'); }
  ok(!/[→·•]|↑|↓/.test(x.n + x.cue + x.say + x.e + x.sd), x.id + ' ohne Pfeile und Punkte als Trenner');
});
eq(M.sideText('buch', 1), 'Auf der linken Seite, rechter Arm öffnet'); eq(M.sideText('vier', 1), 'Rechter Knöchel auf dem linken Knie'); eq(M.sideText('tuer', null), '');
M.ZONES.forEach(z => { const L = M.EX.filter(x => x.z === z.k && x.art === 'halten'); ok(L.length >= 3 && L.some(x => x.lvl === 2) && L.some(x => x.b), z.k + ': drei Übungen, zweite Stufe, eine fürs Büro'); });

// 2. Welche Kraftübung eine Zone unter Last lang macht
const cat = k => G.longOf({ id: 'g_' + k, name: 'x' });
eq(cat('bss'), ['hueft', 'gesaess']); eq(cat('pecdeck'), ['brust']); eq(cat('rdl_bb'), ['gesaess', 'beinrueck']); eq(cat('calf_stand'), ['wade']); eq(cat('rowm'), []);
const own = (name, o) => G.longOf(Object.assign({ id: 'eigen', name }, o));
eq(own('Wadenheben an der Maschine'), ['wade']); eq(own('Bulgarian Split Squats'), ['hueft', 'gesaess']); eq(own('Wandsitzen Kniebeuge', { where: 'Wand' }), []); eq(own('Reverse Butterfly'), []); eq(own('Latzug'), []); eq(G.longOf(null), []);
ok(G.CATALOG.some(c => c.key === 'bss' && c.perSide) && G.CATALOG.length === 123);

// 3. Kraftsätze je Zone: aus dem Plan, sobald es Trainings gibt aus den Trainings; nur mit Gewicht und nur, was gemacht wurde
let S = state(), st = M.strength(S, T);
eq([st.src, st.n], ['plan', 0]); ok(st.by.hueft > 0 && st.by.gesaess > st.by.hueft && st.by.brust === 0, JSON.stringify(st.by));
S.training.exercises.own_calf = { id: 'own_calf', name: 'Wadenheben stehend', group: 'Waden', sets: 3, repMin: 10, repMax: 15, start: 40 };
S.training.exercises.own_lunge = { id: 'own_lunge', name: 'Ausfallschritte', group: 'Beine', kind: 'koerper', sets: 3, repMin: 10, repMax: 15, start: 0 };
sess(S, '2026-12-17', [{ ex: 'own_calf', sets: set(40, 12, 6) }]); eq(M.strength(S, T).src, 'plan', 'ein Training reicht nicht');
sess(S, '2026-12-24', [{ ex: 'own_calf', sets: set(40, 12, 6).concat(set(40, 12, 2, { done: false }), set(40, 0, 1)) }, { ex: 'own_lunge', sets: set(0, 12, 3) }]);
st = M.strength(S, T); eq([st.src, st.n], ['done', 2]); eq(st.by.wade, 6, '12 Sätze in zwei Wochen'); eq(st.by.hueft, 0, 'nur Körpergewicht zählt nicht');
ok(M.need(S, T).find(z => z.k === 'wade').covered && !M.need(S, T).find(z => z.k === 'hueft').covered);
sess(S, '2026-11-01', [{ ex: 'own_calf', sets: set(40, 12, 9) }]); eq(M.strength(S, T).by.wade, 6, 'älter als vier Wochen zählt nicht');

// 4. Schwerpunkte: erst die beiden, die das Krafttraining nicht lang macht; eigene Wahl bleibt; nach sechs Wochen neu
S = state(); eq(M.focus(S, T).zones, ['hueft', 'brust']); eq(M.focus(S, T).own, false);
eq(M.autoFocus(S, T, { by: { hueft: 8, brust: 0, bws: 0, nacken: 0, gesaess: 9, beinrueck: 5, wade: 0 } }), ['brust', 'bws']);
eq(M.autoFocus(S, T, { by: { hueft: 8, brust: 8, bws: 8, nacken: 8, gesaess: 8, beinrueck: 8, wade: 1 } }), ['wade', 'hueft']);
M.keepFocus(S, T); eq(S.mob.focus, { zones: ['hueft', 'brust'], from: T, own: false }); M.keepFocus(S, E.addDays(T, 9)); eq(S.mob.focus.from, T, 'bleibt stehen');
eq(M.focus(S, E.addDays(T, 41)).from, T); eq(M.focus(S, E.addDays(T, 42)).from, E.addDays(T, 42)); M.keepFocus(S, E.addDays(T, 42)); eq(S.mob.focus.from, E.addDays(T, 42));
M.setFocus(S, ['nacken', 'wade', 'bws', 'gibtsnicht'], T); eq(M.focus(S, E.addDays(T, 50)), { zones: ['nacken', 'wade'], from: T, own: true, week: 8, old: true }); M.keepFocus(S, T); ok(S.mob.focus.own);

// 5. Einheiten: Dauer, Lage ohne Hin und Her, Kräftigen nach der Dehnung, Atmung zum Schluss
S = state();
const order = Q => { const p = pos(Q), body = ids(Q)[ids(Q).length - 1] === 'atmung' ? p.slice(0, -1) : p; return body.every((v, i) => !i || v >= body[i - 1] || i >= body.length - 1); };
let Q = M.build(S, { day: T, min: 10 });
eq(ids(Q), ['tuer', 'wandengel', 'hueftbeuger', 'bridge', 'atmung']); eq(Q.items.map(i => i.n), [2, 1, 2, 1, 1]); eq(Q.zones, ['hueft', 'brust']); eq(Q.min, 10);
eq(Q.secs, M.steps(Q.items).reduce((t, s) => t + s.sec + s.gap, 0));
for (const min of [3, 5, 10, 15]) for (const art of ['halten', 'bewegen']) for (let k = 0; k < 4; k++) { Q = M.build(S, { day: T, min, art, n: k }); ok(Q.secs >= min * 60 * 0.8 && Q.secs <= min * 60 + 60 && Q.items.length, [art, min, k, Q.secs].join(' ')); eq(new Set(ids(Q)).size, Q.items.length, 'nichts doppelt'); if (art === 'halten') ok(order(Q), 'Lage ' + ids(Q)); }
Q = M.build(S, { day: T, min: 3 }); eq(Q.zones.length, 1); ok(Q.items.length === 1 && Q.items[0].n === 2);
Q = M.build(S, { day: T, min: 10, gentle: true }); ok(Q.items.every(i => M.ex(i.ex).art !== 'kraft' && M.ex(i.ex).lvl === 1), 'schonend: ohne Kräftigen');
Q = M.build(S, { day: T, min: 10, zones: ['nacken'] }); eq(Q.zones, ['nacken']); ok(Q.items.filter(i => M.ex(i.ex).art === 'halten').every(i => M.ex(i.ex).z === 'nacken'), 'eigene Wahl: nichts Fremdes');
Q = M.build(S, { day: T, min: 15, zones: M.ZONES.map(z => z.k) }); eq(Q.zones.length, 7); ok(Q.secs <= 960);
Q = M.build(S, { day: T, min: 10, art: 'bewegen' }); ok(Q.items.every(i => M.ex(i.ex).art === 'bewegen'));
for (const min of [3, 5]) for (let k = 0; k < 3; k++) { Q = M.build(S, { day: T, min, art: 'buero', n: k }); ok(Q.items.every(i => M.ex(i.ex).b && i.sec <= 30) && Q.secs <= min * 60 + 20 && Q.items.length >= 3, 'Büro ' + ids(Q)); }

// 6. Umlagern: Zeit vor jeder Übung und Seite, bei Wechsel vom Stehen zum Liegen mehr, auf Wunsch länger
S = state(); const it = (ex, k, side) => ({ ex, n: k || 1, sec: M.ex(ex).sec, side: !!side });
let L = M.steps([it('tuer', 2, true), it('bridge')]);
eq(L.map(s => [s.i, s.r, s.s, s.sec, s.gap]), [[0, 0, 0, 45, 12], [0, 0, 1, 45, 5], [0, 1, 0, 45, 5], [0, 1, 1, 45, 5], [1, 0, null, 45, 14]]);
ok(M.steps([it('hueftbeuger'), it('kind')]).every(s => s.gap >= 5)); eq(M.steps([it('hueftbeuger'), it('kind')])[1].gap, 10);
S.mob.prefs.gap = 'lang'; eq(M.slow(S), 1.8); eq(M.steps([it('tuer', 1, true)], M.slow(S)).map(s => s.gap), [22, 9]);
Q = M.build(S, { day: T, min: 10 }); ok(Q.secs <= 10 * 60 + 72, 'bleibt bei zehn Minuten'); eq(M.slow(state()), 1);

// 7. Was wehtut, bleibt heute aus: die Zone und Übungen, die die Stelle belasten; am nächsten Tag wieder normal
S = state(); hurt(S, T, 'schulter_l'); Q = M.build(S, { day: T, min: 10 });
eq(Q.out, ['brust']); ok(!Q.zones.includes('brust') && Q.zones.length >= 2, 'die nächste Zone rückt nach'); ok(Q.items.every(i => !M.ex(i.ex).r.includes('schulter') && M.ex(i.ex).z !== 'brust'), ids(Q).join());
eq(M.build(S, { day: E.addDays(T, 1), min: 10 }).out, []);
S = state(); hurt(S, T, 'knie_r'); Q = M.build(S, { day: T, min: 10 }); eq(Q.out, []); ok(Q.items.every(i => !M.ex(i.ex).r.includes('knie')), 'Hüftbeuger ohne Knien: ' + ids(Q));
S = state(); S.mob.out.hueft = T; ok(M.zoneOut(S, T, 'hueft') && !M.zoneOut(S, E.addDays(T, 1), 'hueft')); ok(!M.build(S, { day: T, min: 10 }).zones.includes('hueft'));
S = state(); hurt(S, T, 'huefte_l'); Q = M.build(S, { day: T, min: 10, zones: ['hueft'] }); eq(Q.out, ['hueft']); ok(Q.items.length && !Q.zones.includes('hueft'), 'nie eine gesperrte Zone');

// 8. Abwechslung und Stufen: die längste Zeit nicht gemachte Übung zuerst, „Locker“ öffnet Stufe 2, „Zu viel“ nimmt sie zurück
S = state(); Q = M.build(S, { day: T, min: 10 }); ids(Q).forEach(id => { S.mob.last[id] = T; }); const next = ids(M.build(S, { day: E.addDays(T, 2), min: 10 })); ok(!next.includes('tuer') && !next.includes('hueftbeuger'), next.join());
eq(M.levelOf(S, 'hueft'), 1); eq(M.adjust(S, ['hueft', 'brust', 'gibtsnicht'], 'locker'), ['hueft', 'brust']); eq(M.adjust(S, ['hueft'], 'locker'), []); ok(ids(M.build(S, { day: E.addDays(T, 2), min: 10 })).some(id => M.ex(id).lvl === 2));
ok(ids(M.build(S, { day: E.addDays(T, 2), min: 10, gentle: true })).every(id => M.ex(id).lvl === 1)); eq(M.adjust(S, ['hueft'], 'passt'), []); eq(M.adjust(S, ['hueft'], 'viel'), ['hueft']); eq(M.levelOf(S, 'hueft'), 1);

// 9. Tauschen und leichter: gleiche Zone und Art, nichts doppelt, leichter nur eine Stufe tiefer
S = state(); let y = M.alternative(S, { ex: 'tuer' }, { day: T, used: ['tuer', 'rolle'] }); eq(y.id, 'haende', 'zur Not die kurze Form im Stehen'); eq(M.alternative(S, { ex: 'tuer' }, { day: T, used: ['tuer'] }).id, 'rolle');
y = M.alternative(S, { ex: 'hueft_sofa' }, { day: T, used: ['hueft_sofa'], easier: true }); ok(y.z === 'hueft' && y.lvl === 1); eq(M.alternative(S, { ex: 'tuer' }, { day: T, used: [], easier: true }), null, 'leichter als Stufe 1: nur der Hinweis');
eq([['wandengel', 'yheben'], ['bridge', 'deadbug'], ['kinn', 'schulterblatt'], ['kurzfuss', 'wadenheben']].map(([a]) => M.alternative(S, { ex: a }, { day: T, used: [a] }).id), ['yheben', 'deadbug', 'schulterblatt', 'wadenheben'], 'Kräftigen bleibt an derselben Stelle'); y = M.alternative(S, { ex: 'nackenseite' }, { day: T, used: ['nackenseite'], office: true }); ok(y.b && y.z === 'nacken');
hurt(S, T, 'knie_l'); y = M.alternative(S, { ex: 'hueftbeuger' }, { day: T, used: ['hueftbeuger'] }); ok(!y || !y.r.includes('knie'));

// 10. Eintrag: nur Gehaltenes, ab einer Minute; Zeit am Stück als Minuten
const run = o => Object.assign({ art: 'halten', kind: 'abend', date: T, held: {}, work: 0, kraft: 0, act: 0 }, o);
eq(M.entry(run({ work: 59.4, held: { hueft: [59.4, 0] } })), null); eq(M.entry(run({})), null);
eq(M.entry(run({ work: 225, act: 290, kraft: 45, held: { hueft: [45.2, 44.8], brust: [90, 0] } })), { date: T, id: 'dehnen', kind: 'abend', min: 5, z: { hueft: [45, 45], brust: [90, 0] }, k: 45 });
eq(M.entry(run({ art: 'buero', kind: 'buero', work: 100, act: 120, held: { nacken: [30, 30] } })), { date: T, id: 'buero', kind: 'buero', min: 2, z: { nacken: [30, 30] } }); eq(M.entry(run({ art: 'haltung', kind: 'haltung', work: 61, act: 61, kraft: 19 })), { date: T, id: 'haltung', kind: 'haltung', min: 1 });

// 11. Zählen: sieben Tage, je Seite; alte Einträge ohne Zonen stören nicht; Wochenziel nur Haltung und Dehnen
S = state(); S.training.routineLog = [{ date: T, id: 'dehnen', kind: 'abend', min: 10, z: { hueft: [90, 90], brust: [60, 30] } }, { date: E.addDays(T, -6), id: 'buero', min: 3, z: { hueft: [30, 30] } }, { date: E.addDays(T, -7), id: 'dehnen', min: 10, z: { hueft: [90, 90] } }, { date: '2026-12-28', id: 'haltung', min: 8 }];
eq(M.held(S, T).hueft, [120, 120]); eq(M.need(S, T).find(z => z.k === 'hueft').min, 2); eq(M.need(S, T).find(z => z.k === 'brust').min, 0.75); eq(M.need(S, T).find(z => z.k === 'wade').min, 0);
eq(M.weekCount(S, T), 2); eq(E.weekCounts(S, T).routine, 2, 'zählt wie das Wochenziel'); eq(M.doneOn(S, T).length, 1); eq(M.doneOn(S, '2026-12-28').length, 1); eq(M.doneOn(S, E.addDays(T, -6)).length, 0, 'Büro-Pause ersetzt das Dehnen nicht');

// 12. Uhrzeiten: Abend ab 18 Uhr, nach Mitternacht zählt der Tag davor, kurz vor der Bettzeit kürzer
const at = (h, m, d) => new Date(2026, 11, d || 30, h, m || 0);
eq([17, 18, 23, 0, 3, 4].map(h => M.isEvening(at(h))), [false, true, true, true, true, false]); eq([M.dayOf(at(23)), M.dayOf(at(1, 0, 31)), M.dayOf(at(4, 0, 31))], [T, T, '2026-12-31']);
eq([7, 13, 17, 1].map(h => M.kindOf(at(h))), ['morgen', 'tag', 'abend', 'abend']);
eq([M.lateMin(10, at(22), '23:00'), M.lateMin(10, at(22, 50), '23:00'), M.lateMin(10, at(22, 57), '23:00'), M.lateMin(10, at(23, 30), '23:00'), M.lateMin(10, at(23, 55), '00:30'), M.lateMin(10, at(0, 22, 31), '00:30'), M.lateMin(10, at(22), ''), M.lateMin(3, at(22, 50), '23:00')], [10, 5, 3, 3, 10, 5, 10, 3]);

// 13. Feste Abläufe aus den Trainingsdaten, Dauer aus der Dosis
S = state(); const R = M.preset(S.training.routines.haltung); ok(R.length >= 4 && R.every(x => x.ex && P.has(x.ex)), 'jede Übung der Haltungsroutine hat eine Figur'); ok(R.some(x => x.side));
eq([M.doseSec('10×'), M.doseSec('10× 5 s halten'), M.doseSec('12×, oben 2 s'), M.doseSec('30 s je Seite'), M.doseSec('locker')], [30, 50, 48, 30, 40]);
eq(['Hüftbeuger im Stehen', 'Hüftbeuger-Dehnung im Halbkniestand', 'Brustdehnung im Türrahmen', 'Glute Bridge', 'Etwas Eigenes', ''].map(M.byName), ['hueft_stand', 'hueftbeuger', 'tuer', 'bridge', null, null]); eq(M.preset(null), []);

// 14. Begründung in Worten
S = state(); Q = M.build(S, { day: T, min: 10 }); eq(M.reason(S, T, Q), 'Dein Krafttraining bringt beide kaum in die Länge. In den letzten 7 Tagen hast du hier nicht gedehnt.');
S.training.routineLog.push({ date: E.addDays(T, -1), id: 'dehnen', kind: 'abend', min: 10 }); eq(M.unzoned(S, T), 1); eq(M.reason(S, T, Q), 'Dein Krafttraining bringt beide kaum in die Länge.', 'Einträge vor 2.32: nichts behaupten'); eq(M.unzoned(S, E.addDays(T, 6)), 0); S.training.routineLog = [];
S.training.routineLog.push({ date: E.addDays(T, -2), id: 'dehnen', min: 10, z: { hueft: [90, 90], brust: [105, 105] } }); eq(M.reason(S, T, Q), 'Dein Krafttraining bringt beide kaum in die Länge. In den letzten 7 Tagen gedehnt: Hüftbeuger 1,5 und Brust 2 von 4 Minuten je Seite.');
S.training.routineLog.push({ date: E.addDays(T, -1), id: 'dehnen', min: 10, z: { hueft: [200, 200], brust: [200, 200] } }); ok(/schon geschafft/.test(M.reason(S, T, Q)));
hurt(S, T, 'schulter_r'); ok(/Brust bleibt heute aus, weil es dort wehtut\./.test(M.reason(S, T, M.build(S, { day: T, min: 10 })))); eq(M.list(['a']), 'a'); eq(M.list(['a', 'b', 'c']), 'a, b und c'); eq([M.de(1.5), M.de(0.2), M.de(4)], ['1,5', '0', '4']);

// 15. Figur: gültige Pfade, keine Sprünge, nichts im Boden, alles im Bild, Zone hervorgehoben, Seiten gespiegelt
const LIE = new Set(['buch', 'rolle']), BUST = new Set(['nackenseite', 'trapez', 'nackendreh', 'kinn', 'schulterblatt']);
P.ids.forEach(id => {
  for (const q of [0, 0.3, 0.5, 1]) for (const flip of [false, true]) { const svg = P.svg(id, q, { flip }); ok(!/NaN|undefined|Infinity/.test(svg) && svg.startsWith('<svg'), id + ' ' + q); }
  ok(/po-z|po-w|po-b/.test(P.svg(id, 1)) || M.ex(id).art === 'ruhe', id + ' ohne Hervorhebung');
  const b = P.bounds(id); ok(b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1], id + ' Maße');
  if (!P.joints(id, 0)) return;
  let a = P.joints(id, 0), mx = 0; for (let i = 1; i <= 50; i++) { const c = P.joints(id, i / 50); for (const k in c) mx = Math.max(mx, Math.hypot(c[k][0] - a[k][0], c[k][1] - a[k][1])); a = c; }
  ok(mx < (id === 'armkreis' ? 10 : 6), id + ' springt: ' + mx.toFixed(1));
  if (!LIE.has(id) && !BUST.has(id)) for (let i = 0; i <= 10; i++) { const c = P.joints(id, i / 10); for (const k in c) ok(c[k][1] >= 2.9, id + ' ' + k + ' unter dem Boden'); }
});
for (const id of P.ids) for (let t = 0; t < 24; t += 0.7) for (const ph of ['vor', 'halt']) { const q = P.at(id, t, ph); ok(q >= 0 && q <= 2, id + ' ' + t); }
eq(P.at('hueftbeuger', 0, 'halt'), 0); ok(P.at('hueftbeuger', 1.4, 'halt') > 0.99 && P.at('hueftbeuger', 20, 'halt') > 0.93, 'bleibt in der Dehnung'); ok(P.at('atmung', 4, 'halt') > 0.99 && P.at('atmung', 9.99, 'halt') < 0.01, 'vier ein, sechs aus');
eq([P.flip('hueftbeuger', 0), P.flip('hueftbeuger', 1), P.flip('nackenseite', 0), P.flip('nackenseite', 1), P.flip('hueftbeuger', null), P.flip('gibtsnicht', 1)], [true, false, false, true, false, false]); eq(P.svg('gibtsnicht', 1), ''); ok(!P.has('gibtsnicht'));
ok(P.svg('tuer', 1, { label: '"<b>' }).includes('aria-label="&quot;&lt;b&gt;"') && P.svg('tuer', 1).includes('aria-hidden="true"'));

console.log('mob_test: ' + n + ' Prüfungen grün');
