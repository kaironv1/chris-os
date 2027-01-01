"""Version 2.39. Schrank, Looks und Analyse kürzer und ruhiger (K89 Etappe 3), bei 360 und 390 px, hell und dunkel, und am PC, mit erfundenen
Daten (tests/closet_fixture.js, hier der volle Schrank mit 80 Teilen und 1.000 Looks). Die Teile hängen in sieben Fächern, je eine Zeile mit
Bildern, die aufgeht; darunter nur, was es gibt. Looks zeigen vier Bilder, zuerst, was zum Tag passt. Die Analyse hat Farben, Wünsche und
selten Getragenes. Jede Seite höchstens zwei Bildschirme hoch, auch mit vollem Schrank; nichts ist verloren, und Blättern ändert keinen
Eintrag. Ohne Konsolenfehler."""
import asyncio, hashlib, json, pathlib, subprocess, sys, zipfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, URL
from dichte import COUNT
from v227 import auf, close, looks, piece, read, zahl
from v229 import webp
from v235 import D, TAG, at, change, fits, fresh, go, iso, st, tap
import datetime

HERE, SHOTS = pathlib.Path(__file__).resolve().parent, pathlib.Path('/tmp/v239')
PIX = (HERE / 'fixtures' / 'foto.jpg').read_bytes()
FACH = ['Shirts', 'Hemden', 'Pullover', 'Jacken', 'Hosen', 'Schuhe', 'Accessoires']
CATS = {'Shirts': ['T-Shirt', 'Kragenshirt'], 'Hemden': ['Hemd', 'Business-Hemd'], 'Pullover': ['Pullover', 'Cardigan'], 'Jacken': ['Overshirt', 'Sakko', 'Jacke', 'Mantel', 'Winterjacke'],
        'Hosen': ['Jeans', 'Stoffhose'], 'Schuhe': ['Sneaker', 'Loafer', 'Business-Schuhe', 'Stiefel'], 'Accessoires': ['Kappe', 'Mütze', 'Schal', 'Gürtel', 'Uhr']}
RUHE = "S.meta.dismissed = Object.assign(S.meta.dismissed || {}, { welcome: true, careStart: true }); E.initGrooming(S, t); delete S.settings.areas;"  # Bereiche wie ausgeliefert, also ohne Inspiration und Einkauf
WERK = next(TAG + datetime.timedelta(days=k) for k in range(7) if (TAG + datetime.timedelta(days=k)).weekday() == 1)  # nächster Dienstag, im Test ein Bürotag
um = lambda d, h: datetime.datetime.combine(d, datetime.time(h))
falten = lambda pg, s='#view': pg.eval_on_selector_all(f'{s} [data-fold]', "L => L.map(e => [e.querySelector('.fold-title').textContent, (e.querySelector('.fold-n, .fold-state') || {}).textContent || ''])")
karten = lambda pg, k: pg.eval_on_selector_all(f'[data-fold="{k}"] .wcard', 'L => L.map(e => e.dataset.id)')
hoch = lambda pg: pg.evaluate('document.documentElement.scrollHeight / innerHeight')


def gross(name='gross.zip'):
    p = json.loads(subprocess.run(['node', str(HERE / 'closet_fixture.js'), 'gross'], capture_output=True, check=True).stdout); out = SHOTS / name
    with zipfile.ZipFile(out, 'w') as z:
        for m in p['medien']: data = PIX + m['id'].encode(); m['sha256'] = hashlib.sha256(data).hexdigest(); z.writestr('Kleiderschrank/' + m['path'], data)
        for k, v in p.items(): z.writestr(f'Kleiderschrank/daten/{k}.json', json.dumps(v, ensure_ascii=False))
    return str(out), p


async def voll(pg, use=True):
    path, p = gross(); await read(pg, path); await pg.wait_for_selector('#ks-prev', timeout=60000); await pg.click('[data-a="ks.apply"]'); await pg.wait_for_selector('[data-a="ks.go"]', timeout=60000)
    if use: await pg.click('#dlg [data-a="ks.use"]')
    else: await close(pg)
    await pg.wait_for_timeout(200); return p


