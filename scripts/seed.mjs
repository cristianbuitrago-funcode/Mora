// Carga /content en Firestore. No pisa lo que ya exista salvo con --force.
// Uso:  node scripts/seed.mjs --project ID [--key service-account.json] [--admin correo] [--force]
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { localContent } from './lib/content.mjs';
import { searchTokens } from '../src/data/text.js';

const { values: a } = parseArgs({ options: { project: { type: 'string' }, key: { type: 'string' }, admin: { type: 'string' }, force: { type: 'boolean' } } });
if (!a.project) { console.error('Falta --project ID_DEL_PROYECTO'); process.exit(1); }
const emu = process.env.FIRESTORE_EMULATOR_HOST;
initializeApp({ projectId: a.project, ...(emu ? {} : { credential: a.key ? cert(JSON.parse(readFileSync(a.key, 'utf8'))) : applicationDefault() }) });
const db = getFirestore(), ts = Timestamp.fromMillis;

const { settings, posts, pages } = localContent();
let comments = [];
try { comments = JSON.parse(readFileSync('content/comments.json', 'utf8')); } catch { /* sin comentarios migrados */ }
const docs = [['settings/site', { ...settings, version: Date.now() }],
  ...posts.map(({ id, ...p }) => ['posts/' + id, { ...p, tokens: searchTokens(p.title, p.labels), publishedAt: ts(p.publishedAt), updatedAt: ts(p.updatedAt || p.publishedAt) }]),
  ...pages.map(({ id, ...p }) => ['pages/' + id, { ...p, updatedAt: ts(p.updatedAt || Date.now()) }]),
  ...comments.map(({ id, ...x }) => ['comments/' + id, { ...x, createdAt: ts(x.createdAt) }])];
let made = 0, kept = 0;
for (let i = 0; i < docs.length; i += 100) {
  const part = docs.slice(i, i + 100), have = a.force ? [] : await db.getAll(...part.map(([p]) => db.doc(p)), { fieldMask: ['path'] });
  const b = db.batch();
  part.forEach(([p, d], k) => { if (have[k]?.exists) kept++; else { b.set(db.doc(p), d); made++; } });
  await b.commit();
}
console.log(`Creados: ${made}. Conservados sin tocar: ${kept}.`);
if (a.admin) {
  const u = await getAuth().getUserByEmail(a.admin).catch(() => null);
  if (!u) { console.error(`No existe la cuenta ${a.admin}. Créala en Firebase → Authentication → Agregar usuario y repite.`); process.exit(1); }
  await db.doc('admins/' + u.uid).set({ email: a.admin });
  console.log(`${a.admin} ya es administrador.`);
}
