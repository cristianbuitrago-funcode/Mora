"""Genera el arte espacial procedural (sin fotos de terceros). Uso: python3 scripts/generate-cosmos.py
Requiere numpy y pillow. Solo hace falta si se quiere cambiar el arte."""
import numpy as np
from pathlib import Path
from PIL import Image
OUT = Path(__file__).resolve().parent.parent / 'public' / 'cosmos'

def noise3(x, y, z, seed):
    g = np.random.default_rng(seed).random((64, 64, 64))
    xi, yi, zi = (np.floor(v).astype(int) for v in (x, y, z))
    f = [v - np.floor(v) for v in (x, y, z)]
    u, v, w = (t * t * t * (t * (t * 6 - 15) + 10) for t in f)
    r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                r = r + g[(xi + a) % 64, (yi + b) % 64, (zi + c) % 64] * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
    return r

def fbm(x, y, z, seed, octaves=6):
    s, a, t = 0, .5, 0
    for o in range(octaves):
        s = s + a * noise3(x * 2**o + 7 * o, y * 2**o + 3 * o, z * 2**o, seed + o); t += a; a *= .52
    return s / t

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def ramp(t, stops):
    t = np.clip(t, 0, 1); p = [s[0] for s in stops]
    return np.stack([np.interp(t, p, [s[1][i] for s in stops]) for i in range(3)], -1)

def save(rgb, a, name, q=82):
    im = np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)])
    Image.fromarray((im * 255).astype('uint8'), 'RGBA').save(OUT / name, quality=q, method=6, alpha_quality=88)

def planet(name, size, kind, light=(-.62, -.5, .6), atmo=(.3, .8, .95), seed=1):
    pad = 1.16
    c = (np.arange(size) + .5) / size * 2 * pad - pad
    X, Y = np.meshgrid(c, c); R = np.sqrt(X**2 + Y**2)
    Z = np.sqrt(np.clip(1 - R**2, 0, 1))
    tilt = .38
    x, y = X * np.cos(tilt) - Y * np.sin(tilt), X * np.sin(tilt) + Y * np.cos(tilt)
    L = np.array(light) / np.linalg.norm(light)
    nx, ny, nz = X, Y, Z; spec = 0
    if kind == 'gas':
        w = fbm(x * 2 + 5, y * 3 + 5, Z * 2 + 5, seed)
        lat = y + (w - .5) * .16
        bands = .5 + .28 * np.sin(lat * 13) + .16 * np.sin(lat * 29 + 1) + .3 * (fbm(x * 2.4 + 9, lat * 13 + 20, Z * 2.4 + 9, seed + 9) - .5)
        col = ramp(bands, [(0, (.03, .13, .27)), (.35, (.06, .33, .48)), (.6, (.2, .58, .66)), (.82, (.55, .82, .84)), (1, (.88, .96, .95))])
    elif kind == 'ocean':
        h = fbm(x * 1.7 + 12, y * 1.7 + 12, Z * 1.7 + 12, seed, 7)
        land = ss(.51, .545, h)[..., None]
        sea = ramp(ss(.3, .52, h), [(0, (.01, .06, .17)), (1, (.03, .3, .44))])
        soil = ramp(ss(.52, .72, h), [(0, (.13, .32, .31)), (.5, (.34, .42, .36)), (1, (.8, .84, .82))])
        col = sea * (1 - land) + soil * land
        cl = ss(.5, .72, fbm(x * 2.2 + 30, y * 4.2 + 30, Z * 2.2 + 30, seed + 20, 7))[..., None]
        col = col * (1 - cl * .85) + np.array([.9, .96, 1]) * cl * .85
        H = np.clip(X * L[0] + Y * L[1] + Z * (L[2] + 1), 0, None) / np.sqrt(2 + 2 * L[2])
        spec = (H ** 60 * .5)[..., None] * (1 - land) * (1 - cl)
    else:
        def ht(a, b, d):
            h = fbm(a * 3 + 9, b * 3 + 9, d * 3 + 9, seed, 6) * .55
            rng = np.random.default_rng(seed)
            for _ in range(75):
                v = rng.normal(size=3); v /= np.linalg.norm(v); r = rng.uniform(.03, .2) ** 1.25
                q = np.sqrt((a - v[0])**2 + (b - v[1])**2 + (d - v[2])**2) / r
                h = h + r * .8 * (np.where(q < 1, q**2 - 1, 0) * .7 + .35 * np.exp(-((q - 1) / .14)**2))
            return h
        h = ht(x, y, Z)
        gy, gx = np.gradient(h, c[1] - c[0]); k = .75
        nx, ny = X - gx * k * Z, Y - gy * k * Z; n = np.sqrt(nx**2 + ny**2 + nz**2) + 1e-6
        nx, ny, nz = nx / n, ny / n, nz / n
        col = ramp(ss(.12, .42, h), [(0, (.2, .25, .34)), (.6, (.47, .53, .6)), (1, (.76, .81, .85))])
    d = nx * L[0] + ny * L[1] + nz * L[2]
    lit = ss(-.12, .95, d) * 1.18 + .012
    limb = (.35 + .65 * Z**.45)
    rgb = col * (lit * limb)[..., None] + spec
    g = X * L[0] + Y * L[1] + Z * L[2]
    rgb = rgb + np.array(atmo) * ((1 - Z)**3 * ss(-.25, .7, g) * (.25 if kind == 'rock' else .85))[..., None]
    e = 2 * pad / size
    body = ss(1 + e, 1 - e, R)
    side = ss(-.55, .8, (X * L[0] + Y * L[1]) / np.maximum(R, 1e-6))
    halo = np.exp(-np.clip(R - 1, 0, None) / .045) * ss(1.155, 1.02, R) * side * (.12 if kind == 'rock' else .6)
    a = body + (1 - body) * halo
    save(rgb * body[..., None] + np.array(atmo) * (1 - body)[..., None], a, name)

