// Utilidades compartidas por la web, el panel y los scripts de Node.
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const slugify = (s) => plain(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '') || 'entrada';

/** Palabras (y sus prefijos) con las que se puede buscar una publicación. */
export function searchTokens(title, labels = []) {
  const out = new Set();
  for (const w of plain([title, ...labels].join(' ')).split(/[^a-z0-9]+/)) {
    if (w.length < 3) continue;
    for (let n = 3; n <= Math.min(w.length, 14); n++) out.add(w.slice(0, n));
  }
  return [...out].slice(0, 200);
}

/** /2026/01/titulo.html ⇄ 2026-01-titulo */
export const postIdFromPath = (path) => path.replace(/^\//, '').replace(/\.html$/, '').replace(/^(\d{4})\/(\d{2})\//, '$1-$2-');
export const postPath = (id) => '/' + id.replace(/^(\d{4})-(\d{2})-/, '$1/$2/') + '.html';
export const pagePath = (id) => `/p/${id}.html`;

export function excerptOf(text, max = 190) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, '') + '…';
}
