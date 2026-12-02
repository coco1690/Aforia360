import type { BrazoCfg, Config, Medicion } from "@shared/types";
import { campo, type Lectura } from "./dl8000";

/** El DL8000 guarda la hora local como segundos desde 1970: se muestra tal cual. */
export function fechaDL(v: number | null | undefined): string | null {
  if (v == null || v === 0 || v === 0xffffffff) return null;
  const d = new Date(v * 1000);
  if (isNaN(d.getTime()) || d.getUTCFullYear() < 2000 || d.getUTCFullYear() > 2100) return null;
  return d.toISOString().slice(0, 19).replace("T", " ");
}

export function ahora(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const resta = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null ? null : a - b);
const entero = (v: number | null | undefined) => (v == null ? null : Math.round(v));

/**
 * Arma la medición (tiquete LQY-108) a partir de una lectura.
 * Volúmenes: por defecto de TRGRQTY/TRSTDQTY (exactos). Los totalizadores de ~80 M Gls
 * en float de 32 bits solo tienen resolución de ±4 Gls.
 */
/** Horas tomadas del reloj del PC: inicio = cuando el programa vio autorizarse la transacción, fin = cuando la vio terminar. */
export interface HorasPc { inicio: string | null; fin: string | null }

export function armarMedicion(brazo: BrazoCfg, d: Lectura, cfg: Config, horasPc?: HorasPc): Omit<Medicion, "id" | "despachoId"> {
  const v = (nombre: string) => campo(d, cfg, nombre);
  const m = cfg.medicion;
  const difBruto = resta(v("brutoFin"), v("brutoInc"));
  const difStd = resta(v("stdFin"), v("stdInc"));
  const volBruto = m.totalesDesde === "registros" ? v("volBruto") ?? difBruto : difBruto;
  const volStd = m.totalesDesde === "registros" ? v("volStd") ?? difStd : difStd;
  let api = v("api60");
  if (api != null && m.apiDesdeKgm3 && api > 0) api = 141.5 / (api / 999.016) - 131.5;
  const bsw = cfg.bswModo === "dl8000" ? v("bsw") : null;
  const ctl = v("ctl"), cpl = v("cpl"), mf = v("mFactor");
  const ccf = ctl != null && cpl != null && mf != null ? ctl * cpl * mf : null;
  const volNeto = volStd != null && bsw != null ? volStd * (1 - bsw / 100) : null;

  return {
    brazo: brazo.nombre,
    fcTag: brazo.fcTag || brazo.nombre,
    ip: brazo.ip,
    producto: cfg.guia.producto,
    autorizacion: entero(v("autorizacion")),
    tiquete: entero(v("tiquete")),
    batch: entero(v("batch")),
    // Con "pc" se usa el reloj de este PC; si el programa no vio el inicio (estaba cerrado), queda vacío.
    horaInicial: m.fechaDesde === "dl8000" ? fechaDL(v("horaInicial")) : (horasPc?.inicio ?? null),
    horaFinal: m.fechaDesde === "dl8000" ? fechaDL(v("horaFinal")) : (horasPc?.fin ?? null),
    indInc: v("indInc"), indFin: v("indFin"),
    brutoInc: v("brutoInc"), brutoFin: v("brutoFin"),
    stdInc: v("stdInc"), stdFin: v("stdFin"),
    kFactor: v("kFactor"), mFactor: mf,
    mTem: v("mTem"), mPres: v("mPres"),
    ctl, cpl, ccf,
    api60: api, bsw,
    volIndic: resta(v("indFin"), v("indInc")),
    volBruto, volStd, volNeto,
    capturado: ahora(),
    crudo: d,
  };
}

/** Neto con el BSW final (el del cierre si se corrigió). */
export const netoGls = (volStd: number | null, bsw: number | null) =>
  volStd == null || bsw == null ? null : volStd * (1 - bsw / 100);
export const aBbl = (gls: number | null) => (gls == null ? null : gls / 42);
