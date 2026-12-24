import { rmSync } from 'node:fs';
import { loadContent, writeSnapshot } from './lib/content.mjs';
const out = process.argv[2] || 'public';
rmSync(out + '/data', { recursive: true, force: true });
const c = await loadContent();
delete c.getMedia; // las imágenes del panel se exportan solo en dist
await writeSnapshot(c, out);
console.log(`Copia estática: ${c.posts.length} publicaciones, ${c.pages.length} páginas (fuente: ${c.source}).`);
