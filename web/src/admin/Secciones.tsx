import { useEffect, useState } from "react";
import { FUNCIONES, supabase } from "../supabase";
import { useAcordeon, avisar, Cargador, confirmar, fecha, fechaHora, Panel, registrar } from "./ui";

// ---------------- Clientes ----------------
interface Cliente { id: string; nombre: string; nit: string | null; contacto: string | null; email: string | null; telefono: string | null; notas: string | null; creado: string }
const vacio = { nombre: "", nit: "", contacto: "", email: "", telefono: "", notas: "" };

export function Clientes() {
  const [lista, setLista] = useState<(Cliente & { licencias: { count: number }[] })[] | null>(null);
  const [edit, setEdit] = useState<(typeof vacio & { id?: string }) | null>(null);
  const ac = useAcordeon();
  const cargar = async () => {
    const { data, error } = await supabase.from("clientes").select("*, licencias(count)").order("nombre");
    if (error) avisar(error.message, true);
    setLista((data as typeof lista) ?? []);
  };
  useEffect(() => { void cargar(); }, []);
  const guardar = async () => {
    if (!edit?.nombre.trim()) return avisar("Escriba el nombre del cliente", true);
    const v = { nombre: edit.nombre.trim(), nit: edit.nit || null, contacto: edit.contacto || null, email: edit.email || null, telefono: edit.telefono || null, notas: edit.notas || null };
    const { error } = edit.id ? await supabase.from("clientes").update(v).eq("id", edit.id) : await supabase.from("clientes").insert(v);
    if (error) return avisar(error.message, true);
    await registrar(edit.id ? "cliente_editado" : "cliente_creado", null, { nombre: v.nombre });
    avisar("Cliente guardado"); setEdit(null); void cargar();
  };
  const set = (k: keyof typeof vacio) => (e: { target: { value: string } }) => edit && setEdit({ ...edit, [k]: e.target.value });
  return (
    <>
      <div className="a-cab"><div className="g"><h1>Clientes</h1><div className="sub">Empresas a las que se les emiten licencias.</div></div>
        <button className="a-btn pri" onClick={() => setEdit({ ...vacio })}>+ Nuevo cliente</button></div>
      {!lista ? <Cargador texto="Cargando clientes…" /> : <div className="a-tabla tarjetas"><table>
        <thead><tr><th>Cliente</th><th>NIT</th><th>Contacto</th><th>Correo</th><th>Teléfono</th><th>Licencias</th><th /></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={7} className="a-vacio">Aún no hay clientes</td></tr>}
          {lista.map((c) => (
            <tr key={c.id} className={ac.clase(c.id, "clic")} onClick={() => ac.tocar(c.id, () => setEdit({ id: c.id, nombre: c.nombre, nit: c.nit ?? "", contacto: c.contacto ?? "", email: c.email ?? "", telefono: c.telefono ?? "", notas: c.notas ?? "" }))}><td data-l="Cliente" className="titulo"><b>{c.nombre}</b></td><td data-l="NIT">{c.nit ?? "—"}</td><td data-l="Contacto" className="resumen">{c.contacto ?? "—"}</td><td data-l="Correo" className="ancho">{c.email ?? "—"}</td><td data-l="Teléfono">{c.telefono ?? "—"}</td>
              <td data-l="Licencias">{c.licencias?.[0]?.count ?? 0}</td>
              <td className="acc"><button className="a-btn ch" onClick={(e) => { e.stopPropagation(); setEdit({ id: c.id, nombre: c.nombre, nit: c.nit ?? "", contacto: c.contacto ?? "", email: c.email ?? "", telefono: c.telefono ?? "", notas: c.notas ?? "" }); }}>Editar</button></td></tr>
          ))}
        </tbody>
      </table></div>}
      {edit && (
        <Panel titulo={edit.id ? "Editar cliente" : "Nuevo cliente"} cerrar={() => setEdit(null)}
          acciones={<><button className="a-btn" onClick={() => setEdit(null)}>Cancelar</button><button className="a-btn pri" onClick={guardar}>Guardar</button></>}>
          <label className="a-f">Nombre o razón social<input value={edit.nombre} onChange={set("nombre")} /></label>
          <div className="a-fila"><label className="a-f">NIT<input value={edit.nit} onChange={set("nit")} /></label><label className="a-f">Teléfono<input type="tel" inputMode="tel" value={edit.telefono} onChange={set("telefono")} /></label></div>
          <label className="a-f">Persona de contacto<input value={edit.contacto} onChange={set("contacto")} /></label>
          <label className="a-f">Correo<input type="email" inputMode="email" autoCapitalize="none" value={edit.email} onChange={set("email")} /></label>
          <label className="a-f">Notas<textarea rows={3} value={edit.notas} onChange={set("notas")} /></label>
        </Panel>
      )}
    </>
  );
}

