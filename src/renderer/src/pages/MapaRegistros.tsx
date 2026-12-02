import { useEffect, useMemo, useRef, useState } from "react";
import type { Config, LecturaRegistros, Medicion, OrdenBytes, RegCfg, TipoReg } from "@shared/types";
import { CAMPOS, CAMPOS_FABRICA, GRUPOS, verificar, type CampoMeta } from "@shared/campos";
import { REGISTROS_FABRICA } from "@shared/registrosFabrica";
import { fecha, num } from "@/fmt";
import { intentar, useApp } from "@/store";
import { useRecordado } from "@/recordar";

const ORDENES: OrdenBytes[] = ["ABCD", "BADC", "CDAB", "DCBA"];
const ETIQUETA = { ok: ["Correcto", "verde"], revisar: ["Revisar", "ambar"], sin: ["Sin dato", "rojo"] } as const;

function valorCampo(c: CampoMeta, v: number | null | undefined) {
  if (v == null) return "—";
  if (c.fecha) {
    if (v === 0) return "0 (sin transacción)";
    const d = new Date(v * 1000);
    return isNaN(d.getTime()) ? String(v) : fecha(d.toISOString().slice(0, 19).replace("T", " "));
  }
  if (c.entero || Number.isInteger(v)) return String(v);
  return `${num(v, c.dec ?? 2)}${c.unidad ? ` ${c.unidad}` : ""}`;
}
const corto = (v: number | null | undefined) =>
  v == null ? "—" : Number.isInteger(v) ? String(v) : Math.abs(v) < 1e9 && Math.abs(v) > 1e-6 ? String(Number(v.toPrecision(9))) : v.toExponential(3);
const esperado = (c: CampoMeta) =>
  c.fecha ? "fecha 2000–2100" : c.rango ? `${num(c.rango[0], c.rango[0] < 10 ? 2 : 0)} a ${num(c.rango[1], c.rango[1] < 10 ? 2 : 0)}${c.unidad ? ` ${c.unidad}` : ""}` : c.entero ? "entero" : "—";

