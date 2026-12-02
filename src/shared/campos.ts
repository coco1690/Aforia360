/**
 * Campos que el programa necesita de los DL8000. Cada uno se asigna a un
 * registro del mapa (pantalla "Mapa de registros", solo administrador).
 * `rango` sirve para verificar la lectura: si el valor cae fuera, se marca para revisar.
 */
export type GrupoCampo = "estado" | "tiquete" | "vivo";

export interface CampoMeta {
  key: string;
  label: string;
  grupo: GrupoCampo;
  unidad?: string;
  dec?: number;
  rango?: [number, number];
  entero?: boolean;
  fecha?: boolean;
  ayuda?: string;
}

export const CAMPOS: CampoMeta[] = [
  { key: "statflag", label: "Banderas de estado (STATFLAG)", grupo: "estado", entero: true, ayuda: "Bit 18 = transacción autorizada. Al pasar de 1 a 0 se captura el tiquete." },

  { key: "tiquete", label: "Nro. tiquete", grupo: "tiquete", entero: true, rango: [1, 99999999] },
  { key: "autorizacion", label: "Nro. autorización", grupo: "tiquete", entero: true },
  { key: "batch", label: "Batch", grupo: "tiquete", entero: true },
  { key: "horaInicial", label: "Hora inicial", grupo: "tiquete", fecha: true },
  { key: "horaFinal", label: "Hora final", grupo: "tiquete", fecha: true },
  { key: "indInc", label: "Volindic inicial", grupo: "tiquete", unidad: "Gls", rango: [0, 1e9] },
  { key: "indFin", label: "Volindic final", grupo: "tiquete", unidad: "Gls", rango: [0, 1e9] },
  { key: "brutoInc", label: "VolBruto inicial", grupo: "tiquete", unidad: "Gls", rango: [0, 1e9] },
  { key: "brutoFin", label: "VolBruto final", grupo: "tiquete", unidad: "Gls", rango: [0, 1e9] },
  { key: "stdInc", label: "VolStand inicial", grupo: "tiquete", unidad: "Gls", rango: [0, 1e9] },
  { key: "stdFin", label: "VolStand final", grupo: "tiquete", unidad: "Gls", rango: [0, 1e9] },
  { key: "volBruto", label: "VolBruto de la transacción", grupo: "tiquete", unidad: "Gls", rango: [0, 50000], ayuda: "Si no se asigna, se calcula final − inicial" },
  { key: "volStd", label: "VolStand de la transacción", grupo: "tiquete", unidad: "Gls", rango: [0, 50000], ayuda: "Si no se asigna, se calcula final − inicial" },
  { key: "kFactor", label: "K-Factor (P/G)", grupo: "tiquete", dec: 1, rango: [1, 100000] },
  { key: "mFactor", label: "Meter factor", grupo: "tiquete", dec: 4, rango: [0.9, 1.1] },
  { key: "mTem", label: "Temperatura promedio", grupo: "tiquete", unidad: "°F", dec: 2, rango: [-20, 350] },
  { key: "mPres", label: "Presión promedio", grupo: "tiquete", unidad: "psig", dec: 2, rango: [-15, 1500] },
  { key: "ctl", label: "CTL", grupo: "tiquete", dec: 7, rango: [0.8, 1.05] },
  { key: "cpl", label: "CPL", grupo: "tiquete", dec: 6, rango: [0.99, 1.05] },
  { key: "api60", label: "API @ 60 °F", grupo: "tiquete", dec: 1, rango: [5, 70], ayuda: "Si viene en kg/m³ active la conversión en Configuración" },
  { key: "bsw", label: "BSW", grupo: "tiquete", unidad: "%", dec: 3, rango: [0, 100] },

  { key: "tiqueteVivo", label: "Tiquete en curso", grupo: "vivo", entero: true },
  { key: "presetQty", label: "Cantidad preseleccionada", grupo: "vivo", unidad: "Gls", rango: [0, 50000] },
  { key: "entregadoBruto", label: "Bruto entregado (en curso)", grupo: "vivo", unidad: "Gls", rango: [0, 50000] },
  { key: "entregadoNeto", label: "Neto entregado (en curso)", grupo: "vivo", unidad: "Gls", rango: [0, 50000] },
  { key: "gvRate", label: "Caudal GV", grupo: "vivo", unidad: "Gls/h", rango: [0, 100000] },
  { key: "nsvRate", label: "Caudal NSV", grupo: "vivo", unidad: "Gls/h", rango: [0, 100000] },
  { key: "temperatura", label: "Temperatura (en vivo)", grupo: "vivo", unidad: "°F", rango: [-20, 350] },
  { key: "presion", label: "Presión (en vivo)", grupo: "vivo", unidad: "psig", rango: [-15, 1500] },
];

export const GRUPOS: Record<GrupoCampo, string> = {
  estado: "Detección del fin de cargue",
  tiquete: "Campos del tiquete de medición",
  vivo: "Pantalla en vivo",
};

/** Asignación de fábrica (según las tablas Reg Map 1-5 de ROCLINK). */
export const CAMPOS_FABRICA: Record<string, string> = {
  statflag: "statflag",
  tiquete: "tranum", autorizacion: "data_item1", batch: "batnum",
  horaInicial: "start_dt", horaFinal: "end_dt",
  indInc: "ind_start", indFin: "ind_end", brutoInc: "gross_start", brutoFin: "gross_end",
  stdInc: "std_start", stdFin: "std_end", volBruto: "tr_gross", volStd: "tr_std",
  kFactor: "fwa_kf", mFactor: "fwa_mf", mTem: "fwa_temp", mPres: "fwa_press",
  ctl: "fwa_ctl", cpl: "fwa_cpl", api60: "dens_base", bsw: "sfp_data1",
  tiqueteVivo: "live_trnum", presetQty: "preset_qty", entregadoBruto: "tr_del_gross", entregadoNeto: "tr_del_net",
  gvRate: "gv_rate", nsvRate: "nsv_rate", temperatura: "rtd6_1", presion: "ain5_1",
};

/** Verifica un valor leído contra lo que se espera del campo. */
export function verificar(c: CampoMeta, v: number | null | undefined): "ok" | "revisar" | "sin" {
  if (v == null || Number.isNaN(v)) return "sin";
  if (!Number.isFinite(v)) return "revisar";
  if (c.entero && !Number.isInteger(v)) return "revisar";
  if (c.fecha) {
    if (v === 0) return "ok"; // aún sin transacción
    const y = new Date(v * 1000).getUTCFullYear();
    return y >= 2000 && y <= 2100 ? "ok" : "revisar";
  }
  if (c.rango && (v < c.rango[0] || v > c.rango[1])) return "revisar";
  return "ok";
}
