/**
 * Vigila los DL8000. Cada brazo tiene su propio ciclo de lectura, así un equipo
 * caído no frena a los demás. Cuando el bit de "transacción autorizada" pasa de
 * 1 a 0, espera unos segundos, lee todo y guarda la medición, pegándola al
 * despacho abierto de ese brazo.
 */
import { EventEmitter } from "node:events";
import type { BrazoCfg, Config, EstadoBrazo, Evento, Medicion } from "@shared/types";
import { BIT } from "./registros";
import { ahora, armarMedicion, type HorasPc } from "./calculos";
import type { BaseDatos } from "./db";
import { DL8000, campo, type Lectura } from "./dl8000";

const bit = (v: number | null | undefined, n: number) => v != null && ((v >>> n) & 1) === 1;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hora = () => new Date().toTimeString().slice(0, 8);

interface EstadoInterno {
  cfg: BrazoCfg;
  dl: DL8000;
  online: boolean;
  error: string | null;
  prevActiva: boolean | null;
  ultimo: Lectura | null;
  actualizado: string | null;
  capturando: boolean;
  inicioPc: string | null; // hora del PC en que se vio autorizar la transacción en curso
}

export class Monitor extends EventEmitter {
  private brazos = new Map<string, EstadoInterno>();
  private corriendo = false;
  private generacion = 0;
  pausado = false;
  readonly eventos: Evento[] = [];

  constructor(private config: () => Config, private db: BaseDatos, private permiso: () => { activa: boolean; brazosMax: number } = () => ({ activa: true, brazosMax: 50 })) {
    super();
  }

  log(nivel: Evento["nivel"], texto: string) {
    const e: Evento = { hora: hora(), nivel, texto };
    this.eventos.unshift(e);
    this.eventos.length = Math.min(this.eventos.length, 300);
    this.emit("evento", e);
  }

  iniciar() {
    this.detener();
    this.corriendo = true;
    const gen = ++this.generacion;
    const cfg = this.config();
    const p = this.permiso();
    if (!p.activa) {
      this.log("aviso", "Modo demostración: active la licencia de este equipo para leer los DL8000");
      this.emit("estado", this.estados());
      return;
    }
    const activos = cfg.brazos.filter((x) => x.activo);
    if (activos.length > p.brazosMax) this.log("aviso", `La licencia permite ${p.brazosMax} brazos: se leen los primeros ${p.brazosMax} de ${activos.length}`);
    for (const b of activos.slice(0, p.brazosMax)) {
      const st: EstadoInterno = { cfg: b, dl: new DL8000(b, cfg), online: false, error: null, prevActiva: null, ultimo: null, actualizado: null, capturando: false, inicioPc: null };
      this.brazos.set(b.nombre, st);
      void this.ciclo(st, gen);
    }
    this.log("info", `Monitor iniciado: ${this.brazos.size} brazos, ciclo ${cfg.modbus.cicloMs / 1000} s`);
  }

  detener() {
    this.corriendo = false;
    this.generacion++;
    for (const st of this.brazos.values()) st.dl.cerrar();
    this.brazos.clear();
  }

  /** Reinicia con la configuración nueva (IPs, orden de bytes, ciclo...). */
  reconfigurar() {
    if (this.corriendo) this.iniciar();
  }

  private async ciclo(st: EstadoInterno, gen: number) {
    while (this.corriendo && gen === this.generacion) {
      const t0 = Date.now();
      if (!this.pausado && !st.capturando) await this.leerBrazo(st);
      const resto = this.config().modbus.cicloMs - (Date.now() - t0);
      await espera(Math.max(st.online ? 200 : 1000, resto));
    }
  }

  private async leerBrazo(st: EstadoInterno) {
    const nombre = st.cfg.nombre;
    try {
      const d = await st.dl.leer();
      if (!st.online) this.log("info", `${nombre} en línea (${st.cfg.ip})`);
      st.online = true;
      st.error = null;
      st.ultimo = d;
      st.actualizado = new Date().toISOString();
      const cfg = this.config();
      const activa = bit(campo(d, cfg, "statflag"), cfg.deteccion.bitTransaccion);
      if (st.prevActiva === false && activa) st.inicioPc = ahora();
      if (st.prevActiva === false && activa) this.log("info", `${nombre}: transacción autorizada (tiquete ${campo(d, cfg, "tiqueteVivo") ?? campo(d, cfg, "tiquete") ?? "?"})`);
      if (st.prevActiva === true && !activa) {
        this.log("info", `${nombre}: fin de transacción`);
        const horas: HorasPc = { inicio: st.inicioPc, fin: ahora() };
        st.inicioPc = null;
        void this.capturar(st, horas);
      }
      st.prevActiva = activa;
    } catch (e) {
      if (st.online || st.error === null) this.log("aviso", `${nombre} fuera de línea: ${(e as Error).message}`);
      st.online = false;
      st.error = (e as Error).message;
      st.dl.cerrar();
    }
    this.emit("estado", this.estados());
  }

