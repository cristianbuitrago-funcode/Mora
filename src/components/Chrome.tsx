import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useSettings } from '../App';
import { detectMode, motionPref } from '../cosmos/engine';
import { Icon } from './ui';

export function Header() {
  const s = useSettings(), { pathname } = useLocation();
  const dlg = useRef<HTMLDialogElement>(null), [solid, setSolid] = useState(false);
  useEffect(() => dlg.current?.close(), [pathname]);
  useEffect(() => {
    const f = () => setSolid(scrollY > 24);
    f(); addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
  const main = s.nav.filter((n) => n.main), rest = s.nav.filter((n) => !n.main);
  return (
    <header className={solid ? 'top solid' : 'top'}>
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <Link className="brand" to="/"><img src="/favicon.svg" alt="" width="34" height="34" /><span>{s.siteName}</span></Link>
      <nav className="top-nav" aria-label="Principal">{main.map((n) => <NavLink key={n.path} to={n.path}>{n.label}</NavLink>)}</nav>
      <Link className="icon-btn" to="/publicaciones#buscar" aria-label="Buscar"><Icon name="search" /></Link>
      <button className="icon-btn" type="button" aria-label="Abrir menú" aria-haspopup="dialog" onClick={() => dlg.current?.showModal()}><Icon name="menu" /></button>
      <dialog ref={dlg} className="menu" aria-label="Menú" onClick={(e) => { if (e.target === dlg.current) dlg.current.close(); }}>
        <div className="menu-in">
          <button className="icon-btn" type="button" aria-label="Cerrar menú" onClick={() => dlg.current?.close()}><Icon name="close" /></button>
          <nav aria-label="Todas las secciones">
            <NavLink to="/" end>Inicio</NavLink>
            {main.map((n) => <NavLink key={n.path} to={n.path}>{n.label}</NavLink>)}
            <div className="menu-rest">{rest.map((n) => <NavLink key={n.path} to={n.path}>{n.label}</NavLink>)}</div>
          </nav>
        </div>
      </dialog>
    </header>
  );
}

export const Socials = ({ labels }: { labels?: boolean }) => {
  const { socials } = useSettings();
  return <ul className={labels ? 'socials labelled' : 'socials'}>{socials.map((x) => (
    <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer" aria-label={labels ? undefined : x.label}><Icon name={x.label} />{labels && <span>{x.label}</span>}</a></li>
  ))}</ul>;
};

export function Footer() {
  const s = useSettings();
  const [still, setStill] = useState(() => detectMode() === 'still');
  return (
    <footer className="foot">
      <div className="foot-in">
        <div><p className="foot-name">{s.siteName}</p>{s.tagline && <p>{s.tagline}</p>}<Socials /></div>
        <nav aria-label="Pie de página"><Link to="/">Inicio</Link>{s.nav.map((n) => <Link key={n.path} to={n.path}>{n.label}</Link>)}</nav>
      </div>
      <div className="foot-end">
        <p>© {new Date().getFullYear()} {s.siteName}</p>
        <Link to="/privacidad">Privacidad</Link>
        <a href="/feed.xml">RSS</a>
        <button type="button" onClick={() => { motionPref.set(still ? 'on' : 'off'); setStill(!still); }}>{still ? 'Activar animaciones' : 'Reducir animaciones'}</button>
        <a className="credit" href="https://cristianbuitrago-funcode.github.io/Funcode-Studio-CB/" target="_blank" rel="noopener">Rediseño y desarrollo web: Funcode Studio CB</a>
      </div>
    </footer>
  );
}
