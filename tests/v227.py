"""Version 2.27: fotografierter Kleiderschrank unter Outfit, mit erfundenen Daten (tests/closet_fixture.js).
1. Einlesen: fehlerhafte Datei ändert nichts, Vorschau, fehlendes Foto blockiert nicht, Abbruch beim Speichern ändert nichts.
2. Merkliste, Bewertung, Entscheidung überstehen Neustart und zweiten Import ohne Dubletten; Zurücknehmen.
3. Wechselpaar, Filter mit leerem Ergebnis, Notiz, Look und Teil hin und zurück, Tagesvorschläge umstellen und zurück.
4. Fotoreihe mit Lücke, Cap mit zwei Fotos, Kauf bestätigen, neue Looks, Tabelle „Nachträge“, Originalfotos.
5. Export und Backup lassen sich auf einem leeren Gerät wieder einlesen. 360 px hell und dunkel ohne Überlauf."""
import asyncio, hashlib, io, json, pathlib, re, subprocess, sys, zipfile
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from run import async_playwright, setup, URL
from v226 import OVER, real_errors
TMP = pathlib.Path('/tmp/v227'); TMP.mkdir(exist_ok=True)
PIX = (HERE / 'fixtures' / 'foto.jpg').read_bytes()
W = 360


def make(name, change=None, skip=(), tag=b''):
    p = json.loads(subprocess.run(['node', str(HERE / 'closet_fixture.js')], capture_output=True, check=True).stdout)
    if change: change(p)
    out = TMP / name
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for m in p['medien']:
            data = PIX + m['id'].encode() + tag
            m['sha256'] = hashlib.sha256(data).hexdigest(); m['original']['sha256'] = hashlib.sha256(PIX + b'orig' + m['id'].encode()).hexdigest()
            if m['id'] not in skip: z.writestr('Kleiderschrank/' + m['path'], data)
        for k, v in p.items(): z.writestr(f'Kleiderschrank/daten/{k}.json', json.dumps(v, ensure_ascii=False))
    return str(out)


async def fits(pg, what):
    if pg.viewport_size['width'] > W: return
    await pg.wait_for_timeout(120)
    o = await pg.evaluate(OVER, W)
    assert o['sw'] <= W + 1 and not o['bad'] and not o['tight'], (what, o)
    d = await pg.evaluate("(() => { const d = document.querySelector('#dlg'), i = d.open && d.firstChild; return i ? i.scrollWidth - i.clientWidth : 0; })()")
    assert d <= 1, (what, 'Dialog', d)


ST = 'window.HaltungDebug.state.closet'
KEYS = "window.HaltungDebug.closet.keys"
go = lambda pg, h: pg.evaluate(f"location.hash = '#/{h}'")


async def read(pg, path):
    await pg.wait_for_selector('.shell'); await pg.set_input_files('#ks-pick', path)


async def imp(pg, path):
    await read(pg, path); await pg.wait_for_selector('#ks-prev'); await fits(pg, 'Vorschau'); txt = await pg.inner_text('#dlg')
    await pg.click('[data-a="ks.apply"]'); await pg.wait_for_selector('[data-a="ks.go"]'); return txt


async def looks(pg, q=None, mode=None):
    """Seite Looks (seit 2.39): alle Anlässe, eine Sammlung über die Filter, die Suche hinter der Lupe; zurück kommen die gezeigten Looks"""
    await go(pg, 'outfit/looks'); await pg.wait_for_selector('[data-a="lk.mode"]')
    if mode:
        if await pg.locator('.lk-state [data-a="lk.reset"]').count(): await pg.click('.lk-state [data-a="lk.reset"]')
        await pg.click('[data-a="lk.mode"][data-v=""]')
        if not await pg.locator('.ks-filters').count(): await pg.click('[data-a="lk.fo"]')
        await pg.select_option('[data-c="lk.f"][data-k="mode"]', mode)
    if q is not None:
        if not await pg.locator('[data-i="lk.q"]').count(): await pg.click('[data-a="ward.find"]')
        await pg.fill('[data-i="lk.q"]', q); await pg.wait_for_timeout(350)
    return await pg.eval_on_selector_all('.lk[data-look]', 'e => e.map(x => x.dataset.look)')


