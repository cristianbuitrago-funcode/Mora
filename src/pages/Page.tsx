import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { Interactive, RichText } from '../components/RichText';
import { Loading, useTitle } from '../components/ui';
import { Comments } from '../components/Comments';
import { Apod, News } from '../components/Space';
import { WorldClock } from '../components/WorldClock';
import { useScene } from '../cosmos/Cosmos';
import { getPage, preloaded } from '../data/content';
import type { Page } from '../data/types';
import { NotFound } from './Info';

export default function StaticPage() {
  const id = (useParams().file ?? '').replace(/\.html$/, '');
  const [page, setPage] = useState<Page | null | undefined>(preloaded.page?.id === id ? preloaded.page : undefined), [err, setErr] = useState(false);
  useScene(page?.kind === 'clock' || id.includes('reloj') ? 'tiempo' : id.includes('convertidor') || id.includes('imagen') ? 'astronomia' : id.includes('apoyanos') ? 'horizonte' : 'lectura');
  useTitle(page ? page.title : page === null ? 'Página no encontrada' : '', { noindex: page === null });
  useEffect(() => {
    let live = true;
    if (preloaded.page?.id !== id) setPage(undefined);
    getPage(id).then((p) => live && setPage(p)).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [id]);
  // Sustituida por la tabla propia; Hosting redirige también las visitas directas.
  if (id === 'tabla-periodica-de-los-elementos') return <Navigate to="/tabla-periodica" replace />;
  if (page === null) return <NotFound />;
  if (!page) return <main id="contenido" className="reading">{err ? <p className="error" role="alert">No se pudo cargar la página. Revisa tu conexión.</p> : <Loading />}</main>;
  return (
    <main id="contenido">
      <header className="page-head"><h1>{page.title}</h1></header>
      {page.kind === 'clock' && <WorldClock />}
      {page.kind === 'apod' && <Apod />}
      {page.kind === 'news' && <News />}
      {page.html && <div className="paper page-paper">{page.kind === 'interactive' ? <Interactive html={page.html} title={page.title} /> : <RichText html={page.html} />}</div>}
      {page.kind === 'news' && <div className="paper page-paper"><Comments postId={'pagina:' + page.id} /></div>}
    </main>
  );
}
