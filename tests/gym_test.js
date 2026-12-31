// Trainer (2.17): Muskeln und Gerätearten, Studio-Katalog, Plan bearbeiten, Satzvolumen, Varianten, Trainer-
// Vorschläge, Ernährungsziele, Wochenplan, Einkaufsliste, Vorbereiten, KI-Kontext (nur Trainingsdaten), KI-Antwort
// lesen und übernehmen, Import aus Text, Schwerpunkt Haltung und Muskelaufbau (2.31), Aufwärmsatz und Kraft für enge
// Stellen aus dem Beweglichkeits-Check (2.33). Testdaten aus tests/fixtures, Trainings erfunden.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.Engine = require('../src/engine.js');
const E = global.Engine;
const F = require('../src/food.js');
const G = require('../src/gym.js');
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };
const TODAY = '2026-11-30'; // Montag
const state = () => { const S = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'test-seed.json'), 'utf8')); S.coach = { profile: {}, declined: {}, declinedAlt: {}, hidden: [], ai: { chat: [], share: {} }, shop: {} }; S.training.sessions = []; S.training.bodyweight = [{ date: '2026-11-17', kg: 72 }]; return S; };
const sess = (S, date, entries) => S.training.sessions.push({ id: 's' + date, date, plan: 'A', name: 'Ganzkörper A', entries });
const set = (kg, reps, k) => Array.from({ length: k || 3 }, () => ({ kg, reps, done: true }));

// 1. Muskeln und Gerätearten aus Gruppe und Name
let S = state();
const X = S.training.exercises;
eq(G.musclesOf(X.legpress), { p: ['quad'], s: ['gesaess', 'adduktor'] });
eq(G.musclesOf(X.legext), { p: ['quad'], s: [] });
eq(G.musclesOf(X.bicep).p, ['bizeps']); eq(G.musclesOf(X.tricep).p, ['trizeps']);
eq(G.musclesOf(X.latraise), { p: ['schulter'], s: [] }); eq(G.musclesOf(X.shoulderpress), { p: ['schulter'], s: ['trizeps'] });
eq([G.kindOf(X.legpress), G.kindOf(X.cablerow), G.kindOf(X.rdl), G.kindOf(X.plank)], ['maschine', 'kabel', 'frei', 'koerper']);

// 2. Katalog: ohne Doppelte (gleicher Name auch in anderen Worten), ausblenden, übernehmen
let all = G.entries(S);
ok(all.some(c => c.id === 'legext' && c.lib) && !all.some(c => c.id === 'g_legext'), 'Beinstrecker nur einmal');
ok(!all.some(c => c.id === 'g_lunge'), 'Ausfallschritte im Gehen = Ausfallschritte gehend');
ok(all.some(c => c.id === 'g_hacksquat') && !all.some(c => String(c.id).startsWith('h_')));
S.coach.hidden.push('hacksquat');
ok(!G.entries(S).some(c => c.id === 'g_hacksquat') && G.entries(S, { all: true }).some(c => c.id === 'g_hacksquat'));
eq(G.ensure(S, 'g_pecdeck'), 'g_pecdeck');
eq([X.g_pecdeck.name, X.g_pecdeck.estimate, X.g_pecdeck.rest, X.g_pecdeck.kind], ['Butterfly', true, 75, 'maschine']);
eq([G.ensure(S, 'g_gibtsnicht'), G.ensure(S, 'legpress')], [null, 'legpress']);
const cu = G.customExercise(S, { name: ' Beinstrecker einbeinig ', group: 'Beine', sets: '4', repMin: '12', repMax: '8', rest: '5', start: '' });
eq([X[cu].name, X[cu].sets, X[cu].repMin, X[cu].repMax, X[cu].rest, X[cu].estimate, X[cu].muscles.p], ['Beinstrecker einbeinig', 4, 12, 12, 15, true, ['quad', 'gesaess']]);

// 3. Plan bearbeiten: hinzufügen, ersetzen (Supersatz bleibt am Platz), verschieben, entfernen (Partner wird normal)
S = state();
const A = S.training.plans[0];
ok(G.planAdd(S, 'A', 'legext')); eq(A.items[A.items.length - 1], { ex: 'legext' });
ok(G.planAdd(S, 'A', 'g_hacksquat', 0)); eq(A.items[1].ex, 'g_hacksquat'); ok(!!S.training.exercises.g_hacksquat);
const fp = A.items.findIndex(it => it.ex === 'facepull');
eq(G.planReplace(S, 'A', fp, 'g_rearcable'), 'facepull');
eq([A.items[fp].ex, A.items[fp].ss], ['g_rearcable', 'A1']); ok(S.training.exercises.g_rearcable.alts.includes('facepull'));
ok(G.planMove(S, 'A', 0, 1) && A.items[0].ex === 'g_hacksquat'); ok(!G.planMove(S, 'A', 0, -1));
const lr = A.items.findIndex(it => it.ex === 'latraise');
eq(G.planRemove(S, 'A', lr).ex, 'latraise'); ok(!('ss' in A.items[fp]), 'Partner ohne Supersatz');
eq(G.planRemove(S, 'Z', 0), null);

// 4. Satzvolumen: geplant aus den Plänen (Hilfsmuskeln halb), geschafft in 7 Tagen, Stufen
S = state();
let v = Object.fromEntries(G.volume(S, TODAY).map(m => [m.k, m]));
eq([v.quad.planned, v.brust.planned, v.ruecken.planned, v.gesaess.planned], [6, 3, 9, 11]);
sess(S, '2026-11-28', [{ ex: 'legpress', sets: set(80, 10) }, { ex: 'chestpress', sets: set(40, 10, 2) }]);
sess(S, '2026-11-20', [{ ex: 'legpress', sets: set(80, 10) }]);
v = Object.fromEntries(G.volume(S, TODAY).map(m => [m.k, m]));
eq([v.quad.done, v.gesaess.done, v.brust.done, v.trizeps.done], [3, 1.5, 2, 1]);
eq([G.volState(5), G.volState(8), G.volState(12), G.volState(24)], ['wenig', 'mittel', 'gut', 'viel']);

// 5. Varianten: gleiche Hauptmuskeln, andere Geräteart zuerst, nichts aus den Plänen, Zuhause bleibt zuhause
S = state();
let alt = G.alternatives(S, 'legpress', { today: TODAY });
ok(alt.length >= 3 && alt.every(a => a.muscles.p.includes('quad')) && !alt.some(a => G.inPlans(S).has(a.id)));
ok(alt[0].kind !== 'maschine' && /statt Maschine/.test(alt[0].why));
S.coach.declinedAlt.legpress = [alt[0].id];
ok(G.alternatives(S, 'legpress', { today: TODAY })[0].id !== alt[0].id, 'abgelehnte Variante rutscht nach hinten');
ok(G.alternatives(S, 'h_goblet', { today: TODAY }).every(a => a.id.startsWith('h_')));

// 6. Vorschläge: Zwicken, Stillstand, neue Variante nach 8 Wochen, Volumen, Wiederholungen, Reserve, Wiegen, Gewicht
S = state();
let ids = G.tips(S, TODAY, {}).map(t => t.id);
ok(ids.includes('vol:brust') && ids.includes('reps') && ids.includes('weigh') && !ids.includes('rirdata'));
const reps = G.tips(S, TODAY, {}).find(t => t.id === 'reps');
ok(!reps.exs.includes('latraise') && reps.exs.includes('bicep') && reps.exs.includes('tricep') && !reps.exs.includes('legpress'));
// acht Wochen Beinpresse ohne Fortschritt in den letzten drei, Bankdrücken mit Fortschritt
for (let w = 9; w >= 0; w--) sess(S, E.addDays(TODAY, -w * 7 - 2), [{ ex: 'legpress', sets: set(w > 2 ? 70 + (9 - w) * 2.5 : 85, 10), rir: 3 }, { ex: 'chestpress', sets: set(30 + (9 - w) * 2.5, 10), rir: 2 }]);
let tips = G.tips(S, TODAY, {});
ids = tips.map(t => t.id);
ok(ids.includes('stall:legpress') && !ids.includes('stall:chestpress'), 'Stillstand nur bei der Beinpresse');
ok(ids.includes('var:chestpress') && !ids.includes('var:legpress'), 'Variante nach 8 Wochen, nicht doppelt zum Stillstand');
ok(tips.find(t => t.id === 'stall:legpress').alt);
S.training.sessions[S.training.sessions.length - 1].entries[0].pain = true;
tips = G.tips(S, TODAY, {}); eq(tips[0].id, 'pain:legpress');
ok(/ärztlich oder physiotherapeutisch/.test(tips[0].text));
S.coach.declined['var:chestpress'] = TODAY;
ok(!G.tips(S, TODAY, {}).some(t => t.id === 'var:chestpress'), 'abgelehnt bleibt 8 Wochen weg');
// Reserve: ohne Angaben ein Hinweis, mit hoher Reserve „näher an die Grenze“
S = state();
sess(S, '2026-11-25', [{ ex: 'legpress', sets: set(80, 10) }]); sess(S, '2026-11-27', [{ ex: 'legpress', sets: set(80, 10) }]);
ok(G.tips(S, TODAY, {}).some(t => t.id === 'rirdata'));
S.training.sessions.forEach(s => { s.entries = ['legpress', 'chestpress', 'cablerow'].map(ex => ({ ex, sets: set(40, 10), rir: 4 })); });
ok(G.tips(S, TODAY, {}).some(t => t.id === 'rirhigh'));
// Gewicht: steht in 4 Wochen; Eiweiß unter 85 % des Ziels
S.training.bodyweight = [['2026-11-02', 72], ['2026-11-10', 72.1], ['2026-11-18', 71.9], ['2026-11-28', 72]].map(([date, kg]) => ({ date, kg }));
ok(Math.abs(G.weightTrend(S, TODAY).perMonth) <= 0.1);
ids = G.tips(S, TODAY, { proteinAvg: 95, proteinTarget: 130 }).map(t => t.id);
ok(ids.includes('gain') && ids.includes('protein') && !ids.includes('weigh'));
S.training.bodyweight = [['2026-11-02', 72], ['2026-11-16', 73], ['2026-11-29', 74.5]].map(([date, kg]) => ({ date, kg }));
ok(G.weightTrend(S, TODAY).perMonth > 1.2 && G.tips(S, TODAY, {}).some(t => t.id === 'gainfast'));

