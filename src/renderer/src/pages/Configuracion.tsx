import { useEffect, useState } from "react";
import type { Config, OrdenBytes, Ping } from "@shared/types";
import { Campo, Selector } from "@/components/ui";
import { num } from "@/fmt";
import { intentar, useApp } from "@/store";
import { useRecordado } from "@/recordar";

export function Configuracion() {
  const { config, setConfig, ir } = useApp();
  const [c, setC] = useRecordado<Config | null>("cfg.c", config);
  const [baseCfg, setBaseCfg] = useRecordado<Config | null>("cfg.base", config);
  const base = { get current() { return baseCfg; }, set current(v: Config | null) { setBaseCfg(v); } };
  const [pings, setPings] = useRecordado<Record<string, Ping | "probando">>("cfg.pings", {});
  const [prueba, setPrueba] = useRecordado<string>("cfg.prueba", "");
  const [claves, setClaves] = useState({ actual: "", nueva: "", repetir: "" });

  useEffect(() => { if (config && !c) { setC(config); base.current = config; } }, [config, c]);
  useEffect(() => { if (c) void probarTodos(c); }, [!!c]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return null;

  const editable = (x: Config | null) => x && JSON.stringify([x.brazos, x.modbus, x.deteccion, x.medicion, x.registros, x.campos, x.guia.proximoNumero === base.current?.guia.proximoNumero ? 0 : x.guia.proximoNumero]);
  const sucio = editable(c) !== editable(base.current);
  const up = <K extends keyof Config>(k: K, v: Partial<Config[K]>) => setC({ ...c, [k]: { ...(c[k] as object), ...v } } as Config);
  const n = (s: string, def = 0) => (s !== "" && Number.isFinite(Number(s.replace(",", "."))) ? Number(s.replace(",", ".")) : def);
  const brazo = (i: number, v: Partial<Config["brazos"][number]>) => setC({ ...c, brazos: c.brazos.map((b, j) => (j === i ? { ...b, ...v } : b)) });

  async function ping(nombre: string, cfg: Config) {
    setPings((p) => ({ ...p, [nombre]: "probando" }));
    const r = await intentar(() => window.api.monitor.ping(nombre, cfg));
    setPings((p) => ({ ...p, [nombre]: r ?? { brazo: nombre, ok: false, ms: 0, error: "error" } }));
    return r;
  }
  async function probarTodos(cfg: Config) {
    const rs = await Promise.all(cfg.brazos.filter((b) => b.activo).map((b) => ping(b.nombre, cfg)));
    // Prueba de lectura con el primer brazo en línea: muestra 3 valores clave para confirmar el orden de bytes
    const vivo = rs.find((r) => r?.ok);
    if (vivo) void lecturaPrueba(vivo.brazo, cfg);
    else setPrueba("Ningún computador respondió");
  }
  async function lecturaPrueba(nombre: string, cfg: Config) {
    const r = await intentar(() => window.api.monitor.leerRegistros(nombre, cfg.registros, cfg.modbus.orden));
    if (!r?.ok) return setPrueba(`Prueba ${nombre} → ${r?.error ?? "sin respuesta"}`);
    const v = (campo: string) => r.valores[cfg.campos[campo]] ?? null;
    setPrueba(`Prueba ${nombre} (${cfg.modbus.orden}) → K-Factor ${num(v("kFactor"), 1)} · Temp ${num(v("mTem"), 2)} °F · CTL ${num(v("ctl"), 5)}`);
  }

  // ---- Agregar / quitar brazos ----
  const guardados = new Set((base.current?.brazos ?? []).map((b) => b.nombre));
  const lic = useApp.getState().licencia;
  const maxBrazos = lic?.estado === "activa" ? lic.datos?.brazosMax ?? 0 : 0;
  const activos = c.brazos.filter((b) => b.activo).length;
  const agregarBrazo = () => {
    if (maxBrazos && activos >= maxBrazos)
      return useApp.getState().avisar(`La licencia de este equipo permite ${maxBrazos} brazos activos. Desactive uno o pida ampliar la licencia.`, true);
    const nums = c.brazos.map((b) => Number(/(\d+)\s*$/.exec(b.nombre)?.[1] ?? 0));
    const sig = Math.max(0, ...nums) + 1;
    const tags = c.brazos.map((b) => Number(/(\d+)\s*$/.exec(b.fcTag)?.[1] ?? -1));
    setC({ ...c, brazos: [...c.brazos, { nombre: `BRAZO ${sig}`, ip: "", port: 502, unitId: 1, fcTag: `DL${Math.max(7999, ...tags) + 1}`, activo: true }] });
  };
  const quitarBrazo = (i: number) => {
    const b = c.brazos[i];
    const e = useApp.getState().estados.find((x) => x.brazo === b.nombre);
    if (e?.despacho) return useApp.getState().avisar(`${b.nombre} tiene un despacho en curso (${e.despacho.placa}). Ciérrelo o anúlelo antes de quitar el brazo.`, true);
    if (guardados.has(b.nombre) && !confirm(`¿Quitar ${b.nombre} (${b.ip})? Deja de leerse y sale de la pantalla En vivo. Su historial de tiquetes y guías se conserva.`)) return;
    setC({ ...c, brazos: c.brazos.filter((_, j) => j !== i) });
    setPings((p) => { const { [b.nombre]: _q, ...resto } = p; return resto; });
  };
  const errorBrazos = (): string | null => {
    const nombres = c.brazos.map((b) => b.nombre.trim().toUpperCase());
    if (nombres.some((x) => !x)) return "Hay un brazo sin nombre";
    const rep = nombres.find((x, i) => nombres.indexOf(x) !== i);
    if (rep) return `El nombre ${rep} está repetido`;
    const sinIp = c.brazos.find((b) => b.activo && !/^\d{1,3}(\.\d{1,3}){3}$/.test(b.ip.trim()));
    if (sinIp) return `${sinIp.nombre}: escriba una IP válida (ej. 10.11.89.207)`;
    return null;
  };

  const guardar = async () => {
    const err = errorBrazos();
    if (err) return useApp.getState().avisar(err, true);
    // Guía (salvo el consecutivo) e impresión se editan en "Guía e impresión": se toman de lo último guardado
    // para no pisar cambios del operador ni el consecutivo que avanzó mientras esta pantalla estaba abierta.
    const ult = useApp.getState().config ?? c;
    const cambioNumero = c.guia.proximoNumero !== base.current?.guia.proximoNumero;
    const aGuardar: Config = { ...c, impresion: ult.impresion, bswModo: ult.bswModo,
      guia: { ...ult.guia, proximoNumero: cambioNumero ? c.guia.proximoNumero : ult.guia.proximoNumero } };
    const r = await intentar(() => window.api.config.guardar(aGuardar), "Configuración guardada");
    if (r) base.current = r;
    if (r) { setConfig(r); setC(r); }
  };
  const cambiarClave = async () => {
    if (claves.nueva !== claves.repetir) return useApp.getState().avisar("Las claves nuevas no coinciden", true);
    const ok = await intentar(() => window.api.admin.cambiarClave(claves.actual, claves.nueva), "Clave de administrador cambiada");
    if (ok) setClaves({ actual: "", nueva: "", repetir: "" });
  };

  const estadoPing = (nombre: string) => {
    const p = pings[nombre];
    if (!p) return <span className="suave">—</span>;
    if (p === "probando") return <span className="suave">Probando…</span>;
    return p.ok ? <span className="ok" style={{ fontWeight: 500 }}>En línea · {p.ms} ms</span> : <span className="falta" style={{ fontWeight: 500 }} title={p.error}>Sin respuesta</span>;
  };

  const enLinea = Object.values(pings).filter((p) => p !== "probando" && p.ok).length;
  const caidos = Object.values(pings).filter((p) => p !== "probando" && !p.ok).length;
  const ultima = c.guia.proximoNumero > 1 ? c.guia.proximoNumero - 1 : "—";

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>Configuración</h1>
          <div className="sub">Se guarda en este PC. El programa solo lee los DL8000 (función 03).</div>
        </div>
        {sucio && <button className="btn" onClick={() => setC(base.current)}>Descartar</button>}
        <button className="btn pri" disabled={!sucio} onClick={guardar}>{sucio ? "Guardar cambios" : "Guardado"}</button>
      </header>

      <div className="cfg-grid">
        <section className="panel cfg-comp">
          <div className="panel-cab">
            <h2>Computadores de flujo</h2>
            {enLinea > 0 && <span className="pildora verde">{enLinea} en línea</span>}
            {caidos > 0 && <span className="pildora rojo">{caidos} sin respuesta</span>}
            <button className="btn chico" onClick={() => probarTodos(c)}>Probar todos</button>
            {maxBrazos > 0 && <span className="suave" style={{ fontSize: 12 }} title="Brazos activos / permitidos por la licencia">{activos}/{maxBrazos} brazos</span>}
            <button className="btn chico" onClick={agregarBrazo}>+ Agregar brazo</button>
          </div>
          <div className="tabla-caja">
            <table className="tabla">
              <thead><tr><th title="Activo">Act.</th><th>Brazo</th><th>IP</th><th>Puerto</th><th>Unidad</th><th>FC_TAG</th><th>Conexión</th><th colSpan={2} /></tr></thead>
              <tbody>
                {c.brazos.map((b, i) => (
                  <tr key={i}>
                    <td><input type="checkbox" aria-label={`${b.nombre} activo`} checked={b.activo} onChange={(e) => brazo(i, { activo: e.target.checked })} /></td>
                    <td>{guardados.has(b.nombre)
                      ? <b title="El nombre de un brazo guardado no se cambia: el historial está ligado a él">{b.nombre}</b>
                      : <input className="in" aria-label="Nombre del brazo nuevo" value={b.nombre} onChange={(e) => brazo(i, { nombre: e.target.value.toUpperCase() })} style={{ width: 84 }} />}</td>
                    <td><input className="mono in" aria-label={`IP ${b.nombre}`} value={b.ip} onChange={(e) => brazo(i, { ip: e.target.value.trim() })} style={{ width: 112 }} /></td>
                    <td><input className="in" aria-label={`Puerto ${b.nombre}`} value={b.port} onChange={(e) => brazo(i, { port: n(e.target.value, 502) })} style={{ width: 56 }} /></td>
                    <td><input className="in" aria-label={`Unidad ${b.nombre}`} value={b.unitId} onChange={(e) => brazo(i, { unitId: n(e.target.value, 1) })} style={{ width: 40 }} /></td>
                    <td><input className="in" aria-label={`FC_TAG ${b.nombre}`} value={b.fcTag} onChange={(e) => brazo(i, { fcTag: e.target.value })} style={{ width: 70 }} /></td>
                    <td>{estadoPing(b.nombre)}</td>
                    <td><button className="btn chico" disabled={!b.ip} onClick={() => ping(b.nombre, c)}>Probar</button></td>
                    <td><button className="btn chico peligro" aria-label={`Quitar ${b.nombre}`} title={`Quitar ${b.nombre}`} onClick={() => quitarBrazo(i)} style={{ padding: "4px 8px" }}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel cfg-modbus">
          <h2>Lectura Modbus</h2>
          <fieldset>
            <legend className="suave">Orden de bytes (conversión 71)</legend>
            <div className="radios">
              {(["ABCD", "BADC", "CDAB", "DCBA"] as OrdenBytes[]).map((o) => (
                <label key={o} className={`radio ${c.modbus.orden === o ? "on" : ""}`}>
                  <input type="radio" name="orden" checked={c.modbus.orden === o} onChange={() => { const nc = { ...c, modbus: { ...c.modbus, orden: o } }; setC(nc); const vivo = Object.values(pings).find((p) => p !== "probando" && p.ok) as Ping | undefined; if (vivo) void lecturaPrueba(vivo.brazo, nc); }} /> {o}
                </label>
              ))}
            </div>
          </fieldset>
          {prueba && <div className="prueba">{prueba}</div>}
          <div className="rejilla r3">
            <Campo label="Ciclo (s)" value={c.modbus.cicloMs / 1000} onChange={(e) => up("modbus", { cicloMs: Math.max(500, n(e.target.value, 2) * 1000) })} />
            <Campo label="Bit fin transacción" value={c.deteccion.bitTransaccion} onChange={(e) => up("deteccion", { bitTransaccion: n(e.target.value, 18) })} />
            <Campo label="Espera al cerrar (s)" value={c.deteccion.esperaMs / 1000} onChange={(e) => up("deteccion", { esperaMs: n(e.target.value, 3) * 1000 })} />
            <Campo label="Tiempo de espera (s)" value={c.modbus.timeoutMs / 1000} onChange={(e) => up("modbus", { timeoutMs: Math.max(500, n(e.target.value, 3) * 1000) })} />
            <Campo label="Offset de registros" value={c.modbus.offset} onChange={(e) => up("modbus", { offset: n(e.target.value, 0) })} />
          </div>
          <button className="btn chico enlace" onClick={() => ir({ v: "mapa" })}>Abrir mapa de registros →</button>
        </section>

        <section className="panel">
          <h2>Numeración de guías</h2>
          <div className="nota">Lo demás de la guía está en <a href="#" onClick={(e) => { e.preventDefault(); ir({ v: "guia" }); }}>Guía e impresión</a>.</div>
          <div className="rejilla r2">
            <Campo label="Próximo N.º de guía" className="mono" value={c.guia.proximoNumero} onChange={(e) => up("guia", { proximoNumero: n(e.target.value, 1) })} />
            <label className="campo"><span>Última emitida</span><input className="mono" readOnly value={ultima} /></label>
          </div>
        </section>

        <section className="panel">
          <h2>Cálculo del tiquete</h2>
          <div className="rejilla r2">
            <Selector label="API@60" value={c.medicion.apiDesdeKgm3 ? "kg" : "api"} onChange={(v) => up("medicion", { apiDesdeKgm3: v === "kg" })}
              opciones={[{ v: "api", t: "DENSBASE en °API" }, { v: "kg", t: "DENSBASE en kg/m³" }]} />
            <Selector label="Fecha y hora del tiquete" value={c.medicion.fechaDesde} onChange={(v) => up("medicion", { fechaDesde: v as Config["medicion"]["fechaDesde"] })}
              opciones={[{ v: "pc", t: "Reloj de este PC" }, { v: "dl8000", t: "Reloj del DL8000" }]} />
            <Selector label="Volúmenes" value={c.medicion.totalesDesde} onChange={(v) => up("medicion", { totalesDesde: v as Config["medicion"]["totalesDesde"] })}
              opciones={[{ v: "registros", t: "Registros (exacto)" }, { v: "diferencia", t: "Final − inicial" }]} />
          </div>
        </section>

        <section className="panel">
          <h2>Clave de administrador</h2>
          <div className="rejilla r3">
            <Campo label="Actual" type="password" value={claves.actual} onChange={(e) => setClaves({ ...claves, actual: e.target.value })} />
            <Campo label="Nueva" type="password" value={claves.nueva} onChange={(e) => setClaves({ ...claves, nueva: e.target.value })} />
            <Campo label="Repetir" type="password" value={claves.repetir} onChange={(e) => setClaves({ ...claves, repetir: e.target.value })} />
          </div>
          <button className="btn chico" style={{ marginTop: 10 }} disabled={!claves.actual || !claves.nueva} onClick={cambiarClave}>Cambiar clave</button>
        </section>
      </div>
    </>
  );
}

