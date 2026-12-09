// Live-Puls (2.24, K76): Pulsmessung nach dem Bluetooth-Standard lesen (8 und 16 Bit, Hautkontakt, RR-Abstände),
// laufende Werte eines Trainings (zeitgewichteter Schnitt, Spitze, Minuten), Spitze je Satz mit Fenster, aktueller
// Wert nur, solange er frisch ist, höchster Satz einer gespeicherten Einheit. Alle Werte erfunden.
'use strict';
const assert = require('assert');
const R = require('../src/hr.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };
const dv = bytes => new DataView(Uint8Array.from(bytes).buffer);

// 1. Messwert lesen
eq(R.parse(dv([0x00, 72])), { bpm: 72, contact: null, rr: [] }, '8 Bit ohne Kontaktangabe');
eq(R.parse(dv([0x01, 0x2c, 0x01])), { bpm: 300, contact: null, rr: [] }, '16 Bit, little endian');
eq(R.parse(dv([0x06, 140])).contact, true, 'Kontakt erkannt');
eq(R.parse(dv([0x04, 140])).contact, false, 'kein Kontakt');
// Energie (2 Byte) wird übersprungen, danach zwei RR-Abstände in 1/1024 s
eq(R.parse(dv([0x18, 120, 0x10, 0x00, 0x00, 0x02, 0x00, 0x04])), { bpm: 120, contact: null, rr: [500, 1000] }, 'Energie und RR');
eq(R.parse(dv([0x10, 90, 0x00, 0x04])).rr, [1000], 'RR ohne Energie');
eq(R.parse(dv([0x00])), null, 'zu kurz');
eq(R.parse(dv([0x01, 80])), null, '16 Bit, aber nur ein Byte');
eq(R.parse(null), null);
ok(R.plausible(30) && R.plausible(230) && !R.plausible(29) && !R.plausible(231) && !R.plausible(NaN) && !R.plausible('80'), 'plausibel');

// 2. Laufende Werte: zeitgewichtet, Lücken zählen höchstens 5 s, Unplausibles fällt weg
const T0 = Date.parse('2026-12-09T18:00:00Z');
let a = null;
for (let s = 0; s <= 60; s++) a = R.add(a, T0 + s * 1000, 100, T0);          // eine Minute 100
for (let s = 61; s <= 120; s++) a = R.add(a, T0 + s * 1000, 140, T0);        // eine Minute 140
a = R.add(a, T0 + 121000, 250, T0);                                           // Ausreißer
a = R.add(a, T0 + 300000, 80, T0);                                            // nach langer Lücke
let sm = R.summary(a);
ok(sm.avg >= 118 && sm.avg <= 121, 'Schnitt etwa 120: ' + sm.avg);
eq([sm.max, sm.min], [140, 80], 'Spitze und Tiefstwert ohne Ausreißer');
eq(sm.m.length, 6, 'Minuten 0 bis 5');
eq([sm.m[0], sm.m[2], sm.m[3], sm.m[5]], [100, 140, null, 80], 'Minutenwerte, Lücke als null');
eq(R.summary(R.add(R.add(null, T0, 90, T0), T0 + 20000, 92, T0)), null, 'unter 30 s nichts behalten');
eq(R.summary(null), null);
eq(R.add(null, T0, 12, T0), null, 'unplausibler erster Wert legt nichts an');

// 3. Spitze je Satz: Fenster ab dem letzten Satz plus 15 s, höchstens 90 s zurück, bis 15 s nach dem Abhaken
const S0 = T0 + 600000;
eq(R.setWindow(S0, null, T0), [S0 - 90000, S0 + 15000], 'erster Satz: 90 s zurück');
eq(R.setWindow(S0, S0 - 40000, T0), [S0 - 25000, S0 + 15000], 'nach dem letzten Satz plus 15 s');
eq(R.setWindow(S0, S0 - 5000, T0), [S0, S0 + 15000], 'schnell nacheinander abgehakt');
eq(R.setWindow(T0 + 30000, null, T0), [T0, T0 + 45000], 'nie vor dem Start');
const samples = [];
for (let s = -120; s <= 20; s++) samples.push({ t: S0 + s * 1000, b: s < -60 ? 160 : s <= 0 ? 120 + s + 60 : 185 - s });
eq(R.peak(samples, S0 - 90000, S0), 180, 'bis zum Abhaken');
eq(R.peak(samples, S0 - 90000, S0 + 15000), 184, 'mit Nachlauf');
eq(R.peak(samples, S0 + 60000, S0 + 70000), null, 'leeres Fenster');

// 4. Aktueller Wert nur, solange er frisch ist
eq(R.current([{ t: S0, b: 99 }], S0 + 9000), 99);
eq(R.current([{ t: S0, b: 99 }], S0 + 11000), null, 'älter als 10 s');
eq(R.current([], S0), null);

// 5. Höchster Satz einer gespeicherten Einheit
eq(R.topSet({ entries: [{ ex: 'legpress', sets: [{ hr: 150 }, { hr: 162 }] }, { ex: 'row', sets: [{ hr: 158 }, {}] }] }), { hr: 162, ex: 'legpress' });
eq(R.topSet({ entries: [{ ex: 'x', sets: [{}] }] }), null);
eq(R.topSet(null), null);

console.log('hr_test: ' + n + ' Prüfungen grün');
