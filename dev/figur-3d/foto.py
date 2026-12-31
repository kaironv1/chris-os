#!/usr/bin/env python3
"""Erfundene Fotos für die 3D-Figur: gerechnete Kleidungsstücke, die aussehen wie flach fotografiert und freigestellt.
Gleiches Format wie die Freisteller der App: 800 × 1600 Punkte, durchsichtig, deckungsgleich mit der flachen Figur (8 Punkte je cm).
Mit Absicht so schwierig wie echte Fotos: schiefes Licht, Falten, leicht verdrehtes Muster, unruhiger Umriss, Rauschen.
Kein echtes Kleidungsstück und kein echtes Foto. Aufruf: python3 dev/figur-3d/foto.py <Ordner>"""
import io, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H, K = 800, 1600, 8  # Punkte, Punkte je cm
HALF = [(43, 17.4), (58.4, 17.3), (64, 17.2), (72, 16.8), (81, 16.4), (90, 16.5), (100, 16.8), (116, 17.2)]
ARM_O = [(45.3, 23.9, .9), (50.2, 25.4, 1), (57.5, 26.1, 1), (65, 26.6, 1), (73, 27.2, 1), (80, 27.9, .95), (88, 29.1, .85), (96, 30.1, .7), (103.6, 30.8, .45), (112, 31.4, .4)]
ARM_I = [(59.6, 17.3, .25), (65, 17.9, .8), (72.5, 19.0, 1), (80.5, 20.3, .95), (88.5, 22.0, .8), (97, 23.9, .55), (104.4, 25.3, .3), (112, 25.8, .3)]
LEG_O = [(85, 15.6), (90.5, 16.9), (96.5, 18.0), (104, 18.1), (120, 17.4), (141, 16.0), (156, 16.3), (172, 15.9), (190, 15.4)]
LEG_I = [(108.6, 0), (113, 1.4), (121, 2.6), (141, 4.2), (156, 3.9), (172, 4.6), (190, 5.0)]

Y, X = np.mgrid[0:H, 0:W].astype(np.float32); X = (X + .5) / K - 50; Y = (Y + .5) / K


def tab(t, y, c=1): return np.interp(y, [r[0] for r in t], [r[c] for r in t])


def soft(a, r):  # Weichzeichnen in cm
    b = np.asarray(a, np.float32); lo, hi = float(b.min()), float(b.max()); n = max(1, int(r * K))
    if hi - lo < 1e-6: return b
    k = 2 * n + 1
    for ax in (0, 1):
        for _ in range(3):
            c = np.cumsum(np.pad(b, [(n + 1, n) if i == ax else (0, 0) for i in (0, 1)], mode='edge'), axis=ax)
            b = (np.take(c, range(k, c.shape[ax]), ax) - np.take(c, range(0, c.shape[ax] - k), ax)) / k
    return b


def noise(rng, sx, sy=None):  # weiches Rauschen, Größe in cm
    sy = sy or sx; g = rng.random((int(200 / sy) + 3, int(100 / sx) + 3)).astype(np.float32)
    im = Image.fromarray(g).resize((int(g.shape[1] * sx * K), int(g.shape[0] * sy * K)), Image.BICUBIC); return np.asarray(im)[:H, :W] * 2 - 1


def poly(*ps):
    im = Image.new('L', (W * 2, H * 2), 0); d = ImageDraw.Draw(im)
    for p in ps: d.polygon([((x + 50) * K * 2, y * K * 2) for x, y in p], fill=255)
    return np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255


def line(ps, w):  # weiche Linie, 0 bis 1
    im = Image.new('L', (W * 2, H * 2), 0); ImageDraw.Draw(im).line([((x + 50) * K * 2, y * K * 2) for x, y in ps], fill=255, width=max(1, int(w * K * 2)), joint='curve')
    return np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255