zahl = lambda pg: pg.evaluate("+((document.querySelector('#view .lk-grid:has([data-look])') || { dataset: { n: 0 } }).dataset.n)")  # wie viele Looks es insgesamt sind
auf = lambda pg: pg.evaluate("document.querySelectorAll('#dlg details').forEach(d => { d.open = true; })")  # alle Zeilen im Dialog
piece = lambda pg, no: pg.locator(f'.wcard[data-id="ks-{no}"]').first.click()


async def close(pg):
    if await pg.evaluate("document.querySelector('#dlg').open"): await pg.keyboard.press('Escape')


async def main_part(p, dark):
    b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True, dark=dark)
    pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e)))
    ok = make('paket.zip', skip=('03C',))
    await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_selector('[data-a="ks.pick"]'); await fits(pg, 'Einstieg')
    # 1. Fehler
    before = await pg.evaluate('JSON.stringify(window.HaltungDebug.state.wardrobe)')
    def bad(x): x['outfits'][0]['slots']['top']['itemId'] = '99'
    await read(pg, make('kaputt.zip', bad)); await pg.wait_for_selector('.ks-err'); assert 'unbekanntes Teil 99' in await pg.inner_text('.ks-err'); assert not await pg.locator('[data-a="ks.apply"]').count(); await close(pg)
    (TMP / 'text.zip').write_text('hallo'); await read(pg, str(TMP / 'text.zip')); await pg.wait_for_selector('text=Das ist keine ZIP-Datei'); await close(pg)
    await pg.evaluate("(() => { const o = IDBObjectStore.prototype.put; window.__put = o; let n = 0; IDBObjectStore.prototype.put = function (...a) { if (++n > 9) { this.transaction.abort(); throw new DOMException('voll', 'QuotaExceededError'); } return o.apply(this, a); }; })()")
    await read(pg, ok); await pg.wait_for_selector('#ks-prev'); assert '1 Foto fehlt' in await pg.inner_text('#dlg'); await pg.click('[data-a="ks.apply"]'); await pg.wait_for_selector('text=Speichern fehlgeschlagen')
    await pg.evaluate('void (IDBObjectStore.prototype.put = window.__put)'); await close(pg)
    assert await pg.evaluate(f'{KEYS}.size') == 0 and await pg.evaluate(f'{ST}.imp') is None and before == await pg.evaluate('JSON.stringify(window.HaltungDebug.state.wardrobe)')
    t = await imp(pg, ok); assert '12, davon 10 mit deiner Bewertung' in t, t
    await pg.click('[data-a="ks.go"]'); await pg.wait_for_selector('.lk[data-look]'); await fits(pg, 'Looks'); await pg.click('[data-a="lk.mode"][data-v=""]')
    assert await looks(pg) == ['O003', 'O004', 'O001', 'O002'] and await zahl(pg) == 6, 'an einem kühlen Tag Kühles zuerst, dann der Rang'
    await pg.wait_for_function("[...document.querySelectorAll('.lk img[data-ks]')].some(i => i.naturalWidth > 0)")
    await pg.click('[data-a="lk.fo"]'); await fits(pg, 'Filter')
    if dark:
        await pg.screenshot(path=str(TMP / 'looks-dunkel.png'))
        for h in ('outfit/schrank', 'outfit/einkauf', 'outfit'): await go(pg, h); await fits(pg, h + ' dunkel')
        assert not real_errors(errs), errs; await b.close(); return
    # 2. Eigene Angaben
    await pg.click('[data-a="lk.open"][data-id="O002"]'); await pg.click('#dlg [data-a="lk.fav"]'); await close(pg); assert await pg.locator('[data-look="O002"] .lk-mark').count() == 1
    await looks(pg, '4', 'core'); assert await zahl(pg) == 2
    assert await looks(pg, '04') == ['O002', 'O005'] and await looks(pg, 'zzz') == []; await pg.click('[data-a="ward.find"]'); assert await zahl(pg) == 5
    await pg.click('[data-a="lk.open"][data-id="O003"]'); await fits(pg, 'Look'); assert 'Wirkung' not in await pg.inner_text('#dlg'); await auf(pg); await fits(pg, 'Look offen'); d = await pg.inner_text('#dlg')
    assert all(x in d for x in ('Wirkung', 'Kragen und Ärmel', 'Saum und Lagen', 'Gürtel', 'Cap', 'Weiße Sneaker', 'Kaufidee')) and '→' not in d, d
    await pg.fill('[data-c="lk.note"]', 'Gut im Büro'); await pg.click('[data-a="ks.item"][data-id="05"]'); await pg.wait_for_selector('.ks-photos'); await fits(pg, 'Teil'); await auf(pg); await fits(pg, 'Teil offen')
    await pg.select_option('[data-c="ks.rate"][data-k="enjoyment"]', 'Gern'); await pg.wait_for_timeout(100); await pg.click('#dlg [data-a="lk.open"]'); await pg.wait_for_selector('[data-c="lk.note"]', state='attached')
    assert await pg.input_value('[data-c="lk.note"]') == 'Gut im Büro'; await close(pg)
    await pg.click('[data-c="lk.f"][data-k="best"]'); assert await zahl(pg) == 3 and 'nur Bestnoten' in await pg.inner_text('.lk-state'), 'Bestnoten nach Änderung'; await pg.click('.lk-state [data-a="lk.reset"]')
    await go(pg, 'outfit/schrank'); await pg.wait_for_selector('.wcard'); await fits(pg, 'Kleiderschrank')
    await piece(pg, '09'); assert await pg.locator('.ks-test').count() == 2 and '<b>an den Ärmeln</b>' in await pg.input_value('[data-c="ks.rate"][data-k="comment"]'); await fits(pg, 'Anprobe'); await close(pg)
    await piece(pg, '03'); await pg.click('#dlg [data-k="dec"] summary'); await pg.click('[data-a="ks.dec"][data-v="abgegeben"]'); assert await pg.evaluate("document.querySelector('#dlg [data-k=\"dec\"]').open"), 'die Zeile bleibt offen'; await pg.wait_for_timeout(100); await close(pg)
    await looks(pg, '', 'core'); assert '04' in await pg.text_content('[data-look="O002"] .lk-pics')
    # Neustart und zweiter Import mit geändertem Paket
    await pg.reload(); await pg.wait_for_selector('.lk[data-look]')
    n0 = await pg.evaluate(f'[{KEYS}.size, window.HaltungDebug.state.wardrobe.items.length]')
    def ch(x): x['teile'][4]['rating']['enjoyment'] = 'Ungern'; x['teile'][0]['brand'] = 'Neuwerk'
    t = await imp(pg, make('paket2.zip', ch, skip=('03C',), tag=b'2')); assert '2 geändert' in t and 'Deine Werte bleiben' in t, t; await close(pg)
    s = await pg.evaluate(f'({{ fav: {ST}.fav, dec: {ST}.dec, r: window.HaltungDebug.closet.V.items.get("05").rating.enjoyment, b: window.HaltungDebug.closet.V.items.get("01").brand, n: window.HaltungDebug.state.wardrobe.items.length, k: [...{KEYS}].filter(k => !k.startsWith("kv:")).length }})')
    assert 'O002' in s['fav'] and s['dec']['03']['v'] == 'abgegeben' and s['r'] == 'Gern' and s['b'] == 'Neuwerk' and [s['k'], s['n']] == n0, (s, n0)
    await go(pg, 'outfit/schrank'); await pg.wait_for_selector('[data-a="ks.data"]'); await pg.click('[data-a="ks.data"]'); await fits(pg, 'Import und Export'); await pg.click('[data-a="ks.undo"]'); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_selector('text=Import zurückgenommen')
    assert await pg.evaluate(f'window.HaltungDebug.closet.V.items.get("01").brand') == 'Musterwerk' and await pg.evaluate(f'[...{KEYS}].filter(k => k.startsWith("kv:")).length') == 0 and 'O002' in await pg.evaluate(f'{ST}.fav')
    # 3. Tagesvorschläge umstellen und zurück
    st = "JSON.stringify(window.HaltungDebug.state.wardrobe.items.filter(i => !i.ks).map(i => [i.id, i.status, i.rested]))"; o0 = await pg.evaluate(st)
    await go(pg, 'outfit'); await pg.click('.row-note [data-a="ks.use"]'); await pg.wait_for_timeout(200); await fits(pg, 'Vorschläge')
    ids = await pg.evaluate("(() => { const D = window.HaltungDebug, d = D.E.today(); const r = D.E.suggest(D.state, D.E.context(D.state, d, 'smart', null)); return r.fav.tops.concat(r.fav.bottom).map(i => i.id); })()"); assert all(i.startswith('ks-') for i in ids), ids
    assert await pg.get_attribute('[data-a="o.view"][data-v="fotos"]', 'aria-pressed') == 'true' and await pg.locator('.pb-cell').count() >= 2; await pg.evaluate('window.scrollTo(0, 0)'); await pg.wait_for_function("[...document.querySelectorAll('.pb img[data-ks]')].some(i => i.naturalWidth > 0)")
    await pg.click('[data-a="o.view"][data-v="figur"]'); await pg.wait_for_selector('.fig-stage'); await pg.click('[data-a="o.view"][data-v="fotos"]')
    alt = await pg.inner_text('.pb-cell:last-child .pb-cap'); await pg.click('.pb-cell:last-child .pb-cap'); await pg.wait_for_selector('.sheet-title:has-text("Statt")'); await close(pg)
    await pg.click('.pb-cell:last-child .pb-swap'); await pg.wait_for_timeout(150); assert await pg.inner_text('.pb-cell:last-child .pb-cap') != alt; await fits(pg, 'Fotos nach Tausch')
    await pg.click('.seg [data-a="o.view"][data-v="teile"]'); await pg.wait_for_function("[...document.querySelectorAll('.board img[data-ks]')].some(i => i.naturalWidth > 0)")
    await looks(pg, 'O001', 'core'); await pg.click('[data-a="lk.open"][data-id="O001"]'); await pg.click('[data-a="lk.wear"]'); await pg.wait_for_selector('.day-done:has-text("Outfit getragen")')
    await go(pg, 'outfit/schrank'); await pg.click('[data-a="ks.data"]'); await pg.click('#dlg [data-a="ks.use"][data-v="0"]'); await pg.wait_for_timeout(100); assert await pg.evaluate(st) == o0
    alt = await pg.eval_on_selector_all('[data-fold="w-old"] .wcard', 'L => L.map(e => e.dataset.id)'); assert len(alt) == await pg.evaluate("window.HaltungDebug.state.wardrobe.items.filter(i => !i.ks && i.status === 'aktiv').length") and not [x for x in alt if x.startswith('ks-')]; await fits(pg, 'Bisherige Liste')
    # 4. Fotoreihe: fünf Fotos, beim ersten Teil fehlt das Etikett
    fs = [{'name': f'IMG_{i}.jpg', 'mimeType': 'image/jpeg', 'buffer': PIX} for i in (1, 2, 10, 11, 12)]
    await pg.click('[data-a="ks.series"]'); await pg.set_input_files('[data-c="ser.files"]', fs); await pg.wait_for_selector('.ks-group'); await fits(pg, 'Fotoreihe')
    await pg.click('[data-a="ser.gap"][data-k="s:2"]'); alt = await pg.eval_on_selector_all('.ks-group', 'g => g.map(x => [...x.querySelectorAll("img")].map(i => i.alt))'); assert alt == [['IMG_1.jpg', 'IMG_2.jpg'], ['IMG_10.jpg', 'IMG_11.jpg', 'IMG_12.jpg']], alt
    await pg.click('[data-a="ser.rot"][data-k="s:0"]'); await pg.fill('[data-g="s0"][data-k="type"]', 'Pullover'); await pg.fill('[data-g="s1"][data-k="type"]', 'Hemd'); await pg.keyboard.press('Tab'); await pg.click('[data-a="ser.save"]'); await pg.wait_for_selector('.toast:has-text("2 neue Teile")')
    ks = await pg.evaluate(f'[...{KEYS}].filter(k => k.startsWith("ku:")).sort()'); assert ks == ['ku:13A', 'ku:13B', 'ku:14A', 'ku:14B', 'ku:14C'], ks
    # Cap mit zwei Fotos, nachgereichtes Foto für ein gemeldetes Teil
    await pg.click('[data-a="ks.new"]'); await fits(pg, 'Formular'); await pg.fill('[name="type"]', 'Cap'); await pg.select_option('[name="kind"]', 'cap'); await pg.fill('[name="color"]', 'Navy')
    for k in 'AB': await pg.set_input_files(f'[data-c="ks.photo"][data-k="{k}"]', fs[0]); await pg.wait_for_selector(f'#ks-up-{k} img')
    await pg.click('[data-a="ks.save"]'); await pg.wait_for_selector('.ks-photos.two'); await close(pg)
    await pg.click('[data-a="ks.series"]'); await pg.set_input_files('[data-c="ser.files"]', [{'name': '11A.jpg', 'mimeType': 'image/jpeg', 'buffer': PIX}]); await pg.wait_for_selector('.ks-group'); await pg.click('[data-a="ser.save"]'); await pg.wait_for_selector('.toast:has-text("0 neue Teile, 1 Foto")')
    assert await pg.evaluate(f'{ST}.items.map(i => i.id)') == ['13', '14', '15']
    # Kauf
    await looks(pg, '', 'purchase'); assert 'Kaufidee' in await pg.inner_text('[data-look="N001"]')
    await go(pg, 'outfit/einkauf'); await pg.wait_for_selector('[data-val="H1"]'); await fits(pg, 'Einkauf'); assert 'Über deiner Preisgrenze' in await pg.inner_text('[data-prod="S1"]') and 'am 1.12.' in await pg.inner_text('[data-prod="S1"]')
    assert await pg.get_attribute('[data-prod="H1"] a', 'rel') == 'noopener noreferrer'
    await pg.click('[data-a="buy.open"][data-id="H1"]'); await pg.click('[data-a="buy.new"]'); await pg.click('[data-a="ks.save"]'); await pg.wait_for_selector('.toast:has-text("Nr. 16 angelegt")'); await close(pg)
    await looks(pg, '', 'purchase'); assert 'Kaufidee' not in await pg.inner_text('[data-look="N001"]')
    # Neue Looks
    await go(pg, 'outfit/schrank'); await piece(pg, '16'); await pg.click('#dlg [data-a="ks.propose"]'); await pg.wait_for_selector('.lk[data-look^="V"]'); await fits(pg, 'Neue Vorschläge'); assert not await pg.evaluate(f"{ST}.gen.some(g => g.group !== 'generated' || !g.sig || !g.at)")
    # Tabelle
    import openpyxl
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Nachträge'
    for r in ([], [None, 'Nr.', 'Kleidungsstück', 'Farbe', 'Marke', 'Größe', 'Passform', 'Qualität', 'Trage ich gern?', 'Eigene Notizen'], [None, '05', 'Strickpullover', 'Marineblau', None, None, None, None, 'Geht so'], [None, '20', 'Gürtel', 'Schwarz'], [None, '21'], [None, '22']): ws.append(r)
    wb.save(TMP / 'n.xlsx'); await read(pg, str(TMP / 'n.xlsx')); await pg.wait_for_selector('.ks-diff'); await fits(pg, 'Nachträge'); assert await pg.locator('.ks-diff').count() == 2 and 'In der App geändert' in await pg.inner_text('#dlg'); await pg.click('[data-a="ks.table"]')
    assert await pg.evaluate('[window.HaltungDebug.closet.V.items.get("05").rating.enjoyment, window.HaltungDebug.closet.V.items.has("20"), window.HaltungDebug.closet.V.items.has("21")]') == ['Gern', True, False]
    # Originalfotos: nur mit passender Prüfsumme
    with zipfile.ZipFile(TMP / 'Original_01.zip', 'w') as z: z.writestr('IMG_01A.jpg', PIX + b'orig01A'); z.writestr('IMG_02A.jpg', PIX + b'falsch')
    await read(pg, str(TMP / 'Original_01.zip')); await pg.wait_for_selector('text=1 Foto aus'); await close(pg); assert await pg.evaluate(f'[...{KEYS}].filter(k => k.startsWith("kh:"))') == ['kh:01A']
    # CSV
    await looks(pg, '', 'core')
    async with pg.expect_download() as dl: await pg.click('[data-a="lk.csv"]')
    t = pathlib.Path(await (await dl.value).path()).read_text('utf-8-sig'); assert len(t.splitlines()) == 6 and 'Saum und Lagen' in t, t[:300]
    # 5. Export und Backup auf leerem Gerät
    await go(pg, 'outfit/schrank'); await pg.click('[data-a="ks.data"]')
    async with pg.expect_download() as dl: await pg.click('[data-a="ks.export"]')
    ex = TMP / 'export.zip'; await (await dl.value).save_as(ex); await close(pg)
    await go(pg, 'einstellungen/daten')
    async with pg.expect_download() as dl: await pg.click('[data-a="backup.export"]')
    bk = TMP / 'backup.json'; await (await dl.value).save_as(bk); assert not [k for k in json.loads(bk.read_text())['photos'] if re.match('k[hv]:', k)]
    PIC = f'JSON.stringify([{ST}.fav, {ST}.fb, {ST}.dec, {ST}.edits, {ST}.buy, {ST}.items, {ST}.gen.length, [...{KEYS}].filter(k => /^k[su]:/.test(k)).sort()])'; want = await pg.evaluate(PIC)
    assert not real_errors(errs), errs; await b.close()
    for how in ('export', 'backup'):
        b, ctx, pg, errs = await setup(p, w=W, h=800, mobile=True); await pg.goto(URL + '#/outfit/schrank'); await pg.wait_for_selector('[data-a="ks.pick"]')
        if how == 'export':
            t = await imp(pg, str(ex)); assert '1 gemerkte Looks, 5 eigene Teile' in t, t
        else:
            await go(pg, 'einstellungen/daten'); await pg.wait_for_timeout(600); await pg.set_input_files('[data-c="backup.import"]', str(bk)); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_selector('text=Backup geladen')
        got = await pg.evaluate(PIC); assert got == want, (how, got, want)
        if how == 'backup':
            await looks(pg, '', 'core'); await pg.wait_for_function("[...document.querySelectorAll('.lk img[data-ks]')].some(i => i.naturalWidth > 0)")
        assert not real_errors(errs), errs; await b.close()