def nebula(name, stops, seed, w=800, h=550):
    X, Y = np.meshgrid(np.linspace(0, 3.2, w), np.linspace(0, 2.2, h)); z = np.full_like(X, 3.1)
    q = fbm(X + 4, Y + 4, z, seed, 5); r = fbm(X + 9 + q * 2, Y + 2 + q * 2, z, seed + 5, 6)
    f = fbm(X + 3 + r * 1.7, Y + 7 + q * 1.5, z, seed + 11, 7)
    lo, hi = np.percentile(f, [28, 99.7]); f = np.clip((f - lo) / (hi - lo), 0, 1)
    lo, hi = np.percentile(r, [10, 90]); r = np.clip((r - lo) / (hi - lo), 0, 1)
    dens = f ** 1.25 * (.3 + .7 * r)
    fil = 1 - np.abs(fbm(X * 1.6 + r + 20, Y * 1.6 + 15, z, seed + 21, 7) - .5) * 9  # filamentos
    dens = np.clip(dens * (.82 + .3 * np.clip(fil, 0, 1)), 0, 1)
    col = ramp(dens, stops)
    ex = np.minimum(np.linspace(0, 1, w), np.linspace(1, 0, w)); ey = np.minimum(np.linspace(0, 1, h), np.linspace(1, 0, h))
    # RGB opaco sobre negro: en CSS se compone con mix-blend-mode: screen (sin bandas de alfa)
    m = np.clip(dens * 1.5, 0, 1) * np.outer(ss(0, .45, ey), ss(0, .45, ex))
    rgb = np.clip(col * m[..., None] * 1.05, 0, 1) * 255 + np.random.default_rng(1).random((h, w, 1)) - .5
    Image.fromarray(np.clip(rgb, 0, 255).astype('uint8'), 'RGB').save(OUT / name, quality=80, method=6)

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(4) as ex:  # cada pieza es independiente
        jobs = [
            ex.submit(planet, 'planeta-oceanico.webp', 1100, 'ocean', seed=41),
            ex.submit(planet, 'gigante-gaseoso.webp', 900, 'gas', seed=8),
            ex.submit(planet, 'luna.webp', 480, 'rock', atmo=(.6, .75, .9), seed=3),
            ex.submit(nebula, 'nebulosa-cian.webp', [(0, (.01, .06, .16)), (.35, (.03, .24, .42)), (.65, (.12, .56, .66)), (1, (.8, 1, .98))], 77 + 146),
            ex.submit(nebula, 'nebulosa-marina.webp', [(0, (.01, .04, .16)), (.4, (.06, .15, .42)), (.7, (.2, .4, .74)), (1, (.72, .84, 1))], 77),
            ex.submit(nebula, 'nebulosa-turquesa.webp', [(0, (.0, .07, .13)), (.4, (.01, .28, .33)), (.7, (.1, .6, .55)), (1, (.76, 1, .9))], 140),
        ]
        for j in jobs: j.result()