// 7. Ernährungsziele: 1,8 g Eiweiß je kg, Überschuss 300 kcal, Spannen
S = state();
let T = G.targets(S, TODAY);
eq([T.w, T.protein, T.proteinLo, T.proteinHi, T.perMeal, T.fat, T.meals, T.exact, T.surplus], [72, 130, 115, 160, 30, 65, 4, true, 300]);
ok(T.kcal >= 2600 && T.kcal <= 3200 && T.kcal % 50 === 0);
S.coach.profile.goal = 'halten';
eq([G.targets(S, TODAY).surplus, G.targets(S, TODAY).protein], [0, 115]);

// 8. Rezepte: alle Zutaten erkannt, jede Hauptmahlzeit mit genug Eiweiß
for (const r of G.RECIPES) { const m = G.macros(r.z, F); eq(m.unknown, [], r.id); ok(m.p >= (r.slot === 'sn' ? 20 : 25), r.id + ' Eiweiß ' + m.p); }
ok(G.RECIPES.filter(r => r.tags.includes('fisch') || r.tags.includes('fleisch')).length === 2);

// 9. Wochenplan: Bürotage mitnehmen und vorkochen, Homeoffice schnell, Lachs und Steak am Abend, Kalorien passen
S = state(); S.coach.profile = { trainDays: [2, 5], fishDay: 1, meatDay: 6, trainTime: 'abends' };
const W = G.weekPlan(S, TODAY, F);
eq(W.days.map(d => d.kind), ['ho', 'buero', 'buero', 'buero', 'ho', 'frei', 'frei']);
for (const d of W.days) {
  ok(Math.abs(d.kcal - W.targets.kcal) < 450, d.date + ' kcal ' + d.kcal);
  ok(d.p >= W.targets.protein * 0.9 && d.p <= 230, d.date + ' Eiweiß ' + d.p);
  if (d.kind === 'buero') ok(d.items.filter(i => i.slot !== 'ab').every(i => G.RECIPES.find(r => r.id === i.id).tags.includes('mitnehmen')), 'Büro zum Mitnehmen');
}
eq([W.days[0].items.find(i => i.slot === 'ab').id, W.days[5].items.find(i => i.slot === 'ab').id], ['lachs', 'steak']);
eq(W.days.filter(d => d.items.some(i => i.id === 'lachs' || i.id === 'steak')).length, 2);
ok(W.days[1].items.find(i => i.slot === 'mi').id === W.days[2].items.find(i => i.slot === 'mi').id, 'Di und Mi dasselbe vorgekochte Mittagessen');
eq([W.days[1].train, W.days[1].items.find(i => i.slot === 'sn').id, W.days[1].items.find(i => i.slot === 'sn').time], [true, 'shake', '16:30']);
ok(W.days.every(d => d.items.every(i => !/\d\.\d/.test(i.text))), 'keine Kommazahlen mit Punkt im Text');
S.coach.profile.avoid = 'tofu seitan';
ok(G.weekPlan(S, TODAY, F).days.every(d => d.items.every(i => !/tofu|seitan/i.test(i.text))), 'Abneigungen');
S.coach.profile = { diet: 'vegan' };
ok(!G.weekPlan(S, TODAY, F).days.some(d => d.items.some(i => i.id === 'lachs' || i.id === 'steak')));
// Einkaufsliste und Vorbereiten
const L = G.shopList(W);
ok(L.length > 20 && L.every(x => x.dept && x.amt));
eq(L.find(x => x.name === 'Tomatensoße') ? L.find(x => x.name === 'Tomatensoße').dept : 'Vorrat', 'Vorrat');
eq(L.find(x => x.name === 'Lachs').dept, 'Fisch und Fleisch');
ok(L.some(x => /^\d+ Eier$/.test(x.amt)) && L.some(x => /Bananen$/.test(x.amt)));
const order = ['Vorrat', 'Obst und Gemüse', 'Kühlregal', 'Fisch und Fleisch', 'Tiefkühl', 'Brot'];
ok(L.every((x, i) => !i || order.indexOf(L[i - 1].dept) <= order.indexOf(x.dept)), 'nach Abteilung sortiert');
const P = G.prepList(W);
ok(P.some(x => x.when === 'Montag' && /2 Portionen für Dienstag und Mittwoch/.test(x.text)), JSON.stringify(P));
ok(P.every((x, i) => !i || P[i - 1].date <= x.date));
eq(G.timing(S, 'buero', true).length, 4);

// 10. KI-Kontext: nur Trainingsdaten, nichts aus Gesundheit, Outfit, Raum, Namen oder Orten
S = state(); S.health.days = { [TODAY]: { sym: { kopf: 2 } } }; S.vault = { data: 'x' };
sess(S, '2026-11-28', [{ ex: 'legpress', sets: set(80, 10), rir: 2, pain: true }]);
sess(S, '2026-09-01', [{ ex: 'legpress', sets: set(70, 10) }]);
let C = G.aiContext(S, TODAY, {});
const txt = JSON.stringify(C);
eq(Object.keys(C), ['zweck', 'schwerpunkt', 'profil', 'ziele_aus_der_app', 'plaene', 'katalog', 'saetze_pro_muskel_und_woche', 'trainings_letzte_8_wochen', 'koerpergewicht', 'laeufe_letzte_4_wochen']);
for (const bad of ['kopf', 'Alex', 'Musterstadt', '1990', 'wardrobe', 'vault', 'health', 'Allergie', S.profile.name]) ok(!txt.includes(bad), 'nicht im Kontext: ' + bad);
eq(C.trainings_letzte_8_wochen.length, 1); eq(C.trainings_letzte_8_wochen[0].uebungen[0].zwickt, true);
ok(C.plaene.length === 2 && C.plaene[0].uebungen[0].id === 'legpress' && C.katalog.every(k => !G.inPlans(S).has(k.id)));
C = G.aiContext(S, TODAY, { week: true, food: true, foodAvg: { eiweiss_g: 110 } });
eq([C.arbeitswoche.length, C.arbeitswoche[1].art, C.ernaehrung_schnitt_14_tage.eiweiss_g], [7, 'Büro mit langem Arbeitsweg', 110]);
// Erholung (2.18, K67): nur Schlafstunden und die Stufe der Frühwarnung
eq(C.erholung, undefined);
C = G.aiContext(S, TODAY, { health: { sleep: [...Array(16)].map((_, i) => ({ d: E.addDays(TODAY, i - 15), h: 6.5 + (i % 3) / 2, q: 2 })), goal: 7.5, warn: 'Achtung' } });
eq([C.erholung.schlaf_letzte_14_naechte.length, Object.keys(C.erholung.schlaf_letzte_14_naechte[0]), C.erholung.fruehwarnung_heute, C.erholung.schlafziel_stunden], [14, ['datum', 'stunden'], 'Achtung', 7.5]);
ok(!JSON.stringify(C).includes('kopf') && /erholung/.test(G.aiSystem()));
ok(/Diagnosen/.test(G.aiSystem()) && /JSON-Block/.test(G.aiSystem()) && /ids aus "plaene" und "katalog"/.test(G.aiSystem()));

// 11. KI-Antwort lesen und übernehmen (nur bekannte Pläne und Übungen)
const ans = 'Hier mein Vorschlag.\n```json\n' + JSON.stringify({ aenderungen: [
  { typ: 'ersetzen', plan: 'A', alt: 'facepull', neu: 'g_rearcable', grund: 'Neuer Reiz' },
  { typ: 'hinzufuegen', plan: 'B', neu: 'legext' }, { typ: 'wdh', uebung: 'latraise', min: 12, max: 20 },
  { typ: 'pause', uebung: 'legpress', sekunden: 150 }, { typ: 'saetze', uebung: 'bicep', anzahl: 4 },
  { typ: 'ersetzen', plan: 'A', alt: 'gibtsnicht', neu: 'legext' }, { typ: 'entfernen', plan: 'B', alt: 'plank' }],
  wochenplan: { tage: [{ tag: 'Montag', mahlzeiten: [{ zeit: '07:00', name: 'Skyr-Bowl', zutaten: '250 g Skyr, 60 g Haferflocken roh' }] }], tipps: ['Viel trinken'] } }) + '\n```';
