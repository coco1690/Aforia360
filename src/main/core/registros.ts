/**
 * Mapa Modbus del DL8000 - Cargadero Crudo CPF1.
 * Fuente: tablas "Reg Map 1..5" de ROCLINK 800 (puerto Ethernet).
 *
 * Tipos: f32 / u32 -> 2 registros (conversión 71) · u16 -> 1 registro (conversión 28)
 */
import type { RegCfg } from "@shared/types";
export { REGISTROS_FABRICA } from "@shared/registrosFabrica";

/** Bits de STATFLAG según manual DL8000, apéndice D */
export const BIT = { BATCH_EN_PROGRESO: 10, BATCH_TERMINADO: 13, BATCH_AUTORIZADO: 17, TRANSACCION_AUTORIZADA: 18 };

/** Agrupa registros consecutivos en lecturas FC03 (inicio, cantidad). */
export function bloques(regs: RegCfg[], max = 60): [number, number][] {
  const spans = regs.map((x) => [x.addr, x.tipo === "u16" ? 1 : 2] as [number, number]).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, n] of spans) {
    const u = out[out.length - 1];
    if (u && a === u[0] + u[1] && u[1] + n <= max) u[1] += n;
    else out.push([a, n]);
  }
  return out;
}
