import fs from "node:fs";
import path from "node:path";
import type { Config } from "@shared/types";
import { CAMPOS_FABRICA } from "@shared/campos";
import { REGISTROS_FABRICA } from "./registros";

export const CONFIG_INICIAL: Config = {
  empresa: "ECOPETROL S.A.",
  brazos: [
    { nombre: "BRAZO 4", ip: "10.11.89.201", port: 502, unitId: 1, fcTag: "DL8000", activo: true },
    { nombre: "BRAZO 5", ip: "10.11.89.202", port: 502, unitId: 1, fcTag: "DL8001", activo: true },
    { nombre: "BRAZO 6", ip: "10.11.89.204", port: 502, unitId: 1, fcTag: "DL8002", activo: true },
    { nombre: "BRAZO 7", ip: "10.11.89.203", port: 502, unitId: 1, fcTag: "DL8003", activo: true },
    { nombre: "BRAZO 8", ip: "10.11.89.205", port: 502, unitId: 1, fcTag: "DL8004", activo: true },
    { nombre: "BRAZO 9", ip: "10.11.89.206", port: 502, unitId: 1, fcTag: "DL8005", activo: true },
  ],
  modbus: { orden: "DCBA", offset: 0, timeoutMs: 3000, cicloMs: 2000 },
  deteccion: { bitTransaccion: 18, esperaMs: 3000 },
  medicion: { totalesDesde: "registros", apiDesdeKgm3: false, fechaDesde: "pc" },
  registros: REGISTROS_FABRICA,
  campos: CAMPOS_FABRICA,
  bswModo: "dl8000",
  guia: {
    proximoNumero: 1,
    vigenciaHoras: 1,
    planta: "Campo Rubiales",
    origen: "Rubiales",
    despachadoA: "ECOPETROL",
    codigo: "1",
    direccion: "CAMPO RUBIALES",
    ciudad: "PTO-GAITAN",
    destino: "PTO-GAITAN",
    producto: "Crudo Rubiales",
    observaciones: "CRUDO ECOPETROL",
    certificador: "BUREAU VERITAS",
  },
  impresion: { impresora: "", copiasGuia: 2, copiasDespacho: 1, copiasMedicion: 1, autoMedicion: false, guardarPdf: true, carpetaPdf: "" },
};

/** Mezcla profunda: lo guardado gana, lo que falte (versiones nuevas) toma el valor inicial. */
function mezclar<T>(base: T, extra: unknown): T {
  if (Array.isArray(base)) return (Array.isArray(extra) ? extra : base) as T;
  if (base && typeof base === "object") {
    const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    const e = (extra && typeof extra === "object" ? extra : {}) as Record<string, unknown>;
    for (const k of Object.keys(out)) if (k in e) out[k] = mezclar(out[k], e[k]);
    // diccionarios libres (campos): conservar también claves nuevas guardadas
    for (const k of Object.keys(e)) if (!(k in out) && typeof e[k] === "string") out[k] = e[k];
    return out as T;
  }
  return (extra === undefined || extra === null || typeof extra !== typeof base ? base : extra) as T;
}

export class AlmacenConfig {
  private ruta: string;
  actual: Config;
  constructor(carpeta: string, inicial: Partial<Config> = {}) {
    this.ruta = path.join(carpeta, "config.json");
    let leido: unknown = inicial;
    try { leido = mezclar(mezclar(CONFIG_INICIAL, inicial), JSON.parse(fs.readFileSync(this.ruta, "utf8"))); } catch { /* primera vez */ }
    this.actual = mezclar(CONFIG_INICIAL, leido);
    this.guardar(this.actual);
  }
  guardar(c: Config): Config {
    this.actual = mezclar(CONFIG_INICIAL, c);
    fs.mkdirSync(path.dirname(this.ruta), { recursive: true });
    fs.writeFileSync(this.ruta + ".tmp", JSON.stringify(this.actual, null, 2));
    fs.renameSync(this.ruta + ".tmp", this.ruta);
    return this.actual;
  }
}