// ---------------- Activaciones ----------------
export function Activaciones() {
  const ac = useAcordeon();
  const [lista, setLista] = useState<{ id: string; codigo_equipo: string; metodo: string; nombre_equipo: string | null; version_app: string | null; activa: boolean; fecha: string; ultima_verificacion: string | null; licencias: { clave: string; sitio: string; clientes: { nombre: string } } }[] | null>(null);
  useEffect(() => {
    void supabase.from("activaciones").select("*, licencias(clave, sitio, clientes(nombre))").order("fecha", { ascending: false }).limit(300)
      .then(({ data, error }) => { if (error) avisar(error.message, true); setLista((data as typeof lista) ?? []); });
  }, []);
  return (
    <>
      <div className="a-cab"><div className="g"><h1>Activaciones</h1><div className="sub">Cada equipo que ha activado una licencia (últimas 300).</div></div></div>
      {!lista ? <Cargador texto="Cargando activaciones…" /> : <div className="a-tabla tarjetas"><table>
        <thead><tr><th>Fecha</th><th>Código de equipo</th><th>Nombre del PC</th><th>Licencia</th><th>Cliente · sitio</th><th>Método</th><th>Versión</th><th>Última verificación</th><th>Estado</th></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={9} className="a-vacio">Aún no hay activaciones</td></tr>}
          {lista.map((a) => (
            <tr key={a.id} className={ac.clase(a.id)} onClick={() => ac.tocar(a.id)}><td data-l="Fecha">{fechaHora(a.fecha)}</td><td data-l="Equipo" className="mono titulo">{a.codigo_equipo}</td><td data-l="Nombre del PC">{a.nombre_equipo ?? "—"}</td><td data-l="Licencia" className="mono">{a.licencias?.clave}</td>
              <td data-l="Cliente" className="ancho resumen">{a.licencias?.clientes?.nombre} · {a.licencias?.sitio}</td><td data-l="Método">{a.metodo === "archivo" ? "Archivo .lic" : "En línea"}</td><td data-l="Versión">{a.version_app ?? "—"}</td>
              <td data-l="Verificada">{fechaHora(a.ultima_verificacion)}</td><td data-l="Estado" className="esquina">{a.activa ? <span className="p v">Activo</span> : <span className="p g">Liberado</span>}</td></tr>
          ))}
        </tbody>
      </table></div>}
    </>
  );
}

