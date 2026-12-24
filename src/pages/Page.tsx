import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Interactive, RichText } from '../components/RichText';
import { Loading, useTitle } from '../components/ui';
import { WorldClock } from '../components/WorldClock';
import { useScene } from '../cosmos/Cosmos';
import { getPage, preloaded } from '../data/content';
import type { Page } from '../data/types';
import { NotFound } from './Info';

export default function StaticPage() {
  const id = (useParams().file ?? '').replace(/\.html$/, '');
  const [page, setPage] = useState<Page | null | undefined>(preloaded.page?.id === id ? preloaded.page : undefined), [err, setErr] = useState(false);
  useScene(page?.kind === 'clock' || id.includes('reloj') ? 'tiempo' : id.includes('convertidor') || id.includes('noticias') ? 'astronomia' : id.includes('apoyanos') ? 'horizonte' : 'lectura');
  useTitle(page ? page.title : page === null ? 'Página no encontrada' : '', { noindex: page === null });
  useEffect(() => {
    let live = true;
    if (preloaded.page?.id !== id) setPage(undefined);
    getPage(id).then((p) => live && setPage(p)).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [id]);
  if (page === null) return <NotFound />;
  if (!page) return <main id="contenido" className="reading">{err ? <p className="error" role="alert">No se pudo cargar la página. Revisa tu conexión.</p> : <Loading />}</main>;
  return (
    <main id="contenido">
      <header className="page-head"><h1>{page.title}</h1></header>
      {page.kind === 'clock' && <WorldClock />}
      {page.html && <div className="paper page-paper">{page.kind === 'interactive' ? <Interactive html={page.html} title={page.title} /> : <RichText html={page.html} />}</div>}
    </main>
  );
}
