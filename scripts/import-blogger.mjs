// Migra un blog de Blogger a /content y /public/media, y genera docs/INVENTARIO.md.
//   node scripts/import-blogger.mjs --blog https://astroquimicaweb.blogspot.com
//   node scripts/import-blogger.mjs --file copia.xml     (copia Atom: Blogger → Configuración → Crear copia de seguridad)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';
import { excerptOf, plain, postIdFromPath, slugify } from '../src/data/text.js';

// jsdom reemplaza el despachador global de fetch y pierde el proxy del entorno: se restaura con el undici que él mismo instala.
if (process.env.HTTPS_PROXY) { const u = await import('undici'); u.setGlobalDispatcher(new u.EnvHttpProxyAgent()); globalThis.fetch = u.fetch; }

const { values: a } = parseArgs({ options: { blog: { type: 'string' }, file: { type: 'string' }, 'skip-images': { type: 'boolean' } } });
if (!a.blog && !a.file) { console.error('Indica --blog URL o --file copia.xml'); process.exit(1); }
const map = existsSync('content/mapping.json') ? JSON.parse(readFileSync('content/mapping.json', 'utf8')) : { categories: {}, pages: {} };
const HOSTS = [/^astroquimicaweb\.blogspot\.[a-z.]+$/, ...(a.blog ? [new RegExp('^' + new URL(a.blog).hostname.replace(/\./g, '\\.') + '$')] : [])];

/* ---------- Lectura ---------- */
const txt = (n) => n?.$t ?? '';
function fromJson(e) {
  const alt = e.link?.find((l) => l.rel === 'alternate');
  return { id: txt(e.id), title: txt(e.title), html: txt(e.content) || txt(e.summary), published: txt(e.published), updated: txt(e.updated), author: txt(e.author?.[0]?.name), url: alt?.href ?? '',
    labels: (e.category ?? []).map((c) => c.term).filter((t) => !t.startsWith('http')), thumb: e.media$thumbnail?.url ?? '', reply: e['thr$in-reply-to']?.href ?? '' };
}
async function feed(kind) {
  const out = [];
  for (let start = 1, total = 1; start <= total;) {
    const r = await fetch(`${a.blog.replace(/\/$/, '')}/feeds/${kind}/default?alt=json&max-results=100&start-index=${start}`);
    if (!r.ok) throw new Error(`${kind}: HTTP ${r.status}`);
    const f = (await r.json()).feed, n = f.entry?.length ?? 0;
    total = Number(f.openSearch$totalResults.$t); if (kind === 'posts' && start === 1) { out.title = txt(f.title); out.subtitle = txt(f.subtitle); }
    out.push(...(f.entry ?? []).map(fromJson)); if (!n) break; start += n;
  }
  return out;
}
function fromAtom(file) {
  const d = new JSDOM(readFileSync(file, 'utf8'), { contentType: 'text/xml' }).window.document;
  const kids = (e, n) => [...e.children].filter((c) => c.localName === n), t = (e, n) => kids(e, n)[0]?.textContent ?? '';
  const groups = { posts: [], pages: [], comments: [], drafts: 0 };
  for (const e of kids(d.documentElement, 'entry')) {
    const cats = kids(e, 'category'), type = t(e, 'type').toLowerCase() || cats.find((c) => /kind$/.test(c.getAttribute('scheme') || ''))?.getAttribute('term')?.split('#')[1] || '';
    if (!['post', 'page', 'comment'].includes(type)) continue;
    if (t(e, 'status') === 'DRAFT' || e.getElementsByTagNameNS('*', 'draft')[0]?.textContent === 'yes') { groups.drafts++; continue; }
    const fn = t(e, 'filename');
    groups[type + 's'].push({ id: t(e, 'id'), title: t(e, 'title'), html: t(e, 'content'), published: t(e, 'published'), updated: t(e, 'updated'), author: kids(e, 'author')[0] ? t(kids(e, 'author')[0], 'name') : '', thumb: '',
      url: kids(e, 'link').find((l) => l.getAttribute('rel') === 'alternate')?.getAttribute('href') ?? (fn ? 'https://astroquimicaweb.blogspot.com' + fn : ''),
      labels: cats.filter((c) => !/kind$/.test(c.getAttribute('scheme') || '')).map((c) => c.getAttribute('term')), reply: e.getElementsByTagNameNS('*', 'in-reply-to')[0]?.getAttribute('href') ?? '' });
  }
  if (!groups.posts.length && !groups.pages.length) throw new Error('El archivo no contiene entradas. ¿Es una copia del tema en vez de una copia del contenido?');
  groups.posts.title = t(d.documentElement, 'title'); groups.posts.subtitle = t(d.documentElement, 'subtitle');
  return groups;
}
const src = a.file ? fromAtom(a.file) : Object.fromEntries(await Promise.all(['posts', 'pages', 'comments'].map(async (k) => [k, await feed(k).catch((e) => { if (k === 'posts') throw e; console.warn(e.message); return []; })])));

