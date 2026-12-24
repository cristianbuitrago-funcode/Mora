import type { QueryConstraint } from 'firebase/firestore';
import { forget, toPage, toPost } from './content';
import { toComment } from './comments';
import { authn, full } from './firebase';
import { excerptOf, pagePath, postIdFromPath, postPath, searchTokens, slugify } from './text.js';
import type { Comment, Page, Post, Settings } from './types';

export type AdminState = { state: 'out' } | { state: 'denied'; email: string; uid: string } | { state: 'in'; email: string };

export async function watchAdmin(cb: (s: AdminState) => void) {
  const { auth, fa } = await authn();
  return fa.onAuthStateChanged(auth, async (u) => {
    if (!u || u.isAnonymous) return cb({ state: 'out' });
    const { db, fs } = await full();
    const ok = await fs.getDoc(fs.doc(db, 'admins', u.uid)).then((s) => s.exists(), () => false);
    cb(ok ? { state: 'in', email: u.email ?? '' } : { state: 'denied', email: u.email ?? '', uid: u.uid });
  });
}
export async function login(email: string, pass: string) {
  const { auth, fa } = await authn();
  try { await fa.signInWithEmailAndPassword(auth, email.trim(), pass); } catch (e) {
    const c = (e as { code?: string }).code ?? '';
    throw new Error(c.includes('too-many') ? 'Demasiados intentos. Espera unos minutos.' : c.includes('network') ? 'Sin conexión.' : 'Correo o contraseña incorrectos.');
  }
}
export const logout = async () => { const { auth, fa } = await authn(); await fa.signOut(auth); };
export async function resetPassword(email: string) { const { auth, fa } = await authn(); await fa.sendPasswordResetEmail(auth, email.trim()); }

const SIZE = 20;
export async function adminPosts(cursor: number | null): Promise<{ items: Post[]; next: number | null }> {
  const { db, fs } = await full();
  const c: QueryConstraint[] = [fs.orderBy('publishedAt', 'desc')];
  if (cursor) c.push(fs.startAfter(fs.Timestamp.fromMillis(cursor)));
  const s = await fs.getDocs(fs.query(fs.collection(db, 'posts'), ...c, fs.limit(SIZE)));
  const items = s.docs.map((d) => toPost(d.id, d.data()));
  return { items, next: items.length === SIZE ? items[SIZE - 1].publishedAt : null };
}
export async function adminGet<T extends Post | Page>(col: 'posts' | 'pages', id: string): Promise<T | null> {
  const { db, fs } = await full();
  const s = await fs.getDoc(fs.doc(db, col, id));
  return s.exists() ? ((col === 'posts' ? toPost : toPage)(s.id, s.data()) as T) : null;
}

/** Marca que el contenido cambió: los visitantes dejan de usar la copia estática hasta el siguiente despliegue. */
async function bump() { const { db, fs } = await full(); await fs.setDoc(fs.doc(db, 'settings', 'site'), { version: Date.now() }, { merge: true }); forget(); }

const strip = (html: string) => new DOMParser().parseFromString(html.replace(/<\/(p|div|h\d|li)>|<br\s*\/?>/g, '$& '), 'text/html').body.textContent ?? '';
const firstImage = (html: string) => new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.getAttribute('src') ?? '';
const TOO_BIG = 800_000;

export type PostDraft = Omit<Post, 'id' | 'path' | 'updatedAt'> & { id?: string };
/** El id contiene fecha y título: nace una vez y no cambia, para no romper enlaces compartidos. */
export async function savePost(p: PostDraft): Promise<string> {
  if (!p.title.trim()) throw new Error('Escribe un título.');
  if (new Blob([p.html]).size > TOO_BIG) throw new Error('El texto es demasiado largo para una sola publicación. Divídelo en partes.');
  const { db, fs } = await full();
  let id = p.id;
  if (!id) {
    const d = new Date(p.publishedAt), base = postIdFromPath(`/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${slugify(p.title)}.html`);
    id = base;
    for (let n = 2; (await fs.getDoc(fs.doc(db, 'posts', id))).exists(); n++) id = `${base}-${n}`;
  }
  const labels = [...new Set(p.labels.map((l) => l.trim()).filter(Boolean))];
  await fs.setDoc(fs.doc(db, 'posts', id), {
    path: postPath(id), title: p.title.trim(), html: p.html, excerpt: p.excerpt.trim() || excerptOf(strip(p.html)), cover: p.cover || firstImage(p.html), author: p.author.trim(),
    category: p.category, labels, tokens: searchTokens(p.title, labels), status: p.status, publishedAt: fs.Timestamp.fromMillis(p.publishedAt), updatedAt: fs.serverTimestamp(),
  });
  await bump();
  return id;
}
async function wipe(col: string, field: string, value: string) {
  const { db, fs } = await full();
  for (;;) {
    const s = await fs.getDocs(fs.query(fs.collection(db, col), fs.where(field, '==', value), fs.limit(200)));
    if (s.empty) return;
    const b = fs.writeBatch(db); s.docs.forEach((d) => b.delete(d.ref)); await b.commit();
  }
}
export async function deletePost(id: string) { const { db, fs } = await full(); await fs.deleteDoc(fs.doc(db, 'posts', id)); await wipe('comments', 'postId', id); await bump(); }

