import { useState, type FormEvent } from "react";
import type { EstadoLicencia } from "@shared/types";
import { useApp } from "@/store";
import simbolo from "@/assets/aforia-simbolo.svg";

const limpiarError = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
const fechaCO = (s: string | null | undefined) => (s ? new Date(`${s.slice(0, 10)}T12:00:00`).toLocaleDateString("es-CO") : "");

export const TEXTO_ESTADO: Record<EstadoLicencia["estado"], string> = {
  activa: "Licencia activa",
  sin_licencia: "Este equipo necesita una licencia.",
  vencida: "La licencia de este equipo venció.",
  revocada: "La licencia de este equipo ya no es válida.",
  otro_equipo: "El archivo de licencia es de otro equipo.",
  invalida: "El archivo de licencia no es válido.",
};

/** Ventana de activación de la licencia del equipo (también muestra la licencia activa). */
export function Activacion() {
  const { licencia } = useApp();
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  if (!licencia) return null;
  const cerrar = () => useApp.setState({ verActivacion: false });
  const listo = (e: EstadoLicencia) => { useApp.setState({ licencia: e }); useApp.getState().avisar(`Licencia activada: ${e.datos?.cliente} · ${e.datos?.sitio}`); };

  const activar = async (ev: FormEvent) => {
    ev.preventDefault(); setError("");
    if (!/^AF360-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(clave.trim().toUpperCase())) return setError("La clave tiene la forma AF360-XXXX-XXXX-XXXX");
    setTrabajando(true);
    try { listo(await window.api.licencia.activar(clave)); setClave(""); } catch (e) { setError(limpiarError(e)); } finally { setTrabajando(false); }
  };
  const archivo = async () => {
    setError("");
    try { const e = await window.api.licencia.cargarArchivo(); if (e) listo(e); } catch (e) { setError(limpiarError(e)); }
  };
  const verificar = async () => {
    setTrabajando(true);
    try { useApp.setState({ licencia: await window.api.licencia.verificar() }); useApp.getState().avisar("Licencia verificada"); } catch (e) { setError(limpiarError(e)); } finally { setTrabajando(false); }
  };
  const copiar = async () => { await window.api.licencia.copiarCodigo(); setCopiado(true); setTimeout(() => setCopiado(false), 2000); };
  const d = licencia.datos;
  const activa = licencia.estado === "activa";

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && cerrar()}>
      <div className="modal activacion">
        <div className="act-cab"><img src={simbolo} alt="" /><b>{activa ? "Licencia de Aforia 360" : "Activar Aforia 360"}</b></div>

        {activa && d ? (
          <>
            <dl className="act-dl">
              <dt>Cliente</dt><dd>{d.cliente}</dd>
              <dt>Sitio</dt><dd>{d.sitio}</dd>
              <dt>Vence</dt><dd>{d.vence ? fechaCO(d.vence) : "No vence"}</dd>
              <dt>Brazos</dt><dd>hasta {d.brazosMax}</dd>
              <dt>Clave</dt><dd className="mono">{d.clave}</dd>
              <dt>Verificada</dt><dd>{licencia.verificada ? new Date(licencia.verificada).toLocaleString("es-CO") : "—"}</dd>
            </dl>
            <div className="act-cod"><span className="suave">Código de este equipo</span><div className="mono">{licencia.codigo}</div></div>
          </>
        ) : (
          <>
            <p className="suave act-p">{TEXTO_ESTADO[licencia.estado]} {licencia.mensaje ? `(${licencia.mensaje}). ` : ""}Envíe el código de equipo a Novura o actívelo en línea con su clave.</p>
            <div className="act-cod"><span className="suave">Código de este equipo</span>
              <div className="mono">{licencia.codigo}<button type="button" className="act-copiar" onClick={copiar}>{copiado ? "Copiado ✓" : "Copiar"}</button></div></div>
            <form onSubmit={activar} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="campo"><span>Clave de licencia</span>
                <input className="mono" placeholder="AF360-XXXX-XXXX-XXXX" maxLength={20} value={clave} onChange={(e) => setClave(e.target.value.toUpperCase())} autoFocus /></label>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn pri" style={{ flex: 1 }} disabled={trabajando}>{trabajando ? "Activando…" : "Activar en línea"}</button>
                <button type="button" className="btn" style={{ flex: 1 }} onClick={archivo}>Cargar archivo .lic</button>
              </div>
            </form>
            <div className="suave act-nota">¿Este PC no tiene internet? En otro equipo entre a <b>aforia360.tech</b> › <i>Activar sin internet</i>, escriba la clave y este código, y cargue aquí el archivo .lic que descarga.</div>
          </>
        )}
        {error && <div className="falta" role="alert">{error}</div>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
          {activa && <button className="btn" disabled={trabajando} onClick={verificar}>{trabajando ? "Verificando…" : "Verificar ahora"}</button>}
          {activa && <button className="btn" onClick={archivo}>Cargar otro archivo .lic</button>}
          <button className="btn" onClick={cerrar}>{activa ? "Cerrar" : "Seguir en modo demostración"}</button>
        </div>
        {!activa && <div className="suave act-nota" style={{ marginTop: 6 }}>Sin licencia el programa abre en modo demostración y no lee los DL8000.</div>}
      </div>
    </div>
  );
}