/* ---------- Imágenes ---------- */
const images = new Map(), failed = [];
const isImg = (u) => /(blogger\.googleusercontent\.com|bp\.blogspot\.com|lh\d\.googleusercontent\.com)/.test(u);
const largest = (u) => u.replace(/\/(s\d+|w\d+-h\d+)[^/]*\/([^/]*)$/, '/s1600/$2').replace(/=(s|w)\d+[^/]*$/, '=s1600');
mkdirSync('public/media', { recursive: true });
let free = 12; const queue = [];
const slot = () => (free > 0 ? (free--, Promise.resolve()) : new Promise((r) => queue.push(r)));
const release = () => { const n = queue.shift(); if (n) n(); else free++; };
// Versión de 640 px para tarjetas: ahorra la mayor parte de la transferencia diaria.
async function thumb(base, ext) { const t = `public/media/${base}-640.webp`; if (!existsSync(t)) await sharp(`public/media/${base}.${ext}`).resize({ width: 640, withoutEnlargement: true }).webp({ quality: 72 }).toFile(t); }
async function localImage(u0) {
  const u = largest(u0.startsWith('//') ? 'https:' + u0 : u0);
  if (a['skip-images'] || !isImg(u)) return u0;
  if (!images.has(u)) images.set(u, (async () => {
    const base = 'blogger-' + createHash('sha1').update(u).digest('hex').slice(0, 14);
    for (const ext of ['webp', 'gif']) if (existsSync(`public/media/${base}.${ext}`)) { await thumb(base, ext); return `/media/${base}.${ext}`; }
    await slot();
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer()), meta = await sharp(buf).metadata();
      if (meta.format === 'gif' && meta.pages > 1) { writeFileSync(`public/media/${base}.gif`, buf); await thumb(base, 'gif'); return `/media/${base}.gif`; }
      await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(`public/media/${base}.webp`);
      await thumb(base, 'webp');
      return `/media/${base}.webp`;
    } catch (e) { failed.push({ url: u, why: e.message }); return u0; } finally { release(); }
  })());
  return images.get(u);
}
const local = (h) => { try { const u = new URL(h); return HOSTS.some((x) => x.test(u.hostname)) ? (u.pathname + u.hash).replace(/^$/, '/') : null; } catch { return null; } };