const r = G.aiParse(S, ans);
eq(r.changes.map(c => c.t), ['ersetzen', 'hinzufuegen', 'wdh', 'pause', 'saetze', 'entfernen']); eq(r.errors.length, 1);
ok(r.changes.every(c => G.applyChange(S, c)));
ok(S.training.plans[0].items.some(it => it.ex === 'g_rearcable') && S.training.plans[1].items.some(it => it.ex === 'legext') && !S.training.plans[1].items.some(it => it.ex === 'plank'));
const XX = S.training.exercises;
eq([XX.latraise.repMin, XX.latraise.repMax, XX.legpress.rest, XX.bicep.sets], [12, 20, 150, 4]);
const wk = G.weekFromAi(S, r.week, TODAY, F);
eq([wk.src, wk.days.length, wk.days[0].items[0].name, wk.days[0].items[0].time, wk.tips], ['ki', 7, 'Skyr-Bowl', '07:00', ['Viel trinken']]);
ok(wk.days[0].items[0].p > 30 && wk.days[1].items.length === 0);
eq(G.aiParse(S, 'Nur Text, keine Änderungen.').changes, []);
eq(G.aiParse(S, '```json\n{kaputt\n```').errors.length, 1);

// 12. Import aus Text
S = state();
eq(G.parseSets('80 kg; 10, 10, 9'), [{ kg: 80, reps: 10 }, { kg: 80, reps: 10 }, { kg: 80, reps: 9 }]);
eq(G.parseSets('3x10 45kg').length, 3); eq(G.parseSets('3x10 45kg')[0], { kg: 45, reps: 10 });
eq(G.parseSets('40×12, 40×10'), [{ kg: 40, reps: 12 }, { kg: 40, reps: 10 }]);
eq(G.parseSets('22,5 kg 12, 11'), [{ kg: 22.5, reps: 12 }, { kg: 22.5, reps: 11 }]);
eq(G.parseSets('10, 10 @ 30 kg'), [{ kg: 30, reps: 10 }, { kg: 30, reps: 10 }]);
const im = G.parseImport(S, 'Datum;Übung;Gewicht;Wdh\n20.11.2026; Beinpresse horizontal; 80 kg; 10, 10, 9\n2026-11-20 Latzug Maschine 3x10 45kg\n25.11.\nBankdrückmaschine 40×12, 40×10\nHüpfburg 3x10 5kg\n28.11. Beinstrecker 30 kg 12, 12', TODAY);
eq(im.rows.map(x => [x.date, x.id, x.sets.length]), [['2026-11-20', 'legpress', 3], ['2026-11-20', 'latpull', 3], ['2026-11-25', 'chestpress', 2], ['2026-11-25', null, 3], ['2026-11-28', 'legext', 2]]);
eq(im.unknown, ['Hüpfburg']);
eq(G.parseImport(S, '24.12. Latzug 3x10 40kg', TODAY).rows[0].date, '2025-12-24');
eq(G.importRows(S, im.rows), 4); eq(G.importRows(S, im.rows), 0, 'nicht doppelt');
const s20 = S.training.sessions.find(s => s.date === '2026-11-20');
eq([s20.imported, s20.plan, s20.entries.length, s20.entries[0].sets[2]], [true, 'import', 2, { kg: 80, reps: 9, done: true }]);
eq(G.matchExercise(S, 'Butterfly'), 'g_pecdeck');

// 13. Reserve je Satz im KI-Kontext, KI-Check nach sechs Trainings (2.19)
S = state();
sess(S, '2026-11-28', [{ ex: 'legpress', sets: [{ kg: 80, reps: 10, rir: 3, done: true }, { kg: 80, reps: 9, rir: 1, done: true }], rir: 1 }, { ex: 'plank', sets: [{ kg: 0, reps: 40, res: 20, done: true }], res: 20 }]);
const U = G.aiContext(S, TODAY, {}).trainings_letzte_8_wochen[0].uebungen;
eq([U[0].saetze, U[1].saetze], [['80 kg × 10 (Reserve 3)', '80 kg × 9 (Reserve 1)'], ['40 s (noch 20 s möglich)']]);
ok(!G.tips(S, TODAY, {}).some(t => t.kind === 'ai'));
for (let i = 1; i <= 5; i++) sess(S, E.addDays(TODAY, -i * 4), [{ ex: 'legpress', sets: set(80, 10) }]);
ok(G.tips(S, TODAY, {}).some(t => t.id === 'aicheck:nie'));
S.coach.ai.lastCheck = '2026-11-20';
ok(!G.tips(S, TODAY, {}).some(t => t.kind === 'ai'), 'Check vor 10 Tagen');
S.coach.ai.lastCheck = '2026-10-25';
ok(G.tips(S, TODAY, {}).some(t => t.id === 'aicheck:2026-10-25'), 'sechs Trainings seit dem Check vor 36 Tagen');
S.coach.declined['aicheck:2026-10-25'] = TODAY;
ok(!G.tips(S, TODAY, {}).some(t => t.kind === 'ai'), 'abgelehnt');

// 14. Muskeln vor dem Training (2.20): auslassen, mehr, Supersatz, neue Übung, Plan bleibt
S = state();
const PB = S.training.plans.find(p => p.id === 'B'), before = JSON.stringify(PB.items);
let tu = G.tune(S, PB.items, { off: ['bizeps'], focus: [], today: TODAY });
ok(!tu.items.some(it => it.ex === 'bicep') && tu.items.length === PB.items.length - 1, 'Bizeps fällt weg');
eq(tu.dropped, ['bicep']);
ok(!tu.items.find(it => it.ex === 'tricep').ss, 'allein gebliebener Supersatz-Partner wird normal');
eq(tu.items.find(it => it.ex === 'revfly').ss, 'B1');
eq(JSON.stringify(PB.items), before, 'Plan unverändert');
tu = G.tune(S, PB.items, { focus: ['hschulter'], today: TODAY });
eq(tu.items.filter(it => it.extra).map(it => it.ex), ['revfly', 'extrot']);
eq([tu.added, tu.boosted.length], [[], 2]);
tu = G.tune(S, PB.items, { focus: ['brust'], today: TODAY });
const nb = tu.items[tu.items.length - 1];
ok(nb.added && G.musclesOf(S.training.exercises[nb.ex] || G.CATALOG.find(c => G.catId(c.key) === nb.ex)).p.includes('brust'), 'Brust-Übung neu dazu');
eq(tu.added, [nb.ex]);
eq(nb.ex, 'chestpress', 'Bibliothek vor Katalog');
tu = G.tune(S, PB.items, { off: ['brust'], focus: ['brust'], today: TODAY });
eq(tu.added, [], 'Auslassen gewinnt über Mehr');
S.coach.declinedAlt.x = ['chestpress'];
tu = G.tune(S, PB.items, { focus: ['brust'], today: TODAY });
ok(tu.added.length === 1 && tu.added[0] !== 'chestpress', 'abgelehnte Übung kommt nach hinten');
const allM = G.MUSCLES.map(m => m[0]);
eq(G.tune(S, PB.items, { off: allM, today: TODAY }).items, [], 'alles ausgelassen');

// 15. Verlauf je Übung und Zusammenfassung (2.22)
S = state();
S.training.sessions = [
  { id: 's1', date: '2026-11-16', plan: 'B', name: 'Plan B', minutes: 50, entries: [{ ex: 'revfly', sets: [{ kg: 10, reps: 12, done: true }, { kg: 10, reps: 11, done: true }] }] },
  { id: 'imp', date: '2026-11-10', plan: 'import', name: 'Import', imported: true, entries: [{ ex: 'revfly', sets: [{ kg: 8, reps: 12, done: true }] }] },
  { id: 's2', date: '2026-11-23', plan: 'B', name: 'Plan B', minutes: 55, secs: 3300, entries: [{ ex: 'revfly', sets: [{ kg: 12, reps: 10, done: true }, { kg: 12, reps: 9, done: true }] }, { ex: 'tricep', sets: [{ kg: 20, reps: 12, done: true }] }] },
  { id: 's3', date: '2026-11-30', plan: 'B', name: 'Plan B', minutes: 45, secs: 2700, skipped: ['bicep'], entries: [{ ex: 'revfly', sets: [{ kg: 12, reps: 12, done: true }, { kg: 12, reps: 11, done: true }] }, { ex: 'tricep', sets: [{ kg: 20, reps: 10, done: true }] }] }
];
let hh = G.exHistory(S, 'revfly');
eq(hh.map(h => h.date), ['2026-11-10', '2026-11-16', '2026-11-23', '2026-11-30'], 'Verlauf alt nach neu, mit Import');
eq([hh[3].top, hh[3].reps, hh[0].imported], [{ kg: 12, reps: 12 }, 23, true]);
eq(hh.map(h => h.pr), [false, true, true, true], 'Bestwerte im Verlauf');
let sm = G.summary(S, 's3');
eq([sm.cur.secs, sm.cur.sets, sm.cur.reps, sm.cur.vol], [2700, 3, 33, 476]);
eq([sm.prev.date, sm.prev.secs, sm.prev.vol], ['2026-11-23', 3300, 468]);
eq([sm.avg.n, sm.avg.sets], [2, 3]);
eq(sm.prs.map(x => x.ex), ['revfly'], 'Bestwert Reverse Fly');
eq(sm.better.map(x => [x.ex, x.kg, x.reps, x.pkg, x.preps]), [['revfly', 12, 12, 12, 10]], 'stärker als letztes Mal');
eq(sm.skipped, [S.training.exercises.bicep.name]);
eq([sm.week.n, sm.first, sm.next && sm.next.id], [1, false, 'A']);
ok(G.summary(S, 's1').first && G.summary(S, 's1').prev === null, 'erstes Training des Plans');
eq(G.summary(S, 'imp'), null, 'Import hat keine Zusammenfassung');
eq(G.sessionSecs({ minutes: 3 }), 180);

