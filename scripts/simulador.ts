/**
 * Simulador de DL8000 (Modbus TCP, función 03) para probar sin estar en planta.
 * Carga los valores del tiquete de ejemplo 9120 y repite ciclos de cargue:
 * transacción autorizada (bit 18 = 1) y luego cierre (bit 18 = 0).
 *
 *   npm run simulador                 -> puertos 5020..5025 (6 brazos)
 *   npm run simulador -- 5020 5021    -> solo esos puertos
 *   CICLO=40 npm run simulador        -> segundos por cargue
 */
import net from "node:net";
import { codificar } from "../src/main/core/modbus";
import { REGISTROS_FABRICA as REGISTROS } from "../src/shared/registrosFabrica";

const EJEMPLO: Record<string, number> = {
  tranum: 9120, batnum: 1, data_item1: 4294967295,
  start_dt: Date.UTC(2022, 5, 10, 10, 49, 50) / 1000, end_dt: Date.UTC(2022, 5, 10, 14, 1, 34) / 1000,
  ind_start: 80368512.72, ind_end: 80376447.44,
  gross_start: 80840560.24, gross_end: 80848688.21,
  std_start: 77768816.71, std_end: 77776815.23,
  tr_gross: 8127.97, tr_std: 7998.52, batch_gross: 8127.97, batch_std: 7998.52, preset_qty: 8130,
  fwa_kf: 500, fwa_mf: 1.0039, fwa_temp: 161.9015, fwa_press: 28.30564,
  fwa_ctl: 0.9629447, fwa_cpl: 1.000124, dens_base: 13.7, sfp_data1: 0.356,
  live_dens_base: 13.7, rtd6_1: 161.9, ain5_1: 28.3, dens_mtr: 975.2,
};

function simulado(cicloSeg: number, desfase: number, tiqueteBase: number) {
  const t0 = Date.now() - desfase * 1000;
  return () => {
    const seg = (Date.now() - t0) / 1000;
    const n = Math.floor(seg / cicloSeg);
    const fase = seg % cicloSeg;
    const carga = cicloSeg * 0.6;
    const activa = fase < carga;
    const avance = activa ? fase / carga : 1;
    const v: Record<string, number> = { ...EJEMPLO };
    v.tranum = v.live_trnum = tiqueteBase + n;
    v.batnum = v.live_banum = 1 + n;
    const ahoraSeg = Math.floor(Date.now() / 1000) - new Date().getTimezoneOffset() * 60;
    v.end_dt = activa ? 0 : ahoraSeg - Math.floor(fase - carga);
    v.start_dt = ahoraSeg - Math.floor(fase) - 3600;
    v.statflag = activa ? (1 << 18) | (1 << 17) | (1 << 10) : 1 << 13;
    v.tr_del_gross = 8127.97 * avance;
    v.tr_del_net = 7970.045 * avance;
    const caudal = activa ? 2500 : 0;
    Object.assign(v, { iv_rate: caudal, gv_rate: caudal, gsv_rate: caudal * 0.967, nsv_rate: caudal * 0.963 });
    const mem = new Map<number, number>();
    for (const r of REGISTROS) {
      const x = v[r.key] ?? 0;
      if (r.tipo === "u16") mem.set(r.addr, x & 0xffff);
      else { const [a, b] = codificar(x, r.tipo, "DCBA"); mem.set(r.addr, a); mem.set(r.addr + 1, b); }
    }
    return mem;
  };
}

const puertos = process.argv.slice(2).map(Number).filter(Boolean);
const lista = puertos.length ? puertos : [5020, 5021, 5022, 5023, 5024, 5025];
const ciclo = Number(process.env.CICLO ?? 30);

lista.forEach((port, i) => {
  const memoria = simulado(ciclo + i * 5, i * 7, 9120 + i * 1000);
  net.createServer((sock) => {
    let buf = Buffer.alloc(0);
    sock.on("data", (d) => {
      buf = Buffer.concat([buf, d as Buffer]);
      while (buf.length >= 12) {
        const len = buf.readUInt16BE(4);
        if (buf.length < 6 + len) break;
        const req = buf.subarray(0, 6 + len);
        buf = buf.subarray(6 + len);
        const tid = req.readUInt16BE(0), unit = req[6], fc = req[7];
        let pdu: Buffer;
        if (fc !== 3) pdu = Buffer.from([fc | 0x80, 1]);
        else {
          const addr = req.readUInt16BE(8), cnt = req.readUInt16BE(10);
          const mem = memoria();
          const faltan = Array.from({ length: cnt }, (_, k) => addr + k).some((a) => !mem.has(a));
          if (faltan) pdu = Buffer.from([0x83, 2]);
          else {
            pdu = Buffer.alloc(2 + cnt * 2);
            pdu[0] = 3; pdu[1] = cnt * 2;
            for (let k = 0; k < cnt; k++) pdu.writeUInt16BE(mem.get(addr + k)!, 2 + k * 2);
          }
        }
        const h = Buffer.alloc(7);
        h.writeUInt16BE(tid, 0); h.writeUInt16BE(0, 2); h.writeUInt16BE(pdu.length + 1, 4); h[6] = unit;
        sock.write(Buffer.concat([h, pdu]));
      }
    });
    sock.on("error", () => undefined);
  }).listen(port, "127.0.0.1", () => console.log(`DL8000 simulado (BRAZO ${4 + i}) en 127.0.0.1:${port}`));
});