async def main():
    async with async_playwright() as p:
        await main_part(p, False); await main_part(p, True)
        b, ctx, pg, errs = await setup(p, w=1366, h=850); await pg.goto(URL + '#/outfit/looks');
        await read(pg, str(TMP / 'paket.zip')); await pg.wait_for_selector('#ks-prev'); await pg.click('[data-a="ks.apply"]'); await pg.click('[data-a="ks.go"]'); await pg.wait_for_selector('.lk[data-look]'); await pg.click('[data-a="lk.mode"][data-v=""]')
        await pg.focus('[data-a="lk.open"][data-id="O001"]'); await pg.keyboard.press('Enter'); assert await pg.evaluate("document.querySelector('#dlg').open"); await pg.keyboard.press('Escape')
        assert not await pg.evaluate("[...document.querySelectorAll('#view img, #view button')].filter(e => !(e.alt || e.getAttribute('aria-label') || e.textContent.trim())).length")
        # Nummernkonflikt: das Paket bringt später selbst eine Nr. 13 mit; das eigene Teil zieht samt Foto um, Zurücknehmen stellt alles her
        await go(pg, 'outfit/schrank'); await pg.click('[data-a="ks.new"]'); await pg.fill('[name="type"]', 'Schal'); await pg.set_input_files('[data-c="ks.photo"][data-k="A"]', {'name': 'a.jpg', 'mimeType': 'image/jpeg', 'buffer': PIX}); await pg.wait_for_selector('#ks-up-A img'); await pg.click('[data-a="ks.save"]'); await pg.wait_for_selector('.toast:has-text("Nr. 13")'); await auf(pg); await pg.click('[data-a="ks.dec"][data-v="behalten"]'); await close(pg)
        def plus(x): x['teile'].append(dict(x['teile'][0], id='13', type='Weste', mediaIds=[]))
        t = await imp(pg, make('paket3.zip', plus)); assert 'nächste freie Nummer' in t, t; await close(pg)
        Q = f"(() => {{ const V = window.HaltungDebug.closet.V; return [V.items.get('13').type, (V.items.get('14') || {{}}).type, [...{KEYS}].filter(k => k.startsWith('ku:')), Object.keys({ST}.dec)]; }})()"
        assert await pg.evaluate(Q) == ['Weste', 'Schal', ['ku:14A'], ['14']], await pg.evaluate(Q)
        await pg.click('[data-a="ks.data"]'); await pg.click('[data-a="ks.undo"]'); await pg.click('[data-a="confirm.ok"]'); await pg.wait_for_selector('text=Import zurückgenommen'); assert await pg.evaluate(Q) == ['Schal', None, ['ku:13A'], ['13']], await pg.evaluate(Q)
        await pg.goto(URL + '#/einstellungen'); assert 'Zuletzt neu: ' in await pg.inner_text('#view')
        assert not real_errors(errs), errs; await b.close()
    print('v227 in Ordnung, errors []')

if __name__ == '__main__': asyncio.run(main())
