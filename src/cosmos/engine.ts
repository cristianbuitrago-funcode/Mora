import { constellations, molecules, sceneFor, type Body, type SceneDef, type SceneName } from './scenes';

type Mode = 'full' | 'lite' | 'still';
const KEY = 'aq-animaciones';
export const motionPref = {
  get: (): 'on' | 'off' | null => { try { return localStorage.getItem(KEY) as 'on' | 'off' | null; } catch { return null; } },
  set: (v: 'on' | 'off') => { try { localStorage.setItem(KEY, v); } catch { /* sin almacenamiento */ } dispatchEvent(new Event('aq-motion')); },
};
export function detectMode(): Mode {
  const pref = motionPref.get();
  if (pref === 'off' || (pref !== 'on' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return 'still';
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (n.deviceMemory ?? 8) <= 3 || (n.hardwareConcurrency ?? 8) <= 3 || n.connection?.saveData ? 'lite' : 'full';
}

const BODIES = ['ocean', 'gas', 'moon'] as const;
/** Profundidad: fracción del desplazamiento de la página que sigue cada astro. */
const DEPTH = { ocean: 0.26, gas: 0.2, moon: 0.42 };
const NEB_DEPTH = [0.05, 0.08, 0.06];
const STAR_DEPTH = [0.03, 0.09, 0.2];
const ATOM: Record<string, [string, string, number]> = { C: ['#8fb4cf', '#1b3a57', 0.36], H: ['#f2fbff', '#6f9db5', 0.23], O: ['#8df0ee', '#0b7a8b', 0.34], N: ['#a9c4ff', '#2b4fae', 0.34] };
// [molécula, x, y, escala en px/Å (relativa), profundidad, giro]
const PLACED = [[0, 0.8, 0.36, 1.35, 0.3, 0.21], [1, 0.58, 0.74, 1.1, 0.42, -0.3], [2, 0.93, 0.8, 0.95, 0.2, 0.26], [3, 0.62, 0.16, 0.7, 0.14, 0.18], [4, 0.36, 0.9, 0.6, 0.1, -0.22]];

type State = Omit<SceneDef, 'sky'>;
const clone = (s: SceneDef): State => ({ nebula: [...s.nebula], stars: s.stars, ocean: { ...s.ocean }, gas: { ...s.gas }, moon: { ...s.moon }, molecules: s.molecules, sky_lines: s.sky_lines, orbits: s.orbits });

export class Cosmos {
  private ctx: CanvasRenderingContext2D;
  private bodies: Record<(typeof BODIES)[number], HTMLElement>;
  private nebs: HTMLElement[];
  private stars: { x: number; y: number; r: number; l: number; p: number; c: string }[] = [];
  private sprites: Record<string, HTMLCanvasElement> = {};
  private name: SceneName = 'espacio';
  private target: SceneDef;
  private cur: State;
  private w = 0; private h = 0; private portrait = false;
  private scroll = 0; private origin = 0; private originTo = 0; private px = 0; private py = 0; private tx = 0; private ty = 0;
  private warp = 0; private raf = 0; private last = 0; private busyUntil = 0; private slow = 0;
  private off = new AbortController();

  constructor(private root: HTMLElement, private canvas: HTMLCanvasElement, private mode: Mode) {
    this.ctx = canvas.getContext('2d')!;
    this.nebs = [...root.querySelectorAll<HTMLElement>('.nebula')];
    this.bodies = Object.fromEntries(BODIES.map((k) => [k, root.querySelector<HTMLElement>('.body-' + k)!])) as typeof this.bodies;
    this.target = sceneFor('espacio', false);
    this.cur = clone(this.target);
    for (const [k, [hi, lo]] of Object.entries(ATOM)) this.sprites[k] = sphere(hi, lo);
    this.resize();
    this.cur = clone(this.target);
    const o = { passive: true, signal: this.off.signal };
    addEventListener('resize', () => this.resize(), o);
    addEventListener('scroll', () => this.wake(500), o);
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.wake(300)), o);
    if (mode === 'full' && matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => { this.tx = e.clientX / this.w - 0.5; this.ty = e.clientY / this.h - 0.5; }, o);
    this.wake(1500);
  }
  destroy() { this.stop(); this.off.abort(); }

  private resize() {
    const w = innerWidth, h = innerHeight;
    // En Android la barra del navegador cambia la altura al desplazarse: se ignora ese cambio.
    if (w === this.w && Math.abs(h - this.h) < 130) return;
    this.w = w; this.h = h; this.portrait = w / h < 0.85;
    const dpr = Math.min(devicePixelRatio || 1, this.mode === 'full' ? 2 : 1.25);
    this.canvas.width = w * dpr; this.canvas.height = h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(420, Math.round((w * h) / (this.mode === 'full' ? 3600 : 7200)));
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    this.stars = Array.from({ length: n }, () => {
      const l = rnd() < 0.55 ? 0 : rnd() < 0.7 ? 1 : 2;
      return { x: rnd(), y: rnd(), l, r: (0.45 + rnd() * 0.65) * (1 + l * 0.38), p: rnd() * 6.28, c: rnd() < 0.16 ? '#9fe8f2' : rnd() < 0.1 ? '#ffe9cf' : '#eaf4ff' };
    });
    for (const k of BODIES) this.bodies[k].style.width = this.bodies[k].style.height = Math.round(h) + 'px';
    this.target = sceneFor(this.name, this.portrait);
    if (this.mode === 'still') this.cur = clone(this.target);
    this.wake(400);
  }

  /** travel = cambio de página: la cámara "viaja" y las estrellas se alargan un instante. */
  setScene(name: SceneName, originY = 0, travel = false) {
    if (name !== this.name || travel) {
      this.name = name; this.target = sceneFor(name, this.portrait);
      this.root.style.setProperty('--sky-a', this.target.sky[0]);
      this.root.style.setProperty('--sky-b', this.target.sky[1]);
    }
    this.originTo = originY;
    if (travel) { this.scroll = scrollY; this.origin = originY; if (this.mode === 'full') this.warp = 1; }
    if (this.mode === 'still') { this.cur = clone(this.target); this.draw(0); } else this.wake(3200);
  }

  private wake(msBusy: number) {
    this.busyUntil = Math.max(this.busyUntil, performance.now() + msBusy);
    if (!this.raf && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }
  private stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  private tick = (now: number) => {
    this.raf = 0;
    const busy = now < this.busyUntil;
    const dt = now - this.last;
    // Con solo el parpadeo ambiental basta con ~30 fps.
    if (!busy && this.mode === 'full' && dt < 30) { this.raf = requestAnimationFrame(this.tick); return; }
    this.last = now;
    if (busy && dt < 200) {
      this.slow = this.slow * 0.96 + (dt > 34 ? 0.04 : 0);
      if (this.slow > 0.6 && this.mode === 'full') { this.mode = 'lite'; this.w = 0; this.resize(); this.root.dataset.mode = 'lite'; }
    }
    this.step(this.mode === 'still' ? 1 : 1 - Math.exp(-Math.min(dt, 250) / 520), 1 - Math.exp(-Math.min(dt, 250) / 90));
    this.draw(now);
    if (busy || this.mode === 'full') this.raf = requestAnimationFrame(this.tick);
  };

  private step(k: number, ks: number) {
    const c = this.cur, t = this.target, mix = (a: number, b: number) => a + (b - a) * k;
    for (const n of BODIES) for (const p of ['x', 'y', 's', 'o'] as (keyof Body)[]) c[n][p] = mix(c[n][p], t[n][p]);
    c.nebula = c.nebula.map((v, i) => mix(v, t.nebula[i])) as State['nebula'];
    for (const p of ['stars', 'molecules', 'sky_lines', 'orbits'] as const) c[p] = mix(c[p], t[p]);
    this.scroll += (scrollY - this.scroll) * ks;
    this.px += (this.tx - this.px) * k; this.py += (this.ty - this.py) * k;
    this.origin += (this.originTo - this.origin) * k;
    this.warp *= 1 - k * 0.9; if (this.warp < 0.004) this.warp = 0;
  }

  private draw(now: number) {
    const { ctx, w, h, cur: c } = this, still = this.mode === 'still';
    const local = still ? 0 : this.scroll - this.origin;
    for (const n of BODIES) {
      const b = c[n], el = this.bodies[n], d = DEPTH[n], vis = b.o > 0.02;
      el.style.visibility = vis ? 'visible' : 'hidden';
      if (!vis) continue;
      const x = b.x * w - h / 2 - this.px * 46 * d, y = b.y * h - h / 2 - local * d - this.py * 34 * d;
      el.style.opacity = b.o.toFixed(3);
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${b.s.toFixed(4)}) rotate(${still ? 0 : (local * 0.004).toFixed(2)}deg)`;
    }
    this.nebs.forEach((el, i) => {
      const o = c.nebula[i];
      el.style.visibility = o > 0.02 ? 'visible' : 'hidden';
      el.style.opacity = o.toFixed(3);
      const sway = still ? 0 : Math.sin(this.scroll / 900 + i) * 3;
      el.style.transform = `translate3d(${(-this.px * 14).toFixed(1)}px,${(-Math.max(-300, Math.min(local, 2400)) * NEB_DEPTH[i]).toFixed(1)}px,0) scale(${(1.08 + this.warp * 0.25).toFixed(3)}) rotate(${sway.toFixed(2)}deg)`;
    });

    ctx.clearRect(0, 0, w, h);
    const W = this.warp;
    for (const s of this.stars) {
      const x = s.x * w - this.px * 26 * (s.l + 1) * 0.5;
      let y = (s.y * h - (still ? 0 : this.scroll) * STAR_DEPTH[s.l]) % h; if (y < 0) y += h;
      ctx.globalAlpha = c.stars * (0.35 + s.l * 0.26) * (still ? 1 : 0.76 + 0.24 * Math.sin(now / 900 + s.p));
      if (W > 0.02) {
        const k = W * 0.34 * (s.l + 1) * 0.5;
        ctx.strokeStyle = s.c; ctx.lineWidth = s.r;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (x - w / 2) * k, y + (y - h / 2) * k); ctx.stroke();
      } else { ctx.fillStyle = s.c; ctx.fillRect(x - s.r / 2, y - s.r / 2, s.r * 1.25, s.r * 1.25); }
    }
    if (c.sky_lines > 0.02) this.drawConstellations(c.sky_lines, local);
    if (c.orbits > 0.02) this.drawOrbits(c.orbits, local, now);
    if (c.molecules > 0.02) this.drawMolecules(c.molecules, local, now);
    ctx.globalAlpha = 1;
  }

  private drawConstellations(o: number, local: number) {
    const { ctx, w, h } = this, size = Math.min(w, h) * (this.portrait ? 0.42 : 0.4);
    const at = this.portrait ? [[0.24, 0.3], [0.72, 0.62]] : [[0.55, 0.26], [0.42, 0.78]];
    constellations.forEach((f, i) => {
      const ox = at[i][0] * w - this.px * 20, oy = at[i][1] * h - local * 0.12;
      const p = f.pts.map(([x, y]) => [ox + x * size, oy + y * size]);
      ctx.globalAlpha = o * 0.3; ctx.strokeStyle = '#7fdbe8'; ctx.lineWidth = 1;
      ctx.beginPath(); for (const [a, b] of f.lines) { ctx.moveTo(p[a][0], p[a][1]); ctx.lineTo(p[b][0], p[b][1]); } ctx.stroke();
      ctx.globalAlpha = o * 0.95; ctx.fillStyle = '#eafcff';
      for (const [x, y] of p) { ctx.beginPath(); ctx.arc(x, y, 1.9, 0, 6.29); ctx.fill(); }
    });
  }

  private drawOrbits(o: number, local: number, now: number) {
    const { ctx, w, h } = this, m = this.cur.moon, x = m.x * w, y = m.y * h - local * DEPTH.moon, r = (m.s * h) / 2;
    ctx.strokeStyle = '#7fdbe8'; ctx.lineWidth = 1;
    [1.35, 1.75, 2.25].forEach((k, i) => {
      ctx.globalAlpha = o * (0.34 - i * 0.08);
      ctx.beginPath(); ctx.ellipse(x, y, r * k, r * k * 0.36, -0.42, 0, 6.29); ctx.stroke();
      const a = now / (7000 + i * 5200) + i * 2, ex = Math.cos(a) * r * k, ey = Math.sin(a) * r * k * 0.36, c = Math.cos(-0.42), s = Math.sin(-0.42);
      ctx.globalAlpha = o; ctx.fillStyle = '#c9f7fb';
      ctx.beginPath(); ctx.arc(x + ex * c - ey * s, y + ex * s + ey * c, 2.6, 0, 6.29); ctx.fill();
    });
  }

  private drawMolecules(o: number, local: number, now: number) {
    const { ctx, w, h } = this, unit = Math.min(w, h) * (this.portrait ? 0.062 : 0.068);
    for (const [id, x, y, s, depth, spin] of PLACED) {
      const m = molecules[id], cx = (this.portrait ? 0.12 + x * 0.85 : x) * w - this.px * 90 * depth, cy = y * h * (this.portrait ? 0.62 : 1) - local * depth * 1.4, u = unit * s;
      if (cy < -u * 5 || cy > h + u * 5) continue;
      const a = (now / 1000) * spin + id, b = 0.5 + Math.sin(now / 5200 + id) * 0.4 + local * 0.0006;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const p = m.atoms.map(([el, X, Y, Z]) => {
        const x1 = X * ca + Z * sa, z1 = -X * sa + Z * ca, y1 = Y * cb - z1 * sb, z2 = Y * sb + z1 * cb, k = 1 + z2 * 0.07;
        return { el, x: cx + x1 * u * k, y: cy + y1 * u * k, z: z2, k };
      });
      const alpha = o * (0.45 + depth * 1.25);
      ctx.globalAlpha = Math.min(1, alpha) * 0.75; ctx.strokeStyle = '#8fd3df';
      for (const [i, j, order] of m.bonds) {
        const A = p[i], B = p[j], L = Math.hypot(B.x - A.x, B.y - A.y) || 1, nx = (-(B.y - A.y) / L) * u * 0.09, ny = ((B.x - A.x) / L) * u * 0.09;
        ctx.lineWidth = Math.max(1, u * 0.075);
        ctx.beginPath();
        for (const q of order === 2 ? [-1, 1] : [0]) { ctx.moveTo(A.x + nx * q, A.y + ny * q); ctx.lineTo(B.x + nx * q, B.y + ny * q); }
        ctx.stroke();
      }
      ctx.globalAlpha = Math.min(1, alpha);
      for (const q of p.sort((A, B) => A.z - B.z)) { const r = ATOM[q.el][2] * u * q.k; ctx.drawImage(this.sprites[q.el], q.x - r, q.y - r, r * 2, r * 2); }
    }
  }
}

function sphere(hi: string, lo: string) {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const x = c.getContext('2d')!, g = x.createRadialGradient(34, 30, 3, 48, 48, 47);
  g.addColorStop(0, '#fff'); g.addColorStop(0.22, hi); g.addColorStop(0.92, lo); g.addColorStop(1, lo);
  x.fillStyle = g; x.beginPath(); x.arc(48, 48, 47, 0, 6.29); x.fill();
  return c;
}
