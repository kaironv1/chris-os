#!/usr/bin/env python3
"""Werkbank für die 3D-Figur: baut Outfits aus einer Liste und legt sie als Bogen nebeneinander, von vorn, von der Seite, von hinten.
Aufruf: python3 dev/figur-3d/werkbank.py <Ziel.png> [Namen aus OUTFITS …] [--winkel 0,90,180] [--zoom 1] [--hoehe 0] [--dunkel]
Alle Outfits sind erfunden, die Fotos kommen aus foto.py."""
import asyncio, base64, io, json, pathlib, sys
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import foto
from outfits import OUTFITS
root = pathlib.Path(__file__).resolve().parent.parent.parent
JS = ['form', 'schnitt', 'foto', 'bild', 'oben', 'unten', 'dazu', 'figur']
GL = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run']


def fotos(o, cache={}):
    """Die erfundenen Fotos, die ein Outfit braucht, als Daten-Adressen; Hemden auch offen getragen"""
    out = {}
    for t in o['tops'] + [o['bottom']]:
        for k in [t.get('foto'), (t.get('foto') or '') + '-offen']:
            if k in foto.FOTOS:
                if k not in cache: cache[k] = 'data:image/webp;base64,' + base64.b64encode(foto.webp(k)).decode()
                out[k] = [cache[k], foto.FOTOS[k][0]]
    return out


async def bogen(names, winkel=(0, 1.57, 3.14), w=300, h=620, zoom=1, y=0, x=0, dunkel=False, quick=False, info=True):
    html = '<!doctype html><canvas id="c" width="%d" height="%d"></canvas>' % (w * 2, h * 2) + ''.join(f'<script>{p.read_text(encoding="utf-8")}</script>' for p in [root / 'src/figure.js'] + [root / 'src/3d' / (n + '.js') for n in JS])
    tmp = pathlib.Path('/tmp/figur3d'); tmp.mkdir(exist_ok=True); (tmp / 'werkbank.html').write_text(html, encoding='utf-8'); rows = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=GL); pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto((tmp / 'werkbank.html').as_uri())
        for n in names:
            r = await pg.evaluate("""async ([outfit, ph, W, o]) => {
              const spec = Figure.spec(outfit, { photo: (it, l) => it.foto ? { key: l.open && ph[it.foto + '-offen'] ? it.foto + '-offen' : it.foto, kind: ph[it.foto][1] } : null });
              const photos = {}; for (const k in ph) { const im = new Image(); im.src = ph[k][0]; await im.decode(); const c = new OffscreenCanvas(800, 1600), x = c.getContext('2d'); x.drawImage(im, 0, 0, 800, 1600); photos[k] = Foto3D.read(x.getImageData(0, 0, 800, 1600).data, ph[k][1]); }
              const r = Figur3D.build(spec, photos, { quick: o.quick }), B = window.B || (window.B = Bild3D.create(document.getElementById('c'), { keep: true })); B.load(r); Object.assign(B.view, { zoom: o.zoom, x: o.x, y: o.y, dark: o.dark ? 1 : 0, pitch: 0.06 });
              return { times: r.times, tris: Math.round(r.tris), pics: W.map(a => { B.view.yaw = a; B.draw(); return B.gl.canvas.toDataURL('image/png'); }) }; }""", [OUTFITS[n], fotos(OUTFITS[n]), list(winkel), {'zoom': zoom, 'x': x, 'y': y, 'dark': dunkel, 'quick': quick}])
            if info: print(n, r['times'], r['tris'], flush=True)
            rows.append((n, [Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA') for u in r['pics']]))
        await b.close()
        if errs: print('FEHLER', errs)
    bg = (18, 24, 34, 255) if dunkel else (241, 242, 238, 255); per = max(1, 6 // len(winkel)); R = (len(rows) + per - 1) // per; S = Image.new('RGBA', (w * len(winkel) * min(per, len(rows)), (h + 16) * R), bg); d = ImageDraw.Draw(S)
    for i, (n, ims) in enumerate(rows):
        X, Y = (i % per) * w * len(winkel), (i // per) * (h + 16); d.text((X + 6, Y + 2), n, fill=(120, 120, 120, 255))
        for j, im in enumerate(ims): S.alpha_composite(im.resize((w, h), Image.LANCZOS), (X + j * w, Y + 16))
    return S.convert('RGB')


if __name__ == '__main__':
    a = sys.argv[1:]; o = {}
    def opt(k, f, d):
        if k in a: i = a.index(k); v = f(a[i + 1]); del a[i:i + 2]; return v
        return d
    wi = opt('--winkel', lambda v: [float(x) * 3.14159 / 180 for x in v.split(',')], (0, 1.57, 3.14)); zoom = opt('--zoom', float, 1); y = opt('--hoehe', float, 0); x = opt('--quer', float, 0); w = opt('--breite', int, 300); hh = opt('--bild', int, 620); dunkel = '--dunkel' in a; a = [k for k in a if k != '--dunkel']
    asyncio.run(bogen(a[1:] or list(OUTFITS), wi, w=w, h=hh, zoom=zoom, y=y, x=x, dunkel=dunkel)).save(a[0]); print(a[0])
