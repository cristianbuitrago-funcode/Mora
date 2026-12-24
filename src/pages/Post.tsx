import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useSettings } from '../App';
import { Comments } from '../components/Comments';
import { Interactive, RichText } from '../components/RichText';
import { fmtDate, Icon, Img, Loading, PostCard, useTitle } from '../components/ui';
import { useScene } from '../cosmos/Cosmos';
import { getPost, listPosts, preloaded } from '../data/content';
import { postIdFromPath } from '../data/text.js';
import type { Post, PostSummary } from '../data/types';
import { NotFound } from './Info';

function Share({ title }: { title: string }) {
  const [done, setDone] = useState(false);
  const url = location.origin + location.pathname, u = encodeURIComponent(url), t = encodeURIComponent(title);
  return (
    <div className="share"><span>Compartir</span>
      <a href={`https://wa.me/?text=${t}%20${u}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <a href={`https://www.facebook.com/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer">Facebook</a>
      <a href={`https://twitter.com/intent/tweet?url=${u}&text=${t}`} target="_blank" rel="noopener noreferrer">X</a>
      <a href={`https://t.me/share/url?url=${u}&text=${t}`} target="_blank" rel="noopener noreferrer">Telegram</a>
      <button type="button" onClick={async () => {
        try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title, url }); else { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); } } catch { /* cancelado */ }
      }}><Icon name="share" />{done ? 'Enlace copiado' : 'Copiar enlace'}</button>
    </div>
  );
}

export default function PostPage() {
  const { pathname } = useLocation(), { file } = useParams();
  const id = postIdFromPath(pathname);
  const seed = preloaded.post?.id === id ? preloaded.post : undefined;
  const [post, setPost] = useState<Post | null | undefined>(seed), [err, setErr] = useState(false);
  const [related, setRelated] = useState<PostSummary[]>([]);
  const { categories } = useSettings();
  useScene('lectura');
  useTitle(post ? post.title : post === null ? 'Página no encontrada' : '', { description: post?.excerpt, noindex: post === null });

  useEffect(() => {
    let live = true;
    if (preloaded.post?.id !== id) setPost(undefined);
    setErr(false); setRelated([]);
    getPost(id).then((p) => {
      if (!live) return;
      setPost(p);
      if (p) listPosts(p.labels[0] ? { label: p.labels[0] } : p.category ? { category: p.category } : {}, 4).then((r) => live && setRelated(r.items.filter((x) => x.id !== p.id).slice(0, 3))).catch(() => {});
    }).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [id]);

  if (post === null || !file?.endsWith('.html')) return <NotFound />;
  if (!post) return <main id="contenido" className="reading">{err ? <p className="error" role="alert">No se pudo cargar la publicación. Revisa tu conexión.</p> : <Loading />}</main>;
  const cat = categories.find((c) => c.id === post.category);
  // Si la portada ya aparece dentro del texto no se repite.
  const showCover = post.cover.startsWith('/') && !post.html.includes(post.cover);
  return (
    <main id="contenido" className="reading">
      <article className="paper">
        <header>
          <p className="meta">{cat && <Link to={`/categoria/${cat.id}`}>{cat.name}</Link>}<time dateTime={new Date(post.publishedAt).toISOString()}>{fmtDate(post.publishedAt)}</time>{post.author && <span>Por {post.author}</span>}</p>
          <h1>{post.title}</h1>
        </header>
        {showCover && <Img className="cover" src={post.cover} eager />}
        {/<script/i.test(post.html) ? <Interactive html={post.html} title={post.title} /> : <RichText html={post.html} />}
        {post.labels.length > 0 && <ul className="tags" aria-label="Etiquetas">{post.labels.map((l) => <li key={l}><Link to={`/etiqueta/${encodeURIComponent(l)}`}>{l}</Link></li>)}</ul>}
        <Share title={post.title} />
        <Comments key={post.id} postId={post.id} />
      </article>
      {related.length > 0 && <aside className="related" aria-labelledby="t-rel"><h2 id="t-rel">Sigue leyendo</h2><div className="grid">{related.map((p) => <PostCard key={p.id} post={p} />)}</div></aside>}
    </main>
  );
}
