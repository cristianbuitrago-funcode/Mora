// Datos FICTICIOS solo para pruebas con emuladores. Nunca se publican.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
import { searchTokens } from '../src/data/text.js';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
export const PROJECT = 'demo-astroquimica', ADMIN = { email: 'admin@prueba.test', password: 'clave-de-prueba' };
initializeApp({ projectId: PROJECT });
export const db = getFirestore();
export async function reset() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  const u = await getAuth().createUser(ADMIN), b = db.batch();
  await getAuth().createUser({ email: 'intruso@prueba.test', password: 'clave-de-prueba' });
  b.set(db.doc('admins/' + u.uid), { email: ADMIN.email });
  b.set(db.doc('settings/site'), JSON.parse(readFileSync('content/settings.json', 'utf8')));
  const post = (i, over = {}) => { const id = `2020-01-prueba-${i}`, title = `Prueba ${i} sobre Júpiter`, labels = i % 2 ? ['Etiqueta impar'] : ['Etiqueta par'], t = Timestamp.fromMillis(Date.UTC(2020, 0, i)); b.set(db.doc('posts/' + id), { path: `/2020/01/prueba-${i}.html`, title, html: `<p>Texto de prueba ${i}.</p><img src=x onerror="window.__xss=1"><script>window.__xss=1</script>`, excerpt: `Resumen ${i}`, cover: '', author: 'Autor de prueba', category: i % 2 ? 'quimica' : 'astronomia', labels, tokens: searchTokens(title, labels), status: 'published', publishedAt: t, updatedAt: t, ...over }); };
  for (let i = 1; i <= 12; i++) post(i);
  post(13, { status: 'draft' });
  post(14, { publishedAt: Timestamp.fromMillis(0), category: 'fisica', labels: [], html: '<form><input name=a></form><p id=q>espera</p><script>document.getElementById("q").textContent="cuestionario activo"</script>' });
  const page = (id, kind, html) => b.set(db.doc('pages/' + id), { path: `/p/${id}.html`, title: 'Página ' + id, html, kind, status: 'published', updatedAt: Timestamp.now() });
  page('interactiva', 'interactive', '<div id="o">sin ejecutar</div><script>let r="aislada";try{parent.document.title;r="NO aislada"}catch(e){}document.getElementById("o").textContent=r</script>');
  page('reloj', 'clock', '');
  page('noticias', 'news', '');
  page('apod', 'apod', '');
  await b.commit();
  return u.uid;
}
if (process.argv[1].endsWith('fixtures.mjs')) { await reset(); console.log('Emulador cargado con datos de prueba.'); }
