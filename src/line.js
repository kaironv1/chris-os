/* Eine Zeile für alles (2.40): one line of text into entries („Espresso“, „74,1 kg“, „Halskratzen stark“, „morgen Homeoffice“) or into the
   answer to a question („Wann war ich zuletzt erkältet?“). Fixed rules, no AI, nothing leaves the device. Pure logic, also runs in Node.
   Line.read(text, X) → { parts, rest: not understood, skip: known but not counted, ask: the answer, page }. X: { S, now, rem: reminders are on here, notes: pieces to keep as a note, and what only the app knows: names(ids), worn(d),
   prot(d), fit(d), weather(d, now), sun(d), out(d), wave(), due(), way(d), train(), meals(d) }. What an entry does to the data stands in ui-line.js. */
(function (root) {
  'use strict';
  const need = (k, f) => root[k] || (typeof require !== 'undefined' ? require(f) : null);
  const E = need('Engine', './engine.js'), H = need('Health', './health.js'), F = need('Food', './food.js'), RM = need('Remind', './remind.js');
  const num = s => +String(s).replace(',', '.'), pad = n => String(n).padStart(2, '0'), cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const n1 = v => E.fmtNum(v, 1), list = L => (L.length > 1 ? L.slice(0, -1).join(', ') + ' und ' + L[L.length - 1] : L.join(''));
  // Umlauts, ß and spelling with e meet: „Rücken“, „Ruecken“ → „rucken“. Signs go, except inside numbers
  const N = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([aou])e/g, '$1').replace(/[’'`´]/g, '')
    .replace(/(?<!\d)[,.:]|[,.:](?!\d)/g, ' ').replace(/[^a-z0-9,.:%°/]+/g, ' ').replace(/\s+/g, ' ').trim();
  const toks = s => N(s).split(' ').filter(Boolean);
  const FILL = new Set(toks('ich habe hab hatte hat hast bin war ist sind es mir mich mein meine meinen meinem meiner der die das den dem des ein eine einen einem einer und mit bei beim am im in um so etwa ca circa heute gerade eben jetzt noch auch schon wieder mal bitte eintragen notieren an auf von vom zu zum zur fuer aus dann da hier als insgesamt rund ungefaehr nur wohl leider seit nach vor kurz wurde worden uhr tag ganz ganzen total'));
  const left = (s, more) => s.split(' ').filter(t => t && !FILL.has(t) && !(more && more.test(t)));
  const stem = F ? F.stem : w => w;

  // Patterns put together from parts are built once: the preview reads the text again with every letter
  const RX = new Map(), rx = (src, f) => { const k = (f || '') + ' ' + src; let r = RX.get(k); if (!r) RX.set(k, r = new RegExp(src, f || '')); return r; };

  // ---------- Days and times of day in the text ----------
  const NUMS = { ein: 1, eins: 1, eine: 1, einem: 1, einer: 1, einen: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, 'zwölf': 12, zwoelf: 12 };
  const NUMRE = Object.keys(NUMS).join('|'), count = s => (/^\d+$/.test(s) ? +s : NUMS[s.toLowerCase()]);
  // „halb acht“, „Viertel nach neun“, „um acht“: times in words become 7:30, 9:15, um 8 Uhr
  const HOUR = '\\d{1,2}|' + Object.keys(NUMS).filter(w => !/^ein(e|em|er|en)?$/.test(w)).join('|'), LEFT = '(?<![\\p{L}\\p{N}])', RIGHT = '(?![\\p{L}\\p{N}]|[.,:]\\d)', hm = m => Math.floor(m / 60) + (m % 60 ? ':' + pad(m % 60) : '') + ' Uhr';
  const clock = s => s.replace(rx(LEFT + '(halb|dreiviertel|viertel\\s+(?:nach|vor))\\s+(' + HOUR + ')' + RIGHT + '(?:\\s+uhr)?', 'giu'), (m, w, h) => { const n = count(h) * 60 + (/^h/i.test(w) ? -30 : /nach$/i.test(w) ? 15 : -15); return n > 1440 ? m : hm(n < 60 ? n + 720 : n); })
    .replace(rx(LEFT + '(um|gegen|ab|von|bis)\\s+(' + HOUR.slice(8) + ')(?![\\p{L}\\p{N}])(?:\\s+uhr)?(?!\\s+(?:tag|woche|monat|jahr|stunde|minute|person|stück|portion|teller))', 'giu'), (m, w, h) => w + ' ' + count(h) + ' Uhr').replace(rx(LEFT + '(' + HOUR.slice(8) + '|ein)\\s+uhr(?![\\p{L}])', 'giu'), (m, h) => count(h) + ' Uhr');
  const MONTHS = ['jan(?:uar)?', 'feb(?:ruar)?', 'm(?:ä|ae)rz', 'apr(?:il)?', 'mai', 'juni?', 'juli?', 'aug(?:ust)?', 'sept?(?:ember)?', 'okt(?:ober)?', 'nov(?:ember)?', 'dez(?:ember)?'], MONRE = MONTHS.join('|');
  const monthOf = s => MONTHS.findIndex(m => rx('^' + m + '$', 'i').test(s));
  const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
  const wordRe = src => rx('(?<![\\p{L}\\p{N}])(?:' + src + ')(?![\\p{L}\\p{N}])', 'iu'), W_ = wordRe;
  const TIME = { 'früh': 'morgen', fruh: 'morgen', frueh: 'morgen', morgen: 'morgen', vormittag: 'morgen', mittag: 'tags', nachmittag: 'tags', abend: 'abend', nacht: 'nacht', morgens: 'morgen', vormittags: 'morgen', mittags: 'tags', nachmittags: 'tags', 'tagsüber': 'tags', tagsueber: 'tags', abends: 'abend', nachts: 'nacht' };
  const SLOT = { mittag: 'mittag', mittags: 'mittag', nachmittag: 'snack', nachmittags: 'snack', abend: 'abend', abends: 'abend', 'früh': 'frueh', frueh: 'frueh', morgen: 'frueh', morgens: 'frueh', vormittag: 'frueh', vormittags: 'frueh' };
  const PARTRE = 'früh|frueh|morgen|vormittag|mittag|nachmittag|abend|nacht';
  // d: the day looking back (entries, „was hatte ich am 12. an?“), f: the same words looking ahead (appointments, „Freitag Homeoffice“)
  function when(text, now) {
    const t = E.iso(now), W = { d: t, f: t, tz: '', slot: '', time: '', since: false, named: false, rest: '' }; let s = ' ' + clock(text) + ' ';
    const cut = (re, fn) => { const m = s.match(re); if (!m || fn(m) === false) return false; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return true; };
    const set = (d, f) => { W.d = d; W.f = f || d; W.named = true; }, part = w => { w = w.toLowerCase(); W.tz = TIME[w] || W.tz; W.slot = SLOT[w] || W.slot; };
    const near = (y, m, d, step) => { // a day of the month or year, the last one until today and the next one from today on
      const ok = x => x.getDate() === d, back = new Date(y, m, d), go = new Date(y, m, d); if (d < 1 || d > 31) return false;
      for (let i = 0; i < 14 && (!ok(back) || E.iso(back) > t); i++) { const k = step === 'm' ? new Date(y, m - i - 1, d) : new Date(y - i - 1, m, d); back.setTime(k.getTime()); }
      for (let i = 0; i < 14 && (!ok(go) || E.iso(go) < t); i++) { const k = step === 'm' ? new Date(y, m + i + 1, d) : new Date(y + i + 1, m, d); go.setTime(k.getTime()); }
      if (!ok(back) || !ok(go)) return false; // 30. Februar
      set(E.iso(back), E.iso(go)); return true;
    };
    // „Banane nach dem Training“, „Sodbrennen nach dem Mittagessen“: no day, at most a time of day
    cut(W_('(?:nach|vor|während|waehrend)\\s+(?:dem|der|des)\\s+(training|sport|laufen|lauf|joggen|gym|schlafengehen|schlafen|einschlafen|aufstehen|aufwachen|duschen|arbeit|essen|frühstück|fruehstueck|mittagessen|abendessen)s?'), m => { const k = { f: 'frueh', m: 'mittag' }[m[1][0].toLowerCase()] || (/^abend/i.test(m[1]) ? 'abend' : ''); if (k) W.slot = k; });
    cut(/^\s*(?:zum\s+|zu\s+)?(frühstück|fruehstueck|mittagessen|mittag|abendessen|abendbrot|snack)(?=\s+\S)/iu, m => { W.slot = { f: 'frueh', m: 'mittag', a: 'abend', s: 'snack' }[m[1][0].toLowerCase()]; }); // „Mittag Salat, Abendessen Brot“
    if (/(?<![\p{L}])seit(?![\p{L}])/iu.test(s)) { W.since = true; cut(W_('seit'), () => {}); }
    cut(W_('(?:jeden|guten)\\s+morgen'), () => {}); cut(W_('(?:am|in der|in den)\\s+(' + PARTRE + ')'), m => part(m[1]));
    cut(W_('(?:letzte|heute|diese|vergangene)\\s+nacht'), () => { set(t); part('nacht'); });
    if (!W.named) cut(W_('(vorgestern|gestern|heute|übermorgen|uebermorgen|morgen)\\s+(' + PARTRE + ')'), m => { day(m[1]); part(m[2]); });
    if (!W.named) cut(W_('vorgestern|gestern|heute|übermorgen|uebermorgen|morgen'), m => day(m[0]));
    function day(w) { const k = { vorgestern: -2, gestern: -1, heute: 0, morgen: 1 }[w.toLowerCase()], n = k == null ? 2 : k; set(E.addDays(t, n)); }
    if (!W.named) cut(W_('vor\\s+(\\d+|' + NUMRE + ')\\s+(tag|tagen|woche|wochen|monat|monaten|jahr|jahren)'), m => { const n = count(m[1]), u = m[2].toLowerCase(), x = new Date(now); if (/^tag|^woche/.test(u)) set(E.addDays(t, -n * (u[0] === 'w' ? 7 : 1))); else { if (u[0] === 'm') x.setMonth(x.getMonth() - n); else x.setFullYear(x.getFullYear() - n); set(E.iso(x)); } });
    if (!W.named && W.since) cut(W_('(\\d+|' + NUMRE + ')\\s+(tagen|tag|wochen|woche)'), m => set(E.addDays(t, -count(m[1]) * (/^w/i.test(m[2]) ? 7 : 1))));
    if (!W.named) cut(W_('in\\s+(\\d+|' + NUMRE + ')\\s+(tagen|tag|wochen|woche)'), m => set(E.addDays(t, count(m[1]) * (/^w/i.test(m[2]) ? 7 : 1))));
    if (!W.named) cut(W_('(?:(?:am|vom|den|dem|ab|bis|zum)\\s+)?(\\d{1,2})\\.?\\s*(' + MONRE + ')\\.?(?:\\s+(\\d{4}))?'), m => full(+m[1], monthOf(m[2]), m[3]));
    if (!W.named) cut(/(?<![\p{L}\p{N}.,])(?:(?:am|vom|den|dem|ab|bis|zum)\s+)?(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2}))?(?![\p{N}])/iu, m => full(+m[1], +m[2] - 1, m[3]));
    if (!W.named) cut(W_('(?:am|vom|den|dem|zum)\\s+(\\d{1,2})\\.(\\d{1,2})'), m => full(+m[1], +m[2] - 1));
    if (!W.named) cut(rx('(?<![\\p{L}\\p{N}])(?:am|vom|den|dem|zum|bis)\\s+(\\d{1,2})\\.(?!\\d)(?!\\s*(?:' + MONRE + '))', 'iu'), m => near(now.getFullYear(), now.getMonth(), +m[1], 'm'));
    function full(d, m, y) { if (m < 0 || m > 11 || d < 1 || d > 31) return false; if (y) { const x = new Date(y.length === 2 ? 2000 + +y : +y, m, d); if (x.getMonth() !== m) return false; set(E.iso(x)); return true; } return near(now.getFullYear(), m, d, 'y'); }
    const next = '(?:nächste[nr]?|naechste[nr]?|kommende[nr]?)\\s+woche', WEEK = DAYS.join('|') + '|sonnabend', dayNo = w => (w.toLowerCase() === 'sonnabend' ? 6 : DAYS.indexOf(w.toLowerCase()));
    if (!W.named) cut(W_('(?:am\\s+|in\\s+der\\s+)?' + next + '\\s+(?:am\\s+)?(' + WEEK + ')|(?:am\\s+)?(' + WEEK + ')\\s+(?:in\\s+der\\s+)?' + next), m => set(E.addDays(E.weekStart(t), 7 + (dayNo(m[1] || m[2]) + 6) % 7)));
    if (!W.named) cut(W_('(?:am\\s+|übers\\s+|dieses\\s+|letztes\\s+)?wochenende'), () => { const k = E.weekday(t); set(E.addDays(t, k === 6 ? 0 : -k - 1), E.addDays(t, k === 0 || k === 6 ? 0 : 6 - k)); });
    if (!W.named) cut(W_('(?:am\\s+)?(?:(letzten?|letzter|vorigen|vergangenen|nächsten?|naechsten?|kommenden|diesen)\\s+)?(sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend)(?:\\s*-?\\s*(' + PARTRE + '))?'), m => {
      const i = dayNo(m[2]), n = (E.weekday(t) - i + 7) % 7 || 7; set(E.addDays(t, -n), E.addDays(t, 7 - (n % 7))); if (m[3]) part(m[3]);
    });
    cut(W_('morgens|vormittags|mittags|nachmittags|tagsüber|tagsueber|abends|nachts'), m => part(m[0])); if (W.named && !W.tz) cut(W_('früh|frueh'), () => part('früh'));
    cut(W_('(?:um|gegen|ab)\\s+(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*uhr(?:\\s+(\\d{2}))?)?|(\\d{1,2})(?:[:.](\\d{2}))?\\s*uhr(?:\\s+(\\d{2}))?'), m => { const h = +(m[1] || m[4]), q = +(m[2] || m[3] || m[5] || m[6] || 0); if (h > 23 || q > 59) return false; W.time = pad(h + ((W.tz === 'abend' && h > 4 && h < 12) || (W.tz === 'tags' && h > 0 && h < 7) ? 12 : 0)) + ':' + pad(q); }); // „abends um 8“
    W.rest = s.replace(/\s+/g, ' ').trim();
    return W;
  }
  // „diesen Monat“, „im Dezember“, „letzte Woche“, „in den letzten 30 Tagen“: a stretch of time for questions; rest: the text without it
  function range(text, now) {
    let hit = null; const W_ = src => { const re = wordRe(src); return { test: s => !!(hit = s.match(re)), exec: s => (hit = s.match(re)) }; }, t = E.iso(now), y = now.getFullYear(), m = now.getMonth(), I = (a, b, l) => ({ a, b: b > t ? t : b, l, rest: (text.slice(0, hit.index) + ' ' + text.slice(hit.index + hit[0].length)).replace(/\s+/g, ' ') }), mon = (yy, mm) => [E.iso(new Date(yy, mm, 1)), E.iso(new Date(yy, mm + 1, 0))]; let x;
    if (W_('diese(?:r)?\\s+woche').test(text)) return I(E.weekStart(t), t, 'diese Woche');
    if (W_('letzter?\\s+woche|vorige\\s+woche').test(text)) { const a = E.addDays(E.weekStart(t), -7); return I(a, E.addDays(a, 6), 'letzte Woche'); }
    if (W_('diese[nrm]\\s+monat').test(text)) return I(mon(y, m)[0], t, 'in diesem Monat');
    if (W_('letzte[nrm]\\s+monat|vorigen\\s+monat').test(text)) return I(...mon(y, m - 1), 'im letzten Monat');
    if (W_('diese[sm]\\s+jahr').test(text)) return I(y + '-01-01', t, 'in diesem Jahr');
    if (W_('letzte[sn]\\s+jahr').test(text)) return I((y - 1) + '-01-01', (y - 1) + '-12-31', 'im letzten Jahr');
    if (W_('diesen\\s+winter').test(text)) { const a = (m >= 8 ? y : y - 1) + '-10-01'; return I(a, t, 'in diesem Winter'); }
    if ((x = W_('(?:in\\s+den\\s+|die\\s+)?letzten\\s+(\\d+|' + NUMRE + ')\\s+(tagen?|wochen?|monaten?)').exec(text))) { const n = count(x[1]), u = x[2][0].toLowerCase(), d = new Date(now); if (u === 'm') d.setMonth(d.getMonth() - n); return I(u === 'm' ? E.iso(d) : E.addDays(t, 1 - n * (u === 'w' ? 7 : 1)), t, 'in den letzten ' + n + (u === 't' ? ' Tagen' : u === 'w' ? ' Wochen' : ' Monaten')); }
    if ((x = W_('im\\s+(' + MONRE + ')(?:\\s+(\\d{4}))?').exec(text))) { const k = monthOf(x[1]), yy = x[2] ? +x[2] : k > m ? y - 1 : y; return I(...mon(yy, k), 'im ' + E.MON[k] + (yy !== y ? ' ' + yy : '')); }
    return null;
  }
  const dayWord = (d, t) => { const n = E.diffDays(t, d); return n === 0 ? 'heute' : n === -1 ? 'gestern' : n === -2 ? 'vorgestern' : n === 1 ? 'morgen' : n === 2 ? 'übermorgen' : n > -7 && n < 7 ? 'am ' + E.WD_LONG[E.weekday(d)] : 'am ' + d.slice(8).replace(/^0/, '') + '. ' + E.MON[+d.slice(5, 7) - 1] + (d.slice(0, 4) !== t.slice(0, 4) && Math.abs(n) > 120 ? ' ' + d.slice(0, 4) : ''); };
  // „11. bis 14. Dezember“
  const span = (a, b, t) => { const w = d => dayWord(d, t).replace(/^am /, ''), x = w(a), y = w(b), m = / \D+$/; return (m.test(x) && m.test(y) && x.match(m)[0] === y.match(m)[0] ? x.replace(m, '') : x) + ' bis ' + y; };
  const ago = (d, t) => { const n = E.diffDays(d, t); return n < 7 ? '' : n < 60 ? 'vor ' + (Math.round(n / 7) === 1 ? 'einer Woche' : Math.round(n / 7) + ' Wochen') : n < 700 ? 'vor ' + Math.round(n / 30.4) + ' Monaten' : 'vor ' + Math.round(n / 365) + ' Jahren'; };

  // ---------- Body ----------
  const LVL = [[/\b(starke?[srnm]?|heftige?[srnm]?|schlimme?[srnm]?|sehr|extreme?[srnm]?|furchtbare?[srnm]?|krasse?[srnm]?)\b/g, 3], [/\b(mittlere?[srnm]?|mittel|massige?[srnm]?|massig|ziemlich\w*|deutlich\w*)\b/g, 2], [/\b(leichte?[srnm]?|leicht|bisschen|etwas|wenig|minimal\w*)\b/g, 1]];
  // Complaints by the words people use; the first that fits takes its words out of the text
  const SYM = [
    ['lippenherpes', /\b(lippen)?herpes\b|\bfieberblase\w*|\blippenblaschen\b/],
    ['schnupfen_anflug', /\b(schnupfen|erkaltung|infekt|etwas|was) im anflug\b|\bwerde (wohl )?krank\b|\b(bekomme|kriege) (einen |eine )?(schnupfen|erkaltung)\b/],
    ['hals_kratzen', /\bhals ?kratz\w*|\bkratz\w* (im|am) hals\b|\bkratziger hals\b|\bhals (ist )?(rau|kratzig|kratzt)\b/],
    ['hals_schmerz', /\bhals ?schmerz\w*|\bhalsweh\b|\bhals (tut|tat) weh\b|\bschmerzen im hals\b|\bschluck(weh|beschwerden|schmerzen)\b/],
    ['nase_lauf', /\blaufende nase\b|\bnase lauft\b|\bschnupfen\b|\bschnief\w*|\bverschnupft\b/], ['nase_zu', /\bverstopfte nase\b|\bnase (ist )?(zu|verstopft|dicht)\b/], ['niesen', /\b(ge)?nies\w*/],
    ['husten', /\b\w*husten(reiz)?\b|\bhuste\b/], ['glieder', /\bglieder ?(schmerz\w*|weh)\b|\bglieder (tun|taten) weh\b|\bgliederweh\b/], ['kopf', /\bkopf ?schmerz\w*|\bkopfweh\b|\bmigrane\b|\bkopf (tut|tat) weh\b|\bschmerzen im kopf\b/],
    ['froesteln', /\b(ge)?frostel\w*|\bschuttelfrost\b/], ['fieber', /\bfieber\b|\bfiebrig\b/], ['muede', /\bmude\b|\bmudigkeit\b|\babgeschlagen\w*|\bschlapp\b|\berschopft\b|\bausgelaugt\b|\bplatt\b|\bkaputt\b/],
    ['trocken_mund', /\btrocken\w* mund\b|\bmundtrockenheit\b|\bmund (ist )?trocken\b/], ['zahnfleisch', /\bzahnfleischblut\w*|\bzahnfleisch (blutet|hat geblutet)\b/], ['sodbrennen', /\bsodbrennen\b|\breflux\b/],
    ['schwindel', /\bschwindel\b|\bschwind(e)?lig\b/], ['magen', /\bmagen ?darm\b|\bmagen ?(schmerz\w*|krampf\w*|grummeln|druck\w*|(tut|tat) weh)\b|\bubelkeit\b|\bmir (ist|war) ubel\b|\bubel\b|\bdurchfall\b|\berbrochen\b|\berbrechen\b|\bblahung\w*/],
    ['beine_unruhig', /\bunruhige beine\b|\brestless legs\b/], ['haut_trocken', /\btrockene? (haut|hande)\b|\bhaut (ist )?trocken\b/], ['haut_rot', /\bausschlag\b|\brotung\w*|\bjuckreiz\b|\bekzem\b/],
    ['augen', /\b(gereizte|juckende|trockene|brennende|tranende|rote) augen\b|\baugen (jucken|brennen|tranen|sind gereizt|gereizt)\b/],
    ['atemnot', /\batemnot\b|\bluftnot\b|\bkurzatmig\b|\bkriege (kaum|keine|schwer) luft\b/], ['brustschmerz', /\bbrust ?schmerz\w*|\bschmerzen in der brust\b|\bdruck auf der brust\b|\bbrust (tut|tat) weh\b/],
    ['bm:bauch', /\bbauch ?(schmerz\w*|weh)\b|\bbauchweh\b|\bbauch (tut|tat) weh\b/], ['bm:nacken', /\bnacken ?schmerz\w*|\bverspannte[rn]? nacken\b|\bnacken ?(ist )?(verspannt|steif|tut weh|tat weh)\b|\bnackenverspannung\w*|\bsteifer nacken\b/],
    ['bm:oberer_ruecken', /\bobere[rn]? rucken ?(schmerz\w*|tut weh|tat weh|verspannt)?\b|\bzwischen den schulterblattern\b/], ['bm:unterer_ruecken', /\b(untere[rn]? )?(rucken|kreuz) ?(schmerz\w*|weh|tut weh|tat weh|zieht|zwickt)\b|\buntere[rn]? rucken\b|\bhexenschuss\b/], ['bm:gesaess', /\b(gesass|po|hintern) ?(schmerz\w*|tut weh)\b/],
    ['verspannt', /\bverspann\w*/], ['c:Muskelkater', /\bmuskelkater\b( (in den|im|in der) \w+)?/]
  ];
  // Parts of the body with a left and a right side; pain has to be in the text as well
  const SIDE = [['schulter', 'Schulter', /schulter\w*/], ['arm', 'Arm', /arm\w*|ellbogen\w*|ellenbogen\w*/], ['hand', 'Hand', /hand\w*|finger\w*|daumen\w*/], ['huefte', 'Hüfte', /huft\w*|leiste\w*/], ['knie', 'Knie', /knie\w*/], ['schienbein', 'Schienbein', /schienbein\w*/], ['ferse', 'Ferse', /ferse\w*/], ['wade', 'Wade', /wade\w*/], ['oberschenkel', 'Oberschenkel', /oberschenkel\w*/], ['fuss', 'Fuß', /fuss\w*|sprunggelenk\w*|knochel\w*|zeh\w*/]];
  const PAIN = /\b(schmerz\w*|weh|tut|tat|tun|aua|zieht|sticht|zwickt|druckt|drohnt|brummt|pocht|hammert|gezerrt|zerrung|geprellt|verstaucht)\b|\w(schmerzen|weh)\b/;
  // Complaints the app has no name for stay as he calls them, like „Andere“ in the check-in: „Zahnschmerzen“, „Ohr tut weh“, „Nasenbluten“
  const OWN = /\b((?!heim|fern)[a-z]+(?:schmerz(?:en)?|weh)|nasenbluten|heuschnupfen|(?:waden|muskel)?krampfe?|herz(?:rasen|klopfen|stolpern)|ohrensausen|tinnitus|sonnenbrand|nackenstarre)\b/, PLACE = [[/\bzahne?\b/, 'Zahnschmerzen'], [/\bohr(en)?\b/, 'Ohrenschmerzen'], [/\bkiefer\b/, 'Kieferschmerzen'], [/\brippen?\b/, 'Rippenschmerzen'], [/\baugen?\b/, 'Augenschmerzen']];
  const sideKey = (k, r) => (k === 'oberschenkel' ? 'bm:oberschenkel_h' : 'bm:' + k + '_') + (r ? 'r' : 'l');
  function body(s, W, X, raw) {
    let q = ' ' + s + ' ', v = 0, out = [];
    const gone = /\b(kein|keine|keinen|nicht mehr|weg|vorbei|verschwunden)\b/.test(q), none = /\b(keine|keinerlei|null|ohne) (beschwerden|symptome|schmerzen)\b|\b(beschwerde|symptom)frei\b|\b(nichts|nix) (gespurt|zu spuren)\b|\bspure nichts\b|\balles (gut|ok|okay|bestens|in ordnung|prima|super)\b|\b(kern)?gesund\b|\btopfit\b/;
    if (none.test(q) && !left(q.replace(none, ' ').trim()).length) return [{ k: 'none', d: W.d, n: 'Keine Beschwerden', v: '' }];
    if (gone) q = q.replace(/\b(kein|keine|keinen|nicht mehr|mehr|weg|vorbei|verschwunden)\b/g, ' ');
    LVL.forEach(([re, n]) => { if (q.match(re)) { v = Math.max(v, n); q = q.replace(re, ' '); } }); q = ' ' + q.replace(/\s+/g, ' ').trim() + ' ';
    const solo = left(q.trim(), /^(recht|link|beide)\w*$/); if (solo.length === 1 && /^(kopf|hals|nacken|rucken|bauch|schulter|knie|hufte|wade|ferse|ellenbogen|ellbogen|knochel)$/.test(solo[0])) q = q.replace(solo[0], solo[0] + 'schmerzen');
    // „Schmerzen im unteren Rücken“, „Nacken zieht“ → „rückenschmerzen“, „nackenschmerzen“
    const part = q.match(/\b(kopf|hals|nacken|bauch|rucken|brust|gesass)\b/); if (part && PAIN.test(q)) q = ' ' + q.replace(part[0], part[0] + 'schmerzen').replace(/\b(schmerz(en|t)?|(tut|tat|tun) weh|weh|zieht|sticht|zwickt|druckt|drohnt|brummt|pocht|hammert)\b/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    const add = (id, pick) => { if (!out.some(o => o.id === id)) out.push({ k: 'sym', id, pick }); };
    for (const [id, re] of SYM) { const m = q.match(re); if (m) { add(id); q = q.replace(rx(re.source, 'g'), ' '); } }
    if (PAIN.test(q)) for (const [k, l, re] of SIDE) {
      const r0 = rx('\\b' + re.source.split('|').join('|\\b')), m = q.match(r0); if (!m) continue;
      const R = /\brecht\w*/.test(q), L = /\blink\w*/.test(q), both = (R && L) || /\bbeide\w*/.test(q);
      if (both) { add(sideKey(k, false)); add(sideKey(k, true)); } else if (R || L) add(sideKey(k, R)); else out.push({ k: 'sym', id: sideKey(k, true), part: l, side: true });
      q = q.replace(r0, ' ').replace(/\b(recht|link|beide)\w*/g, ' ').replace(PAIN, ' ').replace(/\b(weh|gelenk\w*)\b/g, ' ');
    }
    const at = PAIN.test(q) ? PLACE.find(p => p[0].test(q)) : null, own = at ? null : q.match(OWN);
    if (at) { add('c:' + at[1]); q = q.replace(at[0], ' '); } else if (own) { add('c:' + cap(String(raw || '').split(/[^\p{L}-]+/u).find(w => N(w) === own[1]) || own[1])); q = q.replace(own[0], ' '); }
    if (!out.length || left(q.trim(), /^(gefuhl|gerade|wenig|schmerz\w*|weh|tut|tat|tun|glaube|irgendwie|richtig|echt|immer|oder|hinten|erkaltet|erkaltung|verkuhlt|krank|infekt|(ge)?habe|wade|bein\w*)$/).length) return null;
    const tz = W.tz || 'ganz', t = E.iso(X.now), days = W.since && W.d < t ? E.diffDays(W.d, t) + 1 : 1;
    return out.map(o => {
      const name = o.side ? o.part : H.symLabel(o.id).replace(/^Schmerz (.)/, 'Schmerz $1'), lv = gone ? 0 : v || 1;
      return Object.assign(o, { d: W.d, tz, v2: lv, days: gone ? 1 : Math.min(days, 14), n: o.side ? 'Schmerz ' + name : name, v: o.side ? 'links oder rechts?' : gone ? 'nicht mehr da' : H.INT[lv] + (tz === 'ganz' || days > 1 ? '' : ', ' + H.tzById(tz).w), ask: !!o.side, pick: o.side ? ['links', 'rechts'] : v || gone ? null : ['mittel', 'stark'], s: !gone && ((H.symById(o.id) || {}).red || /^c:Herz(rasen|stolpern)/.test(o.id)) ? 'Bitte ärztlich abklären: 116 117, im Notfall 112' : '' });
    });
  }

  // ---------- Numbers: weight, sleep, temperature, the scales of the check-in ----------
  const lastKg = X => { const L = ((X.S.training || {}).bodyweight || []).filter(b => +b.kg > 0).slice().sort((a, b) => (a.date < b.date ? -1 : 1)); return L.length ? L[L.length - 1] : null; };
  function weight(s, W, X) {
    const m = s.match(/(?:^| )(\d{2,3}(?:[.,]\d{1,2})?) ?(kg|kilo|kilogramm)?(?= |$)/), word = /\b(korper)?gewicht\b|\bgewogen\b|\bwieg\w*|\bwaage\b/g; if (!m) return null;
    const v = num(m[1]), last = lastKg(X), near = last && Math.abs(v - last.kg) <= 5; if (!(v >= 35 && v <= 250) || left(s.replace(m[0], ' ').replace(word, ' ').trim()).length) return null;
    if (!m[2] && !s.match(word) && !(near && /[.,]/.test(m[1]))) return null;
    const diff = last && last.date !== W.d ? Math.round((v - last.kg) * 10) / 10 : 0;
    return [{ k: 'weight', d: W.d, kg: v, n: 'Gewicht', v: n1(v) + ' kg', s: last && last.date !== W.d ? (Math.abs(diff) < 0.05 ? 'wie' : n1(Math.abs(diff)) + ' kg ' + (diff > 0 ? 'mehr' : 'weniger') + ' als') + ' ' + dayWord(last.date, E.iso(X.now)) + (Math.abs(diff) > last.kg * 0.08 ? '. Stimmt das?' : '') : '' }];
  }
  const QUAL = [[/\b(sehr schlecht|kaum|mies|furchtbar|unruhig|gar nicht)\b/, 1], [/\b(schlecht|eher unruhig|nicht gut)\b/, 2], [/\b(mittel\w*|geht so|ok|okay|normal|so lala)\b/, 3], [/\b(sehr gut|super|tief|erholsam|wie ein (stein|baby)|durch ?geschlafen|bestens|herrlich)\b/, 5], [/\b(gut|ganz gut)\b/, 4]], QWORD = ['', 'unruhig', 'eher unruhig', 'mittel', 'gut', 'erholsam'];
  const HOURS = { zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwolf: 12 };
  function sleep(raw, W) {
    let s = N(clock(raw)), m, h = null, q = 0; if (!/\bschlaf\b|\bschlief\b|geschlafen\b|\bgepennt\b|\bschlafqualitat\b/.test(s) || /einschlafen|schlafsack/.test(s)) return null;
    const take = re => { m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; }, z = (a, b) => +a * 60 + +(b || 0);
    for (const [re, n] of QUAL) if (!q && s.match(re)) { q = n; s = s.replace(re, ' geschlafen '); }
    if (take(/\b(?:von |ab )?(\d{1,2})(?:[:.](\d{2}))?(?: uhr)? (?:bis|-) ?(\d{1,2})(?:[:.](\d{2}))?(?: uhr)?\b/)) { h = ((z(m[3], m[4]) - z(m[1], m[2]) + 1440) % 1440) / 60; if (h > 14 && +m[1] < 12) h -= 12; } // „von halb elf bis sechs“
    else if (take(/\b(\d{1,2}) ?(?:h|std|stunden?) ?(?:und )?(\d{1,2})(?: ?(?:m|min|minuten))?\b/) || take(/\b(\d{1,2}):(\d{2})(?: ?(?:h|std|stunden?))?\b/)) h = +m[1] + +m[2] / 60;
    else if (take(/\b(\d{1,2}(?:[.,]\d{1,2})?)(?: ?(?:h|std|stunden?))?(?= |$)/)) h = num(m[1]);
    else if (take(rx('\\b(' + Object.keys(HOURS).join('|') + ')(einhalb)?(?: ?(?:h|std|stunden?))\\b'))) h = HOURS[m[1]] + (m[2] ? 0.5 : 0);
    if (h != null && !(h >= 0 && h <= 14)) return null;
    if (h == null && !q && /^(schlaf|geschlafen)$/.test(left(s.trim()).join(' '))) return [{ k: 'sleep', d: W.d, h: 0, n: 'Schlaf', v: 'wie lange?', ask: true, pick: ['6 h', '7 h', '8 h'] }];
    if ((h == null && !q) || left(when(s, new Date()).rest.replace(/\b(nur|lang|stunden?)\b/g, ' '), /^(geschlafen|schlaf|schlief|gepennt|schlafqualitat|von|bis)$/).length) return null;
    const out = []; if (h != null) out.push({ k: 'sleep', d: W.d, h: Math.round(h * 10) / 10, n: 'Schlaf', v: n1(Math.round(h * 10) / 10) + ' h' }); if (q) out.push({ k: 'scale', d: W.d, f: 'sleepQ', x: q, n: 'Schlafqualität', v: QWORD[q] });
    return out;
  }
  function temp(s, W, X) {
    const m = s.match(/(?:^| )(\d{2}(?:[.,]\d{1,2})?) ?(°|grad|celsius)? ?c?(?= |$)/), word = /\b(korper)?temperatur\b|\bfieber\b/g; if (!m) return null; const v = num(m[1]), last = lastKg(X);
    if (!(v >= 34 && v <= 43) || left(s.replace(m[0], ' ').replace(word, ' ').replace(/\b(grad|celsius)\b/g, ' ').trim()).length || (!m[2] && !s.match(word) && !(/[.,]/.test(m[1]) && v >= 36 && !(last && Math.abs(v - last.kg) <= 5)))) return null;
    return [{ k: 'temp', d: W.d, tz: W.tz || 'ganz', t: Math.round(v * 10) / 10, n: 'Temperatur', v: n1(v) + ' °C', s: v >= 38 ? 'zählt als Fieber' : '' }];
  }
  const SCALES = [
    ['energy', 'Energie', /\benergie\w*|\bfit\b/, ['', 'leer', 'wenig', 'mittel', 'gut', 'voll da'], [[/\b(leer|keine|null|platt)\b/, 1], [/\b(wenig|niedrig|kaum|nicht( so| ganz)?)\b/, 2], [/\b(mittel\w*|ok|okay|normal)\b/, 3], [/\b(voll\w*|sehr (gut|viel|hoch|fit)|super)\b/, 5], [/\b(gute?|viel|hoch)\b/, 4]]],
    ['stress', 'Stress', /\b(ge)?stress\w*/, ['', 'ruhig', 'wenig', 'mittel', 'hoch', 'sehr hoch'], [[/\b(kein(en)?|null|ohne)\b/, 1], [/\b(wenig|kaum|gering\w*|niedrig)\b/, 2], [/\b(mittel\w*|normal\w*|etwas|bisschen)\b/, 3], [/\b(sehr|extrem\w*|mega|maximal)( (viel|hoch\w*))?\b/, 5], [/\b(viel|hoch\w*|ziemlich|stressig\w*|gestresst)\b/, 4]]],
    ['mood', 'Befinden', /\b(stimmung|laune|befinden|gelaunt|drauf)\b|\bmir geht ?(es|s)\b|\bgeht mir\b|\bfuhle mich\b/, ['', 'schlecht', 'mäßig', 'mittel', 'gut', 'sehr gut'], [[/\b(sehr gut\w*|super|prima|bestens|toll|hervorragend)\b/, 5], [/\b(nicht (so )?gut|massig|mude|nicht so)\b/, 2], [/\b(sehr )?(schlecht\w*|mies\w*|furchtbar)\b/, 1], [/\b(mittel\w*|geht so|ok|okay|so lala|normal)\b/, 3], [/\b(gut\w*|ganz gut)\b/, 4]]]
  ];
  // Before eleven these look back on yesterday, like the check-in on Heute; a day named in the text wins
  function scales(s, W, X) {
    const t = E.iso(X.now), d = !W.named && X.now.getHours() < 11 ? E.addDays(t, -1) : W.d, out = []; let q = ' ' + s + ' ', m;
    const put = (x, v) => out.push({ k: 'scale', d, f: x[0], x: v, n: x[1], v: v + ' von 5, ' + x[3][v] });
    for (const x of SCALES) { const re = rx('(?:' + x[2].source + ')(?: (?:war|ist|heute|gestern))? ([1-5])(?: ?(?:von|/) ?5)?(?= )'); while ((m = q.match(re))) { put(x, +m[m.length - 1]); q = q.replace(m[0], ' '); } }
    if (!out.length) for (const x of SCALES) { if (!x[2].test(q)) continue; const w = x[4].find(([re]) => re.test(q)); if (!w && !/stressig|gestresst|\bfit\b/.test(q)) continue; put(x, w ? w[1] : 4); q = q.replace(w ? w[0] : / /, ' ').replace(x[2], ' '); }
    if (!out.length && (m = q.match(/\b(mundgeruch|atem)\b/))) { const v = m[1] === 'mundgeruch' || /\b(schlecht\w*|mies\w*)\b/.test(q) ? 2 : /\b(geht so|ok|okay|mittel\w*)\b/.test(q) ? 1 : /\b(frisch\w*|gut\w*)\b/.test(q) ? 0 : null; if (v != null) { out.push({ k: 'breath', d: W.d, x: v, n: 'Atem', v: ['frisch', 'geht so', 'schlecht'][v] }); q = q.replace(/\b(mundgeruch|atem|schlecht\w*|mies\w*|geht so|ok|okay|mittel\w*|frisch\w*|gut\w*)\b/g, ' '); } }
    // The word alone: how much?
    const w0 = left(s).join(' '), x0 = !out.length && /^(energie|energielevel|stress|stresslevel|stimmung|laune|befinden)$/.test(w0) && SCALES.find(x => x[2].test(w0)); if (x0) return [{ k: 'scale', d, f: x0[0], x: 0, n: x0[1], v: 'wie viel?', ask: true, pick: x0[0] === 'mood' ? ['schlecht', 'mittel', 'gut'] : ['wenig', 'mittel', 'viel'] }];
    return out.length && !left(q.trim(), /^(tag|tage|stressig\w*|war|energie|stress)$/).length ? out : null;
  }

  // ---------- What he takes, does and cares for ----------
  const TOOK = /\b(ein)?genommen\b|\bgeschluckt\b|\bnehme\b|\bintus\b|\bdrin\b|\bgetrunken\b|\berledigt\b|\bgemacht\b|\bfertig\b|\btablette\w*|\bkapsel\w*|\btropfen\b|\b\d+ ?(mg|g|ie|µg|ug|x|mal|stuck)?\b/g;
  const same = (a, b) => a === b || stem(a) === stem(b) || (a.length > 4 && b.length > 4 && (a.startsWith(b) || b.startsWith(a)));
  const words = s => toks(s).filter(t => !FILL.has(t) && !/^\d/.test(t) && t.length > 0);
  // Everything typed has to be in the name; c: how much of the name was typed
  function inName(typed, name) { const n = words(name); return typed.length && n.length && typed.every(w => n.some(x => same(w, x))) ? typed.length / n.length : 0; }
  function taken(s, W, X) {
    const typed = left(s.replace(TOOK, ' ').replace(/\s+/g, ' ').trim()); if (!typed.length) return null;
    const S = X.S, t = E.iso(X.now), m = X.now.getHours() * 60 + X.now.getMinutes(), mins = x => RM.mins(x), night = d => (!W.named && X.now.getHours() < 4 ? E.addDays(d, -1) : d);
    const R = ((S.remind || {}).list || []).map(x => ({ x, c: inName(typed, x.text) })).filter(y => y.c).sort((a, b) => b.c - a.c || Math.abs(mins(a.x.t) - m) - Math.abs(mins(b.x.t) - m))[0];
    const M = ((S.health || {}).meds || []).filter(y => !y.stopped && y.start <= W.d && (!y.end || y.end >= W.d)).map(y => ({ y, c: inName(typed, y.name) })).filter(y => y.c).sort((a, b) => b.c - a.c)[0];
    if (M && !(R && R.c > M.c)) {
      const d = W.d, got = ((S.health.intake || {})[d] || {})[M.y.id] || {}, T = M.y.times.slice().sort((a, b) => !!got[a] - !!got[b] || (d === t ? Math.abs(mins(a) - m) - Math.abs(mins(b) - m) : a < b ? -1 : 1))[0];
      return [{ k: 'med', d, id: M.y.id, t: T, had: !!got[T], n: M.y.name, v: RM.show(T) + ' Uhr', s: got[T] ? 'schon eingetragen' : '' }];
    }
    if (R) { const d = R.x.t >= '18:00' ? night(W.d) : W.d, had = R.x.id in (((S.remind.done || {})[d]) || {}); return [{ k: 'rem', d, id: R.x.id, had, n: R.x.text, v: RM.verb(R.x.text).toLowerCase(), s: had ? 'schon abgehakt' : '' }]; }
    return null;
  }
  const MEAS = { schlaf: /\bfruh (ins|im) bett\b|\bfruh (geschlafen|schlafen gegangen)\b/, nase_extra: /\b(extra )?nasen(spulung|dusche)\b( extra)?|\bnase gespult\b/, gurgeln: /\b(salzwasser )?(ge)?gurgel\w*/, pause: /\b(training|sport) (pausiert|ausgelassen|ausfallen lassen|(fallt|fiel) aus)\b|\b(sport|trainings)pause\b|\bkein (training|sport)\b/, warm: /\bwarm (eingepackt|angezogen)\b/, ruhe: /\bruhiger tag\b|\bruhetag\b|\bausgeruht\b|\bruhig gemacht\b/, trinken: /\bviel getrunken\b/, essen: /\bgesund gegessen\b/ };
  function measure(s, W, X) {
    const L = (X.S.health || {}).measures || []; let hit = null, q = s;
    for (const m of L) { const re = MEAS[m.id]; if (re && re.test(s)) { hit = m; q = s.replace(re, ' '); break; } const typed = left(s); if (typed.length && inName(typed, m.l) >= 0.99) { hit = m; q = ''; break; } }
    if (!hit || left(q.trim(), /^(gemacht|mit)$/).length) return null;
    const had = ((((X.S.health || {}).days || {})[W.d] || {}).meas || []).includes(hit.id);
    return [{ k: 'meas', d: W.d, id: hit.id, had, n: hit.l, v: 'Maßnahme', s: had ? 'schon eingetragen' : '' }];
  }
  // „Nägel geschnitten“, „Bart getrimmt“, „Handtücher gewechselt“. A part of the body alone is no care
  const verb = w => w.replace(/^ge(?=.{4})/, '').replace(/(en|n|t|e)$/, ''), CARE_V = /^(gemacht|erledigt|fertig|geschnitten|neu|frisch|benutzt)$/, PARTS = /^(kopf|nacken|nasen?|korper|haut|hande?|fusse?n?|rucken|augen?|ohren?|gesicht)$/;
  function careOf(s, X) {
    const typed = left(s.replace(/\bgeschnitten\b/, 'gekurzt').replace(/\bschneiden\b/, 'kurzen')), nouns = typed.filter(w => !CARE_V.test(w) && !/^\d/.test(w)); if (!nouns.length) return null; const t = E.iso(X.now);
    const L = ((X.S.grooming || {}).tasks || []).filter(x => (x.slot === 'rhythmus' || x.slot === 'vorsorge') && !x.off).map(x => {
      const n = words(x.name), has = w => n.some(y => stem(w) === stem(y) || (w.length > 3 && y.length > 3 && (y.endsWith(stem(w)) || y.endsWith(w) || (stem(w).length > 3 && y.startsWith(stem(w))) || (w.length - y.length < 4 && w.startsWith(stem(y))))) || (verb(w).length > 2 && verb(w) === verb(y)));
      return { x, ok: nouns.every(has), c: nouns.length / n.length, due: E.due(X.S, x, t).diff };
    }).filter(y => y.ok).sort((a, b) => b.c - a.c || (a.due == null ? 999 : a.due) - (b.due == null ? 999 : b.due));
    return L.length ? { task: L[0].x, done: typed.length > nouns.length || nouns.some(w => /^ge|iert$|t$/.test(w)), body: nouns.every(w => PARTS.test(w)) } : null;
  }
  const eats = raw => { const f = F.parse(raw, {}); return f.items.length > 0 && !f.unknown.length && !f.items.some(i => i.fuzzy); };
  function care(s, W, X, raw) {
    const c = careOf(s, X); if (!c || (!c.done && (c.body || eats(raw)))) return null; // „Nacken“ alone is no care, „Ananas“ is food
    const had = ((X.S.grooming || {}).last || {})[c.task.id] === W.d; return [{ k: 'care', d: W.d, id: c.task.id, had, n: c.task.name, v: 'erledigt', s: had ? 'schon eingetragen' : '' }];
  }
  // ---------- Clothes ----------
  const COL = w => w.replace(/(es|er|en|em|e)$/, '').replace(/((?:bl|gr)au)[srnm]$/, '$1'), WASH = /\b(in|zur) (die )?wasche\b|\bwaschen\b|\bdreckig\b|\bschmutzig\b|\bverschwitzt\b|\bwaschkorb\b|\bwaschekorb\b/, CLEAN = /\baus der wasche\b|\bgewaschen\b|\bsauber\b|\bwieder (da|im schrank|sauber)\b|\bzuruck( im schrank)?\b/;
  const TEE = s => s.replace(/\bt ?shirt\w*/g, 'tshirt').replace(/\bbusiness ?hemd\w*/g, 'businesshemd');
  // The words of a piece, read once for every wording of it
  const SEEN = new Map();
  function wordsOf(i) {
    const k = [i.label, i.cat, i.colorName, i.colorKey, i.brand].join(' | '); let x = SEEN.get(k);
    if (!x) { if (SEEN.size > 3000) SEEN.clear(); const L = TEE(N(k)).split(' '); SEEN.set(k, x = { L, C: L.map(COL), S: L.map(stem), own: TEE(N(i.label)).split(' ').map(COL) }); }
    return x;
  }
  // The pieces that fit every word: „grau“ before „dunkelgrau“, then the ones worn last. „Blaues Hemd“ means the light blue one, when there is no other
  function pieces(s, X) {
    const T = left(TEE(s), /^(teil|stuck|outfit|klamotten|sachen)$/).map(w => ({ w, c: COL(w), s: stem(w) })); if (!T.length) return [];
    const fits = (y, x, wide) => x.L.some((l, j) => l === y.w || l === y.c || x.C[j] === y.c || x.S[j] === y.s || (y.w.length > 4 && l.endsWith(y.w)) || (wide && y.c.length > 2 && x.C[j].endsWith(y.c)));
    const all = ((X.S.wardrobe || {}).items || []).filter(i => i.status === 'aktiv').map(i => ({ i, x: wordsOf(i) })), find = wide => all.filter(o => T.every(y => fits(y, o.x, wide))); let L = find(false); if (!L.length) L = find(true); if (!L.length) return [];
    const wear = {}; ((X.S.wardrobe || {}).wear || []).forEach(w => w.items.forEach(id => { if (!(wear[id] > w.date)) wear[id] = w.date; }));
    return L.map(o => ({ item: o.i, last: wear[o.i.id] || '', c: T.filter(y => o.x.own.includes(y.c)).length / o.x.own.length })).sort((a, b) => b.c - a.c || (a.last > b.last ? -1 : a.last < b.last ? 1 : 0));
  }
  function clothes(s, W, X) {
    const S = X.S, lab = i => cap(i.label), inW = ((S.wardrobe || {}).items || []).filter(i => i.laundry);
    if (/^(die |meine )?wasche (ist )?(fertig|gemacht|gewaschen|zuruck|erledigt|sauber)$|^(alles )?gewaschen$|^alles sauber$/.test(s)) return inW.length ? [{ k: 'clean', own: true, ids: inW.map(i => i.id), n: 'Wäsche zurück im Schrank', v: inW.length === 1 ? 'ein Teil' : inW.length + ' Teile' }] : [{ k: 'hint', own: true, n: 'Gerade ist nichts in der Wäsche', v: '', ask: true, later: 'Räumt alles aus der Wäsche zurück in den Schrank.' }];
    const on = WASH.test(s), off = !on && CLEAN.test(s), q = s.replace(on ? WASH : CLEAN, ' ').trim();
    if (on && (/^(das |mein )?(heutige[sn]? )?outfit( von)?$/.test(q.trim()) || /^(alles|sachen|klamotten)$/.test(left(q).join(' ')) || !left(q).length)) {
      const w = ((S.wardrobe || {}).wear || []).filter(y => y.date === W.d).slice(-1)[0], ids = w ? washOf(w.items.map(id => S.wardrobe.items.find(i => i.id === id)).filter(Boolean)) : []; if (!ids.length) return !w ? [{ k: 'hint', own: true, n: 'Kein Outfit eingetragen', v: dayWord(W.d, E.iso(X.now)), ask: true, later: 'Gilt für das Outfit, das du an dem Tag eingetragen hast.' }] : null;
      return [{ k: 'wash', own: true, ids: ids.map(i => i.id), n: list(ids.map(lab)), v: 'in die Wäsche' }];
    }
    if (on || off) { const L = pieces(q, X).filter(x => !!x.item.laundry === off); return L.length ? [{ k: off ? 'clean' : 'wash', own: true, ids: [L[0].item.id], n: lab(L[0].item), v: off ? 'zurück im Schrank' : 'in die Wäsche', s: !off && L[0].last ? 'zuletzt getragen ' + dayWord(L[0].last, E.iso(X.now)) : '' }] : null; }
    if (/^(das |mein )?(heutige[sn]? )?outfit( heute)? (getragen|angezogen|an)$|^(outfit )?angezogen$/.test(s) && W.d === E.iso(X.now)) { const o = X.fit ? X.fit(W.d) : null; return o && !(S.wardrobe.wear || []).some(w => w.date === W.d) ? [{ k: 'wear', d: W.d, n: 'Outfit getragen', v: '', s: o.names || '' }] : null; }
    return null;
  }
  // What goes into the wash after one day: the layer on the skin, no trousers, no pullover over a shirt, no coat and no shoes
  const SKIN = ['T-Shirt', 'Kragenshirt', 'Hemd', 'Business-Hemd'];
  function washOf(L) { const T = L.filter(i => SKIN.includes(i.cat) && !i.laundry); return T.length ? T : L.filter(i => /Pullover|Cardigan/.test(i.cat) && !i.laundry); }
  // ---------- Moving ----------
  const minsOf = s => { let m = s.match(/\b(\d{1,2}) ?(?:h|std|stunden?) ?(?:und )?(\d{1,2})? ?(?:min\w*|m)?\b/); if (m) return { v: +m[1] * 60 + +(m[2] || 0), m: m[0] }; if (/\b(eine )?(halbe|dreiviertel) ?stunde\b/.test(s)) { m = s.match(/\b(eine )?(halbe|dreiviertel) ?stunde\b/); return { v: m[2] === 'halbe' ? 30 : 45, m: m[0] }; } m = s.match(/\b(eine )?stunde\b/); if (m) return { v: 60, m: m[0] }; m = s.match(/\b(\d{1,3}) ?(?:min|minuten|minute)\b/); return m ? { v: +m[1], m: m[0] } : null; };
  function move(s, W) {
    const run = /\b(ge)?jogg\w*|\bgelaufen\b|\blaufen\b|\blauf\b|\bjoggen\b|\bgerannt\b/, str = /\b(ge)?dehn\w*|\bgestretcht\b|\bstretching\b|\bmobilitat\b|\bmobility\b/, kind = run.test(s) ? 'run' : str.test(s) ? 'stretch' : ''; if (!kind) return null;
    let q = s.replace(kind === 'run' ? run : str, ' '); const M = minsOf(q); if (M) q = q.replace(M.m, ' '); const km = q.match(/\b(\d{1,2}(?:[.,]\d{1,2})?) ?(?:km|kilometer)\b/); if (km) q = q.replace(km[0], ' ');
    const feel = kind === 'run' ? ['locker', 'gut', 'anstrengend'].find(w => q.includes(w)) : ''; if (feel) q = q.replace(feel, ' '); if (left(q.replace(/\s+/g, ' ').trim(), /^(runde|strecke|gemacht|gewesen|eine)$/).length) return null;
    if (kind === 'stretch') return [{ k: 'stretch', d: W.d, min: M ? M.v : 0, n: 'Dehnen', v: M ? M.v + ' Minuten' : 'erledigt' }];
    if (!M && !km) return null;
    return [{ k: 'run', d: W.d, min: M ? M.v : 0, km: km ? num(km[1]) : null, feel: feel || 'gut', n: 'Laufen', v: [km ? n1(num(km[1])) + ' km' : '', M ? M.v + ' Minuten' : 'wie viele Minuten?'].filter(Boolean).join(', '), ask: !M, pick: M ? null : ['30 Minuten', '45 Minuten', '60 Minuten'] }];
  }
  // ---------- Kind of day, influences, appointments ----------
  const KIND = [['ho', /\bhome ?office\b|\bmobiles arbeiten\b/, 'Homeoffice'], ['buero', /\b(im |ins )?buro\b/, 'Büro'], ['frei', /\bfrei( genommen)?\b|\burlaub\b|\bbruckentag\b|\bkrank ?geschrieben\b/, 'frei']];
  // „Urlaub vom 11. bis 15. Januar“, „11.1.-15.1. Urlaub“, „nächste Woche Homeoffice“: from a to b, the days that are free anyway stay out
  function kind(s, W, X, raw0) {
    const k = KIND.find(x => x[1].test(s)); if (!k) return null; let q = s.replace(k[1], ' '), a = W.f, b = W.f, name = ''; const t = E.iso(X.now), past = W.named && W.d < t && W.f < t, D = '(\\d{1,2})\\.(?:\\s?(\\d{1,2})\\.?)?';
    const raw = raw0.replace(/(\d\.?)\s*[-–]\s*(?=\d)/g, '$1 bis '), week = W.named ? null : raw.match(wordRe('(?:die\\s+ganze\\s+|ganze\\s+|in\\s+der\\s+)?(nächste[nr]?|naechste[nr]?|kommende[nr]?|diese[r]?)\\s+woche'));
    const span = raw.match(rx('(?:^|\\s)(?:(?:vom|von|ab)\\s+)?' + D + '\\s*bis\\s+(?:zum\\s+)?(\\d{1,2})\\.(?:\\s?(\\d{1,2})\\.?|\\s*(' + MONRE + ')\\.?)?(?=\\s|$)', 'iu')), till = span || week ? null : raw.match(/(?:^|\s)bis\s+(.+)$/i);
    if (week) { const now = /^d/i.test(week[1]), mo = E.addDays(E.weekStart(t), now ? 0 : 7); a = now ? t : mo; b = E.addDays(mo, 6); name = now ? 'Diese Woche' : 'Nächste Woche'; q = N(raw.replace(week[0], ' ')).replace(k[1], ' '); }
    else if (span) { // the end names the month, a beginning without one lies before it
      const z = when('am ' + span[3] + '.' + (span[4] ? span[4] + '.' : span[5] ? ' ' + span[5] : ''), X.now), x = z.named ? E.parse(z.f) : null, v = span[2] ? when('am ' + span[1] + '.' + span[2] + '.', X.now) : null; if (!x || (v && !v.named)) return null;
      b = z.f; const f = new Date(x.getFullYear(), x.getMonth() - (+span[1] > x.getDate() ? 1 : 0), +span[1]); a = v ? v.f : E.iso(f); if (a < t && b >= t) a = t; q = N(raw.replace(span[0], ' ')).replace(k[1], ' ');
    } else if (till) { const Z = when(till[1].replace(/^(zum|einschließlich)\s+/i, ''), X.now); if (Z.named) { a = W.named && !/(?:^|\s)bis\s/i.test(raw.slice(0, raw.length - till[1].length - 4)) ? when(raw.slice(0, raw.length - till[0].length), X.now).f : t; b = Z.f; q = N(when(raw.slice(0, raw.length - till[0].length), X.now).rest).replace(k[1], ' '); } }
    if (past) a = b = W.d; if (left(q.replace(/\s+/g, ' ').trim(), /^(mache|arbeite|tag|bis|einen|gehe|fahre|doch)$/).length || b < a || E.diffDays(a, b) > 60) return null;
    const days = []; for (let d = a; d <= b; d = E.addDays(d, 1)) if (a === b || (((X.S.settings || {}).week || {})[E.weekday(d)] || 'frei') !== 'frei') days.push(d);
    return days.length ? [{ k: 'kind', days, x: k[0], d: a, n: name || a === b ? name || cap(dayWord(a, t)) : a === t ? 'Heute bis ' + dayWord(b, t).replace(/^am /, '') : 'Vom ' + E.fmtShort(a) + ' bis ' + E.fmtShort(b), v: k[2], own: true }] : null;
  }
  const FACT = [['umfeld', /\b(kind|tochter|sohn|frau|mann|partnerin|partner|kollege|kollegin|jemand|familie|baby)( \w+){0,3} (krank|erkaltet|infekt|schnupfen|hustet)\b|\balle krank\b/], ['menschen', /\bviel unter menschen\b|\bviele menschen\b|\bmenschenmenge\b/], ['kalt', /\bausgekuhlt\b|\bgefroren\b|\bdurchgefroren\b/], ['spaet', /\bspat gegessen\b/],
    ['skip_zunge', /\bzungenschaber (vergessen|ausgelassen|nicht)\b|\b(ohne|kein) zungenschaber\b/], ['skip_floss', /\bzahnseide (vergessen|ausgelassen|nicht)\b|\b(ohne|keine) zahnseide\b/], ['skip_nase', /\bnasen(spulung|dusche) (vergessen|ausgelassen|nicht)\b|\b(ohne|keine) nasen(spulung|dusche)\b/]];
  function factor(s, W, X) { const f = FACT.find(x => x[1].test(s)); if (!f || left(s.replace(f[1], ' ').trim(), /^(gemacht)$/).length) return null; const had = !!((((X.S.health || {}).days || {})[W.d] || {}).f || {})[f[0]]; return [{ k: 'factor', d: W.d, f: f[0], had, n: H.FACTORS.find(y => y.id === f[0]).l, v: '', s: had ? 'schon eingetragen' : '' }]; }
  // „Zahnarzt am 12.1. um 9:30“: only with a day from today on
  const docName = d => d.title, FACHW = { allg: /\bhausarzt\w*|\ballgemeinarzt\w*/, hno: /\bhno( arzt\w*)?\b/, haut: /\bhautarzt\w*|\bdermatolog\w*/, augen: /\baugenarzt\w*/, zahn: /\bzahnarzt\w*|\bzahnreinigung\b|\bpzr\b|\bprophylaxe\b/, ortho: /\borthopad\w*/, neuro: /\bneurolog\w*/ };
  function docOf(s, X) { for (const d of (X.S.health || {}).doctors || []) { const re = FACHW[d.fach], t = words(d.title).find(w => w.length > 3 && !/^arzt/.test(w)); if (re && re.test(s)) return { d, re }; if (t && rx('\\b' + stem(t)).test(s)) return { d, re: rx('\\b' + stem(t) + '\\w*', 'g') }; } return null; }
  function appt(s, W, X) {
    const t = E.iso(X.now), y = docOf(s, X), c = W.time ? null : s.match(/(?:^| )(\d{1,2}):(\d{2})(?= |$)/); if (c && +c[1] < 24 && +c[2] < 60) { W = Object.assign({}, W, { time: pad(c[1]) + ':' + c[2] }); s = s.replace(c[0], ' '); } // „Hausarzt Freitag 8:30“
    if (!y || !W.named || W.f < t || (W.f === t && !W.time)) return null;
    const why = left(s.replace(y.re, ' ').trim(), /^(termin|arzttermin|beim|bei|wegen|arzt|arztin)$/); return [{ k: 'appt', d: W.f, time: W.time, doc: y.d.id, why: why.length ? why.join(' ') : '', n: docName(y.d), v: dayWord(W.f, t) + (W.time ? ', ' + RM.show(W.time) + ' Uhr' : ''), own: true }];
  }

  // ---------- Pages by name ----------
  const PAGES = [
    ['#/koerper/essen', 'Essen', /\bessen\b|\bernahrung\b|\bmahlzeit\w*|\bkalorien\b/], ['#/koerper/verlauf', 'Verlauf', /\bverlauf\w*|\btrends?\b|\bauswertung\b/], ['#/koerper/verlauf/gewicht', 'Gewicht', /\bgewicht\w*|\bwaage\b/], ['#/koerper/pflege', 'Pflege', /\bpflege\w*|\bkosmetik\b/],
    ['#/koerper/arzt', 'Arzt', /\b\w*arzt\w*|\btermine?\b|\bvorsorge\b/], ['#/koerper/arzt/medikamente', 'Medikamente', /\bmedikament\w*|\btabletten?\b/], ['#/koerper/arzt/bericht', 'Bericht für den Arzt', /\bbericht\b/], ['#/koerper/welle', 'Erkältungswelle', /\b(erkaltungs|grippe|infekt)?welle\b|\brki\b|\binfekt ?radar\b/],
    ['#/training', 'Training', /\btraining\w*|\bplan\b|\bgym\b|\bfitness\w*/], ['#/training/zuhause', 'Dehnen', /\bdehn\w*|\bmobilitat\b/], ['#/training/verlauf', 'Trainingsverlauf', /\bfortschritt\b|\btrainingsverlauf\b/], ['#/outfit', 'Outfit', /\boutfit\w*/], ['#/outfit/schrank', 'Schrank', /\b(kleider)?schrank\b|\bkleidung\b|\bwasche\b/], ['#/outfit/looks', 'Looks', /\blooks?\b/],
    ['#/outfit/reisen', 'Reisen', /\b(dienst|geschafts|urlaubs)?reisen?\b|\bpackliste\b|\bkoffer\b|\burlaub\b/], ['#/heute/morgen', 'Morgen', /\bmorgen\b/], ['#/einstellungen/erinnerungen', 'Erinnerungen', /\berinnerung\w*|\bnachricht\w*|\bpush\b/], ['#/einstellungen/aufkleber', 'Aufkleber', /\baufkleber\b|\bnfc\b|\bsticker\b/],
    ['#/einstellungen/daten', 'Daten', /\bbackup\b|\bdaten\b|\bsicher\w*/], ['#/einstellungen/bereiche', 'Bereiche', /\bbereiche?\b/], ['#/einstellungen/ich', 'Über mich', /\bwohnort\b|\bburotage\b|\bziele?\b|\buber mich\b/], ['#/einstellungen/app', 'Sperre und Aussehen', /\bsperre\b|\bfingerabdruck\b|\baussehen\b|\bdunkel\w*/], ['#/einstellungen', 'Einstellungen', /\beinstellung\w*/]
  ];
  function pages(s) { const q = s.replace(/\b(offne|zeige?|gehe? zu[rm]?|wo (ist|finde ich|sind|steht|stelle ich)|seite|andern|offnen|bearbeiten|einstellen)\b/g, ' '), L = PAGES.filter(p => p[2].test(q)); return L.filter(p => !left(q.replace(rx(p[2].source, 'g'), ' ').trim(), /^(meine?[rn]?|aufmachen|anzeigen|einen?|ubersicht)$/).length).slice(0, 2).map(p => ({ href: p[0], n: p[1] })); }

  // ---------- The text in pieces ----------
  // Commas outside of numbers, „und“, full stops, line breaks; each piece keeps its place in the text
  function split(text) {
    const re = /\n+|;|(?<!\d)\s*,|,(?!\d)|(?<=\p{L}{4})[.!](?=\s|$)|(?<![\p{L}\p{N}])(?:und|sowie|plus)(?![\p{L}\p{N}])|\s[+&]\s/giu, out = []; let a = 0, m, sep = '';
    const put = (x, y) => { const raw = text.slice(x, y), t = raw.trim(); if (t) out.push({ a: x + raw.indexOf(t), e: x + raw.indexOf(t) + t.length, raw: t, sep }); };
    while ((m = re.exec(text))) { put(a, m.index); sep = m[0]; a = m.index + m[0].length; } put(a, text.length);
    return out;
  }
  const SMALL = /(?<![\p{L}\p{N}])(?:nummer\s+\d+|(?:erste|zweite|dritte|vierte|fünfte)[rsnm]?|gerade|soeben|eben|jetzt|vorhin|schon|bitte|danach|dann|auch|nur|wieder|mal|es gab|gab es|und dazu)(?![\p{L}\p{N}])/giu;
  const WHOLE = [taken, care, clothes, factor, measure]; // these may hold an „und“ or a comma
  const HRS = /^((nur|etwa|circa|rund|gut|knapp|fast) )?\d{1,2}([.,:]\d{1,2})? ?(h|std|stunden?)( \d{1,2}( ?min\w*)?)?$/, SLEPT = /\bschlaf\b|geschlafen\b/; // „schlecht geschlafen, 5 Stunden“
  const ILL = /^(richtig |leicht |etwas )?(erkaltet|erkaltung|verkuhlt|krank|infekt|grippe)$/, HELP = /^(hilfe|help|beispiele?|(was|wie) (kannst|kann|geht|mache?) (du|ich|das|hier)?( hier| alles| eintragen| fragen| schreiben)*)$/;
  const ERRAND = /\b(kaufen|einkaufen|besorgen|bestellen|anrufen|abholen|mitbringen|erinner\w*|\w*reisen?)\b/; // „Milch kaufen“ is no glass of milk
  const NOTE = /^\s*(?:notiz|merke?(?:\s+dir)?|aufschreiben)\s*[:,]?\s+(.+)$/is;
  function read(text, X) {
    const t = E.iso(X.now), R = { parts: [], rest: [], note: {}, skip: [], ask: null, page: [] }; text = String(text || '').replace(/\b(Min|Std|ca|Dr|St|Sek)\./gi, '$1 '); if (!text.trim()) return R;
    const note = text.match(NOTE); if (note) { R.parts.push({ k: 'note', d: t, text: note[1].trim(), n: 'Notiz zum Tag', v: '', s: note[1].trim() }); return R; }
    if (HELP.test(N(text)) || text.trim() === '?') { R.help = true; return R; }
    if (asks(text)) { R.ask = answer(text, X); return R; }
    text = text.replace(/(?<=\p{L}):(?=\s|$)/gu, ' '); // „Mittag: Suppe“, the places in the text stay
    const P = split(text), food = [], keep = raw => (X.notes || []).includes(raw); let cur = null;
    const note1 = raw => ({ k: 'note', d: t, text: cap(raw), n: 'Notiz zum Tag', v: '', s: cap(raw), own: true }), miss = (v, raw) => { if (keep(raw)) R.parts.push(note1(raw)); else { R.rest.push(v); R.note[v] = raw; } }; // X.notes: pieces he wants as a note
    const use = (L, p) => L.forEach(x => { x.at = p.e; R.parts.push(x); }), flush = () => { if (food.length) eat(food.splice(0)); };
    const inherit = w => (w.named || !cur ? w : Object.assign({}, cur, { rest: w.rest, tz: w.tz || cur.tz, slot: w.slot || cur.slot, time: w.time || '', since: w.since || cur.since }));
    for (let i = 0; i < P.length; i++) {
      let hit = null, n = 1;
      const bare = HRS.test(N(P[i].raw)) && (P.length === 1 || P.some(p => SLEPT.test(N(p.raw)))) && !R.parts.some(x => x.k === 'sleep'), s0 = sleep(P[i].raw + (bare ? ' geschlafen' : ''), inherit(when(P[i].raw, X.now))); if (s0) hit = s0;
      for (let j = Math.min(P.length - 1, i + 5); !hit && j > i; j--) {
        const raw = text.slice(P[i].a, P[j].e), w = inherit(when(raw, X.now)), s = N(w.rest); if (!s) continue;
        for (const fn of WHOLE) if (!hit) hit = fn(s, w, X, raw); if (hit) { n = j - i + 1; if (w.named) cur = w; }
      }
      if (!hit) {
        const w0 = when(P[i].raw, X.now), w = inherit(w0), s = N(w.rest); if (w0.named) cur = w0;
        // „Halskratzen, gestern“: a day on its own belongs to what stands before it
        if (!s) { if (w0.named && R.parts.length + food.length) { flush(); R.parts.forEach(x => { if (!x.own && !x.fix) x.d = w0.d; }); } continue; }
        const w1 = left(s).join(' '), sick = R.parts.filter(x => x.k === 'sym' && !x.side).pop();
        if (ILL.test(w1)) hit = [{ k: 'hint', n: cap(w1.replace('erkalt', 'erkält').replace('verkuhl', 'verkühl')), v: 'was spürst du?', ask: true, pick: ['Schnupfen', 'Husten', 'Halsschmerzen', 'Gliederschmerzen'], own: true }];
        else if (sick && /^(weg|vorbei)$/.test(w1)) hit = [Object.assign({}, sick, { d: w0.named ? w.d : t, fix: true, tz: w.tz || 'ganz', v2: 0, days: 1, v: 'nicht mehr da', pick: null, s: '' })]; // „gestern Kopfschmerzen, heute weg“
        for (const fn of hit ? [] : [appt, kind, scales, body, weight, temp, move, taken, factor, measure, clothes, care]) if (!hit) hit = fn(s, w, X, P[i].raw);
        if (!hit && P.length > 1 && !left(s, /^(glaube|denke|vermute|hallo|danke|ok|okay|und)$/).length) continue; // „Ich glaube, …“
        if (!hit && P.length === 1 && (R.page = pages(s)).length) return R; // „Aufkleber“ is no liver
        if (!hit && ERRAND.test(s)) { flush(); miss(P[i].raw, P[i].raw); continue; }
        if (!hit) { w.rest = w.rest.replace(/^\s*(?:eiwei(?:ß|ss)|protein)\s+(\d{1,3})\s*(?:g|gramm)?\s*$/i, '$1 g Eiweiß'); const f = food[0]; if (f && (w0.named || w0.time || w0.slot) && ['d', 'time', 'slot'].some(k => f.w[k] !== w[k])) flush(); food.push(Object.assign({ w }, P[i])); continue; }
        if (w0.named) hit.forEach(x => { x.fix = true; });
      }
      flush(); use(hit, P[i + n - 1]); i += n - 1;
    }
    flush();
    // Food keeps the words between its pieces: „Brot mit Käse und Butter“
    function eat(L) {
      const w = L[0].w, txt = L.map((p, i) => (i ? (/[a-z+&]/i.test(p.sep) ? ' ' + p.sep.trim() : ',') + ' ' : '') + p.w.rest).join('').replace(SMALL, ' '), r = F.parse(txt, { foods: ((X.S.nutrition || {}).foods), portions: (X.S.nutrition || {}).portions, meals: (X.S.nutrition || {}).meals });
      // What is not understood, one line for each piece: whole as he wrote it, or the words that are left next to a food
      const home = it => { const g = N(it.seg || it.name); return g && L.find(p => { const own = N(p.w.rest); return own.includes(g) || g.includes(own); }); }, lost = new Map();
      r.unknown.forEach(u => { const p = L.find(y => y.raw.toLowerCase().includes(u)) || L[0], i = p.raw.toLowerCase().indexOf(u); lost.set(p, (lost.get(p) || []).concat(i < 0 ? u : p.raw.slice(i, i + u.length))); });
      r.items = r.items.filter(it => !(it.fuzzy && lost.has(home(it)))); // „braune Schuhe“ is no Brause
      if (r.items.length) { const slot = r.slot || w.slot; r.items.forEach((it, i) => R.parts.push({ k: 'food', d: w.d, slot, time: w.time, item: it, n: it.name, v: it.amt || '', s: [n1(it.p) + ' g Eiweiß', it.kcal == null ? '' : E.fmtNum(it.kcal, 0) + ' kcal'].filter(Boolean).join(', '), at: L[L.length - 1].e, fuzzy: !!it.fuzzy })); }
      lost.forEach((u, p) => { const v = r.items.some(it => home(it) === p) ? u.join(' ') : p.raw; miss(v, p.raw); });
      // Salt, zinc: known, but nothing worth counting. An amount („Skyr, 150 g“) and the name of a meal belong to what stands next to them
      L.forEach(p => { const q = N(p.w.rest.replace(SMALL, ' ')); if (lost.has(p) || r.items.some(it => home(it) === p) || (L.length > 1 && (!left(q).length || /^[\d.,]+ ?(g|gramm|kg|ml|cl|l|el|tl|stuck|scheiben?|portion(en)?|glas|tassen?)?$/.test(q) || F.parse(p.w.rest, {}).slot))) return; if (keep(p.raw)) R.parts.push(note1(p.raw)); else R.skip.push(p.raw); });
    }
    R.parts.forEach(x => { if (x.d > t && !x.own) { x.bad = true; x.s = 'geht nur bis heute'; } x.day = x.own || x.d === t ? '' : x.days > 1 ? 'seit ' + dayWord(x.d, t).replace(/^am (?=\d)/, 'dem ').replace(/^am /, '') + ({ nacht: ' Nacht', morgen: ' früh', abend: ' Abend' }[x.tz] || '') : dayWord(x.d, t); });
    if (!R.parts.length) { const L = pieces(N(text), X).slice(0, 3); if (L.length && N(text).split(' ').length < 5) R.items = L.map(x => x.item.id); }
    return R;
  }

  // ---------- Questions ----------
  const ASK = W_('wann|was|wie|wieviel|wieviele|welche[srnm]?|wo|wohin|warum|regnet|muss ich|soll ich|brauche ich|habe ich|hab ich|hatte ich|war ich|bin ich|gibt es|ist');
  const asks = text => /\?\s*$/.test(text) || rx('^\\s*' + ASK.source, 'iu').test(text);
  const QW = /\b(wann|was|wie|wieviel|wieviele|viel|viele|oft|welche[srnm]?|zuletzt|letzte[srnm]?|letztes mal|das letzte mal|mal|ich|habe|hab|hatte|war|bin|ist|muss|soll|brauche|nachste[srnm]?|wieder|eigentlich|denn|gehabt|gegessen|getrunken|genommen|getragen|an|gemacht|dran|fallig|schaff\w*|stemm\w*|kann|das|die|den|der|mein|meine|meinen|beim|im|in|am)\b/g;
  const plural = (n, one, many) => (n === 1 ? one : n + ' ' + many), times = n => (n === 1 ? 'einmal' : n + ' Mal');
  function answer(text, X) {
    const S = X.S, t = E.iso(X.now), R = range(text, X.now), W = when(R ? R.rest : text, X.now), s = N(text), q = N(W.rest), D = d => dayWord(d, t), last = /\b(wann|zuletzt|letzte\w*)\b/.test(s), often = /\bwie oft\b|\bwie viele? (mal|tage)\b/.test(s), next = /\bnachste\w*|\bwann (ist|habe ich) (mein|der|wieder)\b|\bwann muss\b/.test(s) && !/\bzuletzt\b|\bletzte/.test(s);
    const A = (a, sub, href, more) => Object.assign({ a, s: sub || '', href: href || '' }, more), days = (S.health || {}).days || {}, log = (S.nutrition || {}).log || {};
    const core = () => q.replace(QW, ' ').replace(/\s+/g, ' ').trim(), ahead = W.named ? W.f : t, yes = /^(habe?|hatte|war|bin|muss|arbeite) ich\b/.test(s);
    const state = () => { const w = H.warning(S, t); return A(H.LEVEL[w.level], w.red.concat(w.reasons).join(', ') + (w.level === 'arzt' ? '. 116 117, im Notfall 112' : ''), '#/koerper/verlauf'); };
    if (/\bbin ich (\w+ )?(krank|erkaltet)\b/.test(s) && !/\bwann\b|\bwie (lange|oft)\b/.test(s)) return state();
    // Colds
    if (/\berkalt\w*|\bkrank\b|\binfekt\w*|\bgrippe\b/.test(s) && !/welle\b|\bgeht um\b/.test(s)) {
      const L = H.episodes(S, t).filter(e => e.outcome !== 'abgewendet' || e.first.some(k => k !== 'kopf')), E1 = L.filter(e => e.outcome !== 'abgewendet'), year = L.filter(e => e.end >= (R ? R.a : E.addDays(t, -365)) && e.start <= (R ? R.b : t)), y1 = year.filter(e => e.outcome !== 'abgewendet'), sick = y1.filter(e => e.outcome === 'krank').length, off = year.length - y1.length, e = E1[E1.length - 1], lab = R ? cap(R.l) : 'In den letzten zwölf Monaten';
      const sum = (y1.length ? lab + ' ' + times(y1.length) + (!sick ? '' : y1.length === 1 ? ', richtig krank' : sick === y1.length ? (sick === 2 ? ', beide Male' : ', jedes Mal') + ' richtig krank' : ', davon ' + times(sick) + ' richtig krank') : lab + ' nicht') + (off ? '. ' + (off === 1 ? 'Einmal' : off + ' Mal') + ' hast du einen Infekt abgewendet.' : '.');
      if (often || R) return A(sum, '', '#/koerper/verlauf');
      if (!e) return A(L.length ? 'Zuletzt ' + D(L[L.length - 1].start) + ', aber abgewendet' : 'Noch keine Erkältung eingetragen', '', '#/koerper/verlauf');
      return A(e.outcome === 'laeuft' ? 'Gerade, seit ' + D(e.start).replace(/^am /, 'dem ') : 'Zuletzt ' + (e.start === e.end ? D(e.start) : 'vom ' + span(e.start, e.end, t)) + ', ' + H.OUTCOME[e.outcome], [ago(e.end, t) ? cap(ago(e.end, t)) + '.' : '', sum].filter(Boolean).join(' '), '#/koerper/verlauf');
    }
    if (/welle\b|\bgeht (gerade )?(was|etwas|viel) um\b|\bgeht um\b/.test(s) && X.wave) { const w = X.wave(); if (w) return A(w.a, w.s, '#/koerper/welle'); }
    if (X.due && /\bwas (steht|ist|muss|fallt)\b.*\b(an|dran|fallig|offen|machen|tun)\b|\bansteht\b|\bzu tun\b|\bnoch offen\b/.test(s) && !careOf(core(), X)) { const L = X.due(); return L.length ? A(list(L.slice(0, 5)) + (L.length > 5 ? ', dazu ' + (L.length - 5) + ' weitere' : ''), 'Heute', '#/heute') : A('Heute steht nichts mehr an', '', '#/heute'); }
    if (/\bwie geht (es )?mir\b|\bwie gehts mir\b/.test(s)) return state();
    // From his own entries only, no advice beyond that
    if (/\bwas (hilft|wirkt)\b/.test(s)) { const b = H.measureStats(S, H.episodes(S, t)).filter(x => x.n >= 2 && x.rate >= 0.5).sort((a, c) => c.rate - a.rate || c.n - a.n)[0]; return b ? A(b.m.l, 'Hat bei dir ' + b.ok + ' von ' + b.n + ' Mal geholfen', '#/koerper/verlauf') : A('Dafür fehlen noch Einträge', '', '#/koerper/verlauf'); }
    if (/\b(ins|im|zu) bett\b|\bschlafen gehen\b|\bbettzeit\b/.test(s) && !/\bzuletzt\b|\bletzte\w*|\bwar\b|\bgestern\b/.test(s)) return A('Um ' + RM.show(H.bedtime(S)) + ' Uhr', 'Schlafziel ' + n1(((S.health || {}).profile || {}).sleepGoal || 7.5) + ' h', '#/koerper/verlauf');
    // Clothes: what he wore, when he wore a piece, what comes next
    const wear = /\b(an|angezogen|getragen|anhatte|outfit|ziehe|anziehen|angehabt)\b/.test(s);
    if (/\bziehe\b|\banziehen\b|\bwelches outfit\b|\bbrauche ich\b.*\b(\w*jacke|mantel|pullover|schal|mutze)\b/.test(s) && !(W.named && W.d < t)) { const d = W.named ? W.f : t, o = X.fit ? X.fit(d) : null; return o ? A(o.names, cap(D(d)), d > t ? '#/heute/morgen' : '#/outfit', { fit: d }) : A('Dafür fehlt noch ein Outfit', '', '#/outfit'); }
    if (wear && /\b(was|welche\w*)\b/.test(s) && (W.named || /\bzuletzt\b/.test(s))) {
      const L = ((S.wardrobe || {}).wear || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)), w = W.named ? L.filter(y => y.date === W.d).pop() : L[L.length - 1];
      return w ? A(X.names ? X.names(w.items) : '', cap(D(w.date)), '#/outfit', { worn: w.date }) : A(W.named ? cap(D(W.d)) + ' ist kein Outfit eingetragen' : 'Noch kein Outfit eingetragen', '', '#/outfit');
    }
    const C = (wear || (last && !next)) ? pieces(core(), X) : [];
    if (C.length && (wear || C.length < 4)) { const n = ((S.wardrobe || {}).wear || []).filter(w => w.items.includes(C[0].item.id)).length; return C[0].last ? A(cap(D(C[0].last)), cap(C[0].item.label) + ', insgesamt ' + times(n) + ' getragen', '', { item: C[0].item.id, worn: C[0].last }) : A('Noch nicht getragen', cap(C[0].item.label), '', { item: C[0].item.id }); }
    // Appointments and check-ups
    const doc = docOf(s, X);
    if (doc || /\btermin\w*|\barzt\b|\bvorsorge\b/.test(s)) {
      const L = ((S.health || {}).appts || []).filter(a => !doc || a.doc === doc.d.id), up = L.filter(a => !a.done && a.date >= t).sort((a, b) => (a.date + (a.time || '') < b.date + (b.time || '') ? -1 : 1))[0], was = L.filter(a => a.done || a.date < t).sort((a, b) => (a.date < b.date ? 1 : -1))[0], title = a => ((((S.health || {}).doctors || []).find(d => d.id === a.doc) || {}).title || 'Arzt'), vs = doc ? ((S.health || {}).vorsorge || []).filter(v => v.doc === doc.d.id && v.last).sort((a, b) => (a.last < b.last ? 1 : -1))[0] : null;
      if (!/\bzuletzt\b|\bletzte\w*|\bwar ich\b/.test(s)) return up ? A(title(up) + ' ' + D(up.date) + (up.time ? ' um ' + RM.show(up.time) + ' Uhr' : ''), up.reason || '', '#/koerper/arzt') : A('Kein Termin eingetragen', doc && vs ? 'Zuletzt ' + D(vs.last) + ', ' + vs.name : '', '#/koerper/arzt');
      const d = was && (!vs || was.date >= vs.last) ? [was.date, title(was) + (was.reason ? ', ' + was.reason : '')] : vs ? [vs.last, vs.name] : null; return d ? A(cap(D(d[0])), [d[1], up ? 'Der nächste ist ' + D(up.date) + '.' : ''].filter(Boolean).join('. ').replace(/\.\./g, '.'), '#/koerper/arzt') : A('Kein Termin eingetragen', '', '#/koerper/arzt');
    }
    // Weight, sleep
    if (/\bwiege\b|\bgewogen\b|\b(korper)?gewicht\b|\bschwer\b|\bwog\b|\b(ab|zu)genommen\b/.test(s)) {
      const L = ((S.training || {}).bodyweight || []).filter(b => +b.kg > 0).slice().sort((a, b) => (a.date < b.date ? -1 : 1)), G = R ? L.filter(b => b.date >= R.a && b.date <= R.b) : [];
      if (R) return G.length ? A(G.length === 1 ? n1(G[0].kg) + ' kg' : 'Von ' + n1(G[0].kg) + ' auf ' + n1(G[G.length - 1].kg) + ' kg', cap(R.l), '#/koerper/verlauf/gewicht') : A(cap(R.l) + ' ist kein Gewicht eingetragen', '', '#/koerper/verlauf/gewicht');
      const B = W.named ? L.filter(b => b.date <= W.d) : L, b = B[B.length - 1]; if (!b) return A('Noch kein Gewicht eingetragen', '', '#/koerper/verlauf/gewicht');
      const p = L.filter(x => x.date <= E.addDays(b.date, -25)).pop(), df = p ? Math.round((b.kg - p.kg) * 10) / 10 : 0; return A(n1(b.kg) + ' kg', cap(D(b.date)) + (p ? (Math.abs(df) < 0.1 ? ', wie ' : ', ' + n1(Math.abs(df)) + ' kg ' + (df > 0 ? 'mehr' : 'weniger') + ' als ') + D(p.date) : ''), '#/koerper/verlauf/gewicht');
    }
    if (/\bschlaf\b|\bgeschlafen\b|\bschlafe\b/.test(s)) {
      const a = R ? R.a : E.addDays(t, -6), b = R ? R.b : t, L = []; for (let d = a; d <= b; d = E.addDays(d, 1)) if ((days[d] || {}).sleepH != null) L.push(days[d].sleepH); const av = L.length ? 'Im Schnitt ' + n1(L.reduce((x, y) => x + y, 0) / L.length) + ' h ' + (R ? R.l : 'in den letzten 7 Nächten') : '';
      const d = W.named ? W.d : t, x = days[d]; if (R || /\bschnitt\b/.test(s)) return A(av || 'Kein Schlaf eingetragen', L.length ? plural(L.length, 'eine Nacht', 'Nächte') + ' eingetragen' : '', '#/koerper/verlauf');
      return x && x.sleepH != null ? A(n1(x.sleepH) + ' h' + (x.sleepQ ? ', ' + QWORD[x.sleepQ] : ''), [cap(D(d)), av].filter(Boolean).join('. '), '#/koerper/verlauf') : A(cap(D(d)) + ' ist kein Schlaf eingetragen', av, '#/koerper/tag');
    }
    // Food
    const d0 = W.named ? W.d : t, tot = d => F.totals(log[d] || []);
    if (/\beiweiss\b|\bprotein\b/.test(s)) { const g = X.prot ? X.prot(d0) : Math.round(tot(d0).p), z = (S.settings || {}).proteinGoal || 0; return A(g + ' g Eiweiß', cap(D(d0)) + (z ? (g >= z ? ', Ziel geschafft' : ', noch ' + (z - g) + ' g bis ' + z) : ''), '#/koerper/essen'); }
    if (/\bkalorien\b|\bkcal\b/.test(s)) { const x = tot(d0); return A(x.n ? E.fmtNum(x.kcal, 0) + ' kcal' : 'Nichts eingetragen', cap(D(d0)), '#/koerper/essen'); }
    if (/\b(kaffee|espresso|koffein)\b/.test(s) && /\bviele?\b/.test(s)) { const c = (log[d0] || []).reduce((n, e) => n + (e.cups || 0), 0); return A(c ? plural(c, 'Ein Kaffee', 'Kaffee') : 'Kein Kaffee', cap(D(d0)), '#/koerper/essen'); }
    if (/\bviel\b/.test(s) && /\bgetrunken\b|\bwasser\b/.test(s)) { const x = tot(d0); return A(x.water ? n1(x.water / 1000) + ' l' : 'Nichts eingetragen', cap(D(d0)), '#/koerper/essen'); }
    if (/\bwas\b/.test(s) && /\bgegessen\b|\bgetrunken\b|\bgab es\b/.test(s)) { const L = log[d0] || [], x = tot(d0); return L.length ? A(list(L.map(e => e.name)), cap(D(d0)) + ', ' + Math.round(X.prot ? X.prot(d0) : x.p) + ' g Eiweiß, ' + E.fmtNum(x.kcal, 0) + ' kcal', '#/koerper/essen') : A(cap(D(d0)) + ' ist nichts eingetragen', '', '#/koerper/essen'); }
    if (X.meals && /\b(zu essen|koche|kochen|esse ich|soll ich essen|essensplan|wochenplan)\b/.test(s)) { const m = X.meals(ahead); return m ? A(m.a, m.s || cap(D(ahead)), '#/koerper/essen/ziele') : A('Noch kein Wochenplan', 'Die App macht einen unter Essen.', '#/koerper/essen/ziele'); }
    // Reminders and medicines
    const tk = taken(core(), Object.assign({}, W, { named: true }), X);
    if (tk) {
      const x = tk[0], at = d => (x.k === 'med' ? Object.values((((S.health || {}).intake || {})[d] || {})[x.id] || {}) : [((S.remind.done || {})[d] || {})[x.id]]).filter(Boolean).sort().pop(), clock = v => (v > 1e9 ? ' um ' + RM.show(pad(new Date(v).getHours()) + ':' + pad(new Date(v).getMinutes())) + ' Uhr' : ''); let d = W.d; if (!W.named) for (let i = 0; i < 35 && !at(d); i++) d = E.addDays(t, -i - 1);
      if (!at(d)) return A(W.named && W.d !== t ? 'Nein, ' + D(d) + ' nicht eingetragen' : 'Noch nicht eingetragen', x.n, '#/heute'); return A((/\bwann\b|\bzuletzt\b/.test(s) ? cap(D(d)) : d === t || W.named ? 'Ja, ' + D(d) : 'Heute noch nicht, zuletzt ' + D(d)) + clock(at(d)), x.n, '#/heute');
    }
    const ms = measure(core(), Object.assign({}, W, { named: true }), X); if (ms) { const on = d => ((days[d] || {}).meas || []).includes(ms[0].id), L = Object.keys(days).filter(d => d <= t && on(d)).sort(), d = L[L.length - 1]; return A(!d ? 'Noch nicht eingetragen' : yes && on(W.d) ? 'Ja, ' + D(W.d) : (yes ? cap(D(W.d)) + ' nicht, zuletzt ' : 'Zuletzt ') + D(d), ms[0].n, '#/koerper/verlauf'); }
    // Complaints
    const b = body(core().replace(/\b(wann|zuletzt)\b/g, ''), { d: t, tz: '' }, X);
    if (b && b[0].k === 'sym') {
      const ids = b[0].side ? ['l', 'r'].map(z => b[0].id.replace(/[lr]$/, z)) : [b[0].id], on = Object.keys(days).filter(d => d <= t && ids.some(i => ((days[d] || {}).sym || {})[i])).sort(), d = on[on.length - 1], name = b[0].side ? 'Schmerz ' + b[0].part : H.symLabel(ids[0]);
      const In = on.filter(x => x >= (R ? R.a : E.addDays(t, -89)) && x <= (R ? R.b : t)).length, sum = (R ? cap(R.l) : 'In den letzten 90 Tagen') + ' an ' + plural(In, 'einem Tag', 'Tagen'); if (!d) return A('Noch nie eingetragen', name, '#/koerper/verlauf');
      if (often || R) return A(In ? sum : (R ? cap(R.l) : 'In den letzten 90 Tagen') + ' nicht', name, '#/koerper/verlauf'); const k = ids.find(i => days[d].sym[i]);
      return A('Zuletzt ' + D(d) + ', ' + H.INT[Math.min(3, days[d].sym[k])] + (H.tzWords(days[d], k) ? ', ' + H.tzWords(days[d], k) : ''), name + '. ' + sum + '.', '#/koerper/verlauf');
    }
    // Training
    if (X.train && /\btrainieren?\b|\b(welche[srn]?|nachste[srn]?|was fur ein) (training|workout|trainingsplan)\b|\btraining\b.*\b(dran|an)\b/.test(s)) { const w = X.train(); return A(w.a, w.s, w.href || '#/training'); }
    if (/\btrainiert\b|\btraining\w*|\bgym\b|\bkrafttraining\b/.test(s)) {
      const L = ((S.training || {}).sessions || []).filter(x => !x.imported).sort((a, c) => (a.date < c.date ? -1 : 1)), x = L[L.length - 1], r = R || { a: E.weekStart(t), b: t, l: 'diese Woche' }, n = L.filter(y => y.date >= r.a && y.date <= r.b).length; if (!x) return A('Noch kein Training eingetragen', '', '#/training/verlauf');
      if (yes && W.named) { const y = L.filter(z => z.date === W.d).pop(); return y ? A('Ja, ' + D(W.d), y.name, '#/training/verlauf') : A(cap(D(W.d)) + (W.d === t ? ' noch nicht' : ' nicht') + ', zuletzt ' + D(x.date), x.name, '#/training/verlauf'); }
      return often || R ? A(n ? cap(r.l) + ' ' + times(n) : cap(r.l) + (r.b < t ? ' nicht' : ' noch nicht'), 'Zuletzt ' + D(x.date) + ', ' + x.name, '#/training/verlauf') : A(cap(D(x.date)) + ', ' + x.name, cap(r.l) + (n ? ' ' + times(n) : ' noch nicht') + '.', '#/training/verlauf');
    }
    if (/\bgelaufen\b|\bjogg\w*|\blaufen\b|\bgejoggt\b/.test(s)) { const L = ((S.training || {}).runs || []).slice().sort((a, c) => (a.date < c.date ? -1 : 1)), x = L[L.length - 1]; return x ? A(cap(D(x.date)) + ', ' + [x.km ? n1(x.km) + ' km' : '', x.min + ' Minuten'].filter(Boolean).join(', '), '', '#/training/verlauf') : A('Noch kein Lauf eingetragen', '', '#/training/verlauf'); }
    if (/\bgedehnt\b|\bdehnen\b/.test(s)) { const L = ((S.training || {}).routineLog || []).filter(r => r.id === 'dehnen' || r.id === 'haltung').map(r => r.date).sort(), x = L[L.length - 1]; return A(x ? cap(D(x)) : 'Noch nicht eingetragen', 'Dehnen', '#/training/zuhause'); }
    const ex = exercise(core(), S); if (ex) { const L = E.series(S, ex.id), x = L[L.length - 1], best = L.reduce((m, y) => (y.kg > m.kg ? y : m), L[0]), txt = y => (ex.type === 'time' ? y.reps + ' s' : n1(y.kg) + ' kg × ' + y.reps); return A(txt(x), cap(ex.name) + ', ' + D(x.date) + (best.kg > x.kg ? '. Am meisten waren es ' + txt(best) + ' ' + D(best.date) : ''), '#/training/verlauf'); }
    // Weather, going outside, the morning
    if (X.sun && /\bsonnen ?(auf|unter)gang\b|\bsonne\b.*\b(auf|unter)\b|\bwird es (\w+ )?(hell|dunkel)\b/.test(s)) { const u = X.sun(ahead), rise = /\baufgang\b|sonnenaufgang|\bauf\b|\bhell\b/.test(s), c = v => RM.show(v) + ' Uhr'; if (u) return A('Um ' + c(rise ? u.rise : u.set), cap(D(ahead)) + (rise ? ', Untergang um ' + c(u.set) : ', Aufgang um ' + c(u.rise)), '#/heute'); }
    if (/\brausgehen\b|\braus\b|\bspazieren\b|\bsonne\b/.test(s) && X.out) { const o = X.out(W.named ? W.f : t); return A(o || 'Kein Fenster hebt sich ab', cap(D(W.named ? W.f : t)), '#/heute'); }
    if (/\bwetter\b|\bregnet\b|\bregen\b|\bschneit\b|\bschnee\b|\bwarm\b|\bkalt\b|\bgrad\b|\bschirm\b|\bglatt\b/.test(s) && X.weather) { if (E.diffDays(t, ahead) > 2) return A('So weit reicht die Vorhersage nicht', 'Sie gilt für drei Tage.', '#/heute'); const w = X.weather(ahead, /\bwarm\b|\bkalt\b|\bgrad\b/.test(s) && /\b(ist|sind) es\b|\bgerade\b|\bjetzt\b|\bdraussen\b/.test(s) && !W.named); return w ? A(w.a, w.s, '#/heute') : A('Das Wetter ist gerade nicht da', '', '#/heute'); }
    if (/\b(los|losfahren|losgehen|abfahrt|abfahren)\b/.test(s) && X.way) { const d = W.named ? W.f : X.now.getHours() < 12 ? t : E.addDays(t, 1), w = X.way(d); return A(w.a, w.s, '#/heute/morgen'); }
    if (X.way && /\btasche\b|\bmitnehmen\b|\beinpacken\b|\bmitbringen\b/.test(s)) { const d = W.named ? W.f : X.now.getHours() < 12 ? t : E.addDays(t, 1), w = X.way(d); return A(w.bag || 'Nichts Besonderes', cap(D(d)), '#/heute/morgen'); }
    // Office, home office or free: „Muss ich morgen ins Büro?“, „Wann habe ich frei?“
    const at = /\bhome ?office\b/.test(s) ? 'ho' : /\bfrei\b|\burlaub\b/.test(s) ? 'frei' : /\bburo(tage?)?\b|\barbeiten?\b/.test(s) ? 'buero' : '';
    if (at) {
      const KN = { buero: 'Büro', ho: 'Homeoffice', frei: 'frei' }, kd = d => { const k = E.dayType(S, d); return k === 'homeoffice' ? 'ho' : k; }, why = d => [cap(E.fmtLong(d)), E.holidayOf(S, d)].filter(Boolean).join(', ');
      if (/\bwann\b|\bnachste\w*\b/.test(s)) { const back = /\bzuletzt\b|\bletzte\w*/.test(s); for (let i = back ? -1 : 0; Math.abs(i) < 120; i += back ? -1 : 1) { const d = E.addDays(t, i); if (kd(d) === at && !(i === 0 && /\bnachste\w*\b|\bwieder\b/.test(s))) return A(cap(D(d)), why(d), ''); } }
      const k = kd(ahead), hit = /\barbeite/.test(s) ? k !== 'frei' : k === at; return A((hit ? 'Ja, ' : 'Nein, ') + (k === 'frei' ? D(ahead) + ' hast du frei' : D(ahead) + ' ist ' + KN[k]), why(ahead), '');
    }
    if (/\bwelche[rs]? (wochen)?(tag|datum)\b|\bwas fur ein (wochen)?tag\b|\bder wievielte\b/.test(s)) return A(cap(E.fmtLong(ahead)), E.holidayOf(S, ahead), '');
    const fests = { ostern: 'ostermontag', pfingsten: 'pfingstmontag', weihnachten: 'erster weihnachtstag', himmelfahrt: 'christi himmelfahrt' }, fc = core().replace(/\b(lange|tage|noch|bis|es|sind|dauert|zu[mr]?)\b/g, ' ').replace(/\s+/g, ' ').trim(), fest = fests[fc] || fc;
    const isit = /\bfeiertag\b/.test(s) && W.named && !/\bwann\b|\bnachste\w*/.test(s), h0 = isit ? E.holiday(ahead, ((S.settings || {}).home || {}).reg) : ''; if (h0) return A('Ja, ' + h0, cap(E.fmtLong(ahead)), '');
    if (/\bfeiertag\w*/.test(s) || (/\bwann\b|\bwie (lange|viele tage)\b/.test(s) && fest.length > 6)) { for (let i = 0; i < 400; i++) { const d = E.addDays(t, i), h = E.holiday(d, ((S.settings || {}).home || {}).reg); if (h && (/\bfeiertag\w*/.test(s) || N(h) === fest)) return A((isit ? 'Nein, der nächste ist ' : '') + h + ' ' + D(d), cap(E.fmtLong(d)) + (i > 1 ? ', noch ' + i + ' Tage' : ''), ''); } }
    // Care
    const c = careOf(core(), X); if (c) { const u = E.due(S, c.task, t), l = (S.grooming.last || {})[c.task.id], nx = u.date ? (u.diff <= 0 ? 'Ist heute dran.' : 'Wieder ' + D(u.date) + '.') : ''; return A(l ? 'Zuletzt ' + D(l) : 'Noch nicht eingetragen', [c.task.name, nx].filter(Boolean).join('. ').replace(/\.\. /g, '. '), '#/koerper/pflege'); }
    // „Wann hatte ich zuletzt Pizza?“
    const f = words(core()).filter(w => !/^(zuletzt|letzten|mal|heute|gestern)$/.test(w)); if (f.length) { const has = e => { const L = toks([e.name, e.seg].join(' ')); return f.every(w => (w === 'kaffee' && e.cups > 0) || L.some(y => same(w, y) || (w.length > 3 && y.endsWith(stem(w))))); }, L = Object.keys(log).filter(d => d <= t && log[d].some(has)).sort(), d = L[L.length - 1], yes = /^(habe?|hatte) ich\b/.test(s) && !last; if (d && yes) return L.includes(d0) ? A('Ja, ' + D(d0), log[d0].filter(has).map(e => e.name + (e.time ? ' um ' + RM.show(e.time) + ' Uhr' : '')).join(', '), '#/koerper/essen') : A(cap(D(d0)) + ' nicht, zuletzt ' + D(d), log[d].find(has).name, '#/koerper/essen'); if (d) return often ? A(cap(R ? R.l : 'insgesamt') + ' an ' + plural(L.filter(x => !R || (x >= R.a && x <= R.b)).length, 'einem Tag', 'Tagen'), log[d].find(has).name, '#/koerper/essen') : A(cap(D(d)), log[d].filter(has).map(e => e.name + (e.time ? ' um ' + RM.show(e.time) + ' Uhr' : '')).join(', '), '#/koerper/essen'); const p = last || yes ? F.parse(core(), {}) : null; if (p && p.items.length && !p.unknown.length && !p.items[0].fuzzy) return A('Noch nicht eingetragen', p.items[0].name, '#/koerper/essen'); }
    const pg = pages(s); return pg.length ? { a: '', s: '', href: '', page: pg } : { a: '', s: '', href: '', none: true };
  }
  function exercise(s, S) { const T = words(s); if (!T.length) return null; const L = Object.values((S.training || {}).exercises || {}).filter(x => T.every(w => toks(x.name).some(y => same(w, y) || (stem(w).length > 4 && y.includes(stem(w)))))).filter(x => E.series(S, x.id).length); return L.sort((a, b) => { const l = x => E.series(S, x.id).slice(-1)[0].date; return l(a) < l(b) ? 1 : -1; })[0] || null; }

  const api = { N, when, range, split, read, asks, answer, dayWord, ago, pages, pieces, washOf, careOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Line = api;
})(typeof window !== 'undefined' ? window : globalThis);