async function convert(html) {
  const d = new JSDOM(`<body>${html}</body>`).window.document, info = { imgs: 0, videos: 0, ext: new Set(), int: new Set(), scripts: d.querySelectorAll('script').length }, jobs = [];
  for (const i of d.querySelectorAll('img')) { info.imgs++; const s = i.getAttribute('src') || ''; if (isImg(s)) { i.removeAttribute('srcset'); jobs.push(localImage(s).then((n) => i.setAttribute('src', n))); } }
  for (const l of d.querySelectorAll('a[href]')) {
    const h = l.getAttribute('href'), p = local(h);
    if (p) { l.setAttribute('href', p); l.removeAttribute('target'); info.int.add(p); } else if (isImg(h)) jobs.push(localImage(h).then((n) => l.setAttribute('href', n))); else if (/^http/.test(h)) info.ext.add(h);
  }
  await Promise.all(jobs);
  info.hot = [...d.querySelectorAll('img[src], iframe[src], video[src], embed[src]')].map((x) => x.getAttribute('src')).filter((x) => /^(https?:)?\/\//.test(x));
  info.videos = d.querySelectorAll('iframe, video, object, embed').length;
  return { html: d.body.innerHTML.trim(), text: d.body.textContent ?? '', first: d.querySelector('img')?.getAttribute('src') ?? '', info };
}

/* ---------- Conversión ---------- */
const settings = JSON.parse(readFileSync('content/settings.json', 'utf8'));
const catOf = (labels) => { for (const l of labels) { const k = map.categories[l] ?? settings.categories.find((c) => plain(c.name) === plain(l))?.id; if (k) return k; } return map.defaultCategory ?? ''; };
const pathOf = (u) => { try { return new URL(u).pathname; } catch { return ''; } };
for (const d of ['content/posts', 'content/pages']) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }
const rows = [], prows = [], ids = new Map(), uncategorized = [];
const ready = await Promise.all(src.posts.map((e) => convert(e.html)));
for (const [i, e] of src.posts.entries()) {
  const path = pathOf(e.url) || `/${e.published.slice(0, 4)}/${e.published.slice(5, 7)}/${slugify(e.title)}.html`, id = postIdFromPath(path), c = ready[i];
  const category = map.posts?.[id] ?? catOf(e.labels); if (!category) uncategorized.push(id);
  ids.set(path, id);
  writeFileSync(`content/posts/${id}.json`, JSON.stringify({ id, path, title: e.title.trim() || '(Sin título)', html: c.html, excerpt: excerptOf(c.text.replace(/<[^>]+>/g, ' ')), cover: c.first || (e.thumb ? await localImage(e.thumb) : ''), author: e.author, category, labels: e.labels, status: 'published', publishedAt: Date.parse(e.published), updatedAt: Date.parse(e.updated) }, null, 1));
  rows.push({ id, path, e, c: c.info, category });
}
for (const e of src.pages) {
  const path = pathOf(e.url), id = path.replace(/^\/p\//, '').replace(/\.html$/, '');
  if (map.pages[id]?.redirect) { prows.push({ id, path, e, c: { imgs: 0, scripts: 0, int: new Set() }, kind: 'redirección a ' + map.pages[id].redirect }); continue; }
  const hasScript = /<script|<form|<canvas/i.test(e.html), kind = map.pages[id]?.kind ?? (hasScript ? 'interactive' : 'article'), c = await convert(e.html);
  writeFileSync(`content/pages/${id}.json`, JSON.stringify({ id, path, title: (map.pages[id]?.title ?? e.title).trim(), html: map.pages[id]?.html ?? c.html, kind, status: 'published', updatedAt: Date.parse(e.updated) }, null, 1));
  prows.push({ id, path, e, c: c.info, kind });
}
if (map.about && ids.has('/' + map.about.from.replace(/^(\d{4})-(\d{2})-/, '$1/$2/') + '.html')) {
  // Página "Acerca de nosotros": los párrafos de la publicación original, sin imágenes de relleno.
  const p = JSON.parse(readFileSync(`content/posts/${map.about.from}.json`, 'utf8')), d = new JSDOM(p.html).window.document;
  const html = [...d.querySelectorAll('p')].filter((x) => x.textContent.trim() && !x.textContent.startsWith('#')).map((x) => x.outerHTML).join('') + `<p>Texto publicado originalmente en <a href="${p.path}">${p.title}</a>.</p>`;
  writeFileSync(`content/pages/${map.about.id}.json`, JSON.stringify({ id: map.about.id, path: `/p/${map.about.id}.html`, title: map.about.title, html, kind: 'article', status: 'published', updatedAt: p.updatedAt }, null, 1));
}
const comments = [], pageIds = new Map(prows.map((r) => [r.path, 'pagina:' + r.id]));
for (const e of src.comments) {
  const at = pathOf(e.reply) || pathOf(e.url), id = ids.get(at) ?? pageIds.get(at), text = (new JSDOM(e.html.replace(/<br\s*\/?>/g, '\n')).window.document.body.textContent ?? '').trim();
  if (id && text) comments.push({ id: 'blogger-' + createHash('sha1').update(e.id).digest('hex').slice(0, 14), postId: id, name: !e.author || e.author === 'Anonymous' ? 'Anónimo' : e.author.replace(/\s+/g, ' '), text, uid: '', official: false, status: map.hiddenComments?.some((h) => text.includes(h)) ? 'hidden' : 'visible', createdAt: Date.parse(e.published) });
}
writeFileSync('content/comments.json', JSON.stringify(comments, null, 1));
if (src.posts.title && a.blog) { if (!settings.tagline && !settings.description) settings.description = src.posts.subtitle || ''; writeFileSync('content/settings.json', JSON.stringify(settings, null, 2) + '\n'); }
if (map.banners && !settings.banners.length) {
  settings.banners = await Promise.all(map.banners.map(async ({ url, ...b }) => ({ image: await localImage(url), ...b })));
  writeFileSync('content/settings.json', JSON.stringify(settings, null, 2) + '\n');
}
await Promise.all(images.values());

/* ---------- Inventario ---------- */
const cell = (t) => String(t ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const ext = new Set([...rows, ...prows].flatMap((r) => [...(r.c.hot ?? [])].map((u) => `\`${r.path}\`: ${u.length > 110 ? u.slice(0, 110) + '…' : u}`)));
const known = new Set([...rows, ...prows].map((r) => r.path)), broken = new Set([...rows, ...prows].flatMap((r) => [...r.c.int]).map((p) => p.split('#')[0]).filter((p) => /\.html$/.test(p) && !known.has(p)));
writeFileSync('docs/INVENTARIO.md', `# Inventario de contenido migrado

Origen: ${a.blog ?? 'copia Atom de Blogger'}. Título original: «${src.posts.title ?? ''}». Generado por \`npm run import\`.

| Tipo | Migrado |
|---|---|
| Publicaciones | ${rows.length} |
| Páginas | ${prows.length} |
| Comentarios antiguos | ${comments.length} de ${src.comments.length} |
| Imágenes descargadas y optimizadas | ${images.size - failed.length} de ${images.size} |
${src.drafts ? `| Borradores encontrados y no migrados | ${src.drafts} |\n` : ''}
## Publicaciones

| Fecha | Título | URL (idéntica a la original) | Autor | Etiquetas | Categoría asignada | Imágenes | Videos o incrustados |
|---|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.e.published.slice(0, 10)} | ${cell(r.e.title)} | \`${r.path}\` | ${cell(r.e.author)} | ${cell(r.e.labels.join(', '))} | ${r.category || '—'} | ${r.c.imgs} | ${r.c.videos} |`).join('\n')}

## Páginas

| Título original | URL | Tipo | Imágenes | Scripts |
|---|---|---|---|---|
${prows.map((r) => `| ${cell(r.e.title)} | \`${r.path}\` | ${r.kind} | ${r.c.imgs} | ${r.c.scripts} |`).join('\n')}

## Comentarios

${comments.map((c) => `- ${new Date(c.createdAt).toISOString().slice(0, 10)}, ${cell(c.name)} en \`${c.postId}\`${c.status === 'hidden' ? ' (**migrado oculto** por ser publicidad de un supuesto remedio)' : ''}`).join('\n')}

## Recursos que siguen en otros servidores

${[...ext].map((x) => '- ' + x).join('\n') || 'Ninguno.'}

## Recursos no recuperados

${failed.length ? failed.map((f) => `- ${f.url}: ${f.why}`).join('\n') : 'Ninguno.'}

## Enlaces internos que apuntan a contenido inexistente en el original

${broken.size ? [...broken].map((b) => `- \`${b}\``).join('\n') : 'Ninguno.'}
`);
console.log(`Migradas ${rows.length} publicaciones, ${prows.length} páginas, ${comments.length} comentarios, ${images.size - failed.length}/${images.size} imágenes.`, uncategorized.length ? `Sin categoría: ${uncategorized.length} (edita content/mapping.json).` : '');
