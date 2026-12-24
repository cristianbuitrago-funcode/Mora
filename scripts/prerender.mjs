// Genera un HTML por ruta con metadatos, datos estructurados y contenido, más sitemap, robots, RSS y 404.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import DOMPurifyFactory from 'dompurify';
import { JSDOM } from 'jsdom';
import { loadEnv } from './lib/env.mjs';
import { loadContent, summary, writeSnapshot } from './lib/content.mjs';
import { plain } from '../src/data/text.js';

const SITE = (loadEnv().VITE_SITE_URL || 'https://astroquimica-web.web.app').replace(/\/$/, '');
const tpl = readFileSync('dist/index.html', 'utf8');
const c = await loadContent();
const media = await writeSnapshot(c, 'dist');
const { settings: s } = c;
const { window } = new JSDOM('');
const purify = DOMPurifyFactory(window);
const clean = (h) => purify.sanitize(h, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'] });
const esc = (t = '') => String(t).replace(/[&<>"]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);
const raw = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
const abs = (u) => (/^https?:/.test(u) ? u : SITE + u);
const catName = (id) => s.categories.find((x) => x.id === id)?.name;
const DEFAULT_IMG = '/og.jpg';

function write(path, { title, description = '', image, type = 'website', body = '', ld, preload = {}, noindex, extra = '' }) {
  const full = title ? `${title} · ${s.siteName}` : s.siteName, url = SITE + encodeURI(path);
  const head = `<title>${esc(full)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n` : ''}${noindex ? '<meta name="robots" content="noindex">\n' : ''}<link rel="canonical" href="${esc(url)}">
<meta property="og:site_name" content="${esc(s.siteName)}"><meta property="og:locale" content="es_ES"><meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title || s.siteName)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(abs(image || DEFAULT_IMG))}"><meta name="twitter:card" content="summary_large_image">
${extra}${ld ? `<script type="application/ld+json">${raw(ld)}</script>` : ''}`;
  const html = tpl.replace(/<!--head-->.*?<!--\/head-->/s, () => head)
    .replace('<!--content-->', () => `<main id="contenido">${body}</main>`)
    .replace('<!--preload-->', () => `<script type="application/json" id="preload">${raw({ settings: s, ...preload })}</script>`);
  const file = join('dist', path === '/' ? 'index.html' : path.endsWith('.html') ? path : path + '/index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}
const list = (ps) => `<ul>${ps.map((p) => `<li><a href="${esc(p.path)}">${esc(p.title)}</a></li>`).join('')}</ul>`;
const date = (t) => new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(t);
const urls = [];
const add = (path, mod) => urls.push(`<url><loc>${esc(SITE + encodeURI(path))}</loc>${mod ? `<lastmod>${new Date(mod).toISOString()}</lastmod>` : ''}</url>`);

const org = { '@type': 'Organization', name: s.siteName, url: SITE, sameAs: s.socials.map((x) => x.url) };
const newest = Math.max(0, ...c.posts.map((p) => p.updatedAt || p.publishedAt));
write('/', { description: [s.siteName + '.', s.tagline, s.description].filter(Boolean).join(' '), ld: { '@context': 'https://schema.org', '@graph': [org, { '@type': 'WebSite', name: s.siteName, url: SITE, inLanguage: 'es', potentialAction: { '@type': 'SearchAction', target: `${SITE}/publicaciones?q={q}`, 'query-input': 'required name=q' } }] },
  preload: { lists: { home: c.posts.slice(0, 7).map(summary), ...Object.fromEntries(['astronomia', 'quimica'].map((k) => [k, c.posts.filter((p) => p.category === k).slice(0, 3).map(summary)])) } }, extra: '<link rel="preload" as="image" href="/cosmos/planeta-oceanico.webp">\n',
  body: `<section class="hero"><h1>${esc(s.siteName)}</h1><p class="lede">${esc(s.tagline || s.description)}</p></section>${list(c.posts.slice(0, 12))}` });
add('/', newest);

const key = (q) => JSON.stringify([q.category || '', q.label || '', plain(q.search || '').trim()]);
const listing = (path, title, q, ps) => { write(path, { title, description: ps.length ? `${title} en ${s.siteName}: ${ps.slice(0, 3).map((p) => p.title).join('; ')}.` : `${title} en ${s.siteName}.`, preload: { lists: { [key(q)]: ps.slice(0, 9).map(summary) } }, body: `<header class="page-head"><h1>${esc(title)}</h1></header>${list(ps)}`, noindex: !ps.length }); if (ps.length) add(path, ps[0].publishedAt); };
listing('/publicaciones', 'Publicaciones', {}, c.posts);
for (const k of s.categories) listing('/categoria/' + k.id, k.name, { category: k.id }, c.posts.filter((p) => p.category === k.id));

for (const p of c.posts) {
  const url = SITE + p.path;
  write(p.path, { title: p.title, description: p.excerpt, image: p.cover, type: 'article', preload: { post: { ...p, tokens: undefined } },
    extra: `<meta property="article:published_time" content="${new Date(p.publishedAt).toISOString()}">\n`,
    ld: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'BlogPosting', headline: p.title.slice(0, 110), description: p.excerpt, inLanguage: 'es', mainEntityOfPage: url, datePublished: new Date(p.publishedAt).toISOString(), dateModified: new Date(p.updatedAt || p.publishedAt).toISOString(), ...(p.cover && { image: abs(p.cover) }), ...(p.author && { author: { '@type': 'Person', name: p.author } }), publisher: org, keywords: p.labels.join(', ') },
      { '@type': 'BreadcrumbList', itemListElement: [[s.siteName, SITE], ...(catName(p.category) ? [[catName(p.category), `${SITE}/categoria/${p.category}`]] : []), [p.title, url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }] },
    body: `<div class="reading"><article class="paper"><header><p class="meta"><time>${date(p.publishedAt)}</time>${p.author ? `<span>Por ${esc(p.author)}</span>` : ''}</p><h1>${esc(p.title)}</h1></header><div class="rich">${clean(p.html)}</div></article></div>` });
  add(p.path, p.updatedAt || p.publishedAt);
}
for (const p of c.pages) {
  const text = new JSDOM(clean(p.html)).window.document.body.textContent.replace(/\s+/g, ' ').trim().slice(0, 180);
  write(p.path, { title: p.title, description: text || `${p.title} en ${s.siteName}.`, preload: { page: p }, body: `<header class="page-head"><h1>${esc(p.title)}</h1></header>${p.kind === 'interactive' ? '' : `<div class="paper page-paper"><div class="rich">${clean(p.html)}</div></div>`}` });
  add(p.path, p.updatedAt);
}
for (const [path, title, d] of [['/tabla-periodica', 'Tabla periódica', 'Tabla periódica interactiva con los 118 elementos: masa atómica, configuración electrónica, electronegatividad y puntos de fusión y ebullición.'], ['/contacto', 'Contacto', `Canales de contacto de ${s.siteName}.`], ['/privacidad', 'Privacidad', 'Qué datos se guardan al comentar y al navegar.']]) { write(path, { title, description: d, body: `<header class="page-head"><h1>${title}</h1></header>` }); add(path); }

write('/404.html', { title: 'Página no encontrada', noindex: true, body: '<header class="page-head"><h1>Esta página no existe</h1><p><a href="/">Ir al inicio</a></p></header>' });
write('/app.html', { noindex: false, body: '<p class="loading">Cargando…</p>' });
// app.html sirve publicaciones aún no exportadas: sin canonical fijo ni datos que caduquen.
writeFileSync('dist/app.html', readFileSync('dist/app.html', 'utf8').replace(/<link rel="canonical"[^>]*>\n/, '').replace(/<meta property="og:url"[^>]*>/, ''));

writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
writeFileSync('dist/robots.txt', `User-agent: *\nDisallow: /admin\nDisallow: /embed.html\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync('dist/feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(s.siteName)}</title><link>${SITE}</link><description>${esc(s.description || s.siteName)}</description><language>es</language><atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>\n${c.posts.slice(0, 30).map((p) => `<item><title>${esc(p.title)}</title><link>${esc(SITE + p.path)}</link><guid>${esc(SITE + p.path)}</guid><pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate><description>${esc(p.excerpt)}</description></item>`).join('\n')}\n</channel></rss>\n`);
console.log(`Prerenderizado desde ${c.source}: ${c.posts.length} publicaciones, ${c.pages.length} páginas, ${media} imágenes del panel, ${urls.length} URL en el sitemap.`);
