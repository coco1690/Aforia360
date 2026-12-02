import { useState } from "react";
import { useApp } from "@/store";
import simbolo from "@/assets/aforia-simbolo.svg";

const limpiarError = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

/** Ventana para instalar una versión nueva desde el programa (solo administrador). */
export function Actualizacion() {
  const { actualizacion: a, estados } = useApp();
  const [error, setError] = useState("");
  if (!a?.nueva) return null;
  const cerrar = () => useApp.setState({ verActualizacion: false });
  const enCurso = estados.filter((e) => e.despacho && (e.despacho.estado === "abierto" || e.despacho.estado === "medido"));
  const ocupado = a.estado === "descargando" || a.estado === "instalando";

  const instalar = async () => {
    setError("");
    if (enCurso.length && !confirm(`Hay ${enCurso.length} despacho(s) sin cerrar (${enCurso.map((e) => e.brazo).join(", ")}). Quedan guardados y siguen al volver a abrir, pero mientras se instala no se lee ningún brazo. ¿Actualizar ahora?`)) return;
    try { await window.api.actualizacion.instalar(); } catch (e) { setError(limpiarError(e)); }
  };

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && !ocupado && cerrar()}>
      <div className="modal activacion">
        <div className="act-cab"><img src={simbolo} alt="" /><b>Actualizar Aforia 360</b></div>
        <dl className="act-dl">
          <dt>Instalada</dt><dd>{a.instalada}</dd>
          <dt>Nueva</dt><dd><b>{a.nueva.version}</b>{a.nueva.tamanoMb ? ` · ${Math.round(a.nueva.tamanoMb)} MB` : ""}</dd>
          {a.nueva.notas && <><dt>Cambios</dt><dd style={{ whiteSpace: "pre-line" }}>{a.nueva.notas}</dd></>}
        </dl>
        <p className="suave act-p">El historial, la configuración y la licencia se conservan. Antes de instalar se guarda una copia de la base de datos. Windows pedirá permiso; el programa se cierra unos segundos y vuelve a abrir solo.</p>
        {a.estado === "descargando" && (
          <div className="act-barra" role="progressbar" aria-valuenow={a.progreso ?? 0}><div style={{ width: `${a.progreso ?? 0}%` }} /><span>Descargando… {a.progreso ?? 0} %</span></div>
        )}
        {a.estado === "instalando" && <div className="suave act-p"><b>Instalando…</b> el programa se cerrará en un momento.</div>}
        {(error || a.error) && <div className="falta" role="alert">{error || a.error}</div>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button className="btn" disabled={ocupado} onClick={cerrar}>Más tarde</button>
          <button className="btn pri" disabled={ocupado} onClick={instalar}>{a.estado === "descargando" ? "Descargando…" : a.estado === "instalando" ? "Instalando…" : "Descargar e instalar"}</button>
        </div>
      </div>
    </div>
  );
}
