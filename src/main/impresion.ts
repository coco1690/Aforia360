/**
 * Impresión: abre una ventana oculta con la vista del documento (la misma de la
 * app), espera a que pinte, guarda el PDF y lo manda a la impresora sin diálogo.
 */
import fs from "node:fs";
import path from "node:path";
import { BrowserWindow, app } from "electron";
import type { DatosDocumento, TipoDocumento } from "@shared/types";

const pendientes = new Map<number, { datos: DatosDocumento; listo: () => void }>();

export function datosParaVentana(webContentsId: number): DatosDocumento | null {
  return pendientes.get(webContentsId)?.datos ?? null;
}
export function ventanaLista(webContentsId: number) {
  pendientes.get(webContentsId)?.listo();
}

export function carpetaPdf(base: string): string {
  const raiz = base || path.join(app.getPath("documents"), "Aforia 360");
  const d = new Date();
  const dir = path.join(raiz, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function imprimirDocumento(opts: {
  datos: DatosDocumento;
  cargarVista: (w: BrowserWindow) => Promise<void>;
  nombreArchivo: string;
  copias: number;
  soloPdf: boolean;
}): Promise<{ pdf?: string }> {
  const { datos } = opts;
  const horizontal = datos.tipo === "guia";
  const w = new BrowserWindow({
    show: false,
    width: horizontal ? 1056 : 816,
    height: horizontal ? 816 : 1056,
    webPreferences: { preload: path.join(__dirname, "../preload/index.js"), sandbox: false },
  });
  try {
    const listo = new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("La vista de impresión no cargó")), 15000);
      pendientes.set(w.webContents.id, { datos, listo: () => { clearTimeout(t); resolve(); } });
    });
    await opts.cargarVista(w);
    await listo;

    let pdf: string | undefined;
    const cfg = datos.config.impresion;
    if (cfg.guardarPdf || opts.soloPdf) {
      const buf = await w.webContents.printToPDF({ pageSize: "Letter", landscape: horizontal, preferCSSPageSize: true, printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
      pdf = path.join(carpetaPdf(cfg.carpetaPdf), opts.nombreArchivo);
      fs.writeFileSync(pdf, buf);
    }
    if (!opts.soloPdf && opts.copias > 0) {
      await new Promise<void>((resolve, reject) => {
        w.webContents.print(
          {
            silent: true,
            printBackground: true,
            deviceName: cfg.impresora || undefined,
            copies: opts.copias,
            landscape: horizontal,
            pageSize: "Letter",
            margins: { marginType: "none" },
          },
          (ok, error) => (ok ? resolve() : reject(new Error(`No se pudo imprimir: ${error}`))),
        );
      });
    }
    return { pdf };
  } finally {
    pendientes.delete(w.webContents.id);
    w.destroy();
  }
}

export const nombreDocumento = (tipo: TipoDocumento, ref: string) =>
  `${{ guia: "Guia", despacho: "TiqueteDespacho", medicion: "TiqueteMedicion" }[tipo]}_${ref}_${Date.now().toString(36)}.pdf`;

/** Página de prueba: confirma que la impresora configurada responde, sin generar documentos. */
export async function imprimirPrueba(impresora: string): Promise<void> {
  const w = new BrowserWindow({ show: false, width: 816, height: 1056 });
  try {
    const html = `<!doctype html><meta charset="utf-8"><body style="font-family:Arial,sans-serif;padding:60px;color:#111">
      <h1 style="margin:0 0 8px">Aforia 360 · página de prueba</h1>
      <p>Impresora: <b>${(impresora || "Predeterminada de Windows").replace(/</g, "&lt;")}</b></p>
      <p>Fecha: ${new Date().toLocaleString("es-CO")}</p>
      <div style="margin-top:30px;border:2px solid #004438;height:120px;display:flex;align-items:center;justify-content:center;font-size:20px">Si lee esto, la impresión funciona</div>
      </body>`;
    await w.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await new Promise<void>((resolve, reject) => {
      w.webContents.print({ silent: true, printBackground: true, deviceName: impresora || undefined, pageSize: "Letter" },
        (ok, error) => (ok ? resolve() : reject(new Error(`No se pudo imprimir: ${error}`))));
    });
  } finally {
    w.destroy();
  }
}
