import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useSettings } from '../App';
import { Icon, Loading, PostCard, useTitle } from '../components/ui';
import { useScene } from '../cosmos/Cosmos';
import { listPosts, preloaded, queryKey } from '../data/content';
import type { PostSummary } from '../data/types';

const SIZE = 9;
export default function List() {
  const { category, label } = useParams(), [params, setParams] = useSearchParams();
  const { categories } = useSettings();
  const search = params.get('q') ?? '';
  const cat = categories.find((c) => c.id === category);
  const title = cat?.name ?? (label ? `Etiqueta: ${label}` : search ? `Resultados para «${search}»` : 'Publicaciones');
  const key = queryKey({ category, label, search });
  const [items, setItems] = useState<PostSummary[] | null>(preloaded.posts?.key === key ? preloaded.posts.items : null);
  const [next, setNext] = useState<unknown>(null), [err, setErr] = useState(false), [text, setText] = useState(search);
  useScene(category === 'quimica' ? 'quimica' : category === 'astronomia' || category === 'noticias' ? 'astronomia' : 'lectura');
  useTitle(title, { noindex: Boolean(search || label || (category && !cat)) });

  useEffect(() => setText(search), [search]);
  useEffect(() => {
    let live = true;
    if (preloaded.posts?.key !== key) setItems(null);
    setErr(false);
    listPosts({ category, label, search }, SIZE).then((r) => { if (live) { setItems(r.items); setNext(r.next); } }).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [key]); // eslint-disable-line
  const more = useCallback(async () => {
    try { const r = await listPosts({ category, label, search }, SIZE, next); setItems((i) => [...(i ?? []), ...r.items]); setNext(r.next); } catch { setErr(true); }
  }, [category, label, search, next]);

  return (
    <main id="contenido">
      <header className="page-head">
        <h1>{title}</h1>
        <nav className="chips" aria-label="Categorías">
          <Link to="/publicaciones" aria-current={!category && !label && !search ? 'page' : undefined}>Todas</Link>
          {categories.map((c) => <Link key={c.id} to={`/categoria/${c.id}`} aria-current={c.id === category ? 'page' : undefined}>{c.name}</Link>)}
        </nav>
        {!category && !label && <form className="search" id="buscar" role="search" onSubmit={(e) => { e.preventDefault(); setParams(text.trim() ? { q: text.trim() } : {}); }}>
          <input type="search" aria-label="Buscar por título o etiqueta" placeholder="Buscar por título o etiqueta" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn"><Icon name="search" /> Buscar</button>
        </form>}
      </header>
      <section className="sheet" aria-label="Listado"><div className="sheet-in">
        {err && <p className="error" role="alert">No se pudieron cargar las publicaciones. Vuelve a intentarlo.</p>}
        {!items && !err && <Loading />}
        {items && !items.length && <p className="hint">{search ? 'Ninguna publicación coincide. Prueba con otra palabra de al menos tres letras.' : 'Todavía no hay publicaciones en esta sección.'}</p>}
        {items && <div className="grid">{items.map((p) => <PostCard key={p.id} post={p} />)}</div>}
        {Boolean(next) && <p className="center"><button className="btn dark" type="button" onClick={more}>Cargar más</button></p>}
      </div></section>
    </main>
  );
}
