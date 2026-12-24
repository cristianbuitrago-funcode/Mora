import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { Cosmos, detectMode } from './engine';
import type { SceneName } from './scenes';

let engine: Cosmos | null = null;
let pending: [SceneName, number, boolean] = ['espacio', 0, false];
function go(name: SceneName, origin = 0, travel = false) { pending = [name, origin, false]; engine?.setScene(name, origin, travel); }

/** Escenario fijo que vive fuera de las rutas: por eso los astros se mueven, en vez de recargarse, entre páginas. */
export function CosmosStage() {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const start = () => {
      engine?.destroy();
      const mode = detectMode();
      root.current!.dataset.mode = document.documentElement.dataset.motion = mode;
      engine = new Cosmos(root.current!, canvas.current!, mode);
      engine.setScene(...pending);
    };
    start();
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener('change', start); addEventListener('aq-motion', start);
    return () => { mq.removeEventListener('change', start); removeEventListener('aq-motion', start); engine?.destroy(); engine = null; };
  }, []);
  return (
    <div className="cosmos" ref={root} aria-hidden="true">
      <div className="nebula nebula-a" /><div className="nebula nebula-b" /><div className="nebula nebula-c" />
      <canvas ref={canvas} />
      <img className="body body-gas" src="/cosmos/gigante-gaseoso.webp" alt="" />
      <img className="body body-moon" src="/cosmos/luna.webp" alt="" />
      <img className="body body-ocean" src="/cosmos/planeta-oceanico.webp" alt="" fetchPriority="high" />
    </div>
  );
}

/** Escena de una página completa. */
export function useScene(name: SceneName) {
  const { pathname } = useLocation();
  useEffect(() => go(name, 0, true), [name, pathname]);
}

/** Escenas que cambian al recorrer secciones marcadas con data-scene. */
export function useScrollScenes() {
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
    go(els[0]?.dataset.scene as SceneName, 0, true);
    let first = true;
    const io = new IntersectionObserver((es) => {
      if (first) { first = false; if (scrollY < 40) return; }
      for (const e of es) if (e.isIntersecting) go((e.target as HTMLElement).dataset.scene as SceneName, e.target.getBoundingClientRect().top + scrollY - innerHeight * 0.3);
    }, { rootMargin: '-50% 0px -49% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}
