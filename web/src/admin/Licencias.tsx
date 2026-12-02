import { useEffect, useMemo, useState } from "react";
import { supabase } from "../supabase";
import { useAcordeon, avisar, Cargador, confirmar, copiar, fecha, fechaHora, Panel, Pildora, registrar } from "./ui";

export interface LicEstado {
  id: string; clave: string; cliente_id: string; cliente: string; sitio: string; tipo: string; vence: string | null;
  brazos_max: number; equipos_max: number; revocada: boolean; notas: string | null; creada: string;
  equipos_activos: number; codigo_equipo: string | null; ultima_activacion: string | null; estado: string;
}
interface Cliente { id: string; nombre: string }
interface Activacion { id: string; codigo_equipo: string; metodo: string; nombre_equipo: string | null; version_app: string | null; activa: boolean; fecha: string; ultima_verificacion: string | null; liberada: string | null }

const enDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
/** "Dura 1 año", "Dura 6 años y 2 meses"… para revisar la fecha antes de crear. */
function duracion(vence: string) {
  const hoy = new Date(); const v = new Date(`${vence}T12:00:00`);
  const dias = Math.round((v.getTime() - hoy.getTime()) / 86400000);
  if (dias <= 0) return "⚠ La fecha ya pasó";
  if (dias < 60) return `Dura ${dias} días`;
  const meses = Math.round(dias / 30.44); const a = Math.floor(meses / 12), m = meses % 12;
  return `Dura ${a ? `${a} ${a === 1 ? "año" : "años"}` : ""}${a && m ? " y " : ""}${m ? `${m} ${m === 1 ? "mes" : "meses"}` : ""}`;
}
const unAnio = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); };

