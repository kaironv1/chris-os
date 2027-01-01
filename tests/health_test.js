/* Beschwerden im Tagesverlauf (2.16): Tageszeiten, Einträge je Tageszeit, Tagessumme in day.sym, Rückkehr zur
   schlichten Form, Verlauf in Worten, Tageszeiten in der Auswertung einer Beschwerde; Episoden, Verläufe und
   Frühwarnung rechnen weiter mit dem ganzen Tag. Aufruf: node tests/health_test.js */
'use strict';
const assert = require('assert');
const path = require('path');
const H = require(path.join(__dirname, '..', 'src', 'health.js'));
const E = require(path.join(__dirname, '..', 'src', 'engine.js'));
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const eq = (a, b, msg) => { assert.deepStrictEqual(a, b, msg); n++; };
const T = '2026-11-27';
const add = k => E.addDays(T, k);
const state = () => ({ health: { days: {}, profile: {}, measures: [], epOut: {} }, training: { sessions: [], runs: [] }, settings: { week: {} }, nutrition: { log: {} } });
const clean = x => JSON.parse(JSON.stringify(x, (k, v) => (k === 't' ? undefined : v)));

// 1. Tageszeiten: Reihenfolge, Wörter, Uhrzeiten; Nachts ist der Anfang des Datums wie der Schlaf der letzten Nacht
eq(H.TZ.map(z => z.id), ['ganz', 'nacht', 'morgen', 'tags', 'abend']);
eq(H.TZ.map(z => z.l), ['Ganzer Tag', 'Nachts', 'Morgens', 'Tagsüber', 'Abends']);
eq(H.TZ.map(z => z.h), ['ohne Tageszeit', '0 bis 5 Uhr', '5 bis 11 Uhr', '11 bis 18 Uhr', 'ab 18 Uhr']);
eq([0, 4, 5, 10, 11, 17, 18, 23].map(H.tzAt), ['nacht', 'nacht', 'morgen', 'morgen', 'tags', 'tags', 'abend', 'abend']);
eq([H.tzById('abend').w, H.tzById('xyz').id], ['abends', 'ganz']);

// 2. Ein Tag wie bisher ist ein Eintrag für den ganzen Tag
eq(H.parts(null), []);
eq(H.parts({ sym: {}, meas: [], f: {} }), [], 'leerer Tag ohne Einträge');
eq(H.parts({ sym: { kopf: 2, hals_kratzen: 0 } }), [{ k: 'ganz', sym: { kopf: 2, hals_kratzen: 0 }, none: false }]);
eq(H.parts({ sym: {}, none: true }), [{ k: 'ganz', sym: {}, none: true }]);
eq(H.entryText(H.parts({ sym: { kopf: 2, 'bm:nacken': 1 } })[0]), 'Kopfschmerzen mittel, Schmerz Nacken leicht');
eq(H.entryText({ sym: {}, none: true }), 'nichts gespürt');
eq(H.entryText(null), '');

// 3. Morgens Kopfschmerzen, abends nichts mehr: zwei Einträge, die Tagessumme bleibt ein Tag mit Kopfschmerzen
let x = { sym: {}, meas: [], f: {} };
H.tzEntry(x, 'morgen').sym.kopf = 2; H.syncDay(x);
eq(clean(x), { sym: { kopf: 2 }, meas: [], f: {}, tz: { morgen: { sym: { kopf: 2 }, none: false } }, none: false });
H.tzEntry(x, 'abend').none = true; H.syncDay(x);
eq([x.sym, x.none, H.hasData(x)], [{ kopf: 2 }, false, true]);
eq(H.parts(x).map(p => [p.k, H.entryText(p)]), [['morgen', 'Kopfschmerzen mittel'], ['abend', 'nichts gespürt']]);
eq(H.courseText(x, 'kopf'), 'morgens mittel, abends ohne');
eq(H.course(x, 'kopf'), [{ k: 'morgen', v: 2 }, { k: 'abend', v: 0 }]);
eq([H.tzWords(x, 'kopf'), H.tzWords(x, 'hals_kratzen'), H.courseText(x, 'hals_kratzen')], ['morgens', '', '']);
ok(typeof x.tz.abend.t === 'number', 'Eintrag merkt sich die Zeit der letzten Änderung');
// Tagsüber leichter: die Tagessumme ist das Stärkste über den Tag
H.tzEntry(x, 'tags').sym.kopf = 1; H.tzEntry(x, 'tags').sym.hals_kratzen = 3; H.syncDay(x);
eq([x.sym, H.courseText(x, 'kopf'), H.tzWords(x, 'hals_kratzen')], [{ kopf: 2, hals_kratzen: 3 }, 'morgens mittel, tagsüber leicht, abends ohne', 'tagsüber']);
// Eine Beschwerde in einem Eintrag mit „nichts gespürt“ hebt das „nichts“ auf
const ab = H.tzEntry(x, 'abend'); ab.sym.niesen = 1; H.syncDay(x);
eq([x.tz.abend.none, x.sym.niesen], [false, 1]);

