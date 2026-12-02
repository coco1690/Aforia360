import { useEffect, useMemo, useState } from "react";
import type { DatosCierre, Despacho, Medicion } from "@shared/types";
import { Campo, Panel, Pasos, Pildora } from "@/components/ui";
import { fecha, leerNum, neto, num } from "@/fmt";
import { intentar, useApp } from "@/store";
import { olvidar, useRecordado } from "@/recordar";

const s = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","));

export function Cierre({ id }: { id: number }) {
  const { config, ir, version } = useApp();
  const [d, setD] = useRecordado<Despacho | null>(`cierre.${id}.d`, null);
  const [m, setM] = useRecordado<Medicion | null>(`cierre.${id}.m`, null);
  const [libres, setLibres] = useState<Medicion[]>([]);
  // Lo digitado (laboratorio, sellos, peso) se recuerda por despacho al cambiar de pantalla
  const [f, setF] = useRecordado(`cierre.${id}.f`, { api60: "", apiObs: "", bsw: "", sal: "", tempObs: "", certificador: "", pesoLleno: "", observaciones: "" });
  const [sellos, setSellos] = useRecordado<string[]>(`cierre.${id}.sellos`, Array(6).fill(""));
  const [intento, setIntento] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [cargado, setCargado] = useRecordado(`cierre.${id}.cargado`, 0);

  useEffect(() => {
    void window.api.despachos.obtener(id).then((r) => {
      if (!r) return;
      setD(r.despacho);
      setM(r.medicion);
      if (r.despacho.estado === "abierto") void window.api.mediciones.sinAsignar(r.despacho.brazo).then(setLibres);
      // Llena el formulario una sola vez por medición (no pisa lo que el operador ya escribió)
      if (r.medicion && cargado !== r.medicion.id) {
        const des = r.despacho, med = r.medicion;
        setF({
          api60: s(des.api60 ?? (med.api60 != null ? Math.round(med.api60 * 10) / 10 : null)),
          apiObs: s(des.apiObs),
          bsw: s(des.bsw ?? (config?.bswModo === "dl8000" && med.bsw != null ? Math.round(med.bsw * 1000) / 1000 : null)),
          sal: s(des.sal),
          tempObs: s(des.tempObs ?? (med.mTem != null ? Math.round(med.mTem * 10) / 10 : null)),
          certificador: des.certificador || config?.guia.certificador || "",
          pesoLleno: s(des.pesoLleno),
          observaciones: des.observaciones || config?.guia.observaciones || "",
        });
        if (des.sellos.length) setSellos([...des.sellos, ...Array(Math.max(0, 6 - des.sellos.length)).fill("")]);
        setCargado(med.id);
      }
    });
  }, [id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const bsw = leerNum(f.bsw);
  const netoGls = neto(m?.volStd, bsw);
  const pesoNeto = d?.pesoVacio != null && leerNum(f.pesoLleno) != null ? leerNum(f.pesoLleno)! - d.pesoVacio : null;
  const sellosOk = sellos.filter((x) => x.trim()).length;
  const checks = useMemo(() => [
    { ok: !!m, t: "Medición recibida del DL8000" },
    { ok: bsw != null && leerNum(f.api60) != null, t: "API y BSW" },
    { ok: sellosOk > 0, t: `${sellosOk} sello${sellosOk === 1 ? "" : "s"} registrado${sellosOk === 1 ? "" : "s"}` },
    { ok: leerNum(f.pesoLleno) != null, t: "Peso lleno" },
  ], [m, bsw, f.api60, sellosOk, f.pesoLleno]);

  if (!d) return <div className="vacio">Cargando…</div>;
  const soloLectura = d.estado === "cerrado" || d.estado === "anulado";
  const falta = (v: string) => intento && !v.trim();

  const cerrar = async () => {
    setIntento(true);
    if (!checks.every((c) => c.ok)) return useApp.getState().avisar("Complete los datos marcados antes de cerrar", true);
    const datos: DatosCierre = {
      api60: leerNum(f.api60), apiObs: leerNum(f.apiObs), bsw, sal: leerNum(f.sal), tempObs: leerNum(f.tempObs),
      certificador: f.certificador.toUpperCase(), sellos, pesoLleno: leerNum(f.pesoLleno), observaciones: f.observaciones.toUpperCase(),
    };
    setTrabajando(true);
    const c = await intentar(() => window.api.despachos.cerrar(d.id, datos));
    if (c) {
      olvidar(`cierre.${id}.`);
      useApp.getState().avisar(`Guía ${c.guiaNumero} generada. Imprimiendo…`);
      await intentar(() => window.api.imprimir.documento("guia", c.id));
      await intentar(() => window.api.imprimir.documento("despacho", c.id));
      if (c.medicionId) await intentar(() => window.api.imprimir.documento("medicion", c.medicionId!));
      useApp.getState().avisar(`Guía ${c.guiaNumero} impresa`);
    }
    setTrabajando(false);
  };

  const imp = (t: "guia" | "despacho" | "medicion", soloPdf = false) =>
    intentar(() => window.api.imprimir.documento(t, t === "medicion" ? d.medicionId! : d.id, { soloPdf }), soloPdf ? "PDF guardado" : "Enviado a la impresora");

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>{soloLectura ? `Despacho ${d.guiaNumero ? `· Guía ${d.guiaNumero}` : ""}` : `Cierre del despacho · ${d.brazo}`}</h1>
          <div className="sub">{d.placaCabezote} / {d.placaTanque} · {d.empresa} · {d.conductor} · registrado {fecha(d.creado)}</div>
        </div>
        <Pildora estado={d.estado} />
        <button className="btn" onClick={() => ir({ v: "despachos" })}>Volver</button>
        {d.estado === "medido" && <button className="btn pri" disabled={trabajando} onClick={cerrar}>{trabajando ? "Imprimiendo…" : "Cerrar e imprimir guía"}</button>}
      </header>
      <Pasos actual={d.estado === "abierto" ? 2 : d.estado === "medido" ? 3 : 5} />

      {d.estado === "abierto" && (
        <section className="panel">
          <h2>Esperando el cargue en {d.brazo}</h2>
          <div className="nota">Cuando el DL8000 cierre la transacción, la medición aparece aquí sola. Si el cargue ya terminó y no llegó, asócielo a mano:</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {libres.map((x) => (
              <button key={x.id} className="btn chico" onClick={() => intentar(() => window.api.despachos.asociarMedicion(d.id, x.id), "Medición asociada")}>
                Tiquete {x.tiquete} · {fecha(x.horaFinal ?? x.capturado)} · {num(x.volBruto)} Gls
              </button>
            ))}
            <button className="btn chico" onClick={() => intentar(() => window.api.mediciones.capturarAhora(d.brazo), "Lectura guardada")}>Leer {d.brazo} ahora</button>
          </div>
        </section>
      )}

      {m && (
        <div className="columnas">
          <div className="principal dos">
            <Panel titulo="Medición del DL8000" nota="Leída por Modbus al cerrar la transacción. No se edita.">
              <Campo label="Tiquete de medición" readOnly value={m.tiquete ?? ""} className="mono" />
              <Campo label="Vol. bruto GV (Bbl)" readOnly value={num(m.volBruto != null ? m.volBruto / 42 : null)} />
              <Campo label="Vol. bruto GSV (Bbl)" readOnly value={num(m.volStd != null ? m.volStd / 42 : null)} />
              <Campo label="Temp. promedio (°F)" readOnly value={num(m.mTem, 1)} />
              <Campo label="Presión promedio (psig)" readOnly value={num(m.mPres, 1)} />
              <Campo label="Meter factor" readOnly value={num(m.mFactor, 4)} />
              <Campo label="CTL" readOnly value={num(m.ctl, 7)} />
              <Campo label="CPL" readOnly value={num(m.cpl, 6)} />
              <Campo label="CCF" readOnly value={num(m.ccf, 7)} />
            </Panel>
            <Panel titulo="Laboratorio">
              <Campo label="API a 60 °F" requerido error={falta(f.api60)} readOnly={soloLectura} inputMode="decimal" value={f.api60} onChange={set("api60")} />
              <Campo label="API observado" readOnly={soloLectura} inputMode="decimal" value={f.apiObs} onChange={set("apiObs")} />
              <Campo label={config?.bswModo === "dl8000" ? "BSW (%) · del DL8000, se puede corregir" : "BSW (%) · laboratorio"} requerido error={falta(f.bsw)} readOnly={soloLectura} inputMode="decimal" value={f.bsw} onChange={set("bsw")} />
              <Campo label="Sal (PTB)" readOnly={soloLectura} inputMode="decimal" value={f.sal} onChange={set("sal")} />
              <Campo label="Temperatura observada (°F)" readOnly={soloLectura} inputMode="decimal" value={f.tempObs} onChange={set("tempObs")} />
              <Campo label="Certificador" readOnly={soloLectura} value={f.certificador} onChange={set("certificador")} />
            </Panel>
            <Panel titulo="Sellos de seguridad" nota="Se imprimen en la guía y en el tiquete de despacho">
              {sellos.map((x, i) => (
                <Campo key={i} label={`Sello ${i + 1}`} className="mono" readOnly={soloLectura} inputMode="numeric" value={x}
                  error={intento && i === 0 && sellosOk === 0}
                  onChange={(e) => setSellos((ss) => ss.map((y, j) => (j === i ? e.target.value : y)))} />
              ))}
              {!soloLectura && sellos.length < 12 && (
                <button className="btn" style={{ alignSelf: "end" }} onClick={() => setSellos((ss) => [...ss, ""])}>+ Agregar sello</button>
              )}
            </Panel>
            <Panel titulo="Pesos y observaciones" cols={4}>
              <Campo label="Peso vacío (kg)" readOnly value={num(d.pesoVacio, 0)} />
              <Campo label="Peso lleno (kg)" requerido error={falta(f.pesoLleno)} readOnly={soloLectura} inputMode="decimal" value={f.pesoLleno} onChange={set("pesoLleno")} />
              <Campo label="Peso neto (kg)" readOnly value={num(pesoNeto, 0)} />
              <Campo label="Observaciones" readOnly={soloLectura} value={f.observaciones} onChange={set("observaciones")} />
            </Panel>
          </div>
          <aside className="lado">
            <div className="neto-caja">
              <small>Volumen neto NSV</small>
              <b className="num">{num(netoGls != null ? netoGls / 42 : null)} <span style={{ fontSize: 16, fontWeight: 500 }}>Bbl</span></b>
              <div style={{ fontSize: 12, opacity: 0.85, marginTop: 4 }}>{num(netoGls, 3)} Gls · GSV × (1 − BSW %)</div>
            </div>
            {!soloLectura ? (
              <div className="panel lista-check">
                <h2>Antes de imprimir</h2>
                {checks.map((c) => <div key={c.t} className={c.ok ? "ok" : "falta"}>{c.ok ? "✓" : "✗"} {c.t}</div>)}
              </div>
            ) : (
              <div className="panel lista-check">
                <h2>Documentos</h2>
                {d.guiaNumero && <div style={{ display: "flex", gap: 6 }}><button className="btn chico" onClick={() => imp("guia")}>Reimprimir guía</button><button className="btn chico" onClick={() => imp("guia", true)}>PDF</button></div>}
                <div style={{ display: "flex", gap: 6 }}><button className="btn chico" onClick={() => imp("despacho")}>Tiquete de despacho</button><button className="btn chico" onClick={() => imp("despacho", true)}>PDF</button></div>
                {d.medicionId && <div style={{ display: "flex", gap: 6 }}><button className="btn chico" onClick={() => imp("medicion")}>Tiquete de medición</button><button className="btn chico" onClick={() => imp("medicion", true)}>PDF</button></div>}
                <button className="btn chico" onClick={() => window.api.imprimir.abrirCarpeta()}>Abrir carpeta de PDF</button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