export function Licencias() {
  const [lics, setLics] = useState<LicEstado[]>([]);
  const [cargando, setCargando] = useState(true);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [descargas, setDescargas] = useState(0);
  const [texto, setTexto] = useState(""); const [estado, setEstado] = useState(""); const [cliente, setCliente] = useState("");
  const [nueva, setNueva] = useState(false);
  const [ver, setVer] = useState<LicEstado | null>(null);
  const ac = useAcordeon();

  const cargar = async () => {
    const [l, c, d] = await Promise.all([
      supabase.from("licencias_estado").select("*").order("creada", { ascending: false }),
      supabase.from("clientes").select("id, nombre").order("nombre"),
      supabase.from("descargas_30d").select("total").maybeSingle(),
    ]);
    if (l.error) avisar(l.error.message, true);
    setLics((l.data as LicEstado[]) ?? []); setClientes(c.data ?? []); setDescargas(d.data?.total ?? 0);
    setCargando(false);
  };
  useEffect(() => { void cargar(); }, []);

  const filtradas = useMemo(() => {
    const t = texto.trim().toUpperCase();
    return lics.filter((l) => (!estado || l.estado === estado) && (!cliente || l.cliente_id === cliente) &&
      (!t || [l.clave, l.cliente, l.sitio, l.codigo_equipo ?? ""].some((x) => x.toUpperCase().includes(t))));
  }, [lics, texto, estado, cliente]);
  const n = (e: string) => lics.filter((l) => l.estado === e).length;
  const pronto = lics.filter((l) => l.estado === "vence_pronto");
  const clientesActivos = new Set(lics.filter((l) => l.estado === "activa" || l.estado === "vence_pronto").map((l) => l.cliente_id)).size;

  return (
    <>
      <div className="a-cab">
        <div className="g"><h1>Licencias</h1><div className="sub">Una licencia = un equipo. Se activa en línea o con archivo .lic.</div></div>
        <button className="a-btn" onClick={() => exportar(filtradas)}>Exportar</button>
        <button className="a-btn pri" disabled={!clientes.length} title={clientes.length ? "" : "Cree primero un cliente"} onClick={() => setNueva(true)}>+ Nueva licencia</button>
      </div>
      <div className="a-kpis">
        <div className="a-k"><span>Activas</span><b>{n("activa") + n("vence_pronto")}</b><small>en {clientesActivos} {clientesActivos === 1 ? "cliente" : "clientes"}</small></div>
        <div className="a-k"><span>Sin activar</span><b>{n("sin_activar")}</b><small>clave emitida, falta el equipo</small></div>
        <div className="a-k"><span>Vencen en 30 días</span><b>{pronto.length}</b><small>{pronto[0] ? `${pronto[0].cliente} · ${pronto[0].sitio}` : "ninguna"}</small></div>
        <div className="a-k"><span>Descargas del instalador</span><b>{descargas}</b><small>últimos 30 días</small></div>
      </div>
      <div className="a-filtros">
        <input type="search" style={{ width: 320 }} placeholder="Buscar cliente, sitio, clave o código de equipo…" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <select value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Estado: Todos</option><option value="activa">Activa</option><option value="sin_activar">Sin activar</option>
          <option value="vence_pronto">Vence pronto</option><option value="vencida">Vencida</option><option value="revocada">Revocada</option>
        </select>
        <select value={cliente} onChange={(e) => setCliente(e.target.value)}>
          <option value="">Cliente: Todos</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>
      {cargando ? <Cargador texto="Cargando licencias…" /> : <div className="a-tabla tarjetas"><table>
        <thead><tr><th>Clave</th><th>Cliente · sitio</th><th>Código de equipo</th><th>Activación</th><th>Vence</th><th>Estado</th><th /></tr></thead>
        <tbody>
          {filtradas.length === 0 && <tr><td colSpan={7} className="a-vacio">{lics.length ? "Sin resultados" : "Aún no hay licencias. Cree un cliente y luego una licencia."}</td></tr>}
          {filtradas.map((l) => {
            const [met, f] = (l.ultima_activacion ?? "").split("|");
            return (
              <tr key={l.id} className={ac.clase(l.id, "clic")} onClick={() => ac.tocar(l.id, () => setVer(l))}>
                <td data-l="Clave" className="mono titulo">{l.clave}</td>
                <td data-l="Cliente" className="ancho resumen"><span><b>{l.cliente}</b> · {l.sitio}</span></td>
                <td data-l="Equipo" className="mono"><span>{l.codigo_equipo ?? <span className="suave">— sin equipo —</span>}{l.equipos_activos > 1 ? ` (+${l.equipos_activos - 1})` : ""}</span></td>
                <td data-l="Activación">{met ? `${met === "archivo" ? "Archivo .lic" : "En línea"} · ${fecha(f)}` : <span className="suave">—</span>}</td>
                <td data-l="Vence">{l.vence ? fecha(l.vence) : "Perpetua"}</td>
                <td data-l="Estado" className="esquina"><Pildora estado={l.estado} /></td>
                <td className="acc"><button className="a-btn ch" onClick={(e) => { e.stopPropagation(); setVer(l); }}>{l.estado === "vence_pronto" || l.estado === "vencida" ? "Renovar" : "Ver detalle"}</button></td>
              </tr>
            );
          })}
        </tbody>
      </table></div>}
      {nueva && <NuevaLicencia clientes={clientes} cerrar={() => setNueva(false)} creada={() => void cargar()} />}
      {ver && <Detalle lic={ver} cerrar={() => setVer(null)} cambio={async () => { await cargar(); }} />}
    </>
  );
}

