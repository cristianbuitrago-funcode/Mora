import { initializeApp, type FirebaseApp } from 'firebase/app';

const env = import.meta.env;
export const firebaseReady = Boolean(env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_API_KEY);
const emulators = env.VITE_USE_EMULATORS === '1';

let app: Promise<FirebaseApp> | undefined;
function getApp() {
  return (app ??= (async () => {
    const a = initializeApp({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    });
    if (env.VITE_RECAPTCHA_SITE_KEY && !emulators) {
      const { initializeAppCheck, ReCaptchaV3Provider } = await import('firebase/app-check');
      initializeAppCheck(a, { provider: new ReCaptchaV3Provider(env.VITE_RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
    }
    return a;
  })());
}

/** Firestore Lite: lecturas públicas con una descarga mínima. */
async function openLite() {
  const [a, fs] = await Promise.all([getApp(), import('firebase/firestore/lite')]);
  const db = fs.getFirestore(a);
  if (emulators) fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { db, fs };
}
/** Firestore completo: tiempo real (comentarios) y panel. Se carga solo cuando hace falta. */
async function openFull() {
  const [a, fs] = await Promise.all([getApp(), import('firebase/firestore')]);
  const db = fs.getFirestore(a);
  if (emulators) fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { db, fs };
}
async function openAuth() {
  const [a, fa] = await Promise.all([getApp(), import('firebase/auth')]);
  const auth = fa.getAuth(a);
  if (emulators) fa.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  await auth.authStateReady();
  return { auth, fa };
}
let l: ReturnType<typeof openLite>, f: ReturnType<typeof openFull>, u: ReturnType<typeof openAuth>;
export const lite = () => (l ??= openLite());
export const full = () => (f ??= openFull());
export const authn = () => (u ??= openAuth());