def smooth(p, n=8):  # Kurve durch die Punkte
    p = [np.array(q, float) for q in p]; out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for t in np.linspace(0, 1, n, endpoint=False): out.append(tuple(b + .5 * t * (c - a) + t * t * (a - 2.5 * b + 2 * c - .5 * d) + t ** 3 * (1.5 * b - .5 * a - 1.5 * c + .5 * d)))
    return out + [tuple(p[-1])]


def wob(seed, amp):  # unruhiger Umriss
    r = np.random.default_rng(seed); a = r.uniform(-1, 1, 5); return lambda y: amp * sum(v * np.sin(y * (.05 + .06 * i) + i * 2.1) for i, v in enumerate(a)) / 2


def top(e, hem, end, neck, seed, open_=None, tail=0):
    """Umrisse eines Oberteils: Rumpf, Ärmel links und rechts. open_: vordere Kante als Funktion der Höhe"""
    B, S = [], []
    for s in (-1, 1):
        w = wob(seed + s, .45); sp = (20.8 + .45 * e, 43.6)
        side = [(tab(HALF, y) + e + w(y), y) for y in np.arange(56, hem - tail, 4)] + [(tab(HALF, hem) + e + w(hem) * .4, hem - tail)]
        nk = smooth([(0, neck[0]), (neck[1] * .5, neck[0] - (neck[0] - neck[2]) * .1), (neck[1] * .87, neck[0] - (neck[0] - neck[2]) * .5), (neck[1], neck[2])])
        if open_: ys = np.arange(hem, 43, -4); ed = [(open_(y) + w(y + 40) * .5, y) for y in ys] + [(open_(43) + 1.2, 41), (neck[1], neck[2])]; b = ed + [sp] + side + [(open_(hem) * .5 + side[-1][0] * .5, hem + .1)]
        else: b = nk + [sp] + side + [(side[-1][0] * .5, hem - .1), (0, hem)]
        B.append([(s * x, y) for x, y in b])
        o = [sp] + [(x + e * k + w(y + 20) * .7, y) for y, x, k in ARM_O if y < end - 1] + [(tab(ARM_O, end) + e * tab(ARM_O, end, 2), end)]
        ie = end + (1.0 if end > 90 else 2.2); i = [(tab(ARM_I, ie) - e * tab(ARM_I, ie, 2), ie)] + [(x - e * k, y) for y, x, k in reversed(ARM_I) if y < ie - 1] + [(17.4, 57), (18.7, 48.6)]
        S.append([(s * x, y) for x, y in smooth(o, 5) + i])
    return B, S


def light(rng, M, folds, depth=1.0, cast=(1, 1, 1)):
    """Falten, schräges Licht, dunkler Rand: Helligkeit je Punkt"""
    h = np.zeros((H, W), np.float32); wx, wy = noise(rng, 9) * 2.2, noise(rng, 9) * 2.2
    for (x0, y0, x1, y1, w, a) in folds:
        ex, ey = x1 - x0, y1 - y0; px, py = X + wx - x0, Y + wy - y0; t = np.clip((px * ex + py * ey) / (ex * ex + ey * ey), 0, 1); d = np.hypot(px - ex * t, py - ey * t) / w
        h += a * np.exp(-d * d) * np.sin(np.pi * np.clip(t, .04, .96))
    h += noise(rng, 5, 8) * .22 + noise(rng, 2.2, 3.4) * .06; gy, gx = np.gradient(h * K)
    L = 1 - depth * (gx * .62 + gy * .50); L *= 1.10 - .0022 * (X + 50) - .00095 * Y; edge = soft(M, 1.1); L *= .72 + .28 * np.clip((edge - .5) * 2.4, 0, 1)
    return np.clip(L, .3, 1.5)[..., None] * np.array(cast, np.float32)


def finish(rng, col, L, A, grain=.018):
    c = col * L; c += rng.normal(0, grain, (H, W, 1)).astype(np.float32); im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.6))
    a = Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7)); im.putalpha(a); return im


