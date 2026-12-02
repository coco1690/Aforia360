/** Mapa de registros de fábrica (tablas Reg Map 1..5 de ROCLINK, puerto Ethernet). */
import type { RegCfg, TipoReg } from "./types";

const ALARMA: Record<string, string> = {
  alm_low_flow: "Flujo bajo", alm_high_flow: "Flujo alto", alm_underflow: "Bajo despacho",
  alm_valve: "Válvula", alm_unauth_flow: "Flujo no autorizado", alm_pulse_sec: "Seguridad de pulsos",
  alm_temp: "Temperatura", alm_press: "Presión", alm_utcv: "UTCV", alm_density: "Densidad",
  alm_utrd: "UTRD", alm_comm: "Comunicaciones",
};

const r = (addr: number, key: string, nombre: string, tipo: TipoReg, desc: string, _verificar = false): RegCfg =>
  ALARMA[key] ? { addr, key, nombre, tipo, desc, alarma: ALARMA[key] } : { addr, key, nombre, tipo, desc };

/** Mapa de fábrica: tablas Reg Map 1..5 de ROCLINK (puerto Ethernet). */
export const REGISTROS_FABRICA: RegCfg[] = [
  // Reg Map 1: estado y alarmas
  r(306, "statflag", "UDP63 1, STATFLAG", "u32", "Banderas de estado [63,0,119]"),
  r(589, "sftcktst", "UDP63 1, SFTCKTST", "u16", "Chequeo de software", true),
  r(346, "alm_low_flow", "UDP63 1, LFALMBM", "u16", "Alarma flujo bajo"),
  r(347, "alm_high_flow", "UDP63 1, HFALMBM", "u16", "Alarma flujo alto"),
  r(348, "alm_underflow", "UDP63 1, UFALMBM", "u16", "Alarma bajo despacho", true),
  r(349, "alm_valve", "UDP63 1, VLVALMBM", "u16", "Alarma válvula"),
  r(350, "alm_unauth_flow", "UDP63 1, UAFALMBM", "u16", "Alarma flujo no autorizado"),
  r(351, "alm_pulse_sec", "UDP63 1, PLSSCALB", "u16", "Alarma seguridad de pulsos", true),
  r(352, "alm_temp", "UDP63 1, TMPALMBM", "u16", "Alarma temperatura"),
  r(353, "alm_press", "UDP63 1, PRSALMBM", "u16", "Alarma presión"),
  r(354, "alm_utcv", "UDP63 1, UTCVALMB", "u16", "Alarma UTCV", true),
  r(355, "alm_density", "UDP63 1, DENALMBM", "u16", "Alarma densidad"),
  r(356, "alm_utrd", "UDP63 1, UTRDALMB", "u16", "Alarma UTRD", true),
  r(357, "alm_comm", "UDP63 1, COMALMBM", "u16", "Alarma comunicaciones"),
  r(588, "dens_opt", "UDP73 1, DENS_OPT", "u16", "Opción de densidad", true),
  // Reg Map 2: batch / transacción
  r(500, "batnum", "UDP61 1, BATNUM", "u32", "Número de batch"),
  r(502, "tranum", "UDP61 1, TRANUM", "u32", "Número de transacción (Nro. tiquete)"),
  r(504, "fwa_temp", "UDP61 1, FWATEMP", "f32", "Temperatura promedio ponderada (°F)"),
  r(506, "preset_qty", "UDP61 1, PREQTY", "f32", "Cantidad preseleccionada"),
  r(508, "batch_gross", "UDP61 1, GRQTY", "f32", "Bruto del batch"),
  r(510, "batch_std", "UDP61 1, STDQTY", "f32", "Estándar del batch"),
  r(512, "batch_wt", "UDP61 1, WT", "f32", "WT del batch", true),
  r(514, "data_item1", "UDP61 1, DATAITM1", "u32", "Dato auxiliar 1 (Nro. autorización)", true),
  r(516, "start_dt", "UDP61 1, STRDATTI", "u32", "Fecha/hora inicio", true),
  r(518, "end_dt", "UDP61 1, ENDDATTI", "u32", "Fecha/hora fin", true),
  r(520, "tr_gross", "UDP61 1, TRGRQTY", "f32", "Bruto de la transacción (Gls)"),
  r(522, "tr_std", "UDP61 1, TRSTDQTY", "f32", "Estándar de la transacción (Gls)"),
  r(524, "tr_wt", "UDP61 1, TRWT", "f32", "WT de la transacción", true),
  r(526, "ind_start", "UDP61 1, MT1BTSTI", "f32", "Totalizador indicado inicio"),
  r(528, "ind_end", "UDP61 1, MT1BTEIN", "f32", "Totalizador indicado fin"),
  // Reg Map 3: totalizadores y factores
  r(530, "gross_start", "UDP61 1, MT1TRSTG", "f32", "Totalizador bruto inicio"),
  r(532, "gross_end", "UDP61 1, MT1TREGR", "f32", "Totalizador bruto fin"),
  r(534, "std_start", "UDP61 1, MT1TRSTS", "f32", "Totalizador estándar inicio"),
  r(536, "std_end", "UDP61 1, MT1TREST", "f32", "Totalizador estándar fin"),
  r(538, "wt_start", "UDP61 1, MT1TRSTW", "f32", "Totalizador WT inicio", true),
  r(540, "wt_end", "UDP61 1, MT1TREWT", "f32", "Totalizador WT fin", true),
  r(542, "trstr", "UDP61 1, TRSTR", "u32", "TRSTR", true),
  r(544, "old_tr", "UDP61 1, OLDTR", "u32", "Transacción anterior", true),
  r(546, "batstr", "UDP61 1, BATSTR", "u32", "BATSTR", true),
  r(548, "old_bat", "UDP61 1, OLDBAT", "u32", "Batch anterior", true),
  r(550, "fwa_press", "UDP61 1, FWAPRE", "f32", "Presión promedio ponderada (psig)"),
  r(552, "dens_base", "UDP72 1, DENSBASE", "f32", "Densidad base / API@60", true),
  r(554, "fwa_kf", "UDP61 1, CO1FWAKF", "f32", "K-Factor ponderado"),
  r(556, "fwa_mf", "UDP61 1, CO1FWAMF", "f32", "Meter factor ponderado"),
  r(558, "fwa_ctl", "UDP61 1, C1FWACTL", "f32", "CTL ponderado"),
  // Reg Map 4
  r(560, "fwa_cpl", "UDP61 1, C1FWACPL", "f32", "CPL ponderado"),
  r(562, "sfp_data1", "SFP 1, DATA1", "f32", "Softpoint DATA1", true),
  r(564, "sfp_data2", "SFP 1, DATA2", "f32", "Softpoint DATA2", true),
  r(566, "sfp_data3", "SFP 1, DATA3", "f32", "Softpoint DATA3", true),
  r(568, "sfp_data4", "SFP 1, DATA4", "f32", "Softpoint DATA4", true),
  r(570, "sfp_data5", "SFP 1, DATA5", "f32", "Softpoint DATA5", true),
  r(572, "rx_batnum", "UDP61 1, RXBATNUM", "u32", "Batch reportado", true),
  r(574, "rx_tranum", "UDP61 1, RXTRANUM", "u32", "Transacción reportada", true),
  r(576, "sfp_data10", "SFP 1, DATA10", "f32", "Softpoint DATA10", true),
  r(578, "sfp_data7", "SFP 1, DATA7", "f32", "Softpoint DATA7", true),
  r(580, "sfp_data8", "SFP 1, DATA8", "f32", "Softpoint DATA8", true),
  r(584, "cmpprst", "UDP69 1, CMPPRST", "f32", "CMPPRST", true),
  // Reg Map 5: en vivo
  r(700, "live_dens_base", "UDP72 1, DENSBASE", "f32", "Densidad base (vivo)"),
  r(702, "iv_rate", "UDP73 1, IV_RATE", "f32", "Caudal indicado"),
  r(704, "gv_rate", "UDP73 1, GV_RATE", "f32", "Caudal GV"),
  r(706, "gsv_rate", "UDP73 1, GSV_RATE", "f32", "Caudal GSV"),
  r(708, "nsv_rate", "UDP73 1, NSV_RATE", "f32", "Caudal NSV"),
  r(710, "ain5_1", "AIN 5-1, EU", "f32", "Entrada analógica 5-1 (presión)", true),
  r(712, "rtd6_1", "RTD 6-1, EU", "f32", "RTD 6-1 (temperatura)"),
  r(714, "ain5_2", "AIN 5-2, EU", "f32", "Entrada analógica 5-2", true),
  r(716, "tr_del_gross", "UDP63 1, TRDELGRS", "f32", "Bruto entregado (vivo)"),
  r(718, "tr_del_net", "UDP63 1, TRDELNET", "f32", "Neto entregado (vivo)"),
  r(720, "live_trnum", "UDP63 1, TRNUM", "u32", "Transacción (vivo)"),
  r(722, "live_banum", "UDP63 1, BANUM", "u32", "Batch (vivo)"),
  r(724, "dens_mtr", "UDP73 1, DENS_MTR", "f32", "Densidad del medidor"),
  r(726, "user_f", "UDP72 1, USERF", "f32", "USERF", true),
  r(728, "dat_item1", "UDP63 1, DATITEM1", "u32", "Dato auxiliar TAS", true),
];

