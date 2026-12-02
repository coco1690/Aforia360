import { useEffect, useState, type ReactNode } from "react";
import type { DatosDocumento, Despacho, Medicion } from "@shared/types";
import logo from "@/assets/ecopetrol-logo.png";
import { ent, fecha, fechaLarga, neto, num } from "@/fmt";

const C = ({ et, children, span = 1 }: { et: string; children: ReactNode; span?: number }) => (
  <td colSpan={span}><div className="et">{et}</div><div className="va">{children || "—"}</div></td>
);

function Cabecera({ titulo, sub, numero, copia }: { titulo: string; sub: string; numero?: string; copia: boolean }) {
  return (
    <div className="doc-cab">
      <img src={logo} alt="Ecopetrol" />
      {copia && <span className="copia">COPIA</span>}
      {numero ? (
        <>
          <div style={{ fontSize: 17, fontWeight: 700, textAlign: "center", flex: 1 }}>{titulo}<div style={{ fontSize: 11, fontWeight: 400, color: "#4d5650" }}>{sub}</div></div>
          <div className="doc-num"><small>Guía N.º</small><b>{numero}</b></div>
        </>
      ) : (
        <div className="doc-titulo">{titulo}<small>{sub}</small></div>
      )}
    </div>
  );
}

function TiqueteMedicion({ m, copia }: { m: Medicion; copia: boolean }) {
  return (
    <div className="hoja">
      <Cabecera titulo={`Tiquete de medición N.º ${m.tiquete ?? "—"}`} sub={`Cargadero de crudo CPF1 · ${copia ? "Copia" : "Original"}`} copia={copia} />
      <table className="celdas"><tbody>
        <tr><C et="Computador (FC_TAG)">{m.fcTag}</C><C et="Brazo">{m.brazo} · {m.ip}</C><C et="Producto">{m.producto}</C></tr>
        <tr><C et="Nro. autorización">{ent(m.autorizacion)}</C><C et="Hora inicial">{fecha(m.horaInicial)}</C><C et="Hora final">{fecha(m.horaFinal)}</C></tr>
      </tbody></table>
      <div>
        <div className="seccion">Volúmenes en galones</div>
        <table className="datos">
          <thead><tr><th>Volumen</th><th>Totalizador inicial</th><th>Totalizador final</th><th>Despachado</th></tr></thead>
          <tbody>
            <tr><td>Indicado</td><td>{num(m.indInc)}</td><td>{num(m.indFin)}</td><td className="fuerte">{num(m.volIndic)}</td></tr>
            <tr><td>Bruto</td><td>{num(m.brutoInc)}</td><td>{num(m.brutoFin)}</td><td className="fuerte">{num(m.volBruto)}</td></tr>
            <tr><td>Estándar a 60 °F</td><td>{num(m.stdInc)}</td><td>{num(m.stdFin)}</td><td className="fuerte">{num(m.volStd)}</td></tr>
          </tbody>
        </table>
      </div>
      <div>
        <div className="seccion">Promedios ponderados por volumen</div>
        <table className="pares"><tbody>
          <tr><td className="l">K-Factor (P/G)</td><td className="v">{num(m.kFactor, 1)}</td><td className="l">Meter factor</td><td className="v">{num(m.mFactor, 4)}</td><td className="l">CCF</td><td className="v">{num(m.ccf, 7)}</td></tr>
          <tr><td className="l">Temperatura (°F)</td><td className="v">{num(m.mTem, 4)}</td><td className="l">CTL</td><td className="v">{num(m.ctl, 7)}</td><td className="l">API a 60 °F</td><td className="v">{num(m.api60, 1)}</td></tr>
          <tr><td className="l">Presión (psig)</td><td className="v">{num(m.mPres, 5)}</td><td className="l">CPL</td><td className="v">{num(m.cpl, 6)}</td><td className="l">BSW (%)</td><td className="v">{num(m.bsw, 3)}</td></tr>
        </tbody></table>
      </div>
      <div className="franja-neto">
        <div><div className="et">Volumen neto despachado</div><div style={{ fontSize: 10, opacity: 0.85 }}>Estándar × (1 − BSW/100)</div></div>
        <div style={{ display: "flex", gap: 28 }}>
          <div><b>{num(m.volNeto, 3)}</b> <span>Gls</span></div>
          <div><b>{num(m.volNeto != null ? m.volNeto / 42 : null)}</b> <span>Bbl</span></div>
        </div>
      </div>
      <div className="firmas"><div><b>Operador</b><small>Nombre y firma</small></div><div><b>Supervisor</b><small>Nombre y firma</small></div><div><b>Transportador</b><small>Nombre y firma</small></div></div>
      <div className="doc-pie"><span>Fuente: DL8000 {m.ip} · Modbus TCP · Batch {ent(m.batch)}</span><span>Capturado {fecha(m.capturado)}</span></div>
    </div>
  );
}