async def faecher(p, dark):
    """Ohne fotografierten Schrank: sieben Fächer mit den Teilen der Liste, darunter Klären, Wünsche, Einlesen; Lupe und Plus oben."""
    b, pg, errs = await fresh(p, at(10), dark, prep=RUHE); tag = '-dunkel' if dark else ''; await go(pg, '#/outfit/schrank')
    items = await st(pg, '.wardrobe.items'); da = [i for i in items if i['status'] == 'aktiv']; Z = await falten(pg)
    assert [z[0] for z in Z[:7]] == FACH and [int(z[1]) for z in Z[:7]] == [sum(i['cat'] in CATS[f] for i in da) for f in FACH], Z
    assert await pg.locator('#view .chip, #view .search, #view .wcard, #view .btn:not(.quiet)').count() == 0 and await pg.locator('.shelf-pics').count() == 7 and await pg.locator('.shelf-pics >> nth=0 >> .shelf-pic').count() == 3
    assert await hoch(pg) <= 2, 'höchstens zwei Bildschirme'; await fits(pg, 'Schrank'); await pg.screenshot(path=str(SHOTS / f'schrank{tag}.png'))
    # Ein Fach geht auf: alle seine Teile mit Bild und Name, ab 16 erst zwölf; antippen zeigt Angaben, von dort geht es zum Ändern
    await tap(pg, '[data-a="fold"][data-k="sh-shirts"]'); want = {i['id'] for i in da if i['cat'] in CATS['Shirts']}; got = await karten(pg, 'sh-shirts'); assert len(got) == (12 if len(want) > 15 else len(want)) and set(got) <= want and await pg.locator('.shelf-pics').nth(0).is_hidden()
    if len(want) > 15: await tap(pg, '[data-k="sh-shirts-all"]'); assert set(await karten(pg, 'sh-shirts')) == want
    await fits(pg, 'Fach offen'); await pg.click('[data-fold="sh-shirts"] .wcard >> nth=0'); await pg.wait_for_selector('.piece-dl'); await pg.click('#dlg [data-a="item.edit"]'); await pg.wait_for_selector('#item-form'); await close(pg); await tap(pg, '[data-a="fold"][data-k="sh-shirts"]')
    # Zu klären: genau die Teile im Schrank mit fehlenden Angaben, ein Tipp öffnet das Formular
    offen = {i['id'] for i in da if i.get('incomplete')}; assert dict(Z)['Zu klären'] == str(len(offen)); await tap(pg, '[data-a="fold"][data-k="w-todo"]'); assert set(await karten(pg, 'w-todo')) == offen; await pg.click('[data-fold="w-todo"] .wcard >> nth=0'); await pg.wait_for_selector('#item-form'); await close(pg); await tap(pg, '[data-a="fold"][data-k="w-todo"]')
    await tap(pg, '[data-a="fold"][data-k="w-wish"]'); assert set(await karten(pg, 'w-wish')) == {i['id'] for i in items if i['status'] == 'wunsch'}; await fits(pg, 'Wünsche'); await tap(pg, '[data-a="fold"][data-k="w-wish"]')
    await tap(pg, '[data-a="fold"][data-k="w-data"]'); await fits(pg, 'Import'); assert await pg.locator('.ward-tools [data-a="photos.bulk"]').count() == 1 and await pg.locator('.ward-tools [data-a="import.open"]').count() == 1 and await pg.locator('.row-note [data-a="ks.pick"]').count() == 1
    await tap(pg, '.head-acts [data-a="item.new"]'); await pg.wait_for_selector('#item-form'); await close(pg)
    # Suche: Wort und Nummer, über alles; die Lupe schließt sie wieder und leert sie
    await tap(pg, '[data-a="ward.find"]'); assert await pg.evaluate("document.activeElement.dataset.i") == 'ws'; await pg.keyboard.type('navy', delay=20); await pg.wait_for_timeout(350); hits = await pg.eval_on_selector_all('.wcard', 'L => L.map(e => e.dataset.id)')
    assert hits and all('navy' in json.dumps([i[k] for k in ('label', 'brand', 'colorName') if i.get(k)] + [i.get('notes', '')], ensure_ascii=False).lower() for i in items if i['id'] in hits) and await pg.evaluate("document.activeElement.value") == 'navy', hits; await fits(pg, 'Treffer')
    nr = next(i for i in da if i.get('nos')); await pg.fill('[data-i="ws"]', str(nr['nos'][0])); await pg.wait_for_timeout(350); assert nr['id'] in await pg.eval_on_selector_all('.wcard', 'L => L.map(e => e.dataset.id)') and await pg.locator('.wcard').count() <= 2
    await pg.fill('[data-i="ws"]', 'gibtsnicht'); await pg.wait_for_timeout(350); assert 'Nichts gefunden' in await pg.inner_text('#view'); await tap(pg, '[data-a="ward.find"]'); assert await pg.locator('.shelves').count() == 1 and await pg.locator('.ks-bar').count() == 0
    # Wäsche: die Zeile steht nur da, solange etwas darin liegt, und räumt alles auf einmal zurück
    w = [i['id'] for i in da[:3]]; await change(pg, f"S.wardrobe.items.forEach(i => {{ if ({json.dumps(w)}.includes(i.id)) i.laundry = true; }})"); await pg.reload(); await pg.wait_for_selector('.shelves'); assert dict(await falten(pg))['In der Wäsche'] == '3'
    await tap(pg, '[data-a="fold"][data-k="w-wash"]'); assert set(await karten(pg, 'w-wash')) == set(w); await tap(pg, '[data-a="laundry.reset"]'); assert 'In der Wäsche' not in dict(await falten(pg)) and not [i for i in await st(pg, '.wardrobe.items') if i.get('laundry')]
    assert not errs, errs; await b.close()


