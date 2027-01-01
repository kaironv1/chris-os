/* Chris OS – Trainer (2.17), Schwerpunkt Haltung und Muskelaufbau (2.31): Studio-Katalog, Plan bearbeiten, Trainer-Regeln nach aktuellem Wissensstand,
   Ernährung für Muskelaufbau mit Wochenplan und Einkaufsliste, Kontext für die KI (nur Trainingsdaten) und
   Import eines Trainingsverlaufs aus Text. Läuft im Browser (window.Gym) und in Node (require). */
(function (root) {
  'use strict';
  const E = root.Engine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const FoodRef = () => root.Food || (typeof require !== 'undefined' ? require('./food.js') : null);

  // ---------- Muscles ----------
  // Counting sets per muscle: a set counts fully for the main muscles and half for the helpers (fractional method)
  const MUSCLES = [
    ['brust', 'Brust'], ['ruecken', 'Oberer Rücken und Latissimus'], ['hschulter', 'Hintere Schulter'], ['schulter', 'Schultern seitlich und vorne'],
    ['bizeps', 'Bizeps'], ['trizeps', 'Trizeps'], ['quad', 'Oberschenkel vorne'], ['beinrueck', 'Oberschenkel hinten'], ['gesaess', 'Gesäß'],
    ['adduktor', 'Oberschenkel innen'], ['waden', 'Waden'], ['rumpf', 'Rumpf'], ['ruecken_u', 'Unterer Rücken']
  ];
  const MUSCLE_NAME = Object.fromEntries(MUSCLES);
  // Muscles where a posture-focused plan wants enough work (60 % Haltung)
  const POSTURE = ['ruecken', 'hschulter', 'gesaess', 'rumpf', 'ruecken_u'];
  // Muscles that carry the growth part; arms and calves grow along
  const GROWTH = ['brust', 'quad', 'schulter', 'beinrueck'];
  // Weekly hard sets per muscle (fractional): below 6 little, 10 to 20 the range most studies find worthwhile
  const VOL = { low: 6, good: 10, high: 20 };

  function musclesOf(ex) {
    if (!ex) return { p: [], s: [] };
    if (ex.muscles && ex.muscles.p) return ex.muscles;
    const g = String(ex.group || ''), n = String(ex.name || '').toLowerCase();
    const r = (p, s) => ({ p, s: s || [] });
    if (/beinstrecker|leg ext/.test(n)) return r(['quad']);
    if (/beinbeuger|leg curl/.test(n)) return r(['beinrueck']);
    if (/abduktor/.test(n)) return r(['gesaess']);
    if (/adduktor/.test(n)) return r(['adduktor']);
    if (/wade/.test(n) || g === 'Waden') return r(['waden']);
    if (g === 'Beine') return r(['quad'], ['gesaess', 'adduktor']);
    if (g === 'Oberer Rücken') return r(['ruecken'], ['bizeps', 'hschulter']);
    if (g === 'Brust') return /butterfly|fly|crossover/.test(n) && !/reverse/.test(n) ? r(['brust']) : r(['brust'], ['trizeps', 'schulter']);
    if (g === 'Hüfte & Beinrückseite') return r(['beinrueck', 'gesaess'], ['ruecken_u']);
    if (g === 'Hintere Schulter' || g === 'Rotatorenmanschette') return r(['hschulter'], g === 'Hintere Schulter' ? ['ruecken'] : []);
    if (g === 'Schultern') return /seitheben|lateral/.test(n) ? r(['schulter']) : r(['schulter'], ['trizeps']);
    if (g === 'Rumpf') return r(['rumpf']);
    if (g === 'Gesäß') return r(['gesaess'], ['beinrueck']);
    if (g === 'Gesäß & unterer Rücken') return r(['gesaess', 'ruecken_u'], ['beinrueck']);
    if (g === 'Beinrückseite') return r(['beinrueck']);
    if (g === 'Haltung') return r(['hschulter'], ['ruecken']);
    if (g === 'Arme') return /trizeps|dips|strecken|french/.test(n) ? r(['trizeps']) : r(['bizeps']);
    return r([]);
  }
  // ---------- Focus: posture and growth (2.31) ----------
  // What every rule of the trainer works towards: 60 % of the sets for posture, 40 % for growth; low to high is close
  // enough. A set counts for what its exercise is tagged with (the dots in the plan), "beides" half and half.
  const FOCUS = { goal: 0.6, low: 0.55, high: 0.7, days: 28 };
  const byMuscle = m => POSTURE.includes(m.p[0]) || m.p[0] === 'beinrueck' ? 'haltung' : 'aufbau';
  // Own exercises were "Aufbau" by default before 2.31, whatever the muscle; without a choice of his own the muscle decides
  const focusOf = ex => ex.focus && !(ex.custom && ex.focus === 'aufbau' && !ex.focusSet) ? ex.focus : byMuscle(musclesOf(ex));
  // list: pairs of exercise id and number of sets
  function split(S, list) {
    let h = 0, a = 0;
    for (const [id, n] of list) {
      const ex = exOf(S, id); if (!ex || !(n > 0)) continue;
      const f = focusOf(ex);
      if (f === 'beides') { h += n / 2; a += n / 2; } else if (f === 'haltung') h += n; else a += n;
    }
    return { h, a, share: h + a ? h / (h + a) : null };
  }
  const doneSets = e => e.sets.filter(x => x.done !== false && +x.reps > 0).length;
  // Planned per week (plans in turn, without optional exercises, like volume) and done in the last four weeks
  function balance(S, today) {
    const plans = E.rotation(S), per = Math.max(1, ((S.settings || {}).goals || {}).gym || 2) / Math.max(1, plans.length);
    const from = E.addDays(today, 1 - FOCUS.days), past = S.training.sessions.filter(s => s.date >= from && s.date <= today);
    return {
      plan: split(S, plans.flatMap(p => p.items.filter(it => !it.optional).map(it => [it.ex, setsOf(S, it) * per]))),
      done: Object.assign(split(S, past.flatMap(s => s.entries.map(e => [e.ex, doneSets(e)]))), { n: past.length })
    };
  }
  const focusState = share => share == null ? '' : share < FOCUS.low ? 'haltung' : share > FOCUS.high ? 'aufbau' : 'passt'; // what is short

  // Kind of equipment, so that a variation can bring a new stimulus (machine, cable, free weight, body weight)
  const KIND_NAME = { maschine: 'Maschine', kabel: 'Kabelzug', frei: 'Freie Gewichte', koerper: 'Körpergewicht' };
  function kindOf(ex) {
    if (!ex) return 'frei';
    if (ex.kind) return ex.kind;
    const t = (String(ex.name || '') + ' ' + String(ex.where || '')).toLowerCase();
    if (/kabel/.test(t)) return 'kabel';
    if (/maschine|presse|#\s?\d|gerät|butterfly|beinstrecker|beinbeuger|latzug/.test(t)) return 'maschine';
    if (/hantel|kettlebell/.test(t)) return 'frei';
    if (/matte|boden|wand|liegestütz|stütz|körpergewicht|dead bug|bird dog/.test(t)) return 'koerper';
    return 'frei';
  }

  // ---------- Studio catalog ----------
  // Typical equipment of the brands in Chris' club (Gym80, Hammer Strength, Technogym, Precor, Hold Strong) plus
  // half racks, rig, cable stations and the functional area. The club publishes no machine list, so Chris hides what
  // his studio does not have. Fields: key, name, kind, group, main muscles, helper muscles, focus, sets, reps, rest,
  // step, start (estimate), type, unit, cue.
  const C = (key, name, kind, group, p, s, focus, sets, repMin, repMax, rest, inc, start, cue, extra) =>
    Object.assign({ key, name, kind, group, muscles: { p, s }, focus, sets, repMin, repMax, rest, inc, start, cue, type: 'reps', unit: 'kg' }, extra || {});
  const CATALOG = [
    C('legpress45', 'Beinpresse 45°', 'maschine', 'Beine', ['quad', 'gesaess'], ['adduktor'], 'aufbau', 3, 8, 12, 150, 10, 80, 'Füße schulterbreit mittig, tief gehen, solange das Becken am Polster bleibt.'),
    C('hacksquat', 'Hackenschmidt-Kniebeuge', 'maschine', 'Beine', ['quad'], ['gesaess', 'adduktor'], 'aufbau', 3, 8, 12, 150, 5, 40, 'Rücken fest am Polster, Knie dürfen nach vorne über die Zehen, kontrolliert tief.'),
    C('pendulum', 'Pendel-Kniebeuge', 'maschine', 'Beine', ['quad'], ['gesaess'], 'aufbau', 3, 8, 12, 150, 5, 30, 'Tief und langsam in die Dehnung, unten kurz halten.'),
    C('legext', 'Beinstrecker', 'maschine', 'Beine', ['quad'], [], 'aufbau', 3, 10, 15, 90, 2.5, 30, 'Drehpunkt auf Höhe des Kniegelenks, oben 1 s halten, langsam zurück.'),
    C('squat', 'Kniebeuge mit Langhantel', 'frei', 'Beine', ['quad', 'gesaess'], ['adduktor', 'ruecken_u'], 'aufbau', 3, 6, 10, 180, 2.5, 40, 'Im Half-Rack mit Sicherheitsablagen. Brust hoch, Knie folgen den Zehen.'),
    C('smithsquat', 'Kniebeuge an der Multipresse', 'maschine', 'Beine', ['quad', 'gesaess'], ['adduktor'], 'aufbau', 3, 8, 12, 150, 5, 30, 'Füße etwas vor der Stange, aufrecht bleiben.'),
    C('goblet', 'Goblet Squat', 'frei', 'Beine', ['quad', 'gesaess'], ['rumpf'], 'beides', 3, 8, 15, 120, 2, 16, 'Kurzhantel vor der Brust, Ellbogen zwischen die Knie, aufrecht tief.'),
    C('lunge', 'Ausfallschritte im Gehen', 'frei', 'Beine', ['quad', 'gesaess'], ['adduktor'], 'beides', 3, 8, 12, 120, 2, 10, 'Langer Schritt, hinteres Knie fast bis zum Boden.', { perSide: true, unit: 'kg je Hand' }),
    C('bss', 'Bulgarian Split Squat', 'frei', 'Beine', ['quad', 'gesaess'], ['adduktor'], 'beides', 3, 8, 12, 120, 2, 10, 'Hinterer Fuß auf der Bank, langer Schritt, tief gehen. Vorn arbeitet das Bein, hinten wird der Hüftbeuger lang.', { perSide: true, unit: 'kg je Hand' }),
    C('stepup', 'Step-up auf die Box', 'frei', 'Beine', ['quad', 'gesaess'], [], 'beides', 3, 8, 12, 90, 2, 8, 'Ganzer Fuß auf die Box, nur mit dem vorderen Bein hochdrücken.', { perSide: true, unit: 'kg je Hand' }),
    C('legcurl_seat', 'Beinbeuger sitzend', 'maschine', 'Beinrückseite', ['beinrueck'], [], 'haltung', 3, 10, 15, 90, 2.5, 30, 'Oberkörper leicht nach vorne, Oberschenkelpolster fest. Sitzend dehnt die Rückseite stärker als liegend.'),
    C('legcurl_lie', 'Beinbeuger liegend', 'maschine', 'Beinrückseite', ['beinrueck'], [], 'haltung', 3, 10, 15, 90, 2.5, 25, 'Hüfte ins Polster drücken, langsam ablassen.'),
    C('rdl_bb', 'Rumänisches Kreuzheben mit Langhantel', 'frei', 'Hüfte & Beinrückseite', ['beinrueck', 'gesaess'], ['ruecken_u'], 'haltung', 3, 6, 10, 150, 2.5, 40, 'Hüfte nach hinten schieben, Stange nah am Bein, Rücken neutral.'),
    C('hipthrust_m', 'Hip-Thrust-Maschine', 'maschine', 'Gesäß', ['gesaess'], ['beinrueck'], 'haltung', 3, 8, 12, 120, 5, 40, 'Kinn zur Brust, Becken oben einrollen, 1 s halten.'),
    C('glutekick', 'Gesäßmaschine nach hinten', 'maschine', 'Gesäß', ['gesaess'], [], 'haltung', 3, 10, 15, 75, 2.5, 20, 'Becken stabil, das Bein aus dem Gesäß nach hinten drücken.', { perSide: true }),
    C('abduktor', 'Abduktorenmaschine', 'maschine', 'Gesäß', ['gesaess'], [], 'haltung', 3, 12, 20, 60, 2.5, 30, 'Leicht nach vorne lehnen, Knie langsam öffnen und schließen.'),
    C('adduktor', 'Adduktorenmaschine', 'maschine', 'Beine', ['adduktor'], [], 'aufbau', 2, 12, 15, 60, 2.5, 30, 'Weit öffnen bis zu einer angenehmen Dehnung, kontrolliert schließen.'),
    C('backext45', 'Rückenstrecker 45°', 'koerper', 'Gesäß & unterer Rücken', ['gesaess', 'ruecken_u'], ['beinrueck'], 'haltung', 3, 10, 15, 90, 2.5, 0, 'Aus der Hüfte beugen, oben nur bis zur geraden Linie.'),
    C('pullthrough', 'Pull-Through am Kabel', 'kabel', 'Gesäß', ['gesaess'], ['beinrueck'], 'haltung', 3, 12, 15, 75, 2.5, 20, 'Seil zwischen den Beinen, Hüfte nach hinten, mit dem Gesäß nach vorne strecken.'),
    C('calf_stand', 'Wadenmaschine stehend', 'maschine', 'Waden', ['waden'], [], 'aufbau', 3, 10, 15, 60, 5, 40, 'Unten 2 s in die Dehnung, oben ganz auf die Zehen.'),
    C('calf_seat', 'Wadenmaschine sitzend', 'maschine', 'Waden', ['waden'], [], 'aufbau', 3, 12, 20, 60, 2.5, 20, 'Langsam, unten Pause. Trifft vor allem den tiefen Wadenmuskel.'),
    C('chestpress_pl', 'Brustpresse mit Scheiben', 'maschine', 'Brust', ['brust'], ['trizeps', 'schulter'], 'aufbau', 3, 8, 12, 120, 5, 30, 'Schulterblätter zusammen und ins Polster, Griffe auf Brusthöhe.'),
    C('incline_m', 'Schrägbankdrücken an der Maschine', 'maschine', 'Brust', ['brust'], ['schulter', 'trizeps'], 'aufbau', 3, 8, 12, 120, 5, 25, 'Trifft die obere Brust. Ellbogen etwa 45° vom Körper.'),
    C('bench_bb', 'Bankdrücken mit Langhantel', 'frei', 'Brust', ['brust'], ['trizeps', 'schulter'], 'aufbau', 3, 6, 10, 180, 2.5, 40, 'Mit Sicherheitsablagen oder Partner. Füße fest, leichtes Hohlkreuz, Stange zur unteren Brust.'),
    C('incline_db', 'Schrägbankdrücken mit Kurzhanteln', 'frei', 'Brust', ['brust'], ['schulter', 'trizeps'], 'aufbau', 3, 8, 12, 120, 2, 14, 'Bank auf 30°, unten tief in die Dehnung.', { unit: 'kg je Hand' }),
    C('pecdeck', 'Butterfly', 'maschine', 'Brust', ['brust'], [], 'aufbau', 3, 10, 15, 75, 2.5, 25, 'Ellbogen leicht gebeugt, weit öffnen bis zur Dehnung.'),
    C('cablefly', 'Cable Crossover', 'kabel', 'Brust', ['brust'], [], 'aufbau', 3, 10, 15, 75, 2.5, 10, 'Leicht vorgebeugt, die Hände vor der Brust zusammenführen.'),
    C('dips_ass', 'Dips mit Unterstützung', 'maschine', 'Brust', ['brust', 'trizeps'], ['schulter'], 'aufbau', 3, 8, 12, 120, 5, 30, 'Gewicht ist hier die Unterstützung: weniger heißt schwerer. Oberkörper leicht vor.', { assist: true }),
    C('latpull_w', 'Latzug breit', 'maschine', 'Oberer Rücken', ['ruecken'], ['bizeps', 'hschulter'], 'beides', 3, 8, 12, 120, 2.5, 40, 'Brust zur Stange, Ellbogen nach unten zu den Hosentaschen ziehen.'),
    C('latpull_c', 'Latzug eng mit V-Griff', 'maschine', 'Oberer Rücken', ['ruecken'], ['bizeps'], 'beides', 3, 8, 12, 120, 2.5, 40, 'Leicht zurücklehnen, Griff zur oberen Brust.'),
    C('lat_pl', 'Latzug einarmig mit Scheiben', 'maschine', 'Oberer Rücken', ['ruecken'], ['bizeps'], 'beides', 3, 8, 12, 120, 5, 20, 'Jede Seite einzeln: weit oben dehnen, Ellbogen zur Hüfte.', { perSide: true }),
    C('row_pl', 'Rudern an der Maschine mit Scheiben', 'maschine', 'Oberer Rücken', ['ruecken', 'hschulter'], ['bizeps'], 'haltung', 3, 8, 12, 120, 5, 30, 'Brust ans Polster, Schulterblätter zuerst zurück, am Ende 1 s halten.'),
    C('tbar', 'T-Bar-Rudern mit Brustauflage', 'maschine', 'Oberer Rücken', ['ruecken', 'hschulter'], ['bizeps'], 'haltung', 3, 8, 12, 120, 5, 20, 'Brust bleibt auf dem Polster, Ellbogen nah am Körper.'),
    C('row_seat', 'Rudermaschine sitzend mit Brustpolster', 'maschine', 'Oberer Rücken', ['ruecken', 'hschulter'], ['bizeps'], 'haltung', 3, 10, 12, 90, 2.5, 35, 'Brust raus, Schulterblätter nach hinten-unten.'),
    C('cablerow_n', 'Rudern am Kabel eng', 'kabel', 'Oberer Rücken', ['ruecken'], ['bizeps', 'hschulter'], 'haltung', 3, 10, 12, 90, 2.5, 40, 'Aufrecht sitzen, vorne bewusst dehnen, hinten 1 s halten.'),
    C('pullup_ass', 'Klimmzüge mit Unterstützung', 'maschine', 'Oberer Rücken', ['ruecken'], ['bizeps'], 'beides', 3, 6, 10, 150, 5, 30, 'Gewicht ist die Unterstützung: weniger heißt schwerer. Ganz aushängen.', { assist: true }),
    C('pullup', 'Klimmzüge am Rig', 'koerper', 'Oberer Rücken', ['ruecken'], ['bizeps'], 'beides', 3, 5, 10, 150, 2.5, 0, 'Aus dem ganzen Hang, Brust zur Stange.'),
    C('straightarm', 'Überzüge am Kabel', 'kabel', 'Oberer Rücken', ['ruecken'], [], 'haltung', 3, 12, 15, 60, 2.5, 15, 'Arme fast gestreckt, die Stange in einem Bogen zu den Oberschenkeln ziehen.'),
    C('trxrow', 'Rudern am Schlingentrainer', 'koerper', 'Oberer Rücken', ['ruecken', 'hschulter'], ['bizeps'], 'haltung', 3, 10, 15, 75, 0, 0, 'Körper gerade wie ein Brett, je flacher, desto schwerer.'),
    C('revpec', 'Butterfly reverse', 'maschine', 'Hintere Schulter', ['hschulter'], ['ruecken'], 'haltung', 3, 12, 15, 60, 2.5, 15, 'Daumen nach unten, aus den Schultern öffnen, nicht aus dem Rücken.'),
    C('facepull_c', 'Face Pull am Kabel', 'kabel', 'Hintere Schulter', ['hschulter'], ['ruecken'], 'haltung', 3, 12, 15, 60, 2.5, 15, 'Seil auf Augenhöhe, Hände neben die Ohren, Daumen zeigen nach hinten.'),
    C('rearcable', 'Reverse Fly am Kabel über Kreuz', 'kabel', 'Hintere Schulter', ['hschulter'], [], 'haltung', 3, 12, 20, 60, 1.25, 5, 'Kabel gekreuzt greifen, Arme auf Schulterhöhe weit öffnen.'),
    C('yraise', 'Y-Heben auf der Schrägbank', 'frei', 'Hintere Schulter', ['hschulter'], ['ruecken'], 'haltung', 3, 12, 15, 60, 1, 3, 'Bauchlage auf der Schrägbank, Arme in Y-Form heben, Daumen nach oben.', { unit: 'kg je Hand' }),
    C('extrot_c', 'Außenrotation am Kabel', 'kabel', 'Rotatorenmanschette', ['hschulter'], [], 'haltung', 2, 12, 15, 45, 1.25, 4, 'Ellbogen am Körper, Unterarm nach außen drehen.', { perSide: true }),
    C('shoulderpress_m', 'Schulterpresse an der Maschine', 'maschine', 'Schultern', ['schulter'], ['trizeps'], 'aufbau', 3, 8, 12, 120, 2.5, 25, 'Rücken ans Polster, Griffe auf Kinnhöhe starten.'),
    C('dbpress_s', 'Schulterdrücken mit Kurzhanteln sitzend', 'frei', 'Schultern', ['schulter'], ['trizeps'], 'aufbau', 3, 8, 12, 120, 2, 12, 'Lehne fast senkrecht, Unterarme senkrecht.', { unit: 'kg je Hand' }),
    C('latraise_m', 'Seitheben an der Maschine', 'maschine', 'Schultern', ['schulter'], [], 'aufbau', 3, 12, 20, 60, 2.5, 15, 'Ellbogen führen, bis Schulterhöhe.'),
    C('latraise_c', 'Seitheben am Kabel', 'kabel', 'Schultern', ['schulter'], [], 'aufbau', 3, 12, 20, 60, 1.25, 5, 'Kabel hinter dem Körper, gleichmäßige Spannung auch unten.', { perSide: true }),
    C('latraise_db', 'Seitheben mit Kurzhanteln', 'frei', 'Schultern', ['schulter'], [], 'aufbau', 3, 12, 20, 60, 1, 6, 'Leicht vorgebeugt, Ellbogen etwas gebeugt.', { unit: 'kg je Hand' }),
    C('curl_m', 'Bizepsmaschine', 'maschine', 'Arme', ['bizeps'], [], 'aufbau', 3, 10, 15, 60, 2.5, 15, 'Oberarme fest am Polster, unten ganz strecken.'),
    C('curl_c', 'Bizepscurls am Kabel', 'kabel', 'Arme', ['bizeps'], [], 'aufbau', 3, 10, 15, 60, 2.5, 15, 'Ellbogen bleiben neben dem Körper.'),
    C('curl_incl', 'Bizepscurls auf der Schrägbank', 'frei', 'Arme', ['bizeps'], [], 'aufbau', 3, 10, 15, 60, 1, 8, 'Arme hängen hinter dem Körper: viel Dehnung im Bizeps.', { unit: 'kg je Hand' }),
    C('hammer', 'Hammercurls', 'frei', 'Arme', ['bizeps'], [], 'aufbau', 3, 10, 15, 60, 1, 10, 'Daumen nach oben, trifft auch den Unterarm.', { unit: 'kg je Hand' }),
    C('tri_push', 'Trizepsdrücken am Kabel', 'kabel', 'Arme', ['trizeps'], [], 'aufbau', 3, 10, 15, 60, 2.5, 20, 'Ellbogen am Körper, unten ganz strecken.'),
    C('tri_over', 'Trizepsstrecken über Kopf am Kabel', 'kabel', 'Arme', ['trizeps'], [], 'aufbau', 3, 10, 15, 60, 2.5, 15, 'Mit dem Rücken zum Kabel, weit hinter dem Kopf dehnen.'),
    C('tri_m', 'Trizepsmaschine', 'maschine', 'Arme', ['trizeps'], [], 'aufbau', 3, 10, 15, 60, 2.5, 25, 'Schultern unten lassen, kontrolliert strecken.'),
    C('abcrunch_m', 'Bauchmaschine', 'maschine', 'Rumpf', ['rumpf'], [], 'aufbau', 3, 10, 15, 60, 2.5, 25, 'Wirbel für Wirbel einrollen, nicht aus den Armen ziehen.'),
    C('cablecrunch', 'Kabel-Crunch kniend', 'kabel', 'Rumpf', ['rumpf'], [], 'aufbau', 3, 10, 15, 60, 2.5, 20, 'Hüfte bleibt still, Ellbogen zu den Knien einrollen.'),
    C('kneeraise', 'Knieheben hängend', 'koerper', 'Rumpf', ['rumpf'], [], 'haltung', 3, 10, 15, 60, 0, 0, 'Im Stützgerät, Becken einrollen statt nur die Beine zu heben.'),
    C('pallof_c', 'Pallof Press', 'kabel', 'Rumpf', ['rumpf'], [], 'haltung', 3, 10, 12, 45, 1.25, 8, 'Seitlich zum Kabel, Arme gerade nach vorne drücken, nicht mitdrehen.', { perSide: true }),
    C('farmer', 'Farmer’s Walk', 'frei', 'Rumpf', ['rumpf'], ['schulter'], 'haltung', 3, 30, 45, 90, 2, 20, 'Schwere Kurzhanteln oder Kettlebells, aufrecht gehen, Schultern unten.', { type: 'time', unit: 'kg je Hand' }),
    C('backext_m', 'Rückenstrecker-Maschine', 'maschine', 'Gesäß & unterer Rücken', ['ruecken_u'], ['gesaess'], 'haltung', 3, 10, 15, 75, 2.5, 30, 'Langsam strecken, oben nicht überstrecken.'),
    // More to try (2.30): machines, cables, free weights and body weight beyond the basics
    C('beltsquat', 'Gürtel-Kniebeuge (Belt Squat)', 'maschine', 'Beine', ['quad', 'gesaess'], ['adduktor'], 'aufbau', 3, 8, 12, 150, 5, 40, 'Das Gewicht hängt am Becken, der Rücken bleibt frei. Aufrecht tief gehen.'),
    C('vsquat', 'V-Squat-Maschine', 'maschine', 'Beine', ['quad', 'gesaess'], ['adduktor'], 'aufbau', 3, 8, 12, 150, 5, 40, 'Schultern fest unter die Polster, Füße etwas vor den Körper.'),
    C('legpress_uni', 'Beinpresse einbeinig', 'maschine', 'Beine', ['quad', 'gesaess'], ['adduktor'], 'beides', 3, 8, 12, 90, 5, 40, 'Fuß mittig, das Becken bleibt gerade auf dem Polster. Gleicht Unterschiede zwischen den Seiten aus.', { perSide: true }),
    C('legext_uni', 'Beinstrecker einbeinig', 'maschine', 'Beine', ['quad'], [], 'aufbau', 3, 10, 15, 60, 2.5, 15, 'Oben 1 s halten, langsam ablassen.', { perSide: true }),
    C('frontsquat', 'Frontkniebeuge mit Langhantel', 'frei', 'Beine', ['quad'], ['gesaess', 'rumpf'], 'beides', 3, 6, 10, 180, 2.5, 30, 'Ellbogen hoch, Oberkörper aufrecht, im Rack mit Sicherheitsablagen.'),
    C('sissy', 'Sissy Squat am Gerät', 'koerper', 'Beine', ['quad'], [], 'aufbau', 3, 8, 15, 90, 0, 0, 'Knie nach vorne, Hüfte gestreckt, nur so tief, wie es sich in den Knien gut anfühlt.'),
    C('sled', 'Gewichtsschlitten schieben', 'frei', 'Beine', ['quad', 'gesaess'], ['waden'], 'beides', 4, 20, 40, 90, 0, 0, 'Arme gestreckt, Rücken lang, kräftige kurze Schritte.', { type: 'time' }),
    C('copenhagen', 'Copenhagen Plank', 'koerper', 'Beine', ['adduktor'], ['rumpf'], 'haltung', 2, 15, 30, 45, 0, 0, 'Seitstütz, das obere Bein liegt auf der Bank, Hüfte hoch halten.', { type: 'time', perSide: true }),
    C('legcurl_stand', 'Beinbeuger stehend einbeinig', 'maschine', 'Beinrückseite', ['beinrueck'], [], 'haltung', 3, 10, 15, 60, 2.5, 10, 'Hüfte bleibt am Polster, Ferse zum Gesäß.', { perSide: true }),
    C('nordic', 'Nordic Curls mit Halt', 'koerper', 'Beinrückseite', ['beinrueck'], ['gesaess'], 'haltung', 3, 4, 8, 120, 0, 0, 'Langsam nach vorne sinken lassen, mit den Händen abfangen, wieder hochziehen.'),
    C('ghr', 'Glute-Ham-Raise am Gerät', 'koerper', 'Beinrückseite', ['beinrueck', 'gesaess'], ['ruecken_u'], 'haltung', 3, 6, 12, 120, 2.5, 0, 'Von den Knien bis zum Kopf bleibt der Körper eine Linie.'),
    C('legcurl_ball', 'Beinbeuger mit Gymnastikball', 'koerper', 'Beinrückseite', ['beinrueck'], ['gesaess'], 'haltung', 3, 10, 15, 60, 0, 0, 'Rückenlage, Becken hoch, den Ball mit den Fersen heranrollen.'),
    C('deadlift', 'Kreuzheben mit Langhantel', 'frei', 'Hüfte & Beinrückseite', ['beinrueck', 'gesaess', 'ruecken_u'], ['ruecken', 'quad'], 'beides', 3, 5, 8, 180, 5, 50, 'Stange nah am Schienbein, Rücken neutral, den Boden wegdrücken.'),
    C('trapbar', 'Kreuzheben mit der Trap-Bar', 'frei', 'Hüfte & Beinrückseite', ['gesaess', 'quad'], ['beinrueck', 'ruecken_u'], 'beides', 3, 6, 10, 180, 5, 50, 'In der Mitte stehen, Griffe neutral, Brust hoch. Entlastet den unteren Rücken.'),
    C('rdl_uni', 'Einbeiniges Kreuzheben mit Kurzhantel', 'frei', 'Hüfte & Beinrückseite', ['beinrueck', 'gesaess'], ['rumpf'], 'haltung', 3, 8, 12, 75, 2, 10, 'Hüfte bleibt waagerecht, das freie Bein geht lang nach hinten.', { perSide: true }),
    C('kbswing', 'Kettlebell Swing', 'frei', 'Hüfte & Beinrückseite', ['gesaess'], ['beinrueck', 'ruecken_u'], 'haltung', 3, 12, 20, 90, 4, 16, 'Der Schwung kommt aus der Hüfte, nicht aus den Armen. Oben Gesäß fest.'),
    C('hipthrust_sm', 'Hip Thrust an der Multipresse', 'maschine', 'Gesäß', ['gesaess'], ['beinrueck'], 'haltung', 3, 8, 12, 120, 5, 40, 'Schulterblätter auf die Bank, oben Becken einrollen und 1 s halten.'),
    C('cablekick', 'Kickback am Kabel', 'kabel', 'Gesäß', ['gesaess'], [], 'haltung', 3, 12, 15, 60, 1.25, 5, 'Becken ruhig, das Bein aus dem Gesäß nach hinten führen.', { perSide: true }),
    C('cableabd', 'Abduktion am Kabel', 'kabel', 'Gesäß', ['gesaess'], [], 'haltung', 3, 12, 15, 45, 1.25, 5, 'Standbein leicht gebeugt, das Bein seitlich wegführen, Oberkörper bleibt still.', { perSide: true }),
    C('revhyper', 'Reverse Hyper', 'maschine', 'Gesäß & unterer Rücken', ['gesaess', 'ruecken_u'], ['beinrueck'], 'haltung', 3, 10, 15, 75, 5, 20, 'Oberkörper liegt fest, Beine aus dem Gesäß anheben, nicht schwingen.'),
    C('calf_press45', 'Wadendrücken an der Beinpresse 45°', 'maschine', 'Waden', ['waden'], [], 'aufbau', 3, 12, 20, 60, 10, 60, 'Nur die Fußballen auf der Platte, unten lange dehnen.'),
    C('calf_sm', 'Wadenheben an der Multipresse', 'maschine', 'Waden', ['waden'], [], 'aufbau', 3, 10, 15, 60, 5, 30, 'Auf einer Stufe, ganz tief und ganz hoch.'),
    C('bench_sm', 'Bankdrücken an der Multipresse', 'maschine', 'Brust', ['brust'], ['trizeps', 'schulter'], 'aufbau', 3, 8, 12, 120, 2.5, 30, 'Stange zur unteren Brust, die Haken rechtzeitig eindrehen.'),
    C('incline_sm', 'Schrägbankdrücken an der Multipresse', 'maschine', 'Brust', ['brust'], ['schulter', 'trizeps'], 'aufbau', 3, 8, 12, 120, 2.5, 25, 'Bank auf etwa 30°, Stange zur oberen Brust.'),
    C('decline_pl', 'Negativ-Brustpresse mit Scheiben', 'maschine', 'Brust', ['brust'], ['trizeps'], 'aufbau', 3, 8, 12, 120, 5, 30, 'Trifft die untere Brust. Schultern bleiben hinten unten.'),
    C('cablefly_low', 'Kabelzug von unten zur Brust', 'kabel', 'Brust', ['brust'], ['schulter'], 'aufbau', 3, 10, 15, 75, 1.25, 7.5, 'Die Hände in einem Bogen von unten vor die obere Brust führen.'),
    C('dbfly', 'Fliegende mit Kurzhanteln', 'frei', 'Brust', ['brust'], [], 'aufbau', 3, 10, 15, 75, 1, 8, 'Ellbogen leicht gebeugt, weit in die Dehnung.', { unit: 'kg je Hand' }),
    C('dips_bar', 'Dips am Barren', 'koerper', 'Brust', ['brust', 'trizeps'], ['schulter'], 'aufbau', 3, 6, 12, 120, 2.5, 0, 'Oberkörper leicht vor, Schultern tief, nur so weit runter, wie es sich gut anfühlt.'),
    C('pushup_trx', 'Liegestütz am Schlingentrainer', 'koerper', 'Brust', ['brust'], ['trizeps', 'rumpf'], 'beides', 3, 8, 15, 75, 0, 0, 'Körper wie ein Brett, die Hände langsam weit führen.'),
    C('highrow_pl', 'High Row mit Scheiben', 'maschine', 'Oberer Rücken', ['ruecken'], ['bizeps', 'hschulter'], 'haltung', 3, 8, 12, 120, 5, 30, 'Von schräg oben ziehen, Ellbogen Richtung Hosentaschen.'),
    C('lowrow_pl', 'Low Row mit Scheiben', 'maschine', 'Oberer Rücken', ['ruecken'], ['bizeps', 'hschulter'], 'haltung', 3, 8, 12, 120, 5, 30, 'Aufrecht sitzen, Ellbogen nah am Körper nach hinten unten.'),
    C('lat_uni_c', 'Latzug einarmig am Kabel', 'kabel', 'Oberer Rücken', ['ruecken'], ['bizeps'], 'beides', 3, 10, 12, 60, 2.5, 15, 'Im Knien, oben weit dehnen, Ellbogen zur Hüfte.', { perSide: true }),
    C('row_uni_c', 'Rudern einarmig am Kabel', 'kabel', 'Oberer Rücken', ['ruecken'], ['bizeps', 'rumpf'], 'haltung', 3, 10, 12, 60, 2.5, 15, 'Hüfte bleibt gerade, das Schulterblatt geht zuerst zurück.', { perSide: true }),
    C('row_bb', 'Langhantelrudern vorgebeugt', 'frei', 'Oberer Rücken', ['ruecken', 'hschulter'], ['bizeps', 'ruecken_u'], 'beides', 3, 8, 12, 150, 2.5, 30, 'Oberkörper etwa 45° vor, Rücken neutral, Stange zum Bauchnabel.'),
    C('sealrow', 'Rudern bäuchlings auf der Bank', 'frei', 'Oberer Rücken', ['ruecken', 'hschulter'], ['bizeps'], 'haltung', 3, 8, 12, 120, 2, 12, 'Flach auf der erhöhten Bank, ohne Schwung, Schulterblätter zusammen.', { unit: 'kg je Hand' }),
    C('pullover_m', 'Überzug-Maschine', 'maschine', 'Oberer Rücken', ['ruecken'], [], 'haltung', 3, 10, 15, 75, 2.5, 25, 'Die Ellbogen führen, weit über den Kopf dehnen.'),
    C('chinup', 'Chin-ups am Rig', 'koerper', 'Oberer Rücken', ['ruecken', 'bizeps'], [], 'beides', 3, 5, 10, 150, 2.5, 0, 'Klimmzüge mit den Handflächen zu dir, Brust zur Stange, ganz aushängen.'),
    C('invrow', 'Umgekehrtes Rudern an der Stange', 'koerper', 'Oberer Rücken', ['ruecken', 'hschulter'], ['bizeps'], 'haltung', 3, 8, 15, 90, 0, 0, 'Unter der Stange hängen, Körper gerade, Brust zur Stange.'),
    C('shrug', 'Shrugs mit Kurzhanteln', 'frei', 'Oberer Rücken', ['ruecken'], [], 'beides', 3, 10, 15, 60, 2, 16, 'Schultern gerade hoch zu den Ohren, 1 s halten, langsam ablassen.', { unit: 'kg je Hand' }),
    C('revfly_bench', 'Reverse Fly auf der Schrägbank', 'frei', 'Hintere Schulter', ['hschulter'], ['ruecken'], 'haltung', 3, 12, 20, 60, 1, 5, 'Bauchlage, Arme seitlich öffnen, die kleinen Finger führen.', { unit: 'kg je Hand' }),
    C('pullapart', 'Band auseinanderziehen', 'koerper', 'Hintere Schulter', ['hschulter'], ['ruecken'], 'haltung', 3, 15, 25, 45, 0, 0, 'Arme gestreckt auf Schulterhöhe, das Band zur Brust ziehen.'),
    C('extrot_lie', 'Außenrotation liegend mit Kurzhantel', 'frei', 'Rotatorenmanschette', ['hschulter'], [], 'haltung', 2, 12, 15, 45, 1, 3, 'Seitlage, Ellbogen am Körper, Unterarm nach oben drehen.', { perSide: true }),
    C('ohp', 'Military Press mit Langhantel', 'frei', 'Schultern', ['schulter'], ['trizeps', 'rumpf'], 'beides', 3, 6, 10, 150, 2.5, 20, 'Im Stehen, Gesäß und Bauch fest, oben den Kopf zwischen die Arme.'),
    C('press_sm', 'Schulterdrücken an der Multipresse', 'maschine', 'Schultern', ['schulter'], ['trizeps'], 'aufbau', 3, 8, 12, 120, 2.5, 20, 'Lehne fast senkrecht, Stange vor dem Kopf bis Kinnhöhe.'),
    C('arnold', 'Arnold Press', 'frei', 'Schultern', ['schulter'], ['trizeps'], 'aufbau', 3, 8, 12, 120, 2, 10, 'Unten Handflächen zu dir, beim Drücken nach außen drehen.', { unit: 'kg je Hand' }),
    C('landpress', 'Landmine Press einarmig', 'frei', 'Schultern', ['schulter'], ['brust', 'trizeps'], 'beides', 3, 8, 12, 75, 2.5, 10, 'Die Stange steckt am Boden, schräg nach vorne oben drücken.', { perSide: true }),
    C('frontraise_c', 'Frontheben am Kabel', 'kabel', 'Schultern', ['schulter'], [], 'aufbau', 3, 12, 15, 60, 1.25, 7.5, 'Kabel zwischen den Beinen, bis Schulterhöhe heben.'),
    C('preacher_m', 'Scottcurl-Maschine', 'maschine', 'Arme', ['bizeps'], [], 'aufbau', 3, 10, 15, 60, 2.5, 15, 'Achseln an die Kante des Polsters, unten fast ganz strecken.'),
    C('curl_ez', 'Bizepscurls mit SZ-Stange', 'frei', 'Arme', ['bizeps'], [], 'aufbau', 3, 8, 12, 75, 2.5, 20, 'Ellbogen bleiben still neben dem Körper, ohne Schwung.'),
    C('curl_bay', 'Bizepscurls mit dem Rücken zum Kabel', 'kabel', 'Arme', ['bizeps'], [], 'aufbau', 3, 10, 15, 60, 1.25, 7.5, 'Der Oberarm bleibt leicht hinter dem Körper: viel Dehnung.', { perSide: true }),
    C('curl_conc', 'Konzentrationscurls', 'frei', 'Arme', ['bizeps'], [], 'aufbau', 3, 10, 15, 45, 1, 8, 'Im Sitzen, Ellbogen innen am Oberschenkel, oben 1 s anspannen.', { perSide: true }),
    C('tri_french', 'French Press mit SZ-Stange', 'frei', 'Arme', ['trizeps'], [], 'aufbau', 3, 8, 12, 75, 2.5, 15, 'Oberarme leicht nach hinten geneigt, die Stange hinter den Kopf senken.'),
    C('tri_uni', 'Trizepsdrücken einarmig am Kabel', 'kabel', 'Arme', ['trizeps'], [], 'aufbau', 3, 10, 15, 45, 1.25, 7.5, 'Ellbogen am Körper, unten ganz strecken.', { perSide: true }),
    C('bench_close', 'Enges Bankdrücken', 'frei', 'Arme', ['trizeps'], ['brust', 'schulter'], 'aufbau', 3, 8, 12, 120, 2.5, 30, 'Hände schulterbreit, Ellbogen nah am Körper.'),
    C('rotary', 'Rumpfrotations-Maschine', 'maschine', 'Rumpf', ['rumpf'], [], 'haltung', 3, 12, 15, 45, 2.5, 20, 'Langsam drehen, das Becken bleibt still.', { perSide: true }),
    C('woodchop', 'Holzhacker am Kabel', 'kabel', 'Rumpf', ['rumpf'], [], 'haltung', 3, 10, 15, 45, 1.25, 7.5, 'Arme lang, aus dem Rumpf drehen, die Hüfte dreht leicht mit.', { perSide: true }),
    C('legraise_lie', 'Beinheben liegend', 'koerper', 'Rumpf', ['rumpf'], [], 'haltung', 3, 10, 15, 60, 0, 0, 'Unterer Rücken bleibt am Boden, Beine langsam senken.'),
    C('situp_dec', 'Sit-ups auf der Schrägbank', 'koerper', 'Rumpf', ['rumpf'], [], 'aufbau', 3, 10, 15, 60, 2.5, 0, 'Wirbel für Wirbel hoch, nicht am Kopf ziehen.'),
    C('suitcase', 'Einseitiges Tragen (Suitcase Carry)', 'frei', 'Rumpf', ['rumpf'], ['schulter'], 'haltung', 3, 20, 40, 60, 0, 0, 'Eine schwere Kurzhantel, aufrecht gehen, nicht zur Seite kippen.', { type: 'time', perSide: true }),
    C('trxsaw', 'Körpersäge am Schlingentrainer', 'koerper', 'Rumpf', ['rumpf'], [], 'haltung', 3, 20, 40, 60, 0, 0, 'Unterarmstütz, Füße in den Schlaufen, langsam vor und zurück.', { type: 'time' }),
    C('hollow', 'Hollow Hold', 'koerper', 'Rumpf', ['rumpf'], [], 'haltung', 3, 20, 40, 45, 0, 0, 'Rückenlage, unterer Rücken am Boden, Arme und Beine lang, weiter atmen.', { type: 'time' })
  ];
  const CAT_BY_KEY = Object.fromEntries(CATALOG.map(c => [c.key, c]));
  const catId = key => 'g_' + key;
  const isCatId = id => String(id || '').startsWith('g_') && !!CAT_BY_KEY[id.slice(2)];
  // Zones of mob.js that an exercise takes through their length under load (2.32): such sets count like stretching.
  // Only clear cases with a deep end position; a plausible assignment of our own, not a study value.
  Object.entries({
    hueft: 'bss lunge', brust: 'pecdeck cablefly cablefly_low dbfly incline_db', bws: 'rotary woodchop', nacken: 'shrug',
    gesaess: 'legpress45 hacksquat pendulum squat smithsquat goblet lunge bss beltsquat vsquat legpress_uni frontsquat rdl_bb rdl_uni',
    beinrueck: 'rdl_bb rdl_uni legcurl_seat backext45', wade: 'calf_stand calf_seat calf_press45 calf_sm'
  }).forEach(([z, ks]) => ks.split(' ').forEach(k => { const c = CAT_BY_KEY[k]; (c.long = c.long || []).push(z); }));
  // Own exercises go by the name; what stands at a wall or on the floor has no depth
  const LONG_NAMES = [
    [/wade/, ['wade']], [/split squat|bulgar|ausfallschritt|lunge/, ['hueft', 'gesaess']], [/rumänisch|\brdl\b/, ['beinrueck', 'gesaess']], [/beinbeuger.*sitz|sitz.*beinbeuger/, ['beinrueck']], [/rückenstrecker 45|hyperext/, ['beinrueck']],
    [/beinpresse|kniebeuge|squat|hackenschmidt/, ['gesaess']], [/kurzhantel.*(bankdrück|schrägbank)|(bankdrück|schrägbank).*kurzhantel|butterfly|fliegende|crossover/, ['brust']], [/shrug/, ['nacken']], [/rumpfrotation|holzhacker|woodchop/, ['bws']]
  ];
  function longOf(ex) {
    if (!ex) return [];
    if (ex.long) return ex.long;
    if (isCatId(ex.id)) return CAT_BY_KEY[ex.id.slice(2)].long || [];
    const n = String(ex.name || '').toLowerCase(), hit = CATALOG.find(c => core(c.name) === core(ex.name));
    if (hit) return hit.long || [];
    if (/reverse/.test(n) || /wand|boden/.test(String(ex.where || '').toLowerCase())) return [];
    const L = LONG_NAMES.find(([re]) => re.test(n));
    return L ? L[1] : [];
  }
  // Same exercise in other words ("Ausfallschritte gehend", "Ausfallschritte im Gehen"): word stems without filler
  const STOP = new Set(['im', 'am', 'an', 'mit', 'der', 'die', 'das', 'auf', 'zur', 'zum', 'und']);
  // Kept per name: every look at an own exercise compares it with the whole catalog
  const CORE = new Map();
  const core = s => { let v = CORE.get(s); if (v == null) { v = norm(s).split(' ').filter(w => w && !STOP.has(w)).map(w => w.slice(0, 5)).sort().join(' '); CORE.set(s, v); } return v; };
  const norm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').replace(/[äÄ]/g, 'a').replace(/[öÖ]/g, 'o').replace(/[üÜ]/g, 'u').replace(/[^a-z0-9]+/g, ' ').trim();

  // Library plus catalog for the picker. Catalog entries already in the library (same name) are not offered twice.
  function entries(S, opts) {
    opts = opts || {};
    const lib = S.training.exercises, hidden = new Set(((S.coach || {}).hidden) || []);
    const names = new Set(Object.values(lib).map(x => core(x.name)));
    const out = Object.values(lib).filter(x => !String(x.id).startsWith('h_') || opts.home).map(x => ({ id: x.id, name: x.name, group: x.group, kind: kindOf(x), muscles: musclesOf(x), focus: focusOf(x), lib: true, where: x.where || '' }));
    for (const c of CATALOG) {
      if (lib[catId(c.key)] || names.has(core(c.name))) continue;
      if (hidden.has(c.key) && !opts.all) continue;
      out.push({ id: catId(c.key), name: c.name, group: c.group, kind: c.kind, muscles: c.muscles, focus: c.focus, lib: false, where: '', hidden: hidden.has(c.key) });
    }
    return out;
  }
  // Makes sure an exercise exists in the library and returns its id (catalog entries are copied in)
  function ensure(S, id) {
    if (S.training.exercises[id]) return id;
    if (!isCatId(id)) return null;
    const c = CAT_BY_KEY[id.slice(2)];
    S.training.exercises[id] = { id, name: c.name, where: '', group: c.group, focus: c.focus, type: c.type, unit: c.unit, sets: c.sets, repMin: c.repMin, repMax: c.repMax, rest: c.rest, inc: c.inc, start: c.start, estimate: true, cue: c.cue, kind: c.kind, muscles: c.muscles, alts: [], perSide: !!c.perSide, added: true };
    if (c.assist) S.training.exercises[id].assist = true;
    return id;
  }
  function customExercise(S, o) {
    const id = 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const grp = GROUP_OPTS.find(g => g[0] === o.group) || GROUP_OPTS[0];
    S.training.exercises[id] = {
      id, name: String(o.name || 'Eigene Übung').trim().slice(0, 60), where: String(o.where || '').trim().slice(0, 60), group: grp[0], focus: ['haltung', 'aufbau', 'beides'].includes(o.focus) ? o.focus : byMuscle(grp[1]),
      type: o.type === 'time' ? 'time' : 'reps', unit: o.unit === 'kg je Hand' ? 'kg je Hand' : 'kg', sets: clampN(o.sets, 1, 8, 3), repMin: clampN(o.repMin, 1, 60, 10), repMax: clampN(o.repMax, 1, 90, 12),
      rest: clampN(o.rest, 15, 600, 90), inc: o.inc === '' || o.inc == null ? 2.5 : Math.max(0, +o.inc || 0), start: Math.max(0, +o.start || 0), estimate: !(+o.start > 0), cue: String(o.cue || '').slice(0, 200),
      kind: KIND_NAME[o.kind] ? o.kind : undefined, muscles: grp[1], alts: [], custom: true, added: true
    };
    if (S.training.exercises[id].repMax < S.training.exercises[id].repMin) S.training.exercises[id].repMax = S.training.exercises[id].repMin;
    if (S.training.exercises[id].focus === o.focus) S.training.exercises[id].focusSet = true;
    return id;
  }
  const clampN = (v, lo, hi, d) => { const n = Math.round(+v); return isNaN(n) || v === '' || v == null ? d : Math.max(lo, Math.min(hi, n)); };
  // Groups for own exercises, with the muscles they count for
  const GROUP_OPTS = [
    ['Beine', { p: ['quad', 'gesaess'], s: [] }], ['Beinrückseite', { p: ['beinrueck'], s: [] }], ['Gesäß', { p: ['gesaess'], s: [] }], ['Waden', { p: ['waden'], s: [] }],
    ['Brust', { p: ['brust'], s: ['trizeps'] }], ['Oberer Rücken', { p: ['ruecken'], s: ['bizeps'] }], ['Hintere Schulter', { p: ['hschulter'], s: [] }], ['Schultern', { p: ['schulter'], s: [] }],
    ['Bizeps', { p: ['bizeps'], s: [] }], ['Trizeps', { p: ['trizeps'], s: [] }], ['Rumpf', { p: ['rumpf'], s: [] }], ['Unterer Rücken', { p: ['ruecken_u'], s: ['gesaess'] }]
  ];

  // ---------- Plan editing ----------
  const planOf = (S, pid) => S.training.plans.find(p => p.id === pid);
  function planAdd(S, pid, exId, at) {
    const p = planOf(S, pid), id = ensure(S, exId);
    if (!p || !id) return false;
    const it = { ex: id };
    if (at == null || at < 0 || at >= p.items.length) p.items.push(it); else p.items.splice(at + 1, 0, it);
    return true;
  }
  // Replaces the exercise at position i for good; superset and optional flag stay with the slot
  function planReplace(S, pid, i, exId) {
    const p = planOf(S, pid), id = ensure(S, exId);
    if (!p || !id || !p.items[i]) return false;
    const old = p.items[i].ex;
    p.items[i] = Object.assign({}, p.items[i], { ex: id });
    const ex = S.training.exercises[id], o = S.training.exercises[old];
    if (o && ex && !(ex.alts || []).includes(old)) ex.alts = [old, ...(ex.alts || [])].slice(0, 6);
    return old;
  }
  function planRemove(S, pid, i) {
    const p = planOf(S, pid);
    if (!p || !p.items[i] || p.items.length <= 1) return null;
    const [it] = p.items.splice(i, 1);
    // A superset partner that is left alone becomes a normal exercise
    if (it.ss && p.items.filter(x => x.ss === it.ss).length === 1) p.items.forEach(x => { if (x.ss === it.ss) delete x.ss; });
    return it;
  }
  function planMove(S, pid, i, dir) {
    const p = planOf(S, pid), j = i + dir;
    if (!p || j < 0 || j >= p.items.length) return false;
    [p.items[i], p.items[j]] = [p.items[j], p.items[i]];
    return true;
  }
  const inPlans = S => new Set(S.training.plans.flatMap(p => p.items.map(it => it.ex)));
  // Sets of one exercise in one plan (2.30): kept at the exercise as long as only this plan has it, otherwise at the item
  function planSets(S, pid, i, n) {
    const p = planOf(S, pid), it = p && p.items[i], ex = it && S.training.exercises[it.ex]; if (!ex) return false;
    n = clampN(n, 1, 8, ex.sets);
    const shared = S.training.plans.some(q => q.items.some(x => x !== it && x.ex === it.ex));
    if (shared && n !== ex.sets) it.sets = n; else { delete it.sets; if (!shared) ex.sets = n; }
    return true;
  }
  // Starting points for a new plan: one exercise per muscle in the list, known ones first
  const TEMPLATES = [
    ['ganz', 'Ganzkörper', 'Beine, Rücken, Brust, Schultern, Rumpf', ['quad', 'ruecken', 'brust', 'beinrueck', 'hschulter', 'schulter', 'rumpf']],
    ['ober', 'Oberkörper', 'Rücken, Brust, Schultern, Rumpf, Arme', ['ruecken', 'brust', 'hschulter', 'ruecken', 'schulter', 'rumpf', 'bizeps', 'trizeps']],
    ['unter', 'Beine und Rumpf', 'Beine, Gesäß, Waden, Rumpf', ['quad', 'beinrueck', 'gesaess', 'quad', 'waden', 'rumpf']],
    ['haltung', 'Haltung', 'Oberer Rücken, hintere Schulter, Gesäß, Rumpf', ['ruecken', 'hschulter', 'gesaess', 'ruecken', 'rumpf', 'ruecken_u']],
    ['kurz', 'Kurz', 'Fünf Übungen für Haltung und Aufbau, etwa 35 Minuten', ['quad', 'ruecken', 'brust', 'beinrueck', 'hschulter']]
  ];
  function pickFor(S, muscles) {
    const out = [], used = inPlans(S), lastUse = {}, bad = new Set([].concat(...Object.values(((S.coach || {}).declinedAlt) || {})));
    for (const s of S.training.sessions) for (const e of s.entries) lastUse[e.ex] = Math.max(lastUse[e.ex] || 0, 1);
    for (const k of muscles) {
      const same = out.filter(o => o.muscles.p[0] === k), big = !out.length || ['quad', 'ruecken', 'brust', 'beinrueck'].includes(k);
      const c = entries(S).filter(x => x.muscles.p[0] === k && !out.some(o => o.id === x.id)).map(x => ({ x, sc: (used.has(x.id) ? 3 : 0) + (lastUse[x.id] ? 2 : 0) + (x.lib ? 2 : 0) + (big && x.muscles.p.length + x.muscles.s.length > 1 ? 2 : 0) + (x.kind === 'koerper' ? -1 : 0) + (x.focus === 'haltung' ? 1 : 0)
        - (same.some(o => o.name.slice(0, 5) === x.name.slice(0, 5)) ? 4 : 0) - (bad.has(x.id) ? 10 : 0) })).sort((a, b) => b.sc - a.sc || (a.x.name < b.x.name ? -1 : 1))[0];
      if (c) out.push(c.x);
    }
    return out.map(x => ({ ex: x.id }));
  }
  // The same muscles as a plan, every exercise on another machine
  function otherGear(S, pl) {
    const out = [];
    for (const it of pl.items) { const c = alternatives(S, it.ex).find(x => !out.some(o => o.ex === x.id)); if (c) out.push({ ex: c.id }); }
    return out;
  }
  // from: id of a plan to copy, 'alt:<id>' for its muscles on other machines, 'tpl:<key>' for a template, empty for a blank plan
  function planNew(S, o) {
    o = o || {};
    const src = planOf(S, o.from), alt = /^alt:/.test(o.from || '') ? planOf(S, o.from.slice(4)) : null, t = TEMPLATES.find(x => 'tpl:' + x[0] === o.from);
    const taken = new Set([...S.training.plans.map(x => x.id), ...S.training.sessions.map(x => x.plan)]);
    const id = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(c => !taken.has(c)) || 'P' + Date.now().toString(36);
    const items = src ? src.items.map(it => Object.assign({}, it)) : (o.items || (alt ? otherGear(S, alt) : t ? pickFor(S, t[3]) : [])).filter(it => ensure(S, it.ex));
    const pl = { id, name: String(o.name || '').trim().slice(0, 40) || (src ? src.name + ', Kopie' : alt ? alt.name + ' mit anderen Geräten' : t ? t[1] : 'Neuer Plan').slice(0, 40), focus: src || alt ? (src || alt).focus : t ? t[2] : '', minutes: src ? src.minutes : 0, items, own: true };
    if (o.extra) pl.extra = true;
    const h = S.training.plans.findIndex(x => x.id === 'home');
    if (h < 0) S.training.plans.push(pl); else S.training.plans.splice(h, 0, pl);
    return pl;
  }
  // The last gym plan stays. Returns what is needed to put it back.
  function planDelete(S, pid) {
    const i = S.training.plans.findIndex(x => x.id === pid), left = S.training.plans.filter(x => x.id !== 'home' && x.id !== pid && x.items.length);
    if (i < 0 || !left.length) return null;
    const [plan] = S.training.plans.splice(i, 1);
    return { plan, i };
  }

  // ---------- History ----------
  const e1rm = (kg, reps) => (+kg || 0) * (1 + (+reps || 0) / 30);
  function history(S, exId) {
    const out = [];
    for (const s of S.training.sessions.slice().sort((a, b) => a.date < b.date ? -1 : 1)) {
      const e = s.entries.find(x => x.ex === exId);
      if (!e || !e.sets.length) continue;
      out.push({ date: s.date, best: Math.max(...e.sets.map(x => e1rm(x.kg, x.reps))), reps: Math.max(...e.sets.map(x => +x.reps || 0)), sets: e.sets.length, rir: e.rir == null ? null : +e.rir, pain: !!e.pain });
    }
    return out;
  }
  const mondayOf = d => E.weekStart ? E.weekStart(d) : (() => { let x = d; while (E.weekday(x) !== 1) x = E.addDays(x, -1); return x; })();

  // ---------- Volume per muscle ----------
  function addSets(acc, ex, n) {
    const m = musclesOf(ex);
    m.p.forEach(k => { acc[k] = (acc[k] || 0) + n; });
    m.s.forEach(k => { acc[k] = (acc[k] || 0) + n / 2; });
  }
  // planned: sets per week from the plans (each plan as often as the weekly goal allows); done: sets in the last 7 days
  function volume(S, today) {
    const ex = S.training.exercises, plans = E.rotation(S);
    const perWeek = Math.max(1, (S.settings.goals && S.settings.goals.gym) || 2) / Math.max(1, plans.length);
    const planned = {}, done = {}, freq = {};
    for (const p of plans) {
      const hit = new Set();
      for (const it of p.items) { if (it.optional || !ex[it.ex]) continue; addSets(planned, ex[it.ex], (it.sets || ex[it.ex].sets) * perWeek); musclesOf(ex[it.ex]).p.forEach(k => hit.add(k)); }
      hit.forEach(k => { freq[k] = (freq[k] || 0) + perWeek; });
    }
    const from = E.addDays(today, -6);
    for (const s of S.training.sessions) {
      if (s.date < from || s.date > today) continue;
      for (const e of s.entries) if (ex[e.ex]) addSets(done, ex[e.ex], e.sets.filter(x => x.done !== false).length);
    }
    const r1 = v => Math.round((v || 0) * 2) / 2;
    return MUSCLES.map(([k, l]) => ({ k, l, planned: r1(planned[k]), done: r1(done[k]), freq: r1(freq[k]), posture: POSTURE.includes(k) }))
      .filter(m => m.planned || m.done || m.posture);
  }
  const volState = v => v < VOL.low ? 'wenig' : v < VOL.good ? 'mittel' : v <= VOL.high ? 'gut' : 'viel';

  // ---------- Variations ----------
  // Candidates for the same main muscle: a different kind of equipment first (new stimulus), then exercises not
  // used for a while. The order turns with the week so "neue Varianten" really change.
  function alternatives(S, exId, opts) {
    opts = opts || {};
    const ex = S.training.exercises[exId] || (isCatId(exId) ? CAT_BY_KEY[exId.slice(2)] : null);
    if (!ex) return [];
    const m = musclesOf(ex), main = m.p[0], kind = kindOf(ex), used = inPlans(S);
    const carries = m.p.filter(k => POSTURE.includes(k)), foc = focusOf(ex);
    const declined = new Set((((S.coach || {}).declinedAlt || {})[exId]) || []);
    const today = opts.today || E.today(), wk = E.isoWeek ? E.isoWeek(today) : 0;
    const lastUse = {};
    for (const s of S.training.sessions) for (const e of s.entries) if (!lastUse[e.ex] || lastUse[e.ex] < s.date) lastUse[e.ex] = s.date;
    const home = String(exId).startsWith('h_');
    return entries(S, { home }).filter(c => c.id !== exId && (opts.all || !used.has(c.id)) && c.muscles.p.includes(main) && (home ? String(c.id).startsWith('h_') : !String(c.id).startsWith('h_')))
      .map(c => {
        let sc = 0;
        if (c.kind !== kind) sc += 3;
        if (!lastUse[c.id] || E.diffDays(lastUse[c.id], today) > 84) sc += 2;
        if (c.muscles.p.length === m.p.length && c.muscles.p.every(k => m.p.includes(k))) sc += 2;
        // What an exercise does for the posture has to stay in the plan (2.31): no leg curl for a deadlift
        if (carries.some(k => !c.muscles.p.includes(k) && !c.muscles.s.includes(k))) sc -= 5;
        else if (c.focus === 'aufbau') sc -= foc === 'haltung' ? 4 : foc === 'beides' ? 1 : 0;
        // Growth needs more weight over time: nothing without a next step for an exercise that has one
        if (ex.inc > 0 && !(exOf(S, c.id).inc > 0)) sc -= 2;
        if (declined.has(c.id)) sc -= 10;
        const h = (wk * 31 + c.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0)) % 7;
        return Object.assign({}, c, { score: sc + h / 10, why: whyAlt(c, kind, lastUse[c.id], today) });
      })
      .sort((a, b) => b.score - a.score);
  }
  function whyAlt(c, kind, last, today) {
    const parts = [];
    if (c.kind !== kind) parts.push(KIND_NAME[c.kind] + ' statt ' + KIND_NAME[kind] + ': ein neuer Reiz für dieselben Muskeln');
    else parts.push('Gleiche Muskeln, andere Bewegung');
    if (last && E.diffDays(last, today) > 84) parts.push('lange nicht gemacht');
    return parts.join(', ') + '.';
  }

  // ---------- Exercise history and session summary (2.22) ----------
  const secsOf = s => s.secs || (s.minutes || 0) * 60;
  const realSessions = S => S.training.sessions.map((s, i) => ({ s, i })).filter(x => !x.s.imported)
    .sort((a, b) => a.s.date < b.s.date ? -1 : a.s.date > b.s.date ? 1 : a.i - b.i).map(x => x.s);
  function topSet(sets) {
    const done = sets.filter(x => x.done !== false && +x.reps > 0);
    return done.length ? done.reduce((a, b) => (+b.kg > +a.kg || (+b.kg === +a.kg && +b.reps > +a.reps)) ? b : a) : null;
  }
  // All sessions with this exercise, oldest first: date, sets, heaviest set, estimated max
  function exHistory(S, exId) {
    const all = S.training.sessions.map((s, i) => ({ s, i })).sort((a, b) => a.s.date < b.s.date ? -1 : a.s.date > b.s.date ? 1 : a.i - b.i);
    const out = [];
    for (const { s } of all) {
      const e = s.entries.find(x => x.ex === exId); if (!e) continue;
      const sets = e.sets.filter(x => x.done !== false && +x.reps > 0); if (!sets.length) continue;
      const top = topSet(sets);
      out.push({ id: s.id, date: s.date, sets: sets.map(x => ({ kg: +x.kg || 0, reps: +x.reps })), top: { kg: +top.kg || 0, reps: +top.reps }, e1rm: Math.max(...sets.map(x => E.e1rm(+x.kg || 0, +x.reps))), reps: sets.reduce((n, x) => n + +x.reps, 0), imported: !!s.imported });
    }
    let best = -1;
    for (const h of out) { h.pr = h.e1rm > best + 0.01 && best >= 0; if (h.e1rm > best) best = h.e1rm; }
    return out;
  }
  // ---------- Live record while ticking a set (2.23, K70) ----------
  // Compares the set just ticked with every earlier set of this exercise (history incl. import, and the other
  // ticked sets of this session). Kinds: kg = heaviest weight, reps = most reps at this weight, vol = biggest
  // set volume (kg × reps), time = longest hold. No record on the very first time an exercise is done.
  function liveRecord(S, a, ei, si) {
    const e = a && a.entries[ei], st = e && e.sets[si], ex = e && S.training.exercises[e.ex];
    if (!st || !ex || !(+st.reps > 0)) return null;
    const pool = [];
    for (const h of exHistory(S, e.ex)) if (h.id !== a.id) pool.push(...h.sets);
    if (!pool.length) return null;
    a.entries.forEach((x, i) => { if (x.ex === e.ex) x.sets.forEach((y, j) => { if (!(i === ei && j === si) && y.done && +y.reps > 0) pool.push({ kg: +y.kg || 0, reps: +y.reps }); }); });
    const reps = +st.reps;
    if (ex.type === 'time') {
      const prev = Math.max(...pool.map(x => x.reps));
      return reps > prev ? { kinds: ['time'], reps, prev: { time: prev } } : null;
    }
    const kg = +st.kg || 0, kinds = [], prev = {};
    const assist = E.isAssist(ex); // the number is the help here, so more of it is no record (2.30)
    const maxKg = Math.max(...pool.map(x => x.kg));
    if (!assist && kg > 0 && kg > maxKg + 0.01) { kinds.push('kg'); prev.kg = maxKg; }
    const same = pool.filter(x => Math.abs(x.kg - kg) < 0.01);
    if (same.length) { const m = Math.max(...same.map(x => x.reps)); if (reps > m) { kinds.push('reps'); prev.reps = m; } }
    const maxVol = Math.max(...pool.map(x => x.kg * x.reps));
    if (!assist && kg > 0 && kg * reps > maxVol + 0.01) { kinds.push('vol'); prev.vol = Math.round(maxVol); }
    return kinds.length ? { kinds, kg, reps, vol: Math.round(kg * reps), prev } : null;
  }

  // ---------- The next set (2.30) ----------
  // After every set: what the next one should be for as much growth as possible, close to the limit but not into it.
  // Repetitions done plus reserve is what was possible; the rest brings most of that back. What stays lost depends on
  // the reserve (Refalo 2023, bench press, six sets with 4 min rest: 54, 40 and 27 % fewer repetitions with 0, 1 and
  // 3 in reserve), on the rest (squats, four sets: 22.5, 25.5 and 28.5 repetitions with 1, 2 and 5 min) and on the
  // person: tired() learns that from the sets with a reserve noted.
  const DROP = [[45, 0.28], [60, 0.25], [90, 0.2], [120, 0.17], [180, 0.135], [240, 0.115], [300, 0.09]];
  const DROP_RIR = [1, 0.67, 0.54, 0.42, 0.3];
  function dropOf(rest, rir) {
    let i = DROP.findIndex(x => rest <= x[0]);
    const f = i < 0 ? DROP[DROP.length - 1][1] : i === 0 ? DROP[0][1] : DROP[i - 1][1] + (DROP[i][1] - DROP[i - 1][1]) * (rest - DROP[i - 1][0]) / (DROP[i][0] - DROP[i - 1][0]);
    return f * DROP_RIR[Math.max(0, Math.min(4, rir))];
  }
  let tiredMemo = null;
  function tired(S) {
    const L = S.training.sessions, key = L.length + '|' + ((L[L.length - 1] || {}).id || '');
    if (tiredMemo && tiredMemo.L === L && tiredMemo.key === key) return tiredMemo.k;
    let got = 8, want = 8; // starts at the values from the studies and moves with every pair of sets
    for (const s of L.slice(-40)) for (const e of s.entries) {
      const ex = S.training.exercises[e.ex]; if (!ex || ex.type === 'time' || e.pain) continue;
      for (let i = 1; i < e.sets.length; i++) {
        const a = e.sets[i - 1], b = e.sets[i];
        if (a.rir == null || b.rir == null || a.rir >= 4 || b.rir >= 4 || Math.abs((+a.kg || 0) - (+b.kg || 0)) > 0.01) continue;
        const can = +a.reps + +a.rir;
        want += can * dropOf(ex.rest || 90, +a.rir); got += can - (+b.reps + +b.rir);
      }
    }
    tiredMemo = { L, key, k: Math.max(0.4, Math.min(2, got / want)) };
    return tiredMemo.k;
  }
  // Repetitions to leave in reserve. Last set on machines, cables and small exercises right up to the limit; heavy
  // free weights always with one or two to spare.
  function goalRir(S, ex, end, o) {
    if (o.pain || o.deload) return [3, 4];
    if (profile(S).goal === 'halten') return [2, 3];
    const m = musclesOf(ex), heavy = kindOf(ex) === 'frei' && m.p.length + m.s.length > 1;
    return end && !heavy ? [0, 1] : [1, 2];
  }
  // One to two in reserve means aiming at one; the last set aims just below the limit
  const aimOf = goal => goal[0] || 0.4;
  const kgW = v => E.fmtNum(v, 2) + ' kg';
  const lighter = (ex, kg) => { for (let k = Math.max(1, Math.round(kg * 0.2 / (ex.inc || 1))); k > 0; k--) { const w = E.stepKg(ex, kg, -k); if (w != null) return w; } return kg; };
  // First set: from the same set last time, one more if it left room; after a change of weight by estimate
  function firstSet(S, ex, sg, goal, deload) {
    const last = E.lastEntry(S, ex.id), out = { kg: sg.kg, reps: sg.reps, why: sg.why, dir: sg.state === 'up' || sg.state === 'reps' ? 'up' : 'same' };
    if (!last || ex.type === 'time' || sg.state === 'start') return out;
    const done = last.sets.filter(x => +x.reps > 0), body = E.bodyKg(S), rirOf = x => x.rir == null ? 1 : +x.rir >= 4 ? 5 : +x.rir;
    if (!done.length) return out;
    const top = (E.isAssist(ex) ? Math.min : Math.max)(...done.map(x => +x.kg || 0));
    if (last.pain) return { kg: top > 0 ? lighter(ex, top) : top, reps: ex.repMin, dir: 'down', why: 'Letztes Mal hat es gezwickt. Etwa 20 % leichter, und nur, wenn es sich gut anfühlt.' };
    if (deload) out.kg = top;
    const can = Math.max(...done.map(x => E.repsAt(ex, +x.reps + rirOf(x), +x.kg || 0, out.kg, body)));
    if (deload) return { kg: top, reps: Math.max(1, Math.min(ex.repMax, Math.round(can - aimOf(goal)))), dir: 'same', why: 'Leichte Woche: gleiches Gewicht wie zuletzt, aber früher aufhören.' };
    if (sg.state === 'reps') return out;
    const f = done.find(x => Math.abs((+x.kg || 0) - out.kg) < 0.01);
    if (!f) { out.reps = Math.max(Math.ceil(ex.repMin * 0.6), Math.min(ex.repMax, Math.round(can - aimOf(goal)))); return out; }
    const r = f.rir == null ? null : Math.min(4, +f.rir), was = +f.reps, plus = r == null ? 1 : [0, 1, 1, 2, 3][r];
    out.reps = Math.max(1, Math.min(was + plus, Math.max(ex.repMax, was)));
    const n = out.reps - was;
    out.why = 'Letztes Mal ' + was + (r == null ? '' : r === 0 ? ' bis ans Limit' : ' mit Reserve ' + (r === 4 ? '4 oder mehr' : r)) + '. ' + (n > 0 ? 'Heute ' + (n === 1 ? 'eine' : n) + ' mehr.' : r === 0 && was < ex.repMax ? 'Heute wieder so viele, mit etwas Luft.' : 'Schaffen alle Sätze ' + ex.repMax + ', wird es schwerer.');
    return out;
  }
  function nextReps(S, ex, st, goal, pain) {
    const was = Math.max(1, +st.reps || 0), kg = +st.kg || 0, asked = st.rir != null, r = asked ? Math.min(4, +st.rir) : 2;
    const left = (was + (r === 4 ? 5 : r)) * (1 - Math.min(0.5, dropOf(ex.rest || 90, r) * tired(S))), aim = aimOf(goal), body = E.bodyKg(S);
    const at = w => Math.round(E.repsAt(ex, left, kg, w, body) - aim), rng = ex.repMin + ' bis ' + ex.repMax;
    let reps = Math.max(1, Math.round(left - aim));
    if (r === 0) reps = Math.max(1, Math.min(reps, was - 1)); else if (r === 1) reps = Math.min(reps, was);
    // It pinches: lighter, and not more repetitions than before (after a very short set up to the lower end of the range)
    if (pain) { const w = kg > 0 ? lighter(ex, kg) : kg; return { asked: true, kg: w, reps: Math.max(Math.min(reps, was), Math.min(at(w), ex.repMin)), dir: 'down', why: 'Es zwickt: ' + (kg > 0 ? 'etwa 20 % leichter' : 'weniger Wiederholungen') + ' und früher aufhören. Wird es nicht besser, lass die Übung heute weg.' }; }
    let hit = null, tried = false;
    if (reps >= ex.repMax + 2 || (r === 4 && reps > ex.repMax)) {
      if (kg > 0) for (let k = 1; k <= 8; k++) { const w = E.stepKg(ex, kg, k); if (w == null) break; tried = true; const n = at(w); if (n < ex.repMin) break; hit = { w, n }; if (n <= ex.repMax) break; }
      else { const w = E.stepKg(ex, 0, 1); if (w != null) hit = { w, n: Math.max(ex.repMin, reps - 3) }; }
      if (hit) return { asked, kg: hit.w, reps: hit.n, dir: 'up', why: (asked ? 'Das war zu leicht. ' : '') + (E.isAssist(ex) ? 'Mit weniger Unterstützung' : kg > 0 ? 'Mit mehr Gewicht' : 'Mit ' + kgW(hit.w) + ' Zusatzgewicht') + ' triffst du wieder ' + rng + '.' };
    } else if (reps < ex.repMin - 1 && kg > 0) {
      for (let k = 1; k <= 6; k++) { const w = E.stepKg(ex, kg, -k); if (w == null || (!E.isAssist(ex) && w < kg * 0.6)) break; hit = { w, n: Math.min(at(w), ex.repMax + 3) }; if (hit.n >= ex.repMin) break; }
      // Two below the range is as good as two above it: then the weight stays
      if (hit && hit.n > ex.repMax && hit.n - ex.repMax >= ex.repMin - reps) hit = null;
      if (hit) return { asked, kg: hit.w, reps: hit.n, dir: 'down', why: 'Mit ' + kgW(kg) + ' gehen jetzt nur noch etwa ' + reps + '. ' + (E.isAssist(ex) ? 'Mit mehr Unterstützung' : 'Etwas leichter') + ' bleibst du bei ' + rng + '.' };
    }
    const d = reps - was, w = Math.abs(d) === 1 ? 'eine' : Math.abs(d);
    let why;
    if (r === 0) why = 'Das war das Limit. ' + (d < 0 ? (d === -1 ? 'Eine' : -d) + ' weniger, dann bleibt der Satz sauber.' : 'Noch einmal so viele.');
    else if (r >= 3) why = d > 0 ? 'Da war noch viel drin: ' + w + ' mehr.' : 'Da war noch Luft. Gleich viele bringen dich jetzt näher ans Limit.';
    else why = d > 0 ? 'Da ging noch etwas: ' + w + ' mehr.' : d === 0 ? 'Genau richtig. Noch einmal so viele.' : 'Genau richtig. Die Pause holt nicht alles zurück, deshalb ' + w + ' weniger.';
    if (reps > ex.repMax && tried) why = 'Das war leicht, aber der nächste Gewichtsschritt ist zu groß. Mehr Wiederholungen wirken genauso.';
    else if (reps < ex.repMin) why += ' Unter ' + ex.repMin + ' ist in Ordnung, solange du nah ans Limit gehst.';
    return { asked, kg, reps, dir: 'same', why: asked ? why : '' };
  }
  // Timed holds: seconds done plus seconds that would still have gone, minus what the rest does not bring back
  function nextHold(S, ex, st, end, pain) {
    const was = Math.max(1, +st.reps || 0), asked = st.res != null, r = asked ? +st.res : 10;
    const left = (was + r) * (1 - Math.min(0.5, dropOf(ex.rest || 60, Math.min(4, Math.round(r / 10))) * tired(S))) - (end ? 0 : 3);
    let reps = Math.max(5, Math.round(left / 5) * 5);
    if (r === 0) reps = Math.min(reps, was);
    if (pain) return { asked: true, kg: 0, reps: Math.max(5, Math.min(reps, Math.round(was * 0.7 / 5) * 5)), dir: 'down', why: 'Es zwickt: deutlich kürzer halten. Wird es nicht besser, lass die Übung heute weg.' };
    const cap = Math.max(ex.repMax, was);
    if (reps > cap || (reps === cap && r >= 20 && was >= ex.repMax)) return { asked, kg: 0, reps: cap, dir: 'same', why: 'Länger bringt hier wenig. Spann Bauch und Po fester an, dann wird es schwerer.' };
    const d = reps - was;
    return { asked, kg: 0, reps, dir: 'same', why: !asked ? '' : r === 0 ? (d < 0 ? 'Das war das Limit. ' + -d + ' s kürzer, dann hältst du die Spannung.' : 'Das war das Limit. Halte noch einmal so lange, wenn die Spannung bleibt.') : d > 0 ? 'Da ging noch mehr: ' + d + ' s länger.' : d === 0 ? 'Genau richtig. Noch einmal so lange.' : 'Etwas kürzer, die Pause holt nicht alles zurück.' };
  }
  const GOAL_TXT = { 0: 'Letzter Satz: geh bis ans Limit, höchstens eine bleibt übrig.', 1: 'Hör auf, wenn noch 1 bis 2 sauber gehen.', 2: 'Hör auf, wenn noch 2 bis 3 sauber gehen.', 3: 'Hör auf, wenn noch 3 bis 4 sauber gehen.' };
  // The next open set of an exercise in the running session: weight, repetitions, why, and how close to the limit
  function nextSet(S, a, ei) {
    const e = a && a.entries[ei], ex = e && S.training.exercises[e.ex]; if (!ex) return null;
    const li = e.sets.map(x => !!x.done).lastIndexOf(true);
    let i = e.sets.findIndex((x, k) => k > li && !x.done); if (i < 0) i = e.sets.findIndex(x => !x.done);
    if (i < 0) return null;
    const time = ex.type === 'time', end = i === e.sets.length - 1, goal = goalRir(S, ex, end, { deload: a.deload, pain: e.pain });
    const v = li < 0 ? Object.assign({ asked: true, first: true }, firstSet(S, ex, e.sugg || E.suggestion(S, ex), goal, a.deload))
      : time ? nextHold(S, ex, e.sets[li], end, e.pain) : nextReps(S, ex, e.sets[li], goal, e.pain);
    // A weight typed in by hand counts: the repetitions follow it
    const own = !time && e.sets[i].own ? +e.sets[i].kg : 0;
    if (own > 0 && v.kg > 0 && Math.abs(own - v.kg) > 0.01) Object.assign(v, { reps: Math.max(1, Math.min(40, Math.round(E.repsAt(ex, v.reps + aimOf(goal), v.kg, own, E.bodyKg(S)) - aimOf(goal)))), kg: own, dir: 'same', why: 'Für deine ' + kgW(own) + ' umgerechnet.' });
    return Object.assign({ i, goal, time, tip: time ? 'Hör auf, bevor die Haltung leidet.' : GOAL_TXT[goal[0]] }, v);
  }
  // Writes the suggested weight into the open sets; a weight typed in by hand (own) stays
  function carryOn(S, a, ei) {
    const n = nextSet(S, a, ei); if (!n) return null;
    if (!n.time) a.entries[ei].sets.forEach((x, k) => { if (!x.done && !x.own && k >= n.i) x.kg = n.kg; });
    return n;
  }

  // ---------- One light set first (2.33) ----------
  // The first exercise for the legs and the first for the upper body get a light set with about half the weight: getting the same
  // movement ready is what counts before lifting (Iversen 2021). It is no set of its own. Null when none is needed: small
  // exercises, holds, body weight, or once the area has done a set.
  const LOWER = ['quad', 'beinrueck', 'gesaess', 'adduktor', 'waden'], UPPER = ['brust', 'ruecken', 'hschulter', 'schulter', 'bizeps', 'trizeps'];
  const areaOf = ex => { const m = musclesOf(ex).p[0]; return LOWER.includes(m) ? 'unten' : UPPER.includes(m) ? 'oben' : ''; };
  function warmSet(S, a, ei) {
    const e = a && a.entries[ei], ex = e && S.training.exercises[e.ex], area = areaOf(ex);
    if (!area || e.skip || ex.type === 'time' || E.isAssist(ex) || !(ex.inc > 0) || ex.repMin > 10) return null;
    const same = a.entries.filter(x => !x.skip && areaOf(S.training.exercises[x.ex]) === area);
    if (same[0] !== e || same.some(x => x.sets.some(y => y.done))) return null;
    const n = nextSet(S, a, ei), kg = n ? +n.kg || 0 : 0, half = Math.round(kg * 0.5 / ex.inc) * ex.inc;
    return half >= ex.inc && half <= kg * 0.75 ? { kg: half, reps: 8 } : null;
  }

  // ---------- Recovery per muscle (2.23, K71) ----------
  // Estimate from the sets of the last 7 days: a set counts fully for the main muscles and half for the helpers.
  // Each session leaves fatigue that fades linearly; more sets take longer (36 h plus 8 h per set, at most 96 h).
  // Still at least 2 sets' worth: heavily loaded; at least 0.75: recovering; below: fresh.
  const REC = { base: 36, per: 8, max: 96, heavy: 2, part: 0.75, days: 7 };
  const recHours = s => Math.min(REC.max, REC.base + REC.per * s);
  function sessionTime(S, s, now) {
    if (s.end) return s.end;
    const P = profile(S), h = { morgens: 8, mittags: 13, abends: 19 }[P.trainTime] || 18;
    const [y, m, d] = String(s.date).split('-').map(Number);
    const t = new Date(y, m - 1, d, h).getTime();
    return now != null ? Math.min(t, now) : t;
  }
  function recLoad(ev, T) { let n = 0; for (const x of ev) if (x.t <= T) n += x.s * Math.max(0, 1 - (T - x.t) / 3600e3 / recHours(x.s)); return n; }
  const recState = n => n >= REC.heavy ? 'stark' : n >= REC.part ? 'erholt' : 'frisch';
  function recovery(S, now) {
    now = now == null ? Date.now() : now;
    const lib = S.training.exercises, ev = {}, last = {}, week = {};
    MUSCLES.forEach(([k]) => { ev[k] = []; week[k] = 0; });
    for (const s of S.training.sessions) {
      const t = sessionTime(S, s, now); if (t > now) continue;
      const per = {};
      for (const e of s.entries) {
        const n = e.sets.filter(x => x.done !== false && +x.reps > 0).length; if (!n) continue;
        const m = musclesOf(lib[e.ex]);
        m.p.forEach(k => { per[k] = (per[k] || 0) + n; });
        m.s.forEach(k => { per[k] = (per[k] || 0) + n / 2; });
      }
      for (const k of Object.keys(per)) {
        if (!ev[k]) continue;
        if (!last[k] || t > last[k]) last[k] = t;
        if (now - t <= REC.days * 864e5) { ev[k].push({ t, s: per[k] }); week[k] += per[k]; }
      }
    }
    const muscles = MUSCLES.map(([k, l]) => {
      const load = recLoad(ev[k], now), state = recState(load);
      let freshAt = null, heavyUntil = null;
      if (state !== 'frisch') for (let h = 1; h <= REC.max + 1; h++) { const n = recLoad(ev[k], now + h * 3600e3); if (heavyUntil == null && n < REC.heavy) heavyUntil = now + h * 3600e3; if (n < REC.part) { freshAt = now + h * 3600e3; break; } }
      return { k, l, load: Math.round(load * 10) / 10, state, sets: Math.round(week[k] * 10) / 10, last: last[k] || null, freshAt, heavyUntil: state === 'stark' ? heavyUntil : null };
    });
    return { now, muscles, by: Object.fromEntries(muscles.map(m => [m.k, m])), trained: muscles.some(m => m.sets > 0) };
  }
  // ---------- The next training at home (2.36) ----------
  // Four kinds take turns: first the ones whose muscles are not loaded any more, among them the one done longest ago (never done counts
  // as longest), on a tie posture first (60 to 40). As long as the last one. The kind stands in the name of the session.
  const HOME_ORDER = ['haltung', 'ganz', 'ober', 'unter'], HOME_MIN = [20, 30, 45];
  const HealthRef = () => root.Health || (typeof require !== 'undefined' ? require('./health.js') : null);
  function homeKind(s) {
    const F = HealthRef().HOME_FOCUS, m = /^Heimtraining, (.+) (\d+) Min/.exec(s.name || ''); if (!m) return null;
    const f = Object.keys(F).find(k => F[k] === m[1]); return f ? { focus: f, min: HOME_MIN.includes(+m[2]) ? +m[2] : 30 } : null;
  }
  function homeNext(S, now) {
    now = now == null ? Date.now() : now;
    const HE = HealthRef(), rec = recovery(S, now), last = {}; let min = 30, at = 0;
    for (const s of S.training.sessions) {
      const h = s.plan === 'home' && !s.imported ? homeKind(s) : null; if (!h) continue;
      const t = sessionTime(S, s, now); if (t > now) continue;
      last[h.focus] = Math.max(last[h.focus] || 0, t); if (t >= at) { at = t; min = h.min; }
    }
    const heavy = f => { const L = HE.homePlan(f, min).filter(p => S.training.exercises[p.ex]); return L.length ? L.filter(p => planHeavy(S, [p], rec).length).length / L.length : 0; };
    const O = HOME_ORDER.map((focus, i) => ({ focus, i, heavy: heavy(focus), last: last[focus] || 0 })).sort((a, b) => a.heavy - b.heavy || a.last - b.last || a.i - b.i);
    return { focus: O[0].focus, min };
  }
  // Main muscles of a plan that are still heavily loaded
  function planHeavy(S, items, rec) {
    const lib = S.training.exercises, out = [];
    for (const it of items) for (const k of musclesOf(lib[it.ex] || CAT_BY_KEY[String(it.ex).replace(/^g_/, '')] || null).p) if (rec.by[k] && rec.by[k].state === 'stark' && !out.includes(k)) out.push(k);
    return out;
  }
  function stats(s, lib) {
    let sets = 0, reps = 0, vol = 0;
    for (const e of s.entries) for (const st of e.sets) if (st.done !== false) { sets++; const ex = lib[e.ex]; if (!ex || ex.type !== 'time') { reps += +st.reps || 0; vol += (+st.kg || 0) * (+st.reps || 0); } }
    return { secs: secsOf(s), sets, reps, vol: Math.round(vol) };
  }
  // Summary after a session: what was done, records, comparison with the last session of this plan and the
  // average of the last four, the week against the goal, and what comes next time
  function summary(S, sessId) {
    const lib = S.training.exercises, list = realSessions(S), k = list.findIndex(x => x.id === sessId);
    if (k < 0) return null;
    const s = list[k], before = list.slice(0, k), same = s.plan === 'frei' ? [] : before.filter(x => x.plan === s.plan);
    const cur = stats(s, lib), prevS = same[same.length - 1] || null;
    const lastN = same.slice(-4), avg = lastN.length ? ['secs', 'sets', 'reps', 'vol'].reduce((o, f) => { o[f] = Math.round(lastN.reduce((n, x) => n + stats(x, lib)[f], 0) / lastN.length); return o; }, { n: lastN.length }) : null;
    const prs = [], better = [];
    for (const e of s.entries) {
      const ex = lib[e.ex]; if (!ex) continue;
      const sets = e.sets.filter(x => x.done !== false && +x.reps > 0); if (!sets.length) continue;
      const time = ex.type === 'time', top = topSet(sets);
      const old = []; for (const b of before) { const be = b.entries.find(x => x.ex === e.ex); if (be) old.push(be); }
      for (const b of S.training.sessions) if (b.imported && b.date <= s.date) { const be = b.entries.find(x => x.ex === e.ex); if (be) old.push(be); }
      if (!old.length) continue;
      const oldSets = [].concat(...old.map(x => x.sets.filter(y => y.done !== false && +y.reps > 0)));
      if (E.isAssist(ex)) { /* less help is better here, so weight says nothing */ }
      else if (time) {
        const bestOld = Math.max(0, ...oldSets.map(y => +y.reps)), now = Math.max(...sets.map(y => +y.reps));
        if (now > bestOld) prs.push({ ex: e.ex, name: ex.name, time: true, reps: now, prev: bestOld });
      } else {
        const bestOld = Math.max(0, ...oldSets.map(y => E.e1rm(+y.kg || 0, +y.reps))), now = Math.max(...sets.map(y => E.e1rm(+y.kg || 0, +y.reps)));
        if (now > bestOld + 0.01) prs.push({ ex: e.ex, name: ex.name, kg: +top.kg, reps: +top.reps });
      }
      if (E.isAssist(ex)) continue;
      const lastE = old.length ? (() => { for (let i = before.length - 1; i >= 0; i--) { const be = before[i].entries.find(x => x.ex === e.ex && x.sets.some(y => y.done !== false)); if (be) return be; } return null; })() : null;
      const lt = lastE && topSet(lastE.sets);
      if (lt && !time && (+top.kg > +lt.kg || (+top.kg === +lt.kg && +top.reps > +lt.reps))) better.push({ ex: e.ex, name: ex.name, kg: +top.kg, reps: +top.reps, pkg: +lt.kg, preps: +lt.reps });
    }
    const ws = E.weekStart(s.date), we = E.addDays(ws, 6);
    const week = { n: list.filter(x => x.date >= ws && x.date <= we).length, goal: ((S.settings || {}).goals || {}).gym || 0 };
    const goals = [];
    for (const e of s.entries) {
      const ex = lib[e.ex]; if (!ex) continue;
      const sg = E.suggestion(S, ex);
      if (sg && (sg.state === 'up' || sg.state === 'reps')) goals.push({ ex: e.ex, name: ex.name, kg: sg.kg, reps: sg.reps, time: ex.type === 'time' });
    }
    const nextPlan = S.training.plans.find(p => p.id === E.nextPlan(S));
    // Tried today and in no plan yet (2.30)
    const known = inPlans(S), tried = s.plan === 'home' ? [] : s.entries.map(e => e.ex).filter((id, i, L) => lib[id] && !known.has(id) && !String(id).startsWith('h_') && L.indexOf(id) === i);
    return { id: s.id, tried, name: s.name, plan: s.plan, date: s.date, cur, prev: prevS ? Object.assign(stats(prevS, lib), { date: prevS.date }) : null, avg,
      prs, better, week, goals: goals.slice(0, 4), skipped: (s.skipped || []).map(id => (lib[id] || { name: id }).name), next: nextPlan ? { id: nextPlan.id, name: nextPlan.name } : null, first: !same.length && s.plan !== 'frei' };
  }

  // ---------- Muscles before a session (2.20) ----------
  // Pure: the plan's items for today. off = muscles to leave out (exercises whose main muscle it is drop away),
  // focus = muscles for more work (up to two exercises with that main muscle get a set more, otherwise a fitting
  // exercise from library or catalog is added at the end). Leaving out wins over more. The plan itself stays as it is.
  function tune(S, items, opts) {
    opts = opts || {};
    const off = new Set(opts.off || []), focus = (opts.focus || []).filter(k => !off.has(k));
    const today = opts.today || E.today(), lib = S.training.exercises;
    const exOf = id => lib[id] || (isCatId(id) ? CAT_BY_KEY[id.slice(2)] : null);
    const mainOf = id => musclesOf(exOf(id)).p[0];
    const dropped = [], added = [], boosted = [];
    let out = items.filter(it => { const keep = !off.has(mainOf(it.ex)); if (!keep) dropped.push(it.ex); return keep; }).map(it => Object.assign({}, it));
    // A superset partner left alone becomes a normal exercise
    const ssN = {}; out.forEach(it => { if (it.ss) ssN[it.ss] = (ssN[it.ss] || 0) + 1; });
    out.forEach(it => { if (it.ss && ssN[it.ss] < 2) delete it.ss; });
    const lastUse = {};
    for (const s of S.training.sessions || []) for (const e of s.entries || []) if (!lastUse[e.ex] || lastUse[e.ex] < s.date) lastUse[e.ex] = s.date;
    const declined = new Set([].concat(...Object.values(((S.coach || {}).declinedAlt) || {})));
    for (const k of focus) {
      const mine = out.filter(it => mainOf(it.ex) === k).slice(0, 2);
      if (mine.length) { mine.forEach(it => { it.extra = 1; boosted.push(it.ex); }); continue; }
      const have = new Set(out.map(it => it.ex));
      const cand = entries(S, {}).filter(c => !have.has(c.id) && !String(c.id).startsWith('h_') && c.muscles.p.includes(k) && !c.muscles.p.some(m => off.has(m)))
        .map(c => {
          let sc = 0;
          if (c.lib) sc += 3;
          if (c.muscles.p[0] === k) sc += 2;
          if (c.muscles.p.length === 1) sc += 1;
          if (lastUse[c.id] && E.diffDays(lastUse[c.id], today) <= 84) sc += 1;
          if (declined.has(c.id)) sc -= 10;
          return { c, sc };
        })
        .sort((a, b) => b.sc - a.sc || (a.c.name < b.c.name ? -1 : 1));
      if (cand.length) { out.push({ ex: cand[0].c.id, added: true }); added.push(cand[0].c.id); }
    }
    return { items: out, dropped, added, boosted };
  }

  // ---------- Time you have (2.30) ----------
  // Estimate per exercise: change and set up the machine, the repetitions (about 3.5 s each) and the rests. pace()
  // corrects it with the real length of the last sessions.
  const TIME = { warm: 300, change: 90, rep: 3.5, side: 8, pair: 20 };
  const exOf = (S, id) => S.training.exercises[id] || (isCatId(id) ? CAT_BY_KEY[id.slice(2)] : null);
  const setsOf = (S, it) => { const x = exOf(S, it.ex); return it.sets || (x ? x.sets : 3); };
  const workSecs = ex => { const m = (ex.repMin + ex.repMax) / 2, w = ex.type === 'time' ? m : m * TIME.rep; return ex.perSide ? 2 * w + TIME.side : w; };
  const itemSecs = (ex, n) => n > 0 ? TIME.change + n * workSecs(ex) + (n - 1) * (ex.rest || 90) : 0;
  function planSecs(S, items, opts) {
    let t = TIME.warm;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], ex = exOf(S, it.ex), nx = items[i + 1]; if (!ex) continue;
      const n = setsOf(S, it) + (it.extra || 0);
      if (it.ss && nx && nx.ss === it.ss && exOf(S, nx.ex)) { // superset: both in turn, the rest after the pair
        const e2 = exOf(S, nx.ex), n2 = setsOf(S, nx) + (nx.extra || 0), m = Math.max(n, n2);
        t += 1.3 * TIME.change + n * workSecs(ex) + n2 * workSecs(e2) + Math.min(n, n2) * TIME.pair + (m - 1) * Math.max(ex.rest || 90, e2.rest || 90); i++;
      } else t += itemSecs(ex, n);
    }
    return t * (opts && opts.pace || 1);
  }
  // Real length against the estimate: the middle of the last six sessions, held between 0.8 and 1.4
  function pace(S) {
    const r = realSessions(S).filter(x => x.plan !== 'home' && secsOf(x) >= 900).slice(-6).map(x => {
      const est = x.entries.reduce((t, e) => { const ex = exOf(S, e.ex); return ex ? t + itemSecs(ex, e.sets.filter(y => y.done !== false).length) : t; }, TIME.warm);
      return est > 900 ? secsOf(x) / est : null;
    }).filter(Boolean).sort((a, b) => a - b);
    return r.length < 2 ? 1 : Math.max(0.8, Math.min(1.4, r[Math.floor((r.length - 1) / 2)]));
  }
  // What an hour is worth: the muscles that carry the posture and the big ones before the small ones
  const WORTH = { ruecken: 1.6, hschulter: 1.2, gesaess: 1.4, rumpf: 1, ruecken_u: 0.8, brust: 1.3, quad: 1.4, beinrueck: 1.2, schulter: 1, bizeps: 0.6, trizeps: 0.6, waden: 0.4, adduktor: 0.15 };
  // What a set costs that is missing on one side (2.31): below 60 % posture or above 70 %, where growth comes too short
  const TILT = 0.8;
  // Fits a plan into the time there is. Growth per muscle rises with the root of the sets (every further set gives a
  // little less), so taking away starts where it costs least per minute saved; two sets are the least an exercise
  // gets. With time left over it goes the other way: first one set more each, then a second, up to five per exercise
  // and at most eight per muscle and day. Both ways keep posture and growth in balance (FOCUS): sets beyond the plan
  // and optional exercises only come (back) as long as posture stays at 55 % or more. A plan that fits stays whole.
  function fit(S, items, minutes, opts) {
    opts = opts || {};
    const k = opts.pace || pace(S), limit = minutes * 60 + 29, cut = opts.deload ? 1 : 0;
    const base = {};
    E.rotation(S).filter(p => p.id !== opts.plan).forEach(p => p.items.forEach(it => { const x = exOf(S, it.ex); if (x && !it.optional) addSets(base, x, setsOf(S, it)); }));
    let cur = items.filter(it => exOf(S, it.ex)).map((it, i) => { const n = Math.max(1, setsOf(S, it) + (it.extra || 0) - cut); return { it, i, n, n0: n }; });
    const all = cur.slice(), time = L => planSecs(S, L.map(x => Object.assign({}, x.it, { sets: x.n, extra: 0 })), { pace: k });
    const parts = L => split(S, L.map(x => [x.it.ex, x.n]));
    const value = L => {
      const acc = {}, half = {}, p = parts(L), sum = p.h + p.a;
      L.forEach(x => addSets(x.it.optional ? half : acc, exOf(S, x.it.ex), x.n));
      let v = -TILT * Math.max(0, FOCUS.goal * sum - p.h, p.h - FOCUS.high * sum);
      for (const [m] of MUSCLES) { const s = (acc[m] || 0) + (half[m] || 0) * 0.3; if (s) v += (WORTH[m] || 1) * (Math.sqrt((base[m] || 0) * 0.5 + s) - Math.sqrt((base[m] || 0) * 0.5)); }
      return v;
    };
    // Value per second; a step that loses value while it takes time gets worse the longer it takes, and the other way round
    const rate = (v, t) => v > 0 ? v / Math.max(1, t) : v * Math.max(1, t);
    const swap = (L, x, n) => n > 0 ? L.map(y => y === x ? Object.assign({}, x, { n }) : y) : L.filter(y => y !== x);
    const full = time(cur);
    while (time(cur) > limit && cur.length > 1) {
      const v0 = value(cur), t0 = time(cur), spare = cur.some(x => x.it.optional); let best = null;
      for (const x of cur) for (const n of x.n > 2 ? [x.n - 1, 0] : [0]) {
        if (!n && spare && !x.it.optional) continue; // optional exercises go before any other
        const L = swap(cur, x, n), c = rate(v0 - value(L), t0 - time(L));
        if (!best || c < best.c) best = { L, c };
      }
      cur = best.L;
    }
    // Room again: sets back, exercises back, then more than planned (only once everything but the optional is back)
    const load = L => { const a = {}; L.forEach(x => addSets(a, exOf(S, x.it.ex), x.n)); return a; };
    const whole = () => all.every(x => x.it.optional || cur.some(y => y.i === x.i && y.n >= x.n0));
    for (let plus = 0; plus <= 2 && (!plus || whole());) {
      const v0 = value(cur), t0 = time(cur), was = parts(cur).share; let best = null;
      const holds = L => { const s = parts(L).share; return (s >= FOCUS.low || s >= was) && (s <= FOCUS.high || s <= was); };
      const tryL = (L, planned) => { const t = time(L); if (t > limit || !(planned || holds(L))) return; const c = rate(value(L) - v0, t - t0); if (!best || c > best.c) best = { L, c }; };
      for (const x of cur) if (x.n < x.n0 || (x.n < 5 && x.n < x.n0 + plus)) { const L = swap(cur, x, x.n + 1), a = load(L), planned = x.n < x.n0 && !x.it.optional; if (x.n < x.n0 || musclesOf(exOf(S, x.it.ex)).p.every(m => a[m] <= 8)) tryL(L, planned); }
      const out = all.filter(x => !cur.some(y => y.i === x.i)), must = out.some(x => !x.it.optional);
      for (const x of out) if (!must || !x.it.optional) tryL([...cur, Object.assign({}, x, { n: Math.min(2, x.n0) })].sort((a, b) => a.i - b.i), !x.it.optional);
      if (best) cur = best.L; else plus++;
    }
    // A superset partner left alone becomes a normal exercise
    const ssN = {}; cur.forEach(x => { if (x.it.ss) ssN[x.it.ss] = (ssN[x.it.ss] || 0) + 1; });
    const out = cur.map(x => { const o = Object.assign({}, x.it, { sets: x.n + cut }); delete o.extra; if (o.ss && ssN[o.ss] < 2) delete o.ss; return o; });
    return { items: out, secs: time(cur), full, minutes, dropped: all.filter(x => !cur.some(y => y.i === x.i)).map(x => x.it.ex), fewer: cur.filter(x => x.n < x.n0).map(x => x.it.ex), more: cur.filter(x => x.n > x.n0).map(x => x.it.ex) };
  }
  // Still to do in the running session, in seconds
  function restSecs(S, a, k) {
    let t = 0;
    for (const e of a.entries) {
      const ex = exOf(S, e.ex), n = e.sets.filter(x => !x.done).length; if (!ex || e.skip || !n) continue;
      t += n === e.sets.length ? itemSecs(ex, n) : n * (workSecs(ex) + (ex.rest || 90));
    }
    return t * (k || 1);
  }

  // ---------- Trainer tips ----------
  const SMALL = ['schulter', 'hschulter', 'bizeps', 'trizeps', 'waden'];
  const CARRIES = {
    ruecken: 'Der obere Rücken zieht die Schultern nach hinten', hschulter: 'Die hintere Schulter hält die Schultern hinten', gesaess: 'Das Gesäß stützt Becken und Hüfte',
    rumpf: 'Der Rumpf hält den Oberkörper stabil', ruecken_u: 'Der untere Rücken richtet den Oberkörper auf'
  };
  // Where a new exercise for a muscle goes: into the plan that does not train it yet (twice a week beats once), then
  // into the shorter one
  function placeFor(S, k) {
    const has = p => p.items.some(it => !it.optional && musclesOf(exOf(S, it.ex)).p.includes(k)) ? 1 : 0, secs = p => planSecs(S, p.items.map(it => Object.assign({}, it, { ss: null })));
    return E.rotation(S).slice().sort((a, b) => has(a) - has(b) || secs(a) - secs(b))[0] || null;
  }
  // The smallest step that helps a muscle: one set more in a plan where that is enough, otherwise another exercise
  function fill(S, m, noMore) {
    const plans = E.rotation(S), per = Math.max(1, ((S.settings || {}).goals || {}).gym || 2) / Math.max(1, plans.length), used = inPlans(S);
    const mine = plans.flatMap(p => p.items.map((it, i) => ({ plan: p.id, i, ex: it.ex, n: setsOf(S, it), opt: it.optional }))).filter(x => { const ex = S.training.exercises[x.ex]; return ex && !x.opt && x.n < 4 && musclesOf(ex).p.includes(m.k); }).sort((a, b) => a.n - b.n);
    if (!noMore && mine.length && m.planned + per >= VOL.low) return { more: mine[0] };
    const want = POSTURE.includes(m.k) ? 'haltung' : 'aufbau', no = new Set([].concat(...Object.values(((S.coach || {}).declinedAlt) || {})));
    const rank = c => (c.focus === want ? 0 : 4) + (no.has(c.id) ? 8 : 0) + (c.muscles.p[0] === m.k ? 0 : 2) + (c.muscles.p.length - 1) + (c.lib ? 0 : 0.5);
    const c = entries(S).filter(x => x.muscles.p.includes(m.k) && !used.has(x.id)).sort((a, b) => rank(a) - rank(b))[0];
    const to = c && placeFor(S, m.k);
    return to ? { alt: c.id, plan: to.id } : {};
  }
  // The plan is long enough already: the new exercise takes the place of the one from the other side that is missed least
  const tooLong = (S, p, more) => (planSecs(S, p.items.map(it => Object.assign({}, it, { ss: null }))) + (more || 0)) * pace(S) / 60 > (+profile(S).minutes || 60) + 8;
  function makeRoom(S, f, side) {
    const p = f.alt && planOf(S, f.plan); if (!p || !tooLong(S, p, itemSecs(exOf(S, f.alt), exOf(S, f.alt).sets))) return f;
    const week = {}; E.rotation(S).forEach(q => q.items.forEach(it => { const x = exOf(S, it.ex); if (x && !it.optional) addSets(week, x, setsOf(S, it)); }));
    const loss = it => { const n = setsOf(S, it); return musclesOf(exOf(S, it.ex)).p.reduce((v, m) => v + (WORTH[m] || 1) * (Math.sqrt(week[m] || 0) - Math.sqrt(Math.max(0, (week[m] || 0) - n))), 0) * (it.optional ? 0.3 : 1); };
    const out = p.items.map((it, i) => ({ i, it })).filter(x => exOf(S, x.it.ex) && focusOf(exOf(S, x.it.ex)) === side).sort((a, b) => loss(a.it) - loss(b.it))[0];
    return out ? Object.assign({}, f, { out: { i: out.i, ex: out.it.ex } }) : f;
  }
  function fillText(S, f, enough) {
    if (f.more) return ' Vorschlag: ' + S.training.exercises[f.more.ex].name + ', ein Satz mehr.' + (enough ? ' Das reicht schon.' : '');
    if (!f.alt) return ' Ein zusätzlicher Satz bei einer passenden Übung hilft schon.';
    const x = exOf(S, f.alt);
    if (f.out) return ' Der Plan ist schon lang, deshalb ein Tausch: ' + x.name + ' statt ' + exOf(S, f.out.ex).name + ' in ' + planOf(S, f.plan).name + '.';
    return ' Vorschlag: ' + x.name + ' zu ' + planOf(S, f.plan).name + ' dazunehmen, etwa ' + Math.max(1, Math.round(itemSecs(x, x.sets) * pace(S) / 60)) + ' Minuten mehr.';
  }
  // Takes over a suggestion on focus, volume or a tight zone and returns how to take it back. An exercise that moves in for an
  // optional one counts for the week, so it is no longer optional.
  function applyFill(S, tp) {
    const p = planOf(S, tp.more ? tp.more.plan : tp.plan); if (!p || !(tp.more || tp.alt || tp.fix)) return null;
    const items = p.items.map(it => Object.assign({}, it)), id = tp.more ? tp.more.ex : null, sets = id ? S.training.exercises[id].sets : 0;
    let done;
    if (tp.fix) { const it = p.items.find(x => x.ex === tp.fix.ex && x.optional); if (it) { delete it.optional; done = true; } }
    else if (tp.more) { const i = p.items.findIndex(it => it.ex === id); done = i >= 0 && planSets(S, p.id, i, setsOf(S, p.items[i]) + 1); }
    else if (tp.out) { const i = p.items.findIndex(it => it.ex === tp.out.ex); done = i >= 0 && !!planReplace(S, p.id, i, tp.alt); if (done) delete p.items[i].optional; }
    else done = planAdd(S, p.id, tp.alt);
    return done ? () => { p.items = items; if (id) S.training.exercises[id].sets = sets; } : null;
  }
  // ---------- Strength for a tight zone (2.33) ----------
  // Z from the mobility check (tight in mob.js): { k, l, sets, how, date }. Lifting through the full range makes about as mobile as
  // stretching and costs no extra evening (Alizadeh 2023), so the plan comes first: an optional exercise that already does it, then a swap for the
  // same muscles, then one set more, then a new exercise. A swap never loses a posture muscle or the length of another zone,
  // and posture keeps its 55 %.
  function longFill(S, Z, today) {
    const plans = E.rotation(S), used = inPlans(S), no = new Set([].concat(...Object.values(((S.coach || {}).declinedAlt) || {})));
    const long = it => longOf(exOf(S, it.ex)).includes(Z.k), was = balance(S, today).plan.share;
    // Tried on a copy: posture keeps its share, and no posture muscle falls out of the plan or below its six sets because of it
    const post = T => { const v = volume(T, today); return POSTURE.map(k => (v.find(m => m.k === k) || {}).planned || 0); }, had = post(S);
    const ok = f => {
      const T = planCopy(S); applyFill(T, f); const v = balance(T, today).plan.share; if (v != null && was != null && v < Math.min(FOCUS.low, was) - 0.001) return null;
      return post(T).every((n, i) => (!had[i] || n > 0) && (had[i] < VOL.low || n >= VOL.low)) ? f : null;
    };
    const open = plans.filter(p => !p.items.some(it => !it.optional && long(it)));
    for (const p of open) { const it = p.items.find(x => x.optional && long(x) && kindOf(exOf(S, x.ex)) !== 'koerper'); if (it && ok({ fix: { ex: it.ex }, plan: p.id })) return { fix: { ex: it.ex }, plan: p.id }; }
    const cand = entries(S).filter(c => !used.has(c.id) && !no.has(c.id) && c.kind !== 'koerper' && longOf(exOf(S, c.id)).includes(Z.k));
    // Shrugs take the neck through its length, but they do not replace rowing
    const swaps = Z.k === 'nacken' ? [] : open.flatMap(p => p.items.flatMap((it, i) => {
      const o = exOf(S, it.ex), m = musclesOf(o), carries = m.p.filter(k => POSTURE.includes(k));
      return cand.filter(c => c.muscles.p[0] === m.p[0] && carries.every(k => c.muscles.p.includes(k) || c.muscles.s.includes(k)) && longOf(o).every(z => longOf(exOf(S, c.id)).includes(z)) && !(focusOf(o) === 'haltung' && c.focus === 'aufbau') && ok({ alt: c.id, plan: p.id, out: { ex: it.ex } }))
        .map(c => ({ c, p, i, it, sc: m.s.filter(k => c.muscles.s.includes(k) || c.muscles.p.includes(k)).length * 2 + (c.lib ? 1 : 0) + (c.kind === kindOf(o) ? 1 : 0) - (it.optional ? 2 : 0) }));
    })).sort((a, b) => b.sc - a.sc || (a.c.name < b.c.name ? -1 : 1));
    if (swaps.length) { const w = swaps[0]; return { alt: w.c.id, plan: w.p.id, out: { i: w.i, ex: w.it.ex }, same: true }; }
    const mine = plans.flatMap(p => p.items.map((it, i) => ({ plan: p.id, i, ex: it.ex, n: setsOf(S, it), opt: it.optional, it }))).filter(x => !x.opt && x.n < 4 && long(x.it) && S.training.exercises[x.ex]).sort((a, b) => a.n - b.n)
      .map(x => ({ more: { plan: x.plan, i: x.i, ex: x.ex, n: x.n } })).find(ok) || {};
    if (!open.length || !cand.length) return mine;
    const p = open.slice().sort((a, b) => planSecs(S, a.items) - planSecs(S, b.items))[0], rank = c => ({ haltung: 0, beides: 1, aufbau: 3 }[c.focus] || 0) + (c.lib ? 0 : 0.5) + (c.kind === 'maschine' ? 0 : 0.2);
    const c = cand.filter(x => ok({ alt: x.id, plan: p.id })).sort((a, b) => rank(a) - rank(b) || (a.name < b.name ? -1 : 1))[0];
    return c ? makeRoom(S, { alt: c.id, plan: p.id }, 'aufbau') : mine;
  }
  function longTips(S, today, tight, fresh) {
    for (const Z of tight || []) {
      if (!fresh('long:' + Z.k)) continue;
      const f = longFill(S, Z, today); if (!(f.alt || f.more || f.fix)) continue;
      const nm = id => exOf(S, id).name, say = f.fix ? nm(f.fix.ex) + ' in ' + planOf(S, f.plan).name + ' fest einplanen statt optional.' : f.same ? nm(f.alt) + ' statt ' + nm(f.out.ex) + ' in ' + planOf(S, f.plan).name + '. Dieselben Muskeln, kaum mehr Zeit.' : '';
      return [Object.assign({ id: 'long:' + Z.k, kind: 'long', zone: Z.k, title: 'Beweglicher mit Gewichten: ' + Z.l, text: 'Beim Beweglichkeits-Check am ' + E.fmtShort(Z.date) + ' ' + Z.how + '. ' + (Z.sets ? 'Nur ' + fmt(Z.sets) + (Z.sets === 1 ? ' Kraftsatz' : ' Kraftsätze') + ' pro Woche ' + (Z.sets === 1 ? 'führt' : 'führen') + ' die Stelle in die volle Länge, ab 6 reicht es. ' : 'Keine deiner Kraftübungen führt die Stelle in die volle Länge. ') + 'Das macht ähnlich beweglich wie Dehnen und spart dir Zeit.' + (say ? ' Vorschlag: ' + say : fillText(S, f)) }, f)];
    }
    return [];
  }
  // At most two: first posture against growth as a whole, then muscles with little work, one for posture before one for growth
  function focusTips(S, today, fresh) {
    const out = [], share = balance(S, today).plan.share, short = focusState(share), pc = v => Math.round(v * 100) + ' %';
    if (share == null) return out; // nothing planned yet
    const vol = volume(S, today), of = L => L.map(k => vol.find(m => m.k === k) || { k, l: MUSCLE_NAME[k], planned: 0 }).sort((a, b) => a.planned - b.planned);
    const post = of(POSTURE), grow = of(GROWTH), taken = new Set();
    if ((short === 'haltung' || short === 'aufbau') && fresh('focus:' + short)) {
      const h = short === 'haltung', m = (h ? post : grow)[0]; let f = fill(S, m); taken.add(m.k);
      if (f.more && tooLong(S, planOf(S, f.more.plan))) f = fill(S, m, true);
      f = makeRoom(S, f, h ? 'aufbau' : 'haltung');
      out.push(Object.assign({ id: 'focus:' + short, kind: 'focus', muscle: m.k, title: h ? 'Mehr Haltung im Plan' : 'Mehr Muskelaufbau im Plan', text: 'Von deinen geplanten Sätzen gehen ' + pc(h ? share : 1 - share) + (h ? ' in die Haltung, Ziel sind 60 %.' : ' in den Aufbau, Ziel sind 40 %.') + ' Am wenigsten bekommt: ' + m.l + '.' + fillText(S, f) }, f));
    }
    const low = L => L.filter(m => m.planned < VOL.low && !taken.has(m.k) && fresh('vol:' + m.k)), a = low(post), b = low(grow);
    for (const m of [a[0], b[0], a[1], b[1]].filter(Boolean).slice(0, 2 - out.length)) {
      const f = fill(S, m), has = m.planned ? 'Geplant sind etwa ' + fmt(m.planned) + ' Sätze pro Woche. ' : 'In deinen Plänen steht dafür keine Übung. ';
      out.push(Object.assign({ id: 'vol:' + m.k, kind: 'vol', muscle: m.k, title: m.l + ': wenig Sätze' + (CARRIES[m.k] ? ' für die Haltung' : ''), text: has + (CARRIES[m.k] ? CARRIES[m.k] + '. Mindestens 6 harte Sätze pro Woche sollten es sein, 10 bis 20 sind ein guter Bereich.' : 'Für sichtbares Wachstum sind 10 bis 20 harte Sätze pro Muskel und Woche ein guter Bereich.') + fillText(S, f, true) }, f));
    }
    return out;
  }
  function tips(S, today, ctx) {
    ctx = ctx || {};
    const co = S.coach || {}, out = [], ex = S.training.exercises;
    const declined = co.declined || {};
    const fresh = id => !declined[id] || E.diffDays(declined[id], today) > 56;
    const used = [...inPlans(S)].filter(id => ex[id] && !String(id).startsWith('h_'));
    const H = {}; used.forEach(id => { H[id] = history(S, id); });
    const recent = S.training.sessions.filter(s => s.date >= E.addDays(today, -42));
    // Pain first: health before progress
    for (const id of used) {
      const h = H[id].slice(-2);
      if (h.length && h[h.length - 1].pain && E.diffDays(h[h.length - 1].date, today) <= 21 && fresh('pain:' + id)) {
        const alt = alternatives(S, id, { today })[0];
        out.push({ id: 'pain:' + id, kind: 'pain', ex: id, alt: alt && alt.id, title: ex[id].name + ' hat gezwickt', text: 'Nimm beim nächsten Mal etwa 20 % weniger Gewicht und eine Bewegung, die sich gut anfühlt.' + (alt ? ' Vorschlag: ' + alt.name + '.' : '') + ' Hält der Schmerz an oder strahlt er aus, lass ihn ärztlich oder physiotherapeutisch abklären.' });
      }
    }
    // Posture and growth, what everything else is there for
    out.push(...focusTips(S, today, fresh));
    // A zone that was tight in the mobility check: strength over its full length first, stretching on top (2.33)
    out.push(...longTips(S, today, ctx.tight, fresh));
    // Stalled exercises: no new best in the last three sessions
    const stalled = [];
    for (const id of used) {
      const h = H[id];
      if (h.length < 4 || ex[id].type === 'time' || E.diffDays(h[h.length - 1].date, today) > 21) continue;
      const before = Math.max(...h.slice(0, -3).map(x => x.best)), last3 = Math.max(...h.slice(-3).map(x => x.best));
      if (last3 <= before * 1.005) stalled.push(id);
    }
    stalled.slice(0, 2).forEach(id => {
      if (!fresh('stall:' + id)) return;
      const alt = alternatives(S, id, { today })[0];
      out.push({ id: 'stall:' + id, kind: 'stall', ex: id, alt: alt && alt.id, title: 'Stillstand bei ' + ex[id].name, text: 'Seit drei Trainings kein neuer Bestwert. Das ist normal und lässt sich lösen: Prüfe Schlaf und Essen, gib dir 1 bis 2 Wiederholungen Reserve weniger, oder tausche die Übung für ein paar Wochen.' + (alt ? ' Vorschlag: ' + alt.name + ' (' + alt.why.replace(/\.$/, '') + ').' : '') });
    });
    // Variation after eight weeks with the same exercise (optional, Chris decides)
    let nv = 0;
    for (const id of used.slice().sort((a, b) => (H[a][0] || {}).date < (H[b][0] || {}).date ? -1 : 1)) {
      const h = H[id];
      if (nv >= 2 || h.length < 6 || stalled.includes(id) || E.diffDays(h[0].date, today) < 56 || !fresh('var:' + id)) continue;
      const alt = alternatives(S, id, { today })[0];
      if (!alt) continue;
      nv++;
      out.push({ id: 'var:' + id, kind: 'var', ex: id, alt: alt.id, title: 'Neue Variante für ' + ex[id].name + '?', text: 'Du machst die Übung seit ' + Math.floor(E.diffDays(h[0].date, today) / 7) + ' Wochen. ' + alt.name + ': ' + alt.why + ' Musst du nicht annehmen; was gut läuft, darf bleiben.' });
    }
    // Rep ranges for small isolation exercises
    const lowRep = used.filter(id => { const x = ex[id], m = musclesOf(x); return x.type !== 'time' && x.repMax <= 12 && m.p.length === 1 && SMALL.includes(m.p[0]) && !m.s.length; });
    if (lowRep.length && fresh('reps')) out.push({ id: 'reps', kind: 'reps', exs: lowRep, title: 'Mehr Wiederholungen bei kleinen Übungen', text: 'Bei ' + lowRep.map(id => ex[id].name).join(', ') + ' wachsen die Muskeln mit 10 bis 15 Wiederholungen genauso gut wie mit 8, schonen aber die Gelenke und lassen sich feiner steigern.' });
    // Effort: repetitions in reserve
    const rirs = recent.flatMap(s => s.entries.filter(e => e.rir != null).map(e => +e.rir));
    if (recent.length >= 2 && rirs.length < 3 && fresh('rirdata')) out.push({ id: 'rirdata', kind: 'data', title: 'Wie schwer war der letzte Satz?', text: 'Tipp im Training nach dem letzten Satz einer Übung an, wie viele Wiederholungen noch gegangen wären. Daran sehe ich, ob du nah genug ans Muskelversagen gehst; das ist für den Aufbau einer der wichtigsten Hebel.' });
    else if (rirs.length >= 6) {
      const avg = rirs.reduce((a, b) => a + b, 0) / rirs.length;
      if (avg >= 3.5 && fresh('rirhigh')) out.push({ id: 'rirhigh', kind: 'rir', title: 'Näher an die Grenze', text: 'Im Schnitt hattest du ' + fmt(avg) + ' Wiederholungen Reserve. Für Muskelaufbau lieber 1 bis 3, bei Maschinen und kleinen Übungen auch 0 bis 1. Steigere das Gewicht, sobald du die obere Wiederholungszahl mit Reserve schaffst.' });
    }
    // Lighter week after a long block with stalls
    const wks = new Set(S.training.sessions.filter(s => s.date >= E.addDays(today, -70)).map(s => mondayOf(s.date)));
    let streak = 0; for (let w = mondayOf(today); wks.has(w) || w === mondayOf(today); w = E.addDays(w, -7)) { if (wks.has(w)) streak++; else if (w !== mondayOf(today)) break; if (streak > 12) break; }
    if (streak >= 8 && stalled.length >= 2 && !co.deload && fresh('deload')) out.push({ id: 'deload', kind: 'deload', title: 'Eine leichtere Woche einplanen?', text: streak + ' Wochen am Stück und mehrere Übungen stehen. Eine Woche mit je einem Satz weniger und 3 bis 4 Wiederholungen Reserve lässt Gelenke und Nerven erholen; danach geht es meist wieder voran.' });
    // Body weight for a gain goal
    const bw = (S.training.bodyweight || []).slice().sort((a, b) => a.date < b.date ? -1 : 1);
    const lastBw = bw[bw.length - 1];
    if ((!lastBw || E.diffDays(lastBw.date, today) > 8) && fresh('weigh')) out.push({ id: 'weigh', kind: 'data', title: 'Einmal pro Woche wiegen', text: 'Morgens nach dem Aufstehen, immer am gleichen Wochentag. So erkenne ich, ob du zunimmst und ob mehr oder weniger Essen nötig ist.' });
    const tr = weightTrend(S, today);
    if (tr && (co.profile || {}).goal !== 'halten') {
      if (tr.perMonth < 0.2 && fresh('gain')) out.push({ id: 'gain', kind: 'food', title: 'Dein Gewicht steht', text: 'In den letzten ' + tr.days + ' Tagen ' + fmtSigned(tr.perMonth) + ' kg pro Monat. Für Muskelaufbau iss etwa 150 bis 200 kcal mehr am Tag, zum Beispiel eine Handvoll Nüsse oder eine Scheibe Brot mehr.' });
      else if (tr.perMonth > 1.2 && fresh('gainfast')) out.push({ id: 'gainfast', kind: 'food', title: 'Du nimmst schnell zu', text: fmtSigned(tr.perMonth) + ' kg pro Monat. Mehr als etwa 1 kg im Monat ist bei dir eher Fett als Muskel; nimm etwa 150 kcal am Tag weniger.' });
    }
    // KI-Check about every four weeks (2.19): after six or more trainings since the last check
    const lc = (co.ai || {}).lastCheck, since = S.training.sessions.filter(s => !s.imported && (!lc || s.date > lc)).length;
    if (since >= 6 && (!lc || E.diffDays(lc, today) >= 28) && fresh('aicheck:' + (lc || 'nie'))) out.push({ id: 'aicheck:' + (lc || 'nie'), kind: 'ai', title: 'Zeit für den KI-Check', text: (lc ? 'Seit dem letzten Check am ' + E.fmtDate(lc) + ' ' : 'Bisher ') + since + ' Trainings. Etwa alle vier Wochen lohnt es, den Verlauf von der KI prüfen und den Plan neu justieren zu lassen.' });
    if (ctx.proteinAvg != null && ctx.proteinTarget && ctx.proteinAvg < ctx.proteinTarget * 0.85 && fresh('protein')) out.push({ id: 'protein', kind: 'food', title: 'Mehr Eiweiß', text: 'Zuletzt im Schnitt ' + Math.round(ctx.proteinAvg) + ' g am Tag, Ziel etwa ' + ctx.proteinTarget + ' g. Am leichtesten: 250 g Skyr oder Magerquark als Snack (etwa 25 g Eiweiß).' });
    return out;
  }
  const fmt = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const fmtSigned = v => (v > 0 ? 'plus ' : v < 0 ? 'minus ' : '') + fmt(Math.abs(v));
  function weightTrend(S, today) {
    const pts = (S.training.bodyweight || []).filter(b => b.date >= E.addDays(today, -42) && +b.kg > 0).sort((a, b) => a.date < b.date ? -1 : 1);
    if (pts.length < 3) return null;
    const days = E.diffDays(pts[0].date, pts[pts.length - 1].date);
    if (days < 21) return null;
    const xs = pts.map(p => E.diffDays(pts[0].date, p.date)), ys = pts.map(p => +p.kg);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / Math.max(1e-9, xs.reduce((a, x) => a + (x - mx) * (x - mx), 0));
    return { perMonth: Math.round(slope * 30 * 10) / 10, days };
  }

  // ---------- Nutrition for muscle gain ----------
  const DEFAULT_PROFILE = { minutes: 0, goal: 'aufbau', level: 'fortgeschritten', trainTime: 'abends', trainDays: [], diet: 'vegetarisch', fishDay: 1, meatDay: 6, meals: 4, sex: 'm', avoid: '' };
  function profile(S) { return Object.assign({}, DEFAULT_PROFILE, (S.coach || {}).profile || {}); }
  function lastWeight(S) {
    const bw = (S.training.bodyweight || []).filter(b => +b.kg > 0).sort((a, b) => a.date < b.date ? -1 : 1);
    return bw.length ? +bw[bw.length - 1].kg : null;
  }
  const r5 = v => Math.round(v / 5) * 5, r50 = v => Math.round(v / 50) * 50;
  function targets(S, today) {
    const P = profile(S), w = lastWeight(S) || 75, pr = S.profile || {};
    const h = +pr.heightCm || null, age = pr.birth ? Math.floor(E.diffDays(pr.birth, today || E.today()) / 365.25) : null;
    const g = S.settings.goals || {}, act = (g.gym || 0) + (g.run || 0) >= 3 ? 1.55 : 1.45;
    const bmr = h && age ? 10 * w + 6.25 * h - 5 * age + (P.sex === 'w' ? -161 : 5) : null;
    const surplus = P.goal === 'halten' ? 0 : 300;
    const kcal = r50((bmr ? bmr * act : w * 33) + surplus);
    const protein = r5(w * (P.goal === 'halten' ? 1.6 : 1.8)), fat = r5(w * 0.9);
    const carbs = r5(Math.max(0, (kcal - protein * 4 - fat * 9) / 4));
    const meals = Math.max(3, Math.min(5, +P.meals || 4));
    return { w, kcal, protein, proteinLo: r5(w * 1.6), proteinHi: r5(w * 2.2), fat, carbs, perMeal: r5(w * 0.4), meals, exact: !!bmr, surplus, gainLo: 0.25, gainHi: 0.75 };
  }
  // Recipes: amounts for one portion; units g, ml, st (pieces) or el (tablespoons). The macros come from the food table.
  const R = (id, slot, name, tags, min, z, how, prep) => ({ id, slot, name, tags, min, z, how, prep: prep || '' });
  const RECIPES = [
    R('oats', 'fr', 'Overnight Oats mit Skyr und Beeren', ['mitnehmen', 'vorbereiten'], 5, [[60, 'Haferflocken roh'], [250, 'Skyr'], [100, 'Heidelbeeren'], [15, 'Walnüsse']], 'Abends alles in ein Glas schichten, über Nacht in den Kühlschrank.', 'Overnight Oats ansetzen'),
    R('ruehrei', 'fr', 'Rührei mit Vollkornbrot und Tomaten', ['warm'], 10, [[3, 'Ei', 'st'], [100, 'Vollkornbrot'], [150, 'Cherrytomaten'], [5, 'Butter']], 'Eier verquirlen, bei mittlerer Hitze stocken lassen, mit Brot und Tomaten essen.'),
    R('quarkbowl', 'fr', 'Quark-Bowl mit Müsli und Banane', ['mitnehmen'], 3, [[250, 'Magerquark'], [50, 'Müsli'], [1, 'Banane', 'st'], [10, 'Leinsamen']], 'Quark mit einem Schuss Wasser cremig rühren, Müsli, Banane und Leinsamen darauf.'),
    R('porridge', 'fr', 'Protein-Porridge mit Himbeeren', ['warm'], 8, [[70, 'Haferflocken roh'], [250, 'Milch', 'ml'], [25, 'Proteinpulver'], [100, 'Himbeeren']], 'Haferflocken in der Milch 3 Minuten köcheln, vom Herd nehmen, Proteinpulver einrühren, Beeren darauf.'),
    R('broteier', 'fr', 'Vollkornbrot mit Hüttenkäse und Ei', ['mitnehmen'], 10, [[120, 'Vollkornbrot'], [200, 'Hüttenkäse'], [2, 'Ei', 'st'], [100, 'Gurke']], 'Eier 8 Minuten kochen, Brot mit Hüttenkäse bestreichen, Ei und Gurke darauf.', 'Eier kochen'),
    R('linsenbowl', 'mi', 'Linsen-Bowl mit Feta und Gemüse', ['mitnehmen', 'vorkochen'], 25, [[80, 'Linsen roh'], [60, 'Reis roh'], [60, 'Feta'], [150, 'Paprika'], [100, 'Gurke'], [1, 'Öl', 'el']], 'Linsen und Reis garen, abkühlen lassen, Gemüse würfeln, Feta darüber, mit Öl, Zitrone und Salz anmachen.', 'Linsen und Reis vorkochen'),
    R('chili', 'mi', 'Chili sin Carne mit Reis', ['mitnehmen', 'vorkochen', 'warm'], 30, [[50, 'Sojaschnetzel'], [150, 'Bohnen'], [80, 'Mais'], [250, 'Tomatensoße'], [60, 'Reis roh']], 'Sojaschnetzel in Brühe einweichen, mit Bohnen, Mais und Tomatensoße 15 Minuten köcheln, kräftig würzen, mit Reis.', 'Chili kochen und portionieren'),
    R('curry', 'mi', 'Kichererbsen-Curry mit Tofu', ['mitnehmen', 'vorkochen', 'warm'], 30, [[150, 'Kichererbsen'], [150, 'Tofu'], [150, 'Spinat'], [100, 'Kokosmilch', 'ml'], [60, 'Reis roh']], 'Tofu würfeln und anbraten, Kichererbsen, Currypaste und Kokosmilch dazu, Spinat zusammenfallen lassen, mit Reis.', 'Curry kochen und portionieren'),
    R('nudelsalat', 'mi', 'Vollkornnudel-Salat mit Mozzarella und Edamame', ['mitnehmen', 'vorkochen'], 20, [[80, 'Vollkornnudeln roh'], [100, 'Edamame'], [125, 'Mozzarella light'], [150, 'Cherrytomaten'], [20, 'Pesto']], 'Nudeln garen, abschrecken, mit Edamame, Mozzarella, Tomaten und Pesto mischen.', 'Nudelsalat zubereiten'),
    R('falafelwrap', 'mi', 'Falafel-Wrap mit Hummus', ['mitnehmen'], 10, [[1, 'Wrap', 'st'], [150, 'Falafel'], [50, 'Hummus'], [60, 'Salat'], [150, 'griechischer Joghurt']], 'Wrap mit Hummus bestreichen, Falafel und Salat einrollen; Joghurt mit Kräutern als Dip.'),
    R('shakshuka', 'mi', 'Shakshuka mit Feta und Brot', ['warm', 'schnell'], 20, [[3, 'Ei', 'st'], [250, 'Tomatensoße'], [150, 'Paprika'], [40, 'Feta'], [80, 'Vollkornbrot']], 'Paprika anbraten, Tomatensoße dazu, Eier hineinsetzen, zugedeckt stocken lassen, Feta darüber.'),
    R('gnocchi', 'mi', 'Gnocchi-Pfanne mit Räuchertofu', ['warm', 'schnell'], 15, [[250, 'Gnocchi'], [150, 'Räuchertofu'], [150, 'Zucchini'], [100, 'Cherrytomaten'], [1, 'Öl', 'el']], 'Gnocchi und Tofu goldbraun braten, Zucchini und Tomaten kurz mitbraten.'),
    R('omelett', 'mi', 'Omelett mit Spinat, Hüttenkäse und Kartoffeln', ['warm', 'schnell'], 20, [[3, 'Ei', 'st'], [150, 'Spinat'], [100, 'Hüttenkäse'], [250, 'Kartoffel']], 'Kartoffeln vom Vortag anbraten, Omelett mit Spinat backen, Hüttenkäse dazu.'),
    R('skyr', 'sn', 'Skyr mit Beeren', ['mitnehmen'], 2, [[250, 'Skyr'], [100, 'Beeren']], 'Im Glas mitnehmen.'),
    R('shake', 'sn', 'Proteinshake mit Banane', ['mitnehmen'], 2, [[30, 'Proteinpulver'], [300, 'Milch', 'ml'], [1, 'Banane', 'st']], 'Schütteln, Banane dazu. Gut 1 bis 2 Stunden vor oder nach dem Training.'),
    R('huettenkaese', 'sn', 'Hüttenkäse mit Gurke und Knäckebrot', ['mitnehmen'], 3, [[200, 'Hüttenkäse'], [100, 'Gurke'], [30, 'Knäckebrot']], 'Gurke in Scheiben, mit Hüttenkäse aufs Knäckebrot.'),
    R('quarkapfel', 'sn', 'Magerquark mit Apfel und Walnüssen', ['mitnehmen'], 3, [[250, 'Magerquark'], [1, 'Apfel', 'st'], [15, 'Walnüsse']], 'Apfel würfeln, mit Quark und Nüssen mischen. Auch gut als Spätmahlzeit.'),
    R('edamame', 'sn', 'Edamame mit Meersalz und Mandeln', ['mitnehmen'], 5, [[200, 'Edamame'], [20, 'Mandeln']], 'Edamame auftauen oder kurz kochen, salzen.'),
    R('lachs', 'ab', 'Lachs mit Kartoffeln und Brokkoli', ['fisch', 'warm'], 30, [[150, 'Lachs'], [300, 'Kartoffel'], [250, 'Brokkoli'], [1, 'Öl', 'el']], 'Kartoffeln kochen, Lachs 4 Minuten je Seite braten, Brokkoli dämpfen.'),
    R('steak', 'ab', 'Rindersteak mit Süßkartoffel und grünen Bohnen', ['fleisch', 'warm'], 30, [[180, 'Steak'], [300, 'Süßkartoffel'], [200, 'grüne Bohnen'], [1, 'Öl', 'el']], 'Süßkartoffel als Spalten im Ofen, Steak scharf anbraten und ruhen lassen, Bohnen blanchieren.'),
    R('tofupfanne', 'ab', 'Tofu-Gemüse-Pfanne mit Reis', ['warm', 'schnell'], 25, [[200, 'Tofu'], [70, 'Reis roh'], [250, 'Gemüse'], [1, 'Sojasoße', 'el'], [1, 'Öl', 'el']], 'Tofu knusprig braten, Gemüse dazu, mit Sojasoße ablöschen, mit Reis.'),
    R('linsenbolo', 'ab', 'Vollkornnudeln mit Linsen-Bolognese', ['warm', 'vorkochen'], 30, [[90, 'Vollkornnudeln roh'], [60, 'Linsen roh'], [250, 'Tomatensoße'], [20, 'Parmesan']], 'Rote Linsen in der Tomatensoße 12 Minuten köcheln, mit Nudeln und Parmesan.'),
    R('halloumi', 'ab', 'Halloumi-Ofengemüse mit Kichererbsen', ['warm'], 35, [[100, 'Halloumi'], [150, 'Kichererbsen'], [300, 'Gemüse'], [1, 'Öl', 'el'], [150, 'griechischer Joghurt']], 'Gemüse und Kichererbsen 25 Minuten im Ofen rösten, Halloumi die letzten 10 Minuten dazu, Joghurt als Dip.'),
    R('seitan', 'ab', 'Seitan-Geschnetzeltes mit Reis', ['warm'], 25, [[150, 'Seitan'], [70, 'Reis roh'], [150, 'Champignons'], [50, 'saure Sahne']], 'Seitan in Streifen anbraten, Pilze dazu, mit saurer Sahne und etwas Wasser cremig köcheln.'),
    R('ofenkartoffel', 'ab', 'Ofenkartoffel mit Kräuterquark und Ei', ['warm'], 45, [[400, 'Kartoffel'], [250, 'Kräuterquark'], [2, 'Ei', 'st'], [100, 'Gurke']], 'Kartoffeln 40 Minuten backen, mit Kräuterquark, gekochten Eiern und Gurke.'),
    R('tempeh', 'ab', 'Tempeh-Bowl mit Reis und Edamame', ['warm'], 25, [[150, 'Tempeh'], [70, 'Reis roh'], [100, 'Edamame'], [100, 'Karotte'], [1, 'Sojasoße', 'el']], 'Tempeh in Scheiben braten, mit Reis, Edamame und Karotte anrichten.')
  ];
  const CARB = /reis|nudel|kartoffel|brot|hafer|gnocchi|müsli|banane|wrap|knäcke|mais/i;
  const SLOTS = [['fr', 'Frühstück', '07:00'], ['mi', 'Mittag', '12:30'], ['sn', 'Snack', '16:00'], ['ab', 'Abendessen', '19:00']];
  const UNIT_WORD = { g: 'g', ml: 'ml', st: '', el: 'EL' };
  const zText = z => z.map(([a, n, u]) => (u === 'st' ? a + ' ' : a + ' ' + UNIT_WORD[u || 'g'] + ' ') + n).join(', ');
  function macros(z, F) {
    F = F || FoodRef();
    const r = F.parse(zText(z));
    const t = { kcal: 0, p: 0, c: 0, f: 0, unknown: r.unknown };
    r.items.forEach(i => { t.kcal += i.kcal || 0; t.p += i.p || 0; t.c += i.c || 0; t.f += i.f || 0; });
    return t;
  }
  function scaleZ(z, k) {
    return z.map(([a, n, u]) => {
      if (!u || u === 'g' || u === 'ml') return [Math.max(5, r5(a * k)), n, u];
      if (u === 'st') return [Math.max(1, Math.round(a * k)), n, u];
      return [a, n, u];
    });
  }
  const dayKind = (S, d) => { const t = E.dayType(S, d); return t === 'buero' ? 'buero' : t === 'ho' || t === 'homeoffice' ? 'ho' : 'frei'; };
  // Is a training at the gym likely that day (2.40)? The days planned in the profile, otherwise a weekday he has used at least four times in
  // eight weeks; not once the goal of the week is reached
  function gymDay(S, d) {
    const P = profile(S), wd = E.weekday(d), ws = E.weekStart(d), L = S.training.sessions.filter(s => !s.imported && s.plan !== 'home'), days = f => new Set(L.filter(f).map(s => s.date)).size, goal = ((S.settings || {}).goals || {}).gym || 0;
    if (goal && days(s => s.date >= ws && s.date < d) >= goal) return false;
    return (P.trainDays || []).length ? P.trainDays.includes(wd) : days(s => s.date < d && s.date >= E.addDays(d, -56) && E.weekday(s.date) === wd) >= 4;
  }
  // Week plan: office days get lunch and snack to take along (cooked the evening before), home office days a quick
  // warm lunch, the fish and the meat day get salmon and steak in the evening. Portions are scaled to the day's target.
  function weekPlan(S, monday, F) {
    F = F || FoodRef();
    const P = profile(S), T = targets(S, monday), wk = E.isoWeek ? E.isoWeek(monday) : 1;
    const avoid = norm(P.avoid).split(' ').filter(w => w.length > 2);
    const ok = r => !avoid.some(w => norm(r.name + ' ' + zText(r.z)).includes(w));
    const pool = slot => RECIPES.filter(r => r.slot === slot && ok(r) && !r.tags.includes('fisch') && !r.tags.includes('fleisch'));
    const pick = (list, i) => list.length ? list[((i % list.length) + list.length) % list.length] : null;
    const count = {}, days = [];
    let prepLunch = null, prepLeft = 0;
    for (let i = 0; i < 7; i++) {
      const d = E.addDays(monday, i), wd = E.weekday(d), kind = dayKind(S, d), train = (P.trainDays || []).includes(wd);
      const meals = {};
      // Breakfast: something to take along on office days
      const fr = pool('fr').filter(r => kind !== 'buero' || r.tags.includes('mitnehmen'));
      meals.fr = pick(fr, wk + i);
      // Lunch: office days share a meal-prep dish for up to two days in a row
      if (kind === 'buero') {
        if (!prepLunch || prepLeft <= 0) { const mp = pool('mi').filter(r => r.tags.includes('vorkochen') && (count[r.id] || 0) < 2); prepLunch = pick(mp, wk * 3 + i) || pick(pool('mi'), i); prepLeft = 2; }
        meals.mi = prepLunch; prepLeft--;
      } else {
        prepLeft = 0; prepLunch = null;
        const mi = pool('mi').filter(r => (kind === 'ho' ? r.tags.includes('schnell') || r.min <= 20 : true) && (count[r.id] || 0) < 2);
        meals.mi = pick(mi.length ? mi : pool('mi'), wk * 2 + i);
      }
      const sn = pool('sn').filter(r => kind !== 'buero' || r.tags.includes('mitnehmen'));
      meals.sn = train && P.trainTime !== 'morgens' ? (sn.find(r => r.id === 'shake' && ok(r)) || pick(sn, wk + i * 2)) : pick(sn, wk + i * 2);
      if (wd === +P.fishDay && P.diet !== 'vegan') meals.ab = RECIPES.find(r => r.id === 'lachs');
      else if (wd === +P.meatDay && P.diet !== 'vegan') meals.ab = RECIPES.find(r => r.id === 'steak');
      else { const ab = pool('ab').filter(r => (count[r.id] || 0) < 2 && (kind === 'buero' ? r.min <= 30 : true)); meals.ab = pick(ab.length ? ab : pool('ab'), wk * 5 + i * 3); }
      Object.values(meals).forEach(r => { if (r) count[r.id] = (count[r.id] || 0) + 1; });
      // Fill up to the day's energy target with the starchy parts (rice, pasta, potatoes, bread, oats): the protein
      // stays where the recipes put it (about 0.4 g per kg and meal) instead of growing with the portion
      const base = SLOTS.map(([k]) => meals[k]).filter(Boolean);
      const tot = base.reduce((a, r) => { const m = macros(r.z, F); return a + m.kcal; }, 0) || 1;
      const carbK = base.reduce((a, r) => a + r.z.filter(x => CARB.test(x[1])).reduce((b, x) => b + macros([x], F).kcal, 0), 0);
      const kc = carbK ? Math.max(0.6, Math.min(2.2, 1 + (T.kcal - tot) / carbK)) : 1;
      const rest = carbK ? T.kcal - (tot + carbK * (kc - 1)) : T.kcal - tot;
      const ka = Math.max(0.85, Math.min(1.25, 1 + rest / tot));
      const items = SLOTS.map(([key, label, time]) => {
        const r = meals[key]; if (!r) return null;
        const z = scaleZ(r.z.map(x => CARB.test(x[1]) ? scaleZ([x], kc)[0] : x), ka), m = macros(z, F);
        return { slot: key, label, time: key === 'sn' && train ? (P.trainTime === 'abends' ? '16:30' : P.trainTime === 'mittags' ? '10:30' : '16:00') : time, id: r.id, name: r.name, z, text: zText(z), how: r.how, prep: r.prep, tags: r.tags, kcal: Math.round(m.kcal), p: Math.round(m.p), c: Math.round(m.c), f: Math.round(m.f) };
      }).filter(Boolean);
      days.push({ date: d, wd, kind, train, items, kcal: items.reduce((a, b) => a + b.kcal, 0), p: items.reduce((a, b) => a + b.p, 0) });
    }
    return { week: monday, made: E.today(), src: 'app', targets: T, days };
  }
  // Departments for the shopping list
  const DEPT = [
    ['Vorrat', /soße|sauce|pesto|öl$|nudel|reis|linsen|^bohnen|mais|kichererbsen|kokosmilch|nüsse|mandeln|leinsamen|proteinpulver|müsli|haferflocken|sojaschnetzel/i],
    ['Obst und Gemüse', /heidelbeer|himbeer|beeren|banane|apfel|tomate|gurke|paprika|zucchini|spinat|brokkoli|kartoffel|süßkartoffel|bohnen grün|grüne bohnen|karotte|champignon|salat|gemüse|zwiebel|knoblauch|zitrone/i],
    ['Kühlregal', /skyr|quark|hüttenkäse|milch|joghurt|ei$|eier|feta|mozzarella|halloumi|parmesan|butter|sahne|tofu|tempeh|seitan|hummus|falafel|gnocchi|kräuterquark/i],
    ['Fisch und Fleisch', /lachs|steak|rind|fisch/i],
    ['Tiefkühl', /edamame/i],
    ['Brot', /brot|wrap|knäcke/i],
    ['Vorrat', /.*/]
  ];
  const PLURAL = { Ei: 'Eier', Banane: 'Bananen', Apfel: 'Äpfel', Wrap: 'Wraps' };
  const deptOf = n => (DEPT.find(([, rx]) => rx.test(n)) || DEPT[DEPT.length - 1])[0];
  function shopList(plan) {
    const acc = {};
    for (const d of plan.days) for (const it of d.items) for (const [a, n, u] of it.z) {
      const k = n + '|' + (u || 'g');
      acc[k] = acc[k] || { n, u: u || 'g', a: 0, days: new Set() };
      acc[k].a += a; acc[k].days.add(d.date);
    }
    const out = Object.values(acc).map(x => {
      let amt;
      if (x.u === 'st') { const q = Math.ceil(x.a * 2) / 2; amt = fmt(q) + ' ' + (q > 1 ? PLURAL[x.n] || x.n : x.n); }
      else if (x.u === 'el') amt = x.a + ' EL ' + x.n;
      else { const v = x.a >= 200 ? Math.ceil(x.a / 50) * 50 : Math.ceil(x.a / 10) * 10; amt = (v >= 1000 ? fmt(v / 1000) + (x.u === 'ml' ? ' l ' : ' kg ') : v + ' ' + x.u + ' ') + x.n; }
      return { key: norm(x.n), name: x.n, amt, dept: deptOf(x.u === 'st' && x.n === 'Ei' ? 'Ei' : x.n), days: x.days.size };
    });
    const order = DEPT.map(d => d[0]);
    return out.sort((a, b) => order.indexOf(a.dept) - order.indexOf(b.dept) || a.name.localeCompare(b.name, 'de'));
  }
  // What to prepare when: dishes for office days the evening before (two days at once), overnight oats the night before
  function prepList(plan) {
    const out = [];
    for (let i = 0; i < plan.days.length; i++) {
      const d = plan.days[i];
      for (const it of d.items) {
        if (!it.prep) continue;
        if (it.slot === 'mi' && d.kind === 'buero') {
          const prev = plan.days[i - 1];
          if (prev && prev.kind === 'buero' && prev.items.some(x => x.slot === 'mi' && x.id === it.id)) continue;
          const next = plan.days[i + 1], two = next && next.kind === 'buero' && next.items.some(x => x.slot === 'mi' && x.id === it.id);
          out.push({ when: i === 0 ? 'Sonntag' : E.WD_LONG[plan.days[i - 1].wd], date: i === 0 ? E.addDays(d.date, -1) : plan.days[i - 1].date, text: it.prep + (two ? ', 2 Portionen für ' + E.WD_LONG[d.wd] + ' und ' + E.WD_LONG[next.wd] : ' für ' + E.WD_LONG[d.wd]) });
        } else if (it.slot === 'fr' && it.prep && (d.kind === 'buero' || it.tags.includes('vorbereiten'))) {
          out.push({ when: i === 0 ? 'Sonntag' : E.WD_LONG[plan.days[i - 1].wd], date: E.addDays(d.date, -1), text: it.prep + ' für ' + E.WD_LONG[d.wd] });
        }
      }
    }
    return out.sort((a, b) => a.date < b.date ? -1 : 1);
  }
  // Timing in words for the day type (when, how much, what)
  function timing(S, kind, train) {
    const P = profile(S), T = targets(S);
    const t = [];
    t.push('Verteil etwa ' + T.protein + ' g Eiweiß auf ' + T.meals + ' Mahlzeiten mit je rund ' + T.perMeal + ' g, alle 3 bis 4 Stunden.');
    if (kind === 'buero') t.push('Bürotag: Frühstück, Mittag und Snack zum Mitnehmen, am Vorabend vorbereitet. Den Snack für die Heimfahrt einpacken, damit du nicht hungrig ankommst.');
    else if (kind === 'ho') t.push('Homeoffice: ein schnelles warmes Mittagessen, abends Zeit für die Vorbereitung der Bürotage.');
    if (train) {
      if (P.trainTime === 'morgens') t.push('Training morgens: vorher eine kleine Mahlzeit mit Kohlenhydraten und etwas Eiweiß (Banane und Skyr), danach das Frühstück.');
      else if (P.trainTime === 'mittags') t.push('Training mittags: ein Snack am Vormittag, danach das Mittagessen.');
      else t.push('Training abends: 1 bis 3 Stunden vorher ein Snack mit Kohlenhydraten und Eiweiß, nach dem Training das Abendessen mit viel Eiweiß.');
    }
    t.push('Vor dem Schlafen hilft eine Portion Magerquark oder Skyr, wenn das Eiweiß noch nicht reicht.');
    return t;
  }

  // ---------- AI context: only training data ----------
  // Whitelist: the trainer profile, plans with exercises, the catalog, training sessions of the last eight weeks,
  // body weight, weekly goals and the targets above. Nothing from health, check-ins, outfit, the vault or names.
  function aiContext(S, today, opts) {
    opts = opts || {};
    const ex = S.training.exercises, P = profile(S), T = targets(S, today);
    const ZIEL = { haltung: 'Haltung', aufbau: 'Aufbau', beides: 'Haltung und Aufbau' }, B = balance(S, today), pc = v => v == null ? null : Math.round(v * 100);
    const exOut = id => { const x = ex[id]; if (!x) return null; const m = musclesOf(x); return { id, name: x.name, ziel: ZIEL[focusOf(x)], geraet: x.where || '', art: KIND_NAME[kindOf(x)], muskeln: m.p.map(k => MUSCLE_NAME[k]), helfer: m.s.map(k => MUSCLE_NAME[k]), saetze: x.sets, wdh: x.type === 'time' ? x.repMin + '–' + x.repMax + ' s' : x.repMin + '–' + x.repMax, pause_s: x.rest || 90, steigerung_kg: x.inc || 0, einheit: x.unit }; };
    const from = E.addDays(today, -56);
    const sessions = S.training.sessions.filter(s => s.date >= from).sort((a, b) => a.date < b.date ? -1 : 1).map(s => ({
      datum: s.date, plan: s.name, minuten: s.minutes || null,
      uebungen: s.entries.map(e => ({ id: e.ex, name: (ex[e.ex] || {}).name || e.ex, saetze: e.sets.map(x => (ex[e.ex] || {}).type === 'time' ? x.reps + ' s' + (x.res != null ? ' (noch ' + x.res + ' s möglich)' : '') : (+x.kg || 0) + ' kg × ' + (+x.reps || 0) + (x.rir != null ? ' (Reserve ' + x.rir + ')' : '')), reserve: e.rir == null ? null : e.rir, zwickt: e.pain || undefined }))
    }));
    const ctx = {
      zweck: 'Personal Training für eine aufrechte, stabile Haltung und Muskelaufbau, dazu die passende Ernährung',
      schwerpunkt: { ziel: '60 % der Sätze für die Haltung, 40 % für den Aufbau; 55 bis 70 % Haltung sind in Ordnung', haltungsmuskeln: POSTURE.map(k => MUSCLE_NAME[k]), haltung_geplant_prozent: pc(B.plan.share), haltung_letzte_4_wochen_prozent: pc(B.done.share) },
      profil: { ziel: P.goal === 'halten' ? 'Haltung verbessern, Muskeln halten' : 'Haltung verbessern, Muskeln aufbauen', gewichtung: '60 % Haltung, 40 % Aufbau', erfahrung: P.level, trainings_pro_woche: (S.settings.goals || {}).gym || 2, minuten_pro_training: +P.minutes || Math.max(...S.training.plans.map(p => p.minutes || 60)), lauf_pro_woche: (S.settings.goals || {}).run || 0, trainingszeit: P.trainTime, supersaetze: (S.coach || {}).ss ? 'ja' : 'nein, Geräte sind oft besetzt oder stehen weit auseinander', ernaehrung: P.diet === 'vegetarisch' ? 'überwiegend vegetarisch, ' + (P.fishDay != null ? 'einmal pro Woche Lachs, ' : '') + (P.meatDay != null ? 'einmal pro Woche Rindersteak' : '') : P.diet, mag_nicht: P.avoid || undefined },
      ziele_aus_der_app: { koerpergewicht_kg: T.w, kalorien: T.kcal, eiweiss_g: T.protein, eiweiss_pro_mahlzeit_g: T.perMeal, fett_g: T.fat, kohlenhydrate_g: T.carbs },
      plaene: S.training.plans.filter(p => p.id !== 'home').map(p => ({ id: p.id, name: p.name, minuten: p.minutes, uebungen: p.items.map(it => Object.assign({ supersatz: (S.coach || {}).ss && it.ss || undefined, optional: it.optional || undefined }, exOut(it.ex), it.sets ? { saetze: it.sets } : {})) })),
      katalog: entries(S).filter(c => !inPlans(S).has(c.id)).map(c => ({ id: c.id, name: c.name, ziel: ZIEL[c.focus], art: KIND_NAME[c.kind], muskeln: c.muscles.p.map(k => MUSCLE_NAME[k]) })),
      saetze_pro_muskel_und_woche: volume(S, today).map(m => ({ muskel: m.l, geplant: m.planned, letzte_7_tage: m.done })),
      trainings_letzte_8_wochen: sessions,
      koerpergewicht: (S.training.bodyweight || []).filter(b => b.date >= E.addDays(today, -84)).sort((a, b) => a.date < b.date ? -1 : 1).map(b => ({ datum: b.date, kg: +b.kg })),
      laeufe_letzte_4_wochen: (S.training.runs || []).filter(r => r.date >= E.addDays(today, -28)).length
    };
    if (opts.week) ctx.arbeitswoche = [1, 2, 3, 4, 5, 6, 0].map(i => ({ tag: E.WD_LONG[i], art: { buero: 'Büro mit langem Arbeitsweg', ho: 'Homeoffice', homeoffice: 'Homeoffice' }[(S.settings.week || {})[i]] || 'frei' }));
    if (opts.trainDays && (P.trainDays || []).length) ctx.geplante_trainingstage = P.trainDays.map(i => E.WD_LONG[i]);
    if (opts.food && opts.foodAvg) ctx.ernaehrung_schnitt_14_tage = opts.foodAvg;
    // Recovery (2.18, K67): sleep hours of the last 14 nights and today's early-warning level, nothing else from health
    if (opts.health) ctx.erholung = {
      schlaf_letzte_14_naechte: (opts.health.sleep || []).slice(-14).map(x => ({ datum: x.d, stunden: +x.h })),
      schlafziel_stunden: opts.health.goal || 7.5,
      fruehwarnung_heute: opts.health.warn || 'keine Angabe',
      erklaerung: 'Die Frühwarnung der App bewertet Infekt-Anzeichen und Schlaf: Alles ruhig, Achtung, Schonen (kein Krafttraining), Arzt fragen (kein Sport).'
    };
    return ctx;
  }
  const AI_MODELS = [['claude-sonnet-5-5', 'Sonnet, ausgewogen'], ['claude-opus-5-5', 'Opus, gründlicher'], ['claude-haiku-5-5', 'Haiku, schnell']];
  function aiSystem() {
    return [
      'Du bist ein Personal Trainer und Sporternährungsberater. Du arbeitest nach dem aktuellen Stand der Trainingswissenschaft und Sportmedizin (Metaanalysen und Positionspapiere, zum Beispiel zu Wiederholungsbereichen, Nähe zum Muskelversagen, Satzvolumen pro Muskel und Woche, Trainingshäufigkeit, Eiweißbedarf und Mahlzeitenverteilung).',
      'Der Schwerpunkt steht fest und gilt für jede Antwort: erstens eine aufrechte, stabile Haltung (60 %), zweitens Muskelaufbau (40 %). Die Haltung tragen vor allem oberer Rücken, hintere Schulter, Gesäß, Rumpf und unterer Rücken; sie verbessert sich durch Kräftigen, Dehnen allein reicht nach heutigem Stand nicht. Prüf jeden Vorschlag daran: Nach deinen Änderungen soll der Anteil der Haltungs-Sätze ("schwerpunkt" im Kontext) zwischen 55 und 70 % liegen. Tausch eine Übung mit "ziel" Haltung nur gegen eine andere mit diesem Ziel, und plan für den Oberkörper mehr Zug- als Druckübungen. Ausdauer, Abnehmen oder Maximalkraft sind nur ein Thema, wenn danach gefragt wird. Widerspricht eine Frage dem Schwerpunkt, sag das offen und nenn den besseren Weg.',
      'Antworte auf Deutsch, knapp und konkret, in kurzen Absätzen ohne Fachchinesisch. Erkläre Fachbegriffe in einem Halbsatz. Sag ehrlich, wo die Studienlage unsicher ist.',
      'Steht "erholung" im Kontext, richte die Belastung danach: nach mehreren kurzen Nächten oder bei „Achtung“ lieber mehr Wiederholungen in Reserve und etwas weniger Sätze, bei „Schonen“ oder „Arzt fragen“ kein Krafttraining.',
      'Du siehst nur die Trainingsdaten im Kontext (und, falls vorhanden, Schlafstunden und die Stufe der Frühwarnung). Stelle keine Diagnosen und empfiehl keine Medikamente oder Dosierungen. Bei Schmerzen rätst du zu weniger Gewicht oder einer anderen Übung und bei anhaltenden Beschwerden zur ärztlichen oder physiotherapeutischen Abklärung.',
      'Schlage auch neue Varianten vor, damit der Plan nicht immer gleich bleibt, aber nur als Angebot. Nutze für Übungen ausschließlich die ids aus "plaene" und "katalog".',
      'Wenn du konkrete Änderungen am Plan oder einen Wochenplan für das Essen vorschlägst, hänge am Ende einen JSON-Block an (```json … ```), Form: {"aenderungen":[…],"wochenplan":{…}}. Erlaubte Änderungen: {"typ":"ersetzen","plan":"A","alt":"<id>","neu":"<id>","grund":"…"}, {"typ":"hinzufuegen","plan":"A","neu":"<id>","grund":"…"}, {"typ":"entfernen","plan":"A","alt":"<id>","grund":"…"}, {"typ":"wdh","uebung":"<id>","min":10,"max":15,"grund":"…"}, {"typ":"saetze","uebung":"<id>","anzahl":3,"grund":"…"}, {"typ":"pause","uebung":"<id>","sekunden":120,"grund":"…"}. Wochenplan: {"tage":[{"tag":"Montag","mahlzeiten":[{"zeit":"07:00","name":"…","zutaten":"60 g Haferflocken roh, 250 g Skyr, 100 g Heidelbeeren","vorbereiten":"…"}]}],"tipps":["…"]}. Zutaten immer mit Menge in g, ml oder Stück, einfache deutsche Namen. Ohne Änderungen kein JSON.'
    ].join('\n\n');
  }
  function aiUserText(ctx, question) {
    return 'Meine Trainingsdaten (JSON):\n' + JSON.stringify(ctx) + '\n\nMeine Frage: ' + String(question || '').trim();
  }
  // Pulls the suggested changes out of an answer and checks them against plans and catalog
  function aiParse(S, text) {
    const res = { changes: [], week: null, tips: [], errors: [] };
    const m = String(text || '').match(/```(?:json)?\s*([\s\S]*?)```/i) || String(text || '').match(/(\{[\s\S]*"(?:aenderungen|wochenplan)"[\s\S]*\})/);
    if (!m) return res;
    let j;
    try { j = JSON.parse(m[1]); } catch (e) { res.errors.push('Der JSON-Block ließ sich nicht lesen.'); return res; }
    const known = new Set([...Object.keys(S.training.exercises), ...CATALOG.map(c => catId(c.key))]);
    const plans = new Set(S.training.plans.map(p => p.id));
    for (const c of (j.aenderungen || [])) {
      const t = c.typ, ok = id => known.has(id);
      if (t === 'ersetzen' && plans.has(c.plan) && ok(c.alt) && ok(c.neu) && planOf(S, c.plan).items.some(it => it.ex === c.alt)) res.changes.push({ t, plan: c.plan, from: c.alt, to: c.neu, why: String(c.grund || '') });
      else if (t === 'hinzufuegen' && plans.has(c.plan) && ok(c.neu)) res.changes.push({ t, plan: c.plan, to: c.neu, why: String(c.grund || '') });
      else if (t === 'entfernen' && plans.has(c.plan) && planOf(S, c.plan).items.some(it => it.ex === c.alt)) res.changes.push({ t, plan: c.plan, from: c.alt, why: String(c.grund || '') });
      else if (t === 'wdh' && S.training.exercises[c.uebung] && +c.min > 0 && +c.max >= +c.min && +c.max <= 60) res.changes.push({ t, ex: c.uebung, min: Math.round(+c.min), max: Math.round(+c.max), why: String(c.grund || '') });
      else if (t === 'saetze' && S.training.exercises[c.uebung] && +c.anzahl >= 1 && +c.anzahl <= 8) res.changes.push({ t, ex: c.uebung, n: Math.round(+c.anzahl), why: String(c.grund || '') });
      else if (t === 'pause' && S.training.exercises[c.uebung] && +c.sekunden >= 15 && +c.sekunden <= 600) res.changes.push({ t, ex: c.uebung, s: Math.round(+c.sekunden), why: String(c.grund || '') });
      else res.errors.push('Einen Vorschlag konnte ich keinem Plan oder keiner Übung zuordnen.');
    }
    if (j.wochenplan && Array.isArray(j.wochenplan.tage)) res.week = j.wochenplan;
    return res;
  }
  function applyChange(S, c) {
    const pl = c.plan && planOf(S, c.plan);
    if (c.t === 'ersetzen') { const i = pl.items.findIndex(it => it.ex === c.from); return i >= 0 && !!planReplace(S, c.plan, i, c.to); }
    if (c.t === 'hinzufuegen') return planAdd(S, c.plan, c.to);
    if (c.t === 'entfernen') { const i = pl.items.findIndex(it => it.ex === c.from); return i >= 0 && !!planRemove(S, c.plan, i); }
    const x = S.training.exercises[c.ex]; if (!x) return false;
    if (c.t === 'wdh') { x.repMin = c.min; x.repMax = c.max; return true; }
    if (c.t === 'saetze') { x.sets = c.n; S.training.plans.forEach(p => p.items.forEach(it => { if (it.ex === c.ex) delete it.sets; })); return true; }
    if (c.t === 'pause') { x.rest = c.s; return true; }
    return false;
  }
  // Share of posture in the plans if a change from the AI were taken over; nothing is changed here (2.31)
  const planCopy = S => ({ settings: S.settings, coach: S.coach, training: { exercises: JSON.parse(JSON.stringify(S.training.exercises)), plans: JSON.parse(JSON.stringify(S.training.plans)), sessions: S.training.sessions } });
  function shareAfter(S, c, today) { const T = planCopy(S); return applyChange(T, c) ? balance(T, today).plan.share : null; }
  // A week plan from the AI in the app's own form (macros from the food table)
  function weekFromAi(S, w, monday, F) {
    F = F || FoodRef();
    const names = E.WD_LONG.map(x => x.toLowerCase());
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = E.addDays(monday, i), wd = E.weekday(d);
      const src = (w.tage || []).find(t => String(t.tag || '').toLowerCase() === names[wd]) || (w.tage || [])[i];
      const items = ((src && src.mahlzeiten) || []).slice(0, 6).map((m, k) => {
        const text = String(m.zutaten || '').slice(0, 300), r = F.parse(text);
        const t = r.items.reduce((a, it) => ({ kcal: a.kcal + (it.kcal || 0), p: a.p + (it.p || 0) }), { kcal: 0, p: 0 });
        const z = r.items.filter(it => it.g).map(it => [Math.round(it.g), it.name.replace(/^[\d.,]+\s*(g|ml|stück|st)?\s*/i, ''), 'g']);
        return { slot: 'k' + k, label: String(m.name || 'Mahlzeit').slice(0, 60), time: /^\d\d:\d\d$/.test(m.zeit || '') ? m.zeit : SLOTS[Math.min(k, 3)][2], id: 'ki' + k, name: String(m.name || 'Mahlzeit').slice(0, 80), z, text, how: '', prep: String(m.vorbereiten || '').slice(0, 160), tags: [], kcal: Math.round(t.kcal), p: Math.round(t.p), unknown: r.unknown };
      });
      days.push({ date: d, wd, kind: dayKind(S, d), train: (profile(S).trainDays || []).includes(wd), items, kcal: items.reduce((a, b) => a + b.kcal, 0), p: items.reduce((a, b) => a + b.p, 0) });
    }
    return { week: monday, made: E.today(), src: 'ki', targets: targets(S, monday), days, tips: (w.tipps || []).slice(0, 8).map(String) };
  }

  // ---------- Import of a training history as text ----------
  // One line per exercise, for example "20.11.2026; Beinpresse; 80 kg; 10, 10, 9" or "2026-11-20 Latzug 3x10 45kg"
  // or "20.11. Brustpresse 40×12, 40×10". A line with only a date starts a new day for the following lines.
  function parseImport(S, text, today) {
    today = today || E.today();
    const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const out = [], unknown = new Set();
    let day = null;
    const dateRx = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.(?:\d{2,4})?)\s*[;,:\t]?\s*/;
    const toIso = s => {
      if (/^\d{4}/.test(s)) return s;
      const [d, m, y0] = s.split('.'); let y = y0 ? +y0 : +today.slice(0, 4);
      if (y < 100) y += 2000;
      let iso = y + '-' + String(+m).padStart(2, '0') + '-' + String(+d).padStart(2, '0');
      if (!y0 && iso > today) iso = (y - 1) + iso.slice(4);
      return iso;
    };
    for (let line of lines) {
      if (/^(datum|date)\b/i.test(line)) continue;
      const dm = line.match(dateRx);
      if (dm) { day = toIso(dm[1].replace(/\.$/, '.')); line = line.slice(dm[0].length).trim(); }
      if (!line || !day) continue;
      const cells = line.split(/\s*[;\t]\s*/);
      let name, rest;
      if (cells.length >= 2) { name = cells[0]; rest = cells.slice(1).join(' '); }
      else { const i = line.search(/\d/); if (i <= 0) continue; name = line.slice(0, i); rest = line.slice(i); }
      name = name.replace(/[,:\-–]+$/, '').trim();
      const sets = parseSets(rest);
      if (!name || !sets.length) continue;
      const id = matchExercise(S, name);
      if (!id) unknown.add(name);
      out.push({ date: day, name, id, sets });
    }
    return { rows: out, unknown: [...unknown] };
  }
  function parseSets(s) {
    s = String(s).replace(/(\d),(\d+)\s*kg/gi, '$1.$2 kg').replace(/\s+/g, ' ').toLowerCase();
    const sets = [];
    let m = s.match(/(\d+)\s*[x×]\s*(\d+)\s*(?:wdh\.?|wiederholungen)?\s*(?:@|mit|à|a)?\s*(\d+(?:[.,]\d+)?)\s*kg/);
    if (m) { for (let i = 0; i < Math.min(10, +m[1]); i++) sets.push({ kg: +m[3].replace(',', '.'), reps: +m[2] }); return sets; }
    m = s.match(/(\d+(?:[.,]\d+)?)\s*kg\s*[x×]?\s*(\d+)\s*[x×]\s*(\d+)/);
    if (m) { for (let i = 0; i < Math.min(10, +m[2]); i++) sets.push({ kg: +m[1].replace(',', '.'), reps: +m[3] }); return sets; }
    const pairs = [...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:kg)?\s*[x×]\s*(\d+)/g)];
    if (pairs.length) { pairs.slice(0, 10).forEach(p => sets.push({ kg: +p[1].replace(',', '.'), reps: +p[2] })); return sets; }
    m = s.match(/(\d+(?:[.,]\d+)?)\s*kg\s*[;,:]?\s*((?:\d+\s*[,/ ]\s*)*\d+)/);
    if (m) { m[2].split(/[,/ ]+/).filter(Boolean).slice(0, 10).forEach(r => sets.push({ kg: +m[1].replace(',', '.'), reps: +r })); return sets; }
    m = s.match(/((?:\d+\s*[,/ ]\s*)*\d+)\s*(?:wdh|wiederholungen)?\s*(?:@|mit|bei)\s*(\d+(?:[.,]\d+)?)\s*kg/);
    if (m) { m[1].split(/[,/ ]+/).filter(Boolean).slice(0, 10).forEach(r => sets.push({ kg: +m[2].replace(',', '.'), reps: +r })); return sets; }
    return sets.filter(x => x.reps > 0);
  }
  function matchExercise(S, name) {
    const n = norm(name);
    const all = entries(S, { all: true });
    let hit = all.find(c => norm(c.name) === n) || all.find(c => norm(c.where) && norm(c.where) === n);
    if (hit) return hit.id;
    const toks = n.split(' ').filter(t => t.length > 2);
    let best = null, bs = 0;
    for (const c of all) {
      const cn = norm(c.name), ct = cn.split(' ');
      let sc = toks.filter(t => ct.some(x => x.startsWith(t.slice(0, 5)) || t.startsWith(x.slice(0, 5)))).length / Math.max(toks.length, ct.length);
      if (cn.includes(n) || n.includes(cn)) sc += 0.5;
      if (sc > bs) { bs = sc; best = c; }
    }
    return bs >= 0.5 ? best.id : null;
  }
  function importRows(S, rows) {
    const byDay = {};
    rows.filter(r => r.id).forEach(r => { (byDay[r.date] = byDay[r.date] || []).push(r); });
    let n = 0;
    for (const [date, list] of Object.entries(byDay)) {
      let s = S.training.sessions.find(x => x.date === date && x.imported);
      if (!s) { s = { id: 'imp' + date.replace(/-/g, '') + Math.random().toString(36).slice(2, 5), date, plan: 'import', name: 'Aus der Studio-App', minutes: null, imported: true, entries: [] }; S.training.sessions.push(s); }
      for (const r of list) {
        const id = ensure(S, r.id);
        if (!id || s.entries.some(e => e.ex === id)) continue;
        s.entries.push({ ex: id, sets: r.sets.map(x => ({ kg: x.kg, reps: x.reps, done: true })) });
        n++;
      }
    }
    return n;
  }

  const api = { MUSCLES, MUSCLE_NAME, POSTURE, GROWTH, FOCUS, focusOf, focusState, split, balance, shareAfter, doneSets, VOL, musclesOf, kindOf, longOf, exOf, KIND_NAME, CATALOG, catId, isCatId, entries, ensure, customExercise, GROUP_OPTS,
    planAdd, planReplace, planRemove, planMove, planSets, planNew, planDelete, TEMPLATES, inPlans, tune, exHistory, summary, liveRecord, dropOf, tired, nextSet, carryOn, warmSet, areaOf, setsOf, planSecs, pace, fit, restSecs, recovery, planHeavy, homeNext, homeKind, REC, sessionTime, sessionSecs: secsOf, history, volume, volState, alternatives, tips, applyFill, weightTrend,
    DEFAULT_PROFILE, profile, targets, RECIPES, SLOTS, zText, macros, weekPlan, shopList, prepList, timing, dayKind, gymDay,
    aiContext, AI_MODELS, aiSystem, aiUserText, aiParse, applyChange, weekFromAi, parseImport, parseSets, matchExercise, importRows, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Gym = api;
})(typeof window !== 'undefined' ? window : globalThis);