function TiqueteDespacho({ d, m, copia }: { d: Despacho; m: Medicion | null; copia: boolean }) {
  const n = neto(m?.volStd, d.bsw);
  const pesoNeto = d.pesoLleno != null && d.pesoVacio != null ? d.pesoLleno - d.pesoVacio : null;
  return (
    <div className="hoja">
      <Cabecera titulo={`Tiquete de despacho${d.guiaNumero ? ` · Guía ${d.guiaNumero}` : ""}`} sub={`CPF1 · Cargadero · ${copia ? "Copia" : "Original"}`} copia={copia} />
      <table className="celdas"><tbody>
        <tr><C et="Fecha">{fecha(d.fechaSalida ?? d.creado, false)}</C><C et="Hora">{(d.fechaSalida ?? d.creado).slice(11, 16)}</C><C et="Brazo">{d.brazo}</C><C et="Tanque">{d.tanque}</C></tr>
        <tr><C et="Despachado por" span={2}>{d.operador}</C><C et="Recibido por (empresa)" span={2}>{d.empresa}</C></tr>
        <tr><C et="Vehículo placa">{d.placaCabezote}</C><C et="Remolque">{d.placaTanque}</C><C et="Conductor" span={2}>{d.conductor} · C.C. {d.cedula}</C></tr>
        <tr><C et="Con destino a (cliente final)" span={2}>{d.despachadoA}</C><C et="Dirección" span={2}>{d.direccion} · {d.ciudad}</C></tr>
      </tbody></table>
      <div>
        <div className="seccion">Especificaciones</div>
        <table className="pares"><tbody>
          <tr><td className="l">Producto</td><td className="v">{d.producto}</td><td className="l">CTL</td><td className="v">{num(m?.ctl, 5)}</td><td className="l">Volumen indicado</td><td className="v">{num(m?.volIndic != null ? m.volIndic / 42 : null)} Bbl</td></tr>
          <tr><td className="l">API a 60 °F</td><td className="v">{num(d.api60, 1)}</td><td className="l">CPL</td><td className="v">{num(m?.cpl, 5)}</td><td className="l">GSV</td><td className="v">{num(m?.volStd != null ? m.volStd / 42 : null)} Bbl</td></tr>
          <tr><td className="l">API observado</td><td className="v">{num(d.apiObs, 1)}</td><td className="l">CCF</td><td className="v">{num(m?.ccf, 5)}</td><td className="l">CSW</td><td className="v">{num(d.bsw != null ? 1 - d.bsw / 100 : null, 5)}</td></tr>
          <tr><td className="l">Temp. observada</td><td className="v">{num(d.tempObs, 1)} °F</td><td className="l">Meter factor</td><td className="v">{num(m?.mFactor, 5)}</td><td className="l">Peso vacío</td><td className="v">{num(d.pesoVacio, 0)} kg</td></tr>
          <tr><td className="l">% S&amp;W</td><td className="v">{num(d.bsw, 3)}</td><td className="l">Temp. promedio</td><td className="v">{num(m?.mTem, 1)} °F</td><td className="l">Peso lleno</td><td className="v">{num(d.pesoLleno, 0)} kg</td></tr>
          <tr><td className="l">Sal (PTB)</td><td className="v">{num(d.sal, 2)}</td><td className="l">Presión promedio</td><td className="v">{num(m?.mPres, 1)} psig</td><td className="l">Peso neto</td><td className="v">{num(pesoNeto, 0)} kg</td></tr>
        </tbody></table>
      </div>
      <div className="franja-neto">
        <div><div className="et">Barriles netos</div><div style={{ fontSize: 10, opacity: 0.85 }}>Tiquete de medición {m?.tiquete ?? "—"}</div></div>
        <div><b>{num(n != null ? n / 42 : null)}</b> <span>Bbl</span></div>
      </div>
      <table className="celdas"><tbody><tr><C et="Certificador">{d.certificador}</C></tr></tbody></table>
      <div>
        <div className="seccion">Sellos de seguridad</div>
        <div className="sellos">{d.sellos.length ? d.sellos.map((s) => <div key={s}>{s}</div>) : <div>—</div>}</div>
      </div>
      <div className="firmas"><div><b>Despachado por</b><small>{d.operador}</small></div><div><b>Conductor</b><small>{d.conductor}</small></div><div><b>Certificador</b><small>{d.certificador}</small></div></div>
      <div className="doc-pie"><span>Despacho {d.id} · {d.brazo}</span><span>Generado {fecha(d.fechaSalida ?? d.creado)}</span></div>
    </div>
  );
}

