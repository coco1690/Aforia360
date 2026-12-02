import { create } from "zustand";
import type { Config, EstadoActualizacion, EstadoBrazo, EstadoLicencia, Evento } from "@shared/types";

export type Vista =
  | { v: "vivo" }
  | { v: "despachos" }
  | { v: "nuevo"; brazo?: string }
  | { v: "cierre"; id: number }
  | { v: "guia" }
  | { v: "historial" }
  | { v: "config" }
  | { v: "mapa" };

interface Estado {
  vista: Vista;
  ir: (v: Vista) => void;
  config: Config | null;
  setConfig: (c: Config) => void;
  estados: EstadoBrazo[];
  eventos: Evento[];
  licencia: EstadoLicencia | null;
  actualizacion: EstadoActualizacion | null;
  verActualizacion: boolean;
  verActivacion: boolean; // muestra la ventana de activación
  pausado: boolean;
  version: number; // sube cuando cambian datos en la BD
  admin: boolean;
  tieneClave: boolean;
  pedirClave: boolean; // muestra el diálogo de acceso
  refrescarAdmin: () => Promise<void>;
  toast: { texto: string; error?: boolean } | null;
  avisar: (texto: string, error?: boolean) => void;
  iniciar: () => () => void;
}

export const useApp = create<Estado>((set, get) => ({
  vista: { v: "vivo" },
  ir: (vista) => set({ vista }),
  config: null,
  setConfig: (config) => set({ config }),
  estados: [],
  eventos: [],
  licencia: null,
  actualizacion: null,
  verActualizacion: false,
  verActivacion: false,
  pausado: false,
  version: 0,
  admin: false,
  tieneClave: true,
  pedirClave: false,
  refrescarAdmin: async () => {
    const e = await window.api.admin.estado();
    const v = get().vista.v;
    set({ admin: e.activo, tieneClave: e.tieneClave });
    if (!e.activo && (v === "config" || v === "mapa")) set({ vista: { v: "vivo" } });
  },
  toast: null,
  avisar: (texto, error) => {
    set({ toast: { texto, error } });
    setTimeout(() => { if (get().toast?.texto === texto) set({ toast: null }); }, error ? 7000 : 3500);
  },
  iniciar: () => {
    const api = window.api;
    void api.config.obtener().then((config) => set({ config }));
    void api.monitor.estados().then((estados) => set({ estados }));
    void api.monitor.eventos().then((eventos) => set({ eventos }));
    void api.monitor.pausado().then((pausado) => set({ pausado }));
    // Al abrir sin licencia activa se muestra la activación (se puede cerrar y seguir en demostración)
    void api.licencia.estado().then((licencia) => set({ licencia, verActivacion: licencia.estado !== "activa" }));
    const l = api.monitor.alLicencia((licencia) => set({ licencia }));
    void api.actualizacion.estado().then((actualizacion) => set({ actualizacion }));
    const u = api.monitor.alActualizacion((actualizacion) => set({ actualizacion }));
    const a = api.monitor.alEstado((estados) => set({ estados }));
    const b = api.monitor.alEvento((e) => set((s) => ({ eventos: [e, ...s.eventos].slice(0, 300) })));
    const c = api.monitor.alCambio(() => {
      set((s) => ({ version: s.version + 1 }));
      void api.config.obtener().then((config) => set({ config }));
    });
    void get().refrescarAdmin();
    const t = setInterval(() => void get().refrescarAdmin(), 30000);
    return () => { a(); b(); c(); l(); u(); clearInterval(t); };
  },
}));

/** Ejecuta una acción de la API mostrando el error en pantalla si falla. */
export async function intentar<T>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> {
  try {
    const r = await fn();
    if (ok) useApp.getState().avisar(ok);
    return r;
  } catch (e) {
    const msg = (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
    if (msg.includes("requiere la clave del administrador")) void useApp.getState().refrescarAdmin();
    useApp.getState().avisar(msg, true);
    return undefined;
  }
}