export function MapaRegistros() {
  const { config, setConfig } = useApp();
  const [regs, setRegs] = useRecordado<RegCfg[]>("mapa.regs", config?.registros ?? []);
  const [campos, setCampos] = useRecordado<Record<string, string>>("mapa.campos", config?.campos ?? {});
  const [orden, setOrden] = useRecordado<OrdenBytes>("mapa.orden", config?.modbus.orden ?? "DCBA");
  const [brazo, setBrazo] = useRecordado("mapa.brazo", config?.brazos.find((b) => b.activo)?.nombre ?? "");
  const [lect, setLect] = useRecordado<LecturaRegistros | null>("mapa.lect", null);
  const [continuo, setContinuo] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const [tab, setTab] = useRecordado<"campos" | "registros">("mapa.tab", "campos");
  const [cuatro, setCuatro] = useRecordado("mapa.cuatro", false);
  const [vista, setVista] = useState<Omit<Medicion, "id" | "despachoId"> | null>(null);
  const ocupado = useRef(false);

  const sucio = !!config && JSON.stringify([regs, campos, orden]) !== JSON.stringify([config.registros, config.campos, config.modbus.orden]);
  const cfgTemp = (): Config => ({ ...config!, registros: regs, campos, modbus: { ...config!.modbus, orden } });

  const leer = async () => {
    if (!brazo || ocupado.current) return;
    ocupado.current = true;
    setLeyendo(true);
    const r = await intentar(() => window.api.monitor.leerRegistros(brazo, regs, orden));
    if (r) setLect(r); else setContinuo(false);
    ocupado.current = false;
    setLeyendo(false);
  };
  useEffect(() => { void leer(); }, [brazo, orden]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!continuo) return;
    const t = setInterval(() => void leer(), 2000);
    return () => clearInterval(t);
  }, [continuo, brazo, orden, regs]); // eslint-disable-line react-hooks/exhaustive-deps

  const porKey = useMemo(() => Object.fromEntries(regs.map((r) => [r.key, r])), [regs]);
  const usadoPor = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const c of CAMPOS) { const k = campos[c.key]; if (k) (m[k] ??= []).push(c.label); }
    return m;
  }, [campos]);
  const traslapes = useMemo(() => {
    const ocup = new Map<number, string>(); const malos = new Set<string>();
    for (const r of regs) for (let a = r.addr; a < r.addr + (r.tipo === "u16" ? 1 : 2); a++) {
      const otro = ocup.get(a);
      if (otro && otro !== r.key) { malos.add(r.key); malos.add(otro); }
      ocup.set(a, r.key);
    }
    return malos;
  }, [regs]);

  const val = (c: CampoMeta) => (campos[c.key] ? lect?.valores[campos[c.key]] : null);
  const estadoCampos = CAMPOS.map((c) => (lect?.ok ? verificar(c, val(c)) : "sin"));
  const cuenta = { ok: estadoCampos.filter((e) => e === "ok").length, revisar: estadoCampos.filter((e) => e === "revisar").length, sin: estadoCampos.filter((e) => e === "sin").length };

  const editarReg = (i: number, cambio: Partial<RegCfg>) => setRegs((rs) => rs.map((r, j) => (j === i ? { ...r, ...cambio } : r)));
  const agregar = () => {
    const ultimo = regs.reduce((m, r) => Math.max(m, r.addr + (r.tipo === "u16" ? 1 : 2)), 0);
    let key = `reg_${ultimo}`; let n = 1;
    while (porKey[key]) key = `reg_${ultimo}_${n++}`;
    setRegs([...regs, { addr: ultimo, key, nombre: "", tipo: "f32", desc: "" }]);
    setTab("registros");
  };
  const quitar = (i: number) => {
    const r = regs[i];
    if (usadoPor[r.key] && !confirm(`El registro ${r.addr} está asignado a: ${usadoPor[r.key].join(", ")}. ¿Quitarlo de todas formas?`)) return;
    setRegs(regs.filter((_, j) => j !== i));
    setCampos(Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v === r.key ? "" : v])));
  };
  const guardar = async () => {
    if (traslapes.size && !confirm("Hay registros que se traslapan (marcados en rojo). ¿Guardar de todas formas?")) return;
    const r = await intentar(() => window.api.config.guardar(cfgTemp()), "Mapa guardado. El monitor ya lee con el mapa nuevo.");
    if (r) setConfig(r);
  };
  const restaurar = () => {
    if (!confirm("¿Volver al mapa de fábrica (tablas Reg Map 1-5 de ROCLINK)? No se guarda hasta pulsar Guardar.")) return;
    setRegs(REGISTROS_FABRICA); setCampos(CAMPOS_FABRICA); setOrden("DCBA");
  };
  const previsualizar = async () => {
    const m = await intentar(() => window.api.monitor.previsualizar(brazo, cfgTemp()));
    if (m) setVista(m);
  };

  if (!config) return null;
  const opcionesReg = [...regs].sort((a, b) => a.addr - b.addr);

  const idxK = CAMPOS.findIndex((c) => c.key === "kFactor");
  const bloques: { titulo: string; campos: CampoMeta[] }[][] = [
    [
      { titulo: "Detección del fin de cargue", campos: CAMPOS.filter((c) => c.grupo === "estado") },
      { titulo: "Tiquete · identificación y volúmenes", campos: CAMPOS.filter((c, i) => c.grupo === "tiquete" && i < idxK) },
    ],
    [
      { titulo: "Tiquete · factores y calidad", campos: CAMPOS.filter((c, i) => c.grupo === "tiquete" && i >= idxK) },
      { titulo: GRUPOS.vivo, campos: CAMPOS.filter((c) => c.grupo === "vivo") },
    ],
  ];
  const resumen = (cs: CampoMeta[]) => {
    const es = cs.map((c) => (lect?.ok ? verificar(c, val(c)) : "sin"));
    const ok = es.filter((e) => e === "ok").length, mal = es.length - ok;
    if (!lect?.ok) return null;
    return mal === 0 ? <span className="pildora verde">{ok} {ok === 1 ? "correcto" : "correctos"}</span>
      : <span className="pildora ambar">{mal} por revisar</span>;
  };

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>Mapa de registros</h1>
          <div className="sub">Asigne cada dato a un registro y verifíquelo en vivo. Pase el cursor por ✓ para ver el rango esperado.</div>
        </div>
        <button className="btn" onClick={restaurar}>Restaurar de fábrica</button>
        <button className="btn" disabled={!sucio} onClick={() => { setRegs(config.registros); setCampos(config.campos); setOrden(config.modbus.orden); }}>Descartar</button>
        <button className="btn pri" disabled={!sucio} onClick={guardar}>{sucio ? "Guardar mapa" : "Guardado"}</button>
      </header>

      <section className="panel barra-mapa">
        <label className="campo"><span>Leer del computador</span>
          <select value={brazo} onChange={(e) => setBrazo(e.target.value)}>
            {config.brazos.map((b) => <option key={b.nombre} value={b.nombre}>{b.nombre} · {b.ip}</option>)}
          </select>
        </label>
        <div className="campo"><span>Orden de bytes (32 bits)</span>
          <div className="radios">
            {ORDENES.map((o) => (
              <label key={o} className={`radio ${orden === o ? "on" : ""}`}><input type="radio" name="orden-mapa" checked={orden === o} onChange={() => setOrden(o)} /> {o}</label>
            ))}
          </div>
        </div>
        <button className="btn pri" disabled={leyendo} onClick={leer}>{leyendo ? "Leyendo…" : "Leer ahora"}</button>
        <label className="chk"><input type="checkbox" checked={continuo} onChange={(e) => setContinuo(e.target.checked)} /> Lectura continua (2 s)</label>
        <button className="btn" disabled={!lect?.ok} onClick={previsualizar}>Vista previa del tiquete</button>
      </section>

      <div className="fila-tabs">
        <div className="tabs">
          <button className={tab === "campos" ? "on" : ""} onClick={() => setTab("campos")}>Campos del tiquete</button>
          <button className={tab === "registros" ? "on" : ""} onClick={() => setTab("registros")}>Registros Modbus ({regs.length})</button>
        </div>
        {tab === "campos" && lect?.ok && (
          <>
            <span className="pildora verde">{cuenta.ok} correctos</span>
            <span className="suave" style={{ fontSize: 12 }}>{cuenta.revisar} por revisar · {cuenta.sin} sin dato</span>
          </>
        )}
        {tab === "registros" && (
          <>
            <label className="chk" style={{ paddingBottom: 0 }}><input type="checkbox" checked={cuatro} onChange={(e) => setCuatro(e.target.checked)} /> Ver los 4 órdenes de bytes</label>
            <button className="btn chico" onClick={agregar}>+ Agregar registro</button>
          </>
        )}
        <span className="estado-lect">
          {!lect ? <span className="suave">Sin lectura</span>
            : lect.ok ? <span className="ok">✓ {brazo} respondió en {lect.ms} ms · {lect.hora}</span>
              : <span className="falta">✗ {lect.error}</span>}
        </span>
      </div>

      {tab === "campos" ? (
        <div className="mapa-grid">
          {bloques.map((col, ci) => (
            <div className="col" key={ci}>
              {col.map((b) => (
                <section className="panel grupo" key={b.titulo}>
                  <div className="panel-cab"><h2>{b.titulo}</h2>{resumen(b.campos)}</div>
                  <div className="tabla-caja">
                    <table className="tabla t-map">
                      <thead><tr><th>Campo</th><th>Registro asignado</th><th className="der">Valor leído</th><th className="cen">Estado</th></tr></thead>
                      <tbody>
                        {b.campos.map((c) => {
                          const e = lect?.ok ? verificar(c, val(c)) : "sin";
                          const [t, color] = ETIQUETA[e];
                          return (
                            <tr key={c.key}>
                              <td className="c-campo" title={c.ayuda ?? c.label}><b>{c.label}</b></td>
                              <td>
                                <select className="sel" aria-label={`Registro para ${c.label}`} value={campos[c.key] ?? ""} onChange={(ev) => setCampos({ ...campos, [c.key]: ev.target.value })}>
                                  <option value="">— sin asignar —</option>
                                  {opcionesReg.map((r) => <option key={r.key} value={r.key}>{r.addr} · {r.nombre || r.key} ({r.tipo})</option>)}
                                </select>
                              </td>
                              <td className="der mono" title={lect?.ok ? valorCampo(c, val(c)) : undefined}>{lect?.ok ? valorCampo(c, val(c)) : "—"}</td>
                              <td className="cen"><span className={`est ${color}`} title={`${t} · esperado: ${esperado(c)}`}>{e === "ok" ? "✓" : e === "revisar" ? "!" : "✗"}</span></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <section className="panel grupo" style={{ flex: 1, minHeight: 0 }}>
          <div className="tabla-caja t-reg-caja">
            <table className="tabla t-reg">
              <thead>
                <tr>
                  <th>Dirección</th><th>Parámetro ROCLINK</th><th>Tipo</th><th>Descripción</th><th>Alarma</th><th>Hex</th>
                  {cuatro ? ORDENES.map((o) => <th key={o} className="der">{o}{o === orden ? " ✓" : ""}</th>) : <th className="der">Valor ({orden})</th>}
                  <th>Usado por</th><th />
                </tr>
              </thead>
              <tbody>
                {regs.map((r, i) => (
                  <tr key={r.key} style={traslapes.has(r.key) ? { background: "var(--rojo-claro)" } : undefined}>
                    <td><input aria-label="Dirección" className="mono in" value={r.addr} onChange={(e) => editarReg(i, { addr: Number(e.target.value.replace(/\D/g, "")) || 0 })} style={{ width: 64 }} /></td>
                    <td><input aria-label="Parámetro" className="in" value={r.nombre} onChange={(e) => editarReg(i, { nombre: e.target.value })} style={{ width: 150 }} /></td>
                    <td>
                      <select aria-label="Tipo" className="sel" value={r.tipo} onChange={(e) => editarReg(i, { tipo: e.target.value as TipoReg })} style={{ width: 104 }}>
                        <option value="f32">f32 · float</option><option value="u32">u32 · entero</option><option value="u16">u16 · 1 reg.</option>
                      </select>
                    </td>
                    <td><input aria-label="Descripción" className="in" value={r.desc} onChange={(e) => editarReg(i, { desc: e.target.value })} style={{ width: "100%", minWidth: 160 }} /></td>
                    <td><input aria-label="Alarma" className="in" placeholder="—" value={r.alarma ?? ""} onChange={(e) => editarReg(i, { alarma: e.target.value || undefined })} style={{ width: 96 }} /></td>
                    <td className="mono suave">{lect?.hex[r.key] ?? "—"}</td>
                    {cuatro
                      ? ORDENES.map((o) => <td key={o} className="der mono">{r.tipo === "u16" ? (o === orden ? corto(lect?.valores[r.key]) : "") : corto(lect?.ordenes[r.key]?.[o])}</td>)
                      : <td className="der mono">{corto(lect?.valores[r.key])}</td>}
                    <td style={{ fontSize: 12, whiteSpace: "normal", maxWidth: 200 }}>{usadoPor[r.key]?.join(", ") ?? <span className="suave">—</span>}</td>
                    <td><button className="btn chico peligro" aria-label={`Quitar registro ${r.addr}`} onClick={() => quitar(i)}>Quitar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {vista && (
        <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && setVista(null)}>
          <div className="modal">
            <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>Vista previa · {vista.brazo}</h2>
            <div className="suave" style={{ fontSize: 13, marginBottom: 12 }}>Así quedaría el tiquete con la lectura actual y el mapa en pantalla (no se guarda).</div>
            <table className="pares"><tbody>
              <tr><td className="l">Tiquete</td><td className="v">{vista.tiquete ?? "—"}</td><td className="l">Autorización</td><td className="v">{vista.autorizacion ?? "—"}</td></tr>
              <tr><td className="l">Hora inicial</td><td className="v">{fecha(vista.horaInicial)}</td><td className="l">Hora final</td><td className="v">{fecha(vista.horaFinal)}</td></tr>
              <tr><td className="l">VolIndic</td><td className="v">{num(vista.volIndic)} Gls</td><td className="l">VolBruto</td><td className="v">{num(vista.volBruto)} Gls</td></tr>
              <tr><td className="l">VolStand</td><td className="v">{num(vista.volStd)} Gls</td><td className="l">VolNeto</td><td className="v">{num(vista.volNeto, 3)} Gls</td></tr>
              <tr><td className="l">K-Factor</td><td className="v">{num(vista.kFactor, 1)}</td><td className="l">Meter factor</td><td className="v">{num(vista.mFactor, 4)}</td></tr>
              <tr><td className="l">Temperatura</td><td className="v">{num(vista.mTem, 2)} °F</td><td className="l">Presión</td><td className="v">{num(vista.mPres, 2)} psig</td></tr>
              <tr><td className="l">CTL · CPL</td><td className="v">{num(vista.ctl, 7)} · {num(vista.cpl, 6)}</td><td className="l">CCF</td><td className="v">{num(vista.ccf, 7)}</td></tr>
              <tr><td className="l">API @60</td><td className="v">{num(vista.api60, 1)}</td><td className="l">BSW</td><td className="v">{num(vista.bsw, 3)} %</td></tr>
            </tbody></table>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}><button className="btn" onClick={() => setVista(null)}>Cerrar</button></div>
          </div>
        </div>
      )}
    </>
  );
}

