import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router';
import './admin.css';
import { useSetSettings, useSettings } from '../App';
import { Interactive, RichText } from '../components/RichText';
import { fmtDate, Icon, Img, Loading, useTitle } from '../components/ui';
import { firebaseReady } from '../data/firebase';
import * as api from '../data/admin';
import { pagePath, postPath, slugify } from '../data/text.js';
import type { Comment, Page, Post, Settings } from '../data/types';
import { Editor } from './Editor';

const say = (e: unknown) => { const c = (e as { code?: string }).code ?? ''; return c.includes('permission') ? 'No tienes permiso, o los datos no son válidos.' : c.includes('exhausted') ? 'Se alcanzó la cuota gratuita de hoy. Se restablece a medianoche, hora del Pacífico.' : (e as Error).message || 'Algo falló. Inténtalo de nuevo.'; };

export default function Admin() {
  const [who, setWho] = useState<api.AdminState | null>(null), [err, setErr] = useState('');
  useTitle('Administración', { noindex: true });
  useEffect(() => {
    if (!firebaseReady) return;
    let off = () => {};
    api.watchAdmin(setWho).then((f) => { off = f; }).catch((e) => setErr(say(e)));
    return () => off();
  }, []);
  if (!firebaseReady) return <main className="adm login" id="contenido"><h1>Administración</h1><p>Falta conectar Firebase. Sigue los pasos de docs/DESPLIEGUE.md.</p></main>;
  if (!who) return <main className="adm login" id="contenido">{err ? <p className="error">{err}</p> : <Loading />}</main>;
  if (who.state === 'out') return <Login />;
  if (who.state === 'denied') return (
    <main className="adm login" id="contenido"><h1>Esta cuenta no administra el sitio</h1><p>{who.email} inició sesión, pero no está en la lista de administradores. Para autorizarla, crea en Firestore el documento <code>admins/{who.uid}</code>.</p><button className="btn dark" onClick={api.logout}>Cerrar sesión</button></main>
  );
  return (
    <div className="adm">
      <header className="adm-top"><Link to="/" className="adm-site">Ver el sitio</Link><nav aria-label="Panel">
        <NavLink to="/admin" end>Entradas</NavLink><NavLink to="/admin/paginas">Páginas</NavLink><NavLink to="/admin/comentarios">Comentarios</NavLink><NavLink to="/admin/ajustes">Ajustes</NavLink></nav>
        <button type="button" onClick={api.logout}>Salir</button></header>
      <main id="contenido"><Routes>
        <Route index element={<PostTable />} />
        <Route path="entrada/:id" element={<PostForm />} />
        <Route path="paginas" element={<PageTable />} />
        <Route path="pagina/:id" element={<PageForm />} />
        <Route path="comentarios" element={<CommentTable />} />
        <Route path="ajustes" element={<SettingsForm />} />
        <Route path="*" element={<p>Esta sección no existe.</p>} />
      </Routes></main>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState(''), [pass, setPass] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setMsg(''); try { await api.login(email, pass); } catch (x) { setMsg((x as Error).message); setBusy(false); } };
  return (
    <main className="adm login" id="contenido"><h1>Administración</h1><form onSubmit={go}>
      <label>Correo<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Contraseña<input type="password" autoComplete="current-password" required value={pass} onChange={(e) => setPass(e.target.value)} /></label>
      {msg && <p role="alert" className="error">{msg}</p>}
      <button className="btn dark" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      <button className="linkish" type="button" onClick={async () => { if (!email) { setMsg('Escribe primero tu correo.'); return; } await api.resetPassword(email).catch(() => {}); setMsg('Si la cuenta existe, recibirás un correo para cambiar la contraseña.'); }}>Olvidé mi contraseña</button>
    </form></main>
  );
}

const Status = ({ s }: { s: string }) => <span className={s === 'published' ? 'st on' : 'st'}>{s === 'published' ? 'Publicada' : 'Borrador'}</span>;