async def vollerschrank(p, dark):
    """80 Teile mit Fotos, 1.000 Looks: beide Listen in denselben Fächern, was ruht, hat eine eigene Zeile; alles auf höchstens zwei Bildschirmen."""
    b, pg, errs = await fresh(p, um(WERK, 10), dark, prep=RUHE); tag = '-dunkel' if dark else ''; await go(pg, '#/outfit/schrank'); alt = [i['id'] for i in await st(pg, '.wardrobe.items') if i['status'] == 'aktiv']; pk = await voll(pg, use=False)
    # Noch nicht umgestellt: die Fächer zeigen die fotografierten, die Liste steht darunter und zählt für die Vorschläge
    Z = dict(await falten(pg)); assert sum(int(Z[f]) for f in FACH if f in Z) == 80 and Z['Bisherige Liste'] == str(len(alt)), Z
    await go(pg, '#/outfit'); await tap(pg, '.row-note [data-a="ks.use"]', 250); await go(pg, '#/outfit/schrank'); items = await st(pg, '.wardrobe.items'); zaehlt = [i for i in items if not i.get('ks') and i['status'] == 'aktiv']; ruht = [i for i in items if i['status'] == 'ruht' and not i.get('ks')]
    Z = dict(await falten(pg)); assert list(Z)[:7] == FACH and sum(int(Z[f]) for f in FACH) == 80 + len(zaehlt) and Z['Bisherige Liste'] == f'{len(ruht)}, ruht' and await pg.locator('.row-note').count() == 0, Z
    for w, h in ((360, 780), (390, 844)):
        await pg.set_viewport_size({'width': w, 'height': h})
        for r in ('outfit/schrank', 'outfit/looks', 'outfit/analyse'):
            await go(pg, '#/' + r, wait=400); await pg.evaluate('window.scrollTo(0, 0)'); await fits(pg, r, w); x = await hoch(pg); assert x <= 2, (r, w, x)
            if w == 390:
                v = await pg.evaluate(COUNT); assert v[0] <= 45 and v[1] <= 20, (r, v)
                await pg.wait_for_timeout(400); await pg.screenshot(path=str(SHOTS / f'voll-{r.split("/")[1]}{tag}.png'))
    await pg.set_viewport_size({'width': 360, 'height': 780}); await go(pg, '#/outfit/schrank')
    # Polohemd ist ein Shirt; im Fach stehen die Bestnoten vorn
    await tap(pg, '[data-a="fold"][data-k="sh-shirts"]'); await tap(pg, '[data-k="sh-shirts-all"]'); L = await karten(pg, 'sh-shirts'); typ = {t['id']: t for t in pk['teile']}; assert sum(typ[i[3:]]['type'] == 'Polohemd' for i in L) == 3
    best = [all((typ[i[3:]]['rating'] or {}).get(k) == w for k, w in (('fit', 'Passt perfekt'), ('quality', 'Sehr gut'), ('enjoyment', 'Sehr gern'))) for i in L if typ[i[3:]]['type'] == 'T-Shirt']; assert best == sorted(best, reverse=True) and any(best), best
    await pg.wait_for_function("[...document.querySelectorAll('.wcard img')].some(i => i.naturalWidth > 0)"); await fits(pg, 'Fach mit Fotos'); await tap(pg, '[data-a="fold"][data-k="sh-shirts"]')
    # Zu klären nach Anlass; die Entscheidung steht offen, weil es etwas zu entscheiden gibt
    await tap(pg, '[data-a="fold"][data-k="w-todo"]'); H = await pg.eval_on_selector_all('[data-fold="w-todo"] h3', 'L => L.map(e => [e.textContent, e.parentElement.querySelectorAll(".wcard").length])'); n = lambda d: sum((t.get('advice') or {}).get('decision') == d for t in pk['teile'])
    assert H[:3] == [['Anprobieren', n('T')], ['Aussortieren?', n('R')], ['Foto fehlt', sum(not t['mediaIds'] for t in pk['teile'])]], H; await fits(pg, 'Zu klären')
    weg = next(t['id'] for t in pk['teile'] if t['advice']['decision'] == 'R'); await piece(pg, weg); assert await pg.evaluate("document.querySelector('#dlg [data-k=\"dec\"]').open") and not await pg.evaluate("document.querySelector('#dlg [data-k=\"note\"]').open"); await fits(pg, 'Teil')
    await tap(pg, '#dlg [data-a="ks.dec"][data-v="abgegeben"]', 150); await close(pg); Z = dict(await falten(pg)); assert Z['Aussortiert'] == '1' and sum(int(Z[f]) for f in FACH) == 79 + len(zaehlt), Z
    await tap(pg, '[data-a="ward.find"]'); await pg.keyboard.type(weg); await pg.wait_for_timeout(350); assert 'aussortiert' in await pg.inner_text('.wcard[data-id="ks-%s"]' % weg); await tap(pg, '[data-a="ward.find"]')
    await piece(pg, weg) if await pg.locator(f'.wcard[data-id="ks-{weg}"]').count() else await tap(pg, '[data-a="fold"][data-k="w-out"]'); await pg.click(f'[data-fold="w-out"] .wcard[data-id="ks-{weg}"]'); await auf(pg); await tap(pg, '#dlg [data-a="ks.dec"][data-v="abgegeben"]', 150); await close(pg); assert 'Aussortiert' not in dict(await falten(pg))
    # Neues Teil über das Plus: kommt ins Fach und, weil Angaben fehlen, zu „Zu klären“
    vor = int(dict(await falten(pg))['Zu klären']); await tap(pg, '.head-acts [data-a="ks.new"]'); await pg.fill('[name="type"]', 'Hemd'); await pg.click('[data-a="ks.save"]'); await pg.wait_for_selector('.toast:has-text("Nr. 81")'); await close(pg); Z = dict(await falten(pg)); assert int(Z['Zu klären']) == vor + 2, (vor, Z)
    assert not errs, errs; await b.close()


