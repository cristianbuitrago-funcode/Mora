import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;
const anon = (uid = 'v1') => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } } as never).firestore() as unknown as Firestore;
const user = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'password' } } as never).firestore() as unknown as Firestore;
const guest = () => env.unauthenticatedContext().firestore() as unknown as Firestore;
const root = (f: (db: Firestore) => Promise<unknown>) => env.withSecurityRulesDisabled((c) => f(c.firestore() as unknown as Firestore) as Promise<void>);
const post = (status: string) => ({ title: 'T', path: '/2026/01/t.html', html: '<p>x</p>', status, publishedAt: Timestamp.now(), updatedAt: Timestamp.now(), labels: [], category: 'quimica' });

function comment(db: Firestore, uid: string, over: Record<string, unknown> = {}, rate: Record<string, unknown> | null = {}, id = 'c' + Math.random()) {
  const b = writeBatch(db);
  b.set(doc(db, 'comments', id), { postId: 'pub', name: 'Ana', text: 'Hola a todos', uid, official: false, status: 'visible', createdAt: serverTimestamp(), ...over });
  if (rate) b.set(doc(db, 'rateLimits', uid), { lastAt: serverTimestamp(), windowStart: serverTimestamp(), count: 1, lastCommentId: id, ...rate });
  return b.commit();
}

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-reglas', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } }); });
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await root(async (db) => {
    await setDoc(doc(db, 'admins', 'jefe'), { email: 'x' });
    await setDoc(doc(db, 'settings', 'site'), { commentsEnabled: true });
    await setDoc(doc(db, 'posts', 'pub'), post('published'));
    await setDoc(doc(db, 'posts', 'bor'), post('draft'));
    await setDoc(doc(db, 'pages', 'noticias'), { title: 'N', html: '', status: 'published' });
    await setDoc(doc(db, 'pages', 'oculta'), { title: 'N', html: '', status: 'draft' });
    await setDoc(doc(db, 'comments', 'viejo'), { postId: 'pub', name: 'Leo', text: 'hola', uid: 'otro', official: false, status: 'visible', createdAt: Timestamp.now() });
    await setDoc(doc(db, 'comments', 'oculto'), { postId: 'pub', name: 'Leo', text: 'hola', uid: 'otro', official: false, status: 'hidden', createdAt: Timestamp.now() });
  });
});

describe('contenido', () => {
  it('el público lee lo publicado y nunca los borradores', async () => {
    await assertSucceeds(getDoc(doc(guest(), 'posts', 'pub')));
    await assertFails(getDoc(doc(guest(), 'posts', 'bor')));
    await assertSucceeds(getDocs(query(collection(guest(), 'posts'), where('status', '==', 'published'), orderBy('publishedAt', 'desc'), limit(9))));
    await assertFails(getDocs(collection(guest(), 'posts')));
  });
  it('solo el administrador escribe', async () => {
    for (const db of [guest(), anon(), user('intruso')]) {
      await assertFails(setDoc(doc(db, 'posts', 'n'), post('published')));
      await assertFails(deleteDoc(doc(db, 'posts', 'pub')));
      await assertFails(setDoc(doc(db, 'settings', 'site'), { commentsEnabled: false }));
      await assertFails(setDoc(doc(db, 'pages', 'n'), { title: 'a', html: '', status: 'published' }));
      await assertFails(setDoc(doc(db, 'media', 'n'), { data: Bytes.fromUint8Array(new Uint8Array(9)), type: 'image/webp' }));
    }
    const a = user('jefe');
    await assertSucceeds(setDoc(doc(a, 'posts', 'n'), post('draft')));
    await assertSucceeds(getDoc(doc(a, 'posts', 'bor')));
    await assertSucceeds(updateDoc(doc(a, 'settings', 'site'), { tagline: 'x' }));
    await assertSucceeds(deleteDoc(doc(a, 'posts', 'n')));
  });
  it('rechaza entradas mal formadas incluso del administrador', async () => {
    await assertFails(setDoc(doc(user('jefe'), 'posts', 'n'), { ...post('published'), title: '' }));
    await assertFails(setDoc(doc(user('jefe'), 'posts', 'n'), { ...post('otro') }));
  });
  it('limita tamaño y tipo de las imágenes', async () => {
    const a = user('jefe');
    await assertSucceeds(setDoc(doc(a, 'media', 'ok'), { data: Bytes.fromUint8Array(new Uint8Array(1000)), type: 'image/webp' }));
    await assertFails(setDoc(doc(a, 'media', 'xl'), { data: Bytes.fromUint8Array(new Uint8Array(700001)), type: 'image/webp' }));
    await assertFails(setDoc(doc(a, 'media', 'svg'), { data: Bytes.fromUint8Array(new Uint8Array(10)), type: 'image/svg+xml' }));
  });
});

describe('administradores', () => {
  it('nadie puede nombrarse administrador', async () => {
    for (const [db, uid] of [[anon('v1'), 'v1'], [user('intruso'), 'intruso'], [user('jefe'), 'nuevo']] as const) await assertFails(setDoc(doc(db, 'admins', uid), { email: 'x' }));
    await assertFails(getDoc(doc(user('intruso'), 'admins', 'jefe')));
  });
  it('una sesión anónima con UID de administrador no sirve', async () => { await assertFails(getDoc(doc(anon('jefe'), 'posts', 'bor'))); });
});

