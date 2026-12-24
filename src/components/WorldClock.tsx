import { useEffect, useMemo, useState } from 'react';

// Ciudades e institutos de metrología de la página original.
const LABS: Record<string, string> = {
  'America/Bogota': 'Bogotá', 'Europe/Paris': 'París, BIPM', 'Europe/London': 'Londres, Greenwich', 'Europe/Berlin': 'Berlín, PTB', 'Europe/Rome': 'Roma, INRIM', 'Europe/Madrid': 'Madrid, ROA', 'Europe/Zurich': 'Berna, METAS',
  'Europe/Vienna': 'Viena, BEV', 'Europe/Stockholm': 'Estocolmo, RISE', 'Europe/Warsaw': 'Varsovia, GUM', 'Europe/Moscow': 'Moscú, VNIIFTRI', 'America/New_York': 'Washington, NIST', 'America/Toronto': 'Ottawa, NRC', 'America/Mexico_City': 'Ciudad de México, CENAM',
  'America/Lima': 'Lima', 'America/Sao_Paulo': 'Río de Janeiro, ONRJ', 'America/Santiago': 'Santiago, SHOA', 'America/Argentina/Buenos_Aires': 'Buenos Aires, IGN', 'Asia/Tokyo': 'Tokio, NICT', 'Asia/Shanghai': 'Beijing, NTSC', 'Asia/Seoul': 'Seúl, KRISS',
  'Asia/Kolkata': 'Nueva Delhi, NPLI', 'Europe/Istanbul': 'Ankara, UME', 'Asia/Tehran': 'Teherán, ISIRI', 'Asia/Bangkok': 'Bangkok', 'Africa/Cairo': 'El Cairo, INM', 'Africa/Johannesburg': 'Johannesburgo, NPL', 'Africa/Nairobi': 'Nairobi', 'Australia/Sydney': 'Sídney, NMIA', 'Pacific/Auckland': 'Auckland, MSL',
};
const DEFAULT = Object.keys(LABS);
const zones: string[] = (() => { try { return Intl.supportedValuesOf('timeZone'); } catch { return DEFAULT; } })();
const city = (z: string) => LABS[z] ?? z.split('/').at(-1)!.replace(/_/g, ' ');
const pad = (n: number) => String(n).padStart(2, '0');
/** TAI = UTC + 37 s desde el 1 de enero de 2017, último segundo intercalar aplicado (IERS). */
const TAI_OFFSET = 37;
const save = (z: string[]) => { try { localStorage.setItem('aq-zonas', JSON.stringify(z)); } catch { /* nada */ } };
const load = (): string[] => { try { return JSON.parse(localStorage.getItem('aq-zonas') || 'null') || DEFAULT; } catch { return DEFAULT; } };

export function WorldClock() {
  const [now, setNow] = useState(() => Date.now()), [list, setList] = useState(load), [pick, setPick] = useState('');
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const fmts = useMemo(() => new Map(list.map((z) => [z, [
    new Intl.DateTimeFormat('es', { timeZone: z, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }),
    new Intl.DateTimeFormat('es', { timeZone: z, weekday: 'long', day: 'numeric', month: 'long' }),
    new Intl.DateTimeFormat('es', { timeZone: z, timeZoneName: 'shortOffset' }),
  ] as const])), [list]);
  const update = (z: string[]) => { setList(z); save(z); };
  const hms = (t: number) => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
  return (
    <section className="clock" aria-label="Reloj mundial">
      <dl className="clock-main">
        <div><dt>Tiempo universal coordinado (UTC)</dt><dd>{hms(now)}</dd></div>
        <div><dt>Tiempo atómico internacional (TAI)</dt><dd>{hms(now + TAI_OFFSET * 1000)}</dd></div>
      </dl>
      <p className="clock-note">La hora procede del reloj de tu dispositivo, no de un reloj atómico. TAI va {TAI_OFFSET} segundos por delante de UTC desde 2017. El segundo SI se define por 9 192 631 770 transiciones del átomo de cesio-133.</p>
      <ul className="zones">{list.map((z) => { const [t, d, o] = fmts.get(z)!; return (
        <li key={z}><b>{city(z)}</b><span className="zone-time">{t.format(now)}</span><span>{d.format(now)}</span><span>{o.formatToParts(now).find((p) => p.type === 'timeZoneName')?.value}</span>
          <button type="button" aria-label={`Quitar ${city(z)}`} onClick={() => update(list.filter((x) => x !== z))}>×</button></li>); })}</ul>
      <form className="search" onSubmit={(e) => { e.preventDefault(); if (zones.includes(pick) && !list.includes(pick)) { update([...list, pick]); setPick(''); } }}>
        <input list="zonas" aria-label="Agregar zona horaria" placeholder="Agregar zona, p. ej. America/Lima" value={pick} onChange={(e) => setPick(e.target.value)} />
        <datalist id="zonas">{zones.map((z) => <option key={z} value={z} />)}</datalist><button className="btn">Agregar</button>
      </form>
    </section>
  );
}
