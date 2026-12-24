import DOMPurify from 'dompurify';
import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router';
import { swapBrokenMedia } from './ui';

const EMBEDS = /^https:\/\/((www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com|google\.com\/maps)|(www\.)?blogger\.com\/video|drive\.google\.com|docs\.google\.com|open\.spotify\.com|phet\.colorado\.edu|archive\.org)\//;
DOMPurify.addHook('uponSanitizeElement', (node, data) => {
  // Copia LaTeX oculta que acompaña a las fórmulas MathML: sin esto se vería dos veces.
  if (data.tagName === 'annotation') { (node as Element).remove(); return; }
  if (data.tagName === 'iframe' && !EMBEDS.test((node as Element).getAttribute('src') || '')) (node as Element).remove();
});
DOMPurify.addHook('afterSanitizeAttributes', (el) => {
  // Blogger arrastra tipografías, colores y fondos en línea que rompen la lectura; se conserva solo la maquetación.
  const st = (el as HTMLElement).style;
  if (st?.length) { for (const p of [...st]) if (!KEEP.test(p)) st.removeProperty(p); if (!st.length) el.removeAttribute('style'); }
  // Blogger fija miniaturas de 320 px aunque el original sea mayor.
  const real = Number(el.getAttribute('data-original-width'));
  if (el.tagName === 'IMG' && real) { el.setAttribute('width', String(Math.min(real, 720))); el.removeAttribute('height'); }
  if (el.tagName === 'A' && el.getAttribute('target')) el.setAttribute('rel', 'noopener noreferrer');
  if (el.tagName === 'IMG') { el.setAttribute('loading', 'lazy'); el.setAttribute('decoding', 'async'); if (!el.hasAttribute('alt')) el.setAttribute('alt', ''); }
  if (el.tagName === 'IFRAME') el.setAttribute('loading', 'lazy');
});
const KEEP = /^(text-align|vertical-align|width|max-width|float|clear|list-style)/;
export const clean = (html: string) => DOMPurify.sanitize(html, {
  ADD_TAGS: ['iframe', 'semantics', 'annotation'], ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'target'], FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'],
});

export function RichText({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null), nav = useNavigate();
  const safe = useMemo(() => clean(html), [html]);
  useEffect(() => {
    const el = ref.current!;
    const bad = (e: Event) => { if (e.target instanceof HTMLImageElement) swapBrokenMedia(e.target); };
    el.addEventListener('error', bad, true);
    el.querySelectorAll('img').forEach((i) => { if (i.complete && !i.naturalWidth) swapBrokenMedia(i); });
    el.querySelectorAll('table').forEach((t) => { if (!t.parentElement?.classList.contains('table-scroll') && !t.classList.contains('tr-caption-container')) { const w = document.createElement('div'); w.className = 'table-scroll'; t.replaceWith(w); w.append(t); } });
    return () => el.removeEventListener('error', bad, true);
  }, [safe]);
  return <div className="rich" ref={ref} dangerouslySetInnerHTML={{ __html: safe }} onClick={(e) => {
    const a = (e.target as Element).closest('a');
    const href = a?.getAttribute('href');
    if (!href?.startsWith('/') || href.startsWith('//') || href.startsWith('/media/') || a!.target || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); nav(href);
  }} />;
}

/** HTML original con scripts, aislado: el iframe no puede leer la sesión, los datos ni la página. */
export function Interactive({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const f = ref.current;
      if (!f || e.source !== f.contentWindow) return;
      if (e.data?.embedReady) f.contentWindow!.postMessage({ html }, '*');
      if (typeof e.data?.embedHeight === 'number') f.style.height = Math.min(20000, Math.max(200, e.data.embedHeight)) + 'px';
    };
    addEventListener('message', on);
    if (ref.current) ref.current.src = '/embed.html';
    return () => removeEventListener('message', on);
  }, [html]);
  return <iframe ref={ref} className="interactive" title={title} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" />;
}
