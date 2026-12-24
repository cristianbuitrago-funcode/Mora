import { createContext, lazy, Suspense, useContext, useEffect, useState, type ComponentType } from 'react';
import { Route, Routes, useLocation, useNavigationType } from 'react-router';
import { CosmosStage } from './cosmos/Cosmos';
import { Footer, Header } from './components/Chrome';
import { Loading } from './components/ui';
import { getSettings, preloaded } from './data/content';
import type { Settings } from './data/types';

const load = {
  home: () => import('./pages/Home'),
  list: () => import('./pages/List'),
  post: () => import('./pages/Post'),
  page: () => import('./pages/Page'),
  table: () => import('./pages/PeriodicTable'),
  info: () => import('./pages/Info'),
  admin: () => import('./admin/Admin'),
};
const view = (f: () => Promise<{ default: ComponentType }>) => lazy(f);
const Home = view(load.home), List = view(load.list), Post = view(load.post), Page = view(load.page), Table = view(load.table), Info = view(load.info), Admin = view(load.admin);

export function preloadRoute(p: string): Promise<unknown> {
  const f = p === '/' ? load.home : p.startsWith('/admin') ? load.admin : /^\/20\d\d\/\d\d\//.test(p) ? load.post : p.startsWith('/p/') ? load.page
    : p === '/tabla-periodica' ? load.table : /^\/(publicaciones|categoria|etiqueta)/.test(p) ? load.list : load.info;
  return f().catch(() => null);
}

const Ctx = createContext<{ settings: Settings; setSettings: (s: Settings) => void }>(null!);
export const useSettings = () => useContext(Ctx).settings;
export const useSetSettings = () => useContext(Ctx).setSettings;

function ScrollReset() {
  const { pathname, hash } = useLocation(), nav = useNavigationType();
  useEffect(() => {
    if (hash) { document.getElementById(hash.slice(1))?.scrollIntoView(); return; }
    if (nav !== 'POP') window.scrollTo(0, 0);
  }, [pathname, hash, nav]);
  return null;
}

export function App({ initial }: { initial: Settings }) {
  const [settings, setSettings] = useState(initial);
  const admin = useLocation().pathname.startsWith('/admin');
  useEffect(() => { if (preloaded.settings) getSettings().then((s) => s && setSettings((v) => ({ ...v, ...s }))).catch(() => {}); }, []);
  return (
    <Ctx value={{ settings, setSettings }}>
      <ScrollReset />
      {!admin && <CosmosStage />}
      {!admin && <Header />}
      <Suspense fallback={<main id="contenido"><Loading /></main>}>
        {admin ? <Routes><Route path="/admin/*" element={<Admin />} /></Routes> : <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/publicaciones" element={<List />} />
          <Route path="/categoria/:category" element={<List />} />
          <Route path="/etiqueta/:label" element={<List />} />
          <Route path="/tabla-periodica" element={<Table />} />
          <Route path="/p/:file" element={<Page />} />
          <Route path="/:year/:month/:file" element={<Post />} />
          <Route path="*" element={<Info />} />
        </Routes>}
      </Suspense>
      {!admin && <Footer />}
    </Ctx>
  );
}
