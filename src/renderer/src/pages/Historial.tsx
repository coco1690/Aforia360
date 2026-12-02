import type { FiltrosHistorial } from "@shared/types";
import { Pildora } from "@/components/ui";
import { Paginador, usePagina } from "@/components/Paginador";
import { fecha, haceDias, hoy, num } from "@/fmt";
import { intentar, useApp } from "@/store";
import { useRecordado } from "@/recordar";

const vacio = (): FiltrosHistorial => ({ brazo: "", desde: haceDias(30), hasta: hoy(), texto: "", estado: "" });

export function Historial() {
  const { estados, ir, version, config } = useApp();
  const [tab, setTab] = useRecordado<"despachos" | "mediciones">("hist.tab", "despachos");
  const [f, setF] = useRecordado<FiltrosHistorial>("hist.f", vacio);
  const [aplicado, setAplicado] = useRecordado<FiltrosHistorial>("hist.aplicado", f); // los filtros se aplican al pulsar Buscar
  const [pgD, setPgD] = useRecordado("hist.pgD", 1); const [pgM, setPgM] = useRecordado("hist.pgM", 1);
  const [tam, setTam] = useRecordado("hist.tam", 25);

  const k = JSON.stringify(aplicado);
  // Solo se piden las filas de la página visible; el conteo de la otra pestaña viene en la misma consulta liviana.
  const ds = usePagina(`hist-d-${k}-${pgD}-${tam}`, () => window.api.despachos.pagina(aplicado, pgD, tam), [version]);
  const ms = usePagina(`hist-m-${k}-${pgM}-${tam}`, () => window.api.mediciones.pagina({ ...aplicado, estado: "" }, pgM, tam), [version]);

  const buscar = () => { setAplicado({ ...f }); setPgD(1); setPgM(1); };
  const brazos = config?.brazos.map((b) => b.nombre) ?? estados.map((e) => e.brazo);
  const filasD = ds.datos?.filas ?? [];
  const filasM = ms.datos?.filas ?? [];

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>Historial</h1>
          <div className="sub">Todo queda guardado en este PC</div>
        </div>
        <button className="btn" onClick={() => intentar(async () => { const r = await window.api.exportarCsv(aplicado); if (r) useApp.getState().avisar(`Exportado: ${r}`); })}>Exportar CSV</button>
        <button className="btn" onClick={() => window.api.imprimir.abrirCarpeta()}>Carpeta de PDF</button>
      </header>

      <form className="panel filtros" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <label className="campo"><span>Brazo</span>
          <select value={f.brazo} onChange={(e) => setF({ ...f, brazo: e.target.value })}>
            <option value="">Todos</option>{brazos.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        <label className="campo"><span>Desde</span><input type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></label>
        <label className="campo"><span>Hasta</span><input type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></label>
        <label className="campo"><span>Buscar (placa, guía, tiquete, conductor)</span><input value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} style={{ minWidth: 240 }} /></label>
        <button className="btn pri" type="submit">Buscar</button>
      </form>

      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", flex: "none" }}>
        <div className="tabs">
          <button className={tab === "despachos" ? "on" : ""} onClick={() => setTab("despachos")}>Despachos y guías ({num(ds.datos?.total ?? 0, 0)})</button>
          <button className={tab === "mediciones" ? "on" : ""} onClick={() => setTab("mediciones")}>Tiquetes de medición ({num(ms.datos?.total ?? 0, 0)})</button>
        </div>
        {tab === "despachos" && ds.datos && <span className="suave">{num(ds.datos.guias, 0)} {ds.datos.guias === 1 ? "guía" : "guías"} · {num(ds.datos.netoBbl)} Bbl netos (todo el período)</span>}
      </div>

      {tab === "despachos" ? (
        <>
          <div className="tabla-caja">
            <table className="tabla">
              <thead><tr><th>Guía</th><th>Estado</th><th>Brazo</th><th>Placa</th><th>Conductor</th><th>Empresa</th><th>Salida</th><th className="der">Neto Bbl</th><th /></tr></thead>
              <tbody>
                {ds.datos && filasD.length === 0 && <tr><td colSpan={9} className="vacio">Sin resultados</td></tr>}
                {filasD.map((d) => (
                  <tr key={d.id} className="clic" onClick={() => ir({ v: "cierre", id: d.id })}>
                    <td className="mono"><b>{d.guiaNumero ?? "—"}</b></td><td><Pildora estado={d.estado} /></td><td>{d.brazo}</td>
                    <td className="mono">{d.placaCabezote}</td><td className="envuelve">{d.conductor}</td><td className="envuelve">{d.empresa}</td><td>{fecha(d.fechaSalida)}</td>
                    <td className="der">{num(d.netoBbl)}</td>
                    <td onClick={(e) => e.stopPropagation()}><div className="acciones">
                      {d.guiaNumero && <button className="btn chico" onClick={() => intentar(() => window.api.imprimir.documento("guia", d.id), "Guía enviada a la impresora")}>Guía</button>}
                      {d.estado === "cerrado" && <button className="btn chico" onClick={() => intentar(() => window.api.imprimir.documento("despacho", d.id), "Tiquete enviado a la impresora")}>Tiquete</button>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginador pagina={pgD} tam={tam} total={ds.datos?.total ?? 0} nombre="despachos" tamanos={[25, 50, 100]} extremos
            onPagina={setPgD} onTam={(t) => { setTam(t); setPgD(1); setPgM(1); }} />
        </>
      ) : (
        <>
          <div className="tabla-caja">
            <table className="tabla">
              <thead><tr><th>Tiquete</th><th>Brazo</th><th>Hora inicial</th><th>Hora final</th><th className="der">Bruto Gls</th><th className="der">Estándar Gls</th><th className="der">Neto Gls</th><th>Despacho</th><th /></tr></thead>
              <tbody>
                {ms.datos && filasM.length === 0 && <tr><td colSpan={9} className="vacio">Sin resultados</td></tr>}
                {filasM.map((m) => (
                  <tr key={m.id}>
                    <td className="mono"><b>{m.tiquete}</b></td><td>{m.brazo}</td><td>{fecha(m.horaInicial)}</td><td>{fecha(m.horaFinal)}</td>
                    <td className="der">{num(m.volBruto)}</td><td className="der">{num(m.volStd)}</td><td className="der">{num(m.volNeto, 3)}</td>
                    <td>{m.despachoId ? <button className="btn chico" onClick={() => ir({ v: "cierre", id: m.despachoId! })}>Ver</button> : <span className="pildora ambar">Sin despacho</span>}</td>
                    <td><div className="acciones">
                      <button className="btn chico" onClick={() => intentar(() => window.api.imprimir.documento("medicion", m.id), "Tiquete enviado a la impresora")}>Imprimir</button>
                      <button className="btn chico" onClick={() => intentar(() => window.api.imprimir.documento("medicion", m.id, { soloPdf: true }), "PDF guardado")}>PDF</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginador pagina={pgM} tam={tam} total={ms.datos?.total ?? 0} nombre="tiquetes" tamanos={[25, 50, 100]} extremos
            onPagina={setPgM} onTam={(t) => { setTam(t); setPgD(1); setPgM(1); }} />
        </>
      )}
    </>
  );
}