// ---------------- Versiones ----------------
interface Version { id: string; version: string; url: string; tamano_mb: number | null; notas: string | null; sha256: string | null; actual: boolean; publicada: string }
export function Versiones() {
  const [lista, setLista] = useState<Version[] | null>(null);
  const ac = useAcordeon();
  const [f, setF] = useState({ version: "", url: "", tamano_mb: "", notas: "", sha256: "" });
  const cargar = async () => { const { data } = await supabase.from("versiones").select("*").order("publicada", { ascending: false }); setLista(data ?? []); };
  useEffect(() => { void cargar(); }, []);
  const hacerActual = async (id: string, version: string) => {
    // Solo una versión es la actual: se desmarca la anterior antes de marcar la nueva
    if (!(await confirmar("Publicar versión", `La página y los programas instalados ofrecerán la versión ${version} como la actual.`, { si: "Publicar" }))) return;
    const a = await supabase.from("versiones").update({ actual: false }).eq("actual", true);
    if (a.error) return avisar(a.error.message, true);
    const b = await supabase.from("versiones").update({ actual: true }).eq("id", id);
    if (b.error) return avisar(b.error.message, true);
    await registrar("version_publicada", null, { version }); avisar(`Versión ${version} publicada en la landing`); void cargar();
  };
  const agregar = async () => {
    if (!/^\d+\.\d+\.\d+$/.test(f.version.trim())) return avisar("Versión con formato 1.3.0", true);
    if (f.sha256.trim() && !/^[0-9a-fA-F]{64}$/.test(f.sha256.trim())) return avisar("La huella SHA-256 debe tener 64 caracteres hexadecimales", true);
    if (!/^https:\/\//.test(f.url.trim())) return avisar("El enlace debe empezar por https://", true);
    const { data, error } = await supabase.from("versiones").insert({ version: f.version.trim(), url: f.url.trim(), tamano_mb: f.tamano_mb ? Number(f.tamano_mb) : null, notas: f.notas || null, sha256: f.sha256.trim().toLowerCase() || null }).select("id").single();
    if (error) return avisar(error.message, true);
    setF({ version: "", url: "", tamano_mb: "", notas: "", sha256: "" });
    await hacerActual(data.id, f.version.trim());
  };
  return (
    <>
      <div className="a-cab"><div className="g"><h1>Versiones e instalador</h1><div className="sub">La versión marcada como actual es la que descarga la landing.</div></div></div>
      <div className="a-tabla" style={{ padding: 16 }}>
        <div className="a-form-version">
          <label className="a-f">Versión<input className="a-in" inputMode="decimal" value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} placeholder="1.3.0" /></label>
          <label className="a-f ancho">Enlace de descarga del instalador<input className="a-in" type="url" inputMode="url" autoCapitalize="none" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…/Aforia-360-Setup-1.3.0.exe" /></label>
          <label className="a-f">Tamaño (MB)<input className="a-in" inputMode="decimal" value={f.tamano_mb} onChange={(e) => setF({ ...f, tamano_mb: e.target.value })} /></label>
          <label className="a-f ancho">Huella SHA-256 (opcional: el programa la verifica antes de instalar)<input autoCapitalize="none" className="a-in" style={{ fontFamily: "Consolas, monospace" }} value={f.sha256} onChange={(e) => setF({ ...f, sha256: e.target.value })} placeholder="64 caracteres" /></label>
          <label className="a-f ancho">Notas<input className="a-in" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Qué cambió" /></label>
          <button className="a-btn pri" onClick={agregar}>Publicar</button>
        </div>
      </div>
      {!lista ? <Cargador texto="Cargando versiones…" /> : <div className="a-tabla tarjetas"><table>
        <thead><tr><th>Versión</th><th>Publicada</th><th>Tamaño</th><th>Notas</th><th>Enlace</th><th /></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={6} className="a-vacio">Aún no hay versiones publicadas</td></tr>}
          {lista.map((v) => (
            <tr key={v.id} className={ac.clase(v.id)} onClick={() => ac.tocar(v.id)}><td data-l="Versión" className="titulo"><b>{v.version}</b> {v.actual && <span className="p v">Actual</span>}</td><td data-l="Publicada" className="resumen">{fecha(v.publicada)}</td><td data-l="Tamaño">{v.tamano_mb ? `${v.tamano_mb} MB` : "—"}</td><td data-l="Notas" className="ancho">{v.notas ?? "—"}</td>
              <td data-l="Enlace"><a onClick={(e) => e.stopPropagation()} href={v.url} target="_blank" rel="noreferrer">Abrir</a></td>
              <td className="acc">{!v.actual && <button className="a-btn ch" onClick={(e) => { e.stopPropagation(); void hacerActual(v.id, v.version); }}>Marcar como actual</button>}</td></tr>
          ))}
        </tbody>
      </table></div>}
      <div className="suave" style={{ fontSize: 12.5, overflowWrap: "anywhere" }}>El botón de descarga de la landing pasa por <span className="mono">{FUNCIONES}/descargar</span>, que cuenta la descarga y redirige a este enlace.</div>
    </>
  );
}

// ---------------- Bitácora ----------------
const ACCIONES: Record<string, string> = {
  activacion: "Activación de equipo", licencia_creada: "Licencia creada", licencia_renovada: "Licencia renovada", licencia_revocada: "Licencia revocada",
  licencia_reactivada: "Licencia reactivada", equipo_liberado: "Equipo liberado", notas_editadas: "Notas editadas", cliente_creado: "Cliente creado",
  cliente_editado: "Cliente editado", version_publicada: "Versión publicada",
};
export function Bitacora() {
  const ac = useAcordeon();
  const [lista, setLista] = useState<{ id: number; fecha: string; actor: string; accion: string; detalle: Record<string, unknown> | null; licencias: { clave: string } | null }[] | null>(null);
  useEffect(() => {
    void supabase.from("bitacora").select("id, fecha, actor, accion, detalle, licencias(clave)").order("fecha", { ascending: false }).limit(300)
      .then(({ data, error }) => { if (error) avisar(error.message, true); setLista((data as unknown as typeof lista) ?? []); });
  }, []);
  return (
    <>
      <div className="a-cab"><div className="g"><h1>Bitácora</h1><div className="sub">Todo lo que se hizo en el panel y cada activación (últimos 300 registros).</div></div></div>
      {!lista ? <Cargador texto="Cargando bitácora…" /> : <div className="a-tabla tarjetas"><table>
        <thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Licencia</th><th>Detalle</th></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={5} className="a-vacio">Sin registros</td></tr>}
          {lista.map((b) => (
            <tr key={b.id} className={ac.clase(b.id)} onClick={() => ac.tocar(b.id)}><td data-l="Fecha" className="resumen">{fechaHora(b.fecha)}</td><td data-l="Quién">{b.actor}</td><td data-l="Acción" className="titulo">{ACCIONES[b.accion] ?? b.accion}</td><td data-l="Licencia" className="mono">{b.licencias?.clave ?? "—"}</td>
              <td data-l="Detalle" className="suave ancho" style={{ fontSize: 12.5 }}>{b.detalle ? Object.entries(b.detalle).map(([k, v]) => `${k}: ${String(v)}`).join(" · ") : "—"}</td></tr>
          ))}
        </tbody>
      </table></div>}
    </>
  );
}