function NuevaLicencia({ clientes, cerrar, creada }: { clientes: Cliente[]; cerrar: () => void; creada: () => void }) {
  const [f, setF] = useState({ cliente_id: clientes[0]?.id ?? "", sitio: "", tipo: "anual", vence: unAnio(), brazos_max: 6, equipos_max: 1, notas: "" });
  const [clave, setClave] = useState<string | null>(null);
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    const v = e.target.value;
    // Al cambiar el tipo se propone la fecha: anual = 1 año, prueba = 30 días
    if (k === "tipo") return setF({ ...f, tipo: v, vence: v === "prueba" ? enDias(30) : v === "anual" ? unAnio() : f.vence });
    setF({ ...f, [k]: v });
  };
  const crear = async () => {
    setError("");
    if (!f.sitio.trim()) return setError("Escriba el sitio o equipo");
    const { data, error } = await supabase.from("licencias").insert({
      cliente_id: f.cliente_id, sitio: f.sitio.trim(), tipo: f.tipo, vence: f.tipo === "perpetua" ? null : f.vence,
      brazos_max: Number(f.brazos_max), equipos_max: Number(f.equipos_max), notas: f.notas || null,
    }).select("id, clave").single();
    if (error) { setError(error.message); return avisar(error.message, true); }
    await registrar("licencia_creada", data.id, { sitio: f.sitio, tipo: f.tipo, vence: f.vence });
    setClave(data.clave); creada(); avisar("Licencia creada");
  };
  return (
    <Panel titulo="Nueva licencia" sub="Se genera una clave. El cliente la usa para activar un equipo." cerrar={cerrar}
      acciones={clave ? <button className="a-btn pri" onClick={cerrar}>Listo</button> : <><button className="a-btn" onClick={cerrar}>Cancelar</button><button className="a-btn pri" onClick={crear}>Crear licencia</button></>}>
        <label className="a-f">Cliente<select value={f.cliente_id} onChange={set("cliente_id")} disabled={!!clave}>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
        <label className="a-f">Sitio o equipo<input value={f.sitio} onChange={set("sitio")} placeholder="CPF1 · PC del cargadero" disabled={!!clave} /></label>
        <div className="a-fila">
          <label className="a-f">Tipo<select value={f.tipo} onChange={set("tipo")} disabled={!!clave}><option value="anual">Anual</option><option value="perpetua">Perpetua</option><option value="prueba">Prueba</option></select></label>
          <label className="a-f">Vence<input type="date" value={f.vence} onChange={set("vence")} disabled={!!clave || f.tipo === "perpetua"} />
            {f.tipo !== "perpetua" && f.vence && <small className="a-pista">{duracion(f.vence)}</small>}</label>
        </div>
        <div className="a-fila">
          <label className="a-f">Brazos máximos<input type="number" min={1} max={50} value={f.brazos_max} onChange={set("brazos_max")} disabled={!!clave} /></label>
          <label className="a-f">Equipos permitidos<input type="number" min={1} max={20} value={f.equipos_max} onChange={set("equipos_max")} disabled={!!clave} /></label>
        </div>
        <label className="a-f">Notas internas<textarea rows={3} value={f.notas} onChange={set("notas")} placeholder="Factura, forma de pago…" disabled={!!clave} /></label>
        {error && <div className="a-err">{error}</div>}
        {clave && <div className="a-res">Clave generada: <b className="k2">{clave}</b><br />Envíela al cliente. Queda <b>sin activar</b> hasta que la use en un equipo.
          <div style={{ marginTop: 8 }}><button className="a-btn ch" onClick={() => void copiar(clave, "Clave copiada")}>Copiar clave</button></div></div>}
    </Panel>
  );
}