function PostTable() {
  const [items, setItems] = useState<Post[] | null>(null), [next, setNext] = useState<number | null>(null), [err, setErr] = useState('');
  const load = (c: number | null) => api.adminPosts(c).then((r) => { setItems((i) => (c ? [...(i ?? []), ...r.items] : r.items)); setNext(r.next); }).catch((e) => setErr(say(e)));
  useEffect(() => { load(null); }, []);
  return <><div className="adm-head"><h1>Entradas</h1><Link className="btn dark" to="/admin/entrada/nueva">Nueva entrada</Link></div>
    {err && <p className="error">{err}</p>}{!items && !err && <Loading />}{items?.length === 0 && <p className="hint">Aún no hay entradas. Crea la primera.</p>}
    <ul className="rows">{items?.map((p) => <li key={p.id}><Link to={`/admin/entrada/${p.id}`}>{p.title}</Link><p><Status s={p.status} /> {fmtDate(p.publishedAt)}</p></li>)}</ul>
    {next && <button className="btn ghost" onClick={() => load(next)}>Cargar más</button>}</>;
}

/** Avisa si se intenta cerrar la pestaña con cambios sin guardar. */
function useDirty() {
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f); }, [dirty]);
  return [dirty, setDirty] as const;
}
const localInput = (t: number) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function SaveBar({ dirty, busy, msg, published, onSave, onDelete, view }: { dirty: boolean; busy: boolean; msg: ReactNode; published: boolean; onSave: (s: 'draft' | 'published') => void; onDelete?: () => void; view?: string }) {
  return <div className="savebar"><p role="status">{msg || (dirty ? 'Cambios sin guardar' : '')}</p>
    {onDelete && <button type="button" className="linkish danger" disabled={busy} onClick={onDelete}>Eliminar</button>}
    {published && view && <Link className="linkish" to={view}>Ver</Link>}
    <button type="button" className="btn ghost" disabled={busy} onClick={() => onSave('draft')}>{published ? 'Despublicar' : 'Guardar borrador'}</button>
    <button type="button" className="btn dark" disabled={busy} onClick={() => onSave('published')}>{busy ? 'Guardando…' : published ? 'Actualizar' : 'Publicar'}</button></div>;
}

