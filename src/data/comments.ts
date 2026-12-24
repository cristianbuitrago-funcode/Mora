import type { DocumentData, QueryDocumentSnapshot, Unsubscribe } from 'firebase/firestore';
import { authn, full } from './firebase';
import type { Comment } from './types';

export const LIMITS = { nameMin: 2, nameMax: 40, textMin: 2, textMax: 1000, waitSeconds: 15, perDay: 40 };
export const PAGE = 20;
const DAY = 86_400_000;

export const toComment = (d: QueryDocumentSnapshot<DocumentData>): Comment => {
  const v = d.data({ serverTimestamps: 'estimate' });
  return { id: d.id, postId: v.postId, name: v.name, text: v.text, uid: v.uid, official: v.official, status: v.status, createdAt: v.createdAt?.toMillis() ?? Date.now() };
};

export interface Live { items: Comment[]; oldest: unknown; full: boolean }

/** Escucha en tiempo real solo los últimos comentarios de una publicación. */
export function watchComments(postId: string, onData: (l: Live) => void, onError: (e: unknown) => void): Unsubscribe {
  let off: Unsubscribe = () => {}, dead = false;
  full().then(({ db, fs }) => {
    if (dead) return;
    const q = fs.query(fs.collection(db, 'comments'), fs.where('postId', '==', postId), fs.where('status', '==', 'visible'), fs.orderBy('createdAt', 'desc'), fs.limit(PAGE));
    off = fs.onSnapshot(q, (s) => onData({ items: s.docs.map(toComment).reverse(), oldest: s.docs.at(-1) ?? null, full: s.docs.length === PAGE }), onError);
  }).catch(onError);
  return () => { dead = true; off(); };
}

export async function olderComments(postId: string, before: number): Promise<{ items: Comment[]; more: boolean }> {
  const { db, fs } = await full();
  const s = await fs.getDocs(fs.query(fs.collection(db, 'comments'), fs.where('postId', '==', postId), fs.where('status', '==', 'visible'),
    fs.orderBy('createdAt', 'desc'), fs.startAfter(fs.Timestamp.fromMillis(before)), fs.limit(PAGE)));
  return { items: s.docs.map(toComment).reverse(), more: s.docs.length === PAGE };
}

export class CommentError extends Error {}

export async function sendComment(postId: string, rawName: string, rawText: string) {
  const name = rawName.replace(/\s+/g, ' ').trim(), text = rawText.trim();
  if (name.length < LIMITS.nameMin || name.length > LIMITS.nameMax) throw new CommentError(`El nombre debe tener entre ${LIMITS.nameMin} y ${LIMITS.nameMax} caracteres.`);
  if (text.length < LIMITS.textMin || text.length > LIMITS.textMax) throw new CommentError(`El comentario debe tener entre ${LIMITS.textMin} y ${LIMITS.textMax} caracteres.`);
  if ((text.match(/https?:\/\//gi) || []).length > 1 || /https?:/i.test(name)) throw new CommentError('Incluye como máximo un enlace, y solo dentro del comentario.');
  const [{ db, fs }, { auth, fa }] = await Promise.all([full(), authn()]);
  // Identidad técnica invisible: no pide datos, solo permite limitar la frecuencia.
  const user = auth.currentUser ?? (await fa.signInAnonymously(auth)).user;
  const admin = !user.isAnonymous;
  const rateRef = fs.doc(db, 'rateLimits', user.uid);
  const prev = (await fs.getDoc(rateRef)).data();
  const now = Date.now();
  if (prev) {
    const wait = Math.ceil((prev.lastAt.toMillis() + LIMITS.waitSeconds * 1000 - now) / 1000);
    if (wait > 0 && wait <= LIMITS.waitSeconds) throw new CommentError(`Espera ${wait} s antes de volver a comentar.`);
  }
  const same = prev && now - prev.windowStart.toMillis() < DAY;
  if (same && prev.count >= LIMITS.perDay) throw new CommentError('Has alcanzado el máximo de comentarios por hoy.');
  const ref = fs.doc(fs.collection(db, 'comments'));
  const b = fs.writeBatch(db);
  b.set(ref, { postId, name, text, uid: user.uid, official: admin, status: 'visible', createdAt: fs.serverTimestamp() });
  b.set(rateRef, { lastAt: fs.serverTimestamp(), lastCommentId: ref.id, windowStart: same ? prev.windowStart : fs.serverTimestamp(), count: same ? prev.count + 1 : 1 });
  try { await b.commit(); } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') throw new CommentError('No se pudo publicar. Espera unos segundos e inténtalo de nuevo; si continúa, los comentarios pueden estar cerrados.');
    throw e;
  }
}