function Guia({ d, m, copia, cfg }: { d: Despacho; m: Medicion | null; copia: boolean; cfg: DatosDocumento["config"] }) {
  const n = neto(m?.volStd, d.bsw);
  const salida = d.fechaSalida ?? d.creado;
  const bbl = (g: number | null | undefined) => num(g != null ? g / 42 : null);
  return (
    <div className="hoja horizontal">
      <Cabecera titulo="Guía única para transportar petróleo crudo" sub={copia ? "Copia" : "Original"} numero={String(d.guiaNumero ?? "—")} copia={copia} />
      <table className="celdas"><tbody>
        <tr><C et="Lugar y fecha de expedición" span={2}>{cfg.guia.origen} · {fechaLarga(salida)}</C><C et="Planta o campo productor" span={2}>{cfg.guia.planta}</C><C et="Factura o remisión N.º" span={2}>{d.factura}</C></tr>
        <tr><C et="Despachado a" span={4}>{d.despachadoA}</C><C et="Código" span={2}>{d.codigo}</C></tr>
        <tr><C et="Dirección" span={4}>{d.direccion}</C><C et="Ciudad" span={2}>{d.ciudad}</C></tr>
        <tr><C et="Nombre del conductor" span={4}>{d.conductor}</C><C et="Cédula" span={2}>{d.cedula}</C></tr>
        <tr><C et="Empresa transportadora" span={2}>{d.empresa}</C><C et="Placas del cabezote" span={2}>{d.placaCabezote}</C><C et="Placas del tanque" span={2}>{d.placaTanque}</C></tr>
        <tr><C et="Lugar de origen" span={2}>{cfg.guia.origen}</C><C et="Fecha y hora de salida" span={2}>{fecha(salida)}</C><C et="Horas de vigencia" span={2}>{d.vigenciaHoras} {d.vigenciaHoras === 1 ? "hora" : "horas"}</C></tr>
        <tr><C et="Lugar de destino" span={6}>{d.destino}</C></tr>
      </tbody></table>
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ flex: 2, border: "1px solid #c9cfca", padding: "7px 10px" }}>
          <div className="et">Descripción del producto</div>
          <div className="va" style={{ marginTop: 3 }}>{d.producto} · Temperatura {num(d.tempObs ?? m?.mTem, 1)} °F</div>
          <div style={{ marginTop: 4, fontVariantNumeric: "tabular-nums" }}>Sellos: {d.sellos.join(" · ") || "—"}</div>
        </div>
        <table className="datos" style={{ flex: 1 }}>
          <thead><tr><th colSpan={2} style={{ textAlign: "left" }}>Volumen en barriles</th></tr></thead>
          <tbody>
            <tr><td>Bruto GV</td><td className="fuerte">{bbl(m?.volBruto)}</td></tr>
            <tr><td>Bruto GSV</td><td className="fuerte">{bbl(m?.volStd)}</td></tr>
            <tr><td><b>Neto NSV</b></td><td className="fuerte" style={{ color: "var(--eco)" }}>{bbl(n)}</td></tr>
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ flex: 2, border: "1px solid #c9cfca", padding: "7px 10px" }}><div className="et">Observaciones</div><div className="va">{d.observaciones || "—"}</div></div>
        <table className="datos" style={{ flex: 1, textAlign: "center" }}>
          <thead><tr><th colSpan={3} style={{ textAlign: "left" }}>Análisis de laboratorio</th></tr></thead>
          <tbody><tr>
            <td style={{ textAlign: "center" }}><div className="et">API</div><b>{num(d.api60, 1)}</b></td>
            <td style={{ textAlign: "center" }}><div className="et">BSW %</div><b>{num(d.bsw, 3)}</b></td>
            <td style={{ textAlign: "center" }}><div className="et">Sal PTB</div><b>{num(d.sal, 2)}</b></td>
          </tr></tbody>
        </table>
      </div>
      <div className="firmas" style={{ marginTop: 30 }}>
        <div><b>Despachado por</b><small>{d.operador}</small></div>
        <div><b>Conductor</b><small>Nombre, firma y cédula</small></div>
        <div><b>Certificador</b><small>{d.certificador || "—"}</small></div>
      </div>
      <div className="doc-pie"><span>Tiquete de medición {m?.tiquete ?? "—"} · {d.brazo} · {m?.fcTag ?? ""} · Tanque {d.tanque || "—"}</span><span>{copia ? "Copia" : "Original"} · Generado {fecha(salida)}</span></div>
    </div>
  );
}

export function Documento() {
  const [datos, setDatos] = useState<DatosDocumento | null>(null);
  useEffect(() => {
    document.body.classList.add("imprimiendo");
    void window.api.imprimir.datos().then(setDatos);
  }, []);
  useEffect(() => {
    if (!datos) return;
    const st = document.createElement("style");
    st.textContent = `@page { size: letter ${datos.tipo === "guia" ? "landscape" : "portrait"}; margin: 0 }`;
    document.head.appendChild(st);
    // espera a que carguen fuentes e imagen antes de avisar que está listo
    const img = document.querySelector("img");
    const listo = () => void document.fonts.ready.then(() => requestAnimationFrame(() => window.api.imprimir.listo()));
    if (img && !img.complete) img.onload = img.onerror = listo; else listo();
  }, [datos]);
  if (!datos) return null;
  const copia = datos.vecesImpreso > 0;
  if (datos.tipo === "medicion" && datos.medicion) return <TiqueteMedicion m={datos.medicion} copia={copia} />;
  if (datos.tipo === "despacho" && datos.despacho) return <TiqueteDespacho d={datos.despacho} m={datos.medicion} copia={copia} />;
  if (datos.tipo === "guia" && datos.despacho) return <Guia d={datos.despacho} m={datos.medicion} copia={copia} cfg={datos.config} />;
  return <div>Documento sin datos</div>;
}