function PostForm() {
  const { id } = useParams(), nav = useNavigate(), { categories, siteName } = useSettings();
  const [p, setP] = useState<api.PostDraft | null | undefined>(undefined), [labels, setLabels] = useState(''), [msg, setMsg] = useState<ReactNode>(''), [busy, setBusy] = useState(false), [preview, setPreview] = useState(false);
  const [dirty, setDirty] = useDirty(), loaded = useRef('');
  useEffect(() => {
    if (loaded.current && loaded.current === id) return; // recién creada: ya está en pantalla
    loaded.current = id!;
    if (id === 'nueva') { setP({ title: '', html: '', excerpt: '', cover: '', author: siteName, category: categories[0]?.id ?? '', labels: [], status: 'draft', publishedAt: Date.now() }); return; }
    api.adminGet<Post>('posts', id!).then((x) => { setP(x); setLabels(x?.labels.join(', ') ?? ''); }).catch((e) => setMsg(say(e)));
  }, [id]); // eslint-disable-line
  if (p === undefined) return msg ? <p className="error">{msg}</p> : <Loading />;
  if (p === null) return <p>Esta entrada ya no existe.</p>;
  const set = (x: Partial<api.PostDraft>) => { setP((o) => ({ ...o!, ...x })); setDirty(true); setMsg(''); };
  const save = async (status: 'draft' | 'published') => {
    setBusy(true); setMsg('');
    try {
      const n = await api.savePost({ ...p, status, labels: labels.split(',') });
      setP({ ...p, id: n, status }); setDirty(false); loaded.current = n;
      if (!p.id) nav(`/admin/entrada/${n}`, { replace: true });
      setMsg(status === 'published' ? 'Publicada. Ya está visible en el sitio.' : 'Guardada como borrador. No es visible al público.');
    } catch (e) { setMsg(<span className="error">{say(e)}</span>); } finally { setBusy(false); }
  };
  const del = async () => { if (!confirm(`¿Eliminar «${p.title}» y sus comentarios? No se puede deshacer.`)) return; setBusy(true); try { await api.deletePost(p.id!); nav('/admin'); } catch (e) { setMsg(<span className="error">{say(e)}</span>); setBusy(false); } };
  const cover = async (f?: File) => { if (!f) return; setMsg('Subiendo imagen…'); try { set({ cover: await api.uploadImage(f) }); } catch (e) { setMsg(<span className="error">{say(e)}</span>); } };
  return <form className="form" onSubmit={(e) => e.preventDefault()}>
    <div className="adm-head"><h1>{p.id ? 'Editar entrada' : 'Nueva entrada'}</h1><button type="button" className="btn ghost" onClick={() => setPreview(!preview)}>{preview ? 'Seguir editando' : 'Vista previa'}</button></div>
    {preview ? <article className="paper"><h1>{p.title}</h1><RichText html={p.html} /></article> : <>
      <label>Título<input value={p.title} maxLength={300} onChange={(e) => set({ title: e.target.value })} /></label>
      {/<script/i.test(p.html) ? <label>Código HTML (esta entrada es interactiva)<textarea className="code" rows={18} spellCheck={false} value={p.html} onChange={(e) => set({ html: e.target.value })} /></label> : <div className="field"><span>Contenido</span><Editor initial={p.html} onChange={(html) => set({ html })} /></div>}
      <div className="cols"><label>Categoría<select value={p.category} onChange={(e) => set({ category: e.target.value })}><option value="">Sin categoría</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Etiquetas, separadas por comas<input value={labels} onChange={(e) => { setLabels(e.target.value); setDirty(true); }} /></label>
        <label>Autor<input value={p.author} maxLength={120} onChange={(e) => set({ author: e.target.value })} /></label>
        <label>Fecha<input type="datetime-local" value={localInput(p.publishedAt)} onChange={(e) => { const t = new Date(e.target.value).getTime(); if (t) set({ publishedAt: t }); }} /></label></div>
      <label>Resumen (si lo dejas vacío se toma del texto)<textarea rows={3} maxLength={400} value={p.excerpt} onChange={(e) => set({ excerpt: e.target.value })} /></label>
      <div className="field"><span>Imagen destacada (si no eliges, se usa la primera del texto)</span>{p.cover && <Img className="cover-prev" src={p.cover} />}
        <div className="inline"><label className="btn ghost filebtn">Elegir imagen<input type="file" accept="image/*" onChange={(e) => cover(e.target.files?.[0])} /></label>{p.cover && <button type="button" className="linkish" onClick={() => set({ cover: '' })}>Quitar</button>}</div></div>
    </>}
    <SaveBar dirty={dirty} busy={busy} msg={msg} published={p.status === 'published'} onSave={save} onDelete={p.id ? del : undefined} view={p.id && postPath(p.id)} />
  </form>;
}

