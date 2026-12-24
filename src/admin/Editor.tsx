import { useEffect, useRef, useState } from 'react';
import { clean } from '../components/RichText';
import { mediaUrl } from '../data/content';
import { uploadImage } from '../data/admin';

/** Las imágenes aún no exportadas se ven con una URL temporal; al guardar se restaura la definitiva. */
function serialize(root: HTMLElement) {
  const c = root.cloneNode(true) as HTMLElement;
  c.querySelectorAll('img[data-real]').forEach((i) => { i.setAttribute('src', i.getAttribute('data-real')!); i.removeAttribute('data-real'); });
  return clean(c.innerHTML);
}
const isMedia = (s: string | null) => s?.match(/^\/media\/([A-Za-z0-9]{20})\.\w+$/)?.[1];

export function Editor({ initial, onChange }: { initial: string; onChange: (html: string) => void }) {
  const ref = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), range = useRef<Range | null>(null);
  const [source, setSource] = useState<string | null>(null), [busy, setBusy] = useState(''), html = useRef(initial);
  const emit = () => { html.current = serialize(ref.current!); onChange(html.current); };

  useEffect(() => {
    if (source !== null) return;
    const el = ref.current!;
    el.innerHTML = clean(html.current);
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* no disponible */ }
    const bad = (e: Event) => {
      const i = e.target; if (!(i instanceof HTMLImageElement) || i.dataset.real) return;
      const src = i.getAttribute('src'), id = isMedia(src);
      if (id) { i.dataset.real = src!; mediaUrl(id).then((u) => { if (u) i.src = u; }); }
    };
    el.addEventListener('error', bad, true);
    const keep = () => { const s = getSelection(); if (s?.rangeCount && el.contains(s.anchorNode)) range.current = s.getRangeAt(0).cloneRange(); };
    document.addEventListener('selectionchange', keep);
    return () => { el.removeEventListener('error', bad, true); document.removeEventListener('selectionchange', keep); };
  }, [source]);

  const restore = () => { ref.current!.focus(); if (range.current) { const s = getSelection()!; s.removeAllRanges(); s.addRange(range.current); } };
  // execCommand está obsoleto pero todos los navegadores lo mantienen, y conserva intacto el HTML heredado de Blogger.
  const cmd = (c: string, v?: string) => { restore(); document.execCommand(c, false, v); emit(); };
  const link = () => { const u = prompt('Dirección del enlace', 'https://'); if (u && /^(https?:\/\/|\/|mailto:)/.test(u)) { if (getSelection()?.isCollapsed && !range.current?.toString()) cmd('insertHTML', `<a href="${u.replace(/"/g, '&quot;')}">${u.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'))}</a>`); else cmd('createLink', u); } };
  const video = () => {
    const id = prompt('Enlace del video de YouTube')?.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/)?.[1];
    if (id) cmd('insertHTML', `<p><iframe src="https://www.youtube-nocookie.com/embed/${id}" allowfullscreen title="Video de YouTube"></iframe></p><p><br></p>`);
  };
  const image = async (f?: File) => {
    if (!f) return;
    setBusy('Subiendo imagen…');
    try {
      const url = await uploadImage(f), alt = (prompt('Describe la imagen para quien no puede verla') ?? '').replace(/["<>&]/g, '');
      cmd('insertHTML', `<p><img src="${url}" alt="${alt}"></p><p><br></p>`); setBusy('');
    } catch (e) { setBusy((e as Error).message); }
  };
  const tools: [string, string, () => void][] = [
    ['N', 'Negrita', () => cmd('bold')], ['K', 'Cursiva', () => cmd('italic')], ['Título', 'Título de sección', () => cmd('formatBlock', '<h2>')], ['Subtítulo', 'Subtítulo', () => cmd('formatBlock', '<h3>')],
    ['Párrafo', 'Párrafo normal', () => cmd('formatBlock', '<p>')], ['Lista', 'Lista con viñetas', () => cmd('insertUnorderedList')], ['1. 2.', 'Lista numerada', () => cmd('insertOrderedList')], ['Cita', 'Cita', () => cmd('formatBlock', '<blockquote>')],
    ['x₂', 'Subíndice (fórmulas)', () => cmd('subscript')], ['x²', 'Superíndice', () => cmd('superscript')], ['Enlace', 'Insertar enlace', link], ['Imagen', 'Insertar imagen', () => file.current!.click()], ['Video', 'Insertar video', video],
    ['Limpiar', 'Quitar formato', () => cmd('removeFormat')], ['Deshacer', 'Deshacer', () => cmd('undo')],
  ];
  return (
    <div className="editor">
      <div className="tools" role="toolbar" aria-label="Formato">
        {source === null && tools.map(([t, l, f]) => <button key={l} type="button" aria-label={l} title={l} onMouseDown={(e) => e.preventDefault()} onClick={f}>{t}</button>)}
        <button type="button" onClick={() => { if (source === null) { emit(); setSource(html.current); } else { html.current = clean(source); onChange(html.current); setSource(null); } }}>{source === null ? 'HTML' : 'Volver al editor'}</button>
      </div>
      {busy && <p className="hint" role="status">{busy}</p>}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { image(e.target.files?.[0]); e.target.value = ''; }} />
      {source === null
        ? <div ref={ref} className="rich edit" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Contenido" onInput={emit}
            onPaste={(e) => { const h = e.clipboardData.getData('text/html'); if (h) { e.preventDefault(); document.execCommand('insertHTML', false, clean(h).replace(/ (style|class|id|dir)="[^"]*"/g, '')); emit(); } }} />
        : <textarea className="code" rows={18} spellCheck={false} aria-label="Código HTML" value={source} onChange={(e) => { setSource(e.target.value); html.current = e.target.value; onChange(clean(e.target.value)); }} />}
    </div>
  );
}