describe('comentarios', () => {
  it('un visitante comenta sin cuenta y todos lo leen', async () => {
    await assertSucceeds(comment(anon(), 'v1'));
    const q = (s: string) => query(collection(guest(), 'comments'), where('postId', '==', 'pub'), where('status', '==', s), orderBy('createdAt', 'desc'), limit(20));
    expect((await assertSucceeds(getDocs(q('visible')))).size).toBe(2);
    await assertFails(getDocs(q('hidden')));
  });
  it('se puede comentar en páginas publicadas', async () => {
    await assertSucceeds(comment(anon(), 'v1', { postId: 'pagina:noticias' }));
    await assertFails(comment(anon('v2'), 'v2', { postId: 'pagina:oculta' }));
    await assertFails(comment(anon('v2'), 'v2', { postId: 'pagina:' }));
  });
  it('valida longitudes, enlaces, campos y fecha', async () => {
    const bad = [{ name: 'A' }, { name: 'x'.repeat(41) }, { name: '    ' }, { name: 'https://spam.com' }, { text: '' }, { text: 'x'.repeat(1001) }, { text: 5 }, { text: 'http://a.co y HTTPS://b.co' }, { extra: 1 }, { status: 'hidden' }, { createdAt: Timestamp.fromMillis(0) }, { uid: 'otro' }, { official: true }, { postId: 'bor' }, { postId: 'noexiste' }];
    for (const o of bad) await assertFails(comment(anon(), 'v1', o));
    await assertSucceeds(comment(anon(), 'v1', { text: 'Un enlace https://nasa.gov está bien\ncon salto' }));
  });
  it('exige identidad técnica y registro de frecuencia', async () => {
    await assertFails(comment(guest(), 'v1'));
    await assertFails(comment(anon(), 'v1', {}, null));
    await assertFails(comment(anon(), 'v1', {}, { lastCommentId: 'otro' }));
    await assertFails(comment(anon(), 'v1', {}, { count: 0 }));
  });
  it('impide ráfagas, también dentro de un mismo lote', async () => {
    await assertSucceeds(comment(anon(), 'v1'));
    await assertFails(comment(anon(), 'v1'));
    const db = anon('v2'), b = writeBatch(db);
    for (const id of ['a1', 'a2']) b.set(doc(db, 'comments', id), { postId: 'pub', name: 'Ana', text: 'Hola', uid: 'v2', official: false, status: 'visible', createdAt: serverTimestamp() });
    b.set(doc(db, 'rateLimits', 'v2'), { lastAt: serverTimestamp(), windowStart: serverTimestamp(), count: 1, lastCommentId: 'a2' });
    await assertFails(b.commit());
    await assertFails(deleteDoc(doc(anon(), 'rateLimits', 'v1')));
  });
  it('aplica espera de 15 s y máximo diario', async () => {
    const ago = (s: number) => Timestamp.fromMillis(Date.now() - s * 1000), start = ago(3600);
    const past = (count: number, last: number, w = start) => root((db) => setDoc(doc(db, 'rateLimits', 'v1'), { lastAt: ago(last), windowStart: w, count, lastCommentId: 'x' }));
    await past(3, 5); await assertFails(comment(anon(), 'v1', {}, { windowStart: start, count: 4 }));
    await past(3, 20); await assertFails(comment(anon(), 'v1')); // no puede reiniciar la cuenta antes de tiempo
    await assertSucceeds(comment(anon(), 'v1', {}, { windowStart: start, count: 4 }));
    await past(40, 20); await assertFails(comment(anon(), 'v1', {}, { windowStart: start, count: 41 }));
    await past(40, 90000, ago(90000)); await assertSucceeds(comment(anon(), 'v1'));
  });
  it('nadie altera comentarios ajenos ni propios; el administrador solo oculta o elimina', async () => {
    await assertSucceeds(comment(anon(), 'v1', {}, {}, 'mio'));
    for (const id of ['viejo', 'mio']) { await assertFails(updateDoc(doc(anon(), 'comments', id), { text: 'cambiado' })); await assertFails(deleteDoc(doc(anon(), 'comments', id))); }
    const a = user('jefe');
    await assertFails(updateDoc(doc(a, 'comments', 'viejo'), { text: 'cambiado' }));
    await assertSucceeds(updateDoc(doc(a, 'comments', 'viejo'), { status: 'hidden' }));
    await assertSucceeds(deleteDoc(doc(a, 'comments', 'viejo')));
  });
  it('respeta bloqueos y el cierre general', async () => {
    await assertFails(setDoc(doc(anon(), 'bans', 'v9'), {}));
    await assertSucceeds(setDoc(doc(user('jefe'), 'bans', 'v1'), {}));
    await assertFails(comment(anon(), 'v1'));
    await assertSucceeds(comment(user('jefe'), 'jefe', { official: true }));
    await assertSucceeds(updateDoc(doc(user('jefe'), 'settings', 'site'), { commentsEnabled: false }));
    await assertFails(comment(anon('v3'), 'v3'));
  });
});
it('lo no declarado está cerrado', async () => { await assertFails(getDoc(doc(guest(), 'otra', 'x'))); await assertFails(setDoc(doc(user('jefe'), 'otra', 'x'), {})); });