async def vierbilder(p, dark):
    """Looks: am Bürotag Büro, Kühles zuerst, vier Bilder; Anlass, Merkliste, Filter und Suche; ein Look mit Zeilen zum Aufklappen."""
    b, pg, errs = await fresh(p, um(WERK, 10), dark, prep=RUHE); await go(pg, '#/outfit/schrank'); pk = await voll(pg); L = {o['id']: o for o in pk['outfits']}; await go(pg, '#/outfit/looks', wait=300); N = lambda: pg.eval_on_selector_all('.lk[data-look]', 'L => L.map(e => e.dataset.look)')
    assert await pg.get_attribute('[data-a="lk.mode"][data-v="Büro"]', 'aria-pressed') == 'true' and await pg.locator('.chip, .search, select').count() == 0
    vier = await N(); assert len(vier) == 4 and all(L[i]['occasion'] == 'Büro' and L[i]['season'] == 'Kühl' for i in vier) and L[vier[0]]['rank'] and [L[i]['rank'] or 999 for i in vier] == sorted(L[i]['rank'] or 999 for i in vier), vier
    await tap(pg, '[data-a="lk.more"]'); assert (await N())[:4] == vier and len(await N()) == 16; await fits(pg, 'mehr Looks')
    await tap(pg, '[data-a="lk.mode"][data-v="Freizeit"]'); assert len(await N()) == 4 and all(L[i]['occasion'] == 'Freizeit' for i in await N())
    # Merken im Look, danach steht er unter „Gemerkt“ und trägt das Herz
    await tap(pg, '[data-a="lk.mode"][data-v="fav"]'); assert 'Mit dem Herz' in await pg.inner_text('.empty'); await tap(pg, '[data-a="lk.mode"][data-v="Büro"]'); await pg.click(f'[data-a="lk.open"][data-id="{vier[1]}"]'); await fits(pg, 'Look')
    assert 'Heute tragbar' not in await pg.inner_text('#dlg') and await pg.locator('#dlg details[open]').count() == 0; await tap(pg, '#dlg [data-k="notiz"] summary'); await pg.fill('[data-c="lk.note"]', 'Passt gut'); await pg.keyboard.press('Tab'); await tap(pg, '#dlg [data-a="lk.fav"]'); await tap(pg, '#dlg [data-a="lk.fb"][data-v="1"]', 150)
    assert await pg.evaluate("document.querySelector('#dlg [data-k=\"notiz\"]').open") and await pg.input_value('[data-c="lk.note"]') == 'Passt gut' and await pg.get_attribute('#dlg [data-a="lk.fb"][data-v="1"]', 'aria-pressed') == 'true', 'nach dem Neuzeichnen offen wie zuvor'
    await auf(pg); await fits(pg, 'Look offen'); await close(pg); await tap(pg, '[data-a="lk.mode"][data-v="fav"]'); assert await N() == [vier[1]] and await pg.locator('.lk-mark').count() == 1
    # Filter: hinter dem Zeichen, in einer Zeile genannt, mit einem Tipp weg
    await tap(pg, '[data-a="lk.mode"][data-v=""]'); alle = await zahl(pg); await tap(pg, '[data-a="lk.fo"]'); await fits(pg, 'Filter'); await pg.select_option('[data-k="sea"]', 'Warm'); await pg.select_option('[data-k="mode"]', 'core'); await pg.wait_for_timeout(100)
    assert 'Kernlooks, warm' in await pg.inner_text('.lk-state') and 0 < await zahl(pg) < alle and all(L[i]['season'] == 'Warm' and L[i]['group'] == 'core' for i in await N()) and 'on' in await pg.get_attribute('[data-a="lk.fo"]', 'class'); await tap(pg, '.lk-state [data-a="lk.reset"]'); assert await zahl(pg) == alle and await pg.locator('.lk-state').count() == 0; await tap(pg, '[data-a="lk.fo"]')
    # Suche: nur Tragbares; findet sich dort nichts, führt ein Tipp in alle Looks
    probe = next(o for o in pk['outfits'] if o['group'] == 'try_on'); await tap(pg, '[data-a="ward.find"]'); await pg.keyboard.type(probe['id'], delay=20); await pg.wait_for_timeout(350); assert await N() == [] and 'In allen Looks: 1 Treffer' in await pg.inner_text('.empty'); await tap(pg, '.empty [data-a="lk.mode"]'); assert await N() == [probe['id']] and 'Anprobe' in await pg.inner_text('.lk-meta'); await tap(pg, '[data-a="ward.find"]')
    # Vom Teil zu seinen Looks, dort auch neue rechnen; „Überrasch mich“ öffnet einen Look
    teil = next(t['id'] for t in pk['teile'] if t['type'] == 'Hemd' and t['advice']['decision'] == 'B'); await go(pg, '#/outfit/schrank'); await tap(pg, '[data-a="fold"][data-k="sh-hemden"]'); await tap(pg, '[data-k="sh-hemden-all"]') if await pg.locator('[data-k="sh-hemden-all"]').count() else None
    await piece(pg, teil); await pg.click('#dlg [data-a="ks.looks"]'); await pg.wait_for_selector('.lk-state'); assert f'Nr. {teil}' in await pg.inner_text('.lk-state') and all(teil in json.dumps(L[i]['slots']) for i in await N()); await tap(pg, '.lk-acts [data-a="ks.propose"]', 400); assert 'Neue Vorschläge' in await pg.inner_text('.lk-state') and await pg.locator('.lk[data-look^="V"]').count()
    await tap(pg, '.lk-state [data-a="lk.reset"]'); await tap(pg, '[data-a="lk.random"]'); assert await pg.evaluate("document.querySelector('#dlg').open"); await close(pg)
    # Kein Kauf, keine Kaufidee: Der Bereich ist aus
    assert await pg.evaluate(f"{D}.closet.V.noBuy") is True and not [i for i in await N() if L.get(i, {}).get('group') == 'purchase']
    assert not errs, errs; await b.close()


