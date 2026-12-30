  // ---------- Trainer (2.17) ----------
  // Shares the scope of app.js. Rules and data in gym.js (window.Gym); here the views, dialogs and actions:
  // plan editing with the studio catalog, rest and effort in the session, the trainer page with tips, volume,
  // nutrition week plan and shopping list, the AI coach (own API key, only training data) and the import.
  ui.coach = { pick: null, q: '', grp: '', day: null, busy: false, msg: '', imp: null };
  const AI_KEY = 'chrisos.ai';
  const coach = () => S.coach;
  const restText = s => s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' min' : s + ' s';
  // Muscles as short labels for chips and lists
  const MS = () => GY.MUSCLES.filter(([k]) => k !== 'adduktor');

  // ---------- Training mode without unlocking (2.17) ----------
  // While a gym session runs (started less than four hours ago), coming back after a minute opens the training
  // without the fingerprint; everything else asks for it.
  // The same holds for a stretching session (2.32) for an hour; in it only the timer opens without the fingerprint.
  const mobKeep = () => { const a = S && S.mob && S.mob.active; return !!(a && Date.now() - a.start < 3600e3); };
  const trainingKeep = () => !!(S && S.training && S.training.active && Date.now() - S.training.active.start < 4 * 3600e3) || mobKeep();
  const limitedOk = r => r.top === 'training' && ((!mb.only && ['', 'session', 'trainer'].includes(r.sub || '')) || (r.sub === 'dehnen' && (mobKeep() || !!mb.fin)));
  const limitedNow = () => !!(WEB && Lock.limited && Lock.limited());

  // ---------- Lighter week ----------
  const deloadNow = () => !!(coach() && coach().deload && coach().deload === E.weekStart(E.today()));
  function coachPlanNote() {
    const co = coach() || {};
    if (deloadNow()) return `<div class="note info" style="margin-bottom:16px">${ic('info')}<div class="grow"><b>Leichte Woche:</b> Je Übung ein Satz weniger, gleiches Gewicht wie zuletzt und 3 bis 4 Wiederholungen Reserve. Ab Montag geht es normal weiter.</div><button class="btn sm quiet" data-a="deload.off">Beenden</button></div>`;
    if (co.deload && co.deload > E.today()) return `<div class="note info" style="margin-bottom:16px">${ic('info')}<div class="grow">Leichte Woche ab ${E.fmtDate(co.deload)} geplant.</div><button class="btn sm quiet" data-a="deload.off">Doch nicht</button></div>`;
    const n = GY.tips(S, E.today(), coachCtx()).length;
    return n ? `<div class="note info" style="margin-bottom:16px">${ic('info')}<div class="grow">Dein Trainer hat ${n === 1 ? 'einen Vorschlag' : n + ' Vorschläge'} für dich.</div><a class="btn sm quiet" href="#/training/trainer">Ansehen</a></div>` : '';
  }
  function coachCtx() {
    const T = GY.targets(S, E.today());
    const days = [...Array(7)].map((_, i) => E.addDays(E.today(), -i - 1)).filter(d => (S.nutrition.log[d] || []).length || S.training.protein[d]);
    const avg = days.length >= 4 ? days.reduce((a, d) => a + protTotal(d), 0) / days.length : null;
    return { proteinAvg: avg, proteinTarget: T.protein, tight: MB.tight(S, E.today()) };
  }

  // ---------- Exercise dialog: replace, remove, move ----------
  function exPlanActions(id) {
    const c = ui.exCtx, p = S.training.plans.find(x => x.id === c.plan); if (!p) return '';
    const alts = GY.alternatives(S, id).slice(0, 3);
    return `<div class="ex-acts"><h3 class="mini-h">Im Plan ${esc(p.name)}</h3>
      ${alts.length ? `<p class="small ink2" style="margin:0 0 6px">Varianten für dieselben Muskeln:</p><div class="alt-list">${alts.map(a => `<button class="alt" data-a="ex.swapPlan" data-id="${esc(a.id)}"><b>${esc(a.name)}</b><span>${esc(a.why)}</span></button>`).join('')}</div>` : ''}
      <div class="row wrap" style="margin-top:8px;gap:6px"><button class="btn sm quiet" data-a="ex.replace">${ic('swap')}Durch anderes Gerät ersetzen</button>
        <button class="btn sm ghost" data-a="ex.move" data-v="-1"${c.i === 0 ? ' disabled' : ''} aria-label="Weiter nach oben">Nach oben</button><button class="btn sm ghost" data-a="ex.move" data-v="1"${c.i >= p.items.length - 1 ? ' disabled' : ''} aria-label="Weiter nach unten">Nach unten</button>
        <button class="btn sm ghost" data-a="ex.remove"${p.items.length <= 1 ? ' disabled' : ''}>${ic('trash')}Aus dem Plan nehmen</button></div></div>`;
  }

  // ---------- Picker: library plus studio catalog ----------
  // mode: 'add' and 'replace' change a plan, 's-add' and 's-swap' only the running session (2.30; i is the entry then)
  function pickerDialog(mode, plan, i) {
    const live = mode.startsWith('s-'), a = S.training.active;
    ui.coach.pick = { mode, plan, i }; ui.coach.q = ''; ui.coach.grp = ''; ui.coach.kind = '';
    const p = S.training.plans.find(x => x.id === plan);
    const cur = mode === 'replace' && p && p.items[i] ? exById(p.items[i].ex) : mode === 's-swap' && a ? exById(a.entries[i].ex) : null;
    if (cur) ui.coach.grp = (GY.musclesOf(cur).p[0]) || '';
    const title = cur ? (live ? 'Heute statt ' + cur.name : cur.name + ' ersetzen') : live ? 'Heute dazu' : 'Zu ' + (p ? p.name : 'Plan') + ' hinzufügen';
    const chips = (act, list, val, label) => `<div class="chips pick-grp" role="group" aria-label="${label}">${list.map(([k, l]) => `<button class="chip" data-a="${act}" data-v="${k}" aria-pressed="${val === k}">${esc(l)}</button>`).join('')}</div>`;
    openDialog(`${dlgHead(title)}<input class="search" id="pick-q" placeholder="Suchen, z. B. Beinstrecker" data-i="pick.q" autocomplete="off">
      ${chips('pick.kind', [['', 'Alle Arten'], ...Object.entries(GY.KIND_NAME)], ui.coach.kind, 'Art')}
      ${chips('pick.grp', [['', 'Alle'], ...MS()], ui.coach.grp, 'Muskel')}
      <div id="pick-list">${pickList()}</div>
      <p class="hint" style="margin-top:12px">Der Katalog zeigt typische Geräte und Übungen für Studios: Maschinen, Kabelzug, Freihantel und Körpergewicht. Was es bei dir nicht gibt, blendest du mit „Gibt es nicht“ aus. Fehlt etwas, leg es als eigene Übung an; der Name reicht.</p>
      <div class="sheet-foot"><button class="btn quiet" data-a="pick.custom">${ic('plus')}Eigene Übung anlegen</button><button class="btn quiet" data-a="dlg.close">Schließen</button></div>`);
    document.querySelectorAll('#dlg .pick-grp').forEach(g => { const c = g.querySelector('[aria-pressed="true"]'); if (c) g.scrollLeft = Math.max(0, c.offsetLeft - g.offsetLeft - 24); });
  }
  function pickList() {
    const pk = ui.coach.pick || {}, q = GY.norm(ui.coach.q), grp = ui.coach.grp, kind = ui.coach.kind, a = S.training.active;
    const p = S.training.plans.find(x => x.id === pk.plan), taken = new Set(String(pk.mode).startsWith('s-') ? (a ? a.entries.map(e => e.ex) : []) : p ? p.items.map(it => it.ex) : []);
    const fits = c => !taken.has(c.id) && (!grp || c.muscles.p.includes(grp)) && (!kind || c.kind === kind) && (!q || GY.norm(c.name + ' ' + c.where + ' ' + c.group).includes(q));
    const home = String(pk.mode).startsWith('s-') && a && a.plan === 'home', rank = c => home && String(c.id).startsWith('h_') ? 0 : c.lib ? 1 : 2;
    const list = GY.entries(S, { home }).filter(fits).sort((x, y) => rank(x) - rank(y) || x.name.localeCompare(y.name, 'de'));
    const gone = coach().hidden.length ? GY.entries(S, { all: true }).filter(c => c.hidden && fits(c)) : [];
    const sub = c => { const l = c.lib ? lastTxt(c.id) : ''; return [GY.KIND_NAME[c.kind], c.muscles.p.map(k => GY.MUSCLE_NAME[k]).join(', '), c.where, l].filter(Boolean).join(', ') + (c.lib ? '' : ', Katalog'); };
    return (list.length ? `<p class="small muted pick-n">${list.length} ${list.length === 1 ? 'Übung' : 'Übungen'}</p><ul class="pick-list">${list.map(c => `<li><button class="pick-row" data-a="pick.do" data-id="${esc(c.id)}"><span class="pick-name">${esc(c.name)}</span><span class="pick-sub">${esc(sub(c))}</span></button>${c.lib ? '' : `<button class="btn sm ghost" data-a="pick.hide" data-id="${esc(c.id)}" aria-label="${esc(c.name)}: gibt es nicht in meinem Studio">Gibt es nicht</button>`}</li>`).join('')}</ul>`
      : `<p class="small ink2" style="margin-top:10px">Nichts gefunden. Leg die Übung als eigene an.</p>`)
      + (gone.length ? `<details class="how"><summary>Ausgeblendet (${gone.length})</summary><ul class="pick-list">${gone.map(c => `<li><span class="pick-row"><span class="pick-name">${esc(c.name)}</span></span><button class="btn sm ghost" data-a="pick.show" data-id="${esc(c.id)}">Gibt es doch</button></li>`).join('')}</ul></details>` : '');
  }
  function customDialog() {
    const pk = ui.coach.pick || {};
    openDialog(`${dlgHead('Eigene Übung anlegen')}<form class="form-grid" id="cu-form" onsubmit="return false">
      <label class="field full"><span>Name</span><input name="name" autofocus placeholder="z. B. Beinstrecker einbeinig" value="${esc(ui.coach.q || '')}"></label>
      <label class="field full"><span>Gerät oder Ort</span><input name="where" placeholder="z. B. Gerätenummer oder Kabelzug unten"></label>
      <label class="field"><span>Muskel</span><select name="group">${GY.GROUP_OPTS.map(([g]) => `<option>${esc(g)}</option>`).join('')}</select></label>
      <label class="field"><span>Art</span><select name="kind">${Object.entries(GY.KIND_NAME).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label>
      <label class="field"><span>Zählt für</span><select name="focus"><option value="">Automatisch, nach Muskel</option><option value="haltung">Haltung</option><option value="aufbau">Aufbau</option><option value="beides">Beides</option></select></label>
      <label class="field"><span>Gewicht</span><select name="unit"><option value="kg">kg</option><option value="kg je Hand">kg je Hand</option></select></label>
      <label class="field"><span>Sätze</span><input name="sets" type="number" min="1" max="8" value="3"></label>
      <label class="field"><span>Pause in Sekunden</span><input name="rest" type="number" min="15" max="600" step="15" value="90"></label>
      <label class="field"><span>Wiederholungen von</span><input name="repMin" type="number" min="1" max="60" value="10"></label>
      <label class="field"><span>bis</span><input name="repMax" type="number" min="1" max="90" value="15"></label>
      <label class="field"><span>Startgewicht</span><input name="start" type="number" inputmode="decimal" min="0" step="0.5"></label>
      <label class="field"><span>Steigerung in kg</span><input name="inc" type="number" inputmode="decimal" min="0" step="0.25" value="2.5"></label></form>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="custom.save">${String(pk.mode).startsWith('s-') ? 'Anlegen und starten' : pk.plan ? 'Anlegen und hinzufügen' : 'Anlegen'}</button></div>`);
  }
  function pickDo(id) {
    const pk = ui.coach.pick; if (!pk) return;
    if (pk.mode === 's-swap') { ui.coach.pick = null; sessionSwap(pk.i, id); return; }
    if (pk.mode === 's-add') { ui.coach.pick = null; sessionAdd(id); return; }
    const p = S.training.plans.find(x => x.id === pk.plan);
    if (pk.mode === 'replace') { const old = GY.planReplace(S, pk.plan, pk.i, id); if (!old) return; save(); if (!planReturn()) closeDialog(); render(); toast(exName(old) + ' ersetzt durch ' + exName(id), () => { GY.planReplace(S, pk.plan, pk.i, old); }); }
    else { if (!GY.planAdd(S, pk.plan, id)) return; save(); if (!planReturn()) closeDialog(); render(); toast(exName(id) + ' zu ' + (p ? p.name : 'Plan') + ' hinzugefügt. Gerät und Startgewicht trägst du mit dem Stift ein.', () => { const q = S.training.plans.find(x => x.id === pk.plan), i = q ? q.items.map(it => it.ex).lastIndexOf(id) : -1; if (i >= 0) q.items.splice(i, 1); }); }
    ui.coach.pick = null;
  }

  // ---------- Session: effort, pain, rest, screen ----------
  // Effort per set (2.19): the question always means the set just ticked off; each set keeps its own answer.
  // Weight exercises ask for repetitions in reserve, timed holds (plank) for how much longer it would have gone.
  const RES_T = [[0, '0 s'], [10, '+10 s'], [20, '+20 s'], [30, '+30 s']];
  function sessionEffort(e, ei, ex) {
    const li = e.sets.map(s => !!s.done).lastIndexOf(true);
    if (li < 0) return '';
    const st = e.sets[li], time = ex.type === 'time';
    const opts = time ? RES_T : [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4+']];
    const cur = time ? st.res : st.rir;
    const prev = e.sets.slice(0, li).map((s, k) => s.done && (time ? s.res : s.rir) != null ? 'Satz ' + (k + 1) + ': ' + (time ? (s.res ? '+' + s.res + ' s' : '0 s') : (s.rir >= 4 ? '4+' : s.rir)) : '').filter(Boolean).join(', ');
    return `<div class="effort"><span class="small ink2">${time ? 'Wie viel länger wäre in Satz ' + (li + 1) + ' gegangen?' : 'Reserve in Satz ' + (li + 1) + '?'}</span><div class="seg sm" role="group" aria-label="${time ? 'Sekunden in Reserve' : 'Wiederholungen in Reserve'}, Satz ${li + 1}">${opts.map(([v, l]) => `<button data-a="${time ? 'ex.res' : 'ex.rir'}" data-e="${ei}" data-s="${li}" data-v="${v}" aria-pressed="${cur === v}" aria-label="${time ? (v ? v + ' Sekunden länger' : 'nicht länger') : (v === 4 ? 'vier oder mehr' : v) + ' Wiederholungen Reserve'}">${l}</button>`).join('')}</div>
      <button class="chip" data-a="ex.pain" data-e="${ei}" aria-pressed="${!!e.pain}">${e.pain ? ic('alert') : ''}Zwickt</button>${prev ? `<span class="small muted eff-prev">Bisher ${esc(prev)}</span>` : ''}</div>`;
  }
  // Timer for timed holds (2.19): counts down to the target, beeps, keeps counting up until "Stopp";
  // the held seconds go into the set, which is then ticked off (rest starts as usual)
  const hold = { e: -1, s: -1, start: 0, target: 0, timer: null, beeped: false };
  const holdLeft = () => Math.round((Date.now() - hold.start) / 1000) - hold.target;
  function holdLabel(ei, si) {
    if (hold.e !== ei || hold.s !== si) return 'Start';
    const d = holdLeft();
    return d < 0 ? Math.floor(-d / 60) + ':' + String(-d % 60).padStart(2, '0') : (d ? '+' + d + ' s, Stopp' : 'Stopp');
  }
  function holdBtn(ei, si, st, target) {
    if (st.done) return '<span class="muted small">—</span>';
    const on = hold.e === ei && hold.s === si;
    return `<button class="btn sm${on ? '' : ' quiet'} hold-btn${on && holdLeft() >= 0 ? ' over' : ''}" id="hold-${ei}-${si}" data-a="hold.go" data-e="${ei}" data-s="${si}" data-t="${target}" aria-label="${on ? 'Halten stoppen' : 'Timer starten, ' + target + ' Sekunden'}">${ic('timer')}${holdLabel(ei, si)}</button>`;
  }
  function holdTick() {
    const b = document.getElementById('hold-' + hold.e + '-' + hold.s);
    if (b) { b.lastChild.textContent = holdLabel(hold.e, hold.s); b.classList.toggle('over', holdLeft() >= 0); }
    if (holdLeft() >= 0 && !hold.beeped) { hold.beeped = true; beep(); }
  }
  function holdStop(keep) {
    clearInterval(hold.timer);
    const a = S.training.active, ei = hold.e, si = hold.s, secs = Math.max(1, Math.round((Date.now() - hold.start) / 1000));
    hold.e = hold.s = -1;
    if (!keep || !a || !a.entries[ei]) return;
    const st = a.entries[ei].sets[si]; st.reps = secs;
    if (!st.done) A['set.done']({ dataset: { e: String(ei), s: String(si) } });
    else { save(); render(); }
  }
  function sessionTools(a) {
    const out = [pulseTool()]; // live pulse over Bluetooth (2.24, K76)
    if (a.tune) out.push(tuneLine(a));
    if (a.deload) out.push(`<div class="note info" style="margin-bottom:12px">${ic('info')}<div class="grow"><b>Leichte Woche:</b> je Übung ein Satz weniger, 3 bis 4 Wiederholungen Reserve.</div></div>`);
    const N = typeof Notification !== 'undefined' ? Notification : null;
    if (N && N.permission === 'default' && !(coach().restAsked)) out.push(`<div class="note info" style="margin-bottom:12px">${ic('timer')}<div class="grow">Soll dein Handy klingeln oder vibrieren, wenn die Pause vorbei ist, auch bei gesperrtem Bildschirm?</div><button class="btn sm" data-a="rest.allow">Erlauben</button><button class="icon-btn" data-a="rest.noask" aria-label="Nicht mehr fragen">${ic('x')}</button></div>`);
    else if (N && N.permission === 'denied' && !coach().restDenied) out.push(`<div class="note" style="margin-bottom:12px">${ic('alert')}<div class="grow">Benachrichtigungen sind für die App blockiert. Erlaube sie in den Chrome-Einstellungen der Website, dann meldet sich das Pausenende auch bei gesperrtem Bildschirm.</div><button class="icon-btn" data-a="rest.noden" aria-label="Hinweis schließen">${ic('x')}</button></div>`);
    if ('wakeLock' in navigator) out.push(`<div class="row wrap" style="margin-bottom:12px;gap:8px"><button class="chip" data-a="wake.toggle" aria-pressed="${!!S.settings.wakeLock}">${ic('sun')}Bildschirm anlassen</button><span class="small muted">${S.settings.wakeLock ? 'Der Bildschirm bleibt an, solange das Training offen ist.' : 'Sonst meldet sich das Pausenende als Benachrichtigung.'}</span></div>`);
    return out.join('');
  }
  async function restNotify() {
    if (!document.hidden) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const title = 'Pause vorbei', opts = { body: rest.next && rest.next.full ? rest.next.full + '.' : 'Weiter mit ' + (rest.name || 'dem nächsten Satz') + '.', tag: 'chrisos-rest', renotify: true, vibrate: [300, 120, 300, 120, 300], icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' };
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) { await reg.showNotification(title, opts); return; } } catch (e) { /* fall back below */ }
    try { new Notification(title, opts); } catch (e) { /* not allowed here */ }
  }
  async function restClear() {
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) (await reg.getNotifications({ tag: 'chrisos-rest' })).forEach(n => n.close()); } catch (e) { /* nothing open */ }
  }
  // Two calls in a row must not ask twice: the first lock would stay on for good. want: still needed when the answer comes
  let wakeLk = null, wakeAsk = false, wakeWant = false;
  async function wakeOn() {
    // The stretching timer keeps it on without asking: nobody taps the phone in the middle of a stretch (2.32)
    if (!S || !(mb.on || (route().sub === 'check' && chkStep()) || (S.settings.wakeLock && S.training.active)) || !('wakeLock' in navigator) || document.hidden) return;
    wakeWant = true; if (wakeLk || wakeAsk) return;
    wakeAsk = true;
    try { const w = await navigator.wakeLock.request('screen'); w.addEventListener('release', () => { if (wakeLk === w) wakeLk = null; }); wakeLk = w; } catch (e) { wakeLk = null; }
    wakeAsk = false; if (!wakeWant) wakeOff();
  }
  function wakeOff() { wakeWant = false; if (wakeLk) { const w = wakeLk; wakeLk = null; w.release().catch(() => {}); } }
  function restDialog(ei) {
    const e = S.training.active.entries[ei], ex = exById(e.ex);
    ui.coach.restE = ei;
    const cur = ex.rest || 90, opts = [45, 60, 75, 90, 120, 150, 180, 240];
    openDialog(`${dlgHead('Pause nach ' + ex.name)}<p class="how-text" style="margin-bottom:12px">Gilt ab jetzt für diese Übung, auch in den nächsten Trainings. Faustregel: große Übungen wie Beinpresse oder Rudern 2 bis 3 Minuten, kleine wie Seitheben 1 bis 1½ Minuten. Längere Pausen bringen bei schweren Übungen meist mehr Wiederholungen und damit mehr Wachstum.</p>
      <div class="chips">${opts.map(v => `<button class="chip" data-a="rest.set" data-v="${v}" aria-pressed="${v === cur}">${restText(v)}</button>`).join('')}</div>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Schließen</button></div>`);
  }

  // ---------- Trainer page ----------
  function viewTrainer() {
    const t = E.today(), co = coach(), P = GY.profile(S);
    const tips = GY.tips(S, t, coachCtx());
    const profLine = [P.goal === 'halten' ? 'Haltung, Muskeln halten' : 'Haltung und Muskelaufbau', (S.settings.goals || {}).gym + '× Gym pro Woche', 'Training ' + P.trainTime, P.diet === 'vegetarisch' ? 'überwiegend vegetarisch' : P.diet].join(', ');
    return `<p class="lead" style="margin-bottom:14px">Dein Trainer plant nach dem aktuellen Stand der Forschung: genug harte Sätze pro Muskel, nah an der Grenze und Schritt für Schritt schwerer. Was er vorschlägt, entscheidest du.</p>
      ${focusPanel(t, tips)}
      <div class="panel-quiet row wrap" style="margin-bottom:18px;gap:10px"><div class="grow small"><b>Dein Profil:</b> ${esc(profLine)}.</div><button class="btn sm quiet" data-a="coach.profile">${ic('edit')}Ändern</button></div>
      <div class="two-col">
        <div>${tipsPanel(tips)}${volumePanel(t)}</div>
        <div>${aiPanel()}${needPanel(t)}</div>
      </div>
      ${foodPanel(t)}
      ${knowPanel()}
      <div class="panel" style="margin-top:16px"><div class="sec-head"><h2 class="sec-title">Verlauf aus der Studio-App</h2></div>
        <p class="small ink2" style="margin-bottom:10px">Die Studio-App hat keinen Export. Schick mir Bildschirmfotos deines Trainingsprotokolls im Chat, dann mache ich daraus eine Liste zum Einlesen. Oder tipp sie selbst: eine Zeile je Übung, zum Beispiel „20.11.2026; Beinpresse; 80 kg; 10, 10, 9“.</p>
        <button class="btn sm quiet" data-a="imp.open">${ic('upload')}Verlauf einlesen</button></div>`;
  }
  // ---------- Focus: posture and growth (2.31) ----------
  // One bar for the plans, one for the last four weeks, both against the goal of 60 % for posture
  const pct0 = v => Math.round(v * 100) + ' %', setsN = n => n0(n) + (n === 1 ? ' Satz' : ' Sätze');
  function focusPanel(t, tips) {
    const B = GY.balance(S, t), st = GY.focusState(B.plan.share); if (!st) return '';
    const help = tips.some(x => x.id === 'focus:' + st) ? ' Was hilft, steht unter „Vorschläge“.' : ' Mehr Sätze gibst du unter Gym-Plan, „Plan bearbeiten“.';
    const say = { passt: 'Deine Pläne treffen das Ziel: rund 60 % der Sätze für die Haltung, 40 % für den Muskelaufbau. Vorschläge, Varianten, Zeitwahl und KI richten sich danach.',
      haltung: 'Die Haltung kommt in deinen Plänen zu kurz. Ziel sind rund 60 % der Sätze.' + help, aufbau: 'Der Muskelaufbau kommt in deinen Plänen zu kurz. Ziel sind rund 40 % der Sätze.' + help }[st];
    const L = [['Geplant pro Woche', B.plan]]; if (B.done.share != null) L.push(['Letzte 4 Wochen, ' + B.done.n + (B.done.n === 1 ? ' Training' : ' Trainings'), B.done]);
    const rows = L.map(([l, o]) => `<div class="foc-row"><span>${esc(l)}</span><b class="num">${pct0(o.share)} Haltung</b><div class="foc-bar" role="img" title="${setsN(o.h)} für die Haltung, ${n0(o.a)} für den Aufbau" aria-label="${esc(l)}: ${pct0(o.share)} Haltung, ${pct0(1 - o.share)} Aufbau, Ziel ${pct0(GY.FOCUS.goal)} Haltung"><div class="foc-fill">${o.h ? `<i class="foc-h" style="flex:${o.h}"></i>` : ''}${o.a ? `<i class="foc-a" style="flex:${o.a}"></i>` : ''}</div><span class="foc-goal" style="left:${GY.FOCUS.goal * 100}%"></span></div></div>`).join('');
    return `<section class="panel foc-panel" id="coach-focus"><div class="sec-head"><h2 class="sec-title">Haltung und Muskelaufbau</h2><span class="sec-meta">${st === 'passt' ? 'passt' : 'anpassen'}</span></div>
      <p class="small ink2">${say}</p>
      <div class="foc">${rows}</div>
      <div class="legend"><span><span class="sw" style="background:var(--c2)"></span>Haltung</span><span><span class="sw" style="background:var(--c1)"></span>Aufbau</span><span><span class="foc-key"></span>Ziel 60 %</span></div>
      ${tableHtml(['Zeitraum', 'Haltung', 'Aufbau', 'Anteil Haltung'], L.map(([l, o]) => [l, setsN(o.h), setsN(o.a), pct0(o.share)]))}</section>`;
  }
  function tipsPanel(tips) {
    const body = tips.length ? `<ul class="tips">${tips.map(tp => {
      const acts = [];
      if ((tp.kind === 'var' || tp.kind === 'stall' || tp.kind === 'pain') && tp.alt) acts.push(`<button class="btn sm" data-a="coach.accept" data-id="${esc(tp.id)}">${esc(exName(tp.alt))} übernehmen</button>`, `<button class="btn sm ghost" data-a="coach.other" data-id="${esc(tp.id)}">Andere Variante</button>`);
      else if ((tp.kind === 'vol' || tp.kind === 'focus' || tp.kind === 'long') && (tp.more || tp.alt || tp.fix)) acts.push(`<button class="btn sm" data-a="coach.accept" data-id="${esc(tp.id)}">${tp.fix ? 'Fest einplanen' : tp.more ? 'Einen Satz mehr' : tp.out ? 'Tauschen' : esc(exName(tp.alt)) + ' hinzufügen'}</button>`);
      else if (tp.kind === 'reps') acts.push(`<button class="btn sm" data-a="coach.accept" data-id="${esc(tp.id)}">Auf 10 bis 15 stellen</button>`);
      else if (tp.kind === 'deload') acts.push(`<button class="btn sm" data-a="coach.accept" data-id="${esc(tp.id)}">Nächste Woche leicht</button>`);
      else if (tp.kind === 'ai') acts.push(`<button class="btn sm" data-a="ai.quick" data-k="plan">Plan prüfen lassen</button>`);
      else if (tp.id === 'weigh') acts.push(`<button class="btn sm" data-a="weight.open">${ic('plus')}Gewicht eintragen</button>`);
      acts.push(`<button class="btn sm ghost" data-a="coach.decline" data-id="${esc(tp.id)}">${tp.kind === 'data' || tp.kind === 'food' || tp.kind === 'rir' ? 'Verstanden' : 'Nein danke'}</button>`);
      return `<li class="ctip ctip-${tp.kind}"><div class="ctip-t">${esc(tp.title)}</div><p class="small ink2">${esc(tp.text)}</p><div class="row wrap" style="gap:6px;margin-top:8px">${acts.join('')}</div></li>`;
    }).join('')}</ul>` : `<p class="small ink2">Gerade nichts zu ändern. Trainier weiter wie geplant; ich melde mich, wenn Haltung oder Aufbau zu kurz kommen, eine Übung stockt oder eine neue Variante ansteht.</p>`;
    return `<div class="panel" id="coach-tips"><div class="sec-head"><h2 class="sec-title">Vorschläge</h2><span class="sec-meta">${tips.length ? tips.length + ' offen' : 'alles gut'}</span></div>${body}</div>`;
  }
  function volumePanel(t) {
    const v = GY.volume(S, t).filter(m => m.k !== 'adduktor' || m.planned >= 6).sort((a, b) => b.posture - a.posture); // what carries the posture on top (2.31)
    if (!v.some(m => m.planned || m.done)) return '';
    const max = Math.max(22, ...v.map(m => Math.max(m.planned, m.done)));
    const pct = x => Math.min(100, x / max * 100);
    const st = { wenig: 'wenig', mittel: 'mittel', gut: 'gut', viel: 'viel' };
    const rows = v.map(m => `<div class="vol-row"><span class="vol-l">${esc(m.l)}${m.posture ? ' <span class="tag olive">Haltung</span>' : ''}</span><div class="vol-bar" role="img" aria-label="${esc(m.l)}: ${n0(m.planned)} Sätze pro Woche geplant, in den letzten 7 Tagen ${n0(m.done)}"><span class="vol-band" style="left:${pct(GY.VOL.good)}%;width:${pct(GY.VOL.high) - pct(GY.VOL.good)}%"></span><i style="width:${pct(m.planned)}%"></i>${m.done ? `<b class="vol-done" style="left:${pct(m.done)}%"></b>` : ''}</div><span class="vol-v num">${n0(m.planned)}<span class="muted"> ${st[GY.volState(m.planned)]}</span></span></div>`).join('');
    return `<div class="panel" style="margin-top:16px"><div class="sec-head"><h2 class="sec-title">Sätze pro Muskel und Woche</h2></div>
      <p class="small muted" style="margin:-4px 0 10px">Balken: geplant. Strich: in den letzten 7 Tagen geschafft. Heller Bereich: 10 bis 20 harte Sätze, dort finden die meisten Studien gutes Wachstum. Hilfsmuskeln zählen halb.</p>
      <div class="vol">${rows}</div>
      ${tableHtml(['Muskel', 'Geplant', 'Letzte 7 Tage', 'Trainiert pro Woche'], v.map(m => [m.l, n0(m.planned), n0(m.done), n0(m.freq) + '×']))}</div>`;
  }
  function needPanel(t) {
    const bw = (S.training.bodyweight || []).slice().sort((a, b) => a.date < b.date ? -1 : 1).pop();
    const recent = S.training.sessions.filter(s => s.date >= E.addDays(t, -21));
    const rirN = recent.reduce((n, s) => n + s.entries.filter(e => e.rir != null || e.res != null).length, 0), allN = recent.reduce((n, s) => n + s.entries.length, 0);
    const est = S.training.plans.flatMap(p => p.items.map(it => exById(it.ex))).filter(x => x && x.estimate && x.type !== 'time' && !GY.history(S, x.id).length);
    const prot = coachCtx().proteinAvg, rtGoal = (S.settings.goals || {}).routine || 0, rt = E.weekCounts(S, t).routine, hr = (S.training.routines || {}).haltung;
    const row = (ok, title, text) => `<li class="${ok ? 'done' : ''}"><span class="check${ok ? ' on' : ''}" aria-hidden="true">${ok ? ic('check') : ''}</span><div class="check-body"><div class="check-name">${esc(title)}</div><div class="check-meta">${esc(text)}</div></div></li>`;
    return `<div class="panel" style="margin-top:16px"><h2 class="sec-title" style="margin-bottom:8px">Was ich regelmäßig von dir brauche</h2><ul class="checklist">
      ${row(recent.length > 0, 'Jedes Training: Gewicht und Wiederholungen', 'Satz für Satz abhaken; daraus kommt der Vorschlag fürs nächste Mal.')}
      ${row(allN > 0 && rirN >= allN * 0.5, 'Jedes Training: Reserve nach jedem Satz', 'Wie viele Wiederholungen noch gegangen wären, 0 bis 4; bei Planks, wie viele Sekunden länger. Zeigt, ob du nah genug an die Grenze gehst.')}
      ${rtGoal ? row(rt >= rtGoal, rtGoal + '× pro Woche: Haltungsroutine oder Dehnen', 'Diese Woche ' + rt + ' von ' + rtGoal + '.' + ' Abends steht der Vorschlag auf Heute.' + (hr ? ' Die Haltungsroutine dauert ' + hr.minutes + ' Minuten und steht unter Gym-Plan, „Zwischendurch“.' : '')) : ''}
      ${row(bw && E.diffDays(bw.date, t) <= 8, 'Einmal pro Woche: Körpergewicht', bw ? 'Zuletzt ' + n0(bw.kg) + ' kg am ' + E.fmtDate(bw.date) + '. Morgens nach dem Aufstehen, gleicher Wochentag.' : 'Morgens nach dem Aufstehen, gleicher Wochentag.')}
      ${row(prot != null, 'Täglich grob: Eiweiß', prot != null ? 'Zuletzt im Schnitt ' + Math.round(prot) + ' g am Tag.' : 'Unter Ernährung eintragen oder schätzen; reicht ungefähr.')}
      ${row(!recent.some(s => s.entries.some(e => e.pain)), 'Wenn etwas zwickt: „Zwickt“ antippen', 'Dann schlage ich eine schonendere Variante vor.')}
      ${row(!est.length, 'Einmalig: Startgewichte für neue Geräte', est.length ? 'Noch geschätzt: ' + est.slice(0, 4).map(x => x.name).join(', ') + (est.length > 4 ? ' und ' + (est.length - 4) + ' mehr' : '') + '.' : 'Alles eingetragen.')}
      ${row(!!(coach().profile && coach().profile.trainTime), 'Bei Änderungen: Profil', 'Trainingstage und Uhrzeit, Ernährung, was du nicht magst.')}
    </ul><p class="small muted" style="margin-top:8px">Schlaf und Beschwerden bleiben unter Gesundheit. Fühlst du dich krank, schaltet die Startseite das Training wie bisher zurück.</p></div>`;
  }

  // ---------- Nutrition ----------
  function foodPanel(t) {
    const T = GY.targets(S, t), co = coach(), mon = E.weekStart(t);
    const plan = co.week && (co.week.week === mon || co.week.week === E.addDays(mon, 7)) ? co.week : null;
    const kcalSet = S.settings.kcalGoal, protSet = S.settings.proteinGoal;
    const tiles = `<div class="tiles4">
      <div class="tile"><span class="tile-l">Kalorien</span><b class="num">${n0(T.kcal, 0)}</b><span class="tile-s">kcal am Tag${T.exact ? '' : ', grob'}</span></div>
      <div class="tile"><span class="tile-l">Eiweiß</span><b class="num">${T.protein} g</b><span class="tile-s">${T.proteinLo} bis ${T.proteinHi} g</span></div>
      <div class="tile"><span class="tile-l">Je Mahlzeit</span><b class="num">${T.perMeal} g</b><span class="tile-s">Eiweiß, ${T.meals}× am Tag</span></div>
      <div class="tile"><span class="tile-l">Zunahme</span><b class="num">0,25–0,75</b><span class="tile-s">kg im Monat</span></div></div>`;
    const adopt = (protSet !== T.protein || kcalSet !== T.kcal) ? `<button class="btn sm quiet" data-a="food.adopt">Als Ziele übernehmen</button>` : '';
    const dayKind = GY.dayKind(S, t), P = GY.profile(S), train = (P.trainDays || []).includes(E.weekday(t));
    return `<div class="panel" style="margin-top:16px" id="coach-food"><div class="sec-head"><h2 class="sec-title">Ernährung für Muskelaufbau</h2>${adopt}</div>
      <p class="small ink2" style="margin-bottom:12px">Ein kleiner Überschuss von etwa ${T.surplus} kcal am Tag reicht, damit vor allem Muskeln dazukommen. Eiweiß nach Studienlage: ab etwa 1,6 g je kg wächst kaum noch mehr, ich plane mit 1,8 g. Schätzwerte, keine Diät.</p>
      ${tiles}
      <h3 class="mini-h">Heute: wann, wie viel, was</h3><ul class="plain-list small">${GY.timing(S, dayKind, train).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${planBlock(plan, mon)}</div>`;
  }
  function planBlock(plan, mon) {
    const head = `<div class="row wrap" style="margin:16px 0 8px;gap:8px"><h3 class="mini-h grow" style="margin:0">Wochenplan zum Einkaufen und Vorbereiten</h3>
      <button class="btn sm${plan ? ' ghost' : ''}" data-a="week.make" data-v="0">${plan && plan.week === mon ? 'Neu planen' : 'Diese Woche planen'}</button><button class="btn sm ghost" data-a="week.make" data-v="7">Nächste Woche planen</button></div>`;
    if (!plan) return head + `<p class="small ink2">Der Plan richtet sich nach deiner Woche: an Bürotagen alles zum Mitnehmen, am Vorabend vorbereitet; im Homeoffice schnell und warm; dein Lachs- und dein Steak-Tag am Abend. Die Mengen passen zu deinem Kalorienziel.</p>`;
    const sel = ui.coach.day && plan.days.some(d => d.date === ui.coach.day) ? ui.coach.day : (plan.days.find(d => d.date === E.today()) || plan.days[0]).date;
    const day = plan.days.find(d => d.date === sel);
    const kindTxt = { buero: 'Büro', ho: 'Homeoffice', frei: 'frei' };
    const shop = GY.shopList(plan), prep = GY.prepList(plan), done = (coach().shop[plan.week] || {});
    const left = shop.filter(x => !done[x.key]).length;
    return head + `<p class="small muted" style="margin-bottom:8px">${plan.src === 'ki' ? 'Von der KI geplant' : 'Geplant'} für die Woche ab ${E.fmtDate(plan.week)}.</p>
      <div class="seg wk" role="group" aria-label="Tag">${plan.days.map(d => `<button data-a="week.day" data-v="${d.date}" aria-pressed="${d.date === sel}">${E.WD[d.wd]}</button>`).join('')}</div>
      <p class="small ink2" style="margin:8px 0">${E.fmtLong(day.date)}, ${kindTxt[day.kind]}${day.train ? ', Trainingstag' : ''}: etwa ${n0(day.kcal, 0)} kcal, ${day.p} g Eiweiß.</p>
      <ul class="meals">${day.items.map(it => `<li><div class="meal-h"><span class="num muted">${esc(it.time)}</span><b>${esc(it.name)}</b></div><div class="small ink2">${esc(it.text)}</div>${it.how ? `<details class="how"><summary>So geht’s</summary><p class="how-text">${esc(it.how)}</p></details>` : ''}<div class="row wrap" style="gap:6px;margin-top:6px"><span class="small muted">${it.kcal} kcal, ${it.p} g Eiweiß</span>${day.date <= E.today() ? `<button class="btn sm ghost" data-a="week.eat" data-d="${day.date}" data-k="${esc(it.slot)}">${ic('check')}Gegessen</button>` : ''}</div></li>`).join('')}</ul>
      ${plan.tips && plan.tips.length ? `<h3 class="mini-h">Tipps</h3><ul class="plain-list small">${plan.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${prep.length ? `<h3 class="mini-h">Vorbereiten</h3><ul class="plain-list small">${prep.map(x => `<li><b>${esc(x.when)}:</b> ${esc(x.text)}</li>`).join('')}</ul>` : ''}
      <details class="panel-quiet shop" style="margin-top:12px"${left ? '' : ''}><summary style="cursor:pointer;font-weight:620">Einkaufsliste <span class="muted small num">${left ? left + ' offen' : 'alles im Korb'}</span></summary>
        ${[...new Set(shop.map(x => x.dept))].map(dp => `<h4 class="mini-h">${esc(dp)}</h4><ul class="checklist">${shop.filter(x => x.dept === dp).map(x => `<li class="${done[x.key] ? 'done' : ''}"><button class="check" data-a="shop.tick" data-k="${esc(x.key)}" aria-pressed="${!!done[x.key]}" aria-label="${esc(x.amt)}">${ic('check')}</button><div class="check-body"><div class="check-name">${esc(x.amt)}</div></div></li>`).join('')}</ul>`).join('')}
        <div class="row wrap" style="gap:6px;margin-top:8px"><button class="btn sm quiet" data-a="shop.copy">Liste kopieren</button><button class="btn sm ghost" data-a="shop.reset">Häkchen zurücksetzen</button></div></details>`;
  }

  // ---------- Knowledge ----------
  const SRC = {
    posture: ['Warneke u. a. 2024, Kräftigen oder Dehnen für die Haltung', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11150224/'],
    load: ['Schoenfeld u. a. 2017, Metaanalyse leichte gegen schwere Lasten', 'https://pubmed.ncbi.nlm.nih.gov/28834797/'],
    rir: ['Robinson u. a. 2024, Nähe zum Muskelversagen', 'https://doi.org/10.1007/s40279-024-02069-2'],
    vol: ['Pelland u. a. 2024, Satzvolumen und Häufigkeit', 'https://sportrxiv.org/index.php/server/preprint/download/460/967/908'],
    prot: ['Morton u. a. 2018, Eiweiß und Muskelaufbau', 'https://pubmed.ncbi.nlm.nih.gov/28698222/'],
    meal: ['Schoenfeld und Aragon 2018, Eiweiß je Mahlzeit', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5828430/'],
    tired: ['Refalo u. a. 2023, Ermüdung je nach Reserve', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9908800/'],
    time: ['Iversen u. a. 2021, Training mit wenig Zeit', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8449772/'],
    stretch: ['Ingram u. a. 2025, Dosis beim Dehnen', 'https://pubmed.ncbi.nlm.nih.gov/39614059/'],
    rom: ['Alizadeh u. a. 2023, Krafttraining und Beweglichkeit', 'https://pubmed.ncbi.nlm.nih.gov/36622555/'],
    delphi: ['Warneke u. a. 2025, Empfehlungen von 20 Fachleuten', 'https://pubmed.ncbi.nlm.nih.gov/40513717/']
  };
  const src = k => `<a class="src" href="${SRC[k][1]}" target="_blank" rel="noopener">${esc(SRC[k][0])}</a>`;
  function knowPanel() {
    const Q = [
      ['Wie verbessert Training die Haltung?', `Vor allem durch Kraft. In einer Auswertung von 23 Studien verbesserte gezieltes Kräftigen die Haltung von Brust- und Halswirbelsäule deutlich, Dehnen allein nicht. Für Becken und unteren Rücken gibt es dazu erst zwei Studien, dort ist kein Effekt belegt. Deshalb gehen 60 % deiner Sätze an oberen Rücken, hintere Schulter, Gesäß, Rumpf und unteren Rücken. Dieselben Sätze bauen dort auch Muskeln auf, beide Ziele passen also gut zusammen. Dehnen hält dich beweglich. ${src('posture')}`],
      ['Sind 8 Wiederholungen noch aktuell?', `Ja, aber 8 ist keine Zauberzahl. Muskeln wachsen etwa gleich gut mit 6 bis 30 Wiederholungen, solange der Satz nah an die Grenze geht. Schwerer mit wenigen Wiederholungen macht stärker, leichter mit vielen schont die Gelenke. Praktisch: große Übungen 6 bis 12, kleine Übungen wie Seitheben oder Bizeps 10 bis 20. ${src('load')}`],
      ['Wie nah an die Grenze?', `Für Muskelaufbau 0 bis 3 Wiederholungen Reserve, also aufhören, wenn noch 1 bis 3 sauber gegangen wären. Näher an der Grenze bringt etwas mehr Wachstum, aber auch mehr Ermüdung; bei schweren Übungen wie Kreuzheben lieber 2 Reserve. ${src('rir')}`],
      ['Wie viele Sätze?', `Etwa 10 bis 20 harte Sätze pro Muskel und Woche, verteilt auf mindestens zwei Trainings. Mehr bringt etwas mehr, aber mit abnehmendem Nutzen. Bei zwei Trainings pro Woche lohnt es, Übungen zu wählen, die mehrere Muskeln treffen. ${src('vol')}`],
      ['Wie oft die KI den Plan prüfen lassen?', 'Etwa alle vier Wochen, also nach rund acht Trainings: Dann gibt es genug Einheiten, um Fortschritt oder Stillstand zu sehen, und der Plan hat Zeit zu wirken. Früher, wenn etwas zwickt, mehrere Übungen stehen, nach einer leichten Woche oder wenn sich dein Ziel oder deine Zeit ändert. Das Essen am besten jede Woche am Wochenende für die Woche danach. Die Vorschläge oben rechnet die App ohnehin nach jedem Training neu; sie erinnert dich, wenn der nächste KI-Check fällig ist.'],
      ['Was heißt Supersatz?', 'Zwei Übungen direkt hintereinander, erst danach die Pause; zum Beispiel Face Pull und Seitheben. Am besten für Muskeln, die sich nicht gegenseitig ermüden. Spart Zeit, ohne dass das Wachstum leidet. Zwischen den beiden Übungen nur kurz durchatmen (Vorgabe 20 Sekunden), dann die normale Pause. In einem vollen Studio klappt das selten, weil du zwei Geräte zugleich brauchst; deshalb sind Supersätze aus. Einschalten kannst du sie unter „Plan bearbeiten“.'],
      ['Woher kommt der Vorschlag für den nächsten Satz?', `Aus deinen Wiederholungen plus Reserve weiß die App, wie viele möglich waren. Davon zieht sie ab, was die Pause nicht zurückbringt: Nach einem Satz bis ans Limit fehlt deutlich mehr als mit 2 in Reserve. Sie lernt mit, wie schnell du ermüdest. Ziel sind 1 bis 2 Wiederholungen Reserve, im letzten Satz an Maschinen und Kabeln höchstens eine. Passt das Gewicht nicht mehr zum Bereich der Übung, ändert sie es. ${src('tired')}`],
      ['Wie aufwärmen?', `Ein paar lockere Bewegungen für die Gelenke, die gleich arbeiten, dann ein leichter Satz der ersten großen Übung mit etwa halbem Gewicht. Fachleute raten bei wenig Zeit, sich auf diesen Aufwärmsatz zu beschränken. Lange gehaltene Dehnungen gehören nicht davor: Über 60 Sekunden je Muskel kosten sie Kraft. Dein Aufwärmen richtet sich nach den Übungen des Tages und nach deinem Beweglichkeits-Check. ${src('time')} ${src('delphi')}`],
      ['Wenig Zeit?', `Dann zählen die großen Übungen für Beine, Rücken und Brust am meisten; schon zwei harte Sätze je Übung bringen viel. Genau so kürzt die App, wenn du unter Gym-Plan deine Zeit wählst, und hält dabei Haltung und Aufbau im Gleichgewicht. ${src('time')}`],
      ['Wie lange Pause?', 'Bei großen Übungen 2 bis 3 Minuten, bei kleinen 1 bis 1½ Minuten. Längere Pausen bringen in den nächsten Sätzen mehr Wiederholungen und damit mehr Reiz. Die Pause stellst du je Übung im Training mit „Pause“ ein.'],
      ['Wie schwer steigern?', 'Doppelte Progression: Erst die Wiederholungen bis zur oberen Zahl hochziehen, dann das Gewicht um eine Stufe erhöhen und wieder unten anfangen. Genau so rechnet der Vorschlag im Training.'],
      ['Wie viel Eiweiß und wann?', `Etwa 1,6 bis 2,2 g je kg Körpergewicht am Tag, verteilt auf 3 bis 5 Mahlzeiten mit je rund 0,4 g je kg. Vegetarisch gut: Skyr, Magerquark, Hüttenkäse, Eier, Tofu, Tempeh, Seitan, Linsen und Kichererbsen. ${src('prot')} ${src('meal')}`],
      ['Nahrungsergänzung?', 'Am besten untersucht für Kraft und Muskelaufbau ist Kreatin, gerade bei vegetarischer Ernährung. Bei überwiegend vegetarischer Kost auch Vitamin B12 im Blick behalten. Ob und wie viel, besprichst du am besten mit deinem Hausarzt.']
    ];
    return `<div class="panel" style="margin-top:16px"><h2 class="sec-title" style="margin-bottom:6px">Kurz erklärt</h2>${Q.map(([q, a]) => `<details class="how know"><summary>${esc(q)}</summary><p class="how-text">${a}</p></details>`).join('')}
      ${ssOn() ? `<div class="settings-list" style="margin-top:10px"><div><div><span class="lbl">Pause im Supersatz</span><p class="hint">Zwischen den zwei Übungen eines Supersatzes.</p></div><span><input type="number" class="inline-num" min="0" max="120" step="5" value="${coach().ssRest || 20}" data-c="coach.ssRest" aria-label="Pause im Supersatz in Sekunden" style="width:64px"> s</span></div></div>` : ''}</div>`;
  }

  // ---------- AI coach ----------
  const aiKey = () => { try { return localStorage.getItem(AI_KEY) || ''; } catch (e) { return ''; } };
  function aiShareOpts() {
    const sh = coach().ai.share || {};
    const days = [...Array(14)].map((_, i) => E.addDays(E.today(), -i - 1)).filter(d => (S.nutrition.log[d] || []).length);
    const foodAvg = sh.food && days.length >= 4 ? { eiweiss_g: Math.round(days.reduce((a, d) => a + protTotal(d), 0) / days.length), kcal: Math.round(days.reduce((a, d) => a + (S.nutrition.log[d] || []).reduce((b, e) => b + (e.kcal || 0), 0), 0) / days.length), tage: days.length } : null;
    const t = E.today(), D = S.health.days || {};
    const health = sh.health ? { sleep: [...Array(14)].map((_, i) => E.addDays(t, i - 13)).filter(d => D[d] && D[d].sleepH != null).map(d => ({ d, h: D[d].sleepH })), goal: (S.health.profile || {}).sleepGoal || 7.5, warn: H.LEVEL[H.warning(S, t).level] } : null;
    return { week: !!sh.week, trainDays: !!sh.days, food: !!sh.food, foodAvg, health };
  }
  function mdLite(t) {
    const lines = esc(String(t || '').replace(/```[\s\S]*?```/g, '').trim()).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split(/\n/);
    let out = '', list = false;
    for (const l of lines) {
      const m = l.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)/);
      if (m) { if (!list) { out += '<ul>'; list = true; } out += '<li>' + m[1] + '</li>'; continue; }
      if (list) { out += '</ul>'; list = false; }
      if (l.trim()) out += '<p>' + l.replace(/^#+\s*/, '') + '</p>';
    }
    return out + (list ? '</ul>' : '');
  }
  function aiPanel() {
    const ai = coach().ai, key = aiKey(), chat = ai.chat.slice(-6), pend = ai.pending;
    const model = ai.model || GY.AI_MODELS[0][0];
    const msgs = chat.map(m => `<div class="ai-msg ${m.role}">${m.role === 'user' ? esc(m.text) : mdLite(m.text)}</div>`).join('');
    // What a change does to the focus, before it is taken over (2.31)
    const now = pend && pend.changes && pend.changes.length ? GY.balance(S, E.today()).plan.share : null;
    const effect = c => { const v = now == null ? null : GY.shareAfter(S, c, E.today()); if (v == null || pct0(v) === pct0(now)) return ''; const bad = v < now && v < GY.FOCUS.low; return `<p class="small ${bad ? 'foc-warn' : 'muted'}">Haltung danach ${pct0(v)} statt ${pct0(now)}.${bad ? ' Das passt nicht zu deinem Schwerpunkt.' : ''}</p>`; };
    const changes = pend && pend.changes && pend.changes.length ? `<div class="ai-props"><h3 class="mini-h">Vorschläge zum Übernehmen</h3><ul class="tips">${pend.changes.map((c, i) => `<li class="ctip"><div class="ctip-t">${esc(changeText(c))}</div>${c.why ? `<p class="small ink2">${esc(c.why)}</p>` : ''}${effect(c)}<div class="row wrap" style="gap:6px;margin-top:6px"><button class="btn sm" data-a="ai.apply" data-i="${i}">Übernehmen</button><button class="btn sm ghost" data-a="ai.skip" data-i="${i}">Nein danke</button></div></li>`).join('')}</ul></div>` : '';
    const weekP = pend && pend.week ? `<div class="note info" style="margin-top:10px">${ic('food')}<div class="grow">Die KI hat einen Wochenplan fürs Essen vorgeschlagen.</div><button class="btn sm" data-a="ai.weekUse">Als Wochenplan übernehmen</button></div>` : '';
    const sh = ai.share || {};
    const keyBox = limitedNow() ? `<p class="small muted">Zum Ändern des Schlüssels die App entsperren.</p>` : key
      ? `<p class="small ink2">Schlüssel gespeichert (endet auf ${esc(key.slice(-4))}), nur auf diesem Gerät und nicht im Backup.</p><button class="btn sm ghost" data-a="ai.keyDel">Schlüssel entfernen</button>`
      : `<p class="small ink2" style="margin-bottom:6px">Mit eigenem Schlüssel aus der Claude Console (platform.claude.com) antwortet die KI direkt hier. Er bleibt nur auf diesem Gerät und kommt nicht ins Backup; die Kosten laufen über dein Anthropic-Konto. Ohne Schlüssel geht es über die Claude-App: Paket kopieren, dort einfügen, Antwort zurückkopieren.</p><div class="row" style="gap:6px"><input class="search grow" id="ai-key" type="password" autocomplete="off" placeholder="sk-ant-…" aria-label="API-Schlüssel"><button class="btn sm" data-a="ai.keySave">Speichern</button></div>`;
    return `<div class="panel" id="coach-ai"><div class="sec-head"><h2 class="sec-title">KI-Trainer</h2><span class="sec-meta">${key ? 'verbunden' : 'über die Claude-App'}</span></div>
      <p class="small muted" style="margin:-4px 0 10px">Frag nach Plan, Übungen, Ernährung oder Einkauf. Die KI sieht deine Trainingsdaten und auf Wunsch Schlaf und Frühwarnung, sonst nichts aus der App.</p>
      ${msgs ? `<div class="ai-chat">${msgs}</div>` : ''}
      ${ui.coach.busy ? `<p class="small muted">${esc(ui.coach.msg || 'Die KI denkt nach …')}</p>` : ''}
      ${changes}${weekP}
      <div class="ai-in"><textarea id="ai-q" rows="2" data-i="ai.draft" placeholder="z. B. Prüf meinen Plan und schlag zwei neue Varianten vor" aria-label="Frage an die KI">${esc(ui.coach.draft || '')}</textarea>
        <div class="row wrap" style="gap:6px;margin-top:6px">${key ? `<button class="btn sm" data-a="ai.ask"${ui.coach.busy ? ' disabled' : ''}>Fragen</button>` : `<button class="btn sm" data-a="ai.copy">Paket für die Claude-App</button><button class="btn sm quiet" data-a="ai.paste">Antwort einfügen</button>`}
          ${GY_QUICK.map(([k, l]) => `<button class="chip" data-a="ai.quick" data-k="${k}">${esc(l)}</button>`).join('')}
          ${chat.length ? `<button class="btn sm ghost" data-a="ai.clear">Verlauf leeren</button>` : ''}</div></div>
      <details class="how" style="margin-top:10px"><summary>Was die KI sieht</summary>
        <p class="how-text">Immer: dein Trainer-Profil mit dem Schwerpunkt Haltung und Muskelaufbau, die Pläne mit Geräten, Sätzen, Pausen und Gewichten, den Geräte-Katalog, deine Trainings der letzten 8 Wochen mit Reserve und „Zwickt“, dein Körpergewicht und die Ziele für Kalorien und Eiweiß. Nie: Beschwerden, Notizen, Ärzte, Medikamente, Bericht, Outfit, Pflege, Reisen, Namen oder Orte.</p>
        <label class="toggle small"><input type="checkbox" data-c="ai.share" data-k="health"${sh.health ? ' checked' : ''}><span>Schlafstunden der letzten 14 Nächte und die Stufe der Frühwarnung von heute, damit die KI die Belastung anpasst</span></label>
        <label class="toggle small"><input type="checkbox" data-c="ai.share" data-k="week"${sh.week ? ' checked' : ''}><span>Arbeitswoche (Büro oder Homeoffice je Tag), damit der Plan zu deinen Tagen passt</span></label>
        <label class="toggle small"><input type="checkbox" data-c="ai.share" data-k="days"${sh.days ? ' checked' : ''}><span>Geplante Trainingstage aus dem Profil</span></label>
        <label class="toggle small"><input type="checkbox" data-c="ai.share" data-k="food"${sh.food ? ' checked' : ''}><span>Eiweiß und Kalorien im Schnitt der letzten 14 Tage (nur zwei Zahlen)</span></label>
        <button class="btn sm ghost" data-a="ai.preview" style="margin-top:6px">Daten ansehen</button></details>
      <details class="how"><summary>Schlüssel und Modell</summary>${keyBox}
        <label class="field" style="margin-top:8px"><span>Modell</span><select data-c="ai.model">${GY.AI_MODELS.map(([v, l]) => `<option value="${v}"${v === model ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></details></div>`;
  }
  const GY_QUICK = [['plan', 'Plan prüfen'], ['var', 'Neue Varianten'], ['food', 'Essen für die Woche']];
  const QUICK_Q = {
    plan: 'Prüf meinen Trainingsplan nach dem aktuellen Wissensstand: Trifft er meinen Schwerpunkt, 60 % Haltung und 40 % Muskelaufbau? Was würdest du ändern? Wenn sinnvoll, schlag konkrete Änderungen vor.',
    var: 'Schlag mir zwei bis drei neue Varianten aus dem Katalog vor, die einen frischen Reiz für Haltung und Muskelaufbau setzen, ohne den Plan umzuwerfen. Begründe kurz.',
    food: 'Mach mir einen Wochenplan fürs Essen für die nächste Woche, passend zu meinen Zielen, meiner Arbeitswoche und meinen Trainingstagen, mit dem, was ich am Vorabend vorbereiten kann. Überwiegend vegetarisch, einmal Lachs, einmal Rindersteak.'
  };
  function changeText(c) {
    const pn = id => (S.training.plans.find(p => p.id === id) || { name: id }).name;
    if (c.t === 'ersetzen') return pn(c.plan) + ': ' + exName(c.from) + ' durch ' + exName(c.to) + ' ersetzen';
    if (c.t === 'hinzufuegen') return pn(c.plan) + ': ' + exName(c.to) + ' hinzufügen';
    if (c.t === 'entfernen') return pn(c.plan) + ': ' + exName(c.from) + ' herausnehmen';
    if (c.t === 'wdh') return exName(c.ex) + ': ' + c.min + ' bis ' + c.max + ' Wiederholungen';
    if (c.t === 'saetze') return exName(c.ex) + ': ' + c.n + ' Sätze';
    if (c.t === 'pause') return exName(c.ex) + ': Pause ' + restText(c.s);
    return '';
  }
  function aiTake(text) {
    const r = GY.aiParse(S, text);
    coach().ai.pending = (r.changes.length || r.week) ? { changes: r.changes, week: r.week } : null;
    if (r.errors.length) setTimeout(() => toast(r.errors[0]), 60);
  }
  function aiPush(role, text) {
    const c = coach().ai.chat; c.push({ role, text: String(text).slice(0, 12000), at: Date.now() });
    if (c.length > 20) c.splice(0, c.length - 20);
  }
  async function aiAsk(q) {
    q = String(q || '').trim(); const key = aiKey();
    if (!q) { toast('Bitte eine Frage eintragen.'); return; }
    if (!key) { aiCopy(q); return; }
    const ai = coach().ai, ctx = GY.aiContext(S, E.today(), aiShareOpts());
    const hist = ai.chat.slice(-6); while (hist.length && hist[0].role !== 'user') hist.shift();
    const messages = [...hist.map(m => ({ role: m.role, content: m.text })), { role: 'user', content: q }];
    aiPush('user', q); ui.coach.draft = ''; coach().ai.lastCheck = E.today(); ui.coach.busy = true; ui.coach.msg = 'Die KI denkt nach …'; save(); render();
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: ai.model || GY.AI_MODELS[0][0], max_tokens: 3000, system: GY.aiSystem() + '\n\nTrainingsdaten (JSON):\n' + JSON.stringify(ctx), messages }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 ? 'Der Schlüssel wurde nicht angenommen.' : res.status === 429 ? 'Gerade zu viele Anfragen. Versuch es gleich noch einmal.' : res.status === 404 ? 'Das Modell ist nicht verfügbar. Wähl unter „Schlüssel und Modell“ ein anderes.' : ((j.error && j.error.message) || 'Die KI hat nicht geantwortet (' + res.status + ').'));
      const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
      aiPush('assistant', text || 'Keine Antwort.'); aiTake(text);
    } catch (e) {
      ui.coach.draft = q; coach().ai.chat.pop();
      toast(e && e.message && !/fetch/i.test(e.message) ? e.message : 'Keine Verbindung zur KI. Bist du online?');
    } finally { ui.coach.busy = false; save(); render(); }
  }
  function aiPackage(q) {
    return GY.aiSystem() + '\n\n' + GY.aiUserText(GY.aiContext(S, E.today(), aiShareOpts()), q || QUICK_Q.plan);
  }
  function aiCopy(q) {
    const text = aiPackage(q);
    ui.coach.lastQ = q;
    const done = ok => openDialog(`${dlgHead('Paket für die Claude-App')}<p class="how-text" style="margin-bottom:10px">${ok ? 'Kopiert. ' : ''}Öffne die Claude-App, füge das Paket in einen neuen Chat ein und schick es ab. Kopiere die Antwort zurück und tippe hier auf „Antwort einfügen“. Das Paket enthält nur die Daten unter „Was die KI sieht“.</p>
      <textarea class="ai-pack" readonly rows="6" aria-label="Paket">${esc(text)}</textarea>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Schließen</button><button class="btn" data-a="ai.paste">Antwort einfügen</button></div>`);
    try { navigator.clipboard.writeText(text).then(() => done(true), () => done(false)); } catch (e) { done(false); }
  }
  function aiPasteDialog() {
    openDialog(`${dlgHead('Antwort einfügen')}<p class="how-text" style="margin-bottom:8px">Füge die ganze Antwort aus der Claude-App ein, auch den JSON-Block am Ende. Vorschläge kannst du danach einzeln übernehmen.</p>
      <textarea id="ai-ans" rows="8" class="ai-pack" aria-label="Antwort" autofocus></textarea>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="ai.pasteDo">Einlesen</button></div>`);
  }
  function aiPreview() {
    const txt = JSON.stringify(GY.aiContext(S, E.today(), aiShareOpts()), null, 1);
    openDialog(`${dlgHead('Was die KI sieht')}<p class="how-text" style="margin-bottom:8px">Genau diese Daten gehen mit jeder Frage an die KI, ${aiKey() ? 'direkt an api.anthropic.com' : 'im Paket für die Claude-App'}. Nichts sonst aus der App.</p><textarea class="ai-pack" readonly rows="14" aria-label="Daten für die KI">${esc(txt)}</textarea><div class="sheet-foot"><button class="btn" data-a="dlg.close">Schließen</button></div>`);
  }

  // ---------- Profile ----------
  function profileDialog() {
    const P = GY.profile(S);
    const wd = [1, 2, 3, 4, 5, 6, 0];
    openDialog(`${dlgHead('Dein Trainer-Profil')}<form class="form-grid" id="co-form" onsubmit="return false">
      <label class="field"><span>Ziel</span><select name="goal"><option value="aufbau"${P.goal === 'aufbau' ? ' selected' : ''}>Haltung und Muskelaufbau</option><option value="halten"${P.goal === 'halten' ? ' selected' : ''}>Haltung, Muskeln halten</option></select></label>
      <label class="field"><span>Erfahrung</span><select name="level">${[['einsteiger', 'Einsteiger'], ['fortgeschritten', 'Fortgeschritten'], ['erfahren', 'Erfahren']].map(([v, l]) => `<option value="${v}"${P.level === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Meist trainierst du</span><select name="trainTime">${[['morgens', 'morgens'], ['mittags', 'mittags'], ['abends', 'abends']].map(([v, l]) => `<option value="${v}"${P.trainTime === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Übliche Zeit im Gym</span><select name="minutes">${[0, ...TIMES].map(v => `<option value="${v}"${(+P.minutes || 0) === v ? ' selected' : ''}>${v ? v + ' Minuten' : 'wie der Plan'}</option>`).join('')}</select></label>
      <label class="field"><span>Mahlzeiten am Tag</span><select name="meals">${[3, 4, 5].map(n => `<option${+P.meals === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="field full"><span>Geplante Trainingstage (für Essen und Hinweise, gern frei lassen)</span><div class="chips">${wd.map(i => `<label class="chip"><input type="checkbox" name="td" value="${i}"${(P.trainDays || []).includes(i) ? ' checked' : ''}>${E.WD[i]}</label>`).join('')}</div></div>
      <label class="field"><span>Ernährung</span><select name="diet">${[['vegetarisch', 'überwiegend vegetarisch'], ['vegan', 'vegan'], ['gemischt', 'gemischt']].map(([v, l]) => `<option value="${v}"${P.diet === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Kalorien rechnen für</span><select name="sex"><option value="m"${P.sex !== 'w' ? ' selected' : ''}>Mann</option><option value="w"${P.sex === 'w' ? ' selected' : ''}>Frau</option></select></label>
      <label class="field"><span>Lachs am</span><select name="fishDay">${wd.map(i => `<option value="${i}"${+P.fishDay === i ? ' selected' : ''}>${E.WD_LONG[i]}</option>`).join('')}</select></label>
      <label class="field"><span>Rindersteak am</span><select name="meatDay">${wd.map(i => `<option value="${i}"${+P.meatDay === i ? ' selected' : ''}>${E.WD_LONG[i]}</option>`).join('')}</select></label>
      <label class="field full"><span>Magst du nicht (Wörter, durch Leerzeichen getrennt)</span><input name="avoid" value="${esc(P.avoid || '')}" placeholder="z. B. Pilze Feta"></label></form>
      <p class="hint">Größe und Geburtsdatum für die Kalorien kommen aus deinem Profil; die KI bekommt nur die fertigen Ziele.</p>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="coach.profileSave">Speichern</button></div>`);
  }

  // ---------- Import ----------
  function trainImportDialog() {
    ui.coach.imp = null;
    openDialog(`${dlgHead('Verlauf einlesen')}<p class="how-text" style="margin-bottom:8px">Eine Zeile je Übung. Erkannt werden zum Beispiel „20.11.2026; Beinpresse; 80 kg; 10, 10, 9“, „2026-11-20 Latzug 3x10 45 kg“ oder „20.11. Brustpresse 40×12, 40×10“. Eine Zeile nur mit Datum gilt für die folgenden Zeilen.</p>
      <textarea id="imp-text" rows="8" class="ai-pack" aria-label="Verlauf" autofocus></textarea>
      <div id="imp-prev"></div>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn quiet" data-a="imp.check">Prüfen</button><button class="btn" data-a="imp.do">Einlesen</button></div>`);
  }
  function trainImportPreview() {
    const txt = ($('#imp-text') || {}).value || '';
    const r = GY.parseImport(S, txt, E.today()); ui.coach.imp = r;
    const box = $('#imp-prev'); if (!box) return r;
    const days = new Set(r.rows.filter(x => x.id).map(x => x.date));
    box.innerHTML = r.rows.length ? `<div class="panel-quiet" style="margin-top:10px"><p class="small"><b>${r.rows.filter(x => x.id).length} Übungen</b> an ${days.size} ${days.size === 1 ? 'Tag' : 'Tagen'} erkannt${r.unknown.length ? '. Nicht zugeordnet: ' + esc(r.unknown.join(', ')) + ' (leg sie als eigene Übung an oder schreib den Namen wie im Plan)' : ''}.</p>
      <ul class="plain-list small">${r.rows.slice(0, 8).map(x => `<li>${E.fmtDate(x.date)}: ${esc(x.id ? exName(x.id) : x.name)}, ${x.sets.map(s => n0(s.kg) + ' × ' + s.reps).join(', ')}</li>`).join('')}${r.rows.length > 8 ? '<li>…</li>' : ''}</ul></div>` : '<p class="small" style="margin-top:10px">Nichts erkannt. Prüf, ob jede Zeile mit einem Datum beginnt oder unter einer Datumszeile steht.</p>';
    return r;
  }

  // ---------- Actions ----------
  const findTip = id => GY.tips(S, E.today(), coachCtx()).find(t => t.id === id);
  function replaceEverywhere(from, to) {
    let n = 0;
    S.training.plans.forEach(p => p.items.forEach((it, i) => { if (it.ex === from && GY.planReplace(S, p.id, i, to)) n++; }));
    return n;
  }
  // ---------- Session overview, history per exercise, summary (2.22) ----------
  // Training time as m:ss (h:mm:ss from an hour on)
  function hms(sec) {
    sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  }
  const durWords = sec => { const m = Math.round(sec / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min'; };
  // Folding (2.22, 2.30): e.open holds what Chris chose (true open, false folded); without a choice finished and skipped
  // exercises are folded, and the one just finished stays open until the reserve for its last set is answered.
  ui.exJust = null;
  const exFin = e => e.sets.length > 0 && e.sets.every(x => x.done);
  function exJustDone(a, ei) { return ui.exJust === a.entries[ei] && exFin(a.entries[ei]); }
  function exFolded(a, e, ei) { return e.open != null ? !e.open : (e.skip || exFin(e)) && !exJustDone(a, ei); }
  // After a tick: finishing an exercise or opening it up again starts with a clean slate
  function sessionDoneMark(a, ei) {
    const e = a.entries[ei], fin = exFin(e);
    if (ui.exJust && ui.exJust !== e) ui.exJust = null;
    if (fin !== !!e.fin) { delete e.open; if (fin) { e.fin = 1; ui.exJust = e; } else { delete e.fin; if (ui.exJust === e) ui.exJust = null; } }
  }
  // Next: the exercise already begun (last tick), otherwise the first open one
  function nextOpen(a) {
    let at = 0, i = -1;
    a.entries.forEach((e, k) => { if (!e.skip && !exFin(e) && e.at > at) { at = e.at; i = k; } });
    return i >= 0 ? i : a.entries.findIndex(e => !e.skip && !exFin(e));
  }
  let scrollNext = false;
  // The answer for the last set of a finished exercise folds it and moves on to the next open one
  function foldAfterAnswer(a, ei, si, v) {
    const e = a.entries[ei];
    if (v != null && exFin(e) && si === e.sets.length - 1 && ui.exJust === e) { ui.exJust = null; scrollNext = true; }
  }
  function sessionScrollNext(a) {
    if (!scrollNext) return; scrollNext = false;
    const i = nextOpen(a);
    if (i >= 0) sxAlign(i, true);
  }
  // One line, tappable all over; opening and closing works as often as wanted
  function foldedBlock(a, e, ei, ex) {
    const time = ex.type === 'time', dn = e.sets.filter(x => x.done), fin = exFin(e), n = !fin && !e.skip ? GY.nextSet(S, a, ei) : null;
    const hrT = exHrText(e), did = dn.map(x => time ? (+x.reps || 0) + ' s' : n0(+x.kg || 0, 2) + ' × ' + (+x.reps || 0)).join(', ') + (hrT ? ', ' + hrT : '');
    const txt = e.skip && !dn.length ? 'Heute nicht gemacht' : fin || e.skip ? did : dn.length + ' von ' + e.sets.length + ' Sätzen' + (n ? ', weiter mit ' + setText(n, ex) : '');
    return `<article class="exb folded${e.skip ? ' skipped' : fin ? '' : ' open-sets'}" id="ex-${ei}">
      <button class="fold-row" data-a="ex.unfold" data-e="${ei}" aria-expanded="false" aria-label="${esc(ex.name)} aufklappen"><span class="fold-ic" aria-hidden="true">${ic(e.skip ? 'skip' : fin ? 'check' : 'training')}</span>
        <span class="grow"><span class="exb-name">${esc(ex.name)}</span><span class="small muted num fold-txt">${esc(txt)}</span></span><span class="fold-chev" aria-hidden="true">${ic('chev')}</span></button>
      ${e.skip ? `<button class="btn sm ghost" data-a="ex.unskip" data-e="${ei}" aria-label="${esc(ex.name)} doch machen">Doch machen</button>` : ''}
    </article>`;
  }
  // In the fixed head (2.30): progress, time still needed and every exercise as a chip to jump to
  function sessionBar(a, done, total) {
    const live = a.entries.filter(e => !e.skip), fin = live.filter(exFin).length, ni = nextOpen(a);
    const left = Math.round(GY.restSecs(S, a, GY.pace(S)) / 60), gone = (Date.now() - a.start) / 60000;
    const over = a.limit && left && gone + left > a.limit + 4 ? Math.round(gone + left - a.limit) : 0;
    const chips = a.entries.map((e, ei) => { const ex = exById(e.ex); const st = e.skip ? 'skip' : exFin(e) ? 'fin' : ei === ni ? 'next' : 'open';
      return `<button class="sx-chip ${st}" data-a="ex.goto" data-e="${ei}" aria-label="${esc(ex.name)}: ${st === 'fin' ? 'fertig' : st === 'skip' ? 'nicht gemacht' : st === 'next' ? 'als Nächstes' : 'offen'}">${st === 'fin' ? ic('check') : st === 'skip' ? ic('skip') : ''}${esc(ex.name)}</button>`; }).join('');
    return `<div class="sx-bar" id="sx-bar">
      <div class="sx-top small"><span>${total ? `<b class="num">${fin} von ${live.length}</b> Übungen, <span class="num">${done} von ${total}</span> Sätzen` : 'Noch kein Gerät gewählt'}</span><span class="muted num${over ? ' over' : ''}">${left ? 'noch etwa ' + left + ' min' : done ? 'alles geschafft' : ''}</span></div>
      <div class="sx-track" role="progressbar" aria-label="Sätze" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><span style="width:${total ? Math.round(done / total * 100) : 0}%"></span></div>
      ${chips ? `<div class="sx-chips">${chips}</div>` : ''}</div>`;
  }
  setInterval(() => { const a = S && S.training && S.training.active; if (a) document.querySelectorAll('[data-sclock]').forEach(c => { c.textContent = hms((Date.now() - a.start) / 1000); }); }, 1000);

  // History of one exercise: line chart (weight or repetitions of the heaviest set) and every session as a table
  ui.hist = null;
  function histDialog() {
    const H = ui.hist, ex = exById(H.id); if (!ex) return;
    const time = ex.type === 'time', rows = GY.exHistory(S, ex.id), m = time ? 'reps' : H.m;
    const pts = rows.map(r => ({ x: E.fmtShort(r.date), y: m === 'kg' ? r.top.kg : r.top.reps, tip: time ? r.top.reps + ' s' : n0(r.top.kg) + ' kg × ' + r.top.reps + (r.imported ? ' (importiert)' : '') }));
    const best = rows.reduce((b, r) => !b || r.e1rm > b.e1rm || (time && r.top.reps > b.top.reps) ? r : b, null);
    const setTxt = r => r.sets.map(x => time ? x.reps + ' s' : n0(x.kg) + ' × ' + x.reps).join(', ');
    const seg = time ? '' : `<div class="seg sm" role="group" aria-label="Was die Linie zeigt" style="margin-bottom:10px">${[['kg', 'Gewicht'], ['reps', 'Wiederholungen']].map(([v, t]) => `<button data-a="hist.m" data-v="${v}" aria-pressed="${m === v}">${t}</button>`).join('')}</div>`;
    openDialog(`${dlgHead('Verlauf: ' + ex.name)}
      ${rows.length ? `<p class="small muted" style="margin:-6px 0 10px">${rows.length} ${rows.length === 1 ? 'Training' : 'Trainings'} seit ${E.fmtDate(rows[0].date)}${best ? `. Bestwert: ${time ? best.top.reps + ' s' : n0(best.top.kg) + ' kg × ' + best.top.reps}, ${E.fmtDate(best.date)}` : ''}.</p>
      ${seg}<p class="small ink2" style="margin-bottom:4px">${time ? 'Längste Haltezeit je Training, in Sekunden' : m === 'kg' ? 'Schwerster Satz je Training, in kg' : 'Wiederholungen im schwersten Satz je Training'}</p>
      <div id="hist-chart">${lineChart('hist', pts, { label: ex.name + ', Verlauf', unit: time ? 's' : m === 'kg' ? 'kg' : '', col: 'Schwerster Satz' })}</div>
      <h3 class="mini-h">Alle Trainings</h3>
      <div class="hist-wrap"><table class="tbl hist-tbl"><thead><tr><th>Datum</th><th>Sätze</th></tr></thead><tbody>${rows.slice().reverse().map(r => `<tr><td class="num">${E.fmtShort(r.date)}${r.imported ? ' <span class="muted small">importiert</span>' : ''}</td><td class="num">${esc(setTxt(r))}${r.pr ? ' <span class="tag olive">Bestwert</span>' : ''}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty small">Für diese Übung gibt es noch keine Trainings.</div>'}
      <div class="sheet-foot"><button class="btn" data-a="dlg.close">Schließen</button></div>`);
    wireCharts();
  }

  // Summary at the end (2.22): reward, comparison with the last sessions, what is next
  const pct = (a, b) => b ? Math.round((a - b) / b * 100) : 0;
  function cmpTxt(cur, ref, kind) {
    if (!ref) return '';
    if (kind === 'secs') { const d = Math.round((cur - ref) / 60); return d === 0 ? 'gleich lang' : Math.abs(d) + ' min ' + (d > 0 ? 'länger' : 'kürzer'); }
    const d = cur - ref; if (!d) return 'gleich';
    return kind === 'vol' ? (d > 0 ? '+' : '−') + Math.abs(pct(cur, ref)) + ' %' : (d > 0 ? '+' : '−') + Math.abs(d);
  }
  function motivation(r) {
    const c = r.cur, p = r.prev;
    if (r.first) return 'Der erste Eintrag für diesen Plan. Ab dem nächsten Mal siehst du hier, wie du dich steigerst.';
    if (r.prs.length >= 2) return r.prs.length + ' Bestwerte in einem Training. Genau so entsteht Fortschritt: kleine Schritte, die sich summieren.';
    if (r.prs.length === 1) return 'Ein neuer Bestwert bei ' + r.prs[0].name + '. Dranbleiben lohnt sich.';
    if (p && c.vol > p.vol) return 'Mehr bewegt als letztes Mal. Dein Körper bekommt den Reiz, den er zum Wachsen braucht.';
    if (r.better.length) return 'Bei ' + r.better.length + (r.better.length === 1 ? ' Übung' : ' Übungen') + ' warst du stärker als zuletzt. Weiter so.';
    if (r.week.goal && r.week.n >= r.week.goal) return 'Wochenziel erreicht. Regelmäßigkeit bringt mehr als jedes einzelne harte Training.';
    if (p && c.vol < p.vol * 0.85) return 'Ein leichterer Tag zählt auch. Wer dranbleibt, gewinnt, nicht wer jedes Mal alles gibt.';
    return 'Gut gemacht. Jedes Training, das du machst, schlägt das perfekte Training, das du auslässt.';
  }
  // ---------- Live record (2.23, K70) ----------
  function recordText(ex, r) {
    const u = ex.unit === 'kg je Hand' ? ' kg je Hand' : ' kg';
    const T = {
      kg: `schwerstes Gewicht, ${n0(r.kg)}${u} (bisher ${n0(r.prev.kg)})`,
      reps: `meiste Wiederholungen mit ${r.kg ? n0(r.kg) + u : 'Körpergewicht'}, ${r.reps} (bisher ${r.prev.reps})`,
      vol: `größtes Satzvolumen, ${n0(r.vol, 0)} kg (bisher ${n0(r.prev.vol, 0)})`,
      time: `längste Zeit, ${r.reps} s (bisher ${r.prev.time} s)`
    };
    const SHORT = { kg: 'schwerstes Gewicht', reps: 'meiste Wiederholungen', vol: 'größtes Satzvolumen' };
    const [first, ...more] = r.kinds;
    return `Neuer Bestwert bei ${ex.name}: ${T[first]}${more.length ? ', dazu ' + more.map(k => SHORT[k]).join(' und ') : ''}.`;
  }
  function recordToast(ex, r) {
    toast(recordText(ex, r), null, { icon: 'trophy', pr: true, ms: 5000 });
    try { if (navigator.vibrate) navigator.vibrate([30, 40, 30]); } catch (e) { /* not everywhere */ }
  }

  // ---------- Recovery map on the figure (2.23, K71) ----------
  const REC_WORD = { frisch: 'frisch', erholt: 'erholt sich', stark: 'stark belastet' };
  const REC_FILL = { frisch: 'var(--rec0)', erholt: 'var(--rec1)', stark: 'var(--rec2)' };
  // "heute Abend", "morgen früh", "Mittwochabend"
  function recWhen(ms) {
    const d = new Date(ms), day = E.iso(d), h = d.getHours(), t = E.today();
    const part = h < 11 ? 'früh' : h < 17 ? 'Mittag' : 'Abend';
    if (day === t) return 'heute ' + (part === 'früh' ? 'früh' : part);
    if (day === E.addDays(t, 1)) return 'morgen ' + (part === 'früh' ? 'früh' : part);
    const wd = E.WD_LONG[d.getDay()];
    return part === 'früh' ? wd + ' früh' : wd + part.toLowerCase();
  }
  function recAgo(ms) {
    const n = E.diffDays(E.iso(new Date(ms)), E.today());
    return n <= 0 ? 'heute' : n === 1 ? 'gestern' : 'vor ' + n + ' Tagen';
  }
  function recLine(m) {
    if (m.state === 'frisch') return m.last ? 'frisch, zuletzt ' + recAgo(m.last) : 'frisch, noch nicht trainiert';
    return REC_WORD[m.state] + (m.freshAt ? ', frisch etwa ' + recWhen(m.freshAt) : '');
  }
  function recFigs(rec, at) {
    const F = window.Figure; if (!F || !F.muscles) return '';
    const fill = k => REC_FILL[(rec.by[k] || {}).state || 'frisch'];
    const title = k => { const m = rec.by[k]; return m ? m.l + ': ' + recLine(m) : k; };
    return `<div class="rec-figs">${['vorne', 'hinten'].map(v => `<figure>${F.muscles(v, fill, title, { label: 'Erholung der Muskeln, Figur von ' + v, attr: k => `data-a="rec.m" data-m="${k}"${at ? ` data-t="${at}"` : ''}` })}<figcaption>${v === 'vorne' ? 'Vorne' : 'Hinten'}</figcaption></figure>`).join('')}</div>`;
  }
  // Figures, legend and one line per stage; at: moment of the picture (summary of a session), otherwise now
  function recMap(rec, at) {
    const busy = rec.muscles.filter(m => m.state !== 'frisch').sort((a, b) => b.load - a.load), soon = !at || Date.now() - at < 12 * 3600e3;
    return `${recFigs(rec, at)}
      <div class="legend rec-legend">${['frisch', 'erholt', 'stark'].map(k => `<span><span class="sw" style="background:${REC_FILL[k]}"></span>${capF(REC_WORD[k])}</span>`).join('')}</div>
      ${busy.length ? `<ul class="rec-list">${['stark', 'erholt'].map(st => { const L = busy.filter(m => m.state === st); if (!L.length) return ''; const t = Math.max(...L.map(m => m.freshAt || 0));
        return `<li class="rec-${st}"><span class="rec-dot" aria-hidden="true"></span><span><b>${capF(REC_WORD[st])}:</b> ${esc(L.map(m => m.l).join(', '))}.${t && soon ? ' Frisch ' + (L.length > 1 ? 'spätestens ' : 'etwa ') + esc(recWhen(t)) + '.' : ''}</span></li>`; }).join('')}</ul>` : ''}`;
  }
  // In the summary after every training (2.30): the muscles right after it
  function sumRecovery(id) {
    const x = S.training.sessions.find(y => y.id === id); if (!x) return '';
    const at = GY.sessionTime(S, x), rec = GY.recovery(S, at);
    const f = GY.split(S, x.entries.map(e => [e.ex, GY.doneSets(e)]));
    return `<h3 class="mini-h">Deine Muskeln nach dem Training</h3>${f.share == null ? '' : `<p class="small sum-foc">${setsN(f.h)} für die Haltung, ${n0(f.a)} für den Aufbau.</p>`}<div class="sum-rec">${recMap(rec, at)}</div>`;
  }
  function recoveryPanel() {
    const rec = GY.recovery(S), busy = rec.muscles.filter(m => m.state !== 'frisch').sort((a, b) => b.load - a.load);
    const sum = !rec.trained ? 'In den letzten 7 Tagen kein Training' : busy.length ? busy.filter(m => m.state === 'stark').length + ' stark belastet, ' + busy.filter(m => m.state === 'erholt').length + ' erholen sich' : 'Alle Muskeln sind frisch';
    const body = () => `${recMap(rec)}
      ${busy.length ? '' : `<p class="small ink2">${rec.trained ? 'Alle Muskeln sind frisch. Du kannst jeden Plan trainieren.' : 'In den letzten 7 Tagen hast du kein Training eingetragen; alle Muskeln sind frisch.'}</p>`}
      <p class="small muted rec-how">Geschätzt aus deinen Sätzen der letzten 7 Tage: Ein Satz zählt für die Hauptmuskeln ganz, für die Hilfsmuskeln halb. Je mehr Sätze, desto länger dauert die Erholung, etwa 1½ bis 4 Tage. Wie du dich fühlst, zählt mehr als die Farbe.</p>`;
    return `<div class="rec-panel">${fold('rec', 'Erholung deiner Muskeln', esc(sum), '', body)}</div>`;
  }
  // Plan card: main muscles of this plan that are still heavily loaded, with a shortcut to leave them out
  function recHint(p) {
    const rec = GY.recovery(S), ks = GY.planHeavy(S, p.items, rec); if (!ks.length) return '';
    const until = Math.max(...ks.map(k => rec.by[k].heavyUntil || 0));
    return `<div class="rec-hint">${ic('info')}<span class="grow">Noch stark belastet: ${esc(mNames(ks))}${until ? ', besser ab ' + esc(recWhen(until)) : ''}.</span><button class="btn sm ghost" data-a="rec.off" data-plan="${esc(p.id)}" data-m="${ks.join(',')}">Auslassen</button></div>`;
  }
  Object.assign(A, {
    'rec.m': el => { const t = +el.dataset.t || 0, old = t && Date.now() - t > 12 * 3600e3, m = GY.recovery(S, t || undefined).by[el.dataset.m]; if (m) toast(m.l + ': ' + (old ? REC_WORD[m.state] : recLine(m)) + '.'); },
    'rec.off': el => {
      if (S.training.active) { location.hash = '#/training/session'; return; }
      const k = tuneKept(), ms = String(el.dataset.m || '').split(',').filter(Boolean);
      const off = [...new Set([...(k ? k.off : []), ...ms])];
      ui.tune = { plan: el.dataset.plan, off, focus: (k ? k.focus : []).filter(x => !off.includes(x)), keep: 0 };
      tuneDialog();
    }
  });

  // Pulse in the summary (2.24, K76): mean, peak and the exercise with the highest set
  function sumPulse(id) {
    const s = S.training.sessions.find(x => x.id === id), h = s && s.hr;
    if (!h) return '';
    const top = HRT.topSet(s);
    return `<h3 class="mini-h">Puls</h3><p class="small sum-hr">${ic('heart')}<span>Im Schnitt <b class="num">${h.avg}</b>, Spitze <b class="num">${h.max}</b>${top ? ' bei ' + esc(exName(top.ex)) : ''}, ruhigster Wert <span class="num">${h.min}</span>. Das Teilen der Herzfrequenz zu beenden spart Akku.</span></p>`;
  }
  function summaryDialog(id) {
    const r = GY.summary(S, id); if (!r) return;
    const c = r.cur, p = r.prev, av = r.avg;
    const tile = (lbl, val, sub) => `<div class="tile"><span class="tile-l">${lbl}</span><b class="num">${val}</b>${sub ? `<span class="tile-s">${esc(sub)}</span>` : ''}</div>`;
    const cmpRows = p ? [['Dauer', durWords(c.secs), durWords(p.secs), av ? durWords(av.secs) : '', cmpTxt(c.secs, p.secs, 'secs')],
      ['Sätze', c.sets, p.sets, av ? av.sets : '', cmpTxt(c.sets, p.sets)],
      ['Wiederholungen', c.reps, p.reps, av ? av.reps : '', cmpTxt(c.reps, p.reps)],
      ['Bewegtes Gewicht', n0(c.vol, 0) + ' kg', n0(p.vol, 0) + ' kg', av ? n0(av.vol, 0) + ' kg' : '', cmpTxt(c.vol, p.vol, 'vol')]] : [];
    const weekTxt = r.week.goal ? `${r.week.n} von ${r.week.goal} Trainings diese Woche${r.week.n >= r.week.goal ? ', Wochenziel erreicht' : ''}` : `${r.week.n} ${r.week.n === 1 ? 'Training' : 'Trainings'} diese Woche`;
    openDialog(`<div class="sum-head"><span class="sum-ic" aria-hidden="true">${ic('trophy')}</span><h2 class="sheet-title">Training geschafft</h2><p class="small muted">${esc(r.name)}, ${E.fmtDate(r.date)}</p></div>
      <p class="sum-mot">${esc(motivation(r))}</p>
      <div class="tiles4 sum-tiles">${tile('Trainingszeit', hms(c.secs), p ? cmpTxt(c.secs, p.secs, 'secs') : '')}${tile('Sätze', c.sets, p ? cmpTxt(c.sets, p.sets) + ' zum letzten Mal' : '')}${tile('Wiederholungen', c.reps, '')}${tile('Bewegtes Gewicht', n0(c.vol, 0) + ' kg', p ? cmpTxt(c.vol, p.vol, 'vol') : '')}</div>
      ${sumPulse(id)}
      ${sumRecovery(id)}
      ${r.tried.length ? `<h3 class="mini-h">Neu ausprobiert</h3><ul class="sum-list sum-tried">${r.tried.map(x => `<li><span class="grow"><b>${esc(exName(x))}</b></span><button class="btn sm quiet" data-a="keep.open" data-id="${esc(x)}">In einen Plan</button></li>`).join('')}</ul>` : ''}
      ${r.prs.length ? `<h3 class="mini-h">Neue Bestwerte</h3><ul class="sum-list">${r.prs.map(x => `<li>${ic('trophy')}<span><b>${esc(x.name)}</b>: ${x.time ? x.reps + ' s' : n0(x.kg) + ' kg × ' + x.reps}</span></li>`).join('')}</ul>` : ''}
      ${r.better.length ? `<h3 class="mini-h">Stärker als letztes Mal</h3><ul class="sum-list">${r.better.map(x => `<li>${ic('up')}<span><b>${esc(x.name)}</b>: ${n0(x.kg)} × ${x.reps} statt ${n0(x.pkg)} × ${x.preps}</span></li>`).join('')}</ul>` : ''}
      ${p ? `<h3 class="mini-h">Im Vergleich</h3><div class="hist-wrap"><table class="tbl sum-tbl"><thead><tr><th></th><th class="r">Heute</th><th class="r">Letztes Mal</th>${av && av.n > 1 ? `<th class="r">Schnitt ${av.n}</th>` : ''}</tr></thead><tbody>${cmpRows.map(x => `<tr><td>${x[0]}</td><td class="r num"><b>${x[1]}</b><span class="small muted sum-d">${esc(x[4])}</span></td><td class="r num">${x[2]}</td>${av && av.n > 1 ? `<td class="r num">${x[3]}</td>` : ''}</tr>`).join('')}</tbody></table></div><p class="small muted">Letztes Mal: ${E.fmtDate(p.date)}${av && av.n > 1 ? `; Schnitt der letzten ${av.n} Trainings mit diesem Plan` : ''}.</p>` : ''}
      ${r.date === E.today() ? mobSummary() : ''}
      <h3 class="mini-h">Diese Woche</h3><p class="small">${esc(weekTxt)}.</p>
      ${r.skipped.length ? `<p class="small muted">Heute nicht gemacht: ${esc(r.skipped.join(', '))}.</p>` : ''}
      <h3 class="mini-h">Fürs nächste Training</h3>
      <ul class="sum-list">${r.next ? `<li>${ic('play')}<span>Als Nächstes: <b>${esc(r.next.name)}</b></span></li>` : ''}${r.goals.length ? r.goals.map(g => `<li>${ic('up')}<span><b>${esc(g.name)}</b>: ${g.time ? g.reps + ' s' : n0(g.kg) + ' kg × ' + g.reps}</span></li>`).join('') : `<li>${ic('info')}<span>Versuch bei den Übungen je eine Wiederholung mehr als heute. Schaffst du das obere Ende der Spanne, schlägt die App mehr Gewicht vor.</span></li>`}</ul>
      <div class="sheet-foot">${ui.lastActive && ui.lastActive.id === id && !S.training.active ? `<button class="btn ghost left" data-a="session.resume">Doch weitertrainieren</button>` : ''}${r.plan === 'frei' ? `<button class="btn quiet" data-a="free.keep" data-id="${esc(id)}">Als Plan speichern</button>` : ''}<button class="btn" data-a="dlg.close">Weiter</button></div>`);
  }

  Object.assign(A, {
    'hist.open': el => { ui.hist = { id: el.dataset.id, m: 'kg' }; histDialog(); },
    'hist.m': el => { if (!ui.hist) return; ui.hist.m = el.dataset.v; histDialog(); },
    'summary.open': el => summaryDialog(el.dataset.id),
    'ex.skip': el => { const a = S.training.active, e = a.entries[+el.dataset.e]; e.skip = true; delete e.open; if (ui.exJust === e) ui.exJust = null; save(); render(); toast(exName(e.ex) + ': heute nicht', () => { delete e.skip; }); },
    'ex.unskip': el => { const a = S.training.active, e = a.entries[+el.dataset.e]; delete e.skip; delete e.open; save(); render(); sxAlign(+el.dataset.e, true); },
    'ex.unfold': el => { const ei = +el.dataset.e; S.training.active.entries[ei].open = true; save(true); render(); sxAlign(ei, true); },
    'ex.close': el => { const ei = +el.dataset.e, e = S.training.active.entries[ei]; if (ui.exJust === e) { A['ex.fold'](el); return; } e.open = false; save(true); render(); const c = document.getElementById('ex-' + ei); if (c && c.getBoundingClientRect().top < sxHead()) sxAlign(ei); },
    'ex.fold': el => { const a = S.training.active, e = a.entries[+el.dataset.e]; if (ui.exJust === e) ui.exJust = null; delete e.open; scrollNext = true; save(true); render(); sessionScrollNext(a); },
    'ex.goto': el => { const ei = +el.dataset.e, e = S.training.active.entries[ei]; if (e && exFolded(S.training.active, e, ei)) { e.open = true; save(true); } render(); sxAlign(ei, true); }
  });

  // ---------- Muscles before a session (2.20) ----------
  // Leave out muscle groups or train some more, only for this session; the plan stays as it is.
  ui.tune = null;
  const TUNE_OPTS = [['n', 'Normal'], ['off', 'Auslassen'], ['more', 'Mehr']];
  const mNames = ks => ks.map(k => GY.MUSCLE_NAME[k]).join(', ');
  // Remembered choice (2.21, K69): S.coach.tuneKeep = { off, focus, days, until }, for every plan until the day it ends
  function tuneKept() {
    const k = (S.coach || {}).tuneKeep;
    return k && k.until >= E.today() && ((k.off || []).length || (k.focus || []).length) ? k : null;
  }
  const tuneWords = t => { const off = t.off || [], more = (t.focus || []).filter(k => !off.includes(k)); return [off.length ? 'ohne ' + mNames(off) : '', more.length ? 'mehr ' + mNames(more) : ''].filter(Boolean).join('; '); };
  function tuneBtn(planId) {
    const k = tuneKept();
    return `${k ? `<p class="tune-kept small ink2">${ic('info')}<span>Gemerkt bis ${E.fmtShort(k.until)}: ${esc(tuneWords(k))}.</span></p>` : ''}<button class="btn sm ghost block tune-btn" data-a="tune.open" data-plan="${esc(planId)}">${ic('edit')}${k ? 'Muskelwahl ändern' : 'Muskeln anpassen'}</button>`;
  }
  function tuneLine(a) {
    const t = a.tune || {}, w = tuneWords(t);
    if (!w) return '';
    return `<p class="tune-line small ink2">${ic('info')}<span>Heute ${esc(w)}${t.until ? ', gemerkt bis ' + E.fmtShort(t.until) : ''}.</span></p>`;
  }
  function tuneDialog() {
    const T = ui.tune, p = S.training.plans.find(x => x.id === T.plan); if (!p) return;
    const D = todayPlan(p, { tune: { off: T.off, focus: T.focus } }), r = Object.assign({}, D.tune, { items: D.items });
    const val = k => T.off.includes(k) ? 'off' : T.focus.includes(k) ? 'more' : 'n';
    const rows = GY.MUSCLES.map(([k, l]) => `<div class="tune-row"><span class="tune-m">${esc(l)}</span><div class="seg sm" role="group" aria-label="${esc(l)}">${TUNE_OPTS.map(([v, t]) => `<button data-a="tune.set" data-k="${k}" data-v="${v}" aria-pressed="${val(k) === v}">${t}</button>`).join('')}</div></div>`).join('');
    const prev = r.items.length ? `<ul class="plain-list">${r.items.map(it => { const n = setsToday(it); return `<li>${esc(exName(it.ex))} <span class="muted num">${n} Sätze</span>${it.extra ? ' <span class="tag olive">ein Satz mehr</span>' : ''}${it.added ? ' <span class="tag olive">neu dazu</span>' : ''}</li>`; }).join('')}</ul>` : '<p class="small over">Es bleibt keine Übung übrig. Lass mindestens eine Muskelgruppe drin.</p>';
    const gone = (r.dropped.length ? `<p class="small muted" style="margin-top:6px">Fällt heute weg: ${esc(names(r.dropped))}.</p>` : '') + (D.fit ? planLine(D) : '');
    openDialog(`${dlgHead('Muskeln anpassen: ' + p.name)}<p class="how-text" style="margin-bottom:10px">Nur für dieses Training. Auslassen nimmt die Übungen heraus, die vor allem diesen Muskel trainieren. Mehr gibt bis zu zwei passenden Übungen einen Satz dazu oder nimmt eine passende Übung neu auf. Dein Plan bleibt, wie er ist.</p>
      <div class="tune-list">${rows}</div>
      <h3 class="mini-h">So sieht das Training heute aus</h3><div id="tune-prev">${prev}${gone}</div>
      <h3 class="mini-h">Wie lange gilt die Auswahl?</h3><div class="seg sm tune-keep" role="group" aria-label="Wie lange gilt die Auswahl">${[[0, 'Nur heute'], [7, '7 Tage'], [14, '14 Tage']].map(([v, t]) => `<button data-a="tune.keep" data-v="${v}" aria-pressed="${(T.keep || 0) === v}">${t}</button>`).join('')}</div>
      <p class="small muted" style="margin:6px 0 0">${T.keep ? `Bis ${E.fmtShort(E.addDays(E.today(), T.keep - 1))} startet jeder Plan mit dieser Auswahl, auch über den normalen Start-Knopf.` : 'Danach gilt wieder dein Plan, wie er ist.'}</p>
      <div class="sheet-foot"><button class="btn quiet" data-a="dlg.close">Abbrechen</button><button class="btn" data-a="tune.go"${r.items.length ? '' : ' disabled'}>${ic('play')}So starten</button></div>`);
  }
  Object.assign(A, {
    'tune.open': el => {
      if (S.training.active) { location.hash = '#/training/session'; return; }
      const k = tuneKept();
      ui.tune = k ? { plan: el.dataset.plan, off: k.off.slice(), focus: k.focus.slice(), keep: k.days || 7 } : { plan: el.dataset.plan, off: [], focus: [], keep: 0 };
      tuneDialog();
    },
    'tune.keep': el => { const T = ui.tune; if (!T) return; T.keep = +el.dataset.v; A['tune.set']({ dataset: {} }); },
    'tune.set': el => {
      const T = ui.tune; if (!T) return; const k = el.dataset.k, v = el.dataset.v;
      if (k) {
        T.off = T.off.filter(x => x !== k); T.focus = T.focus.filter(x => x !== k);
        if (v === 'off') T.off.push(k); else if (v === 'more') T.focus.push(k);
      }
      const d = $('#dlg'), inner = d.querySelector('.sheet-inner'), y = [d.scrollTop, inner ? inner.scrollTop : 0];
      tuneDialog();
      const inner2 = d.querySelector('.sheet-inner'); d.scrollTop = y[0]; if (inner2) inner2.scrollTop = y[1];
      const b = k ? d.querySelector(`[data-a="tune.set"][data-k="${k}"][data-v="${v}"]`) : d.querySelector(`[data-a="tune.keep"][aria-pressed="true"]`); if (b) b.focus({ preventScroll: true });
    },
    'tune.go': () => {
      const T = ui.tune; if (!T || S.training.active) return; const p = S.training.plans.find(x => x.id === T.plan); if (!p) return;
      const r = todayPlan(p, { tune: { off: T.off, focus: T.focus } }); if (!r.items.length) return;
      const tune = (T.off.length || T.focus.length) ? { off: T.off.slice(), focus: T.focus.filter(k => !T.off.includes(k)) } : null;
      // Remember for 7 or 14 days (K69); whatever starts with "Nur heute" or with nothing chosen ends a remembered choice
      if (tune && T.keep) { tune.until = E.addDays(E.today(), T.keep - 1); S.coach.tuneKeep = { off: tune.off, focus: tune.focus, days: T.keep, until: tune.until }; }
      else delete S.coach.tuneKeep;
      ui.tune = null; closeDialog();
      startSessionWith({ plan: p.id, name: p.name, items: r.items, tune, limit: r.min });
    }
  });
  Object.assign(A, {
    'plan.add': el => { planLeave(el); pickerDialog('add', el.dataset.plan); },
    'ex.replace': () => { const c = ui.exCtx; if (c) pickerDialog('replace', c.plan, c.i); },
    'ex.swapPlan': el => { const c = ui.exCtx; if (!c) return; ui.coach.pick = { mode: 'replace', plan: c.plan, i: c.i }; pickDo(el.dataset.id); },
    'ex.remove': () => { const c = ui.exCtx; if (!c) return; const p = S.training.plans.find(x => x.id === c.plan); const it = p && p.items[c.i]; if (!it) return; confirmDlg(exName(it.ex) + ' aus dem Plan nehmen?', 'Die Übung bleibt mit ihrem Verlauf in der App und lässt sich jederzeit wieder hinzufügen.', 'Herausnehmen', () => { const rm = GY.planRemove(S, c.plan, c.i); if (!rm) return; save(); render(); planReturn(); toast(exName(rm.ex) + ' herausgenommen', () => { p.items.splice(c.i, 0, rm); }); }); },
    'ex.move': el => { const c = ui.exCtx; if (!c || !GY.planMove(S, c.plan, c.i, +el.dataset.v)) return; c.i += +el.dataset.v; save(); render(); if (!planReturn()) closeDialog(); },
    'pick.grp': el => { ui.coach.grp = el.dataset.v; el.parentElement.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', String(b === el))); const l = $('#pick-list'); if (l) l.innerHTML = pickList(); },
    'pick.kind': el => { ui.coach.kind = el.dataset.v; el.parentElement.querySelectorAll('.chip').forEach(b => b.setAttribute('aria-pressed', String(b === el))); const l = $('#pick-list'); if (l) l.innerHTML = pickList(); },
    'pick.show': el => { const k = el.dataset.id.slice(2); coach().hidden = coach().hidden.filter(x => x !== k); save(); const l = $('#pick-list'); if (l) l.innerHTML = pickList(); },
    'pick.do': el => pickDo(el.dataset.id),
    'pick.hide': el => { const k = el.dataset.id.slice(2), h = coach().hidden; if (!h.includes(k)) h.push(k); save(); const l = $('#pick-list'); if (l) l.innerHTML = pickList(); toast('Ausgeblendet', () => { coach().hidden = coach().hidden.filter(x => x !== k); const l2 = $('#pick-list'); if (l2) l2.innerHTML = pickList(); }); },
    'pick.custom': () => customDialog(),
    'custom.save': () => {
      const f = new FormData($('#cu-form')), o = Object.fromEntries(f.entries());
      if (!String(o.name || '').trim()) { toast('Bitte einen Namen eintragen.'); return; }
      o.inc = String(o.inc || '').replace(',', '.'); o.start = String(o.start || '').replace(',', '.');
      const id = GY.customExercise(S, o), pk = ui.coach.pick;
      if (pk && (pk.plan || String(pk.mode).startsWith('s-'))) { ui.coach.pick = pk; pickDo(id); } else { save(); closeDialog(); render(); toast('Übung angelegt'); }
    },
    'rest.pick': el => restDialog(+el.dataset.e),
    'rest.set': el => { const a = S.training.active; if (!a) return; const ex = exById(a.entries[ui.coach.restE].ex); ex.rest = +el.dataset.v; save(); closeDialog(); render(); toast('Pause nach ' + ex.name + ': ' + restText(ex.rest)); },
    'ex.rir': el => { const a = S.training.active, ei = +el.dataset.e, e = a.entries[ei], si = +el.dataset.s, st = e.sets[si], v = +el.dataset.v; st.rir = st.rir === v ? null : v; GY.carryOn(S, a, ei); foldAfterAnswer(a, ei, si, st.rir); restPaint(a, ei); save(); render(); sessionScrollNext(a); },
    'ex.res': el => { const a = S.training.active, ei = +el.dataset.e, e = a.entries[ei], si = +el.dataset.s, st = e.sets[si], v = +el.dataset.v; st.res = st.res === v ? null : v; foldAfterAnswer(a, ei, si, st.res); restPaint(a, ei); save(); render(); sessionScrollNext(a); },
    'hold.go': el => {
      const ei = +el.dataset.e, si = +el.dataset.s;
      if (hold.e === ei && hold.s === si) { holdStop(true); return; }
      if (hold.e >= 0) holdStop(false);
      const st = S.training.active.entries[ei].sets[si];
      stopRest(); Object.assign(hold, { e: ei, s: si, start: Date.now(), target: Math.max(5, +st.reps || +el.dataset.t || 30), beeped: false });
      hold.timer = setInterval(holdTick, 250); render();
    },
    'ex.pain': el => { const a = S.training.active, ei = +el.dataset.e, e = a.entries[ei]; e.pain = !e.pain; GY.carryOn(S, a, ei); restPaint(a, ei); save(); render(); if (e.pain) toast('Notiert. Der nächste Satz wird leichter. Wird es nicht besser, brich die Übung ab; nach dem Training schlägt dir der Trainer eine Variante vor.'); },
    'rest.allow': async () => { coach().restAsked = true; save(true); try { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Erlaubt. Bei gesperrtem Bildschirm meldet sich das Pausenende als Benachrichtigung.' : 'Nicht erlaubt. Du kannst es später in den Chrome-Einstellungen ändern.'); } catch (e) { /* old browser */ } render(); },
    'rest.noask': () => { coach().restAsked = true; save(true); render(); },
    'rest.noden': () => { coach().restDenied = true; save(true); render(); },
    'wake.toggle': () => { S.settings.wakeLock = !S.settings.wakeLock; save(); if (S.settings.wakeLock) wakeOn(); else wakeOff(); render(); },
    'deload.off': () => { delete coach().deload; save(); render(); },
    'coach.accept': el => {
      const tp = findTip(el.dataset.id); if (!tp) return;
      if ((tp.kind === 'var' || tp.kind === 'stall' || tp.kind === 'pain') && tp.alt) { const n = replaceEverywhere(tp.ex, tp.alt); coach().declined[tp.id] = E.today(); save(); render(); toast(n ? exName(tp.ex) + ' ersetzt durch ' + exName(tp.alt) + '. Startgewicht prüfen.' : 'Nichts ersetzt.'); }
      else if (tp.kind === 'vol' || tp.kind === 'focus' || tp.kind === 'long') {
        const pl = planBy(tp.more ? tp.more.plan : tp.plan), fresh = tp.alt && !exById(tp.alt), undo = GY.applyFill(S, tp); if (!undo) return;
        // For a tight zone one step at a time (2.33): the next one in eight weeks, when this has had time to work
        if (tp.kind === 'long') coach().declined[tp.id] = E.today();
        const back = () => { undo(); if (tp.kind === 'long') delete coach().declined[tp.id]; };
        save(); render(); toast((tp.fix ? exName(tp.fix.ex) + ' in ' + pl.name + ' fest eingeplant' : tp.more ? exName(tp.more.ex) + ' in ' + pl.name + ': ein Satz mehr' : tp.out ? exName(tp.alt) + ' statt ' + exName(tp.out.ex) + ' in ' + pl.name : exName(tp.alt) + ' zu ' + pl.name + ' hinzugefügt') + (fresh ? '. Startgewicht prüfen.' : ''), back);
      }
      else if (tp.kind === 'reps') { tp.exs.forEach(id => { const x = exById(id); x.repMin = 10; x.repMax = 15; }); save(); render(); toast('Auf 10 bis 15 Wiederholungen gestellt'); }
      else if (tp.kind === 'deload') { const t = E.today(), thisW = E.weekStart(t), started = S.training.sessions.some(s => s.date >= thisW); coach().deload = started ? E.addDays(thisW, 7) : thisW; save(); render(); toast('Leichte Woche ab ' + E.fmtDate(coach().deload)); }
    },
    'coach.decline': el => { const tp = findTip(el.dataset.id); coach().declined[el.dataset.id] = E.today(); if (tp && tp.ex && tp.alt) { const d = coach().declinedAlt; d[tp.ex] = [...new Set([...(d[tp.ex] || []), tp.alt])]; } save(); render(); },
    'coach.other': el => { const tp = findTip(el.dataset.id); if (!tp || !tp.ex || !tp.alt) return; const d = coach().declinedAlt; d[tp.ex] = [...new Set([...(d[tp.ex] || []), tp.alt])]; save(); render(); },
    'coach.profile': () => profileDialog(),
    'coach.profileSave': () => {
      const f = new FormData($('#co-form')), P = coach().profile;
      ['goal', 'level', 'trainTime', 'diet', 'sex'].forEach(k => { P[k] = String(f.get(k) || ''); });
      P.meals = +f.get('meals') || 4; P.minutes = +f.get('minutes') || 0; P.fishDay = +f.get('fishDay'); P.meatDay = +f.get('meatDay'); P.avoid = String(f.get('avoid') || '').slice(0, 120);
      P.trainDays = f.getAll('td').map(Number);
      save(); closeDialog(); render(); toast('Profil gespeichert');
    },
    'food.adopt': () => { const T = GY.targets(S, E.today()); const prev = [S.settings.proteinGoal, S.settings.kcalGoal]; S.settings.proteinGoal = T.protein; S.settings.kcalGoal = T.kcal; save(); render(); toast('Ziele übernommen: ' + T.protein + ' g Eiweiß, ' + T.kcal + ' kcal', () => { S.settings.proteinGoal = prev[0]; S.settings.kcalGoal = prev[1]; }); },
    'week.make': el => { const mon = E.addDays(E.weekStart(E.today()), +el.dataset.v || 0); coach().week = GY.weekPlan(S, mon); ui.coach.day = +el.dataset.v ? mon : E.today(); save(); render(); toast('Wochenplan erstellt'); },
    'week.day': el => { ui.coach.day = el.dataset.v; render(); },
    'week.eat': el => { const w = coach().week, d = w && w.days.find(x => x.date === el.dataset.d), it = d && d.items.find(x => x.slot === el.dataset.k); if (!it) return; const slot = { fr: 'frueh', mi: 'mittag', sn: 'snack', ab: 'abend' }[it.slot] || null; const r = FD.parse(it.text, nctx()); if (!r.items.length) { toast('Nichts erkannt.'); return; } addEntries(d.date, r.items, slot, it.name); },
    'shop.tick': el => { const w = coach().week; if (!w) return; const m = coach().shop[w.week] = coach().shop[w.week] || {}; if (m[el.dataset.k]) delete m[el.dataset.k]; else m[el.dataset.k] = 1; Object.keys(coach().shop).forEach(k => { if (k < E.addDays(E.today(), -21)) delete coach().shop[k]; }); save(true); render(); },
    'shop.reset': () => { const w = coach().week; if (w) coach().shop[w.week] = {}; save(true); render(); },
    'shop.copy': () => { const w = coach().week; if (!w) return; const done = coach().shop[w.week] || {}; const t = GY.shopList(w).filter(x => !done[x.key]).map(x => '- ' + x.amt).join('\n'); try { navigator.clipboard.writeText('Einkauf\n' + t).then(() => toast('Liste kopiert'), () => toast('Kopieren ging nicht')); } catch (e) { toast('Kopieren ging nicht'); } },
    'ai.keySave': () => { const v = String(($('#ai-key') || {}).value || '').trim(); if (!/^sk-ant-[\w-]{20,}$/.test(v)) { toast('Das sieht nicht wie ein Schlüssel von Anthropic aus (beginnt mit sk-ant-).'); return; } try { localStorage.setItem(AI_KEY, v); } catch (e) { toast('Speichern ging nicht.'); return; } render(); toast('Schlüssel gespeichert'); },
    'ai.keyDel': () => confirmDlg('Schlüssel entfernen?', 'Danach geht der KI-Trainer wieder über die Claude-App.', 'Entfernen', () => { try { localStorage.removeItem(AI_KEY); } catch (e) { /* nothing */ } render(); }),
    'ai.ask': () => aiAsk(($('#ai-q') || {}).value),
    'ai.quick': el => { const q = QUICK_Q[el.dataset.k]; if (aiKey()) aiAsk(q); else aiCopy(q); },
    'ai.copy': () => aiCopy((($('#ai-q') || {}).value || '').trim() || QUICK_Q.plan),
    'ai.paste': () => aiPasteDialog(),
    'ai.pasteDo': () => { const t = String(($('#ai-ans') || {}).value || '').trim(); if (!t) { toast('Bitte die Antwort einfügen.'); return; } if (ui.coach.lastQ) aiPush('user', ui.coach.lastQ); aiPush('assistant', t); coach().ai.lastCheck = E.today(); aiTake(t); ui.coach.lastQ = null; save(); closeDialog(); render(); const p = coach().ai.pending; toast(p ? 'Eingelesen. Vorschläge stehen unter KI-Trainer.' : 'Eingelesen.'); },
    'ai.apply': el => { const p = coach().ai.pending, c = p && p.changes[+el.dataset.i]; if (!c) return; const ok = GY.applyChange(S, c); p.changes.splice(+el.dataset.i, 1); if (!p.changes.length && !p.week) coach().ai.pending = null; save(); render(); toast(ok ? 'Übernommen: ' + changeText(c) : 'Ließ sich nicht übernehmen.'); },
    'ai.skip': el => { const p = coach().ai.pending; if (!p) return; p.changes.splice(+el.dataset.i, 1); if (!p.changes.length && !p.week) coach().ai.pending = null; save(); render(); },
    'ai.weekUse': () => { const p = coach().ai.pending; if (!p || !p.week) return; const t = E.today(), mon = E.weekStart(t), next = E.weekday(t) >= 5 || E.weekday(t) === 0; coach().week = GY.weekFromAi(S, p.week, next ? E.addDays(mon, 7) : mon); p.week = null; if (!p.changes.length) coach().ai.pending = null; save(); render(); toast('Wochenplan übernommen'); },
    'ai.clear': () => { coach().ai.chat = []; coach().ai.pending = null; save(); render(); },
    'ai.preview': () => aiPreview(),
    'imp.open': () => trainImportDialog(),
    'imp.check': () => trainImportPreview(),
    'imp.do': () => { const r = trainImportPreview(); if (!r.rows.some(x => x.id)) { toast('Nichts zum Einlesen erkannt.'); return; } const n = GY.importRows(S, r.rows); save(); closeDialog(); render(); toast(n + (n === 1 ? ' Übung' : ' Übungen') + ' eingelesen. Sie zählen ab jetzt für Vorschläge und Verlauf.'); }
  });
  Object.assign(C, {
    'ai.model': el => { coach().ai.model = el.value; save(true); },
    'ai.share': el => { coach().ai.share[el.dataset.k] = el.checked; save(true); },
    'coach.ssRest': el => { const v = Math.round(+el.value); coach().ssRest = isNaN(v) ? 20 : Math.max(0, Math.min(120, v)); save(); }
  });
  Object.assign(I, {
    'ai.draft': el => { ui.coach.draft = el.value; },
    'pick.q': el => { ui.coach.q = el.value; const l = $('#pick-list'); if (l) l.innerHTML = pickList(); }
  });
