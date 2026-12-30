/* Chris OS – Dehnen und Mobilität (2.32, K84 bis K86): Zonen, Übungen, Bedarf je Zone aus gehaltenen Minuten und Kraftsätzen,
   zwei Schwerpunkte für sechs Wochen, Einheiten nach Art und Minuten, Eintrag nur mit dem, was gehalten wurde.
   Die Figur zu jeder Übung zeichnet pose.js. Läuft im Browser (window.Mob) und in Node (require). */
(function (root) {
  'use strict';
  const E = root.Engine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const G = () => root.Gym || (typeof require !== 'undefined' ? require('./gym.js') : null);

  // ---------- Zones ----------
  // reg: places on the body map that take the zone out for the day when they hurt
  const ZONES = [
    { k: 'hueft', l: 'Hüftbeuger', reg: ['huefte'] },
    { k: 'brust', l: 'Brust und vordere Schulter', s: 'Brust', reg: ['brust', 'schulter'] },
    { k: 'bws', l: 'Brustwirbelsäule', reg: ['oberer_ruecken'] },
    { k: 'nacken', l: 'Nacken', reg: ['nacken', 'hals'] },
    { k: 'gesaess', l: 'Gesäß und Hüftdrehung', s: 'Gesäß', reg: ['gesaess'] },
    { k: 'beinrueck', l: 'Beinrückseite', reg: ['oberschenkel'] },
    { k: 'wade', l: 'Wade und Sprunggelenk', s: 'Wade', reg: ['wade', 'ferse', 'fuss'] }
  ];
  const zone = k => ZONES.find(z => z.k === k) || null;
  const zoneName = k => { const z = zone(k); return z ? z.s || z.l : ''; };
  // Minutes per side and week: from 10 on more brings hardly anything (Ingram 2025); 4 is a goal of our own, within reach with three sessions
  const AIM = { low: 4, high: 10 };
  // Strength sets per week that take a zone through its length under load; from here on it counts as covered (own setting, like "little" in the trainer)
  const COVER = 6;
  const FOCUS_DAYS = 42;

  // ---------- Exercises ----------
  // art: halten (held stretch), bewegen (dynamic), kraft (strengthening), ruhe (winding down). lvl: 1 or 2. pos: 0 standing, 1 kneeling,
  // 2 sitting, 3 lying. sd: what the left side means; the right side swaps the words. b: works in the office without a mat.
  // sn: name for the voice, where it would stumble over English. r: more places that must not hurt. cue: on the screen, say: for the voice, e: the easier way.
  const X = (id, n, z, art, lvl, pos, sec, sd, ort, cue, say, o) => Object.assign({ id, n, z, art, lvl, pos, sec, sd: sd || '', ort, cue, say: say || cue, e: '', r: [] }, o || {});
  const EX = [
    X('hueftbeuger', 'Hüftbeuger im Halbkniestand', 'hueft', 'halten', 1, 1, 45, 'Linkes Knie am Boden', 'Matte', 'Po des hinteren Beins anspannen, Becken einrollen, dann langsam nach vorn. Du spürst es vorn an der Hüfte.', 'Po anspannen, Becken einrollen, langsam nach vorn.', { e: 'Kissen unter das Knie und nur so weit nach vorn, dass es angenehm zieht.', r: ['knie'] }),
    X('hueft_arm', 'Halbkniestand mit Arm nach oben', 'hueft', 'halten', 1, 1, 45, 'Linkes Knie am Boden, linker Arm oben', 'Matte', 'Po anspannen, den Arm lang nach oben strecken und leicht zur anderen Seite neigen.', 'Arm lang nach oben, leicht zur anderen Seite neigen.', { e: 'Hand an der Hüfte lassen und nur das Becken einrollen.', r: ['knie', 'schulter'] }),
    X('hueft_sofa', 'Hüftbeuger mit Fuß am Sofa', 'hueft', 'halten', 2, 1, 45, 'Linker Fuß am Sofa', 'Sofa und Kissen', 'Knie auf ein Kissen dicht vor das Sofa, Fußrücken auf die Sitzkante. Po anspannen und den Oberkörper langsam aufrichten.', 'Po anspannen und langsam aufrichten.', { e: 'Hände auf dem vorderen Knie lassen und weniger weit aufrichten.', r: ['knie'] }),
    X('hueft_stand', 'Hüftbeuger in Schrittstellung', 'hueft', 'halten', 1, 0, 30, 'Linker Fuß hinten', 'im Stehen', 'Großer Schritt, die hintere Ferse darf hoch. Po des hinteren Beins anspannen, Becken einrollen.', 'Po anspannen, Becken einrollen.', { b: 1, e: 'Kleinerer Schritt, eine Hand an Wand oder Tisch.' }),

    X('tuer', 'Brustdehnung im Türrahmen', 'brust', 'halten', 1, 0, 45, 'Linker Unterarm am Rahmen', 'Türrahmen', 'Ellbogen auf Schulterhöhe, einen Schritt nach vorn und den Oberkörper sanft wegdrehen.', 'Ellbogen auf Schulterhöhe, Oberkörper sanft wegdrehen.', { e: 'Ellbogen etwas tiefer, kleinerer Schritt.' }),
    X('rolle', 'Auf der Handtuchrolle', 'brust', 'halten', 1, 3, 60, '', 'Matte und Handtuch', 'Handtuch eng einrollen und längs unter die Wirbelsäule legen, der Kopf liegt mit auf. Arme zur Seite sinken lassen.', 'Arme zur Seite sinken lassen, Handflächen nach oben.', { e: 'Dünnere Rolle, Knie aufstellen, Kissen unter die Unterarme.' }),
    X('tuer2', 'Beide Arme im Türrahmen', 'brust', 'halten', 2, 0, 60, '', 'Türrahmen', 'Beide Unterarme an den Rahmen, einen Schritt nach vorn, bis es in der Brust zieht. Nicht ins Hohlkreuz fallen.', 'Einen Schritt nach vorn, bis es in der Brust zieht.', { e: 'Ellbogen unter Schulterhöhe.' }),
    X('haende', 'Hände hinter dem Rücken', 'brust', 'halten', 1, 0, 30, '', 'im Stehen oder Sitzen', 'Hände hinter dem Rücken verschränken, Schultern nach hinten unten, Arme langsam anheben.', 'Schultern nach hinten unten, Arme langsam anheben.', { b: 1, e: 'Statt der Hände ein Tuch oder einen Gürtel greifen.' }),

    X('thorax', 'Drehen im Vierfüßlerstand', 'bws', 'halten', 1, 1, 45, 'Linke Hand am Hinterkopf', 'Matte', 'Den Ellbogen zur Decke aufdrehen und oben bleiben. Mit jedem Ausatmen etwas weiter, das Becken bleibt still.', 'Ellbogen zur Decke und oben bleiben, Becken still.', { e: 'Gesäß Richtung Fersen setzen, das entlastet den Arm.', r: ['knie', 'schulter', 'hand'] }),
    X('buch', 'Buchöffner in Seitlage', 'bws', 'halten', 1, 3, 45, 'Auf der rechten Seite, linker Arm öffnet', 'Matte', 'Knie angewinkelt übereinander, den oberen Arm weit nach hinten öffnen. Der Blick folgt der Hand, die Knie bleiben liegen.', 'Oberen Arm weit nach hinten öffnen, Knie bleiben liegen.', { e: 'Kissen zwischen die Knie, Hand auf die Rippen legen.', r: ['schulter'] }),
    X('nadel', 'Nadelöhr', 'bws', 'halten', 2, 1, 45, 'Rechter Arm geht unter dem Körper durch', 'Matte', 'Aus dem Vierfüßlerstand den Arm unter dem Körper durchschieben, Schulter und Kopf ablegen, ruhig weiteratmen.', 'Arm durchschieben, Schulter und Kopf ablegen.', { e: 'Kopf auf ein Kissen legen.', r: ['knie', 'schulter', 'nacken'] }),
    X('lehne', 'Strecken über die Stuhllehne', 'bws', 'halten', 1, 2, 30, '', 'Stuhl', 'Hände an den Hinterkopf, den oberen Rücken über die Lehne strecken, Bauch leicht angespannt.', 'Oberen Rücken sanft über die Lehne strecken.', { b: 1, e: 'Nur so weit, dass du ruhig weiteratmen kannst.', r: ['nacken', 'unterer_ruecken'] }),
    X('drehung', 'Liegende Drehung', 'bws', 'halten', 1, 3, 45, 'Knie nach links', 'Matte', 'Auf dem Rücken beide Knie zur Seite sinken lassen. Schultern bleiben liegen, Blick zur anderen Seite.', 'Knie zur Seite sinken lassen, Schultern bleiben liegen.', { e: 'Kissen unter die Knie legen.', r: ['unterer_ruecken'] }),
    X('katzekuh', 'Katze-Kuh', 'bws', 'bewegen', 1, 1, 45, '', 'Matte', 'Im Vierfüßlerstand den Rücken rund und wieder lang machen, im Rhythmus des Atems.', 'Rücken rund und wieder lang, im Rhythmus des Atems.', { r: ['knie', 'hand'] }),

    X('nackenseite', 'Nacken seitlich', 'nacken', 'halten', 1, 2, 45, 'Ohr zur rechten Schulter', 'im Sitzen oder Stehen', 'Kopf zur Seite neigen, die andere Schulter sanft nach unten schieben. Nicht am Kopf ziehen.', 'Kopf zur Seite neigen, andere Schulter nach unten.', { b: 1, e: 'Weniger weit neigen, die Schulter einfach hängen lassen.' }),
    X('nackendreh', 'Kopf drehen und halten', 'nacken', 'halten', 1, 2, 45, 'Kopf nach rechts', 'im Sitzen oder Stehen', 'Kinn langsam über die Schulter drehen und dort bleiben, die Schultern bleiben unten.', 'Kinn über die Schulter drehen, Schultern bleiben unten.', { b: 1, e: 'Nur so weit drehen, wie es ohne Druck geht.' }),
    X('trapez', 'Nacken diagonal', 'nacken', 'halten', 2, 2, 45, 'Nase zur rechten Achsel', 'im Sitzen oder Stehen', 'Kopf schräg nach vorn sinken lassen, die Hand liegt nur leicht auf dem Hinterkopf.', 'Kopf schräg nach vorn sinken lassen, Hand nur leicht auflegen.', { b: 1, e: 'Hand weglassen.' }),

    X('vier', 'Die Vier im Liegen', 'gesaess', 'halten', 1, 3, 45, 'Linker Knöchel auf dem rechten Knie', 'Matte', 'Auf dem Rücken den Knöchel aufs andere Knie legen, dessen Oberschenkel greifen und sanft heranziehen.', 'Oberschenkel greifen und sanft heranziehen.', { e: 'Fuß am Boden lassen und nur das Knie sanft wegschieben.', r: ['knie', 'huefte'] }),
    X('schmetterling', 'Schmetterling', 'gesaess', 'halten', 1, 2, 60, '', 'Matte', 'Im Sitzen die Fußsohlen aneinander, Knie sinken lassen, Rücken lang.', 'Knie sinken lassen, Rücken lang.', { e: 'Auf ein Kissen setzen, die Füße weiter weg.', r: ['knie', 'huefte'] }),
    X('taube', 'Taube', 'gesaess', 'halten', 2, 1, 45, 'Linkes Bein vorn', 'Matte', 'Vorderes Bein angewinkelt ablegen, hinteres lang nach hinten. Oberkörper langsam nach vorn sinken lassen.', 'Oberkörper langsam nach vorn sinken lassen.', { e: 'Kissen unter das vordere Gesäß. Spürst du das Knie, nimm die Vier im Liegen.', r: ['knie', 'huefte'] }),
    X('vier_sitz', 'Die Vier im Sitzen', 'gesaess', 'halten', 1, 2, 30, 'Linker Knöchel auf dem rechten Knie', 'Stuhl', 'Mit geradem Rücken langsam nach vorn lehnen, bis es im Gesäß zieht.', '', { b: 1, e: 'Aufrecht bleiben und das Knie nur sinken lassen.', r: ['knie', 'huefte'] }),
    X('wechsel90', 'Knie von Seite zu Seite', 'gesaess', 'bewegen', 1, 2, 40, '', 'Matte', 'Im Sitzen die Füße weit aufstellen und beide Knie langsam von einer Seite zur anderen legen.', 'Beide Knie langsam von einer Seite zur anderen legen.', { r: ['knie', 'huefte'] }),

    X('hamstring', 'Beinrückseite im Liegen', 'beinrueck', 'halten', 1, 3, 45, 'Linkes Bein oben', 'Matte und Handtuch', 'Handtuch um den Fuß legen und das gestreckte Bein sanft heranziehen.', 'Gestrecktes Bein sanft heranziehen.', { e: 'Knie leicht beugen, das andere Bein aufstellen.' }),
    X('ferse_stuhl', 'Ferse auf dem Stuhl', 'beinrueck', 'halten', 1, 0, 45, 'Linke Ferse auf dem Stuhl', 'Stuhl', 'Knie fast gestreckt, mit geradem Rücken aus der Hüfte nach vorn beugen.', '', { b: 1, e: 'Niedrigere Stufe nehmen oder das Knie mehr beugen.' }),
    X('vorbeuge', 'Vorbeuge im Sitzen', 'beinrueck', 'halten', 2, 2, 60, '', 'Matte', 'Mit gestreckten Beinen aus der Hüfte nach vorn beugen, der Rücken bleibt lang.', '', { e: 'Auf ein Kissen setzen, Knie leicht beugen.', r: ['unterer_ruecken'] }),

    X('wade', 'Wade an der Wand', 'wade', 'halten', 1, 0, 45, 'Linker Fuß hinten', 'Wand', 'Hinteres Knie gestreckt, Ferse am Boden. Becken Richtung Wand schieben.', 'Ferse am Boden, Becken Richtung Wand.', { b: 1, e: 'Kleinerer Schritt.' }),
    X('wade_knie', 'Tiefe Wade an der Wand', 'wade', 'halten', 1, 0, 45, 'Linker Fuß hinten', 'Wand', 'Das hintere Knie beugen, die Ferse bleibt am Boden. Es zieht tiefer in der Wade.', 'Hinteres Knie beugen, Ferse bleibt am Boden.', { b: 1, e: 'Fuß näher an die Wand stellen.', r: ['knie'] }),
    X('hocke', 'Tiefe Hocke halten', 'wade', 'halten', 2, 0, 45, '', 'im Stehen', 'Fersen am Boden, Ellbogen innen an den Knien, Rücken lang.', '', { e: 'Am Türrahmen festhalten oder ein Buch unter die Fersen legen.', r: ['knie', 'huefte'] }),
    X('knie_wand', 'Knie zur Wand', 'wade', 'bewegen', 1, 1, 30, 'Linkes Knie zur Wand', 'Wand', 'Im Halbkniestand das Knie langsam zur Wand schieben und zurück, die Ferse bleibt am Boden.', 'Knie langsam zur Wand und zurück, Ferse bleibt unten.', { r: ['knie'] }),

    X('wandengel', 'Wandengel', '', 'kraft', 1, 0, 45, '', 'Wand', 'Po, Rücken und Hinterkopf an der Wand, Arme langsam hoch und runter schieben.', 'Arme an der Wand langsam hoch und runter schieben.', { r: ['schulter', 'oberer_ruecken'] }),
    X('yheben', 'Y-Heben in Bauchlage', '', 'kraft', 1, 3, 45, '', 'Matte', 'Stirn auf dem Handtuch, Arme als Y nach vorn, Daumen nach oben. Arme langsam anheben und senken.', 'Arme als Y langsam anheben und senken, Daumen nach oben.', { r: ['schulter', 'oberer_ruecken', 'nacken'] }),
    X('bridge', 'Glute Bridge', '', 'kraft', 1, 3, 45, '', 'Matte', 'Auf dem Rücken, Füße aufgestellt. Becken einrollen, Po anspannen, langsam heben und senken.', 'Po anspannen, Becken langsam heben und senken.', { sn: 'Becken heben', r: ['unterer_ruecken', 'gesaess'] }),
    X('deadbug', 'Dead Bug', '', 'kraft', 1, 3, 45, '', 'Matte', 'Arme und Knie oben. Gegenüberliegenden Arm und Bein langsam senken, der untere Rücken bleibt am Boden.', 'Gegenüberliegenden Arm und Bein langsam senken.', { sn: 'Käfer auf dem Rücken', r: ['unterer_ruecken', 'huefte'] }),
    X('kinn', 'Kinn zurückschieben', 'nacken', 'kraft', 1, 2, 30, '', 'im Sitzen oder Stehen', 'Leichtes Doppelkinn machen, Blick geradeaus, kurz halten und lösen.', 'Kinn gerade zurückschieben, kurz halten, lösen.', { b: 1, r: ['nacken'] }),
    X('kurzfuss', 'Kurzfuß', '', 'kraft', 1, 2, 30, 'Linker Fuß', 'barfuß, im Sitzen oder Stehen', 'Zehen lang lassen, Fußballen Richtung Ferse ziehen. Das Gewölbe hebt sich, kurz halten.', 'Fußballen Richtung Ferse ziehen, kurz halten.', { r: ['fuss', 'ferse'] }),
    X('schulterblatt', 'Schulterblätter zurück und runter', '', 'kraft', 1, 0, 30, '', 'im Stehen oder Sitzen', 'Als würdest du sie in die Gesäßtaschen schieben, kurz halten und lösen.', 'Schulterblätter nach hinten unten, kurz halten, lösen.', { b: 1, r: ['schulter', 'oberer_ruecken'] }),
    X('wadenheben', 'Wadenheben', '', 'kraft', 1, 0, 30, '', 'im Stehen', 'Langsam auf die Zehen und zurück, Druck über den Großzehenballen.', 'Langsam auf die Zehen und zurück.', { b: 1, r: ['wade', 'fuss', 'ferse'] }),

    X('worlds', 'Weltbeste Dehnung', 'hueft', 'bewegen', 1, 1, 40, 'Linker Fuß vorn', 'Matte', 'Großer Ausfallschritt, die äußere Hand innen neben den Fuß, den anderen Arm langsam zur Decke aufdrehen.', 'Arm langsam zur Decke aufdrehen und zurück.', { r: ['knie', 'huefte', 'hand', 'schulter'] }),
    X('beinpendel', 'Beinpendel', 'hueft', 'bewegen', 1, 0, 25, 'Linkes Bein schwingt', 'Wand', 'An der Wand festhalten, Bein locker vor und zurück schwingen.', 'Bein locker vor und zurück schwingen.', { r: ['huefte'] }),
    X('hueftkreis', 'Hüftkreisen im Stand', 'gesaess', 'bewegen', 1, 0, 30, '', 'im Stehen', 'Hände an die Hüfte, große, langsame Kreise in beide Richtungen.', '', { r: ['huefte', 'unterer_ruecken'] }),
    X('armkreis', 'Armkreisen rückwärts', 'brust', 'bewegen', 1, 0, 30, '', 'im Stehen', 'Große Kreise, Schultern weg von den Ohren.', '', { r: ['schulter'] }),
    X('seitschritt', 'Seitlicher Ausfallschritt', 'gesaess', 'bewegen', 1, 0, 25, 'Gewicht nach links', 'im Stehen', 'Breiter Stand, Gewicht langsam auf ein Bein verlagern, das andere bleibt gestreckt.', 'Gewicht langsam auf ein Bein verlagern und zurück.', { r: ['knie', 'huefte'] }),

    X('kind', 'Kindhaltung', '', 'ruhe', 1, 1, 60, '', 'Matte', 'Gesäß zu den Fersen, Arme lang nach vorn, ruhig in den Rücken atmen.', '', { r: ['knie'] }),
    X('atmung', 'Ruhige Atmung', '', 'ruhe', 1, 3, 45, '', 'Matte', 'Eine Hand auf dem Bauch. Vier Sekunden ein, sechs Sekunden aus.', 'Vier Sekunden ein, sechs Sekunden aus.')
  ];
  const BY = Object.fromEntries(EX.map(x => [x.id, x]));
  const ex = id => BY[id] || null;
  // "Linkes Knie am Boden" and "Rechtes Knie am Boden": every left becomes right and the other way round
  const WORD = { Link: 'Recht', link: 'recht', Recht: 'Link', recht: 'link' };
  const swapSide = s => String(s || '').replace(/([Ll]ink|[Rr]echt)(?=s|e)/g, m => WORD[m]);
  const sideText = (id, s) => { const x = ex(id); return x && x.sd && s != null ? (s ? swapSide(x.sd) : x.sd) : ''; };
  // What strengthens the other side of a stretched zone; the nearest position wins, then the longest unused
  const PART = { hueft: ['bridge', 'deadbug'], brust: ['wandengel', 'yheben'], bws: ['yheben', 'wandengel'], nacken: ['kinn', 'schulterblatt'], gesaess: ['bridge'], beinrueck: ['bridge'], wade: ['kurzfuss', 'wadenheben'] };

  // ---------- State ----------
  // S.mob = { focus: { zones, from, own }, level: { zone: 1|2 }, last: { exercise: day }, out: { zone: day }, prefs: { voice, gap, min }, active }
  function ensure(S) {
    const m = S.mob = S.mob || {};
    ['level', 'last', 'out', 'prefs'].forEach(k => { m[k] = m[k] || {}; });
    return m;
  }
  const M = S => S.mob || {};
  const levelOf = (S, z) => (M(S).level || {})[z] === 2 ? 2 : 1;

  // ---------- Strength sets that lengthen a zone ----------
  function strength(S, today) {
    const gym = G(), by = Object.fromEntries(ZONES.map(z => [z.k, 0])), from = E.addDays(today, -27);
    const ses = ((S.training || {}).sessions || []).filter(s => s.date >= from && s.date <= today);
    const exOf = id => S.training.exercises[id];
    const add = (id, n) => { const x = exOf(id); if (x) gym.longOf(x).forEach(z => { if (by[z] != null) by[z] += n; }); };
    if (ses.length >= 2) {
      // Per week since the first of these sessions; a set with body weight only does not count (Alizadeh 2023)
      const weeks = Math.max(1, (E.diffDays(ses.reduce((a, s) => (s.date < a ? s.date : a), today), today) + 1) / 7);
      ses.forEach(s => s.entries.forEach(e => { const x = exOf(e.ex); if (x) add(e.ex, e.sets.filter(t => t.done !== false && +t.reps > 0 && (+t.kg > 0 || gym.kindOf(x) !== 'koerper')).length); }));
      Object.keys(by).forEach(k => { by[k] = Math.round(by[k] / weeks * 10) / 10; });
      return { by, src: 'done', n: ses.length };
    }
    const plans = E.rotation(S), per = Math.max(1, ((S.settings || {}).goals || {}).gym || 2) / Math.max(1, plans.length);
    plans.forEach(p => p.items.filter(it => !it.optional).forEach(it => { const x = exOf(it.ex); if (x && gym.kindOf(x) !== 'koerper') add(it.ex, gym.setsOf(S, it) * per); }));
    Object.keys(by).forEach(k => { by[k] = Math.round(by[k] * 10) / 10; });
    return { by, src: 'plan', n: ses.length };
  }

  // ---------- Held minutes ----------
  // Seconds per zone, left and right, in the last seven days
  function held(S, today, days) {
    const from = E.addDays(today, 1 - (days || 7)), out = Object.fromEntries(ZONES.map(z => [z.k, [0, 0]]));
    ((S.training || {}).routineLog || []).forEach(r => { if (r.z && r.date >= from && r.date <= today) Object.entries(r.z).forEach(([k, v]) => { if (out[k]) { out[k][0] += +v[0] || 0; out[k][1] += +v[1] || 0; } }); });
    return out;
  }
  const perSide = v => (v[0] + v[1]) / 120; // minutes per side
  // Sessions of the last seven days without minutes per zone (from the timer before 2.32): nobody may claim there was nothing
  const unzoned = (S, today) => ((S.training || {}).routineLog || []).filter(r => !r.z && (r.id === 'dehnen' || r.id === 'haltung') && r.date >= E.addDays(today, -6) && r.date <= today).length;
  // Everything about the zones in one place: minutes, sets, covered, focus
  function need(S, today) {
    const h = held(S, today), st = strength(S, today), F = focus(S, today, st);
    return ZONES.map(z => ({ k: z.k, l: z.l, s: z.s || z.l, secs: h[z.k], min: perSide(h[z.k]), sets: st.by[z.k], covered: st.by[z.k] >= COVER, focus: F.zones.includes(z.k), src: st.src }));
  }

  // ---------- Focus ----------
  // Until the mobility check (2.33) comes: hip flexors and chest, unless strength training already covers them; then the next in line
  const ORDER = ['hueft', 'brust', 'bws', 'nacken', 'wade', 'gesaess', 'beinrueck'];
  function autoFocus(S, today, st) {
    const by = (st || strength(S, today)).by;
    return ORDER.filter(k => !(by[k] >= COVER)).concat(ORDER.filter(k => by[k] >= COVER)).slice(0, 2);
  }
  // Own choice stays until it is changed; the automatic one is looked at again after six weeks
  function focus(S, today, st) {
    const f = M(S).focus;
    if (f && Array.isArray(f.zones) && f.zones.length) {
      const age = E.diffDays(f.from, today), old = age >= FOCUS_DAYS;
      if (f.own || !old) return { zones: f.zones.filter(zone), from: f.from, own: !!f.own, week: Math.floor(Math.max(0, age) / 7) + 1, old };
    }
    return { zones: autoFocus(S, today, st), from: today, own: false, week: 1, old: false };
  }
  function setFocus(S, zones, today) { ensure(S).focus = { zones: zones.filter(zone).slice(0, 2), from: today, own: true }; }
  // The first session fixes the automatic choice, so that it does not change from week to week
  function keepFocus(S, today) { const F = focus(S, today), m = ensure(S); if (!F.own && (!m.focus || m.focus.own || F.from !== m.focus.from)) m.focus = { zones: F.zones, from: F.from, own: false }; }

  // ---------- What hurts today ----------
  function pain(S, day) {
    const sym = ((((S.health || {}).days || {})[day]) || {}).sym || {};
    return Object.keys(sym).filter(k => sym[k] && k.startsWith('bm:')).map(k => k.slice(3));
  }
  const hits = (list, stems) => list.some(p => stems.some(s => p === s || p.startsWith(s + '_')));
  const zoneOut = (S, day, k, hurt) => (M(S).out || {})[k] === day || hits(hurt || pain(S, day), zone(k).reg);
  const blocked = (S, day, x, hurt) => (x.z && x.art !== 'kraft' && zoneOut(S, day, x.z, hurt)) || hits(hurt, x.r);

  // ---------- Time ----------
  const GAP = { first: 12, item: 10, side: 5, turn: 4 };
  const slow = S => (M(S).prefs || {}).gap === 'lang' ? 1.8 : 1;
  // Steps of a session: item i, round r, side s (0 left, 1 right, null both), seconds, time before it to change position
  function steps(items, f) {
    const out = []; f = f || 1;
    items.forEach((it, i) => {
      const x = ex(it.ex), sides = it.side ? [0, 1] : [null], prev = i ? ex(items[i - 1].ex) : null;
      for (let r = 0; r < it.n; r++) sides.forEach((s, j) => {
        const first = !r && !j;
        out.push({ i, r, s, sec: it.sec, gap: Math.round((first ? (i ? GAP.item + (x && prev && Math.max(x.pos, prev.pos) === 3 && Math.abs(x.pos - prev.pos) >= 2 ? GAP.turn : 0) : GAP.first) : GAP.side) * f) });
      });
    });
    return out;
  }
  const secs = (items, f) => steps(items, f).reduce((t, s) => t + s.sec + s.gap, 0);
  const minutes = (items, f) => Math.max(1, Math.round(secs(items, f) / 60));

  // ---------- Building a session ----------
  const item = (id, n, sec) => { const x = ex(id); return { ex: id, n: n || 1, sec: sec || x.sec, side: !!x.sd }; };
  const lastOf = (S, id) => (M(S).last || {})[id] || '';
  // Candidates of a zone, longest unused first; a new level comes first
  function choices(S, z, o) {
    const lv = o.gentle ? 1 : levelOf(S, z);
    return EX.filter(x => x.z === z && x.art === 'halten' && x.lvl <= lv && !!o.office === !!(o.office && x.b) && (o.office || !onlyOffice(x)) && !blocked(S, o.day, x, o.hurt))
      .map((x, i) => ({ x, i })).sort((a, b) => (lastOf(S, a.x.id) < lastOf(S, b.x.id) ? -1 : lastOf(S, a.x.id) > lastOf(S, b.x.id) ? 1 : b.x.lvl - a.x.lvl || a.i - b.i)).map(c => c.x);
  }
  // Short standing versions for the office; at home there is a better one for each of them
  const onlyOffice = x => ['hueft_stand', 'haende', 'lehne', 'vier_sitz'].includes(x.id);
  const pick = (list, n) => (list.length ? list[(n || 0) % list.length] : null);
  function partner(S, x, o) {
    const L = (PART[x.z] || []).map(ex).filter(p => !blocked(S, o.day, p, o.hurt) && !(o.used || []).includes(p.id));
    return L.sort((a, b) => Math.abs(a.pos - x.pos) - Math.abs(b.pos - x.pos) || (lastOf(S, a.id) < lastOf(S, b.id) ? -1 : lastOf(S, a.id) > lastOf(S, b.id) ? 1 : 0))[0] || null;
  }
  /* o: { day, art: halten|bewegen|buero, min, zones, n (another choice), gentle }
     Holding: per zone the stretch, then the other side is strengthened; standing first, lying last, breathing at the end. */
  function build(S, o) {
    o = Object.assign({ art: 'halten', min: 10, n: 0 }, o); o.hurt = pain(S, o.day);
    const f = slow(S), F = focus(S, o.day), own = !!(o.zones && o.zones.length), want = own ? o.zones.filter(zone) : F.zones;
    const out = want.filter(k => zoneOut(S, o.day, k, o.hurt)), zones = want.filter(k => !out.includes(k));
    // A zone that is out for today is replaced by the next one that needs it
    const next = need(S, o.day).filter(z => !want.includes(z.k) && !zoneOut(S, o.day, z.k, o.hurt)).sort((a, b) => a.covered - b.covered || a.min - b.min || ORDER.indexOf(a.k) - ORDER.indexOf(b.k)).map(z => z.k);
    if (!own) while (zones.length < 2 && next.length) zones.push(next.shift());
    if (!zones.length && next.length) zones.push(next.shift());
    const res = o.art === 'buero' ? office(S, o, zones, next, f) : o.art === 'bewegen' ? moving(S, o, zones, f) : holding(S, o, zones, next, own, f);
    const used = [...new Set(res.map(it => ex(it.ex)).filter(x => x.z && x.art !== 'kraft').map(x => x.z))];
    return { items: res, secs: secs(res, f), min: minutes(res, f), zones: zones.filter(k => used.includes(k)).concat(used.filter(k => !zones.includes(k))), out, art: o.art, want: o.min };
  }
  function holding(S, o, zones, next, own, f) {
    const goal = o.min * 60, h = held(S, o.day), blocks = [], used = [];
    let zs = zones.slice().sort((a, b) => perSide(h[a]) - perSide(h[b])); // the one that is further behind first
    if (o.min <= 3) zs = zs.slice(0, 1);
    const rounds = o.min >= 10 || zs.length === 1 ? 2 : 1;
    const add = (z, n) => { const x = pick(choices(S, z, o).filter(c => !used.includes(c.id)), o.n); if (!x) return null; used.push(x.id); const b = { z, x, items: [item(x.id, n)] }; blocks.push(b); return b; };
    // Standing, kneeling, sitting, lying: no getting up in between, and the strengthening still follows its stretch
    const flat = () => blocks.slice().sort((a, b) => a.x.pos - b.x.pos).flatMap(b => b.items).map((it, i) => ({ it, i })).sort((a, b) => ex(a.it.ex).pos - ex(b.it.ex).pos || a.i - b.i).map(o2 => o2.it).concat(end);
    const end = [], total = () => secs(flat(), f), fits = (n, slack) => total() + n <= goal + (slack == null ? 25 : slack);
    zs.forEach(z => add(z, rounds));
    // Strengthening after the stretch: one with five minutes, one per zone from ten
    if (o.min >= 5 && !o.gentle) blocks.slice(0, o.min >= 10 ? 2 : 1).forEach(b => { const p = partner(S, b.x, Object.assign({ used }, o)); if (p) { used.push(p.id); b.items.push(item(p.id)); } });
    const br = ex('atmung'); if (o.min >= 5) end.push(item('atmung', 1, o.min >= 15 ? 60 : br.sec));
    // Too long (many zones, much time between): first fewer rounds, then fewer zones
    const over = f > 1 ? 72 : 32;
    while (total() > goal + over && blocks.some(b => b.items[0].n > 1)) blocks.filter(b => b.items[0].n > 1).pop().items[0].n--;
    while (total() > goal + over + 12 && blocks.length > 1) blocks.pop();
    if (!end.length && fits(br.sec + GAP.item)) end.push(item('atmung'));
    // Time left: another round where it is short, the next zone, then something calm to finish
    const more = own ? [] : next.slice();
    for (let guard = 0; guard < 8; guard++) {
      const thin = blocks.find(b => b.items[0].n < 2 && fits((b.x.sd ? 2 : 1) * (b.items[0].sec + GAP.side)));
      if (thin) { thin.items[0].n++; continue; }
      const z = o.min >= 10 ? more.shift() : more.splice(0).length && null;
      if (z) { const x = choices(S, z, o)[0], n = x ? (x.sd ? 2 : 1) : 0, c = x ? n * (x.sec + GAP.side) + GAP.item : 1e9; if (fits(c * 2 - GAP.item)) { add(z, 2); continue; } if (fits(c)) { add(z, 1); continue; } }
      if (more.length) continue;
      // Zones of his own choice: a second exercise for them, then a third round; nothing else gets in
      const two = own && blocks.map(b => ({ z: b.z, x: choices(S, b.z, o).find(c => !used.includes(c.id)) })).find(c => c.x && blocks.filter(b => b.z === c.z).length < 2 && fits((c.x.sd ? 2 : 1) * (c.x.sec + GAP.side) + GAP.item));
      if (two) { used.push(two.x.id); blocks.push({ z: two.z, x: two.x, items: [item(two.x.id)] }); continue; }
      const b3 = blocks.find(b => b.items[0].n < 3 && fits((b.x.sd ? 2 : 1) * (b.items[0].sec + GAP.side)));
      if (!b3) break;
      b3.items[0].n++;
    }
    ['kind', 'schmetterling', 'drehung'].forEach(id => { const x = ex(id); if (end.length && !(own && x.z && !zones.includes(x.z)) && !used.includes(id) && !blocked(S, o.day, x, o.hurt) && fits((x.sd ? 2 * (x.sec + GAP.side) : x.sec) + GAP.item)) { used.push(id); end.unshift(item(id)); } });
    return flat();
  }
  // Dynamic, from the floor to standing: for the morning or before sport
  function moving(S, o, zones, f) {
    const goal = o.min * 60, pool = EX.filter(x => x.art === 'bewegen' && !blocked(S, o.day, x, o.hurt));
    const rank = pool.map((x, i) => ({ x, i, s: (zones.includes(x.z) ? 2 : 0) + (x.id === 'katzekuh' ? 1 : 0) })).sort((a, b) => b.s - a.s || (lastOf(S, a.x.id) < lastOf(S, b.x.id) ? -1 : lastOf(S, a.x.id) > lastOf(S, b.x.id) ? 1 : a.i - b.i)).map(r => r.x);
    const LINE = ['katzekuh', 'wechsel90', 'worlds', 'knie_wand', 'hueftkreis', 'armkreis', 'beinpendel', 'seitschritt'];
    const sorted = L => L.slice().sort((a, b) => LINE.indexOf(a.ex) - LINE.indexOf(b.ex));
    let L = [];
    const rot = o.n ? rank.slice(o.n % rank.length).concat(rank.slice(0, o.n % rank.length)) : rank;
    rot.forEach(x => { const t = sorted(L.concat([item(x.id)])); if (secs(t, f) <= goal + 25) L = t; });
    for (let g = 0; g < 10; g++) { const it = L.filter(a => a.n < 2).find(a => secs(L.map(b => (b === a ? Object.assign({}, b, { n: b.n + 1 }) : b)), f) <= goal + 20); if (!it) break; it.n++; }
    return L;
  }
  // Office break: standing or on the chair, about three minutes, quiet
  function office(S, o, zones, next, f) {
    const goal = Math.max(2, Math.min(5, o.min || 3)) * 60, used = [], L = [], O = Object.assign({}, o, { office: 1 });
    const st = pick(['schulterblatt', 'kinn', 'wadenheben'].map(ex).filter(x => !blocked(S, o.day, x, o.hurt)).sort((a, b) => (lastOf(S, a.id) < lastOf(S, b.id) ? -1 : lastOf(S, a.id) > lastOf(S, b.id) ? 1 : 0)), o.n);
    if (st) { L.push(item(st.id, 1, 30)); used.push(st.id); }
    zones.concat(['nacken', 'bws'].filter(k => !zones.includes(k)), next).filter((k, i, a) => a.indexOf(k) === i && !zoneOut(S, o.day, k, o.hurt)).forEach(z => {
      const x = pick(choices(S, z, O).filter(c => !used.includes(c.id)), o.n); if (!x) return;
      const it = item(x.id, 1, 30); if (secs(L.concat([it]), f) <= goal + 20) { L.push(it); used.push(x.id); }
    });
    return L.sort((a, b) => ex(a.ex).pos - ex(b.ex).pos);
  }

  // ---------- Fixed routines from the training data ----------
  // Estimated time from a dose text: "10×" about 3 s per repetition, "10× 5 s" = 50 s, "12×, oben 2 s" = 48 s, "30 s je Seite" = 30 s per side
  function doseSec(dose) {
    const reps = /(\d+)\s*×/.exec(dose), hold = /(\d+)\s*s\b/.exec(dose);
    if (reps && hold) return Math.max(20, /oben/.test(dose) ? +reps[1] * (+hold[1] + 2) : +reps[1] * +hold[1]);
    if (hold) return +hold[1];
    if (reps) return Math.max(20, +reps[1] * 3);
    return 40;
  }
  const NAMES = [[/wandengel/, 'wandengel'], [/dead ?bug/, 'deadbug'], [/bridge/, 'bridge'], [/hüftbeuger.*steh|schrittstellung/, 'hueft_stand'], [/hüftbeuger/, 'hueftbeuger'], [/brust.*tür/, 'tuer'], [/kurzfuß/, 'kurzfuss'], [/schulterbl/, 'schulterblatt'], [/kinn/, 'kinn'], [/wadenheben/, 'wadenheben'], [/katze/, 'katzekuh'], [/thorax|vierfüßler/, 'thorax'], [/y-heben|y-t-w/, 'yheben'], [/kindhaltung/, 'kind'], [/taube/, 'taube'], [/schmetterling/, 'schmetterling'], [/nacken/, 'nackenseite'], [/wade/, 'wade'], [/atmung/, 'atmung']];
  const byName = n => { const t = String(n || '').toLowerCase(), h = NAMES.find(([re]) => re.test(t)); return h ? h[1] : null; };
  function preset(r) {
    return (r && r.items || []).map(x => { const id = byName(x.name), dose = String(x.dose || ''); return { ex: id, name: x.name, cue: x.cue + (dose ? ' (' + dose + ')' : ''), n: 1, sec: doseSec(dose), side: /je Seite|je Fuß/.test(dose) }; });
  }

  // ---------- During a session ----------
  // Another exercise for the same place in the session; easier: only one of a lower level. Strengthening goes for the same place first,
  // the short standing versions come last
  const mates = (a, b) => Object.values(PART).some(L => L.includes(a) && L.includes(b));
  function alternative(S, it, o) {
    const x = ex(it.ex); if (!x) return null;
    const hurt = pain(S, o.day), skip = new Set((o.used || []).concat(it.ex)), lv = levelOf(S, x.z);
    const L = EX.filter(y => !skip.has(y.id) && !blocked(S, o.day, y, hurt) && (x.art === 'kraft' ? y.art === 'kraft' && (o.office ? y.b : !y.b || mates(x.id, y.id)) : y.art === x.art && (x.art !== 'halten' || y.z === x.z) && (!o.office || y.b)));
    const ok = L.filter(y => (o.easier ? y.lvl < x.lvl : y.lvl <= Math.max(lv, x.lvl)));
    return ok.sort((a, b) => mates(x.id, b.id) - mates(x.id, a.id) || (o.office ? 0 : onlyOffice(a) - onlyOffice(b)) || Math.abs(a.pos - x.pos) - Math.abs(b.pos - x.pos) || (lastOf(S, a.id) < lastOf(S, b.id) ? -1 : 1))[0] || null;
  }
  // Evening after 18:00 and until four in the morning; whoever stretches after midnight still means the day before
  const dayOf = d => { const t = E.iso(d); return d.getHours() < 4 ? E.addDays(t, -1) : t; };
  const isEvening = d => d.getHours() >= 18 || d.getHours() < 4;
  const kindOf = d => (d.getHours() >= 17 || d.getHours() < 4 ? 'abend' : d.getHours() < 11 ? 'morgen' : 'tag');
  // Entry for the log from what was really held; less than a minute is no session
  const MIN_SECS = 60;
  function entry(a) {
    const z = {}; let hs = 0;
    Object.entries(a.held || {}).forEach(([k, v]) => { if (k && zone(k)) { const p = v.map(n => Math.round(n)); if (p[0] + p[1] > 0) z[k] = p; } });
    hs = Math.round(a.work || 0);
    if (hs < MIN_SECS) return null;
    const e = { date: a.date, id: a.art === 'buero' ? 'buero' : a.art === 'haltung' ? 'haltung' : 'dehnen', kind: a.kind, min: Math.max(1, Math.round((a.act || hs) / 60)) };
    if (Object.keys(z).length) e.z = z;
    if (a.kraft >= 20) e.k = Math.round(a.kraft);
    return e;
  }
  // Answer at the end: loose enough for the next level, right, or too much
  function adjust(S, zones, feel) {
    const lv = ensure(S).level, L = zones.filter(zone), ch = [];
    if (feel === 'locker') L.forEach(z => { if (lv[z] !== 2 && EX.some(x => x.z === z && x.art === 'halten' && x.lvl === 2)) { lv[z] = 2; ch.push(z); } });
    if (feel === 'viel') L.forEach(z => { if (lv[z] === 2) { lv[z] = 1; ch.push(z); } });
    return ch;
  }

  // ---------- Suggestion ----------
  const de = n => String(Math.round(n * 2) / 2).replace('.', ',');
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
  // One or two sentences why exactly this: strength training, minutes of the last seven days, what hurts
  function reason(S, day, P) {
    const N = need(S, day), Z = P.zones.slice(0, 2).map(k => N.find(z => z.k === k)).filter(Boolean); if (!Z.length) return '';
    const both = Z.length > 1, free = Z.every(z => !z.covered), F = focus(S, day), out = [];
    out.push(free ? 'Dein Krafttraining bringt ' + (both ? 'beide' : 'diese Stelle') + ' kaum in die Länge.' : Z.every(z => z.focus) ? 'Dein' + (both ? 'e Schwerpunkte' : ' Schwerpunkt') + (F.own ? ' seit dem ' + E.fmtShort(F.from) : '.') : 'Für heute gewählt.');
    out.push(Z.every(z => z.min < 0.25) ? (unzoned(S, day) ? '' : 'In den letzten 7 Tagen hast du hier nicht gedehnt.') : Z.every(z => z.min >= AIM.low) ? 'Die ' + AIM.low + ' Minuten je Seite aus den letzten 7 Tagen hast du schon geschafft.'
      : 'In den letzten 7 Tagen gedehnt: ' + list(Z.map(z => (both ? z.s + ' ' : '') + de(z.min))) + ' von ' + AIM.low + ' Minuten je Seite.');
    if (P.out && P.out.length) out.push(list(P.out.map(zoneName)) + (P.out.length > 1 ? ' bleiben' : ' bleibt') + ' heute aus, weil es dort wehtut.');
    return out.filter(Boolean).join(' ');
  }
  // Shorter just before bedtime: ten minutes only when they fit
  function lateMin(min, now, bed) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(bed || ''); if (!m) return min;
    const h = now.getHours() < 4 ? now.getHours() + 24 : now.getHours(); let b = +m[1]; if (b < 12) b += 24;
    const left = (b * 60 + +m[2]) - (h * 60 + now.getMinutes());
    return left < 5 ? Math.min(min, 3) : left < 12 ? Math.min(min, 5) : min;
  }
  const doneOn = (S, day) => ((S.training || {}).routineLog || []).filter(r => r.date === day && (r.id === 'dehnen' || r.id === 'haltung'));
  function weekCount(S, day) { const ws = E.weekStart(day), we = E.addDays(ws, 6); return S.training.routineLog.filter(r => (r.id === 'haltung' || r.id === 'dehnen') && r.date >= ws && r.date <= we).length; }

  const api = { ZONES, AIM, COVER, FOCUS_DAYS, EX, ex, zone, zoneName, sideText, swapSide, ensure, levelOf, strength, held, perSide, unzoned, need, autoFocus, focus, setFocus, keepFocus, pain, zoneOut,
    GAP, slow, steps, secs, minutes, build, preset, byName, doseSec, alternative, dayOf, isEvening, kindOf, entry, adjust, reason, lateMin, doneOn, weekCount, list, de, MIN_SECS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Mob = api;
})(typeof window !== 'undefined' ? window : globalThis);
