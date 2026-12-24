// Pruebas de extremo a extremo contra los emuladores (Auth + Firestore + Hosting). Requiere dist/ compilado con --mode test.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { ADMIN, db, reset } from './fixtures.mjs';
const { chromium } = await import('playwright').catch(() => createRequire('/opt/node22/lib/node_modules/')('playwright'));
const URL_ = 'http://127.0.0.1:5000', results = [];
await reset();
const browser = await chromium.launch();
const ok = (c, m) => { if (!c) throw new Error(m); };
const phone = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true };
async function test(name, f, opts = {}) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(15000); page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'Imagen de prueba' : undefined));
  try { await f(page, ctx); ok(!errors.length, 'Errores de JavaScript: ' + errors.join(' | ')); results.push([true, name]); }
  catch (e) { results.push([false, name + ': ' + e.message.split('\n').slice(0, 4).join(' ')]); mkdirSync('/tmp/e2e', { recursive: true }); await page.screenshot({ path: `/tmp/e2e/${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); }
  await ctx.close();
}
const P = (i) => `${URL_}/2020/01/prueba-${i}.html`;
const fill = async (p, name, text) => { await p.locator('#comentarios').scrollIntoViewIfNeeded(); await p.fill('[name=nombre]', name); await p.fill('[name=comentario]', text); await p.waitForTimeout(1600); await p.click('text=Publicar comentario'); };
const login = async (p) => { await p.goto(URL_ + '/admin'); await p.fill('[type=email]', ADMIN.email); await p.fill('[type=password]', ADMIN.password); await p.click('button:has-text("Entrar")'); await p.waitForSelector('h1:has-text("Entradas")'); };

await Promise.all([
  test('Inicio, menú y navegación', async (p) => {
    await p.goto(URL_); await p.waitForSelector('.card-lead h3:has-text("Prueba 12")');
    ok(await p.locator('.card').count() === 7, 'tarjetas en portada');
    await p.click('[aria-label="Abrir menú"]'); await p.click('dialog >> text=Química'); await p.waitForURL('**/categoria/quimica');
    await p.waitForSelector('h1:has-text("Química")'); await p.waitForFunction(() => document.querySelectorAll('.card').length === 6);
    ok(!(await p.locator('dialog[open]').count()), 'el menú se cierra al navegar');
    ok(await p.locator('.credit').getAttribute('href') === 'https://cristianbuitrago-funcode.github.io/Funcode-Studio-CB/', 'crédito');
  }, phone),
  test('Paginación, búsqueda y etiquetas', async (p) => {
    await p.goto(URL_ + '/publicaciones'); await p.waitForSelector('.card'); ok(await p.locator('.card').count() === 9, 'primera página');
    await p.click('text=Cargar más'); await p.waitForFunction(() => document.querySelectorAll('.card').length === 13); ok(!(await p.locator('text=Cargar más').count()), 'no hay más');
    await p.fill('[type=search]', 'jupiter'); await p.click('button:has-text("Buscar")'); await p.waitForURL('**q=jupiter'); await p.waitForSelector('.card');
    await p.fill('[type=search]', 'saturno'); await p.click('button:has-text("Buscar")'); await p.waitForSelector('text=Ninguna publicación coincide');
    await p.goto(URL_ + '/search/label/Etiqueta%20par'); await p.waitForSelector('h1:has-text("Etiqueta par")'); await p.waitForSelector('.card'); ok(await p.locator('.card').count() === 6, 'redirección de etiqueta antigua');
  }),
  test('Publicación: contenido saneado y relacionados', async (p) => {
    await p.goto(P(3)); await p.waitForSelector('h1:has-text("Prueba 3")'); await p.waitForSelector('.related .card');
    ok(!(await p.evaluate(() => window.__xss)), 'XSS en el contenido'); ok((await p.title()).startsWith('Prueba 3'), 'título');
    await p.goto(P(13)); await p.waitForSelector('text=Esta página no existe'); // borrador
  }),
  test('Comentarios en tiempo real entre dos visitantes, sin recargar', async (p, ctx) => {
    const other = await (await browser.newContext(phone)).newPage(); await other.goto(P(1)); await other.locator('#comentarios').scrollIntoViewIfNeeded(); await other.waitForSelector('text=Todavía no hay comentarios');
    const another = await ctx.newPage(); await another.goto(P(2)); await another.locator('#comentarios').scrollIntoViewIfNeeded();
    await p.goto(P(1)); await fill(p, 'Marie', '<img src=x onerror="window.__xss=1"> <b>hola</b>\nsegunda línea');
    const t = Date.now(); await other.waitForSelector('.thread li:has-text("Marie")'); const ms = Date.now() - t;
    ok((await other.locator('.said').first().textContent()).includes('<b>hola</b>'), 'se muestra como texto'); ok(!(await other.evaluate(() => window.__xss)) && !(await p.evaluate(() => window.__xss)), 'XSS en comentarios');
    ok(!(await another.locator('.thread li').count()), 'pertenece solo a su publicación'); ok(!(await p.locator('text=Eliminar').count()), 'sin borrar');
    await p.fill('[name=comentario]', 'otra vez'); await p.click('text=Publicar comentario'); await p.waitForSelector('text=/Espera \\d+ s/');
    await fill(other, 'Dmitri', 'Respuesta'); await p.waitForSelector('.thread li:has-text("Dmitri")');
    ok((await p.locator('.who b').allTextContents()).join() === 'Marie,Dmitri', 'orden cronológico');
    ok((await db.collection('comments').where('postId', '==', '2020-01-prueba-1').get()).size === 2, 'guardados en Firestore'); console.log(`  (llegó al segundo visitante en ≤${ms} ms tras pulsar publicar)`);
  }),
  test('Comentarios: anteriores paginados y ventana en vivo', async (p) => {
    const add = (i) => db.collection('comments').add({ postId: '2020-01-prueba-4', name: 'V' + i, text: 'c' + i, uid: 'x', official: false, status: 'visible', createdAt: new Date(Date.UTC(2020, 1, 1, 0, i)) });
    await Promise.all(Array.from({ length: 45 }, (_, i) => add(i)));
    await p.goto(P(4)); await p.locator('#comentarios').scrollIntoViewIfNeeded(); await p.waitForFunction(() => document.querySelectorAll('.thread li').length === 20);
    await add(45); await p.waitForSelector('.said:text-is("c45")'); ok(await p.locator('.thread li').count() === 21, 'no pierde el más antiguo visible');
    const more = p.locator('text=Ver comentarios anteriores'); await more.click(); await p.waitForFunction(() => document.querySelectorAll('.thread li').length === 41); await more.click(); await p.waitForFunction(() => document.querySelectorAll('.thread li').length === 46);
    ok(!(await more.count()), 'sin más'); const s = await p.locator('.said').allTextContents(); ok(s.every((x, i) => x === 'c' + i), 'orden completo');
  }),
  test('Administración: acceso protegido', async (p) => {
    await p.goto(URL_ + '/admin/ajustes'); await p.waitForSelector('text=Contraseña'); ok(!(await p.locator('text=Guardar ajustes').count()), 'oculto sin sesión'); ok(!(await p.locator('text=/registr|crear cuenta/i').count()), 'sin registro público');
    await p.fill('[type=email]', ADMIN.email); await p.fill('[type=password]', 'mala-clave'); await p.click('button:has-text("Entrar")'); await p.waitForSelector('text=Correo o contraseña incorrectos');
    await p.fill('[type=email]', 'intruso@prueba.test'); await p.fill('[type=password]', ADMIN.password); await p.click('button:has-text("Entrar")'); await p.waitForSelector('text=Esta cuenta no administra el sitio');
  }, phone),
  test('Administración desde el teléfono: crear, imagen, publicar, editar, despublicar, eliminar', async (p, ctx) => {
    await login(p); await p.click('text=Nueva entrada'); await p.fill('label:has-text("Título") input', 'Mi noticia: ¡órbita!');
    await p.click('.edit'); await p.keyboard.type('Primer párrafo con '); await p.click('[aria-label="Negrita"]'); await p.keyboard.type('énfasis'); await p.click('[aria-label="Negrita"]');
    const png = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: '#0b7a8b', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).png().toBuffer();
    await p.locator('.editor input[type=file]').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png }); await p.waitForSelector('.edit img'); await p.waitForTimeout(400); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'el editor no se desborda con imágenes grandes'); await p.screenshot({ path: '/tmp/editor.png' });
    await p.selectOption('select', 'astronomia'); await p.fill('label:has-text("Etiquetas") input', 'Nueva, Órbitas');
    await p.click('text=Guardar borrador'); await p.waitForSelector('text=Guardada como borrador'); const id = p.url().split('/').pop(); ok(/^\d{4}-\d{2}-mi-noticia-orbita$/.test(id), 'dirección limpia: ' + id);
    const pub = URL_ + '/' + id.replace(/^(\d{4})-(\d{2})-/, '$1/$2/') + '.html', v = await (await browser.newContext()).newPage();
    await v.goto(pub); await v.waitForSelector('text=Esta página no existe');
    await p.click('.savebar >> text=Publicar'); await p.waitForSelector('text=Ya está visible'); await v.reload(); await v.waitForSelector('h1:has-text("Mi noticia")');
    await v.locator('.rich img').scrollIntoViewIfNeeded(); await v.waitForFunction(() => { const i = document.querySelector('.rich img'); return i && i.complete && i.naturalWidth >= 720; });
    ok(await v.locator('.rich b, .rich strong').count() === 1, 'negrita'); const doc = (await db.doc('posts/' + id).get()).data(); ok(/^\/media\/\w{20}\.webp$/.test(doc.cover) && !doc.html.includes('blob:') && !doc.html.includes('data-real'), 'imagen definitiva en el HTML');
    await v.goto(URL_); await v.waitForSelector('.card-lead h3:has-text("Mi noticia")');
    await p.reload(); await p.waitForSelector('.edit b, .edit strong'); await p.fill('label:has-text("Título") input', 'Noticia corregida'); await p.click('.savebar >> text=Actualizar'); await p.waitForSelector('text=Ya está visible');
    ok(!(await db.doc('posts/' + id).get()).data().html.includes('blob:'), 'sin URL temporales tras editar'); await v.goto(pub); await v.waitForSelector('h1:has-text("Noticia corregida")');
    await p.click('text=Despublicar'); await p.waitForSelector('text=Guardada como borrador'); await v.reload(); await v.waitForSelector('text=Esta página no existe');
    await p.click('.savebar >> text=Eliminar'); await p.waitForURL('**/admin'); ok(!(await db.doc('posts/' + id).get()).exists, 'eliminada');
  }, phone),
  test('Administración: páginas, moderación y etiquetas', async (p) => {
    await login(p); await p.click('nav >> text=Páginas'); await p.click('text=Nueva página'); await p.fill('label:has-text("Título") input', 'Página nueva'); await p.click('.edit'); await p.keyboard.type('Hola'); await p.click('.savebar >> text=Publicar'); await p.waitForSelector('text=Publicada.');
    ok((await db.doc('pages/pagina-nueva').get()).data().html.includes('Hola'), 'página guardada');
    await db.doc('comments/mod').set({ postId: '2020-01-prueba-6', name: 'Troll', text: 'molesto', uid: 'uid-troll', official: false, status: 'visible', createdAt: new Date() });
    const v = await (await browser.newContext()).newPage(); await v.goto(P(6)); await v.locator('#comentarios').scrollIntoViewIfNeeded(); await v.waitForSelector('text=molesto');
    await p.click('nav >> text=Comentarios'); const row = p.locator('li:has-text("molesto")'); await row.locator('text=Bloquear').click(); await v.waitForSelector('text=Todavía no hay comentarios'); ok((await db.doc('bans/uid-troll').get()).exists, 'bloqueado');
    await row.locator('text=Mostrar').click(); await v.waitForSelector('text=molesto'); await row.locator('text=Eliminar').click(); await v.waitForSelector('text=Todavía no hay comentarios');
  }),
  test('Página interactiva aislada y reloj', async (p) => {
    await p.goto(URL_ + '/p/interactiva.html'); await p.frameLocator('iframe').locator('#o:has-text("aislada")').waitFor(); ok(await p.frameLocator('iframe').locator('#o').textContent() === 'aislada', 'iframe aislado');
    await p.goto(URL_ + '/p/reloj.html'); await p.waitForSelector('.zones li'); const [u, a] = await p.locator('.clock-main dd').allTextContents(); const s = (x) => x.split(':').reduce((q, y) => q * 60 + +y, 0); ok((s(a) - s(u) + 86400) % 86400 === 37, 'TAI−UTC');
  }),
  test('Entrada con cuestionario: se ejecuta aislada', async (p) => { await p.goto(P(14)); await p.frameLocator('iframe').locator('text=cuestionario activo').waitFor(); }),
  test('Noticias y NASA: respuesta, saneado, fallo y comentarios en página', async (p) => {
    // Los servicios externos se simulan: no son accesibles desde el entorno de pruebas.
    let up = true;
    await p.route('https://api.rss2json.com/**', (r) => (up ? r.fulfill({ json: { status: 'ok', items: [{ title: 'Noticia &amp; <img src=x onerror=window.__xss=1>', link: 'https://ejemplo.test/' + encodeURIComponent(r.request().url().slice(-9)), pubDate: '2026-01-02 03:04:05', description: '<b>Texto</b>' }, { title: 'mala', link: 'javascript:alert(1)' }] } }) : r.abort()));
    await p.route('https://api.nasa.gov/**', (r) => r.fulfill({ json: { title: 'Imagen de prueba', date: '2026-01-02', explanation: 'Texto', url: 'https://ejemplo.test/a.jpg', media_type: 'image' } }));
    await p.goto(URL_ + '/p/noticias.html'); await p.waitForSelector('.news .card'); ok(await p.locator('.news .card').count() === 3, 'una por fuente, sin enlaces javascript:'); ok(!(await p.evaluate(() => window.__xss)), 'XSS en titulares');
    await fill(p, 'Lectora', 'Comento la página'); await p.waitForSelector('.thread li:has-text("Lectora")');
    await p.goto(URL_ + '/p/apod.html'); await p.waitForSelector('.apod h2:has-text("Imagen de prueba")');
    up = false; await p.evaluate(() => sessionStorage.clear()); await p.goto(URL_ + '/p/noticias.html'); await p.waitForSelector('text=Las fuentes de noticias no responden');
  }),
  test('Tabla periódica', async (p) => { await p.goto(URL_ + '/tabla-periodica'); await p.waitForSelector('.el'); ok(await p.locator('.el').count() === 118, '118 elementos'); await p.click('[aria-label^="Oro,"]'); await p.waitForSelector('.el-card h2:has-text("Oro")'); }, phone),
  test('Animaciones: respeta la preferencia de movimiento reducido', async (p) => {
    await p.goto(URL_); await p.waitForSelector('.cosmos[data-mode=still]'); await p.waitForTimeout(400); const tr = () => p.locator('.body-ocean').evaluate((e) => e.style.transform); const a = await tr(); await p.evaluate(() => scrollTo(0, 300)); await p.waitForTimeout(500); ok(a === await tr(), 'no debe moverse');
  }, { reducedMotion: 'reduce' }),
  test('Animaciones: hay parallax por capas', async (p) => {
    await p.goto(URL_); await p.waitForTimeout(2500); const y = () => p.evaluate(() => ['ocean', 'moon'].map((k) => +document.querySelector('.body-' + k).style.transform.match(/px, ?(-?[\d.]+)px/)[1])); const a = await y(); await p.evaluate(() => scrollTo(0, 400)); await p.waitForTimeout(1500); const b = await y(); ok(a[0] - b[0] > 60 && a[1] - b[1] > (a[0] - b[0]) * 1.3, `capas ${a} → ${b}`);
  }),
  test('Rutas inexistentes, redirecciones, SEO y cabeceras', async (p) => {
    const r = await p.goto(URL_ + '/no-existe'); ok(r.status() === 404, 'estado 404'); await p.waitForSelector('text=Esta página no existe');
    for (const [f, t] of [['/feeds/posts/default', '/feed.xml'], ['/2020/01/', '/publicaciones'], ['/search', '/publicaciones']]) { const x = await fetch(URL_ + f, { redirect: 'manual' }); ok(x.status === 301 && x.headers.get('location') === t, `redirección ${f} → ${x.headers.get('location')}`); }
    const h = await fetch(URL_ + '/publicaciones'), html = await h.text(); ok(h.headers.get('content-security-policy')?.includes("script-src 'self'") && h.headers.get('x-content-type-options') === 'nosniff', 'cabeceras'); ok(/og:title/.test(html) && /rel="canonical"/.test(html) && /<h1>Publicaciones<\/h1>/.test(html), 'metadatos');
    ok(!(await fetch(URL_ + '/embed.html')).headers.get('content-security-policy').includes("script-src 'self'"), 'CSP propia del marco'); ok((await (await fetch(URL_ + '/robots.txt')).text()).includes('Sitemap:'), 'robots'); ok((await (await fetch(URL_ + '/sitemap.xml')).text()).includes('<urlset'), 'sitemap');
  }),
  test('Diseño adaptable: sin desbordamiento horizontal', async (p) => {
    for (const w of [320, 390, 768, 1024, 1440]) for (const u of ['/', '/publicaciones', '/2020/01/prueba-1.html', '/tabla-periodica', '/contacto', '/admin']) { await p.setViewportSize({ width: w, height: 800 }); await p.goto(URL_ + u); await p.waitForTimeout(250); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 0, `${u} a ${w}px desborda ${o}px`); }
  }),
]);
// Al final, porque cambian el estado global.
const { version } = await (await fetch(URL_ + '/data/settings.json')).json();
await db.doc('settings/site').set({ version: version ?? null }, { merge: true });
if (version) await test('Ahorro de cuota: sin cambios, una visita gasta una sola lectura', async (p) => {
  const reads = []; p.on('request', (r) => { if (r.url().includes(':8080')) reads.push(r.url()); });
  await p.goto(URL_ + '/publicaciones'); await p.waitForTimeout(1500); await p.click('text=Cargar más'); await p.waitForFunction(() => document.querySelectorAll('.card').length === 18);
  await p.locator('.card h3 a').first().click(); await p.waitForSelector('.paper .rich'); await p.waitForTimeout(500);
  ok(reads.filter((u) => !/Listen|channel/.test(u)).length === 1, `lecturas: ${reads.length}`);
});
await test('Sin Firestore: el sitio sigue legible con la copia estática', async (p) => {
  await p.route('http://127.0.0.1:8080/**', (r) => r.fulfill({ status: 429, json: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'quota' } } }));
  await p.goto(URL_ + '/categoria/quimica'); await p.waitForSelector('.card'); await p.locator('.card h3 a').first().click(); await p.waitForSelector('.paper .rich');
});
await browser.close();
for (const [g, n] of results) console.log(g ? '✓' : '✗', n);
const bad = results.filter((r) => !r[0]).length; console.log(`\n${results.length - bad} de ${results.length} pruebas superadas`);
process.exit(bad ? 1 : 0);