// 16. Bestwert beim Abhaken (2.23, K70)
// Verlauf Reverse Fly aus Abschnitt 15: 8×12, 10×12, 10×11, 12×10, 12×9, 12×12, 12×11; bestes Volumen 144
const act = (sets, ex) => ({ id: 'live', entries: [{ ex: ex || 'revfly', sets: sets.map(x => Object.assign({ done: true }, x)) }] });
eq(G.liveRecord(S, act([{ kg: 12, reps: 11 }]), 0, 0), null, 'kein Bestwert bei gleicher Leistung');
let lv = G.liveRecord(S, act([{ kg: 12, reps: 13 }]), 0, 0);
eq([lv.kinds, lv.prev], [['reps', 'vol'], { reps: 12, vol: 144 }], 'mehr Wiederholungen bei 12 kg und größtes Volumen');
lv = G.liveRecord(S, act([{ kg: 14, reps: 6 }]), 0, 0);
eq([lv.kinds, lv.prev.kg], [['kg'], 12], 'schwerstes Gewicht');
eq(G.liveRecord(S, act([{ kg: 12, reps: 13 }, { kg: 12, reps: 13 }]), 0, 1), null, 'zweiter gleicher Satz ist kein neuer Bestwert');
eq(G.liveRecord(S, act([{ kg: 11, reps: 9 }]), 0, 0), null, 'neues Gewicht ohne Vergleich zählt nur, wenn es schwerer ist');
eq(G.liveRecord(S, act([{ kg: 40, reps: 10 }], 'legpress'), 0, 0), null, 'erstes Mal ohne Bestwert');
eq(G.liveRecord(S, act([{ kg: 12, reps: 0 }]), 0, 0), null, 'ohne Wiederholungen nichts');
const pl = Object.keys(S.training.exercises).find(k => S.training.exercises[k].type === 'time');
S.training.sessions.push({ id: 'pt', date: '2026-11-20', plan: 'B', name: 'Plan B', entries: [{ ex: pl, sets: [{ kg: 0, reps: 40, done: true }] }] });
eq(G.liveRecord(S, act([{ kg: 0, reps: 45 }], pl), 0, 0).kinds, ['time'], 'längste Zeit');
eq(G.liveRecord(S, act([{ kg: 0, reps: 40 }], pl), 0, 0), null, 'gleiche Zeit ist kein Bestwert');

// 17. Erholung je Muskel (2.23, K71)
S = state();
const NOW = new Date(2026, 10, 30, 20).getTime(), H = 3600e3;
S.training.sessions = [
  { id: 'r1', date: '2026-11-30', end: NOW - 2 * H, plan: 'B', name: 'B', entries: [{ ex: 'revfly', sets: [{ kg: 10, reps: 12, done: true }, { kg: 10, reps: 12, done: true }, { kg: 10, reps: 12, done: true }] }] },
  { id: 'r2', date: '2026-11-28', plan: 'B', name: 'B', entries: [{ ex: 'tricep', sets: [{ kg: 10, reps: 12, done: true }, { kg: 10, reps: 12, done: true }] }] },
  { id: 'r3', date: '2026-11-10', plan: 'B', name: 'B', entries: [{ ex: 'bicep', sets: [{ kg: 10, reps: 12, done: true }] }] }
];
let rc = G.recovery(S, NOW);
const hs = G.musclesOf(S.training.exercises.revfly);
eq(rc.muscles.length, 13, 'alle 13 Muskeln');
eq(rc.by[hs.p[0]].state, 'stark', 'Hauptmuskel nach 3 Sätzen vor 2 Stunden stark belastet');
ok(rc.by[hs.p[0]].freshAt > NOW && rc.by[hs.p[0]].heavyUntil > NOW && rc.by[hs.p[0]].heavyUntil < rc.by[hs.p[0]].freshAt, 'frisch erst nach stark');
eq(rc.by[hs.p[0]].sets, 3);
if (hs.s.length) eq(rc.by[hs.s[0]].sets, 1.5, 'Hilfsmuskel zählt halb');
// Trizeps vor zwei Tagen (Uhrzeit aus dem Profil: abends 19 Uhr), 2 Sätze: 52 h Erholung, nach 49 h fast frisch
eq(G.sessionTime(S, S.training.sessions[1]), new Date(2026, 10, 28, 19).getTime(), 'ohne Endzeit gilt die Trainingszeit aus dem Profil');
eq(rc.by.trizeps.state, 'frisch', 'Trizeps nach 49 Stunden wieder frisch');
eq(rc.by.bizeps.sets, 0, 'älter als 7 Tage zählt nicht');
eq(rc.by.bizeps.state, 'frisch');
ok(rc.by.bizeps.last === G.sessionTime(S, S.training.sessions[2]), 'zuletzt trainiert bleibt bekannt');
eq(G.recovery(S, NOW + 4 * 24 * H).muscles.filter(m => m.state !== 'frisch').length, 0, 'nach 4 Tagen alles frisch');
eq(G.recovery(S, NOW - 3 * H).by[hs.p[0]].sets, 0, 'Training in der Zukunft zählt nicht');
eq(G.sessionTime(S, { date: '2026-11-30' }, new Date(2026, 10, 30, 9).getTime()), new Date(2026, 10, 30, 9).getTime(), 'heute ohne Endzeit höchstens jetzt');
const PB2 = S.training.plans.find(p => p.id === 'B');
ok(G.planHeavy(S, PB2.items, rc).includes(hs.p[0]), 'Plan B trifft den belasteten Muskel');
eq(G.planHeavy(S, [{ ex: 'calf' }], rc), [], 'Waden frisch');
S.training.sessions = [];
ok(!G.recovery(S, NOW).trained, 'ohne Training alles frisch');

// 18. Vorschlag für den nächsten Satz (2.30): aus Wiederholungen und Reserve, Pause und Rest der Übung
S = state(); S.training.sessions = [];
const X2 = S.training.exercises;
const run = (ex, sets, more) => Object.assign({ id: 'live', plan: 'A', entries: [{ ex, orig: ex, ss: null, sets: sets.map(x => Object.assign({ kg: 0, reps: null, done: false }, x)) }] }, more || {});
const after = (ex, kg, reps, rir, o) => { o = o || {}; const time = X2[ex].type === 'time', a = run(ex, [Object.assign({ kg, reps, done: true }, rir == null ? {} : time ? { res: rir } : { rir }), ...Array.from({ length: o.open || 2 }, () => ({ kg }))]); if (o.pain) a.entries[0].pain = true; if (o.deload) a.deload = true; return G.nextSet(S, a, 0); };
const leg = [0, 1, 2, 3].map(r => after('legpress', 109, 10, r));
eq(leg.map(x => [x.kg, x.reps, x.dir]), [[109, 7, 'same'], [109, 9, 'same'], [109, 10, 'same'], [109, 11, 'same']], 'mehr Reserve, mehr Wiederholungen');
let nx = after('legpress', 109, 10, 4);
eq([nx.kg, nx.dir], [114, 'up'], '4 oder mehr Reserve: nächste Stufe'); ok(nx.reps >= X2.legpress.repMin && nx.reps <= X2.legpress.repMax, 'im Bereich');
nx = after('legpress', 109, 6, 0); ok(nx.kg < 109 && nx.dir === 'down' && nx.reps >= X2.legpress.repMin, 'weit unter dem Bereich: leichter');
nx = after('legpress', 109, 10, null); ok(!nx.asked && nx.kg === 109 && nx.reps <= 10 && nx.why === '', 'ohne Antwort nur vorläufig');
eq([after('legpress', 109, 10, 2).goal, after('legpress', 109, 10, 2, { open: 1 }).goal], [[1, 2], [0, 1]], 'letzter Satz näher ans Limit');
eq(after('rdl', 20, 10, 2, { open: 1 }).goal, [1, 2], 'schwere freie Übungen behalten Reserve');
eq(after('legpress', 109, 10, 2, { deload: true }).goal, [3, 4], 'leichte Woche');
S.coach.profile.goal = 'halten'; eq(after('legpress', 109, 10, 2).goal, [2, 3], 'Muskeln halten'); delete S.coach.profile.goal;
nx = after('legpress', 109, 10, 2, { pain: true }); ok(nx.kg <= 90 && nx.kg >= 80 && nx.reps <= 10 && nx.dir === 'down' && /zwickt/.test(nx.why), 'Zwicken: etwa 20 % leichter');
ok(after('legpress', 109, 2, null, { pain: true }).reps >= 6 && after('legpress', 109, 2, null, { pain: true }).asked, 'Zwicken nach sehr kurzem Satz: brauchbare Zahl, auch ohne Reserve');
nx = after('latraise', 10, 15, 4); eq([nx.kg, nx.dir], [10, 'same'], 'grober Schritt: Gewicht bleibt'); ok(nx.reps > 15 && /Gewichtsschritt ist zu groß/.test(nx.why), 'dafür mehr Wiederholungen');
// Kürzere Pause kostet mehr, mehr Reserve weniger
ok(G.dropOf(60, 1) > G.dropOf(120, 1) && G.dropOf(120, 1) > G.dropOf(300, 1) && G.dropOf(120, 0) > G.dropOf(120, 1) && G.dropOf(120, 1) > G.dropOf(120, 3));
for (let r = 45, b = 1; r <= 300; r += 5) { const d = G.dropOf(r, 1); assert.ok(d <= b + 1e-9 && d > 0, 'fällt stetig: ' + r); b = d; } n++;
// Halten auf Zeit
eq([0, 10, 20].map(r => after('plank', 0, 30, r).reps), [20, 30, 40], 'Unterarmstütz nach Reserve in Sekunden');
ok(after('plank', 0, X2.plank.repMax, 20).reps === X2.plank.repMax, 'über dem Ziel nicht länger');
ok(after('plank', 0, 30, null, { pain: true }).reps < 30);
// Erster Satz: Verlauf mit Reserve
eq(G.nextSet(S, run('legpress', [{}, {}, {}]), 0).first, true);
S.training.sessions = [{ id: 'f1', date: '2026-11-24', plan: 'A', name: 'A', entries: [{ ex: 'legpress', rir: 2, sets: [10, 9, 9].map((r, i) => ({ kg: 109, reps: r, rir: [2, 1, 1][i], done: true })) }] }];
nx = G.nextSet(S, run('legpress', [{}, {}, {}]), 0); eq([nx.i, nx.kg, nx.reps, nx.asked], [0, 109, 11, true]); ok(/Letztes Mal 10 mit Reserve 2/.test(nx.why), nx.why);
S.training.sessions[0].entries[0].pain = true; nx = G.nextSet(S, run('legpress', [{}, {}]), 0); ok(nx.kg < 109 && nx.dir === 'down' && /gezwickt/.test(nx.why), 'nach Zwicken leichter anfangen');
S.training.sessions = [];

