import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../supabase";

// ---------------- Avisos (toasts) ----------------
type TipoAviso = "ok" | "error" | "info";
interface Aviso { id: number; texto: string; tipo: TipoAviso; saliendo?: boolean }
let empujar: (a: Omit<Aviso, "id">) => void = () => undefined;
let siguiente = 1;

/** Muestra un aviso breve. `error = true` lo pinta en rojo y lo deja más tiempo. */
export const avisar = (texto: string, error: boolean | TipoAviso = false) =>
  empujar({ texto, tipo: error === true ? "error" : error === false ? "ok" : error });

const ICONO: Record<TipoAviso, ReactNode> = {
  ok: <path d="M5 12.5l4.2 4.2L19 7" />,
  error: <><path d="M12 8v5" /><path d="M12 16.5v.01" /><circle cx="12" cy="12" r="9" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.5v.01" /></>,
};

export function Toast() {
  const [lista, setLista] = useState<Aviso[]>([]);
  useEffect(() => {
    const quitar = (id: number) => {
      setLista((l) => l.map((a) => (a.id === id ? { ...a, saliendo: true } : a)));
      setTimeout(() => setLista((l) => l.filter((a) => a.id !== id)), 220);
    };
    empujar = (a) => {
      const id = siguiente++;
      setLista((l) => [...l.slice(-2), { ...a, id }]);
      setTimeout(() => quitar(id), a.tipo === "error" ? 6500 : 3200);
    };
    (window as unknown as { __quitarAviso: (id: number) => void }).__quitarAviso = quitar;
    return () => { empujar = () => undefined; };
  }, []);
  return createPortal(
    <div className="a-toasts" role="status" aria-live="polite">
      {lista.map((a) => (
        <div key={a.id} className={`a-toast ${a.tipo} ${a.saliendo ? "sale" : ""}`}
          onClick={() => (window as unknown as { __quitarAviso: (id: number) => void }).__quitarAviso(a.id)}>
          <span className="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{ICONO[a.tipo]}</svg></span>
          <span className="tx">{a.texto}</span>
        </div>
      ))}
    </div>,
    document.body,
  );
}

// ---------------- Cargador con el logo ----------------
/** Logo de Aforia animado. `pantalla` ocupa toda la pantalla (al abrir el panel). */
export function Cargador({ pantalla = false, texto }: { pantalla?: boolean; texto?: string }) {
  return (
    <div className={pantalla ? "a-splash" : "a-cargando"} role="progressbar" aria-label={texto ?? "Cargando"}>
      <div className="a-logo-anim">
        <svg className="aro" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="45" className="pista" />
          <circle cx="50" cy="50" r="45" className="arco" />
        </svg>
        <img src="/simbolo.svg" alt="" />
      </div>
      {pantalla && <img className="marca" src="/logo-blanco.svg" alt="Aforia 360" />}
      {texto && <div className="tx">{texto}</div>}
    </div>
  );
}

// ---------------- Bloqueo del scroll de fondo ----------------
let bloqueos = 0;
/** Mientras esté activo, la página de fondo no se desplaza (menú, paneles y diálogos abiertos). */
export function useBloquearScroll(activo = true) {
  useEffect(() => {
    if (!activo) return;
    // En iPhone, overflow:hidden no basta: se fija el body en su posición y se restaura al cerrar
    if (bloqueos++ === 0) {
      const y = window.scrollY;
      document.documentElement.classList.add("a-bloqueado");
      Object.assign(document.body.style, { position: "fixed", top: `-${y}px`, left: "0", right: "0", width: "100%" });
      document.body.dataset.y = String(y);
    }
    return () => {
      if (--bloqueos === 0) {
        document.documentElement.classList.remove("a-bloqueado");
        const y = Number(document.body.dataset.y ?? 0);
        Object.assign(document.body.style, { position: "", top: "", left: "", right: "", width: "" });
        window.scrollTo(0, y);
      }
    };
  }, [activo]);
}