def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def turn(a, x0=0, y0=70): c, s = np.cos(np.radians(a)), np.sin(np.radians(a)); return (X - x0) * c + (Y - y0) * s, -(X - x0) * s + (Y - y0) * c
def over(col, m, c): return col * (1 - m[..., None]) + np.asarray(c, np.float32) * m[..., None]


def check(u, v, base='#B4552D', dark='#24344A', pale='#E9DCC3', per=5.6, squeeze=.7):
    """Flanell mit Karo: breite dunkle Bänder, schmale helle Linie, Köperfäden. squeeze: Freisteller sind quer gestaucht, weil flach
    liegender Stoff breiter ist als der angezogene"""
    u = u / squeeze
    bu, bv = np.mod(u, per) / per, np.mod(v, per * 1.12) / (per * 1.12); band = lambda t, a, b: np.clip((t - a) * 22, 0, 1) * np.clip((b - t) * 22, 0, 1)
    c = np.broadcast_to(rgb(base), (H, W, 3)).copy(); tw = .5 + .5 * np.sign(np.sin((u + v) * 2 * np.pi / .34))
    for t in (bu, bv): c = over(c, band(t, .06, .40) * (.52 + .12 * tw), rgb(dark))
    for t in (bu, bv): c = over(c, band(t, .66, .72) * (.62 + .2 * tw), rgb(pale))
    return c


def shirt(seed=3, open_=False):
    """Kariertes Overshirt aus Flanell, geschlossen oder offen getragen"""
    rng = np.random.default_rng(seed); ed = (lambda y: np.interp(y, [43, 58, 80, 106], [2.4, 3.2, 4.3, 5.6])) if open_ else None
    B, S = top(1.7, 105.4, 105.4, (43.6, 6.4, 37.2), seed, ed); M = poly(*B, *S); u, v = turn(1.3); col = check(u, v)
    for s, p in zip((-1, 1), S): m = poly(p); a, b = turn(-s * 9, s * 24, 70); col = col * (1 - m[..., None]) + check(a + 1.1, b + 2, squeeze=.64) * m[..., None]
    F = [(s * 16, 62, s * 5, 88, 2.4, .7) for s in (-1, 1)] + [(-12, 60, -13, 102, 2.2, .6), (9, 74, 13, 103, 2.4, .7), (24, 66, 26, 78, 1.3, .8), (22, 80, 28, 88, 1.4, .9), (-25, 70, -23, 82, 1.4, .8), (-28, 86, -24, 96, 1.3, .8)]
    L = light(rng, M, F); dk = np.zeros((H, W), np.float32)
    for s in (-1, 1):
        dk += line([(s * 20.6, 44), (s * 18.6, 48.6), (s * 17.3, 57)], .35) * .5  # Armloch
        x = [s * a for a in (6.2, 13.0)]; pk = [(x[0], 53.6), (x[1], 53.6), (x[1], 61.6), ((x[0] + x[1]) / 2, 62.8), (x[0], 61.6)]; fl = [(x[0] - s * .3, 52.2), (x[1] + s * .3, 52.2), (x[1] + s * .3, 55.6), ((x[0] + x[1]) / 2, 56.8), (x[0] - s * .3, 55.6)]
        pm = poly(pk); a, b = turn(1.3 + s * .8, .6, 71.3); col = col * (1 - pm[..., None]) + check(a, b) * pm[..., None]; dk += line(pk + pk[:1], .22) * .45 + line(fl + fl[:1], .26) * .6
        y1 = [tab(ARM_O, 100) + 1.2, tab(ARM_I, 101) - .8]; dk += line([(s * y1[0], 100), (s * y1[1], 101)], .25) * .5
        e = (lambda y: ed(y) + 3.0) if ed else (lambda y: 1.6); dk += line([(s * e(y), y) for y in range(45, 106, 4)], .16) * .4
    dk += line([(-40, 103.6), (40, 103.6)], .16) * .35 * poly(*B)
    if not open_: dk += line([(0, 44), (0, 105)], .22) * .6
    for y in (50, 59, 68, 77, 86, 95): x = -(ed(y) + 1.4) if ed else 0; r = np.hypot((X - x) / .7, Y - y); m = np.clip((.62 - r) * 5, 0, 1); col = over(col, m, rgb('#3A2C22')); dk += np.clip(1 - np.abs(r - .7) * 4, 0, 1) * .4
    for s in (-1, 1):  # Kragen
        q = [(s * 5.4, 34.4), (s * 8.6, 38.4), (s * (7.8 if open_ else 5.2), 47.6), (s * (3.2 if open_ else .4), 44.4)]; m = poly(q); a, b = turn(s * 28, s * 5, 40); col = col * (1 - m[..., None]) + check(a, b) * m[..., None]; M = np.maximum(M, m); dk += line(q + q[:1], .3) * .7
    return finish(rng, col * (1 - np.clip(dk, 0, .8))[..., None], L, M)