function PageTable() {
  const [items, setItems] = useState<Page[] | null>(null), [err, setErr] = useState('');
  useEffect(() => { api.adminPages().then(setItems).catch((e) => setErr(say(e))); }, []);
  return <><div className="adm-head"><h1>Páginas</h1><Link className="btn dark" to="/admin/pagina/nueva">Nueva página</Link></div>{err && <p className="error">{err}</p>}{!items && !err && <Loading />}
    <ul className="rows">{items?.map((p) => <li key={p.id}><Link to={`/admin/pagina/${p.id}`}>{p.title}</Link><p><Status s={p.status} /> {p.path}</p></li>)}</ul></>;
}
type PageDraft = Omit<Page, 'id' | 'path' | 'updatedAt'> & { id?: string };
function PageForm() {
  const { id } = useParams(), nav = useNavigate();
  const [p, setP] = useState<PageDraft | null | undefined>(undefined), [msg, setMsg] = useState<ReactNode>(''), [busy, setBusy] = useState(false), [preview, setPreview] = useState(false), [dirty, setDirty] = useDirty(), loaded = useRef('');
  useEffect(() => {
    if (loaded.current && loaded.current === id) return;
    loaded.current = id!;
    if (id === 'nueva') setP({ title: '', html: '', kind: 'article', status: 'draft' });
    else api.adminGet<Page>('pages', id!).then(setP).catch((e) => setMsg(say(e)));
  }, [id]);
  if (p === undefined) return msg ? <p className="error">{msg}</p> : <Loading />;
  if (p === null) return <p>Esta página ya no existe.</p>;
  const set = (x: Partial<PageDraft>) => { setP((o) => ({ ...o!, ...x })); setDirty(true); setMsg(''); };
  const save = async (status: 'draft' | 'published') => {
    setBusy(true); setMsg('');
    try { const n = await api.savePage({ ...p, status }); setP({ ...p, id: n, status }); setDirty(false); loaded.current = n; if (!p.id) nav(`/admin/pagina/${n}`, { replace: true }); setMsg(status === 'published' ? 'Publicada. Para mostrarla en el menú, agrégala en Ajustes.' : 'Guardada como borrador.'); } catch (e) { setMsg(<span className="error">{say(e)}</span>); } finally { setBusy(false); }
  };
  const del = async () => { if (!confirm(`¿Eliminar «${p.title}»? No se puede deshacer.`)) return; setBusy(true); try { await api.deletePage(p.id!); nav('/admin/paginas'); } catch (e) { setMsg(<span className="error">{say(e)}</span>); setBusy(false); } };
  return <form className="form" onSubmit={(e) => e.preventDefault()}>
    <div className="adm-head"><h1>{p.id ? 'Editar página' : 'Nueva página'}</h1><button type="button" className="btn ghost" onClick={() => setPreview(!preview)}>{preview ? 'Seguir editando' : 'Vista previa'}</button></div>
    {preview ? <article className="paper"><h1>{p.title}</h1>{p.kind === 'interactive' ? <Interactive html={p.html} title={p.title} /> : <RichText html={p.html} />}</article> : <>
      <label>Título<input value={p.title} maxLength={300} onChange={(e) => set({ title: e.target.value })} /></label>
      <label>Tipo<select value={p.kind} onChange={(e) => set({ kind: e.target.value as Page['kind'] })}><option value="article">Texto e imágenes</option><option value="interactive">Interactiva (código HTML con scripts)</option><option value="clock">Reloj mundial</option><option value="news">Noticias espaciales externas</option><option value="apod">Imagen del día de la NASA</option></select></label>
      {p.kind === 'interactive' ? <label>Código HTML<textarea className="code" rows={20} spellCheck={false} value={p.html} onChange={(e) => set({ html: e.target.value })} /></label> : <div className="field"><span>Contenido</span><Editor key={p.kind} initial={p.html} onChange={(html) => set({ html })} /></div>}</>}
    <SaveBar dirty={dirty} busy={busy} msg={msg} published={p.status === 'published'} onSave={save} onDelete={p.id ? del : undefined} view={p.id && pagePath(p.id)} />
  </form>;
}

