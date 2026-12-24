// Compara la versión de contenido en Firestore con la ya desplegada (1 lectura). Imprime nuevo=si|no.
import { loadEnv } from './lib/env.mjs';
const e = loadEnv();
const live = await fetch(`https://firestore.googleapis.com/v1/projects/${e.VITE_FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/site?key=${e.VITE_FIREBASE_API_KEY}&mask.fieldPaths=version`).then((r) => r.json()).then((d) => d.fields?.version?.integerValue, () => null);
const out = await fetch(`${e.VITE_SITE_URL}/data/settings.json`).then((r) => r.json()).then((d) => d.version, () => null);
console.log(`nuevo=${live && String(live) === String(out) ? 'no' : 'si'}`);
