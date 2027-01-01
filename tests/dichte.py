"""Misst, wie voll jede Seite ist (kein Test, nur Zahlen): Wörter, Tippflächen und Kästen auf dem ersten Bildschirm (390 x 844) und
die Höhe der ganzen Seite in Bildschirmen. Grundlage für das Verschlanken: vor und nach jeder Etappe laufen lassen und vergleichen.
Budget für eine Hauptseite: höchstens 45 Wörter, 12 Tippflächen, 5 Kästen. Aufruf: python3 build.py && python3 tests/dichte.py [--voll] [Route ...]
--voll liest vorher den vollen erfundenen Kleiderschrank ein (80 Teile, 1.000 Looks, ohne Fotos) und stellt die Vorschläge darauf um."""
import asyncio, io, json, pathlib, subprocess, sys, zipfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from run import async_playwright, fixture, env_routes

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ['heute', 'heute/morgen', 'training', 'training/zuhause', 'training/verlauf', 'training/trainer', 'koerper', 'koerper/verlauf', 'koerper/tag', 'koerper/essen', 'koerper/pflege', 'koerper/arzt', 'koerper/welle', 'koerper/experimente',
         'outfit', 'outfit/schrank', 'outfit/looks', 'outfit/reisen', 'outfit/analyse', 'outfit/inspiration', 'outfit/einkauf',
         'einstellungen', 'einstellungen/erinnerungen', 'einstellungen/aufkleber', 'einstellungen/bereiche', 'einstellungen/ich', 'einstellungen/google', 'einstellungen/daten', 'einstellungen/app']
COUNT = """() => {
  const W = 390, H = 844, paper = getComputedStyle(document.body).backgroundColor;
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return e.checkVisibility() && r.width > 0 && r.height > 0 && r.top < H - 2 && r.bottom > 2 && r.left < W - 2 && r.right > 2 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > .05; };
  let words = 0; const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, p = n.parentElement; if (!p || /SCRIPT|STYLE|TITLE/.test(p.tagName) || p.closest('svg') || !n.data.trim() || !vis(p)) continue;
    const g = document.createRange(); g.selectNodeContents(n); const b = g.getBoundingClientRect(); if (b.width < 2 || b.top >= H - 60 || b.bottom <= 0) continue;
    words += (n.data.match(/[A-Za-zÄÖÜäöüß0-9][^\\s]*/g) || []).length;
  }
  const taps = [...document.querySelectorAll('a[href], button, input, select, summary, [role=button], label')].filter(e => vis(e) && !(e.tagName === 'LABEL' && e.querySelector('input, button'))).length;
  const boxes = [...document.querySelectorAll('body *')].filter(e => {
    if (!vis(e) || e.closest('svg')) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (r.width < 24 || r.height < 20 || (r.width > W + 4 && r.height > H)) return false;
    const line = parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderBottomWidth) > 0 && parseFloat(s.borderLeftWidth) > 0 && s.borderLeftColor !== 'rgba(0, 0, 0, 0)', fill = s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== paper;
    return line || (fill && r.height < H - 20);
  }).length;
  return [words, taps, boxes, document.documentElement.scrollHeight / H];
}"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='de-DE')
        async def wx(r): await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(fixture(4.5, 60)))
        await ctx.route('https://api.open-meteo.com/**', wx); await env_routes(ctx)
        pg = await ctx.new_page(); await pg.goto((ROOT / 'dist' / 'haltung.html').as_uri()); await pg.wait_for_selector('.shell')
        await pg.evaluate("(() => { const D = window.HaltungDebug, S = D.state, t = D.E.today(); D.E.initGrooming(S, t); Object.assign(S.meta.dismissed = S.meta.dismissed || {}, { welcome: true, careStart: true, push: true }); S.meta.savedAt = Date.now(); localStorage.setItem('haltung.v1', JSON.stringify(S)); })()")
        await pg.reload(); await pg.wait_for_selector('.shell'); total = [0, 0, 0, 0]; routes = [a for a in sys.argv[1:] if a != '--voll']
        if '--voll' in sys.argv:
            z = io.BytesIO(); p0 = json.loads(subprocess.run(['node', str(ROOT / 'tests' / 'closet_fixture.js'), 'gross'], capture_output=True, check=True).stdout)
            with zipfile.ZipFile(z, 'w') as f: [f.writestr(f'K/daten/{k}.json', json.dumps(v)) for k, v in p0.items()]
            await pg.set_input_files('#ks-pick', {'name': 'voll.zip', 'mimeType': 'application/zip', 'buffer': z.getvalue()}); await pg.click('[data-a="ks.apply"]'); await pg.click('#dlg [data-a="ks.use"]'); await pg.wait_for_timeout(3600)
        print(f"{'Seite':<26}{'Wörter':>8}{'Tippflächen':>13}{'Kästen':>8}{'Bildschirme':>13}")
        for r in routes or PAGES:
            await pg.evaluate("h => { location.hash = '#/' + h; }", r); await pg.wait_for_timeout(500); await pg.evaluate('window.scrollTo(0, 0)')
            v = await pg.evaluate(COUNT); total = [x + y for x, y in zip(total, v)]; print(f'{r:<26}{v[0]:>8}{v[1]:>13}{v[2]:>8}{v[3]:>13.1f}')
        print(f"{'zusammen':<26}{total[0]:>8}{total[1]:>13}{total[2]:>8}{total[3]:>13.1f}"); await b.close()


if __name__ == '__main__':
    asyncio.run(main())