// 19. carryOn: Gewicht in die offenen Sätze, eigenes Gewicht bleibt und rechnet um
let ra = run('legpress', [{ kg: 109, reps: 10, rir: 4, done: true }, { kg: 109 }, { kg: 109 }]);
G.carryOn(S, ra, 0); eq(ra.entries[0].sets.map(x => x.kg), [109, 114, 114]);
ra.entries[0].sets[0].rir = 2; G.carryOn(S, ra, 0); eq(ra.entries[0].sets.map(x => x.kg), [109, 109, 109], 'andere Antwort, wieder zurück');
Object.assign(ra.entries[0].sets[1], { kg: 129, own: 1 }); nx = G.carryOn(S, ra, 0);
eq([nx.kg, ra.entries[0].sets[2].kg], [129, 129], 'eigenes Gewicht gilt auch für die Sätze danach'); ok(nx.reps < 10 && /umgerechnet/.test(nx.why), 'weniger Wiederholungen mit mehr Gewicht');
eq(G.nextSet(S, run('legpress', [{ kg: 109, reps: 10, done: true }]), 0), null, 'alles abgehakt');
eq(G.nextSet(S, null, 0), null);
// Aus dem eigenen Verlauf lernen: fällt wenig ab, sind mehr Wiederholungen drin
const hist = drop => Array.from({ length: 12 }, (_, i) => ({ id: 'h' + drop + i, date: E.addDays('2026-11-01', i), plan: 'A', name: 'A', entries: [{ ex: 'legpress', sets: [0, 1, 2].map(k => ({ kg: 109, reps: 10 - k * drop, rir: 1, done: true })) }] }));
eq(G.tired(S), 1, 'ohne Verlauf die Werte aus den Studien');
S.training.sessions = hist(0); const tLow = G.tired(S), few = after('legpress', 109, 10, 1).reps;
S.training.sessions = hist(2); const tHigh = G.tired(S), many = after('legpress', 109, 10, 1).reps;
ok(tLow < 1 && tHigh > 1 && tLow >= 0.4 && tHigh <= 2 && few > many, 'passt sich an: ' + [tLow, tHigh, few, many]);
S.training.sessions = [];

// 20. Nächstes Mal: grobe Schritte, feines Raster, Unterstützung
const lastS = (ex, kg, reps, rir) => { S.training.sessions = [{ id: 'l1', date: '2026-11-24', plan: 'A', name: 'A', entries: [Object.assign({ ex, sets: Array.from({ length: X2[ex].sets }, () => ({ kg, reps, done: true })) }, rir == null ? {} : { rir })] }]; return E.suggestion(S, X2[ex]); };
let sg = lastS('latraise', 10, 15, 1); eq([sg.kg, sg.reps, sg.state], [10, 17, 'reps'], 'erst mehr Wiederholungen, dann der große Schritt');
sg = lastS('legpress', 109, 12, 1); eq([sg.kg, sg.state], [114, 'up']);
eq(E.stepKg({ inc: 1.25 }, 7.5, 1), 8.75, 'Raster 1,25 kg'); eq(E.stepKg({ inc: 2.5 }, 2.5, -1), null, 'unter dem kleinsten Gewicht nichts'); eq(E.stepKg({ inc: 2, max: 30 }, 30, 1), null, 'Hanteln zu Ende');
G.ensure(S, 'g_pullup_ass'); G.ensure(S, 'g_dips_ass'); ok(X2.g_pullup_ass.assist && E.isAssist({ id: 'g_dips_ass' }) && !E.isAssist(X2.legpress));
sg = lastS('g_pullup_ass', 30, 10, 1); ok(sg.kg === 25 && /weniger Unterstützung/.test(sg.why), 'Unterstützung: leichter heißt weniger Hilfe');
S.training.sessions = []; nx = after('g_pullup_ass', 30, 8, 4); ok(nx.kg === 25 && nx.dir === 'up' && /weniger Unterstützung/.test(nx.why)); nx = after('g_pullup_ass', 30, 3, 0); ok(nx.kg > 30 && nx.dir === 'down' && /mehr Unterstützung/.test(nx.why));
S.training.sessions = [{ id: 'as', date: '2026-11-24', plan: 'A', name: 'A', entries: [{ ex: 'g_pullup_ass', sets: set(30, 8) }] }];
eq(G.liveRecord(S, act([{ kg: 40, reps: 8 }], 'g_pullup_ass'), 0, 0), null, 'mehr Hilfe ist kein Bestwert'); eq(G.liveRecord(S, act([{ kg: 30, reps: 9 }], 'g_pullup_ass'), 0, 0).kinds, ['reps']);
S.training.sessions = [];

// 21. Zeit für heute: kürzen, auffüllen, Plan bleibt unberührt
const PA2 = S.training.plans.find(p => p.id === 'A'), PB3 = S.training.plans.find(p => p.id === 'B'), snap = JSON.stringify(S.training.plans);
const noSs = p => p.items.map(it => Object.assign({}, it, { ss: null }));
for (const p of [PA2, PB3]) {
  let prev = null;
  for (const min of [15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 90, 120]) {
    const f = G.fit(S, noSs(p), min, { plan: p.id, pace: 1 }), nSets = f.items.reduce((a, x) => a + x.sets, 0);
    assert.ok(f.secs <= min * 60 + 29 || f.items.length === 1, 'passt in die Zeit: ' + [p.id, min, f.secs]);
    assert.ok(f.items.every(x => x.sets >= 1 && x.sets <= 5 && (x.sets >= 2 || f.items.length === 1)), 'mindestens 2, höchstens 5 Sätze');
    assert.ok(!prev || nSets >= prev.n, 'mehr Zeit, nie weniger Sätze: ' + [p.id, min, nSets, prev && prev.n]);
    assert.deepStrictEqual(f.items.map(x => x.ex), p.items.map(x => x.ex).filter(id => f.items.some(x => x.ex === id)), 'Reihenfolge bleibt');
    const muscles = {}; f.items.forEach(x => { const m = G.musclesOf(X2[x.ex]).p[0]; muscles[m] = (muscles[m] || 0) + x.sets; }); assert.ok(Object.values(muscles).every(v => v <= 8), 'höchstens 8 Sätze je Muskel');
    if (f.dropped.some(id => !p.items.find(x => x.ex === id).optional)) assert.ok(p.items.filter(x => x.optional).every(x => f.dropped.includes(x.ex)), 'Optionales geht zuerst');
    prev = { n: nSets };
  }
  n++;
}
eq(JSON.stringify(S.training.plans), snap, 'der Plan selbst bleibt');
let ft = G.fit(S, noSs(PA2), 30, { plan: 'A', pace: 1 }); ok(ft.items.some(x => G.musclesOf(X2[x.ex]).p[0] === 'quad') && ft.items.some(x => G.musclesOf(X2[x.ex]).p[0] === 'ruecken') && ft.items.some(x => G.musclesOf(X2[x.ex]).p[0] === 'brust'), 'große Muskeln bleiben auch in 30 Minuten');
ok(ft.full > 45 * 60 && ft.dropped.length >= 2 && !ft.more.length);
ok(G.fit(S, noSs(PA2), 90, { plan: 'A', pace: 1 }).more.length > 0, 'mehr Zeit, mehr Sätze');
ok(G.fit(S, noSs(PA2), 45, { plan: 'A', pace: 1.3 }).items.reduce((a, x) => a + x.sets, 0) < G.fit(S, noSs(PA2), 45, { plan: 'A', pace: 1 }).items.reduce((a, x) => a + x.sets, 0), 'wer länger braucht, bekommt weniger Sätze');
ok(G.planSecs(S, PA2.items) <= G.planSecs(S, noSs(PA2)), 'Supersätze sparen Zeit');
// Tempo aus den letzten Trainings
eq(G.pace(S), 1); const est = G.planSecs(S, noSs(PA2)), real = f => Array.from({ length: 3 }, (_, i) => ({ id: 'p' + f + i, date: E.addDays('2026-11-10', i * 3), plan: 'A', name: 'A', secs: Math.round(est * f), entries: PA2.items.map(it => ({ ex: it.ex, sets: Array.from({ length: X2[it.ex].sets }, () => ({ kg: 10, reps: 10, done: true })) })) }));
S.training.sessions = real(1.2); ok(Math.abs(G.pace(S) - 1.2) < 0.02, 'Tempo ' + G.pace(S)); S.training.sessions = real(3); eq(G.pace(S), 1.4, 'gedeckelt'); S.training.sessions = [];
const ls = { entries: [{ ex: 'legpress', sets: [{ done: true }, {}, {}] }, { ex: 'plank', skip: true, sets: [{}] }, { ex: 'bicep', sets: [{}, {}] }] }; ok(G.restSecs(S, ls) > 0 && G.restSecs(S, ls, 2) === 2 * G.restSecs(S, ls)); ls.entries.forEach(e => e.sets.forEach(x => { x.done = true; })); eq(G.restSecs(S, ls), 0);