def ringel(seed=11):
    """T-Shirt mit dunklen Ringeln, dunkler Bund am Hals, kleiner Fleck auf der Brust"""
    rng = np.random.default_rng(seed); B, S = top(.5, 100.8, 61.4, (44.2, 7.2, 38.2), seed); M = poly(*B, *S); cream, navy = rgb('#EFE7D6'), rgb('#2B3A55')
    f = lambda v: np.clip((.55 - np.abs(np.mod(v, 3.4) - 1.7)) * 9 + .5, 0, 1); u, v = turn(-.8); v = v + noise(rng, 12) * .22; col = over(np.broadcast_to(cream, (H, W, 3)).copy(), f(v), navy)
    for s, p in zip((-1, 1), S): m = poly(p); a, b = turn(-s * 13, s * 22, 52); col = col * (1 - m[..., None]) + over(np.broadcast_to(cream, (H, W, 3)).copy(), f(b + .9), navy) * m[..., None]
    nk = smooth([(-7.2, 38.2), (-6.2, 41.3), (-3.6, 43.6), (0, 44.2), (3.6, 43.6), (6.2, 41.3), (7.2, 38.2)]); col = over(col, line(nk, 3.2), navy); dk = line([(x * 1.2, y + 1.7) for x, y in nk], .2) * .4
    for s in (-1, 1): dk += line([(s * 21, 44), (s * 18.6, 48.6), (s * 17.3, 57)], .3) * .45 + line([(s * 26, 60), (s * 17, 62.2)], .16) * .35
    dk += line([(-40, 99.2), (40, 99.2)], .16) * .3 * poly(*B); col = over(col, np.clip((1.3 - np.hypot(X - 8, Y - 54)) * 4, 0, 1), rgb('#B4552D'))
    F = [(-13, 60, -5, 92, 2.6, .8), (12, 58, 6, 80, 2.2, .7), (2, 70, 9, 99, 2.6, .7), (-15, 80, -9, 99, 2, .5)]; return finish(rng, col * (1 - np.clip(dk, 0, .8))[..., None], light(rng, M, F, .8, (1.02, 1, .96)), M)