// 4. Ein Tag von früher wird beim ersten Eintrag je Tageszeit zu seinem Eintrag für den ganzen Tag; nichts geht verloren
x = { sym: { hals_kratzen: 1 }, meas: ['tee'], f: { kaffee: 2 }, sleepH: 6 };
H.tzEntry(x, 'abend').sym.husten = 2; H.syncDay(x);
eq([clean(x.tz), x.sym, x.meas, x.f, x.sleepH], [{ ganz: { sym: { hals_kratzen: 1 }, none: false }, abend: { sym: { husten: 2 }, none: false } }, { hals_kratzen: 1, husten: 2 }, ['tee'], { kaffee: 2 }, 6]);
eq(H.parts(x).map(p => p.k), ['ganz', 'abend']);
// Kommt der Eintrag am Abend wieder weg, ist der Tag wieder in der schlichten Form wie vorher
delete x.tz.abend.sym.husten; H.syncDay(x);
eq(clean(x), { sym: { hals_kratzen: 1 }, meas: ['tee'], f: { kaffee: 2 }, sleepH: 6, none: false });
// „Nichts gespürt“ für den ganzen Tag bleibt erhalten
x = { sym: {}, none: true }; H.tzEntry(x, 'morgen').sym.kopf = 1; H.syncDay(x);
eq([clean(x.tz), x.sym, x.none], [{ ganz: { sym: {}, none: true }, morgen: { sym: { kopf: 1 }, none: false } }, { kopf: 1 }, false]);
delete x.tz.morgen; H.syncDay(x);
eq(clean(x), { sym: {}, none: true });
// Alles weg: keine Einträge, kein „nichts“
x = { sym: {} }; H.tzEntry(x, 'nacht').sym.beine_unruhig = 1; H.syncDay(x); delete x.tz.nacht.sym.beine_unruhig; H.syncDay(x);
eq(clean(x), { sym: {}, none: false });
// Unbekannte Tageszeit landet beim ganzen Tag; leere Werte fallen weg, Stärken über 3 werden 3
x = { sym: {} }; H.tzEntry(x, 'mittag').sym.kopf = 5; H.syncDay(x);
eq(clean(x), { sym: { kopf: 3 }, none: false });
x = { sym: {} }; const em = H.tzEntry(x, 'morgen'); em.sym = { kopf: 0, niesen: 2 }; H.syncDay(x);
eq(x.tz.morgen.sym, { niesen: 2 });

// 5. Auswertung einer Beschwerde: wann am Tag und ob sie später am Tag fehlte; Tage ohne Tageszeit zählen nicht mit
const S = state(), D = S.health.days;
const day = (k, entries) => { const y = { sym: {}, meas: [], f: {} }; Object.entries(entries).forEach(([tz, s]) => { const e = H.tzEntry(y, tz); if (s === 'none') e.none = true; else Object.assign(e.sym, s); }); H.syncDay(y); D[add(k)] = y; };
day(-1, { morgen: { kopf: 2 }, abend: 'none' });
day(-2, { morgen: { kopf: 1 }, tags: { kopf: 1 } });
day(-3, { nacht: { kopf: 1 }, morgen: { kopf: 2 }, tags: 'none' });
day(-4, { abend: { kopf: 1 } });
D[add(-5)] = { sym: { kopf: 2 }, meas: [], f: {} };
D[add(-6)] = { sym: {}, none: true, meas: [], f: {} };
const X = H.symDetail(S, 'kopf', add(-13), T);
eq([X.n, X.of], [5, 6], 'fünf Tage mit Kopfschmerzen, sechs erfasst');
eq(X.tz, { n: { nacht: 1, morgen: 3, tags: 1, abend: 1 }, days: 4, eased: 2 });
eq(H.symDetail(S, 'niesen', add(-13), T).tz, { n: { nacht: 0, morgen: 0, tags: 0, abend: 0 }, days: 0, eased: 0 });