function CommentTable() {
  const [items, setItems] = useState<Comment[] | null>(null), [size, setSize] = useState(30), [err, setErr] = useState('');
  useEffect(() => { let off = () => {}, dead = false; api.watchLatestComments(size, setItems, (e) => setErr(say(e))).then((f) => { if (dead) f(); else off = f; }); return () => { dead = true; off(); }; }, [size]);
  const run = (f: () => Promise<unknown>) => { setErr(''); f().catch((e) => setErr(say(e))); };
  return <><div className="adm-head"><h1>Comentarios</h1></div>{err && <p className="error">{err}</p>}{!items && !err && <Loading />}{items?.length === 0 && <p className="hint">Aún no hay comentarios.</p>}
    <ul className="rows com">{items?.map((c) => <li key={c.id} className={c.status === 'hidden' ? 'hid' : ''}><p><b>{c.name}</b> · {fmtDate(c.createdAt)}{c.status === 'hidden' && ' · Oculto'}</p><p className="said">{c.text}</p>
      <div className="inline"><Link className="linkish" to={(c.postId.startsWith('pagina:') ? pagePath(c.postId.slice(7)) : postPath(c.postId)) + '#comentarios'}>Ver contexto</Link>
        <button className="linkish" onClick={() => run(() => api.setCommentStatus(c.id, c.status === 'hidden' ? 'visible' : 'hidden'))}>{c.status === 'hidden' ? 'Mostrar' : 'Ocultar'}</button>
        <button className="linkish danger" onClick={() => confirm('¿Eliminar este comentario? No se puede deshacer.') && run(() => api.deleteComment(c.id))}>Eliminar</button>
        {c.uid && !c.official && <button className="linkish danger" onClick={() => confirm(`¿Bloquear a quien escribió como «${c.name}»? No podrá volver a comentar desde ese navegador y se ocultarán sus comentarios.`) && run(() => api.banAuthor(c.uid))}>Bloquear</button>}</div></li>)}</ul>
    {items && items.length >= size && <button className="btn ghost" onClick={() => setSize(size + 30)}>Cargar más</button>}</>;
}

function Rows<T>({ items, onChange, blank, render }: { items: T[]; onChange: (v: T[]) => void; blank: T; render: (v: T, set: (x: Partial<T>) => void) => ReactNode }) {
  const move = (i: number, d: number) => { const a = [...items]; [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a); };
  return <div className="multi">{items.map((v, i) => <div className="multi-row" key={i}>{render(v, (x) => onChange(items.map((o, j) => (j === i ? { ...o, ...x } : o))))}
    <div className="multi-act"><button type="button" aria-label="Subir" disabled={!i} onClick={() => move(i, -1)}><Icon name="up" /></button><button type="button" aria-label="Bajar" disabled={i === items.length - 1} onClick={() => move(i, 1)}><Icon name="down" /></button><button type="button" aria-label="Quitar" onClick={() => onChange(items.filter((_, j) => j !== i))}><Icon name="trash" /></button></div></div>)}
    <button type="button" className="btn ghost" onClick={() => onChange([...items, blank])}>Agregar</button></div>;
}