export async function adminPages(): Promise<Page[]> {
  const { db, fs } = await full();
  return (await fs.getDocs(fs.query(fs.collection(db, 'pages'), fs.limit(100)))).docs.map((d) => toPage(d.id, d.data()));
}
export async function savePage(p: Omit<Page, 'id' | 'path' | 'updatedAt'> & { id?: string }): Promise<string> {
  if (!p.title.trim()) throw new Error('Escribe un título.');
  if (new Blob([p.html]).size > TOO_BIG) throw new Error('El contenido es demasiado largo.');
  const { db, fs } = await full();
  let id = p.id;
  if (!id) { const base = slugify(p.title); id = base; for (let n = 2; (await fs.getDoc(fs.doc(db, 'pages', id))).exists(); n++) id = `${base}-${n}`; }
  await fs.setDoc(fs.doc(db, 'pages', id), { path: pagePath(id), title: p.title.trim(), html: p.html, kind: p.kind, status: p.status, updatedAt: fs.serverTimestamp() });
  await bump();
  return id;
}
export async function deletePage(id: string) { const { db, fs } = await full(); await fs.deleteDoc(fs.doc(db, 'pages', id)); await bump(); }

export async function saveSettings(s: Settings) {
  const { db, fs } = await full();
  await fs.setDoc(fs.doc(db, 'settings', 'site'), { ...JSON.parse(JSON.stringify(s)), version: Date.now() });
  forget();
}

/** Cambia o quita una etiqueta en todas las publicaciones que la usan. */
export async function renameLabel(from: string, to: string): Promise<number> {
  const { db, fs } = await full();
  const s = await fs.getDocs(fs.query(fs.collection(db, 'posts'), fs.where('labels', 'array-contains', from), fs.limit(400)));
  const b = fs.writeBatch(db);
  s.docs.forEach((d) => {
    const labels = [...new Set((d.data().labels as string[]).map((l) => (l === from ? to.trim() : l)).filter(Boolean))];
    b.update(d.ref, { labels, tokens: searchTokens(d.data().title, labels), updatedAt: fs.serverTimestamp() });
  });
  await b.commit(); await bump();
  return s.size;
}

export async function watchLatestComments(size: number, cb: (c: Comment[]) => void, fail: (e: unknown) => void) {
  const { db, fs } = await full();
  return fs.onSnapshot(fs.query(fs.collection(db, 'comments'), fs.orderBy('createdAt', 'desc'), fs.limit(size)), (s) => cb(s.docs.map(toComment)), fail);
}
export async function setCommentStatus(id: string, status: Comment['status']) { const { db, fs } = await full(); await fs.updateDoc(fs.doc(db, 'comments', id), { status }); }
export async function deleteComment(id: string) { const { db, fs } = await full(); await fs.deleteDoc(fs.doc(db, 'comments', id)); }
/** Bloquea el identificador técnico y oculta los comentarios visibles que ya publicó. */
export async function banAuthor(uid: string) {
  const { db, fs } = await full();
  const s = await fs.getDocs(fs.query(fs.collection(db, 'comments'), fs.where('uid', '==', uid), fs.limit(400)));
  const b = fs.writeBatch(db);
  b.set(fs.doc(db, 'bans', uid), { at: fs.serverTimestamp() });
  s.docs.forEach((d) => b.update(d.ref, { status: 'hidden' }));
  await b.commit();
}

/** Reduce la imagen en el teléfono y la guarda en Firestore (evita Firebase Storage, que exige plan de pago). */
export async function uploadImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Elige un archivo de imagen.');
  let blob: Blob | null = null, w = 0, h = 0;
  if (file.type === 'image/gif' && file.size <= 690_000) blob = file; // conserva la animación
  else {
    const bmp = await createImageBitmap(file).catch(() => { throw new Error('No se pudo abrir la imagen. Prueba con JPG, PNG o WebP.'); });
    outer: for (const max of [1600, 1280, 960, 720]) {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); w = Math.round(bmp.width * k); h = Math.round(bmp.height * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d')!; x.drawImage(bmp, 0, 0, w, h);
      for (const q of [0.82, 0.7, 0.55]) {
        blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', q));
        // Safari antiguo no genera WebP: se usa JPEG.
        if (blob?.type !== 'image/webp') { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q)); }
        if (blob && blob.size <= 350_000) break outer;
      }
    }
  }
  if (!blob || blob.size > 700_000) throw new Error('La imagen es demasiado grande.');
  const { db, fs } = await full();
  const ref = fs.doc(fs.collection(db, 'media'));
  await fs.setDoc(ref, { data: fs.Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())), type: blob.type, name: file.name.slice(0, 120), width: w, height: h, createdAt: fs.serverTimestamp() });
  return `/media/${ref.id}.${blob.type.split('/')[1].replace('jpeg', 'jpg')}`;
}
