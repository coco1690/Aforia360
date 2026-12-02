import { useState, type FormEvent } from "react";
import { useApp } from "@/store";

/** Diálogo para entrar como administrador (o crear la clave la primera vez). */
export function AccesoAdmin() {
  const { tieneClave, refrescarAdmin, ir } = useApp();
  const [clave, setClave] = useState("");
  const [clave2, setClave2] = useState("");
  const [error, setError] = useState("");
  const cerrar = () => useApp.setState({ pedirClave: false });

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      if (!tieneClave) {
        if (clave.length < 6) return setError("Use al menos 6 caracteres");
        if (clave !== clave2) return setError("Las claves no coinciden");
        await window.api.admin.crearClave(clave);
      } else if (!(await window.api.admin.entrar(clave))) {
        setClave("");
        return setError("Clave incorrecta");
      }
      await refrescarAdmin();
      cerrar();
      ir({ v: "config" });
    } catch (err) {
      setError((err as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ""));
    }
  };

  return (
    <div className="modal-fondo" onMouseDown={(e) => e.target === e.currentTarget && cerrar()}>
      <form className="modal" style={{ width: 380, display: "flex", flexDirection: "column", gap: 12 }} onSubmit={enviar}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{tieneClave ? "Acceso de administrador" : "Crear clave de administrador"}</h2>
        <div className="suave" style={{ fontSize: 13 }}>
          {tieneClave
            ? "Configuración y Mapa de registros solo los usa el administrador."
            : "Es la primera vez. Defina la clave que protegerá la configuración y el mapa de registros. Guárdela en un lugar seguro."}
        </div>
        <label className="campo"><span>Clave</span>
          <input type="password" autoFocus value={clave} onChange={(e) => setClave(e.target.value)} /></label>
        {!tieneClave && (
          <label className="campo"><span>Repetir clave</span>
            <input type="password" value={clave2} onChange={(e) => setClave2(e.target.value)} /></label>
        )}
        {error && <div className="falta" role="alert">{error}</div>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={cerrar}>Cancelar</button>
          <button type="submit" className="btn pri">{tieneClave ? "Entrar" : "Crear clave y entrar"}</button>
        </div>
      </form>
    </div>
  );
}
