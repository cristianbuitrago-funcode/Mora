import { Link, useLocation } from 'react-router';
import { useSettings } from '../App';
import { Socials } from '../components/Chrome';
import { useTitle } from '../components/ui';
import { useScene } from '../cosmos/Cosmos';

export function NotFound() {
  useTitle('Página no encontrada', { noindex: true }); useScene('espacio');
  return (
    <main id="contenido"><header className="page-head lost"><h1>Esta página no existe</h1><p>Puede que la dirección haya cambiado o que la publicación ya no esté disponible.</p>
      <p className="actions"><Link className="btn" to="/publicaciones">Buscar publicaciones</Link><Link className="btn ghost" to="/">Ir al inicio</Link></p></header></main>
  );
}
function Contact() {
  const s = useSettings();
  useTitle('Contacto', { description: `Canales de contacto de ${s.siteName}.` }); useScene('horizonte');
  return <main id="contenido"><header className="page-head"><h1>Contacto</h1><p>Escríbenos por cualquiera de nuestros canales.</p>
    {s.email && <p className="actions"><a className="btn" href={`mailto:${s.email}`}>{s.email}</a></p>}<Socials labels /></header></main>;
}
function About() {
  const s = useSettings();
  useTitle('Acerca de nosotros', { description: s.description }); useScene('horizonte');
  return <main id="contenido"><header className="page-head"><h1>Acerca de nosotros</h1>{s.tagline && <p className="lede">{s.tagline}</p>}{s.description && <p>{s.description}</p>}<Socials labels /></header></main>;
}
function Privacy() {
  const s = useSettings();
  useTitle('Privacidad'); useScene('lectura');
  return (
    <main id="contenido"><header className="page-head"><h1>Privacidad</h1></header><div className="paper page-paper"><div className="rich">
      <h2>Al comentar</h2>
      <p>Publicamos el nombre que escribas, tu comentario y la fecha. Cualquiera puede verlos. No pedimos correo ni contraseña: puedes usar un seudónimo.</p>
      <p>Para limitar el spam, Firebase (Google) asigna a tu navegador un identificador técnico aleatorio cuando envías tu primer comentario. Ese identificador queda asociado al comentario y a un contador de frecuencia. No contiene tu nombre real ni tu correo.</p>
      <h2>Al navegar</h2>
      <p>Tu navegador guarda el nombre con el que comentas, las zonas horarias que elijas y tu preferencia de animaciones. El sitio no instala cookies de publicidad ni de analítica. Google, como proveedor de alojamiento, puede registrar datos técnicos como la dirección IP.</p>
      <p>Los videos y otros contenidos incrustados se cargan desde sus propios servicios, que aplican sus condiciones.</p>
      <h2>Eliminar un comentario</h2>
      <p>Los visitantes no pueden borrar comentarios. Pídelo a {s.siteName} desde <Link to="/contacto">Contacto</Link> e indica la publicación y el nombre que usaste.</p>
    </div></div></main>
  );
}
export default function Info() {
  const { pathname } = useLocation();
  return pathname === '/contacto' ? <Contact /> : pathname === '/privacidad' ? <Privacy /> : pathname === '/acerca' ? <About /> : <NotFound />;
}
