/**
 * Cliente Modbus TCP mínimo, solo función 03 (leer holding registers).
 * Sin dependencias nativas: no necesita compilar nada en Windows.
 * NO implementa escritura a propósito: el DL8000 es equipo de custodia.
 */
import net from "node:net";
import type { OrdenBytes } from "@shared/types";

export class ErrorModbus extends Error {}

export class ModbusTcp {
  private sock: net.Socket | null = null;
  private tid = 0;
  private buf = Buffer.alloc(0);
  private pendiente: {
    tid: number;
    resolve: (r: number[]) => void;
    reject: (e: Error) => void;
    timer: NodeJS.Timeout;
  } | null = null;
  private cola: Promise<unknown> = Promise.resolve();

  constructor(public host: string, public port = 502, public timeoutMs = 3000) {}

  get conectado() {
    return !!this.sock && !this.sock.destroyed && this.sock.readyState === "open";
  }

  private conectar(): Promise<void> {
    if (this.conectado) return Promise.resolve();
    this.cerrar();
    return new Promise((resolve, reject) => {
      const s = net.createConnection({ host: this.host, port: this.port });
      const t = setTimeout(() => { s.destroy(); reject(new ErrorModbus(`Tiempo agotado conectando a ${this.host}:${this.port}`)); }, this.timeoutMs);
      s.setNoDelay(true);
      s.once("connect", () => { clearTimeout(t); this.sock = s; resolve(); });
      s.once("error", (e) => { clearTimeout(t); reject(new ErrorModbus(`${this.host}: ${e.message}`)); });
      s.on("data", (d) => this.alRecibir(d as Buffer));
      s.on("close", () => {
        if (this.pendiente) { clearTimeout(this.pendiente.timer); this.pendiente.reject(new ErrorModbus("Conexión cerrada")); this.pendiente = null; }
        if (this.sock === s) this.sock = null;
      });
    });
  }

  private alRecibir(d: Buffer) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 7) {
      const len = this.buf.readUInt16BE(4);
      if (this.buf.length < 6 + len) return;
      const trama = this.buf.subarray(0, 6 + len);
      this.buf = this.buf.subarray(6 + len);
      const tid = trama.readUInt16BE(0);
      const p = this.pendiente;
      if (!p || p.tid !== tid) continue;
      clearTimeout(p.timer);
      this.pendiente = null;
      const fc = trama[7];
      if (fc & 0x80) { p.reject(new ErrorModbus(`Excepción Modbus ${trama[8]}`)); continue; }
      const n = trama[8] / 2;
      const regs: number[] = [];
      for (let i = 0; i < n; i++) regs.push(trama.readUInt16BE(9 + i * 2));
      p.resolve(regs);
    }
  }

  /** Lee `count` holding registers desde `addr`. Las peticiones se encolan (una a la vez). */
  leer(addr: number, count: number, unit = 1): Promise<number[]> {
    const tarea = this.cola.then(async () => {
      await this.conectar();
      return new Promise<number[]>((resolve, reject) => {
        this.tid = (this.tid + 1) & 0xffff;
        const req = Buffer.alloc(12);
        req.writeUInt16BE(this.tid, 0);
        req.writeUInt16BE(0, 2);
        req.writeUInt16BE(6, 4);
        req.writeUInt8(unit, 6);
        req.writeUInt8(3, 7);
        req.writeUInt16BE(addr, 8);
        req.writeUInt16BE(count, 10);
        const timer = setTimeout(() => {
          this.pendiente = null;
          this.cerrar();
          reject(new ErrorModbus(`Sin respuesta de ${this.host} (registro ${addr})`));
        }, this.timeoutMs);
        this.pendiente = { tid: this.tid, resolve, reject, timer };
        this.sock!.write(req);
      });
    });
    this.cola = tarea.catch(() => undefined);
    return tarea;
  }

  cerrar() {
    this.sock?.destroy();
    this.sock = null;
    this.buf = Buffer.alloc(0);
  }
}

/** Convierte 2 registros a float/uint32 según el orden de bytes en el cable (A = más significativo). */
export function decodificar(r0: number, r1: number, tipo: "f32" | "u32", orden: OrdenBytes): number {
  const wire = Buffer.alloc(4);
  wire.writeUInt16BE(r0, 0);
  wire.writeUInt16BE(r1, 2);
  const abcd = Buffer.alloc(4);
  for (const [i, letra] of [...orden].entries()) abcd["ABCD".indexOf(letra)] = wire[i];
  return tipo === "f32" ? abcd.readFloatBE(0) : abcd.readUInt32BE(0);
}

export function codificar(valor: number, tipo: "f32" | "u32", orden: OrdenBytes): [number, number] {
  const abcd = Buffer.alloc(4);
  if (tipo === "f32") abcd.writeFloatBE(valor, 0);
  else abcd.writeUInt32BE(Math.trunc(valor) >>> 0, 0);
  const wire = Buffer.alloc(4);
  for (const [i, letra] of [...orden].entries()) wire[i] = abcd["ABCD".indexOf(letra)];
  return [wire.readUInt16BE(0), wire.readUInt16BE(2)];
}
