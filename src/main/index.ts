import fs from "node:fs";
import path from "node:path";
import { BrowserWindow, Menu, Tray, app, clipboard, dialog, ipcMain, nativeImage, shell } from "electron";
import type { DatosCierre, FiltrosHistorial, NuevoDespacho, TipoDocumento, Config, Despacho, Medicion } from "@shared/types";
import { AlmacenConfig } from "./core/config";
import { BaseDatos } from "./core/db";
import { Monitor } from "./core/monitor";
import { aBbl, netoGls } from "./core/calculos";
import { Admin } from "./admin";
import { Licencia } from "./licencia";
import { Actualizador } from "./actualizacion";
import { carpetaPdf, datosParaVentana, imprimirDocumento, imprimirPrueba, nombreDocumento, ventanaLista } from "./impresion";

// La carpeta de datos se queda en "Cargadero CPF1" para no perder el historial ya guardado
// (el nombre comercial cambió a Aforia 360).
app.setPath("userData", path.join(app.getPath("appData"), "Cargadero CPF1"));

// Modo simulador: npm run dev -- --simulador  (brazos en 127.0.0.1:5020..5025)
// Simulador solo en desarrollo: en el programa instalado se ignora, porque el simulador no exige licencia.
const SIMULADOR = !app.isPackaged && (process.argv.includes("--simulador") || process.env.CARGADERO_SIM === "1");
const DATOS = path.join(app.getPath("userData"), SIMULADOR ? "datos-simulador" : "datos");

let ventana: BrowserWindow | null = null;
let tray: Tray | null = null;
let saliendo = false;
let cfg: AlmacenConfig;
let db: BaseDatos;
let monitor: Monitor;
let admin: Admin;
let licencia: Licencia;
let actualizador: Actualizador;

function cargarVista(w: BrowserWindow, ruta = "") {
  const url = process.env.ELECTRON_RENDERER_URL;
  return url ? w.loadURL(`${url}#${ruta}`) : w.loadFile(path.join(__dirname, "../renderer/index.html"), { hash: ruta });
}

function crearVentana() {
  ventana = new BrowserWindow({
    width: 1360, height: 900, minWidth: 980, minHeight: 640, show: false,
    title: SIMULADOR ? "Aforia 360 · SIMULADOR" : "Aforia 360",
    autoHideMenuBar: true, backgroundColor: "#F2F3F0", icon: path.join(__dirname, "../../resources/icon.png"),
    webPreferences: { preload: path.join(__dirname, "../preload/index.js"), sandbox: false },
  });
  ventana.once("ready-to-show", () => ventana?.show());
  ventana.on("close", (e) => {
    // Al cerrar se esconde en la bandeja: el monitor sigue leyendo los DL8000.
    if (!saliendo) { e.preventDefault(); ventana?.hide(); }
  });
  ventana.webContents.setWindowOpenHandler(({ url }) => { void shell.openExternal(url); return { action: "deny" }; });
  void cargarVista(ventana);
}

function crearTray() {
  const icono = nativeImage.createFromPath(path.join(__dirname, "../../resources/icon.png"));
  tray = new Tray(icono.isEmpty() ? nativeImage.createEmpty() : icono.resize({ width: 16, height: 16 }));
  tray.setToolTip("Aforia 360 · monitor DL8000");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Abrir", click: () => { ventana?.show(); ventana?.focus(); } },
    { type: "separator" },
    { label: "Salir (detiene el monitor)", click: () => { saliendo = true; app.quit(); } },
  ]));
  tray.on("double-click", () => { ventana?.show(); ventana?.focus(); });
}

const enviar = (canal: string, ...args: unknown[]) => {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(canal, ...args);
};