// 6. Alles, was Tage zählt, nutzt die Tagessumme: Verläufe, Episoden, Frühwarnung
const tr = H.trend(S, add(-13), T);
eq([tr.symDays, tr.top[0].key, tr.top[0].n, tr.top[0].lv], [5, 'kopf', 5, [0, 2, 3, 0]]);
const S2 = state();
const sick = (k, entries) => { const y = { sym: {}, meas: [], f: {} }; Object.entries(entries).forEach(([tz, s]) => Object.assign(H.tzEntry(y, tz).sym, s)); H.tzEntry(y, 'abend').none = true; H.syncDay(y); S2.health.days[add(k)] = y; };
sick(-2, { morgen: { hals_kratzen: 1 } });
sick(-1, { morgen: { hals_kratzen: 1 }, tags: { nase_lauf: 1 } });
const eps = H.episodes(S2, T);
eq([eps.length, eps[0].start, eps[0].length, eps[0].first], [1, add(-2), 2, ['hals_kratzen']]);
const w = H.warning(S2, T);
eq([w.level, w.basedOnYesterday], ['achtung', true], 'Anzeichen von gestern zählen, auch wenn abends nichts mehr war');
eq(w.reasons[0], 'Halskratzen leicht, Laufende Nase leicht (gestern)');
eq(H.infScore(S2.health.days[add(-1)]), 2, 'Infekt-Wert aus der Tagessumme');

// 2.26: Lippenherpes und „Schnupfen im Anflug“ (Wunsch vom 10.12.)
const anflug = H.symById('schnupfen_anflug'), herpes = H.symById('lippenherpes');
eq([anflug.l, anflug.g, anflug.inf, herpes.l, herpes.g, herpes.inf, herpes.fach], ['Schnupfen im Anflug', 'Infekt', 1, 'Lippenherpes', 'Mund', undefined, ['allg', 'haut']]);
ok(H.QUICK.includes('schnupfen_anflug') && H.QUICK.includes('lippenherpes'), 'beide stehen auf Heute bei den Schnellwahl-Chips');
eq(H.QUICK.indexOf('schnupfen_anflug'), H.QUICK.indexOf('nase_lauf') - 1, 'der Anflug steht vor der laufenden Nase');
eq(new Set(H.SYMPTOMS.map(x => x.id)).size, H.SYMPTOMS.length, 'keine Beschwerde doppelt');
// Der Anflug allein löst die Frühwarnung aus und beginnt eine Episode
const S3 = state();
S3.health.days[T] = { sym: { schnupfen_anflug: 1 }, meas: [], f: {} };
let w3 = H.warning(S3, T);
eq([H.infScore(S3.health.days[T]), w3.level, w3.reasons[0]], [1, 'achtung', 'Schnupfen im Anflug leicht']);
eq(H.episodes(S3, T).map(e => e.first), [['schnupfen_anflug']]);
// Lippenherpes allein ist kein Erkältungszeichen: keine Warnung, keine Episode, aber ein Tag mit Beschwerden
const S4 = state();
S4.health.days[T] = { sym: { lippenherpes: 2 }, meas: [], f: {} };
const w4 = H.warning(S4, T);
eq([H.infScore(S4.health.days[T]), w4.level, H.episodes(S4, T).length, H.hasData(S4.health.days[T])], [0, 'ruhig', 0, true]);
eq(H.describe(S4.health.days[T]), 'Lippenherpes mittel');
// Mit einem Erkältungszeichen zusammen zählt nur das Erkältungszeichen
S4.health.days[T].sym.hals_kratzen = 1;
eq([H.infScore(S4.health.days[T]), H.warning(S4, T).reasons[0]], [1, 'Halskratzen leicht']);

