import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSettings } from '../App';
import { CommentError, LIMITS, olderComments, sendComment, watchComments } from '../data/comments';
import { firebaseReady } from '../data/firebase';
import type { Comment } from '../data/types';
import { Loading } from './ui';

const rel = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
function ago(t: number, now: number) {
  const s = Math.round((t - now) / 1000);
  if (s > -45) return 'ahora';
  if (s > -3600) return rel.format(Math.round(s / 60), 'minute');
  if (s > -86400) return rel.format(Math.round(s / 3600), 'hour');
  if (s > -604800) return rel.format(Math.round(s / 86400), 'day');
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(t);
}
const store = { get: () => { try { return localStorage.getItem('aq-nombre') || ''; } catch { return ''; } }, set: (v: string) => { try { localStorage.setItem('aq-nombre', v); } catch { /* nada */ } } };
const hue = (s: string) => 170 + ([...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 70);

export function Comments({ postId }: { postId: string }) {
  const { commentsEnabled } = useSettings();
  const box = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  const [items, setItems] = useState<Comment[] | null>(null);
  const [older, setOlder] = useState<Comment[]>([]);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(Date.now());

  // La escucha solo empieza cuando el lector se acerca: ahorra lecturas de Firestore.
  useEffect(() => {
    if (!firebaseReady) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '500px' });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let first = true;
    return watchComments(postId, (l) => {
      setErr(''); setNow(Date.now());
      if (first) { setMore(l.full); first = false; }
      // Si la ventana avanza, lo que sale de ella pasa a "anteriores" en lugar de desaparecer.
      setItems((prev) => {
        const ids = new Set(l.items.map((c) => c.id)), from = l.items[0]?.createdAt ?? 0;
        const gone = l.full ? (prev ?? []).filter((c) => !ids.has(c.id) && c.createdAt < from) : [];
        if (gone.length) setOlder((o) => [...o, ...gone.filter((g) => !o.some((x) => x.id === g.id))]);
        return l.items;
      });
    }, () => setErr('No se pudieron cargar los comentarios. Revisa tu conexión y vuelve a intentarlo.'));
  }, [near, postId]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const all = [...older, ...(items ?? [])];
  return (
    <section className="comments" ref={box} id="comentarios" aria-labelledby="t-com">
      <h2 id="t-com">Comentarios</h2>
      {!firebaseReady ? <p className="hint">Los comentarios se activarán cuando el sitio esté conectado a Firebase.</p> : <>
        {err && <p className="error" role="alert">{err}</p>}
        {!items && !err && <Loading label="Cargando comentarios…" />}
        {more && <button className="btn ghost" type="button" onClick={async () => {
          try { const r = await olderComments(postId, all[0].createdAt); setOlder((o) => [...r.items, ...o]); setMore(r.more); } catch { setErr('No se pudieron cargar los anteriores.'); }
        }}>Ver comentarios anteriores</button>}
        {items && !all.length && <p className="hint">Todavía no hay comentarios. Puedes escribir el primero.</p>}
        <ol className="thread" aria-live="polite">{all.map((c) => (
          <li key={c.id} className={c.official ? 'official' : undefined}>
            <span className="avatar" aria-hidden="true" style={{ background: `hsl(${hue(c.name)} 60% 30%)` }}>{[...c.name][0]?.toUpperCase()}</span>
            <div><p className="who"><b>{c.name}</b>{c.official && <span className="badge">Equipo</span>}<time dateTime={new Date(c.createdAt).toISOString()}>{ago(c.createdAt, now)}</time></p>
              <p className="said">{c.text}</p></div>
          </li>
        ))}</ol>
        {commentsEnabled ? <Form postId={postId} /> : <p className="hint">Los comentarios están cerrados por el momento.</p>}
      </>}
    </section>
  );
}

function Form({ postId }: { postId: string }) {
  const [name, setName] = useState(store.get), [text, setText] = useState(''), [trap, setTrap] = useState('');
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const opened = useRef(Date.now());
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    // Trampa para robots: campo invisible relleno o envío en menos de 1,5 s.
    if (trap || Date.now() - opened.current < 1500) { setMsg({ ok: false, t: 'No se pudo publicar. Inténtalo de nuevo en unos segundos.' }); return; }
    setBusy(true); setMsg(null);
    try {
      await sendComment(postId, name, text);
      store.set(name.trim()); setText(''); setMsg({ ok: true, t: 'Comentario publicado.' });
    } catch (x) {
      if (!(x instanceof CommentError)) console.error(x);
      setMsg({ ok: false, t: x instanceof CommentError ? x.message : 'No se pudo publicar. Revisa tu conexión e inténtalo de nuevo.' });
    } finally { setBusy(false); }
  }
  return (
    <form className="comment-form" onSubmit={submit}>
      <label>Nombre<input name="nombre" value={name} onChange={(e) => setName(e.target.value)} required minLength={LIMITS.nameMin} maxLength={LIMITS.nameMax} autoComplete="nickname" /></label>
      <label>Comentario<textarea name="comentario" rows={3} value={text} onChange={(e) => setText(e.target.value)} required minLength={LIMITS.textMin} maxLength={LIMITS.textMax} /></label>
      <label className="trap" aria-hidden="true">Sitio web<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
      <div className="form-end">
        <button className="btn" disabled={busy}>{busy ? 'Publicando…' : 'Publicar comentario'}</button>
        {text.length > LIMITS.textMax * 0.8 && <span className="hint">{text.length}/{LIMITS.textMax}</span>}
        <span role="status" className={msg ? (msg.ok ? 'ok' : 'error') : ''}>{msg?.t}</span>
      </div>
      <p className="hint">Tu nombre y tu comentario serán públicos. No necesitas cuenta.</p>
    </form>
  );
}