// 22. Pläne anlegen, kopieren, eigene Satzzahl, löschen, Wechsel
const ids0 = S.training.plans.map(p => p.id);
let np = G.planNew(S, { from: 'A', extra: true }); eq([np.id, np.items.map(x => x.ex), np.extra], ['C', PA2.items.map(x => x.ex), true]); ok(/Kopie$/.test(np.name)); np.items[0].x = 1; ok(PA2.items[0].x === undefined, 'Kopie ist unabhängig'); delete np.items[0].x;
eq(S.training.plans[S.training.plans.length - 1].id, ids0.includes('home') ? 'home' : 'C', 'Heimtraining bleibt hinten');
const s1 = X2[PA2.items[0].ex].sets; ok(G.planSets(S, 'C', 0, s1 + 2)); eq([G.setsOf(S, np.items[0]), G.setsOf(S, PA2.items[0])], [s1 + 2, s1], 'Satzzahl nur in diesem Plan');
eq(E.rotation(S).map(p => p.id), ['A', 'B'], 'Kopie nicht im Wechsel'); ok(G.volume(S, TODAY).find(m => m.k === 'quad').planned === G.volume(Object.assign({}, S, { training: Object.assign({}, S.training, { plans: S.training.plans.filter(p => p.id !== 'C') }) }), TODAY).find(m => m.k === 'quad').planned, 'zählt nicht für die Woche');
const del = G.planDelete(S, 'C'); eq([del.plan.id, S.training.plans.map(p => p.id)], ['C', ids0]); ok(G.planSets(S, 'A', 0, s1 + 1)); eq([X2[PA2.items[0].ex].sets, PA2.items[0].sets], [s1 + 1, undefined], 'nur in einem Plan: an der Übung'); X2[PA2.items[0].ex].sets = s1;
for (const [k] of G.TEMPLATES) { const t = G.planNew(S, { from: 'tpl:' + k }); assert.ok(t.items.length >= 4 && new Set(t.items.map(x => x.ex)).size === t.items.length && t.items.every(x => X2[x.ex]), 'Vorlage ' + k); G.planDelete(S, t.id); } n++;
np = G.planNew(S, { from: 'alt:A', name: '  Andere Geräte  ' }); eq(np.name, 'Andere Geräte'); ok(np.items.length >= 6 && !np.items.some(x => ids0.some(id => S.training.plans.find(p => p.id === id).items.some(y => y.ex === x.ex))), 'gleiche Muskeln, andere Geräte');
eq(E.rotation(S).map(p => p.id), ['A', 'B', np.id]);
const turn = p => { S.training.sessions.push({ id: 't' + S.training.sessions.length, date: E.addDays('2026-11-20', S.training.sessions.length), plan: p, name: p, entries: [{ ex: 'legpress', sets: set(100, 10) }] }); return E.nextPlan(S); };
eq([E.nextPlan(S), turn('A'), turn('B'), turn(np.id), turn('frei')], ['A', 'B', np.id, 'A', 'A'], 'der Reihe nach, ohne Plan ändert nichts');
G.planDelete(S, np.id); eq(E.nextPlan(S), 'A'); S.training.sessions = [];
const only = state(); only.training.plans = only.training.plans.filter(p => p.id === 'A' || p.id === 'home'); eq(G.planDelete(only, 'A'), null, 'der letzte Plan bleibt'); eq(E.rotation(only).map(p => p.id), ['A']); eq(E.nextPlan(only), 'A');
const blank = G.planNew(S, {}); eq([blank.items, blank.name], [[], 'Neuer Plan']); ok(!E.rotation(S).includes(blank), 'leerer Plan ist nicht dran'); G.planDelete(S, blank.id);
// KI-Trainer: neue Satzzahl gilt in allen Plänen; Supersätze nur, wenn eingeschaltet
PA2.items[0].sets = 5; G.applyChange(S, { t: 'saetze', ex: PA2.items[0].ex, n: 4 }); eq([X2[PA2.items[0].ex].sets, PA2.items[0].sets], [4, undefined]); X2[PA2.items[0].ex].sets = s1;
let cx = G.aiContext(S, TODAY, {}); cx = cx.ctx || cx; const cxT = JSON.stringify(cx); ok(/supersaetze":"nein/.test(cxT) && !/"supersatz":/.test(cxT)); S.coach.ss = true; ok(/"supersatz":/.test(JSON.stringify(G.aiContext(S, TODAY, {})))); delete S.coach.ss;

// 23. Zusammenfassung: neu ausprobiert, ohne Plan kein Vergleich
G.ensure(S, 'g_landpress');
S.training.sessions = [{ id: 'z1', date: '2026-11-28', plan: 'frei', name: 'Freies Training', secs: 1800, entries: [{ ex: 'legpress', sets: set(109, 10) }] }, { id: 'z2', date: '2026-11-30', plan: 'frei', name: 'Freies Training', secs: 1800, entries: [{ ex: 'legpress', sets: set(109, 10) }, { ex: 'g_landpress', sets: set(10, 10) }] }];
sm = G.summary(S, 'z2'); eq([sm.tried, sm.prev, sm.first], [['g_landpress'], null, false]);
eq(sm.next.id, 'A');

