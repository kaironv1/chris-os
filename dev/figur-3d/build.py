#!/usr/bin/env python3
"""Musterseite der 3D-Figur (2.37) als eine Datei ohne fremde Quellen: python3 dev/figur-3d/build.py [Ziel]"""
import base64, pathlib, sys
here = pathlib.Path(__file__).resolve().parent; root = here.parent.parent
font = base64.b64encode((root / 'fonts/package/files/archivo-latin-wdth-normal.woff2').read_bytes()).decode()
js = '\n'.join(f'<script id="js-{n}">\n{(here / (n + ".js")).read_text(encoding="utf-8").replace("</script", "<\\/script")}</script>' for n in ('form', 'schnitt', 'bild', 'muster', 'seite'))
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'dist' / 'figur-3d.html'
out.parent.mkdir(exist_ok=True); out.write_text((here / 'seite.html').read_text(encoding='utf-8').replace('@@FONT@@', font).replace('@@SCRIPTS@@', js), encoding='utf-8')
print(out, round(out.stat().st_size / 1024), 'KB')