def jeans(seed=21, short=False):
    """Blaue Jeans mit Waschung, hellen Oberschenkeln und Quetschfalten"""
    rng = np.random.default_rng(seed); end = 137 if short else 189.6; L_, P = [], []
    for s in (-1, 1):
        w = wob(seed + s, .5); k = 1.1 if short else 0; o = [(tab(LEG_O, y) + w(y) + k * (y - 85) / 40, y) for y in np.arange(85, end, 4)] + [(tab(LEG_O, end) + k, end)]; i = [(tab(LEG_I, y) + w(y + 30) * .4 - k * (y - 100) / 60, y) for y in np.arange(end, 109, -4)]; P.append([(s * x, y) for x, y in o + i + [(0, 108.6), (0, 85)]])
    M = poly(*P); fine = np.sin((X * .9 + Y) * 2 * np.pi / .30) * .5 + .5; fade = sum(np.exp(-((X - s * 9.6) / 4.4) ** 2 - ((Y - 122) / 24) ** 2) for s in (-1, 1)) * (.75 + .25 * noise(rng, 3)); warp = noise(rng, .35, 14)
    wh = sum(line([(s * 5, 104 + d), (s * 13, 100 + d * 1.6)], .8) for s in (-1, 1) for d in (0, 3, 6)); a = np.clip(.12 + fade * .62 + soft(wh, .5) * .22 + warp * .07 + noise(rng, 11) * .05, 0, 1)
    col = over(np.broadcast_to(rgb('#26364F'), (H, W, 3)).copy(), a, rgb('#8FA6C4')); col = over(col, fine * .10, rgb('#C9D4E2')); dk = np.zeros((H, W), np.float32); st = np.zeros((H, W), np.float32)
    for s in (-1, 1): st += line([(s * 5.5, 88.8), (s * 8, 92.4), (s * 13, 93.6), (s * 18, 94)], .14) + line([(s * tab(LEG_O, y) - s * 1.0, y) for y in range(96, int(end), 6)], .10) * .6; dk += line([(s * 5.5, 88.2), (s * 8, 91.8), (s * 13, 93), (s * 18, 93.4)], .3) * .5
    dk += line([(0, 89), (0, 108)], .25) * .55 + line([(-40, 88.6), (40, 88.6)], .22) * .5 * M; st += line([(2.0, 89), (2.0, 100), (1.2, 103), (0, 104.6)], .14) + line([(-40, 89.2), (40, 89.2)], .12) * M + line([(-40, end - 1.6), (40, end - 1.6)], .14) * M
    col = over(col, np.clip(st, 0, 1) * .8, rgb('#C08A4E')); col = over(col, np.clip((.85 - np.hypot(X - .2, Y - 86.8)) * 5, 0, 1), rgb('#A79B86'))
    F = [(s * 5, 110, s * 15, 106, 1.5, .7) for s in (-1, 1)] + ([] if short else [(5, 141, 15, 144, 1.4, .9), (6, 147, 15, 148, 1.3, .8), (-15, 143, -5, 146, 1.4, .9), (-15, 149, -6, 150, 1.3, .7), (6, 176, 15, 180, 1.4, .7), (-14, 172, -6, 177, 1.4, .7), (-15, 183, -6, 184, 1.2, .8)]); return finish(rng, col * (1 - np.clip(dk, 0, .8))[..., None], light(rng, M, F, .9), M)