async def eigene(p):
    """Seine Outfits: ohne fotografierten Schrank die Seite, mit ihm eine Zeile, in der die alte Adresse landet; an der Figur, tragen und bewerten."""
    b, pg, errs = await fresh(p, um(WERK, 10), prep=RUHE); await go(pg, '#/outfit/listen', wait=250); O = await st(pg, '.wardrobe.outfits'); da = {i['id']: i['status'] for i in await st(pg, '.wardrobe.items')}
    trag = [o for o in O if all(da.get(x) == 'aktiv' for x in o['base'] + o['layer'] + [o['bottom'], o['shoes']] if x)]; n = lambda: pg.evaluate("+document.querySelector('#view .lk-grid:has([data-own])').dataset.n")
    assert await pg.get_attribute('[data-a="lf"][data-v="tragbar"]', 'aria-pressed') == 'true' and await n() == len(trag) and await pg.locator('.lk[data-own]').count() == 4 and await pg.locator('.lk svg.fig').count() == 4 and await hoch(pg) <= 2; await fits(pg, 'Meine Outfits'); await pg.screenshot(path=str(SHOTS / 'eigene.png'))
    await tap(pg, '[data-a="lf"][data-v="alle"]'); assert await n() == len(O); fehl = next(k for k, o in enumerate(O) if o not in trag)
    while fehl >= await pg.locator('.lk[data-own]').count(): await tap(pg, '[data-a="lk.more"][data-k="own"]')
    assert 'Fehlt: ' in await pg.locator('.lk[data-own]').nth(fehl).inner_text(); await fits(pg, 'alle Outfits'); await tap(pg, '[data-a="lf"][data-v="tragbar"]'); assert await pg.locator('.lk[data-own]').count() == 4
    # Öffnen, bewerten, tragen
    await pg.click('.lk[data-own] >> nth=1 >> button'); await fits(pg, 'Outfit'); name = await pg.inner_text('#dlg .sheet-title'); await tap(pg, '#dlg [data-a="own.rate"][data-v="1"]', 150); assert await pg.get_attribute('#dlg [data-a="own.rate"][data-v="1"]', 'aria-pressed') == 'true'; await pg.click('#dlg [data-a="wear.list"]'); await pg.wait_for_selector('.day-head')
    o = next(x for x in O if x['name'] == name); w = (await st(pg, '.wardrobe.wear'))[-1]; assert set(w['items']) >= set(o['base'] + o['layer'] + [o['bottom']]) and not await pg.evaluate("document.querySelector('#dlg').open"), (o, w)
    await go(pg, '#/outfit/looks'); await tap(pg, '[data-a="lf"][data-v="mag"]'); assert name in await pg.inner_text('#view .lk-grid')
    # Mit dem fotografierten Schrank: eine Zeile, offen über die alte Adresse; was ruht, hängt noch da und fehlt keinem Outfit
    await go(pg, '#/outfit/schrank'); await voll(pg); await go(pg, '#/heute'); await go(pg, '#/outfit/listen', wait=300); assert await pg.evaluate('location.hash') == '#/outfit/looks' and await pg.locator('[data-fold="lk-own"].open').count() == 1 and await pg.locator('.lk[data-look]').count() == 4
    await tap(pg, '[data-a="lf"][data-v="tragbar"]'); assert await n() >= len(trag); await fits(pg, 'Zeile Meine Outfits')
    assert not errs, errs; await b.close()


