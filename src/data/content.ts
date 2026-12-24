import type { DocumentData, QueryConstraint, QueryDocumentSnapshot } from 'firebase/firestore/lite';
import { firebaseReady, lite } from './firebase';
import { plain } from './text.js';
import type { Page, Post, PostQuery, PostSummary, Settings } from './types';

/* Orden de lectura: datos incrustados en la página → Firestore → copia estática /data.
   La copia estática mantiene el sitio legible sin Firebase o con la cuota agotada. */

interface Preload { settings?: Settings; post?: Post; page?: Page; lists?: Record<string, PostSummary[]> }
const preload: Preload = (() => {
  try { return JSON.parse(document.getElementById('preload')?.textContent || '{}'); } catch { return {}; }
})();
export const preloaded = preload;

const cache = new Map<string, unknown>();

const ms = (v: unknown) => (v && typeof (v as { toMillis?: unknown }).toMillis === 'function' ? (v as { toMillis(): number }).toMillis() : Number(v) || 0);
export const toPost = (id: string, d: DocumentData): Post => ({
  id, path: d.path, title: d.title, excerpt: d.excerpt || '', cover: d.cover || '', author: d.author || '', category: d.category || '',
  labels: d.labels || [], html: d.html || '', status: d.status, publishedAt: ms(d.publishedAt), updatedAt: ms(d.updatedAt),
});
export const toPage = (id: string, d: DocumentData): Page => ({
  id, path: d.path, title: d.title, html: d.html || '', kind: d.kind || 'article', status: d.status, updatedAt: ms(d.updatedAt),
});

async function snapshot<T>(file: string): Promise<T | null> {
  const key = 'static:' + file;
  if (!cache.has(key)) {
    const r = await fetch('/data/' + file + '.json');
    // Un servidor SPA puede responder HTML a un archivo inexistente.
    cache.set(key, r.ok && r.headers.get('content-type')?.includes('json') ? await r.json() : null);
  }
  return cache.get(key) as T | null;
}

/** ¿La copia estática desplegada está al día? Cuesta una lectura por visita (la de los ajustes). */
let current: Promise<boolean> | undefined;
const snapshotIsCurrent = () => (current ??= (async () => {
  const [live, still] = await Promise.all([getSettings(), preload.settings ?? snapshot<Settings>('settings')]);
  return Boolean(live?.version && live.version === still?.version);
})().catch(() => false));

export const forget = () => { cache.clear(); current = Promise.resolve(false); };

async function readDoc<T>(col: string, id: string, map: (id: string, d: DocumentData) => T, file: string): Promise<T | null> {
  const key = `${col}/${id}`;
  if (cache.has(key)) return cache.get(key) as T | null;
  let value: T | null;
  if (firebaseReady && !(col !== 'settings' && await snapshotIsCurrent())) {
    try {
      const { db, fs } = await lite();
      const s = await fs.getDoc(fs.doc(db, col, id));
      value = s.exists() ? map(s.id, s.data()) : null;
    } catch (e) {
      // Las reglas responden "permiso denegado" a borradores e inexistentes: para el público, no existe.
      value = (e as { code?: string }).code === 'permission-denied' ? null : await snapshot<T>(file);
    }
  } else value = await snapshot<T>(file);
  cache.set(key, value);
  return value;
}

export const getSettings = () => readDoc<Settings>('settings', 'site', (_, d) => d as Settings, 'settings');
export const getPost = (id: string) => readDoc<Post>('posts', id, toPost, 'posts/' + id);
export const getPage = (id: string) => readDoc<Page>('pages', id, toPage, 'pages/' + id);

export interface PostList { items: PostSummary[]; next: unknown | null }
export const queryKey = (q: PostQuery) => JSON.stringify([q.category || '', q.label || '', plain(q.search || '').trim()]);
const words = (s = '') => plain(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3).map((w) => w.slice(0, 14));
const matches = (p: PostSummary, ws: string[]) => {
  const have = plain(p.title + ' ' + p.labels.join(' ')).split(/[^a-z0-9]+/);
  return ws.every((w) => have.some((h) => h.startsWith(w)));
};

export async function listPosts(q: PostQuery, size: number, cursor: unknown = null): Promise<PostList> {
  const key = `list:${queryKey(q)}:${size}`;
  if (!cursor && cache.has(key)) return cache.get(key) as PostList;
  const ws = words(q.search);
  if (q.search?.trim() && !ws.length) return { items: [], next: null };
  let out: PostList | null = null;
  if (firebaseReady && (cursor ? typeof cursor !== 'number' : !(await snapshotIsCurrent()))) {
    try {
      const { db, fs } = await lite();
      const c: QueryConstraint[] = [fs.where('status', '==', 'published')];
      if (q.category) c.push(fs.where('category', '==', q.category));
      if (q.label) c.push(fs.where('labels', 'array-contains', q.label));
      // Firestore admite un solo array-contains: se consulta la palabra más larga y se afina aquí.
      if (ws.length) c.push(fs.where('tokens', 'array-contains', [...ws].sort((a, b) => b.length - a.length)[0]));
      c.push(fs.orderBy('publishedAt', 'desc'));
      if (cursor) c.push(fs.startAfter(cursor as QueryDocumentSnapshot));
      const s = await fs.getDocs(fs.query(fs.collection(db, 'posts'), ...c, fs.limit(size + 1)));
      const docs = s.docs.slice(0, size);
      out = {
        items: docs.map((d) => toPost(d.id, d.data())).filter((p) => matches(p, ws)),
        next: s.docs.length > size ? docs[docs.length - 1] : null,
      };
    } catch (e) { console.warn('Firestore no disponible; se usa la copia estática.', e); }
  }
  if (!out) {
    const all = ((await snapshot<PostSummary[]>('index')) || []).filter((p) =>
      (!q.category || p.category === q.category) && (!q.label || p.labels.includes(q.label)) && matches(p, ws));
    const from = typeof cursor === 'number' ? cursor : 0;
    out = { items: all.slice(from, from + size), next: all.length > from + size ? from + size : null };
  }
  if (!cursor) cache.set(key, out);
  return out;
}

/** Imagen subida desde el panel que todavía no se ha exportado a archivo estático. */
export async function mediaUrl(id: string): Promise<string | null> {
  if (!firebaseReady) return null;
  const key = 'media/' + id;
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      const { db, fs } = await lite();
      const s = await fs.getDoc(fs.doc(db, 'media', id));
      if (!s.exists()) return null;
      return URL.createObjectURL(new Blob([s.data().data.toUint8Array()], { type: s.data().type }));
    })().catch(() => null));
  }
  return cache.get(key) as Promise<string | null>;
}