def glatt(seed, farbe, art, faden='webe', offen=False):
    """Einfarbige Oberteile. art: tee, hemd (Innenseite des Kragens mit Etikett zu sehen), strick (Bündchen), rolli, jacke (Strickjacke)"""
    rng = np.random.default_rng(seed); kurz = art == 'tee'; ed = (lambda y: np.interp(y, [43, 58, 80, 106], [1.6, 2.6, 3.8, 4.6])) if offen else None
    hem, end, e = (100.6, 61.4, .4) if kurz else (105.2 if art == 'hemd' else 101.8, 105.2, .7 if art == 'hemd' else 1.3); neck = {'tee': (44.2, 7.0, 38.2), 'strick': (44.6, 7.2, 38.4), 'rolli': (42.4, 7.4, 38.6), 'jacke': (62.0, 7.2, 38.2)}.get(art, (43.8, 6.2, 37.4))
    B, S = top(e, hem, end, neck, seed, ed, 2.6 if art == 'hemd' else 0); M = poly(*B, *S); c = rgb(farbe); col = np.broadcast_to(c, (H, W, 3)).copy(); dk = np.zeros((H, W), np.float32); hell = np.clip(c * 1.25 + .08, 0, 1)
    u, v = turn(rng.uniform(-1.5, 1.5)); f = {'webe': np.sin(u * 2 * np.pi / .24) * np.sin(v * 2 * np.pi / .24) * .5 + .5, 'strick': (np.sin(u * 2 * np.pi / .55) * .5 + .5) * (.7 + .3 * np.sin(v * 2 * np.pi / .4)), 'rippe': np.sin(u * 2 * np.pi / 1.1) * .5 + .5}[faden]; col = over(col, f * (.16 if faden == 'webe' else .30), hell); col = over(col, np.clip(noise(rng, 7) * .5 + .5, 0, 1) * .08, hell)
    for s in (-1, 1):
        dk += line([(s * 21, 44), (s * 18.6, 48.6), (s * 17.3, 57)], .3) * .4
        if art == 'hemd': dk += line([(s * (tab(ARM_O, 99) + .6), 99), (s * (tab(ARM_I, 100) - .4), 100)], .2) * .45
        if art in ('strick', 'rolli', 'jacke'): dk += line([(s * (tab(ARM_O, 99.4) + 1.2), 99.4), (s * (tab(ARM_I, 100.4) - .8), 100.4)], .3) * .5
    if art in ('strick', 'rolli', 'jacke'): dk += line([(-40, 97.4), (40, 97.4)], .3) * .5 * poly(*B) + (np.sin(X * 2 * np.pi / .7) * .5 + .5) * .16 * ((Y > 97.4) | (Y > 100) & (np.abs(X) > 20))
    if art in ('tee', 'strick'):
        n, x0, y0 = neck; nk = smooth([(-x0, y0), (-x0 * .87, n - (n - y0) * .5), (-x0 * .5, n - (n - y0) * .1), (0, n), (x0 * .5, n - (n - y0) * .1), (x0 * .87, n - (n - y0) * .5), (x0, y0)]); dk += line([(x * 1.22, y + 1.9) for x, y in nk], .22) * .5
    if art == 'rolli':
        q = [(-6.4, 32.2), (6.4, 32.2), (7.8, 41.6), (4, 43.4), (-4, 43.4), (-7.8, 41.6)]; m = poly(q); M = np.maximum(M, m); dk += line(q + q[:1], .3) * .6 + m * (np.sin(X * 2 * np.pi / .7) * .5 + .5) * .16 + line([(-7, 36.4), (7, 36.4)], .3) * .35
    if art == 'hemd':
        dk += line([(-40, 102.8), (40, 102.8)], .14) * .25 * poly(*B)
        if not offen: dk += line([(1.6, 44), (1.6, 105)], .16) * .35 + line([(-1.6, 44), (-1.6, 105)], .16) * .35
        for y in (49, 58, 67, 76, 85, 94): x = -(ed(y) + 1.2) if ed else 0; col = over(col, np.clip((.5 - np.hypot((X - x) / .7, Y - y)) * 6, 0, 1), rgb('#E9E4D8'))
        if not offen:  # Innenseite hinten, dunkler, mit Etikett
            q = [(-5.6, 35.4), (5.6, 35.4), (6.4, 38), (1.2, 45.4), (-1.2, 45.4), (-6.4, 38)]; m = poly(q); M = np.maximum(M, m); col = over(col, m, np.clip(c * .62, 0, 1)); lb = poly([(-2.2, 37), (2.2, 37), (2.2, 39.4), (-2.2, 39.4)]); col = over(col, lb, rgb('#1B1B1E')); dk += line([(-5.6, 40), (0, 42), (5.6, 40)], .2) * .4
        for s in (-1, 1): q = [(s * 5.6, 34.8), (s * 8.4, 38.2), (s * (7.6 if offen else 5.8), 48.0), (s * (2.8 if offen else .5), 44.0)]; m = poly(q); M = np.maximum(M, m); col = over(col, m, np.clip(c * 1.03, 0, 1)); dk += line(q + q[:1], .28) * .6
    if art == 'jacke':
        for s in (-1, 1): k = [(s * 7.2, 38.2), (s * 4.2, 50), (s * 1.0, 62), (s * 1.0, 101)] if not offen else [(s * 7.2, 38.2)] + [(s * ed(y), y) for y in range(46, 102, 6)]; dk += line([(x + s * 2.2, y) for x, y in k], .22) * .45
        for y in (66, 73.4, 80.8, 88.2, 95.6): x = -(ed(y) + 1.2) if ed else 0; col = over(col, np.clip((.7 - np.hypot((X - x) / .7, Y - y)) * 5, 0, 1), rgb('#3A2C22'))
    F = [(-13, 60, -5, 92, 2.6, .8), (12, 58, 6, 80, 2.2, .7), (2, 70, 9, 99, 2.6, .7), (-15, 80, -9, 99, 2, .5)] + ([] if kurz else [(24, 66, 26, 78, 1.3, .8), (22, 80, 28, 88, 1.4, .9), (-25, 70, -23, 82, 1.4, .8), (-28, 86, -24, 96, 1.3, .8)])
    return finish(rng, col * (1 - np.clip(dk, 0, .8))[..., None], light(rng, M, F, .8), M)


