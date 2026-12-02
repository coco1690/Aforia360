/**
 * Prueba del motor sin interfaz: simulador en 5020/5021, un despacho en BRAZO 4,
 * espera el fin de cargue, verifica la medición y cierra con guía.
 *   npx tsx scripts/prueba-motor.ts   (con el simulador corriendo: CICLO=10)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AlmacenConfig } from "../src/main/core/config";
import { BaseDatos } from "../src/main/core/db";
import { Monitor } from "../src/main/core/monitor";

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cargadero-"));
  const cfg = new AlmacenConfig(dir);
  cfg.guardar({
    ...cfg.actual,
    brazos: [
      { nombre: "BRAZO 4", ip: "127.0.0.1", port: 5020, unitId: 1, fcTag: "DL8000", activo: true },
      { nombre: "BRAZO 5", ip: "127.0.0.1", port: 5021, unitId: 1, fcTag: "DL8001", activo: true },
      { nombre: "BRAZO 9", ip: "127.0.0.1", port: 5099, unitId: 1, fcTag: "DL8005", activo: true },
    ],
    modbus: { ...cfg.actual.modbus, cicloMs: 500, timeoutMs: 1000 },
    deteccion: { bitTransaccion: 18, esperaMs: 500 },
    guia: { ...cfg.actual.guia, proximoNumero: 98536006 },
  });
  const db = await BaseDatos.abrir(path.join(dir, "cargadero.db"));
  const d = db.crearDespacho({
    brazo: "BRAZO 4", operador: "DIDIER ACOSTA", tanque: "20000-1", producto: "Crudo Rubiales", pesoVacio: 16930,
    placaCabezote: "ssz663", placaTanque: "R76980", empresa: "AUTOTANQUES DE COLOMBIA S.A.S", conductor: "PEDRO MORALES VANEGAS", cedula: "11519583",
    despachadoA: "ECOPETROL", direccion: "CAMPO RUBIALES", ciudad: "PTO-GAITAN", destino: "PTO-GAITAN", codigo: "1", vigenciaHoras: 1, factura: "0",
  });
  console.log("Despacho creado", d.id, d.placaCabezote, d.estado);
  try { db.crearDespacho({ ...d, placaCabezote: "XXX111" }); } catch (e) { console.log("OK bloqueo doble:", (e as Error).message); }

  const mon = new Monitor(() => cfg.actual, db);
  mon.on("evento", (e) => console.log(`  [${e.nivel}] ${e.texto}`));
  const medida = new Promise((res) => mon.on("medicion", res));
  mon.iniciar();
  await Promise.race([medida, new Promise((r) => setTimeout(r, 30000))]);
  const est = mon.estados();
  console.log("Estados:", est.map((e) => `${e.brazo}:${e.online ? "on" : "off"}${e.despacho ? "/" + e.despacho.estado : ""}`).join(" "));
  mon.detener();

  const despues = db.despacho(d.id)!;
  console.log("Despacho tras cargue:", despues.estado, "medición", despues.medicionId);
  const m = db.medicion(despues.medicionId!)!;
  console.log("Medición:", { tiquete: m.tiquete, bruto: m.volBruto, std: m.volStd, neto: m.volNeto, ccf: m.ccf, api: m.api60, bsw: m.bsw, ini: m.horaInicial, fin: m.horaFinal });
  const c = db.cerrarDespacho(d.id, { api60: 13.7, apiObs: 16.7, bsw: 0.356, sal: 1.28, tempObs: 161.9, certificador: "BUREAU VERITAS", sellos: ["100325173", " 100325174 ", ""], pesoLleno: 47780, observaciones: "CRUDO ECOPETROL" }, cfg.actual.guia.proximoNumero);
  console.log("Cerrado:", c.estado, "guía", c.guiaNumero, "sellos", c.sellos);
  console.log("Vehículo autocompletar:", db.vehiculo("SSZ663"));
  const db2 = await BaseDatos.abrir(path.join(dir, "cargadero.db"));
  console.log("Persistencia OK:", db2.despachos({}).length, "despachos,", db2.mediciones({}).length, "mediciones");
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
