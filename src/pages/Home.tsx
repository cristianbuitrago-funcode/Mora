import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useSettings } from '../App';
import { Socials } from '../components/Chrome';
import { Icon, Img, Loading, PostCard, useTitle } from '../components/ui';
import { useScrollScenes } from '../cosmos/Cosmos';
import { listPosts, preloaded } from '../data/content';
import type { PostSummary } from '../data/types';

function UtcClock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 1000); return () => clearInterval(i); }, []);
  return <p className="big-clock"><time dateTime={t.toISOString()}>{t.toISOString().slice(11, 19)}</time><span>UTC</span></p>;
}

const HOME = 7;
export default function Home() {
  const s = useSettings();
  const [posts, setPosts] = useState<PostSummary[] | null>(preloaded.lists?.home ?? null);
  const [worlds, setWorlds] = useState<Record<string, PostSummary[]>>(preloaded.lists ?? {});
  const [err, setErr] = useState(false);
  useTitle('', { description: s.description });
  useScrollScenes();
  useEffect(() => { listPosts({}, HOME).then((r) => setPosts(r.items)).catch(() => setErr(true));
    for (const category of ['astronomia', 'quimica']) listPosts({ category }, 3).then((r) => setWorlds((w) => ({ ...w, [category]: r.items }))).catch(() => {});
  }, []);

  const path = (id: string, fallback: string) => s.nav.find((n) => n.path.includes(id))?.path ?? fallback;
  const [lead, ...recent] = posts ?? [];

  const world = (scene: string, cat: string, title: string, extra?: React.ReactNode) => {
    const list = worlds[cat] ?? [];
    return (
      <section className="world" data-scene={scene}>
        <div className="world-in">
          <h2>{title}</h2>
          {list.length > 0 && <ul className="plain-list">{list.map((p) => <li key={p.id}><Link to={p.path}>{p.title}</Link></li>)}</ul>}
          <p className="actions"><Link className="btn" to={`/categoria/${cat}`}>Ver {title}</Link>{extra}</p>
        </div>
      </section>
    );
  };

  return (
    <main id="contenido">
      <section className="hero" data-scene="espacio">
        <h1>{s.siteName}</h1>
        {(s.tagline || s.description) && <p className="lede">{s.tagline || s.description}</p>}
        <p className="actions"><Link className="btn" to="/publicaciones">Leer publicaciones</Link><Link className="btn ghost" to={path('convertidor', '/p/convertidor-cientifico.html')}>Noticias astronómicas</Link></p>
      </section>

      <section className="sheet" aria-labelledby="h-rec">
        <div className="sheet-in">
          <div className="sheet-head"><h2 id="h-rec">Publicaciones recientes</h2><Link className="more" to="/publicaciones">Ver todas <Icon name="arrow" /></Link></div>
          {!posts && !err && <Loading />}
          {err && <p className="error">No se pudieron cargar las publicaciones. Recarga la página para intentarlo de nuevo.</p>}
          {posts && !posts.length && <p className="hint">Aún no hay publicaciones.</p>}
          {lead && <PostCard post={lead} lead />}
          {recent.length > 0 && <div className="grid">{recent.slice(0, 6).map((p) => <PostCard key={p.id} post={p} />)}</div>}
        </div>
      </section>

      {world('astronomia', 'astronomia', 'Astronomía', <Link className="btn ghost" to={path('convertidor', '/p/convertidor-cientifico.html')}>Noticias astronómicas</Link>)}
      {world('quimica', 'quimica', 'Química', <Link className="btn ghost" to="/tabla-periodica">Tabla periódica</Link>)}

      <section className="world" data-scene="tiempo">
        <div className="world-in"><h2>Tiempo atómico mundial</h2><UtcClock /><p className="actions"><Link className="btn" to={path('reloj', '/p/reloj-mundial_23.html')}>Ver el reloj mundial</Link></p></div>
      </section>

      {s.banners.length > 0 && (
        <section className="sheet" aria-labelledby="h-dest"><div className="sheet-in"><div className="sheet-head"><h2 id="h-dest">Destacados</h2></div>
          <div className="banners">{s.banners.map((b) => (b.link ? <a key={b.image} href={b.link}><Img src={b.image} alt={b.alt} /></a> : <Img key={b.image} src={b.image} alt={b.alt} />))}</div></div></section>
      )}

      <section className="world last" data-scene="horizonte">
        <div className="world-in"><h2>Comunidad</h2>
          {s.description && <p>{s.description}</p>}
          <p>Cada publicación tiene su propia conversación en tiempo real. Escribe tu nombre y comenta, sin crear una cuenta.</p>
          <Socials labels />
          <p className="actions">{lead && <Link className="btn" to={`${lead.path}#comentarios`}>Comentar la más reciente</Link>}<Link className="btn ghost" to={path('apoyanos', '/p/apoyanos.html')}>Apóyanos</Link></p></div>
      </section>
    </main>
  );
}