async def figur(p, dark):
    """Mit Freistellern trägt die Figur jeden Look: eine Figur je Bild, im Look groß mit Fotos in der Liste."""
    b, pg, errs = await fresh(p, um(WERK, 10), dark, prep=RUHE); await go(pg, '#/outfit/schrank'); pk = await voll(pg); oben, hose = webp((54, 84, 146, 210), (40, 60, 110, 255)), webp((66, 168, 134, 380), (70, 60, 50, 255)); T = {t['id']: 'shorts' if t['type'] == 'Shorts' else 'hose' if any(x in t['type'].lower() for x in ('hose', 'jeans')) else 'kurz' if t['type'] in ('T-Shirt', 'Polohemd') else 'lang' for t in pk['teile'] if t['mediaIds']}
    with zipfile.ZipFile(SHOTS / 'frei.zip', 'w') as z:
        z.writestr('figur/index.json', json.dumps({'format': 'chrisos-figur', 'version': 1, 'teile': T}))
        for i, k in T.items(): z.writestr(f'figur/{i}.webp', hose if k in ('hose', 'shorts') else oben)
    await read(pg, str(SHOTS / 'frei.zip')); await pg.wait_for_selector('text=Die Figur trägt deine Teile', timeout=30000); await close(pg); await go(pg, '#/outfit/looks'); await pg.wait_for_selector('.lk .fig image[href^="blob:"]'); assert await pg.locator('.lk svg.fig').count() == 4 and await pg.locator('.lk .fig-part[data-slot="shoes"]').count() == 4 and await pg.locator('.lk .lk-pic').count() == 0; await fits(pg, 'Looks an der Figur')
    await pg.click('.lk-open >> nth=0'); await pg.wait_for_selector('.lk-fig image[href^="blob:"]'); assert await pg.locator('#dlg .lk-list .fig-pic').count() >= 2 and await pg.locator('#dlg .lk-pics').count() == 0; await fits(pg, 'Look an der Figur'); await pg.click('#dlg .fig-pic >> nth=0'); await pg.wait_for_selector('.zoom'); await pg.keyboard.press('Escape'); assert await pg.evaluate("document.querySelector('#dlg').open")
    await pg.click('#dlg .lk-to >> nth=0'); await pg.wait_for_selector('.ks-photos'); await pg.click('.dlg-back'); await pg.wait_for_selector('#dlg .lk-fig'); await close(pg); assert not errs, errs; await b.close()


