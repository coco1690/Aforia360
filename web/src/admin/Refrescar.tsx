import { useEffect, useRef, useState } from "react";
import { avisar } from "./ui";

const UMBRAL = 72;   // px que hay que jalar para recargar
const MAXIMO = 120;

/**
 * Jalar hacia abajo para recargar (celular / app instalada).
 * Solo funciona arriba del todo y cuando no hay un panel, menú o diálogo abierto.
 */
export function JalarParaRecargar({ recargar }: { recargar: () => Promise<void> | void }) {
  const [d, setD] = useState(0);
  const [cargando, setCargando] = useState(false);
  const inicio = useRef<number | null>(null);
  const dist = useRef(0);
  const ocupado = useRef(false);

  useEffect(() => {
    const bloqueado = () => document.documentElement.classList.contains("a-bloqueado");
    const empieza = (e: TouchEvent) => {
      if (ocupado.current || bloqueado() || window.scrollY > 0 || e.touches.length !== 1) { inicio.current = null; return; }
      inicio.current = e.touches[0].clientY;
    };
    const mueve = (e: TouchEvent) => {
      if (inicio.current === null) return;
      const dy = e.touches[0].clientY - inicio.current;
      if (dy <= 0 || window.scrollY > 0) { if (dist.current) { dist.current = 0; setD(0); } return; }
      e.preventDefault(); // la página no se mueve mientras se jala
      const v = Math.min(MAXIMO, dy * 0.5); // resistencia
      dist.current = v; setD(v);
    };
    const suelta = async () => {
      if (inicio.current === null) return;
      inicio.current = null;
      if (dist.current >= UMBRAL) {
        ocupado.current = true; setCargando(true); setD(UMBRAL);
        navigator.vibrate?.(8);
        const t = Date.now();
        try { await recargar(); } finally {
          await new Promise((ok) => setTimeout(ok, Math.max(0, 700 - (Date.now() - t)))); // que se alcance a ver
          setCargando(false); setD(0); dist.current = 0; ocupado.current = false;
          avisar("Datos actualizados", "info");
        }
      } else { setD(0); dist.current = 0; }
    };
    window.addEventListener("touchstart", empieza, { passive: true });
    window.addEventListener("touchmove", mueve, { passive: false });
    window.addEventListener("touchend", suelta);
    window.addEventListener("touchcancel", suelta);
    return () => {
      window.removeEventListener("touchstart", empieza);
      window.removeEventListener("touchmove", mueve);
      window.removeEventListener("touchend", suelta);
      window.removeEventListener("touchcancel", suelta);
    };
  }, [recargar]);

  if (!d && !cargando) return null;
  const p = Math.min(1, d / UMBRAL);
  return (
    <div className={`a-jalar ${inicio.current === null ? "suelto" : ""}`} style={{ transform: `translate(-50%, ${d - 46}px)`, opacity: Math.min(1, p * 1.4) }} aria-live="polite">
      <div className={`burbuja ${cargando ? "girando" : ""} ${p >= 1 ? "listo" : ""}`}>
        <svg className="aro" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="17" className="pista" />
          <circle cx="20" cy="20" r="17" className="arco" style={{ strokeDasharray: `${cargando ? 30 : 107 * p} 107` }} />
        </svg>
        <img src="/simbolo.svg" alt="" style={{ transform: cargando ? undefined : `rotate(${p * 270}deg)` }} />
      </div>
      <span className="tx">{cargando ? "Actualizando…" : p >= 1 ? "Suelte para actualizar" : "Jale para actualizar"}</span>
    </div>
  );
}
