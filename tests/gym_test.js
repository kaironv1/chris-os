// Trainer (2.17): Muskeln und Gerätearten, Studio-Katalog, Plan bearbeiten, Satzvolumen, Varianten, Trainer-
// Vorschläge, Ernährungsziele, Wochenplan, Einkaufsliste, Vorbereiten, KI-Kontext (nur Trainingsdaten), KI-Antwort
// lesen und übernehmen, Import aus Text. Testdaten aus tests/fixtures, Trainings erfunden.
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
eq(Object.keys(C), ['zweck', 'profil', 'ziele_aus_der_app', 'plaene', 'katalog', 'saetze_pro_muskel_und_woche', 'trainings_letzte_8_wochen', 'koerpergewicht', 'laeufe_letzte_4_wochen']);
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

console.log('gym_test: ' + n + ' Prüfungen grün');
