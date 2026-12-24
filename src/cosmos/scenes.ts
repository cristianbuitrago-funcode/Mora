/** Posición de un astro: centro en fracción de pantalla, diámetro en fracción de la altura y opacidad. */
export interface Body { x: number; y: number; s: number; o: number }
export interface SceneDef {
  sky: [string, string]; nebula: [number, number, number]; stars: number;
  ocean: Body; gas: Body; moon: Body; molecules: number; sky_lines: number; orbits: number;
}
export type SceneName = 'espacio' | 'astronomia' | 'quimica' | 'tiempo' | 'lectura' | 'horizonte';
const b = (x: number, y: number, s: number, o = 1): Body => ({ x, y, s, o });

const wide: Record<SceneName, SceneDef> = {
  espacio: { sky: ['#030818', '#07173a'], nebula: [1, 0.35, 0], stars: 1, ocean: b(0.84, 0.56, 1.06), gas: b(1.15, -0.1, 0.12, 0), moon: b(0.565, 0.23, 0.13), molecules: 0, sky_lines: 0, orbits: 0 },
  astronomia: { sky: ['#030719', '#0a1c49'], nebula: [0.2, 1, 0], stars: 1, ocean: b(0.08, 1.2, 0.3, 0), gas: b(0.9, 0.34, 0.86), moon: b(0.67, 0.68, 0.11), molecules: 0, sky_lines: 1, orbits: 0 },
  quimica: { sky: ['#03101d', '#062c3c'], nebula: [0.25, 0, 1], stars: 0.45, ocean: b(1.3, 1.1, 0.4, 0), gas: b(1.2, -0.2, 0.3, 0), moon: b(1.2, 0.2, 0.05, 0), molecules: 1, sky_lines: 0, orbits: 0 },
  tiempo: { sky: ['#030818', '#0a2145'], nebula: [0.5, 0.5, 0], stars: 0.8, ocean: b(1.2, 1.2, 0.5, 0), gas: b(1.3, -0.3, 0.3, 0), moon: b(0.86, 0.36, 0.46), molecules: 0, sky_lines: 0, orbits: 1 },
  lectura: { sky: ['#050d22', '#0a1b3a'], nebula: [0.35, 0.15, 0], stars: 0.55, ocean: b(1.02, 0.1, 0.34, 0.85), gas: b(1.3, -0.3, 0.3, 0), moon: b(-0.1, 0.3, 0.1, 0), molecules: 0, sky_lines: 0, orbits: 0 },
  horizonte: { sky: ['#030818', '#082448'], nebula: [0.6, 0.2, 0.2], stars: 1, ocean: b(0.74, 1.5, 1.9), gas: b(1.2, -0.2, 0.2, 0), moon: b(0.86, 0.26, 0.1), molecules: 0, sky_lines: 0, orbits: 0 },
};
/** En vertical los astros suben a la esquina para no quedar detrás del texto. */
const tall: Partial<Record<SceneName, Partial<SceneDef>>> = {
  espacio: { ocean: b(0.86, 0.17, 0.44), moon: b(0.24, 0.17, 0.075) },
  astronomia: { gas: b(0.98, 0.16, 0.42), moon: b(0.42, 0.13, 0.05) },
  tiempo: { moon: b(0.92, 0.14, 0.26) },
  lectura: { ocean: b(1.04, 0.04, 0.2, 0.85) },
  horizonte: { ocean: b(0.5, 1.2, 1.05), moon: b(0.84, 0.16, 0.06) },
};
export const sceneFor = (n: SceneName, portrait: boolean): SceneDef => (portrait ? { ...wide[n], ...tall[n] } : wide[n]);

// Estrellas reales: [ascensión recta en horas, declinación en grados], y las líneas que las unen.
type Fig = { stars: [number, number][]; lines: [number, number][] };
const figures: Record<string, Fig> = {
  orion: {
    stars: [[5.919, 7.41], [5.418, 6.35], [5.533, -0.3], [5.604, -1.2], [5.679, -1.94], [5.242, -8.2], [5.796, -9.67], [5.586, 9.93]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [2, 5], [5, 6], [6, 4], [0, 7], [7, 1]],
  },
  osaMayor: {
    stars: [[11.062, 61.75], [11.031, 56.38], [11.897, 53.69], [12.257, 57.03], [12.9, 55.96], [13.399, 54.93], [13.792, 49.31]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
  },
};
export const constellations = Object.values(figures).map((f) => {
  const mid = f.stars.reduce((a, s) => a + s[1], 0) / f.stars.length;
  const p = f.stars.map(([ra, dec]) => [-ra * 15 * Math.cos((mid * Math.PI) / 180), -dec]);
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), k = Math.max(w, h);
  return { pts: p.map(([x, y]) => [(x - Math.min(...xs) - w / 2) / k, (y - Math.min(...ys) - h / 2) / k]), lines: f.lines };
});

// Moléculas con geometría real (ångström): [elemento, x, y, z] y enlaces.
type Atom = ['C' | 'H' | 'O' | 'N', number, number, number];
export interface Molecule { atoms: Atom[]; bonds: [number, number, number][] }
const deg = Math.PI / 180;
const t = 1.087 / Math.sqrt(3);
const ring = (r: number, el: 'C' | 'H'): Atom[] => Array.from({ length: 6 }, (_, i) => [el, r * Math.cos(i * 60 * deg), r * Math.sin(i * 60 * deg), 0]);
const nh = 1.012, a = 68.2 * deg;
export const molecules: Molecule[] = [
  { atoms: [...ring(1.39, 'C'), ...ring(2.48, 'H')], bonds: Array.from({ length: 6 }, (_, i) => [[i, (i + 1) % 6, i % 2 ? 1 : 2], [i, i + 6, 1]] as [number, number, number][]).flat() },
  { atoms: [['O', 0, 0, 0], ['H', 0.958 * Math.sin(52.25 * deg), 0.958 * Math.cos(52.25 * deg), 0], ['H', -0.958 * Math.sin(52.25 * deg), 0.958 * Math.cos(52.25 * deg), 0]], bonds: [[0, 1, 1], [0, 2, 1]] },
  { atoms: [['C', 0, 0, 0], ['H', t, t, t], ['H', -t, -t, t], ['H', -t, t, -t], ['H', t, -t, -t]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] },
  { atoms: [['C', 0, 0, 0], ['O', 1.16, 0, 0], ['O', -1.16, 0, 0]], bonds: [[0, 1, 2], [0, 2, 2]] },
  { atoms: [['N', 0, 0, 0], ...[0, 120, 240].map((q) => ['H', nh * Math.sin(a) * Math.cos(q * deg), nh * Math.sin(a) * Math.sin(q * deg), nh * Math.cos(a)] as Atom)], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] },
];
