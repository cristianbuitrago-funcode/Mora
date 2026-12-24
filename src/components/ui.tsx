import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { mediaUrl } from '../data/content';
import type { PostSummary } from '../data/types';
import { useSettings } from '../App';

const P: Record<string, ReactNode> = {
  menu: <path d="M3 6h18M3 12h18M3 18h18" />, close: <path d="m5 5 14 14M19 5 5 19" />, search: <><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 5 5" /></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />, share: <><circle cx="18" cy="5" r="2.6" /><circle cx="6" cy="12" r="2.6" /><circle cx="18" cy="19" r="2.6" /><path d="m8.3 10.7 7.4-4.4m-7.4 7 7.4 4.4" /></>,
  up: <path d="m6 14 6-6 6 6" />, down: <path d="m6 10 6 6 6-6" />, trash: <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7" />,
  X: <path d="M4 4l16 16M20 4 4 20" />, Facebook: <path d="M17 3h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V7.5a.5.5 0 0 1 .5-.5H17Z" />,
  Instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.2 6.8h.01" /></>, YouTube: <><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 5 3-5 3Z" /></>,
  link: <path d="M9 15l6-6M10 6l2-2a4.5 4.5 0 0 1 6.5 6.5l-2 2M14 18l-2 2a4.5 4.5 0 0 1-6.5-6.5l2-2" />,
};
export const Icon = ({ name }: { name: string }) => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name] ?? P.link}</svg>
);

export const Loading = ({ label = 'Cargando…' }) => <p className="loading" role="status"><span className="orbit" aria-hidden="true" />{label}</p>;

/** Hora de Bogotá, la del proyecto: la fecha es la misma para cualquier visitante. */
export const fmtDate = (t: number) => new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' }).format(t);

export function useTitle(title: string, opts: { description?: string; noindex?: boolean } = {}) {
  const { siteName } = useSettings();
  const { description, noindex } = opts;
  useEffect(() => {
    document.title = title ? `${title} · ${siteName}` : siteName;
    const meta = (n: string, v?: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${n}"]`);
      if (!v) { el?.remove(); return; }
      if (!el) { el = document.createElement('meta'); el.name = n; document.head.append(el); }
      el.content = v;
    };
    meta('description', description); meta('robots', noindex ? 'noindex' : undefined);
    const c = document.head.querySelector<HTMLLinkElement>('link[rel=canonical]');
    if (c) c.href = new URL(c.href).origin + location.pathname;
  }, [title, siteName, description, noindex]);
}

const mediaId = (src: string) => src.match(/^\/media\/([A-Za-z0-9]{20})\.\w+$/)?.[1];
/** Las imágenes se sirven como archivo estático; las recién subidas salen de Firestore hasta la siguiente exportación. */
export function Img({ src, alt = '', eager, className }: { src: string; alt?: string; eager?: boolean; className?: string }) {
  const [url, setUrl] = useState(src);
  useEffect(() => setUrl(src), [src]);
  return <img className={className} src={url} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async"
    onError={() => { const id = url === src && mediaId(src); if (id) mediaUrl(id).then((u) => u && setUrl(u)); }} />;
}
export const swapBrokenMedia = (img: HTMLImageElement) => {
  const id = mediaId(img.getAttribute('src') || '');
  if (id) mediaUrl(id).then((u) => { if (u) img.src = u; });
};

/** Miniatura de 640 px generada en la migración, si existe. */
const thumb = (src: string) => src.replace(/^(\/media\/blogger-[0-9a-f]+)\.\w+$/, '$1-640.webp');

export function PostCard({ post, lead }: { post: PostSummary; lead?: boolean }) {
  const { categories } = useSettings();
  const cat = categories.find((c) => c.id === post.category)?.name;
  return (
    <article className={lead ? 'card card-lead' : 'card'}>
      {post.cover ? <div className="card-img"><Img src={lead ? post.cover : thumb(post.cover)} eager={lead} /></div> : <div className="card-img card-noimg" aria-hidden="true"><img src="/favicon.svg" alt="" /></div>}
      <div className="card-body">
        <p className="meta">{cat && <span>{cat}</span>}<time dateTime={new Date(post.publishedAt).toISOString()}>{fmtDate(post.publishedAt)}</time></p>
        <h3><Link to={post.path}>{post.title}</Link></h3>
        {post.excerpt && <p className="excerpt">{post.excerpt}</p>}
      </div>
    </article>
  );
}

export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="message"><h2>{title}</h2>{children}</div>;
}
