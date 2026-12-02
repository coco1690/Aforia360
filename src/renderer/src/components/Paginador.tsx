import { useEffect, useRef, useState } from "react";
import { num } from "@/fmt";

/**
 * Caché en memoria por consulta: al volver a una pantalla se pinta al instante lo último
 * que se vio y se refresca por detrás (sin parpadeo ni "pantalla en blanco").
 */
const cache = new Map<string, unknown>();

export function usePagina<T>(clave: string, traer: () => Promise<T>, deps: unknown[]): { datos: T | null; cargando: boolean } {
  const [datos, setDatos] = useState<T | null>(() => (cache.get(clave) as T | undefined) ?? null);
  const [cargando, setCargando] = useState(false);
  const turno = useRef(0);
  useEffect(() => {
    const t = ++turno.current;
    const previo = cache.get(clave) as T | undefined;
    if (previo !== undefined) setDatos(previo);
    setCargando(true);
    traer().then((r) => {
      if (t !== turno.current) return; // llegó una respuesta vieja
      cache.set(clave, r);
      setDatos(r);
    }).catch(() => undefined).finally(() => { if (t === turno.current) setCargando(false); });
  }, [clave, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { datos, cargando };
}

function paginasVisibles(actual: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, 2, total, actual - 1, actual, actual + 1].filter((p) => p >= 1 && p <= total));
  if (actual <= 3) [1, 2, 3].forEach((p) => set.add(p));
  const orden = [...set].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  orden.forEach((p, i) => { if (i > 0 && p - orden[i - 1] > 1) out.push("…"); out.push(p); });
  return out;
}

export function Paginador({ pagina, tam, total, nombre, tamanos, onPagina, onTam, extremos = false, nota }: {
  pagina: number; tam: number; total: number; nombre: string; tamanos: number[];
  onPagina: (p: number) => void; onTam: (t: number) => void; extremos?: boolean; nota?: string;
}) {
  const paginas = Math.max(1, Math.ceil(total / tam));
  const desde = total === 0 ? 0 : (pagina - 1) * tam + 1;
  const hasta = Math.min(total, pagina * tam);
  return (
    <div className="paginador">
      <span className="suave">
        {total === 0 ? <>Sin {nombre}</> : <>Mostrando <b>{num(desde, 0)}–{num(hasta, 0)}</b> de <b>{num(total, 0)}</b> {nombre}</>}
        {nota ? ` ${nota}` : ""}
      </span>
      <label className="pp">Filas por página
        <select value={tam} onChange={(e) => onTam(Number(e.target.value))}>
          {tamanos.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </label>
      <nav className="paginas" aria-label="Páginas">
        {extremos && <button className="pg" disabled={pagina <= 1} aria-label="Primera página" onClick={() => onPagina(1)}>«</button>}
        <button className="pg" disabled={pagina <= 1} aria-label="Página anterior" onClick={() => onPagina(pagina - 1)}>‹</button>
        {paginasVisibles(pagina, paginas).map((p, i) => p === "…"
          ? <span key={`e${i}`} className="suave">…</span>
          : <button key={p} className={`pg ${p === pagina ? "on" : ""}`} aria-current={p === pagina ? "page" : undefined} onClick={() => onPagina(p)}>{p}</button>)}
        <button className="pg" disabled={pagina >= paginas} aria-label="Página siguiente" onClick={() => onPagina(pagina + 1)}>›</button>
        {extremos && <button className="pg" disabled={pagina >= paginas} aria-label="Última página" onClick={() => onPagina(paginas)}>»</button>}
      </nav>
    </div>
  );
}