// 24. Schwerpunkt Haltung und Muskelaufbau (2.31): eine Definition für Zeitwahl, Varianten, Vorschläge und KI
S = state(); const X3 = S.training.exercises, near = (a, b, m) => ok(Math.abs(a - b) < 0.006, m + ': ' + a);
eq(['cablerow', 'chestpress', 'latpull'].map(id => G.focusOf(X3[id])), ['haltung', 'aufbau', 'beides']);
eq(G.split(S, [['cablerow', 3], ['chestpress', 2], ['latpull', 3], ['gibtsnicht', 5], ['legpress', 0]]), { h: 4.5, a: 3.5, share: 4.5 / 8 }, '„beides“ zählt halb und halb, Unbekanntes nicht');
eq(G.split(S, []).share, null);
eq([0.3, 0.55, 0.7, 0.71, null].map(G.focusState), ['haltung', 'passt', 'passt', 'aufbau', '']);
// Eigene Übungen: ohne eigene Wahl entscheidet der Muskel, auch bei alten mit der früheren Vorgabe „Aufbau“
const own = o => X3[G.customExercise(S, Object.assign({ name: 'Eigenes Gerät' }, o))];
eq([own({ group: 'Oberer Rücken' }), own({ group: 'Brust' }), own({ group: 'Beine' }), own({ group: 'Oberer Rücken', focus: 'aufbau' }), own({ group: 'Brust', focus: 'beides' })].map(G.focusOf), ['haltung', 'aufbau', 'aufbau', 'aufbau', 'beides']);
eq([G.focusOf({ custom: true, focus: 'aufbau', muscles: { p: ['ruecken'], s: [] } }), G.focusOf({ custom: true, focus: 'aufbau', focusSet: true, muscles: { p: ['ruecken'], s: [] } }), G.focusOf({ focus: 'aufbau', group: 'Rumpf', name: 'Bauchmaschine' })], ['haltung', 'aufbau', 'aufbau'], 'alte Vorgabe zählt nur bei eigenen Übungen nicht');
// Geplant ohne Optionales, geschafft in vier Wochen
let bl = G.balance(S, TODAY); eq([bl.plan.h, bl.plan.a, bl.done.share, bl.done.n], [25, 19, null, 0]);
sess(S, '2026-11-28', [{ ex: 'cablerow', sets: set(40, 10, 3) }, { ex: 'chestpress', sets: [{ kg: 40, reps: 10, done: true }, { kg: 40, reps: 0, done: true }] }]); sess(S, '2026-11-03', [{ ex: 'legpress', sets: set(80, 10, 4) }]); sess(S, '2026-11-02', [{ ex: 'legpress', sets: set(80, 10, 4) }]);
bl = G.balance(S, TODAY); eq([bl.done.h, bl.done.a, bl.done.n], [3, 5, 2], '28 Tage, nur gemachte Sätze'); S.training.sessions = [];
// Zeitwahl: nie weiter weg von der Haltung als der Plan selbst, sonst mindestens 55 %; der Aufbau verschwindet nicht
for (const id of ['A', 'B']) {
  const p = S.training.plans.find(x => x.id === id), whole = G.split(S, p.items.map(it => [it.ex, G.setsOf(S, it)])).share;
  for (let min = 20; min <= 120; min += 5) {
    const f = G.fit(S, noSs(p), min, { plan: id, pace: 1 }), q = G.split(S, f.items.map(it => [it.ex, it.sets]));
    assert.ok(q.share >= Math.min(whole, G.FOCUS.low) - 1e-9, 'Haltung bleibt: ' + [id, min, q.share, whole]);
    assert.ok(q.a >= 1.5 && (min < 30 || q.share <= 0.72), 'Aufbau bleibt: ' + [id, min, q.share]);
    if (f.more.length && whole < G.FOCUS.low) assert.ok(q.share > whole, 'mehr Zeit zuerst für die Haltung: ' + [id, min]);
  }
  n++;
}
ft = G.fit(S, noSs(PA2), 60, { plan: 'A', pace: 1 }); ok(!ft.dropped.length && ft.more.length && ft.more.every(id => G.focusOf(X3[id]) === 'haltung'), 'passt der Plan, bleibt er ganz, die zusätzlichen Sätze gehen in die Haltung');
// Varianten: die Haltungsmuskeln bleiben im Plan, eine Haltungsübung wird keine reine Aufbau-Übung
for (let w = 0; w < 10; w++) for (const id of ['cablerow', 'rdl', 'facepull', 'pallof', 'hipthrust', 'latpull', 'revfly', 'backext', 'plank']) {
  const need = G.musclesOf(X3[id]).p.filter(k => G.POSTURE.includes(k));
  G.alternatives(S, id, { today: E.addDays(TODAY, w * 7) }).slice(0, 3).forEach(c => assert.ok(need.every(k => c.muscles.p.includes(k) || c.muscles.s.includes(k)) && !(G.focusOf(X3[id]) === 'haltung' && c.focus === 'aufbau'), id + ' durch ' + c.name));
} n++;
// Vorschläge: zuerst die Haltung, dann der Aufbau; der kleinste Schritt zuerst; alles lässt sich zurücknehmen
const focTips = () => G.tips(S, TODAY, {}).filter(t => t.kind === 'focus' || t.kind === 'vol'), plansNow = () => JSON.stringify([S.training.plans, S.training.exercises.pallof.sets]);
eq(focTips().map(t => t.id), ['vol:ruecken_u', 'vol:brust'], 'Haltung vor Aufbau');
let ft1 = focTips()[0]; eq([ft1.alt, ft1.plan], ['g_backext_m', 'A'], 'in den Plan, der den Muskel noch nicht trainiert'); ok(/für die Haltung/.test(ft1.title) && /etwa \d+ Minuten mehr/.test(ft1.text), ft1.text);
let snap3 = plansNow(), back = G.applyFill(S, ft1); eq(PA2 && S.training.plans[0].items.slice(-1)[0].ex, 'g_backext_m'); back(); eq(plansNow(), snap3, 'zurückgenommen');
G.applyFill(S, ft1); ft1 = focTips()[0]; eq([ft1.id, ft1.more && ft1.more.ex], ['vol:rumpf', 'pallof'], 'ein Satz mehr reicht'); snap3 = plansNow(); back = G.applyFill(S, ft1); eq(X3.pallof.sets, 3); back(); eq(plansNow(), snap3);
// Schiefe Pläne: Wer den Vorschlägen folgt, landet im Gleichgewicht
const follow = () => { let k = 0; for (; k < 25; k++) { const t = focTips()[0]; if (!t) break; assert.ok(G.applyFill(S, t), 'nicht übernommen: ' + t.id); } return k; };
for (const [what, cut] of [['ohne Haltung', x => G.focusOf(x) !== 'haltung'], ['nur Haltung', x => G.focusOf(x) === 'haltung'], ['ohne Rumpf', x => G.musclesOf(x).p[0] !== 'rumpf']]) {
  S = state(); S.training.plans.forEach(p => { if (p.id !== 'home') p.items = p.items.filter(it => cut(S.training.exercises[it.ex])); });
  const t0 = focTips()[0], st0 = G.focusState(G.balance(S, TODAY).plan.share); if (st0 !== 'passt') eq(t0.id, 'focus:' + st0, what);
  const k = follow(), end = G.balance(S, TODAY).plan.share; ok(k < 25 && G.focusState(end) === 'passt' && !focTips().length, what + ': nach ' + k + ' Schritten ' + end);
}
S = state(); S.training.plans.forEach(p => { p.items = p.items.filter(it => G.musclesOf(S.training.exercises[it.ex]).p[0] !== 'rumpf'); }); eq(G.volume(S, TODAY).find(m => m.k === 'rumpf').planned, 0, 'fehlt ein Haltungsmuskel ganz, steht er trotzdem in der Liste');
// Zu langer Plan: Tausch statt noch einer Übung, die neue ist nicht optional
S = state(); S.training.plans[0].items.push({ ex: 'legext' }, { ex: 'dbbench' }, { ex: 'dblatraise' }, { ex: 'dbcurl' });
ft1 = focTips()[0]; eq([ft1.id, !!ft1.out, ft1.plan], ['focus:haltung', true, 'A']); const long0 = S.training.plans[0].items.length; ok(/statt/.test(ft1.text), ft1.text);
back = G.applyFill(S, ft1); const inIt = S.training.plans[0].items.find(it => it.ex === ft1.alt); ok(inIt && !inIt.optional && S.training.plans[0].items.length === long0 && !S.training.plans[0].items.some(it => it.ex === ft1.out.ex)); back(); ok(S.training.plans[0].items.some(it => it.ex === ft1.out.ex));
S.coach.declined['focus:haltung'] = TODAY; ok(!focTips().some(t => t.kind === 'focus'), 'abgelehnt bleibt weg');
// Zwicken geht weiter vor
S = state(); sess(S, '2026-11-28', [{ ex: 'cablerow', sets: set(40, 10), pain: true }]); eq(G.tips(S, TODAY, {}).map(t => t.kind).slice(0, 2), ['pain', 'vol'], 'erst Gesundheit, dann der Schwerpunkt');
// Vorlagen und KI
S = state(); for (const k of ['ganz', 'unter', 'haltung', 'kurz']) { const t = G.planNew(S, { from: 'tpl:' + k, extra: true }), v = G.split(S, t.items.map(it => [it.ex, G.setsOf(S, it)])).share; assert.ok(v >= 0.5, k + ' ' + v); G.planDelete(S, t.id); } n++;
cx = G.aiContext(S, TODAY, {}); eq([cx.schwerpunkt.haltung_geplant_prozent, cx.schwerpunkt.haltung_letzte_4_wochen_prozent, cx.schwerpunkt.haltungsmuskeln.length], [57, null, 5]);
ok(/Haltung/.test(cx.zweck) && /Muskelaufbau/.test(cx.zweck) && cx.plaene[0].uebungen.every(u => /Haltung|Aufbau/.test(u.ziel)) && cx.katalog.every(u => /Haltung|Aufbau/.test(u.ziel)));
ok(/Haltung \(60 %\)/.test(G.aiSystem()) && /Muskelaufbau \(40 %\)/.test(G.aiSystem()) && /55 und 70 %/.test(G.aiSystem()));
snap3 = JSON.stringify(S.training); near(G.shareAfter(S, { t: 'ersetzen', plan: 'A', from: 'cablerow', to: 'g_pecdeck' }, TODAY), 22 / 44, 'Rudern gegen Butterfly'); near(G.shareAfter(S, { t: 'saetze', ex: 'facepull', n: 5 }, TODAY), 27 / 46, 'zwei Sätze mehr'); eq(G.shareAfter(S, { t: 'entfernen', plan: 'A', from: 'gibtsnicht' }, TODAY), null);
eq(JSON.stringify(S.training), snap3, 'nur gerechnet, nichts geändert');