// 2.38: „Aufgefallen“ unter Körper, Verlauf: höchstens drei Sätze, der deutlichste zuerst, keine zwei über dasselbe, nie ein Warum
const jahr = f => { const S = state(); S.health.profile.sleepGoal = 7.5; for (let k = -59; k <= 0; k++) S.health.days[add(k)] = Object.assign({ sym: {}, meas: [], f: {}, sleepH: 7.5, none: true }, f(k) || {}); return S; };
const auf = (S, k = -29) => H.noticed(S, add(k), T).map(s => s.replace(/\u00a0/g, ' '));
const KO = [-3, -7, -11, -15, -19, -23], KURZ = [-5, -13, -21];
let L = auf(jahr(k => (KO.includes(k) ? { sym: { kopf: 2 }, none: false, sleepH: 5.5 } : KURZ.includes(k) ? { sleepH: 6 } : null)));
eq(L[0], 'Kopfschmerzen: An 6 von 6 Tagen hattest du unter 6,5 h geschlafen, sonst an 13 % der Tage.');
ok(L.length <= 3 && L.includes('Beschwerden häufiger als in der Zeit davor: an 20 % der Tage statt an 0 %.'), L);
// Zwei Beschwerden mit demselben Begleiter: nur ein Satz darüber
L = auf(jahr(k => (KO.includes(k) ? { sym: { kopf: 2, 'bm:nacken': 1 }, none: false, sleepH: 5.5 } : null)));
eq(L.filter(s => s.includes('unter 6,5 h geschlafen')).length, 1, L);
// Infekte: die drei Nächte davor gegen normale Nächte
L = auf(jahr(k => ([-20, -19, -18, -6, -5, -4].includes(k) ? { sym: { hals_kratzen: 1, nase_lauf: 2 }, none: false } : [-23, -22, -21, -9, -8, -7].includes(k) ? { sleepH: 5.5 } : null)));
eq(L[0], 'Infekte: In den Nächten davor hast du im Schnitt 5,5 h geschlafen, sonst 7,5 h.');
// Ein Wochentag sticht heraus; der 27.11.2026 ist ein Freitag, dienstags also -3, -10, -17, -24
L = auf(jahr(k => ([-3, -10, -17, -24].includes(k) ? { sym: { 'bm:nacken': 1 }, none: false } : null)));
ok(L.some(s => s.startsWith('Beschwerden vor allem dienstags: an 4 von 4 Tagen, sonst an 0 %')), L);
// Nichts Auffälliges oder zu wenig Einträge: kein Satz
eq(auf(jahr(() => null)), []);
eq(auf(jahr(k => (KO.includes(k) ? { sym: { kopf: 2 }, none: false, sleepH: 5.5 } : null)), -9), [], 'zehn Tage reichen nicht');
// Jeder Begleiter, den die Auswertung kennt, hat ein Satzende; kein Satz nennt einen Grund
const src = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'health.js'), 'utf8'), Env = require(path.join(__dirname, '..', 'src', 'env.js'));
const say = src.slice(src.indexOf('const SAY = {'), src.indexOf('const sayOf')), det = src.slice(src.indexOf('function symDetail'), src.indexOf('const factors = [];', src.indexOf('function symDetail'))), ons = src.slice(src.indexOf('function onsetFactors'), src.indexOf('const res = [];'));
const labels = (det + ons).match(/\['[^']+', \(?d/g).map(x => x.slice(2, x.indexOf("',"))).concat(Env.tests({ days: {} }, Env.sel(state())).map(t => t[0]).filter(l => !/pollen /i.test(l)));
ok(labels.length >= 20, labels.length); labels.forEach(l => ok(say.includes("'" + l + "': '"), 'Satzende fehlt: ' + l)); ok(!/weil|wegen|führt|verursach|deshalb|Grund/.test(say), 'kein Warum');

console.log('health_test: ' + n + ' Prüfungen bestanden');
