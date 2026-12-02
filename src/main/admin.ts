/**
 * Acceso de administrador. El operador usa el programa sin clave; las pantallas
 * de Configuración y Mapa de registros piden la clave del administrador.
 * La sesión se cierra sola tras 20 minutos sin usar funciones de administrador.
 */
import crypto from "node:crypto";
import type { BaseDatos } from "./core/db";

const INACTIVIDAD_MS = 20 * 60 * 1000;

export class Admin {
  private sesiones = new Map<number, number>(); // webContents.id -> vence
  constructor(private db: BaseDatos) {}

  tieneClave() { return !!this.db.ajuste("admin_clave"); }

  private hash(clave: string, sal = crypto.randomBytes(16).toString("hex")) {
    return `${sal}:${crypto.scryptSync(clave, sal, 64).toString("hex")}`;
  }

  private correcta(clave: string) {
    const guardada = this.db.ajuste("admin_clave");
    if (!guardada) return false;
    const [sal, h] = guardada.split(":");
    const prueba = crypto.scryptSync(clave, sal, 64);
    return crypto.timingSafeEqual(prueba, Buffer.from(h, "hex"));
  }

  crearClave(id: number, clave: string) {
    if (this.tieneClave()) throw new Error("Ya existe una clave de administrador");
    if (clave.length < 6) throw new Error("La clave debe tener al menos 6 caracteres");
    this.db.setAjuste("admin_clave", this.hash(clave));
    this.sesiones.set(id, Date.now() + INACTIVIDAD_MS);
    return true;
  }

  cambiarClave(actual: string, nueva: string) {
    if (!this.correcta(actual)) throw new Error("La clave actual no es correcta");
    if (nueva.length < 6) throw new Error("La clave nueva debe tener al menos 6 caracteres");
    this.db.setAjuste("admin_clave", this.hash(nueva));
    return true;
  }

  entrar(id: number, clave: string) {
    const ok = this.correcta(clave);
    if (ok) this.sesiones.set(id, Date.now() + INACTIVIDAD_MS);
    return ok;
  }

  salir(id: number) { this.sesiones.delete(id); }

  activo(id: number) {
    const vence = this.sesiones.get(id);
    if (!vence || vence < Date.now()) { this.sesiones.delete(id); return false; }
    return true;
  }

  /** Lanza error si la ventana no tiene sesión de administrador; si la tiene, la renueva. */
  exigir(id: number) {
    if (!this.activo(id)) throw new Error("Esta acción requiere la clave del administrador");
    this.sesiones.set(id, Date.now() + INACTIVIDAD_MS);
  }
}
