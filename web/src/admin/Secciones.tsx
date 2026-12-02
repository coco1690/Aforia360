import { useEffect, useState } from "react";
import { FUNCIONES, supabase } from "../supabase";
import { avisar, fecha, fechaHora, registrar } from "./ui";

// ---------------- Clientes ----------------
interface Cliente { id: string; nombre: string; nit: string | null; contacto: string | null; email: string | null; telefono: string | null; notas: string | null; creado: string }
const vacio = { nombre: "", nit: "", contacto: "", email: "", telefono: "", notas: "" };

export function Clientes() {
  const [lista, setLista] = useState<(Cliente & { licencias: { count: number }[] })[]>([]);
  const [edit, setEdit] = useState<(typeof vacio & { id?: string }) | null>(null);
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
      <div className="a-tabla"><table>
        <thead><tr><th>Cliente</th><th>NIT</th><th>Contacto</th><th>Correo</th><th>Teléfono</th><th>Licencias</th><th /></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={7} className="a-vacio">Aún no hay clientes</td></tr>}
          {lista.map((c) => (
            <tr key={c.id}><td><b>{c.nombre}</b></td><td>{c.nit ?? "—"}</td><td>{c.contacto ?? "—"}</td><td>{c.email ?? "—"}</td><td>{c.telefono ?? "—"}</td>
              <td>{c.licencias?.[0]?.count ?? 0}</td>
              <td><button className="a-btn ch" onClick={() => setEdit({ id: c.id, nombre: c.nombre, nit: c.nit ?? "", contacto: c.contacto ?? "", email: c.email ?? "", telefono: c.telefono ?? "", notas: c.notas ?? "" })}>Editar</button></td></tr>
          ))}
        </tbody>
      </table></div>
      {edit && (<>
        <div className="a-velo" onClick={() => setEdit(null)} />
        <div className="a-drawer">
          <h2>{edit.id ? "Editar cliente" : "Nuevo cliente"}</h2>
          <label className="a-f">Nombre o razón social<input value={edit.nombre} onChange={set("nombre")} /></label>
          <div className="a-fila"><label className="a-f">NIT<input value={edit.nit} onChange={set("nit")} /></label><label className="a-f">Teléfono<input value={edit.telefono} onChange={set("telefono")} /></label></div>
          <label className="a-f">Persona de contacto<input value={edit.contacto} onChange={set("contacto")} /></label>
          <label className="a-f">Correo<input type="email" value={edit.email} onChange={set("email")} /></label>
          <label className="a-f">Notas<textarea rows={3} value={edit.notas} onChange={set("notas")} /></label>
          <div className="a-acc"><button className="a-btn" onClick={() => setEdit(null)}>Cancelar</button><button className="a-btn pri" onClick={guardar}>Guardar</button></div>
        </div>
      </>)}
    </>
  );
}

