import { useState } from 'react';
import { useTitle } from '../components/ui';
import { useScene } from '../cosmos/Cosmos';
import { elements, type Element, type Family } from '../data/elements';

const families: Record<Family, string> = {
  alcalino: 'Metales alcalinos', alcalinoterreo: 'Metales alcalinotérreos', transicion: 'Metales de transición', lantanido: 'Lantánidos', actinido: 'Actínidos',
  metalp: 'Metales del bloque p', metaloide: 'Metaloides', nometal: 'No metales', halogeno: 'Halógenos', noble: 'Gases nobles',
};
const place = (e: Element) => (e.family === 'lantanido' && e.n > 57 ? { gridColumn: e.n - 54, gridRow: 9 } : e.family === 'actinido' && e.n > 89 ? { gridColumn: e.n - 86, gridRow: 10 }
  : { gridColumn: e.group, gridRow: e.period });
const num = (v: number | null, unit = '') => (v === null ? 'Sin dato' : new Intl.NumberFormat('es').format(v) + unit);
const sup = (c: string) => c.split(' ').map((t, i) => <span key={i}>{t.slice(0, 2)}<sup>{t.slice(2)}</sup> </span>);

export default function PeriodicTable() {
  const [sel, setSel] = useState<Element>(elements[0]), [fam, setFam] = useState<Family | null>(null);
  useScene('quimica');
  useTitle('Tabla periódica', { description: 'Tabla periódica interactiva con los 118 elementos: masa atómica, configuración electrónica, electronegatividad y puntos de fusión y ebullición.' });
  return (
    <main id="contenido">
      <header className="page-head"><h1>Tabla periódica</h1></header>
      <section className="ptable">
        <aside className="el-card" aria-live="polite" data-f={sel.family}>
          <p className="el-sym">{sel.symbol}<small>{sel.n}</small></p>
          <div><h2>{sel.name}</h2><p>{families[sel.family]}</p></div>
          <dl>
            <div><dt>Masa atómica</dt><dd>{sel.mass.replace('.', ',')}</dd></div>
            <div><dt>Grupo, período, bloque</dt><dd>{sel.group || '—'}, {sel.period}, {sel.block}</dd></div>
            <div><dt>Electronegatividad (Pauling)</dt><dd>{num(sel.eneg)}</dd></div>
            <div><dt>Fusión</dt><dd>{num(sel.melt, ' K')}</dd></div>
            <div><dt>Ebullición</dt><dd>{num(sel.boil, ' K')}</dd></div>
            <div className="conf"><dt>Configuración electrónica</dt><dd>{sup(sel.config)}</dd></div>
          </dl>
        </aside>
        <div className="pt-scroll" tabIndex={0} role="region" aria-label="Tabla de elementos, desplazable">
          <div className="pt-grid">{elements.map((e) => (
            <button key={e.n} type="button" style={place(e)} data-f={e.family} className={fam && fam !== e.family ? 'el dim' : 'el'} aria-pressed={sel === e} aria-label={`${e.name}, ${e.symbol}, número ${e.n}`} onClick={() => setSel(e)}>
              <small>{e.n}</small><b>{e.symbol}</b></button>))}
            <span className="el-gap" style={{ gridColumn: '1 / 4', gridRow: 9 }}>Lantánidos</span><span className="el-gap" style={{ gridColumn: '1 / 4', gridRow: 10 }}>Actínidos</span>
          </div>
        </div>
        <div className="legend" role="group" aria-label="Resaltar familia">{(Object.keys(families) as Family[]).map((f) => <button key={f} type="button" data-f={f} aria-pressed={fam === f} onClick={() => setFam(fam === f ? null : f)}>{families[f]}</button>)}</div>
        <p className="clock-note">Datos: proyecto abierto mendeleev. Entre corchetes, número másico del isótopo de referencia.</p>
      </section>
    </main>
  );
}
