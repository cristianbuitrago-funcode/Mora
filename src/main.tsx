import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/source-serif-4/index.css';
import './styles/app.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App, preloadRoute } from './App';
import { getSettings, preloaded } from './data/content';
import defaults from '../content/settings.json';
import type { Settings } from './data/types';

// Se espera al fragmento de la ruta para no borrar el HTML ya pintado por el prerenderizado.
Promise.all([preloaded.settings ?? getSettings().catch(() => null), preloadRoute(location.pathname)]).then(([settings]) => {
  createRoot(document.getElementById('root')!).render(
    <BrowserRouter><App initial={{ ...(defaults as Settings), ...settings }} /></BrowserRouter>,
  );
});
