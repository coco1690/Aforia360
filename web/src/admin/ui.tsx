import { useEffect, useState } from "react";
import { supabase } from "../supabase";

// Avisos breves en la parte de abajo
type Aviso = { texto: string; error?: boolean };
let mostrar: (a: Aviso) => void = () => undefined;
export const avisar = (texto: string, error = false) => mostrar({ texto, error });
export function Toast() {
  const [a, setA] = useState<Aviso | null>(null);
  useEffect(() => { mostrar = (x) => { setA(x); setTimeout(() => setA(null), 3500); }; }, []);
  return a ? <div className={`a-toast ${a.error ? "err" : ""}`}>{a.texto}</div> : null;
}

export const fecha = (s: string | null | undefined) => (s ? new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString("es-CO") : "—");
export const fechaHora = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "—");

export const ESTADOS: Record<string, [string, string]> = {
  activa: ["Activa", "v"], sin_activar: ["Sin activar", "g"], vence_pronto: ["Vence pronto", "a"], vencida: ["Vencida", "r"], revocada: ["Revocada", "r"],
};
export const Pildora = ({ estado }: { estado: string }) => {
  const [t, c] = ESTADOS[estado] ?? [estado, "g"];
  return <span className={`p ${c}`}>{t}</span>;
};

/** Deja constancia de una acción del administrador. */
export async function registrar(accion: string, licencia_id: string | null, detalle: Record<string, unknown> = {}) {
  const { data } = await supabase.auth.getUser();
  await supabase.from("bitacora").insert({ actor: data.user?.email ?? "admin", accion, licencia_id, detalle });
}
