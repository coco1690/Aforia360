/**
 * Licencia por equipo.
 *
 * - Cada PC tiene un código (AF36-XXXX-XXXX-XXXX) derivado del identificador de Windows (MachineGuid).
 * - La licencia es un archivo { datos, firma } firmado con Ed25519 por el servidor de Novura.
 *   Aquí solo está la clave PÚBLICA: se puede verificar una licencia, pero no fabricarla.
 * - Se activa en línea (el programa llama al servidor) o cargando un archivo .lic descargado de la landing.
 * - Si hay internet, una vez al día se verifica en línea: si la licencia fue revocada o el equipo liberado,
 *   el programa vuelve a modo demostración.
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatosLicencia, EstadoLicencia } from "@shared/types";

const SERVIDOR = "https://gscvndimtornvrhyrvdr.supabase.co/functions/v1/activar";
const PUBLICA = crypto.createPublicKey({
  key: { kty: "OKP", crv: "Ed25519", x: "pG6FpHOhQhzo3eQPxlPxUEClMnK4yW_LaHNTiUsxCUg" },
  format: "jwk",
});
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UN_DIA = 24 * 3600 * 1000;

interface ArchivoLicencia { datos: string; firma: string }

/** Identificador estable del PC. En Windows, MachineGuid (no cambia al renombrar el equipo). */
function idMaquina(): string {
  try {
    if (process.platform === "win32") {
      const s = execFileSync("reg", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"], { encoding: "utf8", windowsHide: true });
      const m = /MachineGuid\s+REG_SZ\s+([\w-]+)/i.exec(s);
      if (m) return m[1].toLowerCase();
    } else {
      for (const f of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim();
    }
  } catch { /* se usa el respaldo */ }
  return `${os.hostname()}|${os.cpus()[0]?.model ?? ""}|${os.totalmem()}`;
}

export function codigoEquipo(): string {
  const h = crypto.createHash("sha256").update(`aforia360|${idMaquina()}`).digest();
  let s = "";
  for (let i = 0; i < 12; i++) s += ABC[h[i] % 32];
  return `AF36-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

function verificarFirma(a: ArchivoLicencia): DatosLicencia | null {
  try {
    if (typeof a?.datos !== "string" || typeof a?.firma !== "string") return null;
    if (!crypto.verify(null, Buffer.from(a.datos, "utf8"), PUBLICA, Buffer.from(a.firma, "base64"))) return null;
    const d = JSON.parse(a.datos) as DatosLicencia;
    return d.producto === "Aforia 360" ? d : null;
  } catch { return null; }
}

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export class Licencia {
  readonly codigo = codigoEquipo();
  private archivo: string;
  private notas: string; // estado guardado entre sesiones (revocada en línea, última verificación)
  private actual: EstadoLicencia;
  private alCambiar: (e: EstadoLicencia) => void = () => undefined;

  constructor(carpeta: string, private version: string) {
    this.archivo = path.join(carpeta, "licencia.lic");
    this.notas = path.join(carpeta, "licencia.estado.json");
    this.actual = this.evaluar();
  }

  onCambio(fn: (e: EstadoLicencia) => void) { this.alCambiar = fn; }
  estado(): EstadoLicencia { return this.actual; }
  /** ¿Puede leer los DL8000? */
  activa(): boolean { return this.actual.estado === "activa"; }
  brazosMax(): number { return this.actual.datos?.brazosMax ?? 0; }

  private leerNotas(): { revocada?: string; verificada?: string } {
    try { return JSON.parse(fs.readFileSync(this.notas, "utf8")); } catch { return {}; }
  }
  private guardarNotas(n: { revocada?: string; verificada?: string }) {
    fs.mkdirSync(path.dirname(this.notas), { recursive: true });
    fs.writeFileSync(this.notas, JSON.stringify(n));
  }

  /** Revisa el archivo de licencia guardado. */
  private evaluar(): EstadoLicencia {
    const base = { codigo: this.codigo };
    if (!fs.existsSync(this.archivo)) return { ...base, estado: "sin_licencia" };
    let a: ArchivoLicencia;
    try { a = JSON.parse(fs.readFileSync(this.archivo, "utf8")); } catch { return { ...base, estado: "invalida", mensaje: "El archivo de licencia está dañado" }; }
    const d = verificarFirma(a);
    if (!d) return { ...base, estado: "invalida", mensaje: "La firma de la licencia no es válida" };
    if (d.codigo !== this.codigo) return { ...base, estado: "otro_equipo", datos: d, mensaje: `Esta licencia es del equipo ${d.codigo}` };
    const notas = this.leerNotas();
    if (notas.revocada) return { ...base, estado: "revocada", datos: d, mensaje: notas.revocada };
    if (d.vence && d.vence < hoy()) return { ...base, estado: "vencida", datos: d, mensaje: `Venció el ${d.vence}` };
    return { ...base, estado: "activa", datos: d, verificada: notas.verificada ?? null };
  }

  private refrescar() {
    const antes = JSON.stringify(this.actual);
    this.actual = this.evaluar();
    if (JSON.stringify(this.actual) !== antes) this.alCambiar(this.actual);
  }

  /** Guarda un archivo de licencia si su firma es válida y es para este equipo. */
  private instalar(a: ArchivoLicencia): EstadoLicencia {
    const d = verificarFirma(a);
    if (!d) throw new Error("El archivo de licencia no es válido o fue modificado");
    if (d.codigo !== this.codigo) throw new Error(`Esta licencia es del equipo ${d.codigo}, y este equipo es ${this.codigo}`);
    if (d.vence && d.vence < hoy()) throw new Error(`Esta licencia venció el ${d.vence}`);
    fs.mkdirSync(path.dirname(this.archivo), { recursive: true });
    fs.writeFileSync(this.archivo, JSON.stringify(a, null, 2));
    this.guardarNotas({ verificada: new Date().toISOString() });
    this.refrescar();
    return this.actual;
  }

  cargarArchivo(ruta: string): EstadoLicencia {
    let a: ArchivoLicencia;
    try { a = JSON.parse(fs.readFileSync(ruta, "utf8")); } catch { throw new Error("No se pudo leer el archivo. Debe ser el .lic descargado de aforia360.tech"); }
    return this.instalar(a);
  }

  private async llamar(cuerpo: Record<string, unknown>): Promise<{ ok: boolean; status: number; error?: string; licencia?: ArchivoLicencia }> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(SERVIDOR, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo), signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      return { ok: r.ok && j.ok, status: r.status, error: j.error, licencia: j.licencia };
    } finally { clearTimeout(t); }
  }

  async activarEnLinea(clave: string): Promise<EstadoLicencia> {
    let r;
    try {
      r = await this.llamar({ accion: "activar", clave: clave.trim().toUpperCase(), codigo: this.codigo, metodo: "en_linea", nombreEquipo: os.hostname(), version: this.version });
    } catch {
      throw new Error("No hay conexión con el servidor de licencias. Si este PC no tiene internet, use «Cargar archivo .lic».");
    }
    if (!r.ok || !r.licencia) throw new Error(r.error ?? "No se pudo activar");
    return this.instalar(r.licencia);
  }

  /**
   * Verificación en línea (si hay internet, máximo una vez al día). Renueva el archivo con la fecha
   * vigente en el servidor; si el servidor rechaza (revocada, liberada, vencida), pasa a modo demostración.
   * Sin conexión no hace nada: el equipo sigue con su archivo hasta la fecha de vencimiento.
   */
  async verificarEnLinea(forzar = false): Promise<void> {
    if (!fs.existsSync(this.archivo) || !this.actual.datos) return;
    const ultima = this.leerNotas().verificada;
    if (!forzar && ultima && Date.now() - Date.parse(ultima) < UN_DIA) return;
    let r;
    try { r = await this.llamar({ accion: "verificar", clave: this.actual.datos.clave, codigo: this.codigo, version: this.version }); } catch { return; }
    if (r.ok && r.licencia) {
      try { this.instalar(r.licencia); } catch { /* se queda con la actual */ }
    } else if ([403, 404].includes(r.status)) {
      this.guardarNotas({ revocada: r.error ?? "La licencia ya no es válida para este equipo", verificada: new Date().toISOString() });
      this.refrescar();
    }
  }

  quitar() {
    for (const f of [this.archivo, this.notas]) if (fs.existsSync(f)) fs.unlinkSync(f);
    this.refrescar();
  }
}
