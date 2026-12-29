import { existsSync, readFileSync } from 'node:fs';
/** Lee .env.local/.env y .env.<MODE> (production por defecto) sin dependencias. Las variables del sistema tienen prioridad. */
export function loadEnv() {
  const out = {};
  for (const f of ['.env', '.env.local', `.env.${process.env.MODE || 'production'}`]) {
    if (!existsSync(f)) continue;
    for (const l of readFileSync(f, 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
  }
  for (const k of Object.keys(process.env)) if (k.startsWith('VITE_') && process.env[k]) out[k] = process.env[k];
  return out;
}