// ---------------- Impresión ----------------
async function imprimir(tipo: TipoDocumento, id: number, opts: { copias?: number; soloPdf?: boolean } = {}) {
  const c = cfg.actual;
  let despacho: Despacho | null = null;
  let medicion: Medicion | null = null;
  if (tipo === "medicion") {
    medicion = db.medicion(id);
    if (!medicion) throw new Error("Medición no existe");
    despacho = medicion.despachoId ? db.despacho(medicion.despachoId) : null;
  } else {
    despacho = db.despacho(id);
    if (!despacho) throw new Error("Despacho no existe");
    if (tipo === "guia" && !despacho.guiaNumero) throw new Error("El despacho no tiene guía (no está cerrado)");
    medicion = despacho.medicionId ? db.medicion(despacho.medicionId) : null;
  }
  const veces = db.vecesImpreso(tipo, id);
  const copias = opts.copias ?? { guia: c.impresion.copiasGuia, despacho: c.impresion.copiasDespacho, medicion: c.impresion.copiasMedicion }[tipo];
  const ref = tipo === "guia" ? String(despacho?.guiaNumero) : tipo === "medicion" ? `${medicion?.brazo.replace(" ", "")}_T${medicion?.tiquete}` : `D${despacho?.id}`;
  const r = await imprimirDocumento({
    datos: { tipo, despacho, medicion, config: c, vecesImpreso: veces },
    cargarVista: (w) => cargarVista(w, "/imprimir"),
    nombreArchivo: nombreDocumento(tipo, ref),
    copias, soloPdf: !!opts.soloPdf,
  });
  db.registrarImpresion(tipo, id, opts.soloPdf ? 0 : copias, r.pdf ?? null);
  monitor.log("info", `${{ guia: "Guía", despacho: "Tiquete de despacho", medicion: "Tiquete de medición" }[tipo]} ${ref} ${opts.soloPdf ? "guardado en PDF" : `impreso (${copias})`}`);
  return r;
}