// ---------------- Panel lateral (en celular ocupa toda la pantalla) ----------------
export function Panel({ titulo, sub, cerrar, acciones, children }: { titulo: ReactNode; sub?: ReactNode; cerrar: () => void; acciones?: ReactNode; children: ReactNode }) {
  useBloquearScroll();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [cerrar]);
  return createPortal(
    <>
      <div className="a-velo" onClick={cerrar} />
      <div className="a-drawer" role="dialog" aria-modal="true">
        <div className="a-drawer-cab">
          <div style={{ minWidth: 0 }}><h2>{titulo}</h2>{sub && <div className="sub">{sub}</div>}</div>
          <button className="a-x" aria-label="Cerrar" onClick={cerrar}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="a-drawer-cuerpo">{children}</div>
        {acciones && <div className="a-acc">{acciones}</div>}
      </div>
    </>,
    document.body,
  );
}

// ---------------- Confirmación ----------------
interface Pregunta { titulo: string; texto: string; si: string; peligro?: boolean; responder: (r: boolean) => void }
let preguntar: (p: Pregunta) => void = (p) => p.responder(window.confirm(`${p.titulo}\n\n${p.texto}`));

/** Diálogo de confirmación propio (reemplaza confirm() del navegador). */
export const confirmar = (titulo: string, texto: string, opciones: { si?: string; peligro?: boolean } = {}) =>
  new Promise<boolean>((responder) => preguntar({ titulo, texto, si: opciones.si ?? "Confirmar", peligro: opciones.peligro, responder }));

export function Confirmaciones() {
  const [p, setP] = useState<Pregunta | null>(null);
  useEffect(() => { preguntar = setP; }, []);
  useBloquearScroll(!!p);
  if (!p) return null;
  const responder = (r: boolean) => { p.responder(r); setP(null); };
  return createPortal(
    <div className="a-modal-fondo" onClick={(e) => e.target === e.currentTarget && responder(false)}>
      <div className="a-modal" role="alertdialog" aria-modal="true">
        <h3>{p.titulo}</h3>
        <p>{p.texto}</p>
        <div className="a-modal-acc">
          <button className="a-btn" onClick={() => responder(false)}>Cancelar</button>
          <button className={`a-btn ${p.peligro ? "peligro" : "pri"}`} autoFocus onClick={() => responder(true)}>{p.si}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ---------------- Acordeón (tarjetas en celular) ----------------
const esCelular = () => window.matchMedia("(max-width: 640px)").matches;
/** En celular, tocar una tarjeta la despliega/recoge; en PC ejecuta `abrir` (si hay). */
export function useAcordeon() {
  const [abierta, setAbierta] = useState<string | null>(null);
  return {
    clase: (id: string | number, extra = "") => `acordeon ${extra} ${abierta === String(id) ? "abierta" : ""}`,
    tocar: (id: string | number, abrir?: () => void) => {
      if (esCelular()) setAbierta((a) => (a === String(id) ? null : String(id)));
      else abrir?.();
    },
  };
}

// ---------------- Formatos y utilidades ----------------
export const fecha = (s: string | null | undefined) => (s ? new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString("es-CO") : "—");
export const fechaHora = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "—");

export const ESTADOS: Record<string, [string, string]> = {
  activa: ["Activa", "v"], sin_activar: ["Sin activar", "g"], vence_pronto: ["Vence pronto", "a"], vencida: ["Vencida", "r"], revocada: ["Revocada", "r"],
};
export const Pildora = ({ estado }: { estado: string }) => {
  const [t, c] = ESTADOS[estado] ?? [estado, "g"];
  return <span className={`p ${c}`}>{t}</span>;
};

/** Copia al portapapeles y avisa. */
export async function copiar(texto: string, aviso = "Copiado") {
  try { await navigator.clipboard.writeText(texto); avisar(aviso); } catch { avisar("No se pudo copiar", true); }
}

/** Deja constancia de una acción del administrador. */
export async function registrar(accion: string, licencia_id: string | null, detalle: Record<string, unknown> = {}) {
  const { data } = await supabase.auth.getUser();
  await supabase.from("bitacora").insert({ actor: data.user?.email ?? "admin", accion, licencia_id, detalle });
}