function SettingsForm() {
  const current = useSettings(), apply = useSetSettings();
  const [s, setS] = useState<Settings>(current), [msg, setMsg] = useState<ReactNode>(''), [dirty, setDirty] = useDirty(), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const set = (x: Partial<Settings>) => { setS((o) => ({ ...o, ...x })); setDirty(true); setMsg(''); };
  const save = async () => {
    try {
      const clean = { ...s, categories: s.categories.filter((c) => c.name.trim()).map((c) => ({ ...c, id: c.id || slugify(c.name) })), nav: s.nav.filter((n) => n.label.trim() && n.path.startsWith('/')), socials: s.socials.filter((n) => /^https:\/\//.test(n.url)), banners: s.banners.filter((b) => b.image) };
      await api.saveSettings(clean); setS(clean); apply(clean); setDirty(false); setMsg('Ajustes guardados.');
    } catch (e) { setMsg(<span className="error">{say(e)}</span>); }
  };
  return <form className="form" onSubmit={(e) => e.preventDefault()}><div className="adm-head"><h1>Ajustes</h1></div>
    <label>Nombre del sitio<input value={s.siteName} maxLength={80} onChange={(e) => set({ siteName: e.target.value })} /></label>
    <label>Lema<input value={s.tagline} maxLength={160} onChange={(e) => set({ tagline: e.target.value })} /></label>
    <label>Descripción (portada y buscadores)<textarea rows={3} maxLength={400} value={s.description} onChange={(e) => set({ description: e.target.value })} /></label>
    <label>Correo de contacto público (opcional)<input type="email" value={s.email} onChange={(e) => set({ email: e.target.value })} /></label>
    <label className="check"><input type="checkbox" checked={s.commentsEnabled} onChange={(e) => set({ commentsEnabled: e.target.checked })} /> Permitir comentarios nuevos en todo el sitio</label>
    <fieldset><legend>Categorías</legend><Rows items={s.categories} blank={{ id: '', name: '' }} onChange={(categories) => set({ categories })} render={(c, f) => <input aria-label="Nombre de la categoría" value={c.name} onChange={(e) => f({ name: e.target.value })} />} /></fieldset>
    <fieldset><legend>Menú</legend><Rows items={s.nav} blank={{ label: '', path: '/' }} onChange={(nav) => set({ nav })} render={(n, f) => <><input aria-label="Texto" placeholder="Texto" value={n.label} onChange={(e) => f({ label: e.target.value })} /><input aria-label="Dirección" placeholder="/p/mi-pagina.html" value={n.path} onChange={(e) => f({ path: e.target.value })} /><label className="check"><input type="checkbox" checked={!!n.main} onChange={(e) => f({ main: e.target.checked })} /> En la barra principal</label></>} /></fieldset>
    <fieldset><legend>Imágenes destacadas de la portada</legend><Rows items={s.banners} blank={{ image: '', alt: '' }} onChange={(banners) => set({ banners })} render={(b, f) => <>{b.image && <Img className="cover-prev" src={b.image} alt="" />}<label className="btn ghost filebtn">{b.image ? 'Cambiar imagen' : 'Elegir imagen'}<input type="file" accept="image/*" onChange={async (e) => { const x = e.target.files?.[0]; if (x) try { setMsg('Subiendo imagen…'); f({ image: await api.uploadImage(x) }); } catch (y) { setMsg(<span className="error">{say(y)}</span>); } }} /></label><input aria-label="Descripción de la imagen" placeholder="Descripción de la imagen" value={b.alt} onChange={(e) => f({ alt: e.target.value })} /><input aria-label="Enlace opcional" placeholder="Enlace opcional" value={b.link ?? ''} onChange={(e) => f({ link: e.target.value })} /></>} /></fieldset>
    <fieldset><legend>Redes sociales</legend><Rows items={s.socials} blank={{ label: '', url: 'https://' }} onChange={(socials) => set({ socials })} render={(n, f) => <><input aria-label="Red" placeholder="Red" value={n.label} onChange={(e) => f({ label: e.target.value })} /><input aria-label="Dirección" value={n.url} onChange={(e) => f({ url: e.target.value })} /></>} /></fieldset>
    <fieldset><legend>Cambiar una etiqueta en todas las entradas</legend><div className="cols"><label>Etiqueta actual<input value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>Nuevo nombre (vacío la elimina)<input value={to} onChange={(e) => setTo(e.target.value)} /></label></div>
      <button type="button" className="btn ghost" disabled={!from.trim()} onClick={() => confirm(to.trim() ? `¿Cambiar «${from}» por «${to}» en todas las entradas?` : `¿Quitar «${from}» de todas las entradas?`) && api.renameLabel(from.trim(), to).then((n) => { setMsg(`${n} entradas actualizadas.`); setFrom(''); setTo(''); }).catch((e) => setMsg(<span className="error">{say(e)}</span>))}>Aplicar</button></fieldset>
    <div className="savebar"><p role="status">{msg || (dirty ? 'Cambios sin guardar' : '')}</p><button type="button" className="btn dark" onClick={save}>Guardar ajustes</button></div></form>;
}
