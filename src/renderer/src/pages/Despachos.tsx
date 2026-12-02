import { useEffect, useState } from "react";
import type { Despacho, NuevoDespacho } from "@shared/types";
import { Campo, Panel, Pasos, Pildora, Selector } from "@/components/ui";
import { fecha, haceDias, leerNum } from "@/fmt";
import { intentar, useApp } from "@/store";
import { Paginador, usePagina } from "@/components/Paginador";
import { useRecordado, olvidar } from "@/recordar";

export function Despachos() {
  const { ir, version } = useApp();
  const [pgA, setPgA] = useRecordado("desp.pgA", 1); const [tamA, setTamA] = useRecordado("desp.tamA", 10);
  const [pgC, setPgC] = useRecordado("desp.pgC", 1); const [tamC, setTamC] = useRecordado("desp.tamC", 12);
  const desde = haceDias(2);
  const abiertos = usePagina(`desp-curso-${pgA}-${tamA}`, () => window.api.despachos.pagina({ estados: ["abierto", "medido"] }, pgA, tamA), [version]);
  const cerrados = usePagina(`desp-cerr-${desde}-${pgC}-${tamC}`, () => window.api.despachos.pagina({ estado: "cerrado", desde }, pgC, tamC), [version]);
  const enCurso = abiertos.datos?.filas ?? [];
  const recientes = cerrados.datos?.filas ?? [];

  // Si al cerrar/anular la página actual queda vacía, se vuelve a la anterior
  useEffect(() => { if (abiertos.datos && pgA > 1 && abiertos.datos.filas.length === 0) setPgA(pgA - 1); }, [abiertos.datos, pgA]);

  const anular = async (d: Despacho) => {
    if (!confirm(`¿Anular el despacho de ${d.placaCabezote} en ${d.brazo}? La medición queda libre para asociarla a otro despacho.`)) return;
    await intentar(() => window.api.despachos.anular(d.id), "Despacho anulado");
  };

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>Despachos y guías</h1>
          <div className="sub">Registre el carrotanque antes del cargue. Al terminar, el DL8000 llena la medición sola.</div>
        </div>
        <button className="btn pri" onClick={() => ir({ v: "nuevo" })}>Nuevo despacho</button>
      </header>

      <div className="tabla-caja">
        <table className="tabla">
          <thead><tr><th>Brazo</th><th>Placa</th><th>Conductor</th><th>Empresa</th><th>Registrado</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {abiertos.datos && enCurso.length === 0 && <tr><td colSpan={7} className="vacio">No hay despachos en curso</td></tr>}
            {enCurso.map((d) => (
              <tr key={d.id}>
                <td><b>{d.brazo}</b></td><td className="mono">{d.placaCabezote} / {d.placaTanque}</td><td className="envuelve">{d.conductor}</td><td className="envuelve">{d.empresa}</td>
                <td>{fecha(d.creado)}</td><td><Pildora estado={d.estado} /></td>
                <td><div className="acciones">
                  <button className="btn chico peligro" onClick={() => anular(d)}>Anular</button>
                  <button className={`btn chico ${d.estado === "medido" ? "pri" : ""}`} onClick={() => ir({ v: "cierre", id: d.id })}>
                    {d.estado === "medido" ? "Cerrar y generar guía" : "Ver"}
                  </button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paginador pagina={pgA} tam={tamA} total={abiertos.datos?.total ?? 0} nombre="despachos en curso" tamanos={[10, 25, 50]}
        onPagina={setPgA} onTam={(t) => { setTamA(t); setPgA(1); }} />

      <h2>Cerrados recientes</h2>
      <div className="tabla-caja">
        <table className="tabla">
          <thead><tr><th>Guía</th><th>Brazo</th><th>Placa</th><th>Conductor</th><th>Salida</th><th /></tr></thead>
          <tbody>
            {cerrados.datos && recientes.length === 0 && <tr><td colSpan={6} className="vacio">Sin despachos cerrados en los últimos 2 días</td></tr>}
            {recientes.map((d) => (
              <tr key={d.id}>
                <td className="mono"><b>{d.guiaNumero}</b></td><td>{d.brazo}</td><td className="mono">{d.placaCabezote}</td><td className="envuelve">{d.conductor}</td><td>{fecha(d.fechaSalida)}</td>
                <td><div className="acciones">
                  <button className="btn chico" onClick={() => ir({ v: "cierre", id: d.id })}>Ver</button>
                  <button className="btn chico" onClick={() => intentar(() => window.api.imprimir.documento("guia", d.id), "Guía enviada a la impresora")}>Reimprimir guía</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paginador pagina={pgC} tam={tamC} total={cerrados.datos?.total ?? 0} nombre="despachos cerrados" nota="(últimos 2 días)" tamanos={[12, 25, 50]}
        onPagina={setPgC} onTam={(t) => { setTamC(t); setPgC(1); }} />
    </>
  );
}

export function NuevoDespachoForm({ brazo }: { brazo?: string }) {
  const { config, estados, ir } = useApp();
  const libres = estados.filter((e) => !e.despacho).map((e) => e.brazo);
  const g = config?.guia;
  // Lo digitado se recuerda si el operador va a otra pantalla y vuelve; se olvida al registrar o cancelar.
  const [f, setF] = useRecordado("nuevo.form", () => ({
    brazo: brazo ?? libres[0] ?? "", placaCabezote: "", placaTanque: "", empresa: "", conductor: "", cedula: "", pesoVacio: "",
    despachadoA: g?.despachadoA ?? "", direccion: g?.direccion ?? "", ciudad: g?.ciudad ?? "", destino: g?.destino ?? "",
    vigenciaHoras: String(g?.vigenciaHoras ?? 1), factura: "0", tanque: "", producto: g?.producto ?? "", operador: localStorage.getItem("operador") ?? "",
    codigo: g?.codigo ?? "1",
  }));
  // Si se entró con un brazo elegido (botón Registrar de una tarjeta), ese brazo manda
  useEffect(() => { if (brazo && f.brazo !== brazo) setF((x) => ({ ...x, brazo })); }, [brazo]); // eslint-disable-line react-hooks/exhaustive-deps
  const [intento, setIntento] = useState(false);
  const MAYUS = ["placaCabezote", "placaTanque"];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [k]: MAYUS.includes(k) ? e.target.value.toUpperCase().replace(/\s/g, "") : e.target.value }));
  const requeridos: (keyof typeof f)[] = ["brazo", "placaCabezote", "placaTanque", "empresa", "conductor", "cedula", "despachadoA", "destino", "operador"];
  const falta = (k: keyof typeof f) => intento && requeridos.includes(k) && !String(f[k]).trim();

  const buscarPlaca = async () => {
    if (!f.placaCabezote.trim()) return;
    const v = await window.api.despachos.vehiculo(f.placaCabezote);
    if (v) setF((x) => ({ ...x, placaTanque: x.placaTanque || v.placaTanque, empresa: x.empresa || v.empresa, conductor: x.conductor || v.conductor, cedula: x.cedula || v.cedula }));
  };

  const guardar = async () => {
    setIntento(true);
    if (requeridos.some((k) => !String(f[k]).trim())) return useApp.getState().avisar("Faltan datos obligatorios (marcados en rojo)", true);
    localStorage.setItem("operador", f.operador);
    const n: NuevoDespacho = {
      ...f, pesoVacio: leerNum(f.pesoVacio), vigenciaHoras: leerNum(f.vigenciaHoras) ?? 1,
      placaCabezote: f.placaCabezote.toUpperCase(), placaTanque: f.placaTanque.toUpperCase(),
      empresa: f.empresa.toUpperCase(), conductor: f.conductor.toUpperCase(),
    };
    const d = await intentar(() => window.api.despachos.crear(n), `Despacho registrado en ${f.brazo}`);
    if (d) { olvidar("nuevo."); ir({ v: "despachos" }); }
  };

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>Nuevo despacho</h1>
          <div className="sub">Registre el carrotanque antes de que empiece el cargue</div>
        </div>
        <button className="btn" onClick={() => { olvidar("nuevo."); ir({ v: "despachos" }); }}>Cancelar</button>
        <button className="btn pri" onClick={guardar}>Asignar a {f.brazo || "brazo"} y esperar cargue</button>
      </header>
      <Pasos actual={1} />
      <div className="columnas">
        <div className="principal">
          <Panel titulo="Vehículo y conductor" nota="Al escribir la placa del cabezote se llenan solos los datos si el carro ya ha cargado antes">
            <Campo label="Placa cabezote" requerido error={falta("placaCabezote")} className="mono" value={f.placaCabezote} onChange={set("placaCabezote")} onBlur={buscarPlaca} autoFocus />
            <Campo label="Placa del tanque / remolque" requerido error={falta("placaTanque")} value={f.placaTanque} onChange={set("placaTanque")} />
            <Campo label="Empresa transportadora" requerido error={falta("empresa")} value={f.empresa} onChange={set("empresa")} />
            <Campo label="Nombre del conductor" requerido error={falta("conductor")} value={f.conductor} onChange={set("conductor")} />
            <Campo label="Cédula" requerido error={falta("cedula")} inputMode="numeric" value={f.cedula} onChange={set("cedula")} />
            <Campo label="Peso vacío (kg)" inputMode="decimal" value={f.pesoVacio} onChange={set("pesoVacio")} />
          </Panel>
          <Panel titulo="Destino (cliente final)">
            <Campo label="Despachado a" requerido error={falta("despachadoA")} value={f.despachadoA} onChange={set("despachadoA")} />
            <Campo label="Dirección" value={f.direccion} onChange={set("direccion")} />
            <Campo label="Ciudad" value={f.ciudad} onChange={set("ciudad")} />
            <Campo label="Lugar de destino" requerido error={falta("destino")} value={f.destino} onChange={set("destino")} />
            <Campo label="Horas de vigencia" inputMode="numeric" value={f.vigenciaHoras} onChange={set("vigenciaHoras")} />
            <Campo label="Factura o remisión" value={f.factura} onChange={set("factura")} />
          </Panel>
          <Panel titulo="Cargue" cols={4}>
            <Selector label="Brazo" value={f.brazo} onChange={(v) => setF((x) => ({ ...x, brazo: v }))}
              opciones={[...(libres.length ? [] : [{ v: "", t: "Todos los brazos están ocupados" }]), ...libres.map((b) => ({ v: b, t: `${b} · libre` }))]} />
            <Campo label="Tanque de origen" value={f.tanque} onChange={set("tanque")} />
            <Campo label="Producto" value={f.producto} onChange={set("producto")} />
            <Campo label="Despachado por (operador)" requerido error={falta("operador")} value={f.operador} onChange={set("operador")} />
          </Panel>
        </div>
        <aside className="lado">
          <div className="panel lista-check">
            <h2>Lo pone el sistema</h2>
            <div><span className="suave">Guía N.º (consecutivo): </span><b className="mono">{g?.proximoNumero}</b></div>
            <div><span className="suave">Planta: </span>{g?.planta}</div>
            <div><span className="suave">Lugar de origen: </span>{g?.origen}</div>
            <div><span className="suave">Código cliente: </span>{f.codigo}</div>
            <div className="suave" style={{ fontSize: 12 }}>El número de guía se asigna al cerrar el despacho.</div>
          </div>
          <div className="consola" style={{ fontFamily: "inherit", fontSize: 13, lineHeight: 1.55 }}>
            <h2>Qué sigue</h2>
            Queda una orden abierta en el brazo. Cuando el DL8000 cierre la transacción, el programa le pega la medición y el despacho pasa a "Por cerrar".
          </div>
        </aside>
      </div>
    </>
  );
}