// ---------------- Activaciones ----------------
export function Activaciones() {
  const [lista, setLista] = useState<{ id: string; codigo_equipo: string; metodo: string; nombre_equipo: string | null; version_app: string | null; activa: boolean; fecha: string; ultima_verificacion: string | null; licencias: { clave: string; sitio: string; clientes: { nombre: string } } }[]>([]);
  useEffect(() => {
    void supabase.from("activaciones").select("*, licencias(clave, sitio, clientes(nombre))").order("fecha", { ascending: false }).limit(300)
      .then(({ data, error }) => { if (error) avisar(error.message, true); setLista((data as typeof lista) ?? []); });
  }, []);
  return (
    <>
      <div className="a-cab"><div className="g"><h1>Activaciones</h1><div className="sub">Cada equipo que ha activado una licencia (últimas 300).</div></div></div>
      <div className="a-tabla"><table>
        <thead><tr><th>Fecha</th><th>Código de equipo</th><th>Nombre del PC</th><th>Licencia</th><th>Cliente · sitio</th><th>Método</th><th>Versión</th><th>Última verificación</th><th>Estado</th></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={9} className="a-vacio">Aún no hay activaciones</td></tr>}
          {lista.map((a) => (
            <tr key={a.id}><td>{fechaHora(a.fecha)}</td><td className="mono">{a.codigo_equipo}</td><td>{a.nombre_equipo ?? "—"}</td><td className="mono">{a.licencias?.clave}</td>
              <td>{a.licencias?.clientes?.nombre} · {a.licencias?.sitio}</td><td>{a.metodo === "archivo" ? "Archivo .lic" : "En línea"}</td><td>{a.version_app ?? "—"}</td>
              <td>{fechaHora(a.ultima_verificacion)}</td><td>{a.activa ? <span className="p v">Activo</span> : <span className="p g">Liberado</span>}</td></tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}

// ---------------- Versiones ----------------
interface Version { id: string; version: string; url: string; tamano_mb: number | null; notas: string | null; sha256: string | null; actual: boolean; publicada: string }
export function Versiones() {
  const [lista, setLista] = useState<Version[]>([]);
  const [f, setF] = useState({ version: "", url: "", tamano_mb: "", notas: "", sha256: "" });
  const cargar = async () => { const { data } = await supabase.from("versiones").select("*").order("publicada", { ascending: false }); setLista(data ?? []); };
  useEffect(() => { void cargar(); }, []);
  const hacerActual = async (id: string, version: string) => {
    // Solo una versión es la actual: se desmarca la anterior antes de marcar la nueva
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
        <div className="a-fila" style={{ gridTemplateColumns: "120px 1fr 110px 1fr auto", alignItems: "end" }}>
          <label className="a-f">Versión<input className="a-in" value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} placeholder="1.3.0" /></label>
          <label className="a-f">Enlace de descarga del instalador<input className="a-in" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…/Aforia-360-Setup-1.3.0.exe" /></label>
          <label className="a-f">Tamaño (MB)<input className="a-in" value={f.tamano_mb} onChange={(e) => setF({ ...f, tamano_mb: e.target.value })} /></label>
          <label className="a-f">Huella SHA-256 (opcional: el programa la verifica antes de instalar)<input className="a-in" style={{ fontFamily: "Consolas, monospace" }} value={f.sha256} onChange={(e) => setF({ ...f, sha256: e.target.value })} placeholder="64 caracteres" /></label>
          <label className="a-f">Notas<input className="a-in" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Qué cambió" /></label>
          <button className="a-btn pri" onClick={agregar}>Publicar</button>
        </div>
      </div>
      <div className="a-tabla"><table>
        <thead><tr><th>Versión</th><th>Publicada</th><th>Tamaño</th><th>Notas</th><th>Enlace</th><th /></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={6} className="a-vacio">Aún no hay versiones publicadas</td></tr>}
          {lista.map((v) => (
            <tr key={v.id}><td><b>{v.version}</b> {v.actual && <span className="p v">Actual</span>}</td><td>{fecha(v.publicada)}</td><td>{v.tamano_mb ? `${v.tamano_mb} MB` : "—"}</td><td>{v.notas ?? "—"}</td>
              <td><a href={v.url} target="_blank" rel="noreferrer">Abrir</a></td>
              <td>{!v.actual && <button className="a-btn ch" onClick={() => hacerActual(v.id, v.version)}>Marcar como actual</button>}</td></tr>
          ))}
        </tbody>
      </table></div>
      <div className="suave" style={{ fontSize: 12.5 }}>El botón de descarga de la landing pasa por <span className="mono">{FUNCIONES}/descargar</span>, que cuenta la descarga y redirige a este enlace.</div>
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
  const [lista, setLista] = useState<{ id: number; fecha: string; actor: string; accion: string; detalle: Record<string, unknown> | null; licencias: { clave: string } | null }[]>([]);
  useEffect(() => {
    void supabase.from("bitacora").select("id, fecha, actor, accion, detalle, licencias(clave)").order("fecha", { ascending: false }).limit(300)
      .then(({ data }) => setLista((data as unknown as typeof lista) ?? []));
  }, []);
  return (
    <>
      <div className="a-cab"><div className="g"><h1>Bitácora</h1><div className="sub">Todo lo que se hizo en el panel y cada activación (últimos 300 registros).</div></div></div>
      <div className="a-tabla"><table>
        <thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Licencia</th><th>Detalle</th></tr></thead>
        <tbody>
          {lista.length === 0 && <tr><td colSpan={5} className="a-vacio">Sin registros</td></tr>}
          {lista.map((b) => (
            <tr key={b.id}><td>{fechaHora(b.fecha)}</td><td>{b.actor}</td><td>{ACCIONES[b.accion] ?? b.accion}</td><td className="mono">{b.licencias?.clave ?? "—"}</td>
              <td className="suave" style={{ fontSize: 12.5 }}>{b.detalle ? Object.entries(b.detalle).map(([k, v]) => `${k}: ${String(v)}`).join(" · ") : "—"}</td></tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}
