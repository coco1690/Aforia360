import { useEffect, useState } from "react";
import type { Config } from "@shared/types";
import { Campo, Selector } from "@/components/ui";
import { intentar, useApp } from "@/store";
import { useRecordado } from "@/recordar";

type Datos = Pick<Config, "guia" | "impresion" | "bswModo">;
const tomar = (c: Config): Datos => ({ guia: { ...c.guia }, impresion: { ...c.impresion }, bswModo: c.bswModo });

/** Pantalla del operador: datos por defecto de la guía única y opciones de impresión. */
export function GuiaImpresion() {
  const { config, setConfig } = useApp();
  const [d, setD] = useRecordado<Datos | null>("guia.d", config ? tomar(config) : null);
  const [impresoras, setImpresoras] = useState<{ nombre: string; predeterminada: boolean }[]>([]);

  useEffect(() => { if (config && !d) setD(tomar(config)); }, [config, d]);
  useEffect(() => { void window.api.imprimir.impresoras().then(setImpresoras); }, []);
  if (!d || !config) return null;

  const original = tomar(config);
  const sucio = JSON.stringify(d) !== JSON.stringify(original);
  const g = (v: Partial<Config["guia"]>) => setD({ ...d, guia: { ...d.guia, ...v } });
  const im = (v: Partial<Config["impresion"]>) => setD({ ...d, impresion: { ...d.impresion, ...v } });
  const n = (s: string, def = 0) => (s !== "" && Number.isFinite(Number(s.replace(",", "."))) ? Number(s.replace(",", ".")) : def);

  const guardar = async () => {
    const r = await intentar(() => window.api.config.guardarOperacion(d), "Datos guardados");
    if (r) { setConfig(r); setD(tomar(r)); }
  };
  const hoy = new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  const horas = d.guia.vigenciaHoras;

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>Guía e impresión</h1>
          <div className="sub">Datos que se llenan solos en cada despacho nuevo y salen en la guía única, y cómo se imprimen los documentos.</div>
        </div>
        {sucio && <button className="btn" onClick={() => setD(original)}>Descartar</button>}
        <button className="btn pri" disabled={!sucio} onClick={guardar}>{sucio ? "Guardar datos" : "Guardado"}</button>
      </header>

      <div className="columnas">
        <div className="principal dos">
          <section className="panel">
            <h2>Numeración</h2>
            <div className="nota">El número de guía es consecutivo y lo asigna el programa al cerrar cada despacho.</div>
            <div className="rejilla">
              <label className="campo"><span>Próximo N.º de guía</span><input className="mono" readOnly value={config.guia.proximoNumero} />
                <small className="suave" style={{ fontSize: 11 }}>Solo el administrador lo puede cambiar</small></label>
              <label className="campo"><span>Última guía emitida</span><input className="mono" readOnly value={config.guia.proximoNumero > 1 ? config.guia.proximoNumero - 1 : "—"} /></label>
              <Campo label="Horas de vigencia" value={d.guia.vigenciaHoras} onChange={(e) => g({ vigenciaHoras: n(e.target.value, 1) })} />
            </div>
          </section>
          <section className="panel">
            <h2>Origen</h2>
            <div className="rejilla">
              <Campo label="Planta o campo productor" value={d.guia.planta} onChange={(e) => g({ planta: e.target.value })} />
              <Campo label="Lugar de origen" value={d.guia.origen} onChange={(e) => g({ origen: e.target.value })} />
            </div>
          </section>
          <section className="panel">
            <h2>Destino por defecto</h2>
            <div className="rejilla">
              <Campo label="Despachado a" value={d.guia.despachadoA} onChange={(e) => g({ despachadoA: e.target.value })} />
              <Campo label="Código" value={d.guia.codigo} onChange={(e) => g({ codigo: e.target.value })} />
              <Campo label="Dirección" value={d.guia.direccion} onChange={(e) => g({ direccion: e.target.value })} />
              <Campo label="Ciudad" value={d.guia.ciudad} onChange={(e) => g({ ciudad: e.target.value })} />
              <Campo label="Lugar de destino" value={d.guia.destino} onChange={(e) => g({ destino: e.target.value })} />
            </div>
          </section>
          <section className="panel">
            <h2>Producto y laboratorio</h2>
            <div className="rejilla">
              <Campo label="Producto" value={d.guia.producto} onChange={(e) => g({ producto: e.target.value })} />
              <Campo label="Observaciones" value={d.guia.observaciones} onChange={(e) => g({ observaciones: e.target.value })} />
              <Campo label="Certificador" value={d.guia.certificador} onChange={(e) => g({ certificador: e.target.value })} />
            </div>
          </section>
        </div>

        <aside className="lado">
          <section className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h2>Tiquetes e impresión</h2>
            <Selector label="BSW" value={d.bswModo} onChange={(v) => setD({ ...d, bswModo: v as Config["bswModo"] })}
              opciones={[{ v: "dl8000", t: "Del DL8000, editable en el cierre" }, { v: "laboratorio", t: "Lo digita el laboratorio" }]} />
            <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>Imprimir el tiquete de medición al terminar cada cargue
              <input type="checkbox" style={{ width: 20, height: 20, accentColor: "var(--verde)", flex: "none" }} checked={d.impresion.autoMedicion} onChange={(e) => im({ autoMedicion: e.target.checked })} />
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>Guardar copia en PDF de todo lo impreso
              <input type="checkbox" style={{ width: 20, height: 20, accentColor: "var(--verde)", flex: "none" }} checked={d.impresion.guardarPdf} onChange={(e) => im({ guardarPdf: e.target.checked })} />
            </label>
            <label className="campo"><span>Impresora</span>
              <select value={d.impresion.impresora} onChange={(e) => im({ impresora: e.target.value })}>
                <option value="">Predeterminada de Windows</option>
                {impresoras.map((p) => <option key={p.nombre} value={p.nombre}>{p.nombre}{p.predeterminada ? " (predeterminada)" : ""}</option>)}
              </select>
            </label>
            <div className="rejilla" style={{ marginTop: 0, gridTemplateColumns: "repeat(3, 1fr)" }}>
              <Campo label="Copias guía" value={d.impresion.copiasGuia} onChange={(e) => im({ copiasGuia: n(e.target.value, 1) })} />
              <Campo label="Tiq. despacho" value={d.impresion.copiasDespacho} onChange={(e) => im({ copiasDespacho: n(e.target.value, 1) })} />
              <Campo label="Tiq. medición" value={d.impresion.copiasMedicion} onChange={(e) => im({ copiasMedicion: n(e.target.value, 1) })} />
            </div>
            <Campo label="Carpeta de PDF (vacío = Documentos\Aforia 360)" className="mono" value={d.impresion.carpetaPdf} onChange={(e) => im({ carpetaPdf: e.target.value })} />
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => intentar(() => window.api.imprimir.prueba(d.impresion.impresora), "Página de prueba enviada")}>Imprimir página de prueba</button>
              <button className="btn" onClick={() => intentar(() => window.api.imprimir.abrirCarpeta())}>Abrir PDF</button>
            </div>
          </section>
          <div className="panel lista-check">
            <h2>Así sale en la guía</h2>
            <div><span className="suave">Lugar y fecha:</span> {d.guia.origen || "—"} · {hoy}</div>
            <div><span className="suave">Planta:</span> {d.guia.planta || "—"}</div>
            <div><span className="suave">Despachado a:</span> {d.guia.despachadoA || "—"}{d.guia.codigo ? ` · código ${d.guia.codigo}` : ""}</div>
            <div><span className="suave">Destino:</span> {d.guia.destino || "—"}</div>
            <div><span className="suave">Producto:</span> {d.guia.producto || "—"}</div>
            <div><span className="suave">Vigencia:</span> {horas} {horas === 1 ? "hora" : "horas"}</div>
            <div className="suave" style={{ fontSize: 11.5, marginTop: 4 }}>Los cambios aplican a los despachos nuevos; las guías ya emitidas no cambian.</div>
          </div>
        </aside>
      </div>
    </>
  );
}
