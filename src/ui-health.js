  // ---------- Gesundheit (UI) – inserted into app.js at build time ----------
  const H = window.Health;
  Object.assign(IC, {
    health: '<path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7.5 3c0 5.4-7.5 10-7.5 10z"/><path d="M7.5 12.5h2.5l1.5-2.5 2 4 1.5-1.5h1.5"/>',
    pill: '<g transform="rotate(-45 12 12)"><rect x="3.5" y="8.25" width="17" height="7.5" rx="3.75"/><path d="M12 8.25v7.5"/></g>',
    doc: '<path d="M6 4v5a4 4 0 0 0 8 0V4M10 13v2a4.5 4.5 0 0 0 9 0v-2"/><circle cx="19" cy="11" r="2"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/>',
    note: '<path d="M5 4.5h10l4 4v11H5z"/><path d="M15 4.5v4h4M8 12h8M8 15.5h6"/>',
    phone: '<path d="M6 4h3l1.5 4-2 1.5a10 10 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z"/>',
    print: '<path d="M7 9V4h10v5M7 17H5v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6h-2M8 14h8v6H8z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>', back: '<path d="M15 5l-7 7 7 7"/>', skip: '<path d="M6 5l8 7-8 7M18 5v14"/>',
    stretch: '<circle cx="12" cy="4.5" r="2"/><path d="M4 9.5l8 1 8-1M12 10.5v4l-4 6M12 14.5l4 6"/>'
  });
  const hday = d => (S.health.days || {})[d] || null;
  function hEdit(d) {
    const D = S.health.days; if (!D[d]) D[d] = { sym: {}, meas: [], f: {} };
    const x = D[d]; x.sym = x.sym || {}; x.meas = x.meas || []; x.f = x.f || {}; x.t = Date.now();
    if (d === E.today() && WX && WX.home && !x.wx) { const w = E.dayWeather(WX.home, d); if (w) x.wx = { tMin: Math.round(w.tMin), tMax: Math.round(w.tMax) }; }
    return x;
  }
  // One tap on a complaint: leicht, mittel, stark, wieder aus, in the entry of that time of day (2.16)
  function hcSym(d, tz, k) {
    const x = hEdit(d), e = H.tzEntry(x, tz || 'ganz'), v = ((e.sym[k] || 0) + 1) % 4;
    if (v) { e.sym[k] = v; e.none = false; } else delete e.sym[k];
    H.syncDay(x); save(); render();
  }
  const docById = id => S.health.doctors.find(x => x.id === id);
  const docName = id => { const x = docById(id); return x ? (x.title + (x.name ? ', ' + x.name : '')) : 'Arzt'; };
  const WARN_CLS = { ruhig: 'ok', achtung: 'warn', schonen: 'stop', arzt: 'stop' };
  const warnReasons = w => w.red.concat(w.reasons);
  const fmtTime = ts => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  // ---------- Inputs ----------
  const SCALE_NAME = { mood: 'Befinden', energy: 'Energie', stress: 'Stress', sleepQ: 'Schlafqualität' };
  function scaleCtl(d, key, val, lo, hi) {
    return `<div class="scale-wrap"><div class="scale" role="group" aria-label="${esc(SCALE_NAME[key] || key)}: 1 ${esc(lo)} bis 5 ${esc(hi)}">${[1, 2, 3, 4, 5].map(n => `<button data-a="hc.set" data-d="${d}" data-k="${key}" data-v="${n}" aria-pressed="${val === n}">${n}</button>`).join('')}</div><div class="scale-ends"><span>${esc(lo)}</span><span>${esc(hi)}</span></div></div>`;
  }
  function sleepCtl(d, v) {
    return `<div class="row wrap" style="gap:6px">${[5, 6, 7, 8, 9].map(n => `<button class="chip" data-a="hc.set" data-d="${d}" data-k="sleepH" data-v="${n}" aria-pressed="${v === n}">${n} h</button>`).join('')}
      ${v != null ? `<span class="stepper"><button class="icon-btn" data-a="hc.step" data-d="${d}" data-k="sleepH" data-v="-0.5" aria-label="Eine halbe Stunde weniger">${ic('minus')}</button><span class="num" aria-live="polite">${n0(v)} h</span><button class="icon-btn" data-a="hc.step" data-d="${d}" data-k="sleepH" data-v="0.5" aria-label="Eine halbe Stunde mehr">${ic('plus')}</button></span>` : ''}</div>`;
  }
  const breathCtl = (d, v) => seg('Atem', [['0', 'Frisch'], ['1', 'Geht so'], ['2', 'Schlecht']], v == null ? '' : String(v), { a: 'hc.breath', d });
  // tz: the time of day the chip edits (2.16); every chip carries it, so a tap always lands where it was shown
  function symChip(d, key, v, tz) {
    v = v || 0;
    return `<button class="schip${v ? ' on lvl' + v : ''}" data-a="hc.sym" data-d="${d}" data-tz="${tz || 'ganz'}" data-k="${esc(key)}" aria-label="${esc(H.symLabel(key))}: ${v ? H.INT[v] : 'nein'}"><span>${esc(H.symLabel(key))}</span><span class="dots" aria-hidden="true">${[1, 2, 3].map(i => `<i${i <= v ? ' class="on"' : ''}></i>`).join('')}</span></button>`;
  }

  // ---------- Times of day (2.16) ----------
  // Which time of day is being edited: what was tapped (for today only while the clock is still in that time of day),
  // otherwise today the current one and on earlier days the first entry of the day, or the whole day.
  // Since 2.21 always the whole day first (A19); a tapped time of day holds for that day (today until the clock moves on)
  function tzSel(d) {
    const t = E.today(), now = H.tzAt(new Date().getHours()), s = ui.hTz;
    if (s && s.d === d && (d !== t || s.k === 'ganz' || s.at === now)) return s.k;
    return 'ganz';
  }
  const tzEmpty = { sym: {}, none: false };
  // „Keine Beschwerden“ (2.21): one big tap above the complaint chips
  function noneChip(d, tz, e) { return `<button class="chip none-chip" data-a="hc.none" data-d="${d}" data-tz="${tz}" aria-pressed="${!!e.none}">${ic('check')}Keine Beschwerden</button>`; }
  const tzLabel = k => H.tzById(k).l;
  // Heute: whole day plus the four times of day as a small switch; a dot marks those with an entry
  function tzSeg(d, x, k) {
    return `<div class="seg tzseg" role="group" aria-label="Tageszeit">${H.TZ.map(z => {
      const p = H.entry(x, z.id), l = z.id === 'ganz' ? 'Ganztags' : z.l;
      return `<button data-a="hc.tz" data-d="${d}" data-v="${z.id}" aria-pressed="${z.id === k}"${p ? ` aria-label="${esc(l + ': ' + H.entryText(p))}"` : ''}>${esc(l)}${p ? `<i class="tzdot${p.none ? ' free' : ''}" aria-hidden="true"></i>` : ''}</button>`;
    }).join('')}</div>`;
  }
  // Gesundheit: the course of the day as a list; a tap on a row edits that time of day
  function tzList(d, x, k) {
    return `<div class="tzlist" role="group" aria-label="Tagesverlauf, Tageszeit wählen">${H.TZ.map(z => {
      const p = H.entry(x, z.id), txt = p ? H.entryText(p) : '';
      return `<button class="tzrow${p && !p.none ? ' has' : ''}${p && p.none ? ' free' : ''}" data-a="hc.tz" data-d="${d}" data-v="${z.id}" aria-pressed="${z.id === k}" aria-label="${esc(z.l + ', ' + z.h + ': ' + (txt || 'nichts eingetragen'))}"><span class="tzl"><b>${esc(z.l)}</b><span>${esc(z.h)}</span></span><span class="tzt">${txt ? esc(txt) : '<span class="muted">–</span>'}</span></button>`;
    }).join('')}</div>`;
  }
  function toggleChip(action, d, key, on, label) { return `<button class="chip" data-a="${action}" data-d="${d}" data-k="${esc(key)}" aria-pressed="${!!on}">${esc(label)}</button>`; }

  // ---------- Body map ----------
  const BM = {
    v: { base: '', parts: {
      kopf: '<circle cx="60" cy="20" r="14"/>', hals: '<rect x="53" y="34" width="14" height="10" rx="3"/>',
      schulter_r: '<ellipse cx="38" cy="52" rx="10" ry="7"/>', schulter_l: '<ellipse cx="82" cy="52" rx="10" ry="7"/>',
      brust: '<rect x="45" y="46" width="30" height="28" rx="6"/>', bauch: '<rect x="46" y="76" width="28" height="26" rx="6"/>',
      arm_r: '<rect x="25" y="60" width="11" height="54" rx="5" transform="rotate(8 30 87)"/>', arm_l: '<rect x="84" y="60" width="11" height="54" rx="5" transform="rotate(-8 90 87)"/>',
      hand_r: '<circle cx="25" cy="123" r="6"/>', hand_l: '<circle cx="95" cy="123" r="6"/>',
      huefte_r: '<rect x="45" y="104" width="14" height="40" rx="6"/>', huefte_l: '<rect x="61" y="104" width="14" height="40" rx="6"/>',
      knie_r: '<circle cx="52" cy="152" r="7"/>', knie_l: '<circle cx="68" cy="152" r="7"/>',
      schienbein_r: '<rect x="47" y="161" width="10" height="44" rx="5"/>', schienbein_l: '<rect x="63" y="161" width="10" height="44" rx="5"/>',
      fuss_r: '<ellipse cx="50" cy="213" rx="8" ry="5"/>', fuss_l: '<ellipse cx="70" cy="213" rx="8" ry="5"/>' } },
    h: { base: '<circle cx="60" cy="20" r="14"/><rect x="25" y="60" width="11" height="54" rx="5" transform="rotate(8 30 87)"/><rect x="84" y="60" width="11" height="54" rx="5" transform="rotate(-8 90 87)"/><circle cx="25" cy="123" r="6"/><circle cx="95" cy="123" r="6"/>', parts: {
      nacken: '<rect x="52" y="34" width="16" height="12" rx="4"/>', oberer_ruecken: '<rect x="42" y="46" width="36" height="30" rx="7"/>',
      unterer_ruecken: '<rect x="45" y="78" width="30" height="24" rx="6"/>', gesaess: '<rect x="44" y="104" width="32" height="20" rx="8"/>',
      oberschenkel_hl: '<rect x="45" y="126" width="14" height="28" rx="6"/>', oberschenkel_hr: '<rect x="61" y="126" width="14" height="28" rx="6"/>',
      wade_l: '<rect x="46" y="158" width="12" height="44" rx="6"/>', wade_r: '<rect x="62" y="158" width="12" height="44" rx="6"/>',
      ferse_l: '<ellipse cx="52" cy="211" rx="7" ry="5"/>', ferse_r: '<ellipse cx="68" cy="211" rx="7" ry="5"/>' } }
  };
  // x: the entry of the chosen time of day (2.16), tz its id
  function bodyMap(d, x, tz) {
    tz = tz || 'ganz';
    const fig = side => {
      const parts = Object.entries(BM[side].parts).map(([id, shape]) => {
        const r = H.regById(id), v = (x.sym || {})['bm:' + id] || 0;
        return `<g class="bm-r lv${v}" data-a="hc.bm" data-d="${d}" data-tz="${tz}" data-k="${id}" role="button" tabindex="0" aria-label="${esc(r.l)}: ${v ? H.INT[v] : 'keine Beschwerden'}"><title>${esc(r.l)}${v ? ', ' + H.INT[v] : ''}</title>${shape}</g>`;
      }).join('');
      return `<figure class="bm-fig"><svg viewBox="0 0 120 222" role="group" aria-label="Körper ${side === 'v' ? 'vorne' : 'hinten'}"><g class="bm-base">${BM[side].base}</g>${parts}</svg><figcaption>${side === 'v' ? 'Vorne' : 'Hinten'}</figcaption></figure>`;
    };
    const sel = Object.entries(x.sym || {}).filter(([k, v]) => k.startsWith('bm:') && v).map(([k, v]) => H.symLabel(k).replace('Schmerz ', '') + ' (' + H.INT[v] + ')');
    const when = tz === 'ganz' ? '' : ' ' + H.tzById(tz).w;
    return `<div class="bm">${fig('v')}${fig('h')}</div><p class="small muted" style="margin-top:6px">${sel.length ? 'Schmerzen' + esc(when) + ': ' + esc(sel.join(', ')) : 'Tippe auf eine Stelle: leicht, mittel, stark, wieder aus.'}</p>`;
  }

  const hungerChip = (d, x) => x.breath >= 1 ? `<div class="hunger">${toggleChip('hc.f', d, 'nuechtern', (x.f || {}).nuechtern, 'Bei Hunger aufgefallen')}</div>` : '';

  // ---------- Heute: reminders (care, check-ups, appointments, meds) ----------
  function medsDue(d) {
    const out = [];
    for (const m of S.health.meds) {
      if (!medActive(m, d)) continue;
      for (const t of m.times) {
        const skip = !!((((S.health.medSkip || {})[d] || {})[m.id] || {})[t]);
        out.push({ m, t, skip, done: skip || !!(((S.health.intake[d] || {})[m.id] || {})[t]) });
      }
    }
    return out.sort((a, b) => a.t < b.t ? -1 : 1);
  }
  function medActive(m, d) { return !m.stopped && m.start <= d && (!m.end || m.end >= d); }
  // Check-ups that are due and not put off: the same list on Heute and in the menu numbers (2.17)
  const vsOpen = d => S.health.vorsorge.map(v => ({ v, du: H.vorsorgeDue(S, v, d) })).filter(x => x.du.state === 'faellig' && !(x.v.snooze && x.v.snooze > d));
  const fuOpen = d => (S.health.followups || []).filter(f => !f.done && f.by <= E.addDays(d, 7));

  // ---------- Tageseintrag: the full check-in of any day, one page under Körper, Verlauf (2.38) ----------
  // Earliest day for entries after the fact; anything before is most likely a typo in the year
  const H_MIN = '2000-01-01';
  function viewCheckin() {
    const t = E.today();
    const d = ui.hDate && ui.hDate <= t && ui.hDate >= H_MIN ? ui.hDate : t;
    const x = hday(d) || { sym: {}, meas: [], f: {} };
    const groups = [...new Set(H.SYMPTOMS.map(s => s.g))];
    const custom = Object.keys(x.sym || {}).filter(k => k.startsWith('c:'));
    // Complaints per time of day (2.16): the list shows the course, the chips and the body map edit the chosen entry
    const tz = tzSel(d), e = H.entry(x, tz) || tzEmpty;
    const yr = d.slice(0, 4) !== t.slice(0, 4) ? ' ' + d.slice(0, 4) : '';
    // Any earlier day (2.16): the three last days at a tap, every other one with the arrows or the calendar
    const daySel = `<div class="row wrap hday">${seg('Tag', [[E.addDays(t, -2), E.WD_LONG[E.weekday(E.addDays(t, -2))]], [E.addDays(t, -1), 'Gestern'], [t, 'Heute']], d, { a: 'hc.date' })}
        <span class="hday-nav"><button class="icon-btn" data-a="hc.day" data-v="-1" aria-label="Einen Tag früher">${ic('back')}</button><input type="date" class="inline-date" value="${d}" min="${H_MIN}" max="${t}" data-c="hc.dateIn" aria-label="Tag wählen"><button class="icon-btn" data-a="hc.day" data-v="1" aria-label="Einen Tag später"${d >= t ? ' disabled' : ''}>${ic('chev')}</button></span></div>
      ${d !== t ? `<div class="hday-note"><div class="hday-txt"><span>Du trägst nach für <b>${esc(E.fmtLong(d) + yr)}</b>.</span><button class="link-btn small" data-a="hc.day" data-v="0">Zurück zu heute</button></div></div>` : ''}`;
    const f = x.f || {}, all = foldOpen('hc-all'), P = H.parts(x), join = L => L.filter(Boolean).join(', '), scale = (k, l, lo, hi) => `<div class="hrow"><span class="hlbl">${l}</span>${scaleCtl(d, k, x[k], lo, hi)}</div>`;
    const chips = (k, list, txt) => `<div class="schips">${list.map(n => `<button class="chip" data-a="hc.fnum" data-d="${d}" data-k="${k}" data-v="${n}" aria-pressed="${f[k] === n}">${txt(n)}</button>`).join('')}</div>`;
    const spots = Object.keys(e.sym || {}).filter(k => k.startsWith('bm:') && e.sym[k]).map(k => H.symLabel(k).replace('Schmerz ', '')), meas = (x.meas || []).map(id => (S.health.measures.find(m => m.id === id) || { l: id }).l);
    const body = `<section class="hc-main">${scale('mood', 'Befinden', 'schlecht', 'sehr gut')}
        <div class="hrow stack"><span class="hlbl">Beschwerden</span>${tzSeg(d, x, tz)}${noneChip(d, tz, e)}
        ${all ? `${groups.map(g => `<h3 class="mini-h">${g === 'Warnzeichen' ? 'Warnzeichen, bitte ärztlich abklären' : g}</h3><div class="schips">${H.SYMPTOMS.filter(s => s.g === g).map(s => symChip(d, s.id, e.sym[s.id], tz)).join('')}${g === 'Körper' ? custom.map(k => symChip(d, k, e.sym[k], tz)).join('') + `<button class="chip" data-a="hc.custom" data-d="${d}" data-tz="${tz}">${ic('plus')}Eigene</button>` : ''}</div>`).join('')}`
          : `<div class="schips">${H.QUICK.concat(Object.keys(e.sym || {}).filter(k => e.sym[k] && !k.startsWith('bm:') && !H.QUICK.includes(k))).map(k => symChip(d, k, e.sym[k], tz)).join('')}</div><button class="btn quiet list-all" data-a="fold" data-k="hc-all" aria-expanded="false">Alle Beschwerden</button>`}</div></section>
      <div class="rows">${P.some(p => p.k !== 'ganz') ? more('hc-course', 'Tagesverlauf', '', () => tzList(d, x, tz)) : ''}
        ${more('hc-map', 'Körperkarte', trunc(join(spots), 28), () => `<p class="small muted">Gilt für: ${esc(tzLabel(tz))}</p>${bodyMap(d, e, tz)}`)}
        ${more('hc-sleep', 'Schlaf', x.sleepH != null ? n0(x.sleepH) + ' h' : '', () => `<div class="hrow stack">${sleepCtl(d, x.sleepH)}${ghSleepLine(d, x)}</div>${scale('sleepQ', 'Schlafqualität', 'unruhig', 'erholsam')}`)}
        ${more('hc-vals', 'Energie, Stress, Atem', join([x.energy != null ? 'Energie\u00a0' + x.energy : '', x.stress != null ? 'Stress\u00a0' + x.stress : '', x.temp != null ? n0(x.temp) + '\u00a0°C' : '']), () => `${scale('energy', 'Energie', 'leer', 'voll da')}${scale('stress', 'Stress', 'ruhig', 'sehr hoch')}
          <div class="hrow"><span class="hlbl">Atem</span><div>${breathCtl(d, x.breath)}${hungerChip(d, x)}</div></div>
          <div class="hrow"><span class="hlbl">Temperatur</span><input type="text" inputmode="decimal" class="inline-num" value="${x.temp == null ? '' : n0(x.temp)}" placeholder="°C" data-c="hc.temp" data-d="${d}" data-tz="${tz}" aria-label="Körpertemperatur in Grad Celsius"></div>`)}
        ${more('hc-meas', 'Maßnahmen', trunc(join(meas), 28), () => `<div class="schips">${S.health.measures.map(m => toggleChip('hc.meas', d, m.id, (x.meas || []).includes(m.id), m.l)).join('')}<button class="chip" data-a="hc.measadd">${ic('plus')}Eigene</button></div>`)}
        ${more('hc-infl', 'Kaffee, Trinken, Einflüsse', join([f.kaffee != null ? f.kaffee + '\u00a0Kaffee' : '', f.wasser != null ? n0(f.wasser) + '\u00a0l' : '']), () => `<div class="hrow"><span class="hlbl">Kaffee</span>${chips('kaffee', [0, 1, 2, 3, 4, 5], n => n === 5 ? '5+' : n)}</div>
          <div class="hrow"><span class="hlbl">Getrunken</span>${chips('wasser', [1, 1.5, 2, 2.5, 3], n => n0(n) + (n === 3 ? '+' : '') + ' l')}</div>
          <div class="schips">${H.FACTORS.map(q => toggleChip('hc.f', d, q.id, f[q.id], q.l)).join('')}</div>
          <p class="small muted">Zungenschaber, Zahnseide und Nasenspülung gelten als gemacht, außer du markierst sie als ausgelassen.</p>${nutriHint(d)}`)}
        ${expDayRow(d)}
        ${more('hc-note', 'Notiz', x.note ? trunc(x.note, 24) : '', () => `<textarea class="area" rows="3" data-c="hc.note" data-i="hc.noteI" data-d="${d}" placeholder="Was dir sonst auffällt" aria-label="Notiz zum Tag">${esc(x.note || '')}</textarea>`)}
        ${more('hc-obs', 'Beobachtungen mit Foto', S.health.obs.length ? String(S.health.obs.length) : '', obsList)}</div>`;
    return daySel + body;
  }
  function obsList() {
    const obs = S.health.obs.slice().sort((a, b) => a.date < b.date ? 1 : -1);
    return `<button class="btn sm quiet" data-a="obs.new">Beobachtung festhalten</button><p class="small muted">z. B. Hautveränderung, Muttermal, Schwellung</p>${obs.length ? `<div class="obs-list">${obs.map(o => `<article class="obs"><div class="obs-art">${Photos.url('obs:' + o.id) ? `<img src="${Photos.url('obs:' + o.id)}" alt="Foto: ${esc(o.text)}">` : ic('note')}</div><div><div class="check-name">${esc(o.text)}</div><div class="check-meta">${E.fmtDate(o.date)}${o.region ? ', ' + esc(H.regById(o.region) ? H.regById(o.region).l : o.region) : ''}${o.fach ? ', ' + esc(H.FACH[o.fach] || '') : ''}</div><button class="link-btn small" data-a="obs.del" data-id="${o.id}">Löschen</button></div></article>`).join('')}</div>` : ''}`;
  }

  // ---------- Infections, one of the rows of Körper, Verlauf ----------
  function heatCalendar() {
    const t = E.today(), start = E.addDays(E.weekStart(t), -7 * 11);
    const cells = [];
    for (let w = 0; w < 12; w++) for (let k = 0; k < 7; k++) {
      const d = E.addDays(start, w * 7 + k);
      if (d > t) { cells.push(`<i class="hc-cell future" style="grid-column:${w + 2};grid-row:${k + 1}"></i>`); continue; }
      const x = hday(d), has = H.hasData(x), sc = has ? H.infScore(x) : 0;
      const lvl = !has ? 'none' : sc === 0 ? 'zero' : sc < 2 ? 'l1' : sc < 4 ? 'l2' : 'l3';
      const tip = E.fmtLong(d) + ': ' + (!has ? 'kein Eintrag' : sc === 0 ? 'keine Infekt-Anzeichen' : H.describe(x, H.infSyms(x)));
      cells.push(`<i class="hc-cell ${lvl}${x && x.breath === 2 ? ' br' : ''}" style="grid-column:${w + 2};grid-row:${k + 1}" title="${esc(tip)}"></i>`);
    }
    const rows = ['Mo', '', 'Mi', '', 'Fr', '', 'So'].map((l, k) => `<span class="hc-lbl" style="grid-column:1;grid-row:${k + 1}">${l}</span>`).join('');
    return `<div class="hc" role="img" aria-label="Infekt-Anzeichen der letzten 12 Wochen">${rows}${cells.join('')}</div>
      <div class="legend" style="flex-wrap:wrap"><span><span class="sw" style="background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--line)"></span>ohne Anzeichen</span><span><span class="sw" style="background:var(--h1)"></span>leicht</span><span><span class="sw" style="background:var(--h2)"></span>deutlich</span><span><span class="sw" style="background:var(--h3)"></span>stark</span><span><span class="sw hc-br-sw"></span>Punkt: Atem schlecht</span><span class="muted">leer: kein Eintrag</span></div>`;
  }
  // Next dental check from the user's own Vorsorge data, e.g. " (fällig ab März 2027)"
  function zahnNext() {
    const v = S.health.vorsorge.find(x => x.id === 'zahn'); if (!v) return '';
    const r = H.vorsorgeDue(S, v, E.today());
    if (!r.date) return '';
    const M = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
    return r.state === 'faellig' ? ' (schon fällig)' : ' (fällig ab ' + M[+r.date.slice(5, 7) - 1] + ' ' + r.date.slice(0, 4) + ')';
  }
  // Suspected trigger from the user's own data (breathHint). Show how the data looks for that, plus what usually helps.
  function breathHunch(br) {
    if ((S.health.profile || {}).breathHint !== 'hunger') return '';
    const f = br.factors.find(x => x.label === 'Lange nichts gegessen');
    let status = 'Markiere „Bei Hunger aufgefallen“, wenn du ihn bemerkst. Dann prüft die App deinen Verdacht.';
    if (f && f.nWith >= 3) status = f.diff >= 0.25 ? 'Bestätigt sich bisher: an Hunger-Tagen ist dein Atem im Schnitt ' + breathWord(f.avgWith) + ', sonst ' + breathWord(f.avgWithout) + '.' : 'Bisher kein klarer Zusammenhang mit Hunger. Bleib beim Markieren.';
    return `<div class="hunch"><h3 class="mini-h">Dein Verdacht: Mundgeruch bei Hunger</h3><p class="small ink2">${esc(status)}</p>
      <ul class="tips small"><li>Nicht zu lange ohne Essen: kleine Snacks wie Apfel oder Nüsse, dazu Wasser.</li><li>Zuckerfreier Kaugummi regt den Speichel an, wenn der Magen knurrt.</li><li>Bei Zungenbelag: Zungenschaber nutzen und beim Zahnarzt ansprechen. Die professionelle Zahnreinigung lässt sich gut mit der nächsten Kontrolle verbinden${zahnNext()}.</li></ul>${expActive() || !areaOn('exp') ? '' : '<button class="link-btn small" data-a="exp.new" data-k="fruehstueck">Als Experiment testen: zwei Wochen morgens etwas essen</button>'}</div>`;
  }
  const breathWord = v => v < 0.5 ? 'frisch' : v < 1.3 ? 'mittel' : 'schlecht';

  // ---------- Ärzte und Vorsorge ----------
  function vorsorgeStatus(du) {
    if (du.state === 'spaeter') return 'ab ' + du.year;
    if (du.checked) return 'laut Impfpass aktuell, beim Check-up geprüft';
    if (du.state === 'unknown') return 'Noch kein Datum. Wann warst du zuletzt?';
    if (du.state === 'faellig') return 'fällig seit ' + E.fmtDate(du.date);
    if (du.state === 'bald') return 'fällig am ' + E.fmtDate(du.date);
    return 'nächster Termin ab ' + E.fmtDate(du.date);
  }
  const vsRow = ({ v, du }) => `<li><span class="check" aria-hidden="true" style="box-shadow:none;color:${du.state === 'faellig' ? 'var(--rust)' : du.state === 'bald' ? 'var(--cognac)' : 'var(--muted)'}">${ic('cal')}</span><div class="check-body"><div class="check-name">${esc(v.name)}</div>
            <div class="check-meta ${du.state === 'faellig' ? 'over' : du.state === 'bald' ? 'due' : ''}">${vorsorgeStatus(du)}${v.est && v.last ? ', Datum geschätzt' : ''}</div>
            ${du.state === 'unknown' ? `<label class="small ink2 vs-date">Zuletzt am <input type="date" class="inline-num" value="" data-c="vs.last" data-id="${v.id}"></label>` : ''}
            <details class="how"><summary>${du.state === 'unknown' ? 'Mehr dazu' : 'Mehr dazu, Datum ändern'}</summary><p class="how-text">${esc((docById(v.doc) || { title: '' }).title)}, ${E.everyText(v.every)}. ${esc(v.note)}</p>
              <div class="row wrap" style="margin-top:8px">${du.state !== 'unknown' ? `<label class="small ink2 vs-date">Zuletzt am <input type="date" class="inline-num" value="${v.last || ''}" data-c="vs.last" data-id="${v.id}"></label>` : ''}<button class="btn sm quiet" data-a="ics.vs" data-id="${v.id}">${ic('cal')}Erinnerung in den Kalender</button></div></details></div></li>`;
  // ---------- Medikamente ----------
  function medRange(m, print) {
    if (m.stopped) return E.fmtDate(m.start) + ' bis ' + E.fmtDate(m.stopped) + (print ? '' : ', beendet');
    if (!m.end) return 'seit ' + E.fmtDate(m.start) + ', dauerhaft';
    const left = E.diffDays(E.today(), m.end);
    return E.fmtDate(m.start) + ' bis ' + E.fmtDate(m.end) + (!print && left >= 0 ? ', noch ' + (left + 1) + (left === 0 ? ' Tag' : ' Tage') : '');
  }
  const pl = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  // ---------- Bericht ----------
  function reportData() {
    const R = ui.rep || { range: '90', fach: 'alle', photos: true };
    const t = E.today(), from = R.range === 'alle' ? '0000-00-00' : E.addDays(t, -(+R.range));
    const fach = R.fach, all = fach === 'alle', gen = all || fach === 'allg';
    const rows = [], counts = {};
    let days = 0;
    for (const d of Object.keys(S.health.days).sort()) {
      if (d < from) continue;
      const x = S.health.days[d]; if (!H.hasData(x)) continue;
      days++;
      const syms = Object.entries(x.sym || {}).filter(([k, v]) => v && H.inFach(k, fach));
      syms.forEach(([k, v]) => { counts[k] = counts[k] || { label: H.symLabel(k), n: 0, sum: 0 }; counts[k].n++; counts[k].sum += v; });
      const extra = [];
      if (x.temp != null && gen) extra.push(n0(x.temp) + ' °C');
      if (x.breath != null && (all || ['allg', 'zahn', 'hno'].includes(fach))) extra.push('Atem ' + ['frisch', 'geht so', 'schlecht'][x.breath]);
      if (gen) { if (x.mood != null) extra.push('Befinden ' + x.mood + '/5'); if (x.sleepH != null) extra.push('Schlaf ' + n0(x.sleepH) + ' h'); if (x.stress != null) extra.push('Stress ' + x.stress + '/5'); }
      else if (fach === 'neuro') { if (x.sleepH != null) extra.push('Schlaf ' + n0(x.sleepH) + ' h'); if (x.sleepQ != null) extra.push('Schlafqualität ' + x.sleepQ + '/5'); }
      const meas = (all || ['allg', 'hno'].includes(fach)) ? (x.meas || []).map(id => (S.health.measures.find(m => m.id === id) || { l: id }).l) : [];
      if (!syms.length && !(gen && (x.note || (x.temp != null && x.temp >= 37.5)))) continue;
      // With times of day (2.16): "Kopfschmerzen (mittel; morgens, tagsüber)"
      rows.push({ d, syms: syms.map(([k, v]) => { const w = H.tzWords(x, k); return H.symLabel(k) + ' (' + H.INT[v] + (w ? '; ' + w : '') + ')'; }), extra, meas, note: gen ? (x.note || '') : '' });
    }
    const top = Object.values(counts).sort((a, b) => b.n - a.n);
    const eps = (all || ['allg', 'hno'].includes(fach)) ? H.episodes(S, t).filter(e => e.end >= from) : [];
    const obs = S.health.obs.filter(o => o.date >= from && (all || o.fach === fach || (o.region && (H.regById(o.region) || { fach: [] }).fach.includes(fach))));
    const meds = S.health.meds.filter(m => (!m.end || m.end >= from) && (!m.stopped || m.stopped >= from));
    const docs = S.health.doctors.filter(x => all || x.fach === fach).map(x => x.id);
    const qs = S.health.questions.filter(q => !q.done && docs.includes(q.doc));
    const talks = S.health.appts.filter(a => (a.done || a.date < t) && a.date >= from && docs.includes(a.doc) && (a.talk || a.next));
    let neuro = null;
    if (fach === 'neuro' || all) {
      const ds = Object.keys(S.health.days).filter(d => d >= from && H.hasData(S.health.days[d]));
      const rl = ds.filter(d => (S.health.days[d].sym || {}).beine_unruhig);
      const avg = list => { const v = list.map(d => S.health.days[d].sleepH).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      if (rl.length) neuro = { n: rl.length, of: ds.length, sleepWith: avg(rl), sleepWithout: avg(ds.filter(d => !rl.includes(d))) };
    }
    return { rows, top, eps, obs, meds, qs, talks, from, fach, days, neuro };
  }
  async function preloadObsPhotos() {
    ui.repPhotos = ui.repPhotos || {};
    for (const o of S.health.obs) {
      const k = 'obs:' + o.id; if (ui.repPhotos[k] || !Photos.url(k)) continue;
      try { const b = await Photos.get(k); if (b) ui.repPhotos[k] = await blobToDataURL(b); } catch (e) { /* skip */ }
    }
  }
  function reportHTML() {
    const D = reportData(), R = ui.rep, rec = S.health.record || {};
    const fachLabel = D.fach === 'alle' ? 'alle Bereiche' : (D.fach === 'allg' ? 'Hausarzt' : H.FACH[D.fach]);
    const birth = S.profile.birth ? E.fmtDate(S.profile.birth) : '';
    const sec = (title, body) => body ? `<section><h2>${esc(title)}</h2>${body}</section>` : '';
    const br = H.breathFactors(S);
    return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Gesundheitsübersicht ${esc(rec.name || S.profile.name || '')}</title>
      <style>body{font:11pt/1.45 'Segoe UI',Roboto,Arial,sans-serif;color:#1b2331;max-width:780px;margin:24px auto;padding:0 18px}h1{font-size:20pt;margin:0}h2{font-size:13pt;margin:22px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px}
      .meta{color:#555;margin:4px 0 0}table{width:100%;border-collapse:collapse;font-size:10pt}th,td{text-align:left;vertical-align:top;padding:5px 6px;border-bottom:1px solid #e2e2e2}th{background:#f3f3f1}
      .obs{display:flex;gap:12px;margin:8px 0;page-break-inside:avoid}.obs img{width:160px;height:160px;object-fit:cover;border-radius:6px;border:1px solid #ddd}.note{font-size:9pt;color:#666;margin-top:26px}
      .bar{position:sticky;top:0;background:#fff;padding:8px 0;margin-bottom:8px}.bar button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #999;background:#f6f6f4;cursor:pointer}
      @media print{.bar{display:none}body{margin:0 auto}section{page-break-inside:auto}tr{page-break-inside:avoid}}</style></head><body>
      <div class="bar"><button onclick="window.print()">Drucken oder als PDF speichern</button></div>
      <h1>Gesundheitsübersicht</h1>
      <p class="meta">${esc(rec.name || S.profile.name || '')}${birth ? ', geboren am ' + birth : ''}. Zeitraum: ${D.from === '0000-00-00' ? 'alle Einträge' : E.fmtDate(D.from) + ' bis ' + E.fmtDate(E.today())}. Für: ${esc(fachLabel)}. Erstellt am ${E.fmtDate(E.today())}.</p>
      ${sec('Feste Angaben', (rec.allergies || rec.conditions || rec.supplements || rec.notes) ? `<p>${rec.allergies ? '<b>Allergien und Unverträglichkeiten:</b> ' + esc(rec.allergies) + '<br>' : ''}${rec.conditions ? '<b>Vorerkrankungen:</b> ' + esc(rec.conditions) + '<br>' : ''}${rec.supplements ? '<b>Nahrungsergänzung:</b> ' + esc(rec.supplements) + '<br>' : ''}${rec.notes ? '<b>Hinweise:</b> ' + esc(rec.notes) : ''}</p>` : '')}
      ${sec('Unruhige Beine', D.neuro ? `<p>An ${D.neuro.n} von ${D.neuro.of} erfassten Tagen eingetragen.${D.neuro.sleepWith != null ? ' Schlaf an diesen Tagen im Schnitt ' + n0(Math.round(D.neuro.sleepWith * 10) / 10) + ' h' + (D.neuro.sleepWithout != null ? ', sonst ' + n0(Math.round(D.neuro.sleepWithout * 10) / 10) + ' h' : '') + '.' : ''}</p>` : '')}
      ${sec('Medikamente', D.meds.length ? `<table><tr><th>Medikament</th><th>Dosis</th><th>Zeiten</th><th>Zeitraum</th></tr>${D.meds.map(m => `<tr><td>${esc(m.name)}</td><td>${esc(m.dose || '')}</td><td>${esc(m.times.join(', '))}</td><td>${esc(medRange(m, true))}</td></tr>`).join('')}</table>` : '')}
      ${sec('Zusammenfassung', `<p>${pl(D.days, 'Tag', 'Tage')} erfasst, an ${pl(D.rows.length, 'Tag', 'Tagen')} mit Beschwerden.${D.top.length ? ' Häufigste Beschwerden: ' + esc(D.top.slice(0, 6).map(x => x.label + ' (' + x.n + '×, meist ' + H.INT[Math.round(x.sum / x.n)] + ')').join(', ')) + '.' : ''}${D.eps.length ? ' ' + pl(D.eps.length, 'Infekt-Episode', 'Infekt-Episoden') + '.' : ''}</p>`)}
      ${sec('Infekt-Episoden', D.eps.length ? `<table><tr><th>Zeitraum</th><th>Erste Anzeichen</th><th>Maßnahmen früh</th><th>Verlauf</th></tr>${D.eps.map(e => `<tr><td>${E.fmtShort(e.start)}${e.end !== e.start ? ' bis ' + E.fmtShort(e.end) : ''} (${e.length} T.)</td><td>${esc(e.first.map(H.symLabel).join(', '))}</td><td>${esc(e.early.map(id => (S.health.measures.find(m => m.id === id) || { l: id }).l).join(', '))}</td><td>${esc(H.OUTCOME[e.outcome])}${e.fever ? ', Fieber' : ''}</td></tr>`).join('')}</table>` : '')}
      ${sec('Tage mit Beschwerden', D.rows.length ? `<table><tr><th>Datum</th><th>Beschwerden</th><th>Weitere Angaben</th><th>Maßnahmen</th><th>Notiz</th></tr>${D.rows.map(r => `<tr><td>${E.fmtShort(r.d)}${r.d.slice(0, 4)}</td><td>${esc(r.syms.join(', ') || 'keine')}</td><td>${esc(r.extra.join(', '))}</td><td>${esc(r.meas.join(', '))}</td><td>${esc(r.note)}</td></tr>`).join('')}</table>` : '<p>Keine Beschwerden im Zeitraum.</p>')}
      ${sec('Selbstexperimente', expReport(D))}
      ${sec('Mundgeruch', (['alle', 'allg', 'zahn', 'hno'].includes(D.fach) && br.rated) ? `<p>${br.rated} Tage bewertet: frisch ${br.dist[0]}, geht so ${br.dist[1]}, schlecht ${br.dist[2]}.${br.factors.filter(f => f.diff >= 0.4).length ? ' Fällt zusammen mit: ' + esc(br.factors.filter(f => f.diff >= 0.4).map(f => f.label).join(', ')) + '.' : ''}</p>` : '')}
      ${sec('Beobachtungen', D.obs.length ? D.obs.map(o => `<div class="obs">${R.photos && ui.repPhotos && ui.repPhotos['obs:' + o.id] ? `<img src="${ui.repPhotos['obs:' + o.id]}" alt="">` : ''}<div><b>${E.fmtDate(o.date)}</b>${o.region && H.regById(o.region) ? ', ' + esc(H.regById(o.region).l) : ''}<br>${esc(o.text)}</div></div>`).join('') : '')}
      ${sec('Frühere Arztgespräche', D.talks.length ? D.talks.map(a => `<p><b>${E.fmtDate(a.date)}, ${esc(docName(a.doc))}</b>${a.reason ? ': ' + esc(a.reason) : ''}<br>${a.talk ? 'Besprochen: ' + esc(a.talk) + '<br>' : ''}${a.next ? 'Empfehlung: ' + esc(a.next) : ''}</p>`).join('') : '')}
      ${sec('Fragen an Sie', D.qs.length ? `<ul>${D.qs.map(q => `<li>${esc(q.text)}</li>`).join('')}</ul>` : '')}
      <p class="note">Selbst erfasste Angaben aus der App „Chris OS“. Keine ärztliche Dokumentation.</p></body></html>`;
  }
  function csvAll() {
    const head = ['Datum', 'Befinden', 'Energie', 'Stress', 'Schlaf (h)', 'Schlafqualität', 'Atem', 'Temperatur', 'Beschwerden', 'Maßnahmen', 'Einflüsse', 'Notiz'];
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [head.map(q).join(';')];
    for (const d of Object.keys(S.health.days).sort()) {
      const x = S.health.days[d]; if (!H.hasData(x)) continue;
      const f = x.f || {};
      lines.push([d, x.mood, x.energy, x.stress, x.sleepH != null ? n0(x.sleepH) : '', x.sleepQ, x.breath != null ? ['frisch', 'geht so', 'schlecht'][x.breath] : '', x.temp != null ? n0(x.temp) : '',
        Object.entries(x.sym || {}).filter(([, v]) => v).map(([k, v]) => { const w = H.tzWords(x, k); return H.symLabel(k) + ' ' + H.INT[v] + (w ? ' (' + w + ')' : ''); }).join(', '),
        (x.meas || []).map(id => (S.health.measures.find(m => m.id === id) || { l: id }).l).join(', '),
        [f.kaffee != null ? 'Kaffee ' + f.kaffee : '', f.wasser != null ? 'Getrunken ' + n0(f.wasser) + ' l' : '', ...H.FACTORS.filter(k => f[k.id]).map(k => k.l)].filter(Boolean).join(', '),
        x.note || ''].map(q).join(';'));
    }
    return '﻿' + lines.join('\r\n');
  }

  // ---------- Dialogs ----------
  const docOpts = sel => S.health.doctors.map(x => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.title + (x.name ? ', ' + x.name : ''))}</option>`).join('');
  function apptDialog(id, preset) {
    const a = id ? S.health.appts.find(x => x.id === id) : Object.assign({ doc: S.health.doctors[0].id, date: E.addDays(E.today(), 7), time: '09:00', reason: '' }, preset || {});
    ui.apptId = id || null;
    openDialog(`${dlgHead(id ? 'Termin bearbeiten' : 'Termin eintragen')}<form class="form-grid" id="appt-form" onsubmit="return false">
      <label class="field full"><span>Arzt</span><select name="doc">${docOpts(a.doc)}</select></label>
      <label class="field"><span>Datum</span><input type="date" name="date" value="${a.date}"></label>
      <label class="field"><span>Uhrzeit</span><input type="time" name="time" value="${a.time || ''}"></label>
      <label class="field full"><span>Anlass</span><input name="reason" value="${esc(a.reason || '')}" placeholder="z. B. Check-up, Kontrolle, Beschwerden"></label>
      <label class="field full"><span>Gehört zur Vorsorge (optional)</span><select name="vs"><option value="">–</option>${S.health.vorsorge.map(v => `<option value="${v.id}"${a.vs === v.id ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label></form>
      <div class="sheet-foot">${id ? `<button class="btn danger left" data-a="appt.del" data-id="${id}">${ic('trash')}Löschen</button>` : ''}<button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="appt.save">Speichern</button></div>`);
  }
  function noteDialog(id, docId) {
    const a = id ? S.health.appts.find(x => x.id === id) : { doc: docId || S.health.doctors[0].id, date: E.today(), reason: '' };
    ui.noteId = id || null;
    openDialog(`${dlgHead('Gespräch notieren')}<form class="form-grid" id="note-form" onsubmit="return false">
      <label class="field"><span>Arzt</span><select name="doc">${docOpts(a.doc)}</select></label>
      <label class="field"><span>Datum</span><input type="date" name="date" value="${a.date}"></label>
      <label class="field full"><span>Anlass</span><input name="reason" value="${esc(a.reason || '')}" placeholder="Worum ging es?"></label>
      <label class="field full"><span>Besprochen und Befund</span><textarea name="talk" rows="3" placeholder="Stichpunkte reichen">${esc(a.talk || '')}</textarea></label>
      <label class="field full"><span>Empfehlung und nächste Schritte</span><textarea name="next" rows="2">${esc(a.next || '')}</textarea></label>
      <label class="field"><span>Wiederkommen in</span><select name="follow"><option value="">–</option><option value="28">4 Wochen</option><option value="91">3 Monaten</option><option value="182">6 Monaten</option><option value="365">1 Jahr</option></select></label>
      <label class="field"><span>Vorsorge erledigt (optional)</span><select name="vs"><option value="">–</option>${S.health.vorsorge.map(v => `<option value="${v.id}"${a.vs === v.id ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label></form>
      <div class="sheet-foot"><button class="btn quiet left" data-a="note.med">${ic('pill')}Medikament verordnet</button><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="note.save">Speichern</button></div>`);
  }
  function docDialog(id) {
    const x = id ? docById(id) : { title: '', name: '', phone: '', note: '', fach: 'allg' };
    ui.docId = id || null;
    openDialog(`${dlgHead(id ? x.title : 'Arzt hinzufügen')}<form class="form-grid" id="doc-form" onsubmit="return false">
      <label class="field"><span>Fachrichtung</span><input name="title" value="${esc(x.title)}" placeholder="z. B. Urologe"></label>
      <label class="field"><span>Bereich im Bericht</span><select name="fach">${Object.entries(H.FACH).map(([k, l]) => `<option value="${k}"${k === x.fach ? ' selected' : ''}>${k === 'allg' ? 'Hausarzt' : l}</option>`).join('')}</select></label>
      <label class="field"><span>Name und Praxis</span><input name="name" value="${esc(x.name)}" ${id ? 'autofocus' : ''}></label>
      <label class="field"><span>Telefon</span><input name="phone" type="tel" value="${esc(x.phone)}"></label>
      <label class="field full"><span>Notiz</span><input name="note" value="${esc(x.note)}" placeholder="z. B. Online-Terminbuchung, Adresse"></label></form>
      <div class="sheet-foot">${id && !/^d-/.test(id) ? `<button class="btn danger left" data-a="doc.del" data-id="${id}">${ic('trash')}Löschen</button>` : ''}<button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="doc.save">Speichern</button></div>`);
  }
  function medDialog(id, preset) {
    const m = id ? S.health.meds.find(x => x.id === id) : Object.assign({ name: '', dose: '', times: ['08:00'], start: E.today(), end: E.addDays(E.today(), 6), note: '', by: '' }, preset || {});
    ui.medId = id || null;
    const days = m.end ? E.diffDays(m.start, m.end) + 1 : '';
    const T = [['07:00', 'morgens'], ['08:00', 'morgens'], ['12:00', 'mittags'], ['18:00', 'abends'], ['20:00', 'abends'], ['22:00', 'zur Nacht']];
    openDialog(`${dlgHead(id ? m.name : 'Medikament eintragen')}<form class="form-grid" id="med-form" onsubmit="return false">
      <label class="field"><span>Name</span><input name="name" value="${esc(m.name)}" ${id ? '' : 'autofocus'}></label>
      <label class="field"><span>Dosis wie verordnet</span><input name="dose" value="${esc(m.dose)}" placeholder="z. B. 1 Tablette oder dünn auftragen"></label>
      <div class="field full"><span>Zeiten</span><div class="schips">${T.map(([v, l]) => `<label class="chip"><input type="checkbox" name="time" value="${v}"${m.times.includes(v) ? ' checked' : ''} style="accent-color:var(--denim)"> ${v} ${l}</label>`).join('')}<input type="time" name="time2" class="inline-num" style="width:auto;padding:0 8px" value="${m.times.find(x => !T.some(([v]) => v === x)) || ''}" aria-label="Andere Uhrzeit"></div></div>
      <label class="field"><span>Ab</span><input type="date" name="start" value="${m.start}"></label>
      <label class="field"><span>Dauer in Tagen</span><input type="number" min="1" name="days" value="${days}" placeholder="leer = dauerhaft"></label>
      <label class="field full"><span>Hinweis</span><input name="note" value="${esc(m.note)}" placeholder="z. B. nach dem Essen"></label>
      <label class="field full"><span>Verordnet von</span><select name="by"><option value="">–</option>${docOpts(m.by)}</select></label></form>
      <div class="sheet-foot">${id ? `<button class="btn danger left" data-a="med.del" data-id="${id}">${ic('trash')}Löschen</button>` : ''}<button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="med.save">Speichern</button></div>`);
  }
  function obsDialog() {
    ui.obsPhoto = null;
    openDialog(`${dlgHead('Beobachtung festhalten')}<form class="form-grid" id="obs-form" onsubmit="return false">
      <label class="field full"><span>Was fällt dir auf?</span><textarea name="text" rows="3" autofocus placeholder="z. B. Muttermal am linken Unterarm wirkt größer"></textarea></label>
      <label class="field"><span>Datum</span><input type="date" name="date" value="${E.today()}"></label>
      <label class="field"><span>Körperstelle</span><select name="region"><option value="">–</option>${H.REGIONS.map(r => `<option value="${r.id}">${esc(r.l)}</option>`).join('')}</select></label>
      <label class="field"><span>Für den Bereich</span><select name="fach">${Object.entries(H.FACH).map(([k, l]) => `<option value="${k}"${k === 'haut' ? ' selected' : ''}>${k === 'allg' ? 'Hausarzt' : l}</option>`).join('')}</select></label>
      <div class="field"><span>Foto</span><label class="btn sm quiet">${ic('camera')}Foto wählen<input type="file" accept="image/*" capture="environment" class="sr" data-c="obs.photo"></label><span id="obs-ph" class="small muted"></span></div></form>
      <p class="small muted">Tipp: Für Hautveränderungen immer mit gleichem Abstand und Licht fotografieren und eine Münze oder ein Lineal daneben legen.</p>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="obs.save">Speichern</button></div>`);
  }

  // ---------- Home workout; stretching and its timer are in ui-mob.js ----------
  const chipGroup = (name, opts, val, a) => `<div class="schips" role="group" aria-label="${esc(name)}">${opts.map(([v, l]) => `<button class="chip" data-a="${a}" data-v="${v}" aria-pressed="${v === val}">${esc(l)}</button>`).join('')}</div>`;
  // What is next at home (2.36): what he chose today holds, otherwise the focus that rested longest, as long as last time
  function homeNow() {
    const d = E.today(), h = ui.home; if (h && h.own === d) return h;
    if (!ui.memo.home) ui.memo.home = Object.assign({ picks: {} }, GY.homeNext(S, Date.now()));
    return (ui.home = ui.memo.home);
  }
  const homeSet = o => { ui.home = Object.assign({}, homeNow(), o, { own: E.today() }); render(); };
  function careIcsDialog() {
    openDialog(`${dlgHead('Pflege-Erinnerungen in den Kalender')}<p class="how-text" style="margin-bottom:12px">Für jede gewählte Aufgabe entsteht eine Terminserie im festen Rhythmus, ab dem nächsten Fälligkeitstag. Der Kalender auf PC und Handy erinnert dich dann um 9 Uhr, auch wenn diese App zu ist. Er weiß allerdings nicht, wann du etwas früher erledigt hast.</p>
      <ul class="checklist" id="care-ics">${S.grooming.tasks.filter(t => !t.off).map(t => `<li><label class="toggle grow"><input type="checkbox" value="${t.id}"${t.every >= 14 ? ' checked' : ''}><span><span class="check-name">${esc(t.name)}</span> <span class="small muted">${E.everyText(t.every)}${t.weekend ? ', samstags' : ''}</span></span></label></li>`).join('')}</ul>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="care.icsSave">${ic('download')}Kalender-Datei speichern</button></div>`);
  }
  function careNewDialog() {
    openDialog(`${dlgHead('Eigene Erinnerung')}<form class="form-grid" id="care-form" onsubmit="return false">
      <label class="field full"><span>Was?</span><input name="name" autofocus placeholder="z. B. Zungenschaber erneuern"></label>
      <label class="field"><span>Alle wie viele Tage?</span><input type="number" name="every" min="1" value="30"></label>
      <label class="field"><span>Zuletzt erledigt</span><input type="date" name="last" value="${E.today()}"></label>
      <label class="field full"><span>Hinweis (optional)</span><input name="how"></label></form>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="care.save">Speichern</button></div>`);
  }

  // ---------- Actions ----------
  const HA = {
    'hc.date': el => { ui.hDate = el.dataset.v; render(); },
    // Day by day with the arrows, 0: back to today (2.16)
    'hc.day': el => { const t = E.today(), v = +el.dataset.v, cur = ui.hDate && ui.hDate <= t && ui.hDate >= H_MIN ? ui.hDate : t; const d = v ? E.addDays(cur, v) : t; ui.hDate = d > t ? t : d < H_MIN ? H_MIN : d; render(); },
    // Time of day for the complaints (2.16); today it holds while the clock stays in that time of day
    'hc.tz': el => { ui.hTz = { d: el.dataset.d, k: el.dataset.v, at: H.tzAt(new Date().getHours()) }; render(); },
    'hc.set': el => { const x = hEdit(el.dataset.d), k = el.dataset.k, v = +el.dataset.v; x[k] = x[k] === v ? null : v; if (k === 'sleepH') delete x.sleepGh; save(); render(); },
    'hc.step': el => { const x = hEdit(el.dataset.d), k = el.dataset.k; x[k] = Math.max(0, Math.min(14, (x[k] == null ? (x.gh && x.gh.sleepH != null ? x.gh.sleepH : 7) : x[k]) + (+el.dataset.v))); if (k === 'sleepH') delete x.sleepGh; save(); render(); },
    'hc.breath': el => { const x = hEdit(el.dataset.d), v = +el.dataset.v; x.breath = x.breath === v ? null : v; save(); render(); },
    // Complaints land in the entry of the time of day on the chip (2.16); day.sym is recomputed from all entries
    'hc.sym': el => { hcSym(el.dataset.d, el.dataset.tz, el.dataset.k); },
    'hc.bm': el => { hcSym(el.dataset.d, el.dataset.tz, 'bm:' + el.dataset.k); },
    'hc.none': el => {
      const d = el.dataset.d, tz = el.dataset.tz || 'ganz', x = hEdit(d), e = H.tzEntry(x, tz);
      if (e.none) { e.none = false; H.syncDay(x); save(); render(); return; }
      const prev = Object.assign({}, e.sym);
      e.sym = {}; e.none = true; H.syncDay(x); save(); render();
      if (Object.keys(prev).length) toast('Beschwerden entfernt', () => { const y = hEdit(d), f = H.tzEntry(y, tz); f.sym = prev; f.none = false; H.syncDay(y); });
    },
    'hc.meas': el => { const x = hEdit(el.dataset.d), k = el.dataset.k; x.meas = x.meas.includes(k) ? x.meas.filter(m => m !== k) : x.meas.concat([k]); save(); render(); },
    'hc.f': el => { const x = hEdit(el.dataset.d), k = el.dataset.k; if (x.f[k]) delete x.f[k]; else x.f[k] = true; save(); render(); },
    'hc.fnum': el => { const x = hEdit(el.dataset.d), k = el.dataset.k, v = +el.dataset.v; if (x.f[k] === v) delete x.f[k]; else x.f[k] = v; save(); render(); },
    'hc.custom': el => { ui.customDay = el.dataset.d; ui.customTz = el.dataset.tz || 'ganz'; openDialog(`${dlgHead('Eigene Beschwerde')}<label class="field"><span>Bezeichnung</span><input id="cust-in" autofocus placeholder="z. B. Ohrendruck"></label><div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="hc.customSave">Hinzufügen</button></div>`); },
    'hc.customSave': () => { const v = ($('#cust-in').value || '').trim(); if (!v) return; const x = hEdit(ui.customDay), e = H.tzEntry(x, ui.customTz || 'ganz'); e.sym['c:' + v] = 1; e.none = false; H.syncDay(x); save(); closeDialog(); render(); },
    'hc.measadd': () => openDialog(`${dlgHead('Eigene Maßnahme')}<label class="field"><span>Bezeichnung</span><input id="meas-in" autofocus placeholder="z. B. Ingwertee, Zink, Inhalieren"></label><div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="hc.measSave">Hinzufügen</button></div>`),
    'hc.measSave': () => { const v = ($('#meas-in').value || '').trim(); if (!v) return; S.health.measures.push({ id: uid('m'), l: v }); save(); closeDialog(); render(); },
    'obs.new': () => obsDialog(),
    'obs.save': async () => {
      const f = new FormData($('#obs-form')); const text = String(f.get('text') || '').trim();
      if (!text) { toast('Bitte kurz beschreiben, was dir auffällt.'); return; }
      const o = { id: uid('o'), date: f.get('date') || E.today(), text, region: f.get('region') || '', fach: f.get('fach') || 'allg' };
      S.health.obs.push(o);
      if (ui.obsPhoto) { await Photos.put('obs:' + o.id, ui.obsPhoto); ui.obsPhoto = null; }
      save(); closeDialog(); render(); toast('Beobachtung gespeichert');
    },
    'obs.del': el => confirmDlg('Beobachtung löschen?', 'Der Eintrag und sein Foto werden entfernt.', 'Löschen', async () => { S.health.obs = S.health.obs.filter(o => o.id !== el.dataset.id); try { await Photos.del('obs:' + el.dataset.id); } catch (e) { /* none */ } save(); render(); }, true),
    // doctors and appointments
    // From a check-up that is due, the appointment already knows what it is for (2.38)
    'appt.new': el => { const v = el && el.dataset.vs ? S.health.vorsorge.find(x => x.id === el.dataset.vs) : null; apptDialog(null, v ? Object.assign({ vs: v.id, reason: v.name }, docById(v.doc) ? { doc: v.doc } : {}) : null); },
    'appt.edit': el => apptDialog(el.dataset.id),
    'appt.save': () => {
      const f = new FormData($('#appt-form'));
      const data = { doc: f.get('doc'), date: f.get('date'), time: f.get('time') || '', reason: String(f.get('reason') || '').trim(), vs: f.get('vs') || '' };
      if (!data.date) { toast('Bitte ein Datum wählen.'); return; }
      if (ui.apptId) Object.assign(S.health.appts.find(a => a.id === ui.apptId), data); else S.health.appts.push(Object.assign({ id: uid('a'), done: false }, data));
      save(); closeDialog(); render(); toast('Termin gespeichert');
    },
    'appt.del': el => { S.health.appts = S.health.appts.filter(a => a.id !== el.dataset.id); save(); closeDialog(); render(); },
    'appt.note': el => noteDialog(el.dataset.id),
    'appt.quick': el => noteDialog(null, el.dataset.id),
    'note.med': () => { closeDialog(); medDialog(null); },
    'note.save': () => {
      const f = new FormData($('#note-form'));
      const data = { doc: f.get('doc'), date: f.get('date') || E.today(), reason: String(f.get('reason') || '').trim(), talk: String(f.get('talk') || '').trim(), next: String(f.get('next') || '').trim(), done: true };
      const vs = f.get('vs');
      let a;
      if (ui.noteId) { a = S.health.appts.find(x => x.id === ui.noteId); Object.assign(a, data); } else { a = Object.assign({ id: uid('a') }, data); S.health.appts.push(a); }
      if (vs) { const v = S.health.vorsorge.find(x => x.id === vs); if (v) v.last = a.date; a.vs = vs; }
      else if (a.vs) { const v = S.health.vorsorge.find(x => x.id === a.vs); if (v && (!v.last || v.last < a.date)) v.last = a.date; }
      const fol = +f.get('follow');
      if (fol) { S.health.followups = S.health.followups || []; S.health.followups.push({ id: uid('f'), doc: a.doc, by: E.addDays(a.date, fol), text: 'Termin bei ' + docName(a.doc) + ' vereinbaren' }); }
      save(); closeDialog(); render(); toast('Notiz gespeichert');
    },
    'fu.done': el => { const x = (S.health.followups || []).find(f => f.id === el.dataset.id); if (x) x.done = true; save(); render(); },
    'doc.new': () => docDialog(null),
    'doc.edit': el => docDialog(el.dataset.id),
    'doc.save': () => {
      const f = new FormData($('#doc-form')); const data = { title: String(f.get('title') || '').trim() || 'Arzt', fach: f.get('fach'), name: String(f.get('name') || '').trim(), phone: String(f.get('phone') || '').trim(), note: String(f.get('note') || '').trim() };
      if (ui.docId) Object.assign(docById(ui.docId), data); else S.health.doctors.push(Object.assign({ id: uid('doc') }, data));
      save(); closeDialog(); render();
    },
    'doc.del': el => { S.health.doctors = S.health.doctors.filter(x => x.id !== el.dataset.id); save(); closeDialog(); render(); },
    'q.new': el => { ui.qDoc = el.dataset.id; openDialog(`${dlgHead('Frage für ' + docName(el.dataset.id))}<label class="field"><span>Frage</span><textarea id="q-in" rows="3" autofocus></textarea></label><div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="q.save">Speichern</button></div>`); },
    'q.save': () => { const v = ($('#q-in').value || '').trim(); if (!v) return; S.health.questions.push({ id: uid('q'), doc: ui.qDoc, text: v, date: E.today(), done: false }); save(); closeDialog(); render(); toast('Frage notiert'); },
    'q.done': el => { const q = S.health.questions.find(x => x.id === el.dataset.id); q.done = true; save(); render(); toast('Frage abgehakt', () => { q.done = false; }); },
    // meds
    'med.new': () => medDialog(null),
    'med.edit': el => medDialog(el.dataset.id),
    'med.save': () => {
      const f = new FormData($('#med-form'));
      const name = String(f.get('name') || '').trim(); if (!name) { toast('Bitte einen Namen eintragen.'); return; }
      const times = [...f.getAll('time'), f.get('time2')].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).sort();
      if (!times.length) { toast('Bitte mindestens eine Zeit wählen.'); return; }
      const start = f.get('start') || E.today(), days = +f.get('days');
      const data = { name, dose: String(f.get('dose') || '').trim(), times, start, end: days ? E.addDays(start, days - 1) : null, note: String(f.get('note') || '').trim(), by: f.get('by') || '' };
      if (ui.medId) Object.assign(S.health.meds.find(m => m.id === ui.medId), data); else S.health.meds.push(Object.assign({ id: uid('med'), stopped: null }, data));
      save(); closeDialog(); render(); toast(rmMeds() ? 'Medikament gespeichert. Die Erinnerung kommt zur Uhrzeit aufs Handy.' : 'Medikament gespeichert');
    },
    'med.stop': el => { const m = S.health.meds.find(x => x.id === el.dataset.id); m.stopped = E.today(); save(); render(); toast('Beendet', () => { m.stopped = null; }); },
    'med.del': el => { S.health.meds = S.health.meds.filter(m => m.id !== el.dataset.id); save(); closeDialog(); render(); },
    // Due check-ups from Heute (2.17): done today, or shown again in four weeks
    'vs.done': el => { const v = S.health.vorsorge.find(x => x.id === el.dataset.id); if (!v) return; const prev = [v.last, v.snooze, v.est]; v.last = E.today(); delete v.snooze; delete v.est; save(); render(); toast(v.name + ' als erledigt eingetragen (heute). Das Datum änderst du unter Körper, Arzt, Vorsorge.', () => { v.last = prev[0]; if (prev[1]) v.snooze = prev[1]; if (prev[2]) v.est = prev[2]; }); },
    'vs.snooze': el => { const v = S.health.vorsorge.find(x => x.id === el.dataset.id); if (!v) return; v.snooze = E.addDays(E.today(), 28); save(); render(); toast(v.name + ': Erinnerung in vier Wochen wieder', () => { delete v.snooze; }); },
    'med.take': el => {
      const d = el.dataset.d, id = el.dataset.id, t = el.dataset.t; const I0 = S.health.intake;
      const K = ((S.health.medSkip || {})[d] || {})[id];
      if (K && K[t]) { delete K[t]; save(); render(); return; } // a skipped dose: tapping undoes the skip
      I0[d] = I0[d] || {}; I0[d][id] = I0[d][id] || {}; if (I0[d][id][t]) delete I0[d][id][t]; else I0[d][id][t] = Date.now(); save(); render();
    },
    // Skip one dose today (2.20): counts as settled, nothing is recorded as taken
    'med.skip': el => {
      const d = el.dataset.d, id = el.dataset.id, t = el.dataset.t, m = S.health.meds.find(x => x.id === id); if (!m) return;
      const K = S.health.medSkip = S.health.medSkip || {}; K[d] = K[d] || {}; K[d][id] = K[d][id] || {}; K[d][id][t] = Date.now();
      save(); render(); toast(m.name + ' um ' + t + ' heute ausgelassen', () => { delete K[d][id][t]; });
    },
    // calendar files
    'ics.appt': el => { const a = S.health.appts.find(x => x.id === el.dataset.id); download('termin-' + a.date + '.ics', H.ics([{ uid: a.id, date: a.date, time: a.time || '09:00', minutes: 45, title: 'Arzttermin: ' + docName(a.doc), desc: a.reason || '', alarms: ['-P1D', '-PT2H'] }]), 'text/calendar'); },
    'ics.vs': el => {
      const v = S.health.vorsorge.find(x => x.id === el.dataset.id), du = H.vorsorgeDue(S, v, E.today());
      let date = du.date ? E.addDays(du.date, -28) : E.addDays(E.today(), 7); if (date < E.today()) date = E.addDays(E.today(), 1);
      download('vorsorge-' + v.id + '.ics', H.ics([{ uid: 'vs-' + v.id + '-' + date, date, allDay: true, title: 'Termin vereinbaren: ' + v.name, desc: (du.date ? 'Fällig ab ' + E.fmtDate(du.date) + '. ' : 'Bitte prüfen, wann zuletzt. ') + docName(v.doc) + '. ' + v.note, alarms: ['PT9H'] }]), 'text/calendar');
    },
    'ics.jan': () => {
      const t = E.today(), ny = (+t.slice(0, 4)) + (t.slice(5) > '01-15' ? 1 : 0), date = H.firstMondayJan(ny);
      download('jahres-vorsorge-januar.ics', H.ics([{ uid: 'jan-vorsorge', date, time: '09:00', minutes: 15, title: 'Vorsorge-Termine für das Jahr vereinbaren', desc: 'Check-up, Hautkrebs-Screening, Zahnarzt und Impfpass prüfen. Was fällig ist, zeigt Chris OS auf Heute und unter Körper, Arzt.', rrule: 'FREQ=YEARLY', alarms: ['PT0M'] }]), 'text/calendar');
    },
    'ics.bed': () => {
      const P = S.health.profile || {}, bed = P.bed || '22:30';
      const [h, m] = bed.split(':').map(Number), rem = String(h * 60 + m - 15 < 0 ? 0 : Math.floor((h * 60 + m - 15) / 60)).padStart(2, '0') + ':' + String((h * 60 + m - 15) % 60).padStart(2, '0');
      let date = E.today(); while (![0, 1, 2, 3, 4].includes(E.weekday(date))) date = E.addDays(date, 1);
      download('bettzeit-erinnerung.ics', H.ics([{ uid: 'bettzeit', date, time: rem, minutes: 15, title: 'Schlafenszeit: in 15 Minuten ins Bett', desc: 'Damit du um ' + bed + ' Uhr im Bett bist und auf ' + n0(P.sleepGoal || 7.5) + ' Stunden kommst.' + ((P.triggers || []).includes('schlaf') ? ' Schlafmangel ist dein häufigster Erkältungs-Auslöser.' : ''), rrule: 'FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH', alarms: ['PT0M'] }]), 'text/calendar');
      toast('Kalender-Datei gespeichert: Sonntag bis Donnerstag um ' + rem + ' Uhr.');
    },
    'ics.fu': el => { const f = S.health.followups.find(x => x.id === el.dataset.id); let date = E.addDays(f.by, -14); if (date < E.today()) date = E.today(); download('termin-vereinbaren.ics', H.ics([{ uid: f.id, date, allDay: true, title: f.text, desc: 'Bis ' + E.fmtDate(f.by), alarms: ['PT9H'] }]), 'text/calendar'); },
    'ics.med': el => {
      const m = S.health.meds.find(x => x.id === el.dataset.id);
      const until = m.end ? m.end.replace(/-/g, '') + 'T235959' : null;
      download('medikament-' + m.name.toLowerCase().replace(/[^a-z0-9äöü]+/g, '-') + '.ics', H.ics(m.times.map(t => ({ uid: m.id + '-' + t.replace(':', ''), date: m.start, time: t, minutes: 5, title: m.name + (m.dose ? ', ' + m.dose : ''), desc: m.note || '', rrule: 'FREQ=DAILY' + (until ? ';UNTIL=' + until : ''), alarms: ['PT0M'] }))), 'text/calendar');
    },
    'care.icsOpen': () => careIcsDialog(),
    'care.icsSave': () => {
      const t = E.today();
      const ids = [...document.querySelectorAll('#care-ics input:checked')].map(x => x.value);
      if (!ids.length) { toast('Bitte mindestens eine Aufgabe wählen.'); return; }
      const evs = S.grooming.tasks.filter(task => ids.includes(task.id) && !task.off).map(task => {
        const du = E.due(S, task, t); let date = du.date && du.date >= t ? du.date : t;
        if (task.weekend) while (E.weekday(date) !== 6) date = E.addDays(date, 1);
        return { uid: 'care-' + task.id, date, allDay: true, title: 'Pflege: ' + task.name, desc: [task.how, task.with ? 'Womit: ' + task.with : ''].filter(Boolean).join(' '), rrule: task.weekend ? 'FREQ=WEEKLY;BYDAY=SA' : 'FREQ=DAILY;INTERVAL=' + task.every, alarms: ['PT9H'] };
      });
      download('pflege-erinnerungen.ics', H.ics(evs), 'text/calendar'); closeDialog(); toast(evs.length + (evs.length === 1 ? ' Terminserie' : ' Terminserien') + ' gespeichert. Datei öffnen, um sie in den Kalender zu übernehmen.');
    },
    'care.new': () => careNewDialog(),
    'care.save': () => {
      const f = new FormData($('#care-form')); const name = String(f.get('name') || '').trim();
      if (!name) { toast('Bitte eintragen, woran die App dich erinnern soll.'); return; }
      const t = { id: uid('c'), slot: 'rhythmus', name, every: Math.max(1, +f.get('every') || 30), how: String(f.get('how') || '').trim(), with: '', custom: true };
      S.grooming.tasks.push(t); S.grooming.last[t.id] = f.get('last') || E.today();
      save(); closeDialog(); render(); toast('Erinnerung angelegt');
    },
    'care.del': el => confirmDlg('Erinnerung entfernen?', 'Die Aufgabe verschwindet aus der Liste.', 'Entfernen', () => { S.grooming.tasks = S.grooming.tasks.filter(t => t.id !== el.dataset.id); delete S.grooming.last[el.dataset.id]; save(); render(); }, true),
    // report
    'rep.range': el => { ui.rep.range = el.dataset.v; render(); },
    'rep.fach': el => { ui.rep.fach = el.dataset.v; render(); },
    'rep.open': () => {
      const html = reportHTML();
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      const w = window.open(url, '_blank');
      if (!w) { download('gesundheitsbericht-' + E.today() + '.html', html, 'text/html'); toast('Der Bericht wurde als Datei gespeichert. Öffne sie und drucke von dort.'); }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    'rep.csv': () => download('gesundheit-' + E.today() + '.csv', csvAll(), 'text/csv'),
    // training: home workout
    'home.min': el => homeSet({ min: +el.dataset.v }),
    'home.focus': el => homeSet({ focus: el.dataset.v, picks: {} }),
    'home.start': () => {
      if (S.training.active) { location.hash = '#/training/session'; return; }
      const h = homeNow(), plan = H.homePlan(h.focus, h.min, h.picks); ui.home = null;
      startSessionWith({ plan: 'home', name: 'Heimtraining, ' + H.HOME_FOCUS[h.focus] + ' ' + h.min + ' Min.', items: plan.map(p => ({ ex: p.ex, ss: p.ss })) });
    },
    'routine.editOpen': () => openDialog(`${dlgHead('Deine Routine')}<p class="small muted" style="margin-bottom:10px">Eine Zeile pro Schritt.</p><label class="field"><span>Morgens</span><textarea id="rt-m" rows="5">${esc(S.grooming.routine.morgens.join('\n'))}</textarea></label><label class="field" style="margin-top:12px"><span>Abends</span><textarea id="rt-a" rows="5">${esc(S.grooming.routine.abends.join('\n'))}</textarea></label><div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="routine.editSave">Speichern</button></div>`),
    'routine.editSave': () => { const sp = v => v.split('\n').map(x => x.trim()).filter(Boolean); S.grooming.routine = { morgens: sp($('#rt-m').value), abends: sp($('#rt-a').value) }; save(); closeDialog(); render(); }
  };
  const HC = {
    'hc.temp': el => {
      const x = hEdit(el.dataset.d); const v = el.value.trim().replace(',', '.');
      if (v !== '' && (isNaN(+v) || +v < 34 || +v > 43)) { toast('Bitte die Temperatur in Grad eintragen, z. B. 37,2.'); return; }
      x.temp = v === '' ? null : Math.round(+v * 10) / 10;
      // Fever goes into the time of day chosen for the complaints (2.16)
      if (x.temp != null && x.temp >= 38) { const e = H.tzEntry(x, el.dataset.tz || 'ganz'); e.sym.fieber = Math.max(e.sym.fieber || 0, x.temp >= 39 ? 3 : 2); e.none = false; H.syncDay(x); }
      save(); render();
    },
    // Any earlier day from the calendar (2.16); a future day becomes today
    'hc.dateIn': el => { const v = el.value, t = E.today(); if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < H_MIN) return; ui.hDate = v > t ? t : v; render(); },
    'hc.note': el => { const x = hEdit(el.dataset.d); x.note = el.value; clearTimeout(ui.noteT); save(); },
    'ep.out': el => { S.health.epOut = S.health.epOut || {}; S.health.epOut[el.dataset.k] = el.value; save(); render(); },
    'vs.last': el => { const v = S.health.vorsorge.find(x => x.id === el.dataset.id); v.last = el.value || null; delete v.snooze; save(); render(); },
    'rec.set': el => { S.health.record[el.dataset.k] = el.value; save(); },
    'rep.photos': el => { ui.rep.photos = el.checked; },
    'home.pick': el => homeSet({ picks: Object.assign({}, homeNow().picks, { [el.dataset.slot]: el.value }) }),
    'obs.photo': async el => { const f = el.files[0]; if (!f) return; try { ui.obsPhoto = await shrink(f); $('#obs-ph').textContent = 'Foto übernommen'; } catch (e) { toast('Das Bild konnte nicht gelesen werden.'); } }
  };
  const HI = {
    'hc.noteI': el => { const x = hEdit(el.dataset.d); x.note = el.value; clearTimeout(ui.noteT); ui.noteT = setTimeout(save, 600); }
  };
  Object.assign(A, HA); Object.assign(C, HC); Object.assign(I, HI);
  // ---------- end Gesundheit ----------
