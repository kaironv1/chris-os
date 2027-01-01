// Erinnerungen als Push (2.34, Medikamente und Arzttermine seit 2.35): Text und Zeitpunkt auf dem Gerät (src/remind.js), Anmeldung
// und Zustellung auf dem Server (server/api/_core.mjs) mit nachgestellten Diensten. Keine Netzabfragen, alle Angaben erfunden.
'use strict';
const assert = require('assert'), crypto = require('crypto');
const R = require('../src/remind.js'), E = require('../src/engine.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };
const at = (d, t) => { const [y, m, x] = d.split('-').map(Number), [h, i] = t.split(':').map(Number); return new Date(y, m - 1, x, h, i); };
const T = (id, name, d, e, w) => ({ id, n: name, d, e, w: !!w });

// 1. Vorschlag, Aufräumen, Zeiten
const st = {}; const r = R.ensure(st);
eq(R.times(r), ['06:00', '21:00'], 'Vorschlag: zwei Zeiten, die Pflege fährt mit');
eq(R.ensure({ remind: { list: [{ id: 'a', t: '25:00', text: 'x' }, { id: 'b', t: '08:15', text: '  ' }, { id: 'c', t: '08:15', text: 'Tee' }], care: { on: true, t: 'nie' } } }), { list: [{ id: 'c', t: '08:15', text: 'Tee' }], care: { on: true, t: '06:00' }, meds: { on: true }, appt: { on: true }, ahead: { on: true }, names: true, done: {} }, 'Unbrauchbares fällt weg, Medikamente, Termine und Namen sind an');
eq(((x) => [x.meds.on, x.appt.on, x.names])(R.ensure({ remind: { list: [], care: { on: true, t: '06:00' }, meds: { on: false }, appt: { on: false }, names: false } })), [false, false, false], 'Ausgeschaltetes bleibt aus');
eq(R.times({ list: [{ t: '21:00' }, { t: '06:00' }, { t: '06:00' }], care: { on: false, t: '09:00' } }), ['06:00', '21:00'], 'jede Zeit einmal, geordnet, Pflege aus');
eq(R.times({ list: [], care: { on: true, t: '09:00' } }), ['09:00'], 'nur Pflege');
eq([R.show('06:00'), R.show('21:05'), R.show('00:30')], ['6:00', '21:05', '0:30'], 'Schreibweise');

// 2. Welche Zeit meint eine Nachricht?
const P = R.plan(r, []);
eq(R.slot(P, at('2027-01-05', '06:00')), { t: '06:00', day: '2027-01-05' });
eq(R.slot(P, at('2027-01-05', '05:58')), { t: '06:00', day: '2027-01-05' }, 'zwei Minuten zu früh zählt schon');
eq(R.slot(P, at('2027-01-05', '11:20')), { t: '06:00', day: '2027-01-05' }, 'Handy war aus');
eq(R.slot(P, at('2027-01-05', '21:01')), { t: '21:00', day: '2027-01-05' });
eq(R.slot(P, at('2027-01-06', '00:10')), { t: '21:00', day: '2027-01-05' }, 'kurz nach Mitternacht noch die von gestern');
eq(R.slot(R.plan({ list: [], care: { on: false, t: '06:00' } }, []), at('2027-01-05', '06:00')), null);

// Jede Zeit klingelt einmal; auf Reisen zählt die Uhr der angemeldeten Zeitzone
eq([R.key(P, at('2027-01-05', '06:00')), R.key(P, at('2027-01-05', '20:50')), R.key(P, at('2027-01-05', '21:00')), R.key(R.plan({ list: [], care: { on: false, t: '06:00' } }, []), at('2027-01-05', '06:00'))], ['2027-01-05 06:00', '2027-01-05 06:00', '2027-01-05 21:00', '']);
const utc = new Date(Date.UTC(2027, 0, 5, 5, 0, 7)); eq([R.local(utc, 'Europe/Berlin').getHours(), R.local(utc, 'Europe/London').getHours(), R.local(utc, 'Asia/Tokyo').getHours(), R.local(utc, 'Europe/Berlin').getMinutes()], [6, 5, 14, 0]);
eq([R.local(utc, null), R.local(utc, 'Mond/Krater')], [utc, utc], 'ohne oder mit unbekannter Zeitzone die Uhr des Geräts');

// 3. Was sie sagt
const tasks = [T('bart', 'Bart trimmen', '2027-01-05', 3), T('naegel', 'Nägel kürzen', '2027-01-03', 7), T('peeling', 'Peeling', '2027-01-09', 7), T('leer', 'Ohne Datum', null, 7)];
const Q = R.plan(r, tasks);
eq(Q.care.tasks.length, 3, 'ohne Datum bleibt draußen');
let c = R.compose(Q, at('2027-01-05', '06:00'));
eq(c.map(x => x.title), ['Heute pflegen', 'Vitamin D und Kreatin']);
eq([c[0].body, c[0].act, c[0].url, c[0].ids], ['Nägel kürzen und Bart trimmen', 'Alles erledigt', '#/koerper/pflege', ['naegel', 'bart']], 'am längsten Fälliges zuerst');
eq(R.compose(Q, at('2027-01-05', '21:00')).map(x => x.title), ['Magnesium'], 'abends ohne Pflege');
eq(R.compose(Q, at('2027-01-02', '06:00')).map(x => x.title), ['Vitamin D und Kreatin'], 'nichts fällig');
c = R.compose(Q, at('2027-01-04', '06:00')); eq([c[0].body, c[0].act], ['Nägel kürzen, seit gestern fällig', 'Erledigt']);
eq(R.compose(R.plan(r, [T('a', 'A', '2027-01-01', 9)]), at('2027-01-04', '06:00'))[0].body, 'A, seit 3 Tagen fällig');
const many = 'ABCDE'.split('').map(x => T(x, x, '2027-01-01', 9));
eq(R.compose(R.plan(r, many), at('2027-01-04', '06:00'))[0].body, 'A, B, C und 2 weitere');
eq(R.compose(R.plan(r, many.slice(0, 4)), at('2027-01-04', '06:00'))[0].body, 'A, B, C und 1 weiteres');
eq(R.compose(R.plan({ list: r.list, care: { on: false, t: '06:00' } }, tasks), at('2027-01-05', '06:00')).length, 1, 'Pflege ausgeschaltet');
eq(R.compose(R.plan({ list: [], care: { on: true, t: '06:00' } }, []), at('2027-01-05', '06:00')), [], 'nur Pflege und nichts fällig: keine Nachricht');

// 4. Abhaken auf der Nachricht: gleicher nächster Termin wie in der App, auch am Wochenende
R.settle(Q, ['bart'], '2027-01-05'); eq(Q.care.tasks.find(x => x.id === 'bart').d, '2027-01-08');
for (let i = 0; i < 400; i++) {
  const every = 1 + (i % 45), we = i % 2 === 0, done = E.addDays('2026-11-01', i * 3), t = { id: 'x', every, weekend: we };
  eq(R.nextDue(T('x', 'X', done, every, we), done), E.due({ grooming: { last: { x: done } } }, t, done).date, `alle ${every} Tage ab ${done}`);
}

// 5. Die nächste
const N = (p, d, t) => { const x = R.next(p, at(d, t)); return x && [x.day, x.t, x.text]; };
eq(N(P, '2027-01-05', '05:00'), ['2027-01-05', '06:00', 'Vitamin D und Kreatin']);
eq(N(P, '2027-01-05', '06:00'), ['2027-01-05', '21:00', 'Magnesium'], 'die eben gekommene zählt nicht mehr');
eq(N(P, '2027-01-05', '22:00'), ['2027-01-06', '06:00', 'Vitamin D und Kreatin']);
eq(N(R.plan({ list: [], care: { on: true, t: '06:00' } }, [T('a', 'A', '2027-02-20', 90)]), '2027-01-05', '12:00'), ['2027-02-20', '06:00', 'Pflege'], 'nur Pflege: erst in Wochen');
eq(N(R.plan({ list: [], care: { on: false, t: '06:00' } }, []), '2027-01-05', '12:00'), null);
eq(R.hello(P, at('2027-01-05', '20:00')).body, 'Die nächste kommt heute um 21:00: Magnesium.');
eq(R.hello(P, at('2027-01-05', '21:30')).body, 'Die nächste kommt morgen um 6:00: Vitamin D und Kreatin.');
eq(R.hello(null, at('2027-01-05', '21:30')).body, '');

// 5a. Medikamente zu ihrer Uhrzeit, Arzttermine am Vorabend mit der letzten täglichen Erinnerung (2.35)
const M = (id, name, T, a, b) => ({ id, n: name, T, a, b: b || '' }), A = (id, d, h, name, w) => ({ id, d, h, n: name, w: w || '' });
const mk1 = (ms, as, done, o) => R.plan(Object.assign({}, r, o), [], ms, as, done);
let G = mk1([M('m1', 'Penicillin', ['08:00', '20:00'], '2027-01-05', '2027-01-07'), M('m2', 'Nasenspray', ['20:00'], '2027-01-06')], [A('a1', '2027-01-07', '09:30', 'Hausarzt', 'Dr. Muster'), A('a2', '2027-01-20', '', 'Zahnarzt')]);
const say = (d, t, last, p) => R.compose(p || G, at(d, t), last).map(x => [x.title, x.body, x.act || '']);
eq([R.apptTime(r), R.apptTime({ list: [{ t: '16:59' }] }), R.apptTime({ list: [] }), R.apptTime({ list: [{ t: '18:00' }, { t: '22:15' }] })], ['21:00', '20:00', '20:00', '22:15'], 'Termine am Vorabend');
eq(say('2027-01-05', '08:00'), [['Penicillin', 'Medikament, 8:00 Uhr', 'Eingenommen']]);
eq(say('2027-01-06', '20:00'), [['Penicillin und Nasenspray', 'Medikamente, 20:00 Uhr', 'Alle eingenommen']], 'zwei zur selben Zeit in einer Nachricht');
eq(say('2027-01-08', '20:00'), [['Nasenspray', 'Medikament, 20:00 Uhr', 'Eingenommen']], 'das andere ist zu Ende');
eq(say('2027-01-06', '21:00'), [['Morgen um 9:30 Uhr: Hausarzt', 'Dr. Muster', ''], ['Magnesium', '', 'Eingenommen']]);
eq(say('2027-01-19', '21:00'), [['Morgen: Zahnarzt', '', ''], ['Magnesium', '', 'Eingenommen']], 'ohne Uhrzeit');
eq(say('2027-01-07', '21:00'), [['Magnesium', '', 'Eingenommen']], 'am Tag selbst nicht mehr');
const x0 = R.compose(G, at('2027-01-06', '20:00'))[0]; eq([x0.tag, x0.url, x0.meds], ['rm-med-2000', '#/heute', ['2027-01-06 m1 20:00', '2027-01-06 m2 20:00']]); eq(x0.meds.map(R.medOf), ['m1', 'm2']);
// Ohne Namen auf dem Sperrbildschirm, ausgeschaltet
const still = mk1(G.meds.L, G.appt.L, [], { names: false });
eq([say('2027-01-05', '08:00', '', still), say('2027-01-06', '20:00', '', still), say('2027-01-06', '21:00', '', still)[0]], [[['Medikament', '8:00 Uhr', 'Eingenommen']], [['2 Medikamente', '20:00 Uhr', 'Alle eingenommen']], ['Morgen um 9:30 Uhr: Arzttermin', '', '']]);
ok(!/Penicillin|Nasenspray|Hausarzt|Muster/.test(JSON.stringify(['08:00', '20:00', '21:00'].flatMap(t => ['2027-01-05', '2027-01-06'].flatMap(d => R.compose(still, at(d, t)).concat(R.hello(still, at(d, t)), R.idle(still, at(d, t))))))), 'ohne Namen verrät keine Nachricht etwas');
const ohne = mk1(G.meds.L, G.appt.L, [], { meds: { on: false }, appt: { on: false } }); eq([R.times(ohne, at('2027-01-06', '05:00')), say('2027-01-06', '21:00', '', ohne)], [['06:00', '21:00'], [['Magnesium', '', 'Eingenommen']]]);
// Schon abgehakt: nichts mehr zu sagen, nur die stille Nachricht, die Chrome verlangt
G = mk1(G.meds.L, G.appt.L, ['2027-01-05 m1 08:00']); eq([say('2027-01-05', '08:00'), R.idle(G, at('2027-01-05', '08:00'))], [[], { tag: 'rm-med-0800', title: 'Schon abgehakt', body: 'Penicillin, 8:00 Uhr', url: '', quiet: true }]);
eq(R.idle(R.plan({ list: [], care: { on: true, t: '06:00' } }, []), at('2027-01-05', '06:00')).title, 'Heute ist nichts zu pflegen');
R.take(G, ['2027-01-06 m1 20:00']); eq(say('2027-01-06', '20:00'), [['Nasenspray', 'Medikament, 20:00 Uhr', 'Eingenommen']], 'auf der Nachricht abgehakt');
// Handy war aus: alles seit der letzten Nachricht, höchstens sechs Stunden zurück, dasselbe Medikament nur einmal
G = mk1([M('m1', 'Penicillin', ['07:00', '12:00'], '2027-01-05'), M('m2', 'Nasenspray', ['08:00'], '2027-01-05')], []);
eq(say('2027-01-05', '08:10', '2027-01-04 21:00').map(x => x[0]), ['Vitamin D und Kreatin', 'Penicillin', 'Nasenspray']);
eq(say('2027-01-05', '12:20', '2027-01-04 21:00').map(x => x[0] + ' ' + x[1]), ['Nasenspray Medikament, 8:00 Uhr', 'Penicillin Medikament, 12:00 Uhr'], '6:00 ist zu lange her, Penicillin steht nur mit der späteren Zeit da');
eq(say('2027-01-05', '12:21', '2027-01-05 12:00'), [], 'schon gezeigt'); eq(say('2027-01-05', '12:21', '2027-01-05 21:00'), [], 'nach der Reise nach Westen nicht noch einmal');
eq(say('2027-01-05', '08:10').map(x => x[0]), ['Nasenspray'], 'ohne letzte Nachricht nur die jüngste Zeit');
// Zwei Zeiten im Abstand von zwei Minuten: Die erste Nachricht sagt beides, die zweite nichts mehr
G = mk1([M('m1', 'Penicillin', ['06:02'], '2027-01-05')], []); eq([say('2027-01-05', '06:00', '2027-01-04 21:00').map(x => x[0]), R.key(G, at('2027-01-05', '06:00')), say('2027-01-05', '06:02', '2027-01-05 06:02')], [['Vitamin D und Kreatin', 'Penicillin'], '2027-01-05 06:02', []]);
// Nach seiner Uhrzeit eingetragen: gilt für heute als gesagt
const vor = mk1([], []), neu = mk1([M('m1', 'Penicillin', ['08:00', '20:00'], '2027-01-05')], []);
eq([R.fresh(vor, neu, at('2027-01-05', '10:00')), R.fresh(vor, neu, at('2027-01-05', '07:00')), R.fresh(neu, neu, at('2027-01-05', '10:00')), R.fresh(null, neu, at('2027-01-05', '10:00'))], ['2027-01-05 08:00', '', '', '']);
// Die nächste
G = mk1([M('m1', 'Penicillin', ['08:00'], '2027-01-05')], [A('a1', '2027-01-07', '09:30', 'Hausarzt')], ['2027-01-06 m1 08:00']);
eq([N(G, '2027-01-05', '07:00'), N(G, '2027-01-06', '07:00'), N(G, '2027-01-06', '20:00')], [['2027-01-05', '08:00', 'Penicillin'], ['2027-01-06', '21:00', 'Magnesium, Arzttermin'], ['2027-01-06', '21:00', 'Magnesium, Arzttermin']]);
eq(R.compose({ v: 1, list: r.list, care: { on: false, t: '06:00' } }, at('2027-01-05', '21:00')).map(x => x.title), ['Magnesium'], 'ein Plan aus 2.34 geht weiter');

// 5d. Ausblick auf morgen (2.40): zweite Zeile unter der letzten Erinnerung am Abend, nie eine eigene Uhrzeit
{
  const day = (d, o) => Object.assign({ d, k: 'buero', go: '06:45' }, o), A = (rem, days) => R.plan(rem, [], [], [], [], [], { home: { lat: 1, lon: 2 }, office: null, days });
  const r2 = R.ensure({}), p = A(r2, [day('2027-01-06'), day('2027-01-07', { ready: true }), day('2027-01-08', { away: true })]);
  eq([p.ahead.t, R.dusk(r2), R.dusk({ list: [{ t: '16:59' }] }), R.dusk({ list: [{ t: '18:00' }, { t: '17:00' }] })], ['21:00', '21:00', '', '18:00']); eq(R.times(p), ['06:00', '21:00'], 'der Server erfährt nichts Neues');
  eq(R.ahead(p, at('2027-01-05', '21:00')).d, '2027-01-06'); eq(R.ahead(p, at('2027-01-06', '00:20')).d, '2027-01-06', 'kam erst nach Mitternacht an'); eq([R.ahead(p, at('2027-01-05', '06:00')), R.ahead(p, at('2027-01-06', '21:00')), R.ahead(p, at('2027-01-07', '21:00')), R.ahead(p, at('2027-01-08', '21:00')), R.ahead(null, at('2027-01-05', '21:00'))], [null, null, null, null, null], 'morgens, alles bereit, verreist, App tagelang nicht offen');
  const L = { h: 'Morgen Büro, 6:45 los', b: '−2°. Winterjacke.' }, c = R.compose(p, at('2027-01-05', '21:00'), '', L)[0], text = 'Morgen Büro, 6:45 los: −2°. Winterjacke.';
  eq([c.title, c.body, c.url, c.act, c.more, c.rem], ['Magnesium', text, '#/heute/morgen', 'Eingenommen', 'Morgen ansehen', ['2027-01-05 abends']]); eq(R.compose(p, at('2027-01-05', '21:00'), '', { h: 'Morgen frei', b: '' })[0].body, 'Morgen frei');
  eq(R.compose(p, at('2027-01-05', '06:00'), '', L).map(x => [x.title, x.body, x.more]), [['Vitamin D und Kreatin', '', undefined]], 'morgens nicht'); eq(R.compose(p, at('2027-01-05', '21:00'), '', null).map(x => [x.body, x.url, x.more]), [['', '#/heute', undefined]], 'ohne Ausblick wie bisher');
  // Schon abgehakt: der Ausblick kommt allein und stumm; zwei Erinnerungen zur selben Zeit: er steht einmal
  eq(R.compose(R.tick(A(r2, []), ['2027-01-05 abends']), at('2027-01-05', '21:00'), '', L), [{ tag: 'rm-ahead', title: L.h, body: L.b, url: '#/heute/morgen', quiet: true }]);
  const r3 = R.ensure({ remind: { list: [{ id: 'a', t: '21:00', text: 'Magnesium' }, { id: 'b', t: '21:00', text: 'Zähne' }] } }); eq(R.compose(A(r3, []), at('2027-01-05', '21:00'), '', L).map(x => [x.title, x.body]), [['Magnesium', text], ['Zähne', '']]);
  // Ausgeschaltet oder ohne Erinnerung am Abend: kein Ausblick
  eq([A(R.ensure({ remind: { ahead: { on: false } } }), []).ahead, A(R.ensure({ remind: { list: [{ id: 'a', t: '08:00', text: 'x' }] } }), []).ahead, R.plan(r2, []).ahead], [null, null, null]);
}

// 5c. Tägliche Erinnerungen abhaken (2.36.1): Knopf auf der Nachricht, ein Tipp führt zur Zeile, Abgehaktes klingelt nicht noch einmal
eq(['Vitamin D und Kreatin', 'Magnesium', 'Creatin', 'Omega 3', '2 Tabletten Eisen', 'Augentropfen', 'Proteinpulver', 'B12'].map(R.verb), Array(8).fill('Eingenommen'));
eq(['Wasser trinken', 'Rücken gerade', 'Reise nach Eisenach buchen', 'Blumen gießen', 'Schiene einsetzen', ''].map(R.verb), Array(6).fill('Erledigt'), 'was man nicht einnimmt, ist erledigt');
let U = R.plan(r, []), u0 = R.compose(U, at('2027-01-05', '21:00'))[0]; eq([u0.tag, u0.title, u0.url, u0.act, u0.rem], ['rm-abends', 'Magnesium', '#/heute', 'Eingenommen', ['2027-01-05 abends']]);
eq(R.compose(U, at('2027-01-06', '00:20'))[0].rem, ['2027-01-05 abends'], 'nach Mitternacht zählt es für gestern');
R.tick(U, u0.rem); R.tick(U, u0.rem); eq([U.ticks, R.compose(U, at('2027-01-05', '21:00')), R.idle(U, at('2027-01-05', '21:00'))], [['2027-01-05 abends'], [], { tag: 'rm-abends', title: 'Schon abgehakt', body: 'Magnesium, 21:00 Uhr', url: '', quiet: true }]);
eq(R.compose(U, at('2027-01-06', '21:00')).map(x => x.title), ['Magnesium'], 'am nächsten Tag kommt es wieder'); eq(N(R.plan(r, [], [], [], [], ['2027-01-05 abends']), '2027-01-05', '20:00'), ['2027-01-06', '06:00', 'Vitamin D und Kreatin']);
eq(R.compose({ v: 2, list: r.list, care: { on: false, t: '06:00' } }, at('2027-01-05', '06:00'))[0].act, 'Eingenommen', 'ein Plan aus 2.36 kennt noch keine Haken');

// 5b. Wochen im Zeitraffer: Der Server klingelt zu den angemeldeten Zeiten, das Handy meldet nach jeder Nachricht neu an.
// Jede Einnahme und jeder Termin kommt genau einmal, und keine Nachricht ist leer.
let seed = 7; const rnd = k => (seed = seed * 48271 % 2147483647) % k, D0 = '2027-01-10', HM = () => String(rnd(24)).padStart(2, '0') + ':' + ['00', '15', '30', '45'][rnd(4)];
for (let run = 0; run < 150; run++) {
  const list = Array.from({ length: 1 + rnd(3) }, (_, i) => ({ id: 'l' + i, t: HM(), text: 'L' + i }));
  const ms = Array.from({ length: rnd(4) }, (_, i) => { const a = E.addDays(D0, rnd(12)); return M('m' + i, 'M' + i, [...new Set(Array.from({ length: 1 + rnd(3) }, HM))].sort(), a, rnd(3) ? E.addDays(a, rnd(8)) : ''); });
  const as = Array.from({ length: rnd(4) }, (_, i) => A('a' + i, E.addDays(D0, 2 + rnd(16)), HM(), 'A' + i));
  const p = R.plan({ list, care: { on: false, t: '06:00' }, meds: { on: true }, appt: { on: true } }, [], ms, as, []), said = {}; let last = R.key(p, at(D0, '00:00')), T = R.times(p, at(D0, '00:00')), leer = 0;
  for (let i = 0; i < 20; i++) { const day = E.addDays(D0, i); let m = -1; for (;;) {
    const t = T.find(x => R.mins(x) > m); if (!t) break; m = R.mins(t); const now = at(day, t), L = R.compose(p, now, last); if (!L.length && R.key(p, now) > last) leer++;
    L.forEach(x => (x.meds || [x.tag + ' ' + (/appt/.test(x.tag) ? '' : day + ' ' + t)]).forEach(k => { said[k] = (said[k] || 0) + 1; })); last = R.key(p, now); T = R.times(p, now); } }
  const want = {}; const put = k => { want[k] = 1; }, at0 = R.apptTime({ list });
  for (let i = 0; i < 20; i++) { const day = E.addDays(D0, i); ms.forEach(x => { if (x.a <= day && (!x.b || x.b >= day)) x.T.forEach(t => { if (i || t > '00:00') put(day + ' ' + x.id + ' ' + t); }); }); list.forEach(x => { if (i || x.t > '00:00') put('rm-' + x.id + ' ' + day + ' ' + x.t); }); as.forEach(x => { if (x.d === E.addDays(day, 1)) put('rm-appt-' + x.id + ' '); }); }
  eq([Object.entries(said).sort(), leer], [Object.entries(want).sort(), 0], 'Durchlauf ' + run + ' ' + at0);
}

(async () => {
  const S = await import('../server/api/_core.mjs');
  // 6. Zeitplan: eine Viertelstunde früher, auch über Mitternacht
  eq(['06:00', '21:00', '00:05', '12:15'].map(S.cronFor), ['45 5 * * *', '45 20 * * *', '50 23 * * *', '0 12 * * *']);
  eq([S.ttlOf('06:00'), S.ttlOf('21:00'), S.ttlOf('23:30'), S.ttlOf()], [21600, 10800, 1800, 60], 'höchstens sechs Stunden, nie über Mitternacht');
  // 7. Nur Adressen der Browser-Hersteller
  for (const e of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-by3p.notify.windows.com/w/?token=x', 'https://web.push.apple.com/x', 'https://jmt17.google.com/fcm/send/x']) ok(S.validEndpoint(e), e);
  for (const e of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.boese.de/x', 'https://boesegoogleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'nix', null, 'https://fcm.googleapis.com/' + 'x'.repeat(2000)]) ok(!S.validEndpoint(e), String(e).slice(0, 60));

  // Nachgestellte Dienste: Zeitpläne im Speicher, Push-Dienst mit einstellbarer Antwort, Uhr zum Vorstellen
  const J = () => { const j = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }); return { x: j.x, y: j.y, d: j.d }; };
  const mk = () => {
    const D = new Map(), sent = [], logs = [], queue = []; let clock = Date.parse('2027-01-05T12:00:00Z'), status = 201, calls = { create: 0, update: 0, delete: 0, list: 0 };
    const err = code => Object.assign(new Error(code), { code });
    const sched = {
      async list({ namespace, cursor }) { calls.list++; eq(namespace, 'push'); const all = [...D.keys()].sort(), i = +(cursor || 0); return { data: all.slice(i, i + 2).map(name => ({ name })), cursor: i + 2 < all.length ? String(i + 2) : null }; },
      async create(s) { calls.create++; if (D.has(s.name)) throw err('schedule_already_exists'); D.set(s.name, s); },
      async update(s) { calls.update++; if (!D.has(s.name)) throw err('not_found'); D.set(s.name, Object.assign({}, D.get(s.name), s)); },
      async delete({ name }) { calls.delete++; if (!D.delete(name)) throw err('not_found'); }
    };
    const fetch = async (url, o) => { sent.push({ url, h: o.headers, body: o.body, at: clock }); return { status }; };
    const send = async (topic, m, o) => { eq(topic, 'push'); if (!queue.some(q => q.o.idempotencyKey === o.idempotencyKey)) queue.push({ m: JSON.parse(JSON.stringify(m)), o }); };
    const x = { D, sent, logs, calls, queue, sched, send, fetch, now: () => clock, sleep: async ms => { clock += ms; }, log: (...a) => logs.push(a.join(' ')), set clock(v) { clock = v; }, get clock() { return clock; }, set status(v) { status = v; } };
    x.call = async (body, o) => { const res = await S.api(new Request('https://app.test/api/push', { method: 'POST', headers: Object.assign({ origin: 'https://app.test', host: 'app.test' }, o), body: typeof body === 'string' ? body : JSON.stringify(body) }), x); return [res.status, await res.json()]; };
    return x;
  };
  const dev = (i, key) => ({ key: key || 'k'.repeat(32), e: 'https://fcm.googleapis.com/fcm/send/' + i, k: J(), tz: 'Europe/Berlin', times: ['06:00', '21:00'] });

  // 8. Anmelden, ändern, abmelden
  let X = mk(), h = dev('handy');
  eq(await X.call(Object.assign({ a: 'set' }, h)), [200, { ok: true, n: 2 }]);
  let L = [...X.D.values()];
  eq(L.map(s => [s.expression.cron, s.timezone, s.target.topic, s.payload.t]), [['45 5 * * *', 'Europe/Berlin', 'push', '06:00'], ['45 20 * * *', 'Europe/Berlin', 'push', '21:00']]);
  ok(!/handy|fcm/.test(L.map(s => s.name).join()), 'im Namen steht keine Adresse'); ok(L.every(s => /^[a-f0-9]{16}\.[a-f0-9]{16}\.\d$/.test(s.name)));
  eq(Object.keys(L[0].payload).sort(), ['at', 'e', 'k', 't'], 'mehr weiß der Server nicht');
  await X.call(Object.assign({ a: 'set' }, h, { times: ['07:30'] })); L = [...X.D.values()];
  eq([L.length, L[0].expression.cron, X.calls.create, X.calls.update, X.calls.delete], [1, '15 7 * * *', 2, 1, 1], 'ändern legt nichts Neues an');
  eq(await X.call(Object.assign({ a: 'set' }, h, { times: [] })), [200, { ok: true, n: 0 }]); eq(X.D.size, 0);
  // Neue Adresse nach Neuinstallation: die alte geht mit
  await X.call(Object.assign({ a: 'set' }, h)); const h2 = Object.assign(dev('handy-neu'), { old: h.e }); await X.call(Object.assign({ a: 'set' }, h2));
  eq([...X.D.values()].map(s => s.payload.e), [h2.e, h2.e]);
  // Zweites Gerät mit demselben Schlüssel darf dazu, ein fremdes nicht; höchstens vier Geräte
  eq((await X.call(Object.assign({ a: 'set' }, dev('pc'))))[0], 200); eq(X.D.size, 4);
  eq(await X.call(Object.assign({ a: 'set' }, dev('fremd', 'f'.repeat(32)))), [403, { ok: false, err: 'belegt' }]);
  eq((await X.call({ a: 'off', key: 'f'.repeat(32), e: h2.e }))[0], 403, 'Fremde melden nichts ab'); eq(X.D.size, 4);
  await X.call(Object.assign({ a: 'set' }, dev('drei'))); await X.call(Object.assign({ a: 'set' }, dev('vier')));
  eq(await X.call(Object.assign({ a: 'set' }, dev('fuenf'))), [409, { ok: false, err: 'voll' }]);
  eq((await X.call(Object.assign({ a: 'set' }, h2)))[0], 200, 'ein bekanntes Gerät geht weiter');
  eq(await X.call({ a: 'off', key: h2.key, e: h2.e }), [200, { ok: true, n: 0 }]); eq(X.D.size, 6);
  // Zeiten in der nächsten Viertelstunde: Ihr Zeitplan ist für heute schon vorbei, deshalb gehen sie gleich in die Warteschlange
  X = mk(); h = dev('handy'); X.clock = Date.parse('2027-01-05T12:00:20.400Z'); await X.call(Object.assign({ a: 'set' }, h, { times: ['06:00', '13:02', '13:15', '13:17', '21:00'] }));
  eq(X.queue.map(q => [q.m.payload.t, q.m.scheduledAt, q.o.delaySeconds]), [['13:02', '2027-01-05T11:47:00.000Z', 78], ['13:15', '2027-01-05T12:00:00.000Z', 858]]);
  await X.call(Object.assign({ a: 'set' }, h, { times: ['06:00', '13:02', '21:00'] })); eq(X.queue.length, 2, 'dieselbe Zeit nur einmal');
  X.clock += X.queue[0].o.delaySeconds * 1000; eq(await S.deliver(X.queue[0].m, X), 'ok'); eq(new Date(X.sent.pop().at).toISOString(), '2027-01-05T12:02:00.000Z');
  X = mk(); X.clock = Date.parse('2027-01-05T22:58:00Z'); await X.call(Object.assign({ a: 'set' }, h, { times: ['00:05'] })); eq(X.queue.map(q => q.m.scheduledAt), ['2027-01-05T22:50:00.000Z'], 'über Mitternacht');
  X = mk(); X.clock = Date.parse('2027-01-05T12:00:00Z'); await X.call(Object.assign({ a: 'set' }, h, { times: ['13:00', '14:00'] })); eq(X.queue.length, 0, 'die laufende Minute ist vorbei, später übernimmt der Zeitplan');
  // 9. Unsinn und fremde Seiten
  X = mk(); h = dev('handy');
  for (const [b, o, want] of [['kein json', {}, 400], [{}, {}, 400], [Object.assign({ a: 'set' }, h, { e: 'https://boese.de/x' }), {}, 400], [Object.assign({ a: 'set' }, h, { times: ['6 Uhr'] }), {}, 400], [Object.assign({ a: 'set' }, h, { times: Array.from({ length: 17 }, (_, i) => String(i).padStart(2, '0') + ':00') }), {}, 400], [Object.assign({ a: 'set' }, h, { tz: 'Mond/Krater' }), {}, 400], [Object.assign({ a: 'set' }, h, { k: { x: 'a', y: 'b', d: 'c' } }), {}, 400], [Object.assign({ a: 'was' }, h), {}, 400], [Object.assign({ a: 'set' }, h), { origin: 'https://andere.seite' }, 403], ['x'.repeat(7000), {}, 413]]) eq((await X.call(b, o))[0], want, JSON.stringify(b).slice(0, 80));
  eq([X.D.size, X.sent.length], [0, 0]);
  // Ohne Anmeldung verrät die Adresse nichts; wie viel angemeldet ist, steht nur im Protokoll des Projekts
  const get = async () => { const res = await S.api(new Request('https://app.test/api/push'), X); return [res.status, await res.json(), X.logs[X.logs.length - 1]]; };
  eq(await get(), [200, { ok: true }, 'stand 0 Zeiten 0 Geräte']); await X.call(Object.assign({ a: 'set' }, h)); eq(X.logs[X.logs.length - 1], 'an 2'); eq(await get(), [200, { ok: true }, 'stand 2 Zeiten 1 Geräte']);
  await X.call({ a: 'off', key: h.key, e: h.e }); eq(X.logs[X.logs.length - 1], 'aus 2'); eq((await S.api(new Request('https://app.test/api/push', { method: 'DELETE' }), X)).status, 405);
  eq(await X.call(Object.assign({ a: 'test' }, h)), [409, { ok: false, err: 'unbekannt' }], 'Test nur für angemeldete Geräte');
  X.sched.list = async () => { throw Object.assign(new Error('zu viel'), { code: 'rate_limited' }); };
  eq(await X.call(Object.assign({ a: 'set' }, h)), [502, { ok: false, err: 'server rate_limited' }]); eq(await get(), [200, { ok: true }, 'fehler rate_limited']);

  // 10. Klingeln: leer, signiert mit dem Schlüssel des Geräts, pünktlich
  X = mk(); h = dev('handy'); X.clock = Date.parse('2027-01-05T04:00:00Z'); await X.call(Object.assign({ a: 'set' }, h));
  eq(await X.call({ a: 'test', key: h.key, e: h.e, k: h.k }), [200, { ok: true }]);
  const s0 = [...X.D.values()][0], msg = { name: s0.name, namespace: 'push', scheduledAt: '2027-01-05T04:45:00.000Z', payload: s0.payload };
  const check = q => {
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(q.h.Authorization); ok(m, 'Aufbau');
    const raw = Buffer.from(m[4], 'base64url'); eq([raw.length, raw[0]], [65, 4]); eq(raw.subarray(1, 33).toString('base64url'), h.k.x);
    const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: h.k.x, y: h.k.y }, format: 'jwk' });
    ok(crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')), 'Unterschrift stimmt');
    const cl = JSON.parse(Buffer.from(m[2], 'base64url')); eq(cl.aud, 'https://fcm.googleapis.com'); ok(cl.exp > q.at / 1000 && cl.exp < q.at / 1000 + 86400, 'höchstens 24 Stunden gültig');
    eq(q.body, undefined, 'die Nachricht ist leer');
  };
  check(X.sent.pop());
  // Vercel startet irgendwann zwischen 5:45 und 6:00; geklingelt wird immer um 6:00
  for (const late of [0, 3, 299, 600, 854, 899]) {
    X.clock = Date.parse(msg.scheduledAt) + late * 1000; let again = 0;
    for (;;) {
      try { eq(await S.deliver(msg, X), 'ok'); break; } catch (e) { const d = S.retry(e, { deliveryCount: 1 }); ok(e instanceof S.Early && d.afterSeconds > 0 && d.afterSeconds <= 900); X.clock += d.afterSeconds * 1000; again++; }
    }
    ok(again <= 1, 'höchstens einmal wiederkommen'); const q = X.sent.pop(); eq(new Date(q.at).toISOString(), '2027-01-05T05:00:00.000Z', late + ' s'); check(q); eq([q.h.TTL, q.h.Urgency, q.h.Topic], ['21600', 'high', 'rm0600']);
  }
  // Zu spät gestartet: sofort. Dienst gestört: jede Minute noch einmal, dann aufgeben
  X.clock = Date.parse('2027-01-05T05:20:00Z'); eq(await S.deliver(msg, X), 'ok'); X.sent.length = 0;
  X.status = 503; await assert.rejects(S.deliver(msg, X)); n++; eq(S.retry(new Error('x'), { deliveryCount: 3 }), { afterSeconds: 60 }); eq(S.retry(new Error('x'), { deliveryCount: 9 }), { acknowledge: true });
  X.status = 403; eq(await S.deliver(msg, X), 'abgelehnt'); eq(X.D.size, 2, 'bleibt angemeldet');
  // App entfernt: nur dieses Gerät verschwindet, danach ist der Platz wieder frei
  await X.call(Object.assign({ a: 'set' }, dev('pc'))); X.status = 410; eq(await S.deliver(msg, X), 'weg'); eq([...X.D.values()].map(s => s.payload.e), Array(2).fill(dev('pc').e));
  // Vier Monate nicht geöffnet: hört von selbst auf
  X = mk(); await X.call(Object.assign({ a: 'set' }, h)); const old = [...X.D.values()][0]; X.clock += 121 * 864e5; eq(await S.deliver({ name: old.name, scheduledAt: new Date(X.clock).toISOString(), payload: old.payload }, X), 'alt'); eq([X.D.size, X.sent.length], [0, 0]);
  eq(await S.deliver({ name: 'x', payload: { e: 'https://boese.de' } }, X), 'leer');
  ok(!X.logs.concat(mk().logs).some(l => /fcm|googleapis/.test(l)), 'keine Adresse im Protokoll');
  console.log('push_test: ' + n + ' Prüfungen in Ordnung');
})().catch(e => { console.error(e); process.exit(1); });