def chino(seed=33, farbe='#C9B389'):
    """Helle Stoffhose mit schrägen Taschen"""
    rng = np.random.default_rng(seed); P = []
    for s in (-1, 1): w = wob(seed + s, .4); o = [(tab(LEG_O, y) + w(y), y) for y in np.arange(85, 189.6, 4)] + [(tab(LEG_O, 189.6), 189.6)]; i = [(tab(LEG_I, y) + w(y + 30) * .4, y) for y in np.arange(189.6, 109, -4)]; P.append([(s * x, y) for x, y in o + i + [(0, 108.6), (0, 85)]])
    M = poly(*P); col = np.broadcast_to(rgb(farbe), (H, W, 3)).copy(); col = over(col, (np.sin((X + Y) * 2 * np.pi / .26) * .5 + .5) * .12, rgb('#F2E6CC')); dk = line([(0, 89), (0, 108)], .22) * .5 + line([(-40, 88.6), (40, 88.6)], .2) * .45 * M
    for s in (-1, 1): dk += line([(s * 9.4, 88.6), (s * 15.8, 97)], .2) * .55
    F = [(s * 5, 110, s * 15, 106, 1.5, .6) for s in (-1, 1)] + [(5, 141, 15, 144, 1.4, .7), (-15, 143, -5, 146, 1.4, .7), (6, 176, 15, 180, 1.4, .6), (-14, 172, -6, 177, 1.4, .6)]; return finish(rng, col * (1 - np.clip(dk, 0, .8))[..., None], light(rng, M, F, .8), M)


FOTOS = {'hemd': ('lang', lambda: glatt(41, '#A9C0DC', 'hemd')), 'hemd-offen': ('lang', lambda: glatt(41, '#A9C0DC', 'hemd', offen=True)), 'weiss': ('kurz', lambda: glatt(43, '#ECEAE4', 'tee')), 'schwarz': ('kurz', lambda: glatt(45, '#1D1E22', 'tee')), 'strick': ('lang', lambda: glatt(47, '#27324A', 'strick', 'strick')), 'rolli': ('lang', lambda: glatt(49, '#8C7A62', 'rolli', 'rippe')), 'jacke': ('lang', lambda: glatt(51, '#5D6248', 'jacke', 'strick')), 'jacke-offen': ('lang', lambda: glatt(51, '#5D6248', 'jacke', 'strick', True)), 'chino': ('hose', chino),
         'overshirt': ('lang', shirt), 'overshirt-offen': ('lang', lambda: shirt(open_=True)), 'ringel': ('kurz', ringel), 'jeans': ('hose', jeans), 'shorts': ('shorts', lambda: jeans(27, True))}


def webp(name):
    b = io.BytesIO(); FOTOS[name][1]().save(b, 'WEBP', quality=88); return b.getvalue()


if __name__ == '__main__':
    out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/figur3d/fotos'); out.mkdir(parents=True, exist_ok=True)
    for n in FOTOS: d = webp(n); (out / f'{n}.webp').write_bytes(d); print(n, FOTOS[n][0], round(len(d) / 1024), 'KB')
