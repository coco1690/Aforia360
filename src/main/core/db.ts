/**
 * Base de datos local (SQLite vía sql.js / WebAssembly).
 * Sin módulos nativos: se instala en cualquier Windows sin compilar nada.
 * Se guarda en disco de forma atómica después de cada cambio.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import initSqlJs, { type Database } from "sql.js";
import type {
  DatosCierre, DatosVehiculo, Despacho, FiltrosHistorial, Medicion, NuevoDespacho, Pagina, PaginaDespachos,
} from "@shared/types";
import { ahora } from "./calculos";

const req = createRequire(__filename);

export class BaseDatos {
  private constructor(private db: Database, private ruta: string) {}

  static async abrir(ruta: string): Promise<BaseDatos> {
    const SQL = await initSqlJs({ locateFile: (f: string) => req.resolve(`sql.js/dist/${f}`) });
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    const db = fs.existsSync(ruta) ? new SQL.Database(fs.readFileSync(ruta)) : new SQL.Database();
    const b = new BaseDatos(db, ruta);
    b.migrar();
    return b;
  }

  private migrar() {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS mediciones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        despacho_id INTEGER, brazo TEXT NOT NULL, tiquete INTEGER, hora_final TEXT,
        capturado TEXT NOT NULL, data TEXT NOT NULL,
        UNIQUE (brazo, tiquete, hora_final));
      CREATE TABLE IF NOT EXISTS despachos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        estado TEXT NOT NULL, brazo TEXT NOT NULL, creado TEXT NOT NULL,
        placa TEXT, guia_numero INTEGER UNIQUE, medicion_id INTEGER, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS despachos_estado ON despachos (estado, brazo);
      CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT);
      CREATE TABLE IF NOT EXISTS impresiones (
        id INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT, ref_id INTEGER, fecha TEXT, copias INTEGER, pdf TEXT);
    `);
    this.persistir();
  }

  private persistir() {
    const tmp = this.ruta + ".tmp";
    fs.writeFileSync(tmp, Buffer.from(this.db.export()));
    fs.renameSync(tmp, this.ruta);
  }

  private filas<T = Record<string, unknown>>(sql: string, params: (string | number | null)[] = []): T[] {
    const st = this.db.prepare(sql);
    st.bind(params);
    const out: T[] = [];
    while (st.step()) out.push(st.getAsObject() as T);
    st.free();
    return out;
  }

  private ultimoId(): number {
    return Number(this.filas<{ id: number }>("SELECT last_insert_rowid() AS id")[0].id);
  }

  // ---------------- Mediciones ----------------
  guardarMedicion(m: Omit<Medicion, "id" | "despachoId">, despachoId: number | null): Medicion | null {
    const existe = this.filas("SELECT id FROM mediciones WHERE brazo=? AND tiquete IS ? AND hora_final IS ?", [m.brazo, m.tiquete, m.horaFinal]);
    if (existe.length) return null; // ya capturada
    this.db.run("INSERT INTO mediciones (despacho_id, brazo, tiquete, hora_final, capturado, data) VALUES (?,?,?,?,?,?)",
      [despachoId, m.brazo, m.tiquete, m.horaFinal, m.capturado, JSON.stringify(m)]);
    const id = this.ultimoId();
    this.persistir();
    return { ...m, id, despachoId };
  }

  private aMedicion(f: Record<string, unknown>): Medicion {
    return { ...(JSON.parse(String(f.data)) as Medicion), id: Number(f.id), despachoId: f.despacho_id == null ? null : Number(f.despacho_id) };
  }

  medicion(id: number): Medicion | null {
    const f = this.filas("SELECT * FROM mediciones WHERE id=?", [id])[0];
    return f ? this.aMedicion(f) : null;
  }

  private filtroMediciones(f: FiltrosHistorial): { w: string; p: (string | number)[] } {
    let w = "1=1";
    const p: (string | number)[] = [];
    if (f.brazo) { w += " AND brazo=?"; p.push(f.brazo); }
    if (f.desde) { w += " AND COALESCE(hora_final, capturado) >= ?"; p.push(f.desde); }
    if (f.hasta) { w += " AND COALESCE(hora_final, capturado) <= ?"; p.push(f.hasta + " 23:59:59"); }
    if (f.texto) { w += " AND CAST(tiquete AS TEXT) LIKE ?"; p.push(`%${f.texto}%`); }
    return { w, p };
  }

  mediciones(f: FiltrosHistorial = {}, limite = 500): Medicion[] {
    const { w, p } = this.filtroMediciones(f);
    return this.filas(`SELECT * FROM mediciones WHERE ${w} ORDER BY id DESC LIMIT ?`, [...p, limite]).map((x) => this.aMedicion(x));
  }

  /** Página de mediciones (carga perezosa: solo las filas visibles). */
  medicionesPagina(f: FiltrosHistorial, pagina: number, tam: number): Pagina<Medicion> {
    const { w, p } = this.filtroMediciones(f);
    const total = Number(this.filas<{ n: number }>(`SELECT COUNT(*) AS n FROM mediciones WHERE ${w}`, p)[0]?.n ?? 0);
    const filas = this.filas(`SELECT * FROM mediciones WHERE ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, [...p, tam, Math.max(0, pagina - 1) * tam]).map((x) => this.aMedicion(x));
    return { filas, total };
  }

  medicionesSinAsignar(brazo: string): Medicion[] {
    return this.filas("SELECT * FROM mediciones WHERE despacho_id IS NULL AND brazo=? ORDER BY id DESC LIMIT 20", [brazo]).map((x) => this.aMedicion(x));
  }

  // ---------------- Despachos ----------------
  private aDespacho(f: Record<string, unknown>): Despacho {
    const d = JSON.parse(String(f.data)) as Despacho;
    return {
      ...d, id: Number(f.id), estado: f.estado as Despacho["estado"],
      medicionId: f.medicion_id == null ? null : Number(f.medicion_id),
      guiaNumero: f.guia_numero == null ? null : Number(f.guia_numero),
    };
  }

  private guardarDespacho(d: Despacho) {
    this.db.run("UPDATE despachos SET estado=?, brazo=?, placa=?, guia_numero=?, medicion_id=?, data=? WHERE id=?",
      [d.estado, d.brazo, d.placaCabezote, d.guiaNumero, d.medicionId, JSON.stringify(d), d.id]);
  }

  crearDespacho(n: NuevoDespacho): Despacho {
    const abierto = this.despachoActivoDelBrazo(n.brazo);
    if (abierto) throw new Error(`${n.brazo} ya tiene un despacho en curso (${abierto.placaCabezote}). Ciérrelo o anúlelo primero.`);
    const base: Despacho = {
      ...n, placaCabezote: n.placaCabezote.trim().toUpperCase(), placaTanque: n.placaTanque.trim().toUpperCase(),
      id: 0, estado: "abierto", creado: ahora(), medicionId: null, guiaNumero: null, fechaSalida: null,
      api60: null, apiObs: null, bsw: null, sal: null, tempObs: null, certificador: "", sellos: [], pesoLleno: null, observaciones: "",
    };
    this.db.run("INSERT INTO despachos (estado, brazo, creado, placa, data) VALUES (?,?,?,?,?)",
      [base.estado, base.brazo, base.creado, base.placaCabezote, JSON.stringify(base)]);
    const d = { ...base, id: this.ultimoId() };
    this.guardarDespacho(d);
    this.persistir();
    return d;
  }

  despacho(id: number): Despacho | null {
    const f = this.filas("SELECT * FROM despachos WHERE id=?", [id])[0];
    return f ? this.aDespacho(f) : null;
  }

  /** El despacho que espera o tiene medición en un brazo (abierto o medido). */
  despachoActivoDelBrazo(brazo: string): Despacho | null {
    const f = this.filas("SELECT * FROM despachos WHERE brazo=? AND estado IN ('abierto','medido') ORDER BY id DESC LIMIT 1", [brazo])[0];
    return f ? this.aDespacho(f) : null;
  }

  /** Despacho abierto (esperando cargue) del brazo, para pegarle la medición. */
  despachoAbiertoDelBrazo(brazo: string): Despacho | null {
    const f = this.filas("SELECT * FROM despachos WHERE brazo=? AND estado='abierto' ORDER BY id DESC LIMIT 1", [brazo])[0];
    return f ? this.aDespacho(f) : null;
  }

  asociar(despachoId: number, medicionId: number) {
    const d = this.despacho(despachoId);
    const m = this.medicion(medicionId);
    if (!d || !m) throw new Error("Despacho o medición no existe");
    if (d.estado === "cerrado" || d.estado === "anulado") throw new Error("El despacho ya está cerrado");
    if (m.despachoId && m.despachoId !== despachoId) throw new Error("Esa medición ya pertenece a otro despacho");
    if (d.medicionId && d.medicionId !== medicionId) this.db.run("UPDATE mediciones SET despacho_id=NULL WHERE id=?", [d.medicionId]);
    this.db.run("UPDATE mediciones SET despacho_id=? WHERE id=?", [despachoId, medicionId]);
    d.medicionId = medicionId;
    d.estado = "medido";
    this.guardarDespacho(d);
    this.persistir();
  }

  /** Cierra el despacho y le asigna el número de guía consecutivo. Devuelve el número usado. */
  cerrarDespacho(id: number, c: DatosCierre, proximoNumero: number): Despacho {
    const d = this.despacho(id);
    if (!d) throw new Error("Despacho no existe");
    if (d.estado !== "medido") throw new Error("El despacho no tiene medición del DL8000 todavía");
    let n = Math.max(proximoNumero, Number(this.filas<{ m: number }>("SELECT COALESCE(MAX(guia_numero),0)+1 AS m FROM despachos")[0].m));
    while (this.filas("SELECT 1 FROM despachos WHERE guia_numero=?", [n]).length) n++;
    const cerrado: Despacho = { ...d, ...c, sellos: c.sellos.map((s) => s.trim()).filter(Boolean), estado: "cerrado", guiaNumero: n, fechaSalida: ahora() };
    this.guardarDespacho(cerrado);
    this.persistir();
    return cerrado;
  }

  anular(id: number) {
    const d = this.despacho(id);
    if (!d) return;
    if (d.estado === "cerrado") throw new Error("Un despacho con guía no se puede anular desde aquí");
    if (d.medicionId) this.db.run("UPDATE mediciones SET despacho_id=NULL WHERE id=?", [d.medicionId]);
    this.guardarDespacho({ ...d, estado: "anulado", medicionId: null });
    this.persistir();
  }

  private filtroDespachos(f: FiltrosHistorial, t = ""): { w: string; p: (string | number)[] } {
    let w = "1=1";
    const p: (string | number)[] = [];
    if (f.estado) { w += ` AND ${t}estado=?`; p.push(f.estado); }
    if (f.estados?.length) { w += ` AND ${t}estado IN (${f.estados.map(() => "?").join(",")})`; p.push(...f.estados); }
    if (f.brazo) { w += ` AND ${t}brazo=?`; p.push(f.brazo); }
    if (f.desde) { w += ` AND ${t}creado >= ?`; p.push(f.desde); }
    if (f.hasta) { w += ` AND ${t}creado <= ?`; p.push(f.hasta + " 23:59:59"); }
    if (f.texto) {
      w += ` AND (${t}placa LIKE ? OR CAST(${t}guia_numero AS TEXT) LIKE ? OR ${t}data LIKE ?)`;
      p.push(`%${f.texto.toUpperCase()}%`, `%${f.texto}%`, `%${f.texto}%`);
    }
    return { w, p };
  }

  despachos(f: FiltrosHistorial = {}, limite = 500): Despacho[] {
    const { w, p } = this.filtroDespachos(f);
    return this.filas(`SELECT * FROM despachos WHERE ${w} ORDER BY id DESC LIMIT ?`, [...p, limite]).map((x) => this.aDespacho(x));
  }

  /** Neto en barriles de un despacho cerrado: VolStand × (1 − BSW/100) / 42. */
  private netoBbl(d: Despacho, medData: unknown): number | null {
    if (d.bsw == null || medData == null) return null;
    const m = JSON.parse(String(medData)) as Partial<Medicion>;
    return m.volStd != null ? (m.volStd * (1 - d.bsw / 100)) / 42 : null;
  }

  /** Página de despachos con el total y la suma de neto de todo el filtro (no solo de la página). */
  despachosPagina(f: FiltrosHistorial, pagina: number, tam: number): PaginaDespachos {
    const { w, p } = this.filtroDespachos(f, "d.");
    const total = Number(this.filas<{ n: number }>(`SELECT COUNT(*) AS n FROM despachos d WHERE ${w}`, p)[0]?.n ?? 0);
    const filas = this.filas(`SELECT d.*, m.data AS med FROM despachos d LEFT JOIN mediciones m ON m.id=d.medicion_id WHERE ${w} ORDER BY d.id DESC LIMIT ? OFFSET ?`,
      [...p, tam, Math.max(0, pagina - 1) * tam]).map((x) => { const d = this.aDespacho(x); return { ...d, netoBbl: d.estado === "cerrado" ? this.netoBbl(d, x.med) : null }; });
    let guias = 0, neto = 0;
    for (const x of this.filas(`SELECT d.*, m.data AS med FROM despachos d LEFT JOIN mediciones m ON m.id=d.medicion_id WHERE ${w} AND d.estado='cerrado'`, p)) {
      guias++; neto += this.netoBbl(this.aDespacho(x), x.med) ?? 0;
    }
    return { filas, total, guias, netoBbl: neto };
  }

  /** Último registro de un vehículo, para autocompletar conductor y empresa. */
  vehiculo(placa: string): DatosVehiculo | null {
    const f = this.filas("SELECT data FROM despachos WHERE placa=? ORDER BY id DESC LIMIT 1", [placa.trim().toUpperCase()])[0];
    if (!f) return null;
    const d = JSON.parse(String(f.data)) as Despacho;
    return { placaCabezote: d.placaCabezote, placaTanque: d.placaTanque, empresa: d.empresa, conductor: d.conductor, cedula: d.cedula };
  }

  ajuste(clave: string): string | null {
    const f = this.filas<{ valor: string }>("SELECT valor FROM ajustes WHERE clave=?", [clave])[0];
    return f ? f.valor : null;
  }

  setAjuste(clave: string, valor: string) {
    this.db.run("INSERT INTO ajustes (clave, valor) VALUES (?,?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor", [clave, valor]);
    this.persistir();
  }

  registrarImpresion(tipo: string, refId: number, copias: number, pdf: string | null) {
    this.db.run("INSERT INTO impresiones (tipo, ref_id, fecha, copias, pdf) VALUES (?,?,?,?,?)", [tipo, refId, ahora(), copias, pdf]);
    this.persistir();
  }

  vecesImpreso(tipo: string, refId: number): number {
    return Number(this.filas<{ n: number }>("SELECT COUNT(*) AS n FROM impresiones WHERE tipo=? AND ref_id=? AND copias > 0", [tipo, refId])[0].n);
  }
}