  private async capturar(st: EstadoInterno, horas: HorasPc) {
    st.capturando = true;
    try {
      await espera(this.config().deteccion.esperaMs);
      const d = await st.dl.leer().catch(() => st.ultimo);
      if (!d) throw new Error("sin datos");
      if (this.config().medicion.fechaDesde === "pc" && !horas.inicio) this.log("aviso", `${st.cfg.nombre}: el programa no vio el inicio del cargue; la hora inicial queda vacía`);
      const m = this.guardar(st.cfg, d, horas);
      if (m) this.emit("medicion", m);
    } catch (e) {
      this.log("error", `${st.cfg.nombre}: no se pudo capturar la medición (${(e as Error).message})`);
    } finally {
      st.capturando = false;
    }
  }

  private guardar(b: BrazoCfg, d: Lectura, horas?: HorasPc): Medicion | null {
    const datos = armarMedicion(b, d, this.config(), horas);
    const abierto = this.db.despachoAbiertoDelBrazo(b.nombre);
    const m = this.db.guardarMedicion(datos, null);
    if (!m) {
      this.log("info", `${b.nombre}: tiquete ${datos.tiquete} ya estaba guardado`);
      return null;
    }
    if (abierto) {
      this.db.asociar(abierto.id, m.id);
      m.despachoId = abierto.id;
      this.log("info", `${b.nombre}: tiquete ${m.tiquete} guardado y asociado a ${abierto.placaCabezote}`);
    } else {
      this.log("aviso", `${b.nombre}: tiquete ${m.tiquete} guardado sin despacho registrado`);
    }
    this.emit("cambio");
    return m;
  }

  /** Lee ya el brazo y guarda lo que tenga como medición (para casos manuales). */
  async capturarAhora(nombre: string): Promise<Medicion> {
    const cfg = this.config();
    const b = cfg.brazos.find((x) => x.nombre === nombre);
    if (!b) throw new Error(`No existe ${nombre}`);
    const st = this.brazos.get(nombre);
    const dl = st?.dl ?? new DL8000(b, cfg);
    const d = await dl.leer();
    if (!st) dl.cerrar();
    // Captura manual con reloj del PC: el fin real no se vio, se toma la hora de la captura y se avisa.
    const horas: HorasPc = { inicio: st?.inicioPc ?? null, fin: ahora() };
    if (cfg.medicion.fechaDesde === "pc") this.log("aviso", `${nombre}: captura manual; hora final = hora de esta captura (${horas.fin})`);
    const m = this.guardar(b, d, horas);
    if (m) return m;
    const datos = armarMedicion(b, d, cfg, horas);
    const existente = this.db.mediciones({ brazo: nombre, texto: String(datos.tiquete ?? "") }, 1)[0];
    if (!existente) throw new Error("No se pudo guardar la medición");
    return existente;
  }

  private brazoCfg(nombre: string, cfg = this.config()): BrazoCfg {
    const b = cfg.brazos.find((x) => x.nombre === nombre);
    if (!b) throw new Error(`No existe ${nombre}`);
    return b;
  }

  /** Lee con una configuración temporal (la que el administrador está editando). */
  async leerRegistros(nombre: string, cfgTemp: Config) {
    const dl = new DL8000(this.brazoCfg(nombre, cfgTemp), cfgTemp);
    try { return await dl.leerDetalle(cfgTemp.registros, cfgTemp.modbus.orden); } finally { dl.cerrar(); }
  }

  async ping(nombre: string, cfgTemp = this.config()) {
    const dl = new DL8000(this.brazoCfg(nombre, cfgTemp), cfgTemp);
    try { return await dl.ping(); } finally { dl.cerrar(); }
  }

  /** Arma el tiquete con la lectura actual sin guardarlo. */
  async previsualizar(nombre: string, cfgTemp: Config) {
    const b = this.brazoCfg(nombre, cfgTemp);
    const dl = new DL8000(b, cfgTemp);
    const st = this.brazos.get(nombre);
    try { return armarMedicion(b, await dl.leer(), cfgTemp, { inicio: st?.inicioPc ?? null, fin: null }); } finally { dl.cerrar(); }
  }

  async probar(nombre: string) {
    const cfg = this.config();
    const b = cfg.brazos.find((x) => x.nombre === nombre);
    if (!b) throw new Error(`No existe ${nombre}`);
    return new DL8000(b, cfg).probar();
  }

  estados(): EstadoBrazo[] {
    const cfg = this.config();
    return cfg.brazos.filter((x) => x.activo).map((b) => {
      const st = this.brazos.get(b.nombre);
      const d = st?.ultimo ?? {};
      const v = (n: string) => campo(d, cfg, n);
      const des = this.db.despachoActivoDelBrazo(b.nombre);
      const online = !!st?.online;
      return {
        brazo: b.nombre, ip: b.ip, online, error: st?.error ?? null,
        enTransaccion: online && bit(v("statflag"), cfg.deteccion.bitTransaccion),
        batchEnProgreso: online && bit(v("statflag"), BIT.BATCH_EN_PROGRESO),
        tiqueteActual: v("tiqueteVivo") ?? v("tiquete"),
        gvRate: v("gvRate"), nsvRate: v("nsvRate"),
        temperatura: v("temperatura"), presion: v("presion"),
        entregadoBruto: v("entregadoBruto"), entregadoNeto: v("entregadoNeto"),
        presetQty: v("presetQty"),
        alarmas: online ? cfg.registros.filter((r) => r.alarma && d[r.key]).map((r) => r.alarma!) : [],
        despacho: des ? { id: des.id, placa: des.placaCabezote, estado: des.estado } : null,
        actualizado: st?.actualizado ?? null,
      };
    });
  }
}
