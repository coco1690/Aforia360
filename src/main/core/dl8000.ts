import type { BrazoCfg, Config, LecturaRegistros, OrdenBytes, Ping, PruebaConexion, RegCfg } from "@shared/types";
import { ModbusTcp, decodificar } from "./modbus";
import { bloques } from "./registros";

/** Lectura por key de registro */
export type Lectura = Record<string, number | null>;

const ORDENES: OrdenBytes[] = ["ABCD", "BADC", "CDAB", "DCBA"];

/** Valor de un campo del programa según la asignación del administrador. */
export function campo(d: Lectura, cfg: Config, nombre: string): number | null {
  const k = cfg.campos[nombre];
  return k ? d[k] ?? null : null;
}

export class DL8000 {
  readonly cli: ModbusTcp;
  constructor(public brazo: BrazoCfg, private cfg: Config) {
    this.cli = new ModbusTcp(brazo.ip, brazo.port || 502, cfg.modbus.timeoutMs);
  }

  async leerCrudo(regs: RegCfg[] = this.cfg.registros): Promise<Map<number, number | null>> {
    const crudo = new Map<number, number | null>();
    const off = this.cfg.modbus.offset;
    for (const [addr, n] of bloques(regs)) {
      let vals: (number | null)[];
      try {
        vals = await this.cli.leer(addr + off, n, this.brazo.unitId);
      } catch (e) {
        if (!this.cli.conectado) throw e; // sin conexión: no insistir
        // Un bloque falló por un registro que no existe en el equipo: leer uno a uno.
        vals = [];
        for (let a = addr; a < addr + n; a++) {
          try { vals.push((await this.cli.leer(a + off, 1, this.brazo.unitId))[0]); }
          catch { vals.push(null); }
        }
      }
      vals.forEach((v, i) => crudo.set(addr + i, v));
    }
    return crudo;
  }

  async leer(regs: RegCfg[] = this.cfg.registros, orden: OrdenBytes = this.cfg.modbus.orden): Promise<Lectura> {
    const crudo = await this.leerCrudo(regs);
    const out: Lectura = {};
    for (const r of regs) {
      if (r.tipo === "u16") out[r.key] = crudo.get(r.addr) ?? null;
      else {
        const a = crudo.get(r.addr), b = crudo.get(r.addr + 1);
        out[r.key] = a == null || b == null ? null : decodificar(a, b, r.tipo, orden);
      }
    }
    return out;
  }

  /** Lectura completa para el mapa de registros: valor, 4 órdenes y hex. */
  async leerDetalle(regs: RegCfg[], orden: OrdenBytes): Promise<LecturaRegistros> {
    const t0 = Date.now();
    const hora = new Date().toTimeString().slice(0, 8);
    try {
      const crudo = await this.leerCrudo(regs);
      const valores: LecturaRegistros["valores"] = {};
      const ordenes: LecturaRegistros["ordenes"] = {};
      const hex: LecturaRegistros["hex"] = {};
      const h = (v: number) => v.toString(16).toUpperCase().padStart(4, "0");
      for (const r of regs) {
        if (r.tipo === "u16") {
          const v = crudo.get(r.addr);
          valores[r.key] = v ?? null;
          hex[r.key] = v == null ? "—" : h(v);
        } else {
          const a = crudo.get(r.addr), b = crudo.get(r.addr + 1);
          if (a == null || b == null) { valores[r.key] = null; hex[r.key] = "error"; continue; }
          hex[r.key] = h(a) + h(b);
          ordenes[r.key] = Object.fromEntries(ORDENES.map((o) => [o, decodificar(a, b, r.tipo as "f32" | "u32", o)])) as Record<OrdenBytes, number>;
          valores[r.key] = ordenes[r.key][orden];
        }
      }
      return { ok: true, ms: Date.now() - t0, hora, valores, ordenes, hex };
    } catch (e) {
      return { ok: false, ms: Date.now() - t0, hora, error: (e as Error).message, valores: {}, ordenes: {}, hex: {} };
    }
  }

  /** "Ping" Modbus: lee un registro y mide el tiempo de respuesta. */
  async ping(): Promise<Ping> {
    const t0 = Date.now();
    try {
      const r = this.cfg.registros.find((x) => x.key === this.cfg.campos.statflag) ?? this.cfg.registros[0];
      await this.cli.leer((r?.addr ?? 0) + this.cfg.modbus.offset, r?.tipo === "u16" ? 1 : 2, this.brazo.unitId);
      return { brazo: this.brazo.nombre, ok: true, ms: Date.now() - t0 };
    } catch (e) {
      return { brazo: this.brazo.nombre, ok: false, ms: Date.now() - t0, error: (e as Error).message };
    }
  }

  async probar(): Promise<PruebaConexion> {
    const t0 = Date.now();
    const r = await this.leerDetalle(this.cfg.registros, this.cfg.modbus.orden);
    if (!r.ok) return { ok: false, ms: Date.now() - t0, error: r.error };
    const fmt = (v: number | null) => (v == null ? "error" : Number.isInteger(v) ? String(v) : Math.abs(v) < 1e10 ? v.toPrecision(9).replace(/\.?0+$/, "") : v.toExponential(3));
    const filas = this.cfg.registros.filter((x) => x.tipo !== "u16").map((x) => ({
      addr: x.addr, nombre: x.nombre.split(", ").pop() ?? x.nombre, tipo: x.tipo, hex: r.hex[x.key] ?? "—",
      valores: Object.fromEntries(ORDENES.map((o) => [o, fmt(r.ordenes[x.key]?.[o] ?? null)])) as Record<OrdenBytes, string>,
    }));
    return { ok: true, ms: r.ms, filas };
  }

  cerrar() { this.cli.cerrar(); }
}