async def analyse(p, dark):
    """Farben auf einen Blick, der lohnendste Wunsch zuerst, selten Getragenes erst mit genug Tagen; fehlende Angaben stehen nur im Schrank."""
    b, pg, errs = await fresh(p, at(10), dark, prep=RUHE); await go(pg, '#/outfit/analyse', wait=900); assert [z[0] for z in await falten(pg)] == ['Was sich lohnt', 'Selten getragen'] and await hoch(pg) <= 1.05 and await pg.locator('.stat, .panel').count() == 0 and await pg.locator('.swatch-legend span').count() <= 6
    items = await st(pg, '.wardrobe.items'); wunsch = {i['label'].lower() for i in items if i['status'] == 'wunsch'}; assert dict(await falten(pg))['Was sich lohnt'].lower() in wunsch
    await tap(pg, '[data-a="fold"][data-k="an-wish"]'); P = [int(x.strip('+ %\u00a0')) for x in await pg.eval_on_selector_all('.an-list .num', 'L => L.map(e => e.textContent)')]; assert len(P) == min(5, len(wunsch)) and P == sorted(P, reverse=True), P; await fits(pg, 'Wünsche')
    if len(wunsch) > 5: await tap(pg, '[data-k="an-wish-all"]'); assert await pg.locator('.an-list li').count() == len(wunsch)
    await tap(pg, '[data-a="fold"][data-k="an-rare"]'); assert 'Ab 15 Tagen' in await pg.inner_text('[data-fold="an-rare"]')
    an = [i['id'] for i in items if i['status'] == 'aktiv' and i['cat'] in ('T-Shirt', 'Jeans')][:3]; await change(pg, f"S.wardrobe.wear = Array.from({{ length: 16 }}, (_, k) => ({{ date: E.addDays(t, -k), items: {json.dumps(an)}, key: '', occasion: 'smart' }}))"); await pg.reload(); await pg.wait_for_selector('[data-fold="an-rare"] .wcard')
    L = await karten(pg, 'an-rare'); rest = [i for i in items if i['status'] == 'aktiv' and i['cat'] not in CATS['Schuhe'] + CATS['Accessoires'] and i['id'] not in an]; assert not set(L) & set(an) and dict(await falten(pg))['Selten getragen'] == f'{len(rest)} Teile' and len(L) == (12 if len(rest) > 15 else len(rest)); await fits(pg, 'Selten getragen')
    # Inspiration und Einkauf, wenn eingeschaltet: je Idee und je Sorte eine Zeile
    await change(pg, "S.settings.areas = { inspiration: true, einkauf: true }"); await go(pg, '#/outfit/inspiration', wait=1500); assert 1 <= len(await falten(pg)) <= 8 and await hoch(pg) <= 2; await pg.click('.fold-head >> nth=0'); await pg.wait_for_timeout(100); await fits(pg, 'Idee'); m = len(await st(pg, '.wardrobe.items')); await pg.click('[data-a="idea.wish"]'); await pg.wait_for_timeout(100); assert len(await st(pg, '.wardrobe.items')) == m + 1
    await go(pg, '#/outfit/schrank'); await voll(pg); await go(pg, '#/outfit/einkauf', wait=900); Z = await falten(pg); assert Z == [['Kleidung', '8'], ['Schuhe', '8'], ['Gürtel', '4']] and await hoch(pg) <= 2, Z; await pg.click('.fold-head >> nth=1'); await pg.wait_for_timeout(100); await fits(pg, 'Einkauf'); assert await pg.locator('[data-prod]').count() == 8
    assert not errs, errs; await b.close()


