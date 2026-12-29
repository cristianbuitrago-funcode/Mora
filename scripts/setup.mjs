// Instalación inicial sin consola: reglas, índices, contenido y primer administrador. Repetirlo es seguro.
// Uso: GOOGLE_APPLICATION_CREDENTIALS=clave.json node scripts/setup.mjs --project ID [--indices]
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getSecurityRules } from 'firebase-admin/security-rules';

const { project, indices } = parseArgs({ options: { project: { type: 'string' }, indices: { type: 'boolean' } } }).values;
if (!project) { console.error('Falta --project ID_DEL_PROYECTO'); process.exit(1); }
const credential = applicationDefault();
initializeApp({ projectId: project, credential });

if (!indices) {
  // 1. Las reglas van primero: nunca hay contenido sin protección.
  await getSecurityRules().releaseFirestoreRulesetFromSource(readFileSync('firestore.rules', 'utf8'));
  console.log('Reglas de seguridad activas.');

  // 2. Contenido y administrador.
  const r = spawnSync(process.execPath, ['scripts/seed.mjs', '--project', project, '--only-admin'], { stdio: 'inherit' });
  if (r.status) process.exit(r.status);
  process.exit(0);
}

// Índices, aparte. Si falta el permiso, el sitio funciona, pero no los comentarios ni los listados con contenido nuevo.
const root = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/collectionGroups`;
const { access_token } = await credential.getAccessToken();
const call = async (method, path, body) => {
  const res = await fetch(`${root}/${path}`, { method, headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (res.ok || res.status === 409) return true;
  console.error(`::error::Índice ${path}: ${res.status} ${(await res.json().catch(() => ({}))).error?.message ?? ''}`);
  return false;
};
const { indexes, fieldOverrides } = JSON.parse(readFileSync('firestore.indexes.json', 'utf8'));
let ok = true;
for (const { collectionGroup, ...i } of indexes) ok = await call('POST', `${collectionGroup}/indexes`, i) && ok;
for (const f of fieldOverrides) ok = await call('PATCH', `${f.collectionGroup}/fields/${f.fieldPath}?updateMask=indexConfig`, { indexConfig: { indexes: f.indexes } }) && ok;
if (!ok) { console.error('::error::A la cuenta de servicio le falta el rol «Administrador de índices de Cloud Datastore» (Cloud Datastore Index Admin).'); process.exit(1); }
console.log('Índices solicitados: Firebase tarda unos minutos en construirlos.');