// 2.33: Aufwärmsatz nur bei der ersten großen Übung für Beine und für Oberkörper, etwa halbes Gewicht, nie doppelt
S = state(); const live = (ids, done) => ({ id: 'live', plan: 'A', entries: ids.map((ex, i) => ({ ex, orig: ex, ss: null, sets: [0, 1, 2].map(() => ({ kg: G.setsOf ? S.training.exercises[ex].start : 0, reps: null, done: false })) })) });
let LV = live(['legpress', 'cablerow', 'chestpress', 'rdl', 'pallof', 'bicep']); const ws = () => LV.entries.map((_, i) => G.warmSet(S, LV, i));
let w0 = ws(); ok(w0[0] && w0[1] && !w0.slice(2).some(Boolean), JSON.stringify(w0)); eq(w0[0].reps, 8);
[0, 1].forEach(i => { const x = S.training.exercises[LV.entries[i].ex], plan = G.nextSet(S, LV, i).kg; ok(w0[i].kg >= plan * 0.4 && w0[i].kg <= plan * 0.6 && Math.abs(w0[i].kg / x.inc - Math.round(w0[i].kg / x.inc)) < 1e-9, x.name + ': ' + w0[i].kg + ' von ' + plan + ' in Stufen von ' + x.inc); });
Object.assign(LV.entries[0].sets[0], { done: true, reps: 10 }); eq(ws().map(Boolean), [false, true, false, false, false, false], 'nach dem ersten Satz für die Beine nicht mehr, für oben schon');
LV = live(['cablerow', 'legpress']); LV.entries[0].skip = true; eq(ws().map(Boolean), [false, true], 'ausgelassen: keiner'); LV = live(['plank', 'latraise']); eq(ws().map(Boolean), [false, false], 'Halten und kleine Übungen brauchen keinen'); eq([G.warmSet(S, null, 0), G.warmSet(S, LV, 9)], [null, null]);
eq(['legpress', 'cablerow', 'pallof'].map(id => G.areaOf(S.training.exercises[id])), ['unten', 'oben', '']);

// 2.33: Enge Stelle aus dem Check: zuerst Kraft über die volle Länge, mit dem kleinsten Eingriff; Haltung bleibt mindestens bei 55 %
const Zt = (k, sets) => [{ k, l: { hueft: 'Hüftbeuger', brust: 'Brust und vordere Schulter', bws: 'Brustwirbelsäule', nacken: 'Nacken', beinrueck: 'Beinrückseite', wade: 'Wade und Sprunggelenk' }[k], sets: sets || 0, how: 'links eng, rechts frei', date: TODAY }];
const longTip = (k, sets) => G.tips(S, TODAY, { tight: Zt(k, sets) }).find(t => t.kind === 'long'), snapP = () => JSON.stringify([S.training.plans, Object.values(S.training.exercises).filter(x => !String(x.id).startsWith('g_')).map(x => [x.id, x.sets])]);
S = state(); ok(!G.tips(S, TODAY, {}).some(t => t.kind === 'long') && !G.tips(S, TODAY, { tight: [] }).some(t => t.kind === 'long'), 'ohne enge Stelle kein Vorschlag');
for (const k of ['hueft', 'brust', 'bws', 'nacken', 'beinrueck']) {
  S = state(); const t = longTip(k, k === 'hueft' ? 3 : 0); ok(t && t.id === 'long:' + k && t.text.includes('links eng, rechts frei') && t.title.startsWith('Beweglicher mit Gewichten: ') && !/[→·•]/.test(t.text), k); ok(k === 'hueft' ? /Nur 3 Kraftsätze pro Woche führen/.test(t.text) : /Keine deiner Kraftübungen/.test(t.text), t.text);
  const a = snapP(), was = G.balance(S, TODAY).plan.share, len = S.training.plans.map(p => p.items.length), un = G.applyFill(S, t), now = G.balance(S, TODAY).plan.share; ok(un && now >= Math.min(was, G.FOCUS.low) - 1e-9, k + ': Haltung ' + was + ' auf ' + now);
  if (t.out) eq(S.training.plans.map(p => p.items.length), len, 'ein Tausch macht den Plan nicht länger'); if (t.alt) ok(G.longOf(S.training.exercises[t.alt]).includes(k), t.alt + ' macht ' + k + ' lang'); un(); eq(snapP(), a, k + ' zurückgenommen');
}
// Abgelehnt: acht Wochen Ruhe; optional im Plan: nur fest einplanen
S = state(); S.coach.declined['long:bws'] = TODAY; ok(!longTip('bws')); S.coach.declined['long:bws'] = E.addDays(TODAY, -57); ok(longTip('bws'));
const optional = id => { S = state(); G.ensure(S, id); S.training.plans.find(p => p.id === 'A').items.push({ ex: id, optional: true }); };
optional('g_pecdeck'); ok(!longTip('brust').fix, 'fest eingeplanter Butterfly drückt die Haltung unter 55 %, also ein anderer Weg');
optional('g_woodchop'); { const t = longTip('bws'); eq([t.fix, t.plan], [{ ex: 'g_woodchop' }, 'A']); ok(/fest einplanen statt optional/.test(t.text)); const un = G.applyFill(S, t); ok(!S.training.plans.find(p => p.id === 'A').items.slice(-1)[0].optional); un(); ok(S.training.plans.find(p => p.id === 'A').items.slice(-1)[0].optional); }
// Zufällige Pläne: nie weniger Haltung als vorher oder als 55 %, nie ein Haltungsmuskel ohne Übung, der vorher eine hatte
{ let seed = 11, seen = 0; const rnd = m => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % m; };
  for (let i = 0; i < 60; i++) {
    S = state(); const pool = G.entries(S).filter(c => c.kind !== 'koerper').map(c => c.id); S.training.plans.filter(p => p.id === 'A' || p.id === 'B').forEach(p => { p.items = []; for (let j = 0; j < 4 + rnd(4); j++) { const id = pool[rnd(pool.length)]; G.ensure(S, id); if (!p.items.some(it => it.ex === id)) p.items.push({ ex: id }); } });
    const t = longTip(['hueft', 'brust', 'bws', 'nacken', 'beinrueck', 'wade'][i % 6]); if (!t) continue; seen++;
    const load = () => Object.fromEntries(G.volume(S, TODAY).map(m => [m.k, m.planned])), v0 = load(), was = G.balance(S, TODAY).plan.share; assert.ok(G.applyFill(S, t), t.id); const v1 = load(), now = G.balance(S, TODAY).plan.share;
    assert.ok(now >= Math.min(was, G.FOCUS.low) - 0.0011, [i, t.id, was, now].join(' ')); G.POSTURE.forEach(k => assert.ok(!v0[k] || v1[k] > 0, i + ' ' + t.text + ' nimmt ' + k));
  }
  ok(seen >= 40, 'Vorschläge geprüft: ' + seen);
}

// 25. Das nächste Training zuhause (2.36): was am längsten her und erholt ist, bei Gleichstand Haltung; Dauer wie beim letzten Mal
{
  const HE = require('../src/health.js'), noon = new Date(2026, 10, 30, 12).getTime(), day = 864e5;
  const done = (focus, min, ago) => ({ id: 'h' + ago, plan: 'home', name: 'Heimtraining, ' + HE.HOME_FOCUS[focus] + ' ' + min + ' Min.', date: E.addDays(TODAY, -ago), end: noon - ago * day, entries: HE.homePlan(focus, min).map(x => ({ ex: x.ex, sets: [1, 2, 3].map(() => ({ kg: 10, reps: 10, done: true })) })) });
  const next = (...L) => { S = state(); S.training.sessions = L; return G.homeNext(S, noon); };
  eq(next(), { focus: 'haltung', min: 30 }, 'noch nie: Haltung, 30 Minuten');
  eq(next(done('haltung', 20, 9)), { focus: 'ganz', min: 20 }, 'danach das, was noch nie dran war, so lang wie zuletzt');
  eq(next(done('haltung', 30, 30), done('ganz', 30, 20), done('ober', 45, 14), done('unter', 45, 9)), { focus: 'haltung', min: 45 }, 'reihum, das älteste zuerst');
  eq(next(done('unter', 30, 9), done('haltung', 30, 30), done('ganz', 45, 20), done('ober', 20, 14)).min, 30, 'die Reihenfolge der Einträge ist egal');
  // Gestern Oberkörper: Beine und Rumpf sind frei, auch wenn alles andere länger her ist
  eq(next(done('unter', 30, 8), done('haltung', 30, 30), done('ganz', 30, 20), done('ober', 30, 1)).focus, 'unter', 'nur erholte Muskeln');
  // Auch das Fitnessstudio zählt: schwere Beine von gestern verschieben Beine und Rumpf
  { S = state(); S.training.sessions = [done('ober', 30, 12), done('haltung', 30, 11), done('ganz', 30, 10), { id: 'g', plan: 'A', name: 'A', date: E.addDays(TODAY, -1), end: noon - day, entries: ['legpress', 'splitsquat', 'calf'].filter(id => S.training.exercises[id]).map(ex => ({ ex, sets: Array.from({ length: 5 }, () => ({ kg: 60, reps: 10, done: true })) })) }]; const f = G.homeNext(S, noon).focus; ok(f !== 'unter' && f !== 'ganz', 'Beine sind müde, nicht ' + f); }
  // Eingelesenes, Zukünftiges, Umbenanntes und fremde Namen stören nicht
  eq(next(Object.assign(done('haltung', 45, 9), { imported: true }), done('haltung', 45, -2), Object.assign(done('haltung', 45, 9), { name: 'Mein Training' })), { focus: 'haltung', min: 30 });
  eq([G.homeKind({ name: 'Heimtraining, Beine und Rumpf 45 Min.' }), G.homeKind({ name: 'Heimtraining, Haltung 25 Min.' }), G.homeKind({ name: 'Ganzkörper A' }), G.homeKind({})], [{ focus: 'unter', min: 45 }, { focus: 'haltung', min: 30 }, null, null]);
}

console.log('gym_test: ' + n + ' Prüfungen grün');
