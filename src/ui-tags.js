  // ---------- Aufkleber (2.40) – inserted into app.js at build time ----------
  // NFC stickers on the coffee machine, the vitamins, the laundry basket. A sticker holds nothing but the address #/tipp/<random number>; what
  // it does stands here on the device. Held to the phone, it runs once and shows one page with the way back. That page works without the
  // fingerprint, because it shows no data: only what the sticker itself says. Everything behind it asks for the fingerprint as always.
  // S.tags = [{ id, name, act, v, last: when it ran, wrote: when it was written }]; act: line (v: the words, read by line.js) | care | gym | home | stretch | page (v: address)
  Object.assign(IC, {
    tag: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.3 15.7a5.2 5.2 0 0 1 7.4-7.4M10.6 13.4a2 2 0 0 1 2.8-2.8M15.7 8.3v3.2"/>',
    undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h9.5a5.5 5.5 0 0 1 0 11H9"/>'
  });
  const TAG_SAME = 8000; // held on a little longer it counts once
  const TAG_ACT = [['line', 'Etwas eintragen'], ['care', 'Fällige Pflege abhaken'], ['gym', 'Training im Studio starten'], ['home', 'Training zuhause starten'], ['stretch', 'Dehnen starten'], ['page', 'Eine Seite öffnen']];
  const TAG_PAGE = [['#/heute', 'Heute'], ['#/heute/morgen', 'Morgen'], ['#/koerper/essen', 'Essen'], ['#/koerper/tag', 'Tageseintrag'], ['#/koerper/pflege', 'Pflege'], ['#/outfit', 'Outfit'], ['#/outfit/schrank', 'Schrank'], ['#/training', 'Training']];
  const tagList = () => S.tags || [], tagBy = id => (S && S.tags ? S.tags.find(t => t.id === id) : null) || null, nfcCan = () => WEB && 'NDEFReader' in window;
  const tagUrl = t => location.origin + location.pathname + '#/tipp/' + t.id, tagNew = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const tagSay = t => t.act === 'line' ? t.v : t.act === 'page' ? (TAG_PAGE.find(p => p[0] === t.v) || ['', 'Seite'])[1] + ' öffnen' : (TAG_ACT.find(a => a[0] === t.act) || ['', ''])[1];
  // May the address in the bar run without the fingerprint? Opening a page shows data, so it may not
  const tagFree = () => { const h = address(), t = h[0] === 'tipp' && h[1] ? tagBy(h[1]) : null; return !!(t && t.act !== 'page') || !!(ui.tag && !ui.tag.none && Date.now() - ui.tag.at < 20000 && route().top === 'tipp'); };
  const locked = () => WEB && !!(window.Lock && Lock.status().enabled) && Lock.status().mode !== 'open';
  const tagHash = h => { try { history.replaceState(history.state, '', h); } catch (e) { location.replace(h); } };

  // The address came in: once, then it leaves the bar, so neither a reload nor the way back runs it again
  function tagRun(id) {
    const t = tagBy(id); closeDialog();
    if (!/^[a-z0-9]{8,24}$/.test(id)) { tagHash('#/heute'); render(); return; } // not one of ours
    if (!t) { ui.tag = { id, none: true, at: Date.now() }; tagHash('#/tipp'); render(); return; }
    if (t.act === 'page') { tagHash(t.v); render(); return; }
    if (locked()) Lock.pass(); // a fingerprint that is just being asked for is taken back
    const was = ui.tag, now = Date.now(), fresh = now - (t.wrote || 0) < TAG_SAME; tagHash('#/tipp'); delete t.wrote;
    if (fresh || now - (t.last || 0) < TAG_SAME) { ui.tag = was && was.id === id ? was : { id, at: now, name: t.name, say: tagSay(t), test: fresh, had: !fresh, when: t.last }; render(); return; }
    const x = ui.tag = { id, at: now, name: t.name, say: tagSay(t) }; let go = '';
    if (t.act === 'line') {
      const r = lineRead(t.v), had = r.parts.length > 0 && r.parts.every(p => p.had);
      if (had) { x.had = true; x.when = r.parts.map(p => (p.k === 'rem' ? (S.remind.done[p.d] || {})[p.id] : p.k === 'med' ? ((S.health.intake[p.d] || {})[p.id] || {})[p.t] : 0)).filter(Boolean).pop() || 0; }
      else if (lineOk(r)) { const y = lineDo(r.parts); x.ok = true; x.msg = y.msg; x.undo = y.undo; }
      else x.bad = (r.parts.find(p => p.ask || p.bad) || {}).n || 'Das hat die App nicht verstanden';
    } else if (t.act === 'care') {
      const d = E.today(), L = E.dueList(S, d).map(y => y.t); if (!L.length) x.had = true; else { L.forEach(y => careSet(y.id, d)); x.ok = true; x.say = 'Pflege abgehakt'; x.msg = listDe(L.map(y => y.name)); x.undo = () => L.forEach(y => careBack(y.id)); }
    } else {
      if (S.training.active) go = '#/training/session'; else if (mobLive()) go = '#/training/dehnen';
      else if (trRest(E.today())) x.bad = 'Heute lieber schonen'; else {
        const p = t.act === 'gym' ? S.training.plans.find(y => y.id === E.nextPlan(S)) : null;
        if (t.act === 'gym' && !(p && p.items.length)) x.bad = 'Noch kein Plan'; else { t.last = now; ui.tag = null; mb.only = t.act === 'stretch'; A[t.act === 'gym' ? 'session.start' : t.act === 'home' ? 'home.start' : 'mob.go']({ dataset: { plan: p ? p.id : '' } }); save(); return; } // mb.only: what may be seen without the fingerprint
      }
      if (go) { ui.tag = null; mb.only = !S.training.active; location.hash = go; return; }
    }
    if (!x.bad) t.last = now;
    save(); render();
  }
  function viewTag() {
    const x = ui.tag; if (!x || Date.now() - x.at > 6e5) { setTimeout(() => { if (route().top === 'tipp') location.hash = '#/heute'; }, 0); return '<div class="page"></div>'; }
    const top = (i, h, sub, cls) => `<div class="page stk"><span class="stk-ic${cls || ''}">${ic(i)}</span><h1 class="page-title">${esc(h)}</h1>${sub ? `<p class="page-sub">${esc(sub)}</p>` : ''}`;
    if (x.none) return `${top('tag', 'Neuer Aufkleber', 'Dieses Gerät kennt ihn noch nicht.')}<div class="stk-foot"><button class="btn big" data-a="tag.take" data-id="${esc(x.id)}">Belegen</button><a class="btn big quiet" href="#/heute">Zu Heute</a></div></div>`;
    const lim = limitedNow(), clock = ts => RM.show(fmtTime(ts)) + ' Uhr', home = '<a class="btn big quiet" href="#/heute">Zu Heute</a>';
    if (x.back) return `${top('undo', 'Zurückgenommen', x.name, ' off')}<div class="stk-foot">${home}</div></div>`;
    if (x.bad) return `${top('alert', x.bad, x.name, ' off')}<div class="stk-foot">${home}</div></div>`;
    if (x.test) return `${top('check', 'Der Aufkleber geht', x.name + ': ' + x.say)}<div class="stk-foot">${home}</div></div>`;
    if (x.had) return `${top('check', x.when ? 'Schon eingetragen' : 'Schon erledigt', [x.name, x.when && !lim ? clock(x.when) : ''].filter(Boolean).join(', '))}<div class="stk-foot">${home}</div></div>`;
    return `${top('check', lim ? x.say : x.msg, x.name + ', eingetragen um ' + clock(x.at))}<div class="stk-foot">${x.undo ? '<button class="btn big" data-a="tag.undo">Rückgängig</button>' : ''}${home}</div></div>`;
  }

  // ---------- The page in the settings ----------
  const tagState = () => tagList().length ? String(tagList().length) : '';
  // What fits without him having to think of it; those he has already are left out
  function tagIdeas() {
    const r = S.remind.list[0], L = [['Kaffeemaschine', 'line', 'Espresso'], r ? [/vitamin|kreatin|magnesium|omega/i.test(r.text) ? 'Vitamindose' : 'Küche', 'line', r.text] : null, ['Wäschekorb', 'line', 'Outfit in die Wäsche'], ['Sporttasche', 'gym', ''], ['Badspiegel', 'care', ''], ['Yogamatte', 'stretch', '']].filter(Boolean);
    return L.filter(x => !tagList().some(t => t.act === x[1] && (t.act !== 'line' || LN.N(t.v) === LN.N(x[2]))));
  }
  function tagPanel() {
    const L = tagList(), ideas = tagIdeas();
    return `${L.length ? `<ul class="day-list tag-list">${L.map(t => tdRow({ id: 'tag-' + t.id, lead: tdIcon('tag'), name: esc(t.name), sub: esc(tagSay(t) + (t.last ? ', zuletzt ' + E.fmtRel(E.iso(new Date(t.last))) + ' um ' + RM.show(fmtTime(t.last)) : '')), act: tdAct('tag.edit', 'Ändern', `data-id="${esc(t.id)}"`) })).join('')}</ul>` : '<p class="page-sub tag-intro">Halte das Handy an einen Aufkleber, schon ist es eingetragen. Dafür brauchst du leere NFC-Aufkleber, Typ NTAG213.</p>'}
      <button class="btn${L.length ? ' quiet' : ''}" data-a="tag.new">${ic('plus')}Neuer Aufkleber</button>
      ${ideas.length ? `<h2 class="mini-h">Ideen</h2><div class="line-try">${ideas.map(([n, a, v]) => `<button class="chip" data-a="tag.new" data-n="${esc(n)}" data-act="${a}" data-v="${esc(v)}">${esc(n)}</button>`).join('')}</div>` : ''}
      <p class="small muted page-foot">Auf dem Aufkleber steht nur eine zufällige Adresse. Was er tut, weiß allein dein Gerät, und dafür muss es entsperrt sein.</p>`;
  }
  // x: { id, name, act, v, old } while the window is open
  function tagDialog(x) {
    ui.tagEd = x; const write = nfcCan();
    openDialog(`${dlgHead(x.old ? x.name : 'Neuer Aufkleber')}<form class="form-grid" id="tag-form" onsubmit="return false">
      <label class="field full"><span>Wo klebt er?</span><input name="name" value="${esc(x.name)}" maxlength="40" placeholder="z. B. Kaffeemaschine" autocomplete="off" data-i="tag.name"${x.name ? '' : ' autofocus'}></label>
      <label class="field full"><span>Was soll er tun?</span><select name="act" data-c="tag.act">${TAG_ACT.map(([k, l]) => `<option value="${k}"${k === x.act ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      ${x.act === 'line' ? `<label class="field full"><span>Was soll er eintragen?</span><input name="v" value="${esc(x.v)}" maxlength="120" placeholder="z. B. Espresso" autocomplete="off" data-i="tag.v"></label><div class="full line-prev" id="tag-prev">${tagPrev(x.v)}</div>`
        : x.act === 'page' ? `<label class="field full"><span>Welche Seite?</span><select name="v" data-c="tag.page">${TAG_PAGE.map(([h, l]) => `<option value="${h}"${h === x.v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><p class="hint full">Eine Seite zeigt deine Daten, deshalb fragt die App vorher nach dem Fingerabdruck.</p>` : ''}</form>
      <div class="sheet-foot">${x.old ? `<button class="icon-btn left" data-a="tag.del" aria-label="Aufkleber löschen">${ic('trash')}</button>` : ''}${x.old || !write || x.found ? `<button class="btn${write && !x.found ? ' quiet' : ''}" data-a="tag.save">Speichern</button>` : '<button class="btn quiet" data-a="dlg.close">Abbrechen</button>'}${x.found ? '' : `<button class="btn${write ? '' : ' quiet'}" data-a="${write ? 'tag.write' : 'tag.copy'}">${write ? 'Beschreiben' : 'Adresse kopieren'}</button>`}</div>`);
  }
  // The same preview as in the line; what cannot run by itself says so
  function tagPrev(v) {
    if (!String(v || '').trim()) return ''; const r = lineRead(v);
    if (lineOk(r) || (r.parts.length && !r.parts.some(p => p.ask || p.bad))) return `<ul class="line-list">${r.parts.map((p, i) => linePart(Object.assign({}, p, { pick: null, s: p.k === 'food' ? p.s : '' }), i)).join('')}</ul>`;
    const h = r.parts.find(p => p.later); return h ? `<p class="small muted">${esc(h.later)}</p>` : '<p class="small muted">Das kann ein Aufkleber nicht eintragen. Schreib es wie im Feld auf Heute.</p>';
  }
  const tagFits = x => { if (x.act !== 'line') return true; if (!String(x.v || '').trim()) return false; const r = lineRead(x.v); return r.parts.length > 0 && r.parts.every(p => p.k === 'hint' || (!p.ask && !p.bad)); };
  // → the sticker as it stands in S.tags, or null when something is missing
  function tagKeep() {
    const x = ui.tagEd; if (!x) return null; if (!x.name.trim()) { toast('Trag ein, wo er klebt.'); return null; } if (!tagFits(x)) { toast('Trag ein, was er eintragen soll.'); return null; }
    let t = tagBy(x.id); if (!t) { t = { id: x.id }; (S.tags = tagList()).push(t); } Object.assign(t, { name: capF(x.name.trim()), act: x.act, v: x.act === 'line' ? x.v.trim() : x.act === 'page' ? x.v || '#/heute' : '' }); x.old = true; save(); return t;
  }
  const NFC_ERR = { NotAllowedError: 'Chrome darf hier kein NFC benutzen. Erlaube es in den Website-Einstellungen und versuch es noch einmal.', NotSupportedError: 'Dieses Gerät kann keine Aufkleber beschreiben.', NotReadableError: 'NFC ist am Handy ausgeschaltet. Schalte es in den Einstellungen des Handys ein.' };
  const nfc = { ctl: null };
  const nfcStop = () => { if (nfc.ctl) { nfc.ctl.abort(); nfc.ctl = null; } };
  function tagHold(t, msg, done) {
    openDialog(`${dlgHead(t.name)}<div class="stk-hold"><span class="stk-ic${done ? '' : msg ? ' off' : ' wait'}">${ic(done ? 'check' : msg ? 'alert' : 'tag')}</span><p role="status">${esc(done ? 'Fertig. Probier ihn gleich aus.' : msg || 'Halte den Aufkleber an die Rückseite deines Handys.')}</p></div>
      <div class="sheet-foot">${done ? '<button class="btn" data-a="dlg.close">Fertig</button>' : msg ? `<button class="btn quiet" data-a="tag.copy">Adresse kopieren</button><button class="btn" data-a="tag.write">Noch einmal</button>` : '<button class="btn quiet" data-a="dlg.close">Abbrechen</button>'}</div>`);
  }
  async function tagWrite(t) {
    nfcStop(); const ctl = nfc.ctl = new AbortController(), R = new NDEFReader(); tagHold(t); render();
    try { await R.write({ records: [{ recordType: 'url', data: tagUrl(t) }] }, { signal: ctl.signal, overwrite: true }); }
    catch (e) { if (nfc.ctl !== ctl || e.name === 'AbortError') return; nfc.ctl = null; tagHold(t, NFC_ERR[e.name] || 'Der Aufkleber hat nicht geantwortet. Halte ihn ruhig an die Rückseite und versuch es noch einmal.'); return; }
    if (nfc.ctl !== ctl) return;
    t.wrote = Date.now(); save(); tagHold(t, '', true); render(); // still held on it would run at once: the next eight seconds it only says that it works
    try { await R.scan({ signal: ctl.signal }); setTimeout(() => { if (nfc.ctl === ctl) nfcStop(); }, 3000); } catch (e) { nfc.ctl = null; }
  }
  Object.assign(A, {
    'tag.new': el => { const d = el.dataset; tagDialog({ id: tagNew(), name: d.n || '', act: d.act || 'line', v: d.v || '' }); },
    'tag.take': el => tagDialog({ id: el.dataset.id, name: '', act: 'line', v: '', found: true }),
    'tag.edit': el => { const t = tagBy(el.dataset.id); if (t) tagDialog({ id: t.id, name: t.name, act: t.act, v: t.v || '', old: true }); },
    'tag.save': () => { const x = ui.tagEd, t = tagKeep(); if (!t) return; closeDialog(); if (x.found) { ui.tag = null; location.hash = '#/einstellungen/aufkleber'; } render(); toast(t.name + ' gespeichert'); },
    'tag.write': () => { const t = tagKeep(); if (t) tagWrite(t); },
    'tag.copy': async () => { const t = tagKeep(); if (!t) return; try { await navigator.clipboard.writeText(tagUrl(t)); closeDialog(); render(); toast('Adresse kopiert. Eine App wie NFC Tools schreibt sie auf den Aufkleber.', null, { ms: 7000 }); } catch (e) { closeDialog(); render(); toast(tagUrl(t), null, { ms: 20000 }); } },
    'tag.del': () => { const x = ui.tagEd, L = tagList(), i = L.findIndex(t => t.id === x.id); if (i < 0) return; const [t] = L.splice(i, 1); save(); closeDialog(); render(); toast(t.name + ' gelöscht', () => { tagList().splice(i, 0, t); }); },
    'tag.undo': () => { const x = ui.tag; if (!x || !x.undo) return; x.undo(); const t = tagBy(x.id); if (t) delete t.last; x.undo = null; x.back = true; save(); render(); }
  });
  Object.assign(C, { 'tag.act': el => { const x = ui.tagEd; x.act = el.value; if (x.act === 'page' && !/^#/.test(x.v)) x.v = '#/heute'; if (x.act === 'line' && /^#/.test(x.v)) x.v = ''; tagDialog(x); const f = $('#tag-form [name=v]'); if (f) f.focus(); }, 'tag.page': el => { ui.tagEd.v = el.value; } });
  Object.assign(I, { 'tag.name': el => { ui.tagEd.name = el.value; }, 'tag.v': el => { ui.tagEd.v = el.value; $('#tag-prev').innerHTML = tagPrev(el.value); } });
