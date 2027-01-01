  // ---------- Google Health (2.24, K75) ----------
  // Sign-in with Google in the browser: the app jumps to Google and comes back with a token in the address
  // (#access_token=…). The token lives about an hour, only on this device (localStorage chrisos.gh, not in the
  // backup); the client ID, the last report and the day of the last fetch sit in S.settings.gh. Requests go straight
  // from the browser to health.googleapis.com; sleep lands in the check-in only on days without an own entry.
  const GHX = window.GHealth;
  const GH_KEY = 'chrisos.gh', GH_SAME = 'chrisos.gh.same';
  const ghLocal = () => { try { return JSON.parse(localStorage.getItem(GH_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const ghLocalSet = o => { try { localStorage.setItem(GH_KEY, JSON.stringify(o)); } catch (e) { /* storage blocked */ } };
  const ghCfg = () => (S && S.settings && S.settings.gh) || {};
  const ghCfgW = () => (S.settings.gh = S.settings.gh || {});
  const ghOn = () => GHX.validClientId(ghCfg().clientId);
  const ghWeb = () => /^https?:$/.test(location.protocol);
  const ghRedirect = () => ghWeb() ? location.origin + '/' : location.href.split('#')[0];
  function ghToken() { const L = ghLocal(); return L.tok && L.exp > Date.now() + 60000 ? L.tok : null; }
  function ghForget() { const L = ghLocal(); delete L.tok; delete L.exp; delete L.scope; ghLocalSet(L); }
  ui.ghBusy = false; ui.ghProbeBusy = false;

  // To Google: a random state guards the way back; route says where the app opens again
  function ghStart(mode, prompt) {
    if (!ghOn()) { toast('Trag zuerst die Client-ID aus der Google Cloud ein.'); return; }
    const st = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    const L = ghLocal();
    L.flow = { state: st, mode, prompt: prompt || '', route: location.hash && !/access_token|error=/.test(location.hash) ? location.hash : '#/einstellungen/google', at: Date.now() };
    ghLocalSet(L);
    try { sessionStorage.setItem(GH_SAME, st); } catch (e) { /* private mode */ }
    location.assign(GHX.authUrl({ clientId: ghCfg().clientId, redirect: ghRedirect(), state: st, prompt }));
  }
  // Back from Google, before the router reads the address: take the token, put the old route back
  function ghTakeReturn() {
    const r = GHX.readReturn(location.hash);
    if (!r) return null;
    const L = ghLocal(), f = L.flow || {};
    let same = null;
    try { const v = sessionStorage.getItem(GH_SAME); same = v === r.state; sessionStorage.removeItem(GH_SAME); } catch (e) { /* private mode */ }
    const route = (f.route || '').replace(/^#\/einstellungen$/, '') || '#/einstellungen/google'; // until 2.37 its place was one of the folds on that page
    try { history.replaceState(null, '', location.pathname + location.search + route); } catch (e) { location.hash = route; }
    const out = { mode: f.mode || 'test', prompt: f.prompt || '', same };
    if (!f.state || r.state !== f.state || Date.now() - (f.at || 0) > 20 * 60000) out.error = 'state';
    else if (r.error) { out.error = r.error; out.errorText = r.errorText; }
    else if (r.token) { L.tok = r.token; L.exp = Date.now() + (r.expires || 3600) * 1000; L.scope = r.scope; }
    else out.error = 'token';
    delete L.flow; ghLocalSet(L);
    return out;
  }
  function ghResume(b) {
    if (!S || !b) return;
    if (b.error) {
      // Silent sign-in did not work (prompt=none): once more with Google's page
      if (b.mode === 'sync' && b.prompt === 'none' && /_required$/.test(b.error)) { ghStart('sync', ''); return; }
      ghDone({ at: Date.now(), mode: b.mode, same: b.same, steps: [{ k: 'auth', ok: false, msg: ghAuthErr(b) }] });
      return;
    }
    ghRun(b.mode, b.same);
  }
  function ghAuthErr(b) {
    if (b.error === 'state') return 'Die Rückkehr von Google passte nicht zur Anfrage oder kam zu spät. Starte noch einmal.';
    if (b.error === 'token') return 'Google hat keinen Zugang mitgeschickt. Starte noch einmal.';
    if (b.error === 'access_denied') return 'Bei Google abgebrochen oder nicht erlaubt. Prüfe, ob du unter „Testnutzer“ eingetragen bist.';
    return 'Google meldet „' + b.error + '“' + (b.errorText ? ': ' + b.errorText.slice(0, 160) : '') + '.';
  }
  const ghFetch = (url, tok) => fetch(url, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } });
  async function ghErr(r) {
    let m = '';
    try { const j = await r.json(); m = (j && j.error && (j.error.message || j.error.status)) || ''; } catch (e) { /* no JSON */ }
    const hint = r.status === 401 ? ' Anmeldung abgelaufen, starte noch einmal.'
      : r.status === 403 && /has not been used|disabled|not been enabled/i.test(m) ? ' Die Google Health API ist im Projekt noch nicht aktiviert.'
      : r.status === 403 ? ' Zugriff nicht erlaubt; fehlen Bereiche oder bist du nicht als Testnutzer eingetragen?' : '';
    return 'Fehler ' + r.status + (m ? ': ' + m.slice(0, 160) : '') + '.' + hint;
  }
  // A list request with paging; a filter Google does not accept (400) is tried once without, newest first
  async function ghList(type, from, tok) {
    let filter = GHX.filterFor(type, from), url = GHX.listUrl(type, filter), points = [], pages = 0, unfiltered = false;
    while (url && pages < 5) {
      const r = await ghFetch(url, tok);
      if (r.status === 400 && filter && !pages) { unfiltered = true; filter = ''; url = GHX.listUrl(type, ''); continue; }
      if (!r.ok) throw new Error(await ghErr(r));
      const j = await r.json();
      points = points.concat((j && j.dataPoints) || []); pages++;
      url = !unfiltered && j && j.nextPageToken ? GHX.listUrl(type, filter, j.nextPageToken) : null;
    }
    return { points, unfiltered };
  }

  // Test (14 days, report with every step) or fetch (since the last fetch, at most 14 days)
  async function ghRun(mode, same) {
    if (!S) return;
    const tok = ghToken();
    if (!tok) { ghStart(mode, mode === 'sync' ? 'none' : 'consent'); return; }
    ui.ghBusy = true; ghPaint();
    const rep = { at: Date.now(), mode, same: same == null ? null : same, steps: [] };
    const step = (k, ok, msg, x) => rep.steps.push(Object.assign({ k, ok, msg }, x || {}));
    const L = ghLocal(), g = GHX.granted(L.scope);
    step('auth', true, 'Anmeldung bei Google hat geklappt' + (L.scope && !(g.sleep && g.metrics) ? '; nicht alle Zugriffe erlaubt' : '') + '.');
    let r;
    try { r = await ghFetch(GHX.identityUrl(), tok); }
    catch (e) {
      step('cors', false, navigator.onLine === false ? 'Kein Netz.' : 'Der Browser darf Google Health nicht direkt fragen (CORS). Dann bräuchte es einen kleinen Server oder die Android-Hülle.');
      return ghDone(rep);
    }
    step('cors', true, 'Zugriff direkt aus dem Browser klappt.');
    if (!r.ok) { step('api', false, await ghErr(r)); if (r.status === 401) ghForget(); return ghDone(rep); }
    step('api', true, 'Google Health antwortet.');
    const today = E.today(), first = E.addDays(today, -13), last = ghCfg().lastSync;
    const from = mode === 'test' || !last || E.addDays(last, -2) < first ? first : E.addDays(last, -2);
    const data = {};
    for (const k of ['sleep', 'rhr', 'hrv']) {
      try {
        const res = await ghList(k, from, tok);
        if (k === 'sleep') { data.nights = GHX.nights(res.points); const n = Object.keys(data.nights).length; step(k, true, n === 1 ? 'eine Nacht' : n + ' Nächte', { n, fields: GHX.shape(res.points, 'sleep'), unf: res.unfiltered }); }
        else if (k === 'rhr') { data.rhr = GHX.rhrOf(res.points); const n = Object.keys(data.rhr).length; step(k, true, n === 1 ? 'ein Tag' : n + ' Tage', { n, unf: res.unfiltered }); }
        else { data.hrv = GHX.hrvOf(res.points); const n = Object.keys(data.hrv).length; step(k, true, n === 1 ? 'ein Tag' : n + ' Tage', { n, unf: res.unfiltered }); }
      } catch (e) { step(k, false, String((e && e.message) || e)); }
    }
    rep.merge = GHX.merge(S.health.days, data, { today, from, mk: () => ({ sym: {}, meas: [], f: {} }) });
    if (rep.steps.some(s => s.k === 'sleep' && s.ok)) ghCfgW().lastSync = today;
    ghDone(rep);
  }
  function ghDone(rep) {
    ghCfgW().last = rep;
    ui.ghBusy = false;
    if (rep.mode === 'test') foldSet('set-google', true); // the way back from Google can be a new window, its rows start closed
    save(); render();
    const bad = rep.steps.find(s => !s.ok), m = rep.merge;
    if (bad) toast('Google Health: ' + GH_STEP[bad.k] + ' klappt nicht. Den Bericht findest du unter Einstellungen, Google Health.', null, { ms: 6000 });
    else toast(rep.mode === 'test' ? 'Google-Health-Test bestanden' + (m && m.filled ? ', ' + nightsWord(m.filled) + ' übernommen.' : '.') : m && (m.filled || m.updated) ? 'Von Google Health: ' + nightsWord(m.filled + m.updated) + ' Schlaf.' : 'Von Google Health geholt, nichts Neues.', null, { ms: 5000 });
  }
  const nightsWord = n => n === 1 ? 'eine Nacht' : n + ' Nächte';
  const GH_STEP = { auth: 'Anmeldung', cors: 'Zugriff aus dem Browser', api: 'Google Health API', sleep: 'Schlaf', rhr: 'Ruhepuls', hrv: 'Herzratenvariabilität' };
  // Step 1 without any sign-in: does Google answer the browser at all (401 is the right answer here)?
  async function ghProbe() {
    ui.ghProbeBusy = true; ghPaint();
    let out;
    try { const r = await fetch(GHX.identityUrl(), { headers: { Authorization: 'Bearer probe' } }); out = { ok: true, status: r.status }; }
    catch (e) { out = { ok: false, offline: navigator.onLine === false }; }
    ghCfgW().probe = Object.assign({ at: Date.now() }, out);
    ui.ghProbeBusy = false; save(); render();
  }
  function ghReportText() {
    const c = ghCfg(), rep = c.last, p = c.probe;
    const yn = v => v == null ? 'unbekannt' : v ? 'ja' : 'nein';
    const lines = ['Chris OS ' + VERSION + ', Google Health' + (rep ? (rep.mode === 'test' ? ', Test ' : ', geholt ') + stamp(rep.at) : '')];
    if (p) lines.push('Zugriff ohne Anmeldung: ' + (p.ok ? 'klappt (' + p.status + ')' : p.offline ? 'kein Netz' : 'blockiert'));
    if (rep) {
      lines.push('Gleiches Fenster nach Google: ' + yn(rep.same));
      rep.steps.forEach(s => lines.push(GH_STEP[s.k] + ': ' + (s.ok ? 'ok' : 'Fehler') + ', ' + s.msg + (s.fields && s.fields.length ? ' Felder: ' + s.fields.join(', ') : '') + (s.unf ? ' (ohne Filter)' : '')));
      if (rep.merge) lines.push('Im Check-in: ' + rep.merge.filled + ' neu, ' + rep.merge.updated + ' aktualisiert, ' + rep.merge.kept + ' eigene behalten; Ruhepuls ' + rep.merge.rhr + ', HRV ' + rep.merge.hrv + ' Tage');
    }
    return lines.join('\n');
  }
  function ghReportHtml() {
    const rep = ghCfg().last;
    if (!rep) return '';
    const m = rep.merge;
    return `<div class="gh-rep" id="gh-rep"><p class="small muted">${rep.mode === 'test' ? 'Letzter Test' : 'Zuletzt geholt'}: ${esc(stamp(rep.at))}</p>
      <ul class="gh-steps">${rep.steps.map(s => `<li class="${s.ok ? 'ok' : 'bad'}">${ic(s.ok ? 'check' : 'alert')}<span><b>${GH_STEP[s.k]}:</b> ${esc(s.msg)}</span></li>`).join('')}</ul>
      ${m ? `<p class="small ink2">Im Check-in: ${m.filled ? nightsWord(m.filled) + ' neu eingetragen' : 'nichts neu eingetragen'}${m.updated ? ', ' + nightsWord(m.updated) + ' nach Google korrigiert' : ''}${m.kept ? ', an ' + (m.kept === 1 ? 'einem Tag' : m.kept + ' Tagen') + ' bleibt dein eigener Eintrag' : ''}.</p>` : ''}
      <button class="btn sm quiet" data-a="gh.copy">${ic('copy')}Testbericht kopieren</button></div>`;
  }
  function ghSettings() {
    const c = ghCfg(), on = ghOn(), p = c.probe, ok = c.last && c.last.steps.every(s => s.ok);
    const probeTxt = ui.ghProbeBusy ? 'Prüfe …' : p ? (p.ok ? 'Klappt: Google antwortet dem Browser direkt.' : p.offline ? 'Kein Netz. Versuch es noch einmal.' : 'Blockiert: Der Browser darf Google Health nicht direkt fragen.') : 'Schritt 1, ohne Anmeldung, dauert eine Sekunde.';
    return `<div style="display:block" id="gh-box"><p class="hint" style="margin-bottom:10px">Holt Schlaf, Ruhepuls und Herzratenvariabilität deines Trackers direkt bei Google. Den Schlaf trägt die App nur an Tagen ohne eigenen Eintrag ein.${ghWeb() ? '' : ' Geht nur in der App von der Web-Adresse.'}</p>
      <div class="row wrap gh-row"><button class="btn sm quiet" data-a="gh.probe"${ui.ghProbeBusy ? ' disabled' : ''}>Zugriff prüfen</button><span class="small ${p && !ui.ghProbeBusy ? (p.ok ? 'ok-txt' : 'bad-txt') : 'muted'}" id="gh-probe">${esc(probeTxt)}</span></div>
      <label class="field gh-field"><span>Client-ID aus der Google Cloud (Anleitung in der Klärungsliste, A32)</span><input id="gh-id" data-c="gh.id" value="${esc(c.clientId || '')}" placeholder="….apps.googleusercontent.com" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <p class="hint gh-uri">Für Google eintragen: Weiterleitungs-URI <code>${esc(ghRedirect())}</code>, JavaScript-Quelle <code>${esc(ghWeb() ? location.origin : '–')}</code></p>
      <div class="row wrap gh-acts"><button class="btn sm" data-a="gh.test"${ui.ghBusy ? ' disabled' : ''}>${ui.ghBusy ? 'Läuft …' : 'Verbinden und testen'}</button>${on && ok ? '<button class="btn sm quiet" data-a="gh.sync">Jetzt holen</button>' : ''}${on || c.last ? '<button class="btn sm ghost" data-a="gh.remove">Entfernen</button>' : ''}</div>
      ${ghReportHtml()}
    </div>`;
  }
  // While a request runs only the buttons change; a full render would close an open keyboard
  function ghPaint() {
    const b = document.getElementById('gh-box');
    if (b) b.outerHTML = ghSettings();
    document.querySelectorAll('[data-a="gh.sync"]').forEach(el => { el.disabled = !!ui.ghBusy; });
  }
  // In the check-in under the sleep: where the value comes from, a different value from the tracker, or fetch it
  function ghSleepLine(d, x) {
    if (!areaOn('google')) return '';
    const gh = x && x.gh;
    if (x && x.sleepGh && x.sleepH != null) return `<p class="gh-src small muted">${ic('cloud')}<span>Aus Google Health${gh && gh.start && gh.end ? ', ' + fmtTime(gh.start) + ' bis ' + fmtTime(gh.end) : ''}. Ein Tipp auf die Stunden ändert den Wert.</span></p>`;
    if (gh && gh.sleepH != null && x.sleepH != null && gh.sleepH !== x.sleepH) return `<p class="gh-src small muted">${ic('cloud')}<span>Laut Google Health ${n0(gh.sleepH)} h</span><button class="btn sm ghost" data-a="gh.use" data-d="${d}">Übernehmen</button></p>`;
    if (ghOn() && (!x || x.sleepH == null) && d >= E.addDays(E.today(), -13) && d <= E.today()) return `<p class="gh-src small">${ic('cloud')}<button class="btn sm quiet" data-a="gh.sync"${ui.ghBusy ? ' disabled' : ''}>Von Google Health holen</button></p>`;
    return '';
  }

  Object.assign(C, {
    'gh.id': el => {
      const v = el.value.trim();
      if (!v) { delete ghCfgW().clientId; save(); return; }
      if (!GHX.validClientId(v)) { toast('Das sieht nicht nach einer Client-ID aus. Sie endet auf .apps.googleusercontent.com.'); return; }
      if (ghCfg().clientId !== v) { ghCfgW().clientId = v; ghForget(); save(); toast('Client-ID gespeichert'); ghPaint(); }
    }
  });
  Object.assign(A, {
    'gh.probe': () => ghProbe(),
    'gh.test': () => {
      const f = document.getElementById('gh-id'), v = f ? f.value.trim() : ghCfg().clientId;
      if (!GHX.validClientId(v)) { toast('Trag zuerst die Client-ID ein. Sie endet auf .apps.googleusercontent.com.'); if (f) f.focus(); return; }
      if (ghCfg().clientId !== v) { ghCfgW().clientId = v; ghForget(); save(); }
      ghRun('test', null);
    },
    'gh.sync': () => { if (!ui.ghBusy) ghRun('sync', null); },
    'gh.use': el => { const x = S.health.days[el.dataset.d]; if (!x || !x.gh || x.gh.sleepH == null) return; x.sleepH = x.gh.sleepH; x.sleepGh = true; save(); render(); },
    'gh.copy': () => {
      const t = ghReportText();
      const show = okc => openDialog(`${dlgHead('Testbericht')}<p class="how-text" style="margin-bottom:10px">${okc ? 'Kopiert. ' : ''}Schick ihn Claude im Chat. Er enthält nur, welche Schritte geklappt haben, keine Werte.</p><textarea class="ai-pack" readonly rows="8" aria-label="Testbericht">${esc(t)}</textarea><div class="sheet-foot"><button class="btn" data-a="dlg.close">Fertig</button></div>`);
      try { navigator.clipboard.writeText(t).then(() => show(true), () => show(false)); } catch (e) { show(false); }
    },
    'gh.remove': () => confirmDlg('Google Health entfernen?', 'Die Client-ID, der Zugang auf diesem Gerät und der Testbericht werden gelöscht. Schon eingetragener Schlaf bleibt. Den Zugriff entziehst du zusätzlich in deinem Google-Konto unter Sicherheit bei den Verbindungen zu Drittanbieter-Apps.', 'Entfernen', () => {
      const c = ghCfgW(); delete c.clientId; delete c.last; delete c.lastSync; delete c.probe; ghForget(); save(); render(); toast('Google Health entfernt');
    })
  });
