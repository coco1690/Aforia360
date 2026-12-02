/**
 * Actualizaciones del programa.
 *
 * - Consulta en aforia360 (Supabase) cuál es la versión publicada como "actual".
 * - Si es más nueva que la instalada, el administrador puede descargarla desde el programa.
 * - Antes de instalar se hace una copia de la base de datos y se verifica la huella SHA-256
 *   del instalador (si está publicada). El instalador se ejecuta en modo silencioso, conserva las
 *   opciones elegidas (acceso directo, inicio con Windows) y vuelve a abrir el programa.
 * - Los datos (historial, configuración, licencia) están fuera de la carpeta del programa,
 *   así que ni la actualización ni el instalador descargado de la página los tocan.
 */
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { net } from "electron";
import type { EstadoActualizacion } from "@shared/types";

const SUPABASE = "https://gscvndimtornvrhyrvdr.supabase.co";
const PUBLICABLE = "sb_publishable_E5coQZBSBgFnpYskwCOVXg_NlM4J6xr";

/** Compara versiones x.y.z: positivo si a > b. */
export function compararVersiones(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

export class Actualizador {
  private e: EstadoActualizacion;
  private oyentes: ((e: EstadoActualizacion) => void)[] = [];
  private url = "";
  private sha256: string | null = null;

  constructor(private instalada: string, private carpetaDatos: string) {
    this.e = { instalada, estado: "al_dia" };
  }

  estado() { return this.e; }
  onCambio(cb: (e: EstadoActualizacion) => void) { this.oyentes.push(cb); }
  private poner(p: Partial<EstadoActualizacion>) { this.e = { ...this.e, ...p }; for (const cb of this.oyentes) cb(this.e); }

  /** Consulta la versión publicada. Sin internet simplemente no hay aviso. */
  async buscar(): Promise<EstadoActualizacion> {
    if (this.e.estado === "descargando" || this.e.estado === "instalando") return this.e;
    try {
      const r = await net.fetch(`${SUPABASE}/rest/v1/versiones?actual=eq.true&select=version,url,notas,tamano_mb,sha256,publicada`, {
        headers: { apikey: PUBLICABLE, Authorization: `Bearer ${PUBLICABLE}` },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const [v] = (await r.json()) as { version: string; url: string; notas: string | null; tamano_mb: number | null; sha256: string | null; publicada: string }[];
      if (!v || compararVersiones(v.version, this.instalada) <= 0) { this.poner({ estado: "al_dia", nueva: undefined, error: undefined }); return this.e; }
      this.url = v.url;
      this.sha256 = v.sha256?.toLowerCase() || null;
      this.poner({ estado: "disponible", nueva: { version: v.version, notas: v.notas, tamanoMb: v.tamano_mb, publicada: v.publicada }, error: undefined });
    } catch { /* sin conexión: se intenta más tarde */ }
    return this.e;
  }

  /** Descarga el instalador, verifica su huella y respalda la base de datos. Devuelve la ruta del instalador. */
  async descargar(): Promise<string> {
    if (this.e.estado !== "disponible" && this.e.estado !== "error") throw new Error("No hay una actualización para descargar");
    const version = this.e.nueva!.version;
    const destino = path.join(os.tmpdir(), `Aforia-360-Setup-${version}.exe`);
    this.poner({ estado: "descargando", progreso: 0, error: undefined });
    try {
      // Se baja por la función "descargar" para que cuente en el panel; si falla se usa la URL directa
      let r = await net.fetch(`${SUPABASE}/functions/v1/descargar?origen=programa&version=${encodeURIComponent(version)}`);
      if (!r.ok || !r.body) r = await net.fetch(this.url);
      if (!r.ok || !r.body) throw new Error(`No se pudo descargar (HTTP ${r.status})`);
      const total = Number(r.headers.get("content-length")) || (this.e.nueva!.tamanoMb ?? 0) * 1024 * 1024;
      const hash = crypto.createHash("sha256");
      const tmp = destino + ".parcial";
      const out = fs.createWriteStream(tmp);
      let bajado = 0;
      let ultimo = 0;
      const lector = r.body.getReader();
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        hash.update(value);
        if (!out.write(value)) await new Promise((ok) => out.once("drain", ok));
        bajado += value.length;
        const p = total ? Math.min(99, Math.floor((bajado / total) * 100)) : 0;
        if (p !== ultimo) { ultimo = p; this.poner({ progreso: p }); }
      }
      await new Promise<void>((ok, mal) => out.end((err?: Error | null) => (err ? mal(err) : ok())));
      const huella = hash.digest("hex");
      if (this.sha256 && huella !== this.sha256) { fs.rmSync(tmp, { force: true }); throw new Error("El instalador descargado no coincide con la huella publicada. No se instaló."); }
      fs.renameSync(tmp, destino);
      this.respaldarBase(version);
      this.poner({ estado: "listo", progreso: 100 });
      return destino;
    } catch (err) {
      this.poner({ estado: "error", error: (err as Error).message });
      throw err;
    }
  }

  /** Copia de seguridad de la base antes de actualizar (se guardan las 5 más recientes). */
  private respaldarBase(version: string) {
    const db = path.join(this.carpetaDatos, "cargadero.db");
    if (!fs.existsSync(db)) return;
    const carpeta = path.join(this.carpetaDatos, "respaldos");
    fs.mkdirSync(carpeta, { recursive: true });
    const fecha = new Date().toISOString().slice(0, 10);
    fs.copyFileSync(db, path.join(carpeta, `cargadero-${fecha}-antes-de-${version}.db`));
    const viejos = fs.readdirSync(carpeta).filter((f) => f.endsWith(".db")).sort().reverse().slice(5);
    for (const f of viejos) fs.rmSync(path.join(carpeta, f), { force: true });
  }

  /**
   * Lanza el instalador en modo silencioso pidiendo permiso de administrador de Windows (UAC).
   * Devuelve cuando Windows ya lo arrancó; quien llama debe cerrar el programa enseguida.
   * Si el usuario rechaza el permiso, lanza error y el programa sigue abierto.
   */
  instalar(instalador: string): Promise<void> {
    if (process.platform !== "win32") return Promise.reject(new Error("La instalación automática solo funciona en Windows"));
    const ruta = instalador.replace(/'/g, "''");
    return new Promise((ok, mal) => {
      const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command",
        `Start-Process -FilePath '${ruta}' -ArgumentList '/S','/ACTUALIZAR' -Verb RunAs`], { windowsHide: true });
      p.on("error", (e) => { this.poner({ estado: "listo" }); mal(e); });
      p.on("exit", (c) => {
        if (c === 0) { this.poner({ estado: "instalando" }); ok(); }
        else { this.poner({ estado: "listo", error: "Windows no dio permiso para instalar. Intente de nuevo y acepte el aviso." }); mal(new Error("Windows no dio permiso para instalar. Intente de nuevo y acepte el aviso.")); }
      });
    });
  }
}
