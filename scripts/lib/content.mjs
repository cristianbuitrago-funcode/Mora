// Fuente única de contenido para el prerenderizado: Firestore público si está configurado; si no, /content.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv } from './env.mjs';

const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const dir = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => json(join(d, f))) : []);
const byDate = (a, b) => b.publishedAt - a.publishedAt;

export function localContent() {
  return { settings: json('content/settings.json'), posts: dir('content/posts').sort(byDate), pages: dir('content/pages'), media: [] };
}

const val = (v) => 'stringValue' in v ? v.stringValue : 'timestampValue' in v ? Date.parse(v.timestampValue) : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
  : 'booleanValue' in v ? v.booleanValue : 'bytesValue' in v ? v.bytesValue : 'arrayValue' in v ? (v.arrayValue.values ?? []).map(val) : 'mapValue' in v ? obj(v.mapValue.fields) : null;
const obj = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));

export async function remoteContent(env) {
  const base = env.VITE_USE_EMULATORS === '1' ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com';
  const root = `${base}/v1/projects/${env.VITE_FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  // Solo lecturas públicas, sin credenciales: las reglas garantizan que aquí nunca llegan borradores.
  const get = async (path) => { const r = await fetch(`${root}/${path}?key=${env.VITE_FIREBASE_API_KEY}`); if (r.status === 404 || r.status === 403) return null; if (!r.ok) throw new Error(`Firestore ${r.status} en ${path}`); return obj((await r.json()).fields); };
  const published = async (col) => {
    const r = await fetch(`${root}:runQuery?key=${env.VITE_FIREBASE_API_KEY}`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'published' } } } } }) });
    if (!r.ok) throw new Error(`Firestore ${r.status} al leer ${col}: ${await r.text()}`);
    return (await r.json()).filter((x) => x.document).map((x) => ({ id: x.document.name.split('/').pop(), ...obj(x.document.fields) }));
  };
  const settings = await get('settings/site');
  if (!settings) return null;
  const [posts, pages] = await Promise.all([published('posts'), published('pages')]);
  return { settings, posts: posts.sort(byDate), pages, getMedia: (id) => get('media/' + id) };
}

export async function loadContent() {
  const env = loadEnv();
  if (env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_API_KEY && process.env.CONTENT !== 'local') {
    try {
      const c = await remoteContent(env);
      if (c) return { ...c, source: 'Firestore' };
      console.warn('Firestore aún no tiene ajustes: se usa /content.');
    } catch (e) {
      // En CI es mejor detener la publicación que sobrescribir el sitio con contenido viejo.
      if (process.env.CI) throw e;
      console.warn('No se pudo leer Firestore; se usa /content.', e.message);
    }
  }
  return { ...localContent(), source: '/content' };
}

export const summary = ({ html, tokens, status, ...p }) => p;

/** Copia estática que usa la web si Firebase no responde o agotó la cuota. */
export async function writeSnapshot(c, out) {
  const put = (f, d) => { mkdirSync(join(out, 'data', f, '..'), { recursive: true }); writeFileSync(join(out, 'data', f + '.json'), JSON.stringify(d)); };
  put('settings', c.settings); put('index', c.posts.map(summary));
  for (const p of c.posts) put('posts/' + p.id, { ...p, tokens: undefined });
  for (const p of c.pages) put('pages/' + p.id, p);
  if (!c.getMedia) return 0;
  // Imágenes subidas desde el panel → archivos servidos por la CDN, sin gastar lecturas.
  const ids = new Set();
  for (const m of JSON.stringify([c.posts, c.pages, c.settings]).matchAll(/\/media\/([A-Za-z0-9]{20})\.(\w+)/g)) ids.add(m[1] + '.' + m[2]);
  mkdirSync(join(out, 'media'), { recursive: true });
  for (const f of ids) {
    const dest = join(out, 'media', f);
    if (existsSync(dest)) continue;
    const m = await c.getMedia(f.split('.')[0]);
    if (m) writeFileSync(dest, Buffer.from(m.data, 'base64')); else console.warn('Imagen no encontrada:', f);
  }
  return ids.size;
}
