import { useEffect, useState } from 'react';
import { Loading } from './ui';

/* Fuentes externas que ya usaba el sitio original. Se guardan una hora por navegador para no agotar sus límites. */
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < 3_600_000) return c.v; } catch { /* sin caché */ }
  const v = await load();
  try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch { /* sin espacio */ }
  return v;
}
const web = (u: unknown) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u.replace(/^http:/, 'https:') : '');
const text = (html: string) => new DOMParser().parseFromString(html, 'text/html').body.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const FEEDS: [string, string][] = [['NASA', 'https://www.nasa.gov/news-release/feed/'], ['ESA', 'https://www.esa.int/rssfeed/Our_Activities'], ['Space.com', 'https://www.space.com/feeds/all']];
interface Item { title: string; link: string; date: number; image: string; summary: string; source: string }
const loadNews = () => cached<Item[]>('aq-noticias', async () => {
  const all = await Promise.allSettled(FEEDS.map(async ([source, url]) => {
    const r = await fetch('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(url));
    const d = await r.json();
    if (d.status !== 'ok') throw new Error(d.message);
    return (d.items as Record<string, never>[]).map((i): Item => ({ title: text(i.title ?? ''), link: web(i.link), date: Date.parse(String(i.pubDate).replace(' ', 'T') + 'Z') || 0, image: web((i.enclosure as { link?: string } | undefined)?.link || i.thumbnail), summary: text(i.description ?? '').slice(0, 220), source }));
  }));
  const items = all.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])).filter((i) => i.link && i.title).sort((a, b) => b.date - a.date).slice(0, 12);
  if (!items.length) throw new Error('sin noticias');
  return items;
});

export function News() {
  const [items, setItems] = useState<Item[] | null>(null), [err, setErr] = useState(false);
  useEffect(() => { loadNews().then(setItems, () => setErr(true)); }, []);
  return (
    <section className="sheet" aria-label="Noticias"><div className="sheet-in">
      <p className="hint">Titulares de NASA, ESA y Space.com en su idioma original. Cada enlace abre la fuente.</p>
      {err && <p className="error" role="alert">Las fuentes de noticias no responden en este momento. Vuelve a intentarlo en unos minutos.</p>}
      {!items && !err && <Loading label="Consultando las fuentes…" />}
      <div className="grid news">{items?.map((i) => (
        <article className="card" key={i.link}>
          {i.image && <div className="card-img"><img src={i.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.parentElement!.hidden = true; }} /></div>}
          <div className="card-body"><p className="meta"><span>{i.source}</span>{i.date > 0 && <time dateTime={new Date(i.date).toISOString()}>{new Intl.DateTimeFormat('es', { dateStyle: 'long' }).format(i.date)}</time>}</p>
            <h3><a href={i.link} target="_blank" rel="noopener noreferrer" lang="en">{i.title}</a></h3><p className="excerpt" lang="en">{i.summary}</p></div>
        </article>))}</div>
    </div></section>
  );
}

interface ApodData { title: string; date: string; explanation: string; url: string; hdurl?: string; media_type: string; copyright?: string }
export function Apod() {
  const [d, setD] = useState<ApodData | null>(null), [err, setErr] = useState(false);
  useEffect(() => {
    cached<ApodData>('aq-apod', async () => {
      const r = await fetch('https://api.nasa.gov/planetary/apod?api_key=' + (import.meta.env.VITE_NASA_API_KEY || 'DEMO_KEY'));
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    }).then(setD, () => setErr(true));
  }, []);
  return (
    <section className="paper page-paper apod">
      {err && <p className="error" role="alert">La NASA no responde en este momento. Puedes ver la imagen en <a href="https://apod.nasa.gov/apod/astropix.html" target="_blank" rel="noopener noreferrer">apod.nasa.gov</a>.</p>}
      {!d && !err && <Loading label="Pidiendo la imagen a la NASA…" />}
      {d && <>
        {d.media_type === 'image' ? <a href={web(d.hdurl) || web(d.url)} target="_blank" rel="noopener noreferrer"><img src={web(d.url)} alt={d.title} /></a>
          : <iframe src={web(d.url)} title={d.title} allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" />}
        <h2 lang="en">{d.title}</h2>
        <p className="meta"><time dateTime={d.date}>{d.date}</time>{d.copyright && <span>© {d.copyright.trim()}</span>}</p>
        <p className="rich" lang="en">{d.explanation}</p>
        <p className="hint">Fuente: NASA, Astronomy Picture of the Day.</p></>}
    </section>
  );
}