function Detalle({ lic, cerrar, cambio }: { lic: LicEstado; cerrar: () => void; cambio: () => Promise<void> }) {
  const [acts, setActs] = useState<Activacion[]>([]);
  const [vence, setVence] = useState(lic.vence ?? unAnio());
  const [notas, setNotas] = useState(lic.notas ?? "");
  const cargar = async () => {
    const { data } = await supabase.from("activaciones").select("*").eq("licencia_id", lic.id).order("fecha", { ascending: false });
    setActs(data ?? []);
  };
  useEffect(() => { void cargar(); }, [lic.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const actualizar = async (cambios: Record<string, unknown>, accion: string, msg: string) => {
    const { error } = await supabase.from("licencias").update(cambios).eq("id", lic.id);
    if (error) return avisar(error.message, true);
    await registrar(accion, lic.id, cambios); avisar(msg); await cambio(); cerrar();
  };
  const liberar = async (a: Activacion) => {
    if (!(await confirmar("Liberar equipo", `El equipo ${a.codigo_equipo} deja de estar activado (en su próxima verificación en línea o al vencer su archivo) y la clave queda libre para otro equipo.`, { si: "Liberar", peligro: true }))) return;
    const { error } = await supabase.from("activaciones").update({ activa: false, liberada: new Date().toISOString() }).eq("id", a.id);
    if (error) return avisar(error.message, true);
    await registrar("equipo_liberado", lic.id, { codigo: a.codigo_equipo }); avisar("Equipo liberado"); await cargar(); await cambio();
  };

  return (
    <Panel titulo={<span className="mono" style={{ fontSize: 17 }}>{lic.clave}</span>} sub={`${lic.cliente} · ${lic.sitio}`} cerrar={cerrar}
      acciones={<>
        <button className="a-btn" onClick={() => void copiar(lic.clave, "Clave copiada")}>Copiar clave</button>
        {lic.revocada
          ? <button className="a-btn" onClick={() => actualizar({ revocada: false }, "licencia_reactivada", "Licencia reactivada")}>Reactivar</button>
          : <button className="a-btn pel" onClick={async () => (await confirmar("Revocar licencia", "No se podrá activar ni renovar en ningún equipo. Los equipos activos pasan a modo demostración en su próxima verificación en línea.", { si: "Revocar", peligro: true })) && actualizar({ revocada: true }, "licencia_revocada", "Licencia revocada")}>Revocar</button>}
      </>}>
        <div><Pildora estado={lic.estado} /></div>
        <dl className="a-dl">
          <dt>Tipo</dt><dd>{lic.tipo}</dd><dt>Vence</dt><dd>{lic.vence ? fecha(lic.vence) : "Perpetua"}</dd>
          <dt>Brazos máx.</dt><dd>{lic.brazos_max}</dd><dt>Equipos</dt><dd>{lic.equipos_activos} de {lic.equipos_max}</dd><dt>Creada</dt><dd>{fechaHora(lic.creada)}</dd>
        </dl>
        <div className="a-sec"><h3>Equipos</h3>
          {acts.length === 0 && <div className="suave">Aún no se ha activado en ningún equipo.</div>}
          {acts.map((a) => (
            <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              <div style={{ flex: 1 }}>
                <div className="mono">{a.codigo_equipo} {a.activa ? <span className="p v">Activo</span> : <span className="p g">Liberado</span>}</div>
                <div className="suave">{a.metodo === "archivo" ? "Archivo .lic" : "En línea"} · {fechaHora(a.fecha)}{a.nombre_equipo ? ` · ${a.nombre_equipo}` : ""}{a.version_app ? ` · v${a.version_app}` : ""}</div>
                {a.ultima_verificacion && <div className="suave">Última verificación: {fechaHora(a.ultima_verificacion)}</div>}
              </div>
              {a.activa && <button className="a-btn ch" onClick={() => liberar(a)}>Liberar</button>}
            </div>
          ))}
        </div>
        {lic.tipo !== "perpetua" && (
          <div className="a-sec"><h3>Renovar</h3>
            <div className="a-renovar">
              <input className="a-in" type="date" value={vence} onChange={(e) => setVence(e.target.value)} style={{ flex: 1 }} />
              <button className="a-btn pri" onClick={() => actualizar({ vence }, "licencia_renovada", "Vencimiento actualizado")}>Guardar fecha</button>
            </div>
            <div className="suave" style={{ fontSize: 12 }}>El cliente debe volver a activar (en línea o con un archivo nuevo) para que el programa tome la fecha nueva.</div>
          </div>
        )}
        <div className="a-sec"><h3>Notas internas</h3>
          <textarea className="a-in" rows={3} value={notas} onChange={(e) => setNotas(e.target.value)} />
          <button className="a-btn ch" style={{ alignSelf: "flex-start" }} onClick={() => actualizar({ notas: notas || null }, "notas_editadas", "Notas guardadas")}>Guardar notas</button>
        </div>
    </Panel>
  );
}

function exportar(lics: LicEstado[]) {
  const filas = [["Clave", "Cliente", "Sitio", "Tipo", "Vence", "Estado", "Código de equipo", "Brazos máx."],
    ...lics.map((l) => [l.clave, l.cliente, l.sitio, l.tipo, l.vence ?? "", l.estado, l.codigo_equipo ?? "", String(l.brazos_max)])];
  const csv = "﻿" + filas.map((f) => f.map((x) => `"${x.replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "licencias-aforia360.csv"; a.click();
  avisar(`Exportadas ${lics.length} licencias`);
}