function csv(filas: (string | number | null | undefined)[][]) {
  const celda = (v: string | number | null | undefined) => {
    if (v == null) return "";
    if (typeof v === "number") return String(Math.round(v * 1000) / 1000).replace(".", ",");
    return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  return "﻿" + filas.map((f) => f.map(celda).join(";")).join("\r\n");
}

function registrarIpc() {
  const h = <A extends unknown[], R>(canal: string, fn: (...a: A) => R | Promise<R>) =>
    ipcMain.handle(canal, (_e, ...a) => fn(...(a as A)));
  // Solo administrador: exige sesión activa en la ventana que llama
  const ha = <A extends unknown[], R>(canal: string, fn: (...a: A) => R | Promise<R>) =>
    ipcMain.handle(canal, (e, ...a) => { admin.exigir(e.sender.id); return fn(...(a as A)); });
  h("actualizacion:estado", () => actualizador.estado());
  h("actualizacion:buscar", () => actualizador.buscar());
  ha("actualizacion:instalar", async () => {
    const exe = await actualizador.descargar();
    await actualizador.instalar(exe);
    monitor.log("info", "Instalando actualización: el programa se cerrará y volverá a abrir");
    setTimeout(() => { saliendo = true; app.quit(); }, 800);
  });

  h("licencia:estado", () => licencia.estado());
  h("licencia:activar", async (clave: string) => {
    const e = await licencia.activarEnLinea(clave);
    monitor.log("info", `Licencia activada en línea: ${e.datos?.cliente} · ${e.datos?.sitio}`);
    return e;
  });
  h("licencia:cargarArchivo", async () => {
    const r = await dialog.showOpenDialog(ventana!, { title: "Cargar licencia de Aforia 360", filters: [{ name: "Licencia Aforia 360", extensions: ["lic"] }], properties: ["openFile"] });
    if (r.canceled || !r.filePaths[0]) return null;
    const e = licencia.cargarArchivo(r.filePaths[0]);
    monitor.log("info", `Licencia cargada desde archivo: ${e.datos?.cliente} · ${e.datos?.sitio}`);
    return e;
  });
  h("licencia:verificar", async () => { await licencia.verificarEnLinea(true); return licencia.estado(); });
  h("licencia:copiarCodigo", () => clipboard.writeText(licencia.codigo));

  ipcMain.handle("admin:estado", (e) => ({ activo: admin.activo(e.sender.id), tieneClave: admin.tieneClave() }));
  ipcMain.handle("admin:entrar", (e, clave: string) => {
    const ok = admin.entrar(e.sender.id, clave);
    monitor.log(ok ? "info" : "aviso", ok ? "Administrador inició sesión" : "Intento de acceso de administrador con clave incorrecta");
    return ok;
  });
  ipcMain.handle("admin:crearClave", (e, clave: string) => { const ok = admin.crearClave(e.sender.id, clave); monitor.log("info", "Clave de administrador creada"); return ok; });
  ipcMain.handle("admin:cambiarClave", (e, a: string, n: string) => { admin.exigir(e.sender.id); return admin.cambiarClave(a, n); });
  ipcMain.handle("admin:salir", (e) => admin.salir(e.sender.id));

  h("config:obtener", () => cfg.actual);
  ha("config:guardar", (c: Config) => {
    const clave = (x: Config) => JSON.stringify([x.brazos, x.modbus, x.deteccion]);
    const antes = clave(cfg.actual);
    const n = cfg.guardar(c);
    if (clave(n) !== antes) monitor.reconfigurar(); // solo reinicia si cambió algo de la lectura
    enviar("cambio");
    return n;
  });

  // Operador: datos de la guía e impresión. El consecutivo de guía no se toca aquí (solo administrador).
  h("config:guardarOperacion", (p: Pick<Config, "guia" | "impresion" | "bswModo">) => {
    const a = cfg.actual;
    const n = cfg.guardar({ ...a, bswModo: p.bswModo, impresion: { ...a.impresion, ...p.impresion }, guia: { ...a.guia, ...p.guia, proximoNumero: a.guia.proximoNumero } });
    monitor.log("info", "Datos de guía e impresión actualizados");
    enviar("cambio");
    return n;
  });

  h("monitor:estados", () => monitor.estados());
  h("monitor:eventos", () => monitor.eventos);
  ha("monitor:pausar", (p: boolean) => { monitor.pausado = p; monitor.log("aviso", p ? "Monitor en pausa (administrador)" : "Monitor reanudado"); return p; });
  h("monitor:pausado", () => monitor.pausado);
  ha("monitor:probar", (b: string) => monitor.probar(b));
  ha("monitor:ping", (b: string, c?: Config) => monitor.ping(b, c ?? cfg.actual));
  ha("monitor:leerRegistros", (b: string, regs: Config["registros"], orden: Config["modbus"]["orden"]) =>
    monitor.leerRegistros(b, { ...cfg.actual, registros: regs, modbus: { ...cfg.actual.modbus, orden } }));
  ha("monitor:previsualizar", (b: string, c: Config) => monitor.previsualizar(b, c));

  h("despachos:listar", (f: FiltrosHistorial) => db.despachos(f));
  h("despachos:pagina", (f: FiltrosHistorial, pg: number, tam: number) => db.despachosPagina(f, pg, tam));
  h("despachos:obtener", (id: number) => {
    const d = db.despacho(id);
    return d ? { despacho: d, medicion: d.medicionId ? db.medicion(d.medicionId) : null } : null;
  });
  h("despachos:crear", (n: NuevoDespacho) => { const d = db.crearDespacho(n); enviar("cambio"); enviar("estado", monitor.estados()); return d; });
  h("despachos:cerrar", (id: number, c: DatosCierre) => {
    const d = db.cerrarDespacho(id, c, cfg.actual.guia.proximoNumero);
    cfg.guardar({ ...cfg.actual, guia: { ...cfg.actual.guia, proximoNumero: (d.guiaNumero ?? 0) + 1 } });
    enviar("cambio"); enviar("estado", monitor.estados());
    return d;
  });
  h("despachos:anular", (id: number) => { db.anular(id); enviar("cambio"); enviar("estado", monitor.estados()); });
  h("despachos:asociar", (d: number, m: number) => { db.asociar(d, m); enviar("cambio"); enviar("estado", monitor.estados()); });
  h("despachos:vehiculo", (placa: string) => db.vehiculo(placa));

  h("mediciones:listar", (f: FiltrosHistorial) => db.mediciones(f));
  h("mediciones:pagina", (f: FiltrosHistorial, pg: number, tam: number) => db.medicionesPagina(f, pg, tam));
  h("mediciones:sinAsignar", (b: string) => db.medicionesSinAsignar(b));
  h("mediciones:capturar", async (b: string) => { const m = await monitor.capturarAhora(b); enviar("cambio"); enviar("estado", monitor.estados()); return m; });

  h("imprimir:documento", (t: TipoDocumento, id: number, o?: { copias?: number; soloPdf?: boolean }) => imprimir(t, id, o));
  h("imprimir:impresoras", async () => {
    const w = ventana ?? BrowserWindow.getAllWindows()[0];
    const ps = w ? await w.webContents.getPrintersAsync() : [];
    return ps.map((p) => ({ nombre: p.name, predeterminada: !!(p as { isDefault?: boolean }).isDefault }));
  });
  h("imprimir:prueba", (impresora?: string) => imprimirPrueba(impresora ?? cfg.actual.impresion.impresora));
  h("imprimir:abrirCarpeta", async () => { await shell.openPath(carpetaPdf(cfg.actual.impresion.carpetaPdf)); });
  ipcMain.handle("imprimir:datos", (e) => datosParaVentana(e.sender.id));
  ipcMain.on("imprimir:listo", (e) => ventanaLista(e.sender.id));

  h("exportar:csv", async (f: FiltrosHistorial) => {
    const r = await dialog.showSaveDialog(ventana!, {
      defaultPath: path.join(app.getPath("documents"), `despachos_${new Date().toISOString().slice(0, 10)}.csv`),
      filters: [{ name: "CSV (Excel)", extensions: ["csv"] }],
    });
    if (r.canceled || !r.filePath) return null;
    const ds = db.despachos(f, 100000);
    const filas: (string | number | null)[][] = [[
      "Guía", "Estado", "Brazo", "Creado", "Salida", "Placa", "Tanque", "Empresa", "Conductor", "Cédula", "Destino",
      "Tiquete", "Bruto Gls", "Estándar Gls", "BSW %", "Neto Gls", "Neto Bbl", "API", "Sal", "Peso vacío", "Peso lleno", "Sellos",
    ]];
    for (const d of ds) {
      const m = d.medicionId ? db.medicion(d.medicionId) : null;
      const bsw = d.bsw ?? m?.bsw ?? null;
      const neto = netoGls(m?.volStd ?? null, bsw);
      filas.push([d.guiaNumero, d.estado, d.brazo, d.creado, d.fechaSalida, d.placaCabezote, d.placaTanque, d.empresa, d.conductor, d.cedula, d.destino,
        m?.tiquete ?? null, m?.volBruto ?? null, m?.volStd ?? null, bsw, neto, aBbl(neto), d.api60 ?? m?.api60 ?? null, d.sal, d.pesoVacio, d.pesoLleno, d.sellos.join(" ")]);
    }
    fs.writeFileSync(r.filePath, csv(filas));
    return r.filePath;
  });
}

// ---------------- Arranque ----------------
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { ventana?.show(); ventana?.focus(); });
  app.whenReady().then(async () => {
    const inicial: Partial<Config> = SIMULADOR
      ? { brazos: [4, 5, 6, 7, 8, 9].map((n, i) => ({ nombre: `BRAZO ${n}`, ip: "127.0.0.1", port: 5020 + i, unitId: 1, fcTag: `DL800${i}`, activo: true })), deteccion: { bitTransaccion: 18, esperaMs: 1000 } }
      : {};
    cfg = new AlmacenConfig(DATOS, inicial);
    db = await BaseDatos.abrir(path.join(DATOS, "cargadero.db"));
    licencia = new Licencia(DATOS, app.getVersion());
    // Sin licencia activa el programa abre en modo demostración: no lee los DL8000 (el simulador sí).
    monitor = new Monitor(() => cfg.actual, db, () => (SIMULADOR ? { activa: true, brazosMax: 50 } : { activa: licencia.activa(), brazosMax: licencia.brazosMax() }));
    licencia.onCambio((e) => { enviar("licencia", e); monitor.reconfigurar(); });
    actualizador = new Actualizador(app.getVersion(), DATOS);
    actualizador.onCambio((e) => enviar("actualizacion", e));
    admin = new Admin(db);
    // Recuperación si se olvida la clave (requiere acceso físico al PC):
    //   "Aforia 360.exe" --restablecer-clave-admin
    if (process.argv.includes("--restablecer-clave-admin")) { db.setAjuste("admin_clave", ""); monitor.log("aviso", "Clave de administrador restablecida"); }
    monitor.on("estado", (e) => enviar("estado", e));
    monitor.on("evento", (e) => enviar("evento", e));
    monitor.on("cambio", () => enviar("cambio"));
    monitor.on("medicion", (m: Medicion) => {
      if (cfg.actual.impresion.autoMedicion) imprimir("medicion", m.id).catch((e) => monitor.log("error", (e as Error).message));
      else if (cfg.actual.impresion.guardarPdf) imprimir("medicion", m.id, { soloPdf: true }).catch(() => undefined);
    });
    registrarIpc();
    crearVentana();
    crearTray();
    monitor.iniciar();
    // Verificación en línea de la licencia: al abrir y luego cada 6 h (máximo una consulta al día)
    void licencia.verificarEnLinea();
    setInterval(() => void licencia.verificarEnLinea(), 6 * 3600 * 1000);
    // Busca actualizaciones al abrir y cada 6 h (sin internet no pasa nada)
    if (!SIMULADOR) { void actualizador.buscar(); setInterval(() => void actualizador.buscar(), 6 * 3600 * 1000); }
    // Inicio con Windows: lo decide la casilla del instalador (archivo autoinicio.flag junto al .exe)
    if (app.isPackaged && !SIMULADOR) app.setLoginItemSettings({ openAtLogin: fs.existsSync(path.join(path.dirname(process.execPath), "autoinicio.flag")) });
  });
  app.on("before-quit", () => { saliendo = true; monitor?.detener(); });
  app.on("window-all-closed", () => { /* sigue en la bandeja */ });
}