async def unberuehrt(p):
    """Blättern, Aufklappen und Ansehen ändern keinen Eintrag; ein Stand aus 2.38 läuft unverändert weiter."""
    b, pg, errs = await fresh(p, um(WERK, 10), prep=RUHE); await go(pg, '#/outfit/schrank'); await voll(pg); S0 = {k: v for k, v in (await st(pg)).items() if k not in ('meta', 'env')}; K0 = await pg.evaluate(f"[...{D}.closet.keys].sort().join()")
    await pg.evaluate("sessionStorage.setItem('chrisos.open', JSON.stringify({ '*': true }))"); await pg.reload(); await pg.wait_for_selector('#view .page')
    for r in ('outfit', 'outfit/schrank', 'outfit/looks', 'outfit/analyse'):
        await go(pg, '#/' + r, wait=700); await fits(pg, r + ', offen')
    await go(pg, '#/outfit/schrank'); await pg.click('.wcard >> nth=3'); await auf(pg); await close(pg); await go(pg, '#/outfit/looks'); await pg.click('.lk-open >> nth=2'); await auf(pg); await close(pg)
    S1 = {k: v for k, v in (await st(pg)).items() if k not in ('meta', 'env')}; assert S1 == S0, [k for k in S0 if S0[k] != S1.get(k)]; assert await pg.evaluate(f"[...{D}.closet.keys].sort().join()") == K0; assert not errs, errs; await b.close()


async def pc(p):
    """Am PC: neun Bilder je Fach, mehr Looks je Reihe, alles mit der Tastatur."""
    b, pg, errs = await fresh(p, um(WERK, 10), w=1280, h=850, mobile=False, prep=RUHE); await go(pg, '#/outfit/schrank'); await voll(pg); await fits(pg, 'Schrank', 1280); assert await pg.locator('.shelf-pics >> nth=0 >> .shelf-pic').count() == 9
    await pg.focus('[data-a="fold"][data-k="sh-hosen"]'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(100); assert await pg.evaluate("document.activeElement.dataset.k") == 'sh-hosen' and await pg.locator('[data-fold="sh-hosen"] .wcard').count() == 12; await pg.screenshot(path=str(SHOTS / 'pc.png'))
    await go(pg, '#/outfit/looks', wait=400); assert await pg.locator('.lk[data-look]').count() == 12; await fits(pg, 'Looks', 1280); await pg.focus('.lk-open >> nth=0'); await pg.keyboard.press('Enter'); assert await pg.evaluate("document.querySelector('#dlg').open"); await close(pg)
    await go(pg, '#/outfit/analyse'); assert await pg.evaluate("document.querySelector('#view .page').getBoundingClientRect().width") <= 721; assert not errs, errs; await b.close()


TEILE = {'faecher': faecher, 'vollerschrank': vollerschrank, 'vierbilder': vierbilder, 'eigene': eigene, 'figur': figur, 'analyse': analyse, 'unberuehrt': unberuehrt, 'pc': pc}
ZWEI = {'faecher', 'vollerschrank', 'vierbilder', 'figur', 'analyse'}


async def main():
    SHOTS.mkdir(exist_ok=True)
    async with async_playwright() as p:
        for k in sys.argv[1:] or TEILE:
            for dark in ((False, True) if k in ZWEI else (None,)): await (TEILE[k](p) if dark is None else TEILE[k](p, dark))
            print('ok', k, flush=True)
    print('Version 2.39: alle Tests bestanden, keine Konsolenfehler')


if __name__ == '__main__':
    asyncio.run(main())
