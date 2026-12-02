import { useEffect, type ReactNode } from "react";
import { useApp, type Vista } from "./store";
import { EnVivo } from "./pages/EnVivo";
import { Despachos, NuevoDespachoForm } from "./pages/Despachos";
import { Cierre } from "./pages/Cierre";
import { Historial } from "./pages/Historial";
import { Configuracion } from "./pages/Configuracion";
import { MapaRegistros } from "./pages/MapaRegistros";
import { GuiaImpresion } from "./pages/GuiaImpresion";
import { AccesoAdmin } from "./components/AccesoAdmin";
import { Activacion } from "./components/Activacion";
import { Actualizacion } from "./components/Actualizacion";
import logoLateral from "./assets/aforia-lateral.svg";

const ic = (d: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{d}</svg>
);
const ICONOS = {
  vivo: ic(<><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>),
  despachos: ic(<><path d="M1 7h13v9H1z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="5.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></>),
  guia: ic(<><path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></>),
  historial: ic(<><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 3" /></>),
  mapa: ic(<><path d="M3 6h18M3 12h18M3 18h18" /><path d="M8 3v18" /></>),
  candado: ic(<><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>),
  config: ic(<><circle cx="12" cy="12" r="3" /><path d="M12 1v4M12 19v4M4.2 4.2l2.8 2.8M17 17l2.8 2.8M1 12h4M19 12h4M4.2 19.8 7 17M17 7l2.8-2.8" /></>),
};

export default function App() {
  const { vista, ir, iniciar, estados, pausado, toast, admin, pedirClave, refrescarAdmin, licencia, verActivacion, actualizacion, verActualizacion } = useApp();
  const demo = !!licencia && licencia.estado !== "activa";
  useEffect(() => iniciar(), [iniciar]);

  const porCerrar = estados.filter((e) => e.despacho?.estado === "medido").length;
  const item = (v: Vista["v"], txt: string, icono: ReactNode, badge?: number) => {
    const on = vista.v === v || (v === "despachos" && (vista.v === "nuevo" || vista.v === "cierre"));
    return (
      <button className={`nav ${on ? "on" : ""}`} onClick={() => ir({ v } as Vista)}>
        {icono}{txt}{badge ? <span className="badge">{badge}</span> : null}
      </button>
    );
  };

  return (
    <div className="app app-pantalla">
      <aside className="lateral">
        <div className="marca" title="Aforia 360"><img src={logoLateral} alt="Aforia 360" /></div>
        {item("vivo", "En vivo", ICONOS.vivo)}
        {item("despachos", "Despachos y guías", ICONOS.despachos, porCerrar)}
        {item("guia", "Guía e impresión", ICONOS.guia)}
        {item("historial", "Historial", ICONOS.historial)}
        {admin && (
          <>
            <div style={{ margin: "14px 12px 4px", fontSize: 11, letterSpacing: ".08em", color: "#93a097" }}>ADMINISTRADOR</div>
            {item("config", "Configuración", ICONOS.config)}
            {item("mapa", "Mapa de registros", ICONOS.mapa)}
          </>
        )}
        <button className="nav" style={{ marginTop: 10, color: admin ? "#f0b35a" : "#93a097" }}
          onClick={async () => { if (admin) { await window.api.admin.salir(); await refrescarAdmin(); ir({ v: "vivo" }); } else useApp.setState({ pedirClave: true }); }}>
          {ICONOS.candado}{admin ? "Salir de administrador" : "Administrador"}
        </button>
        <div className="pie-lateral">
          <div style={{ color: "#fff" }}><span className={`punto ${pausado || demo ? "off" : ""}`} />{demo ? "Modo demostración" : pausado ? "Monitor en pausa" : "Monitor activo"}</div>
          {/* La licencia solo la ve el administrador (y solo su vencimiento); sin licencia, cualquiera puede activarla */}
          {demo ? (
            <button className="pie-licencia" onClick={() => useApp.setState({ verActivacion: true })}><span style={{ color: "#f0b35a" }}>Activar licencia</span></button>
          ) : admin && licencia?.datos ? (
            <button className="pie-licencia" onClick={() => useApp.setState({ verActivacion: true })}>
              {licencia.datos.vence ? `Licencia vence ${new Date(`${licencia.datos.vence}T12:00:00`).toLocaleDateString("es-CO")}` : "Licencia sin vencimiento"}
            </button>
          ) : null}
          <div>Versión {__VERSION__}</div>
          {admin && actualizacion && actualizacion.estado !== "al_dia" && actualizacion.nueva && (
            <button className="pie-licencia" style={{ color: "#86E3BA" }} onClick={() => useApp.setState({ verActualizacion: true })}>
              {actualizacion.estado === "descargando" ? `Descargando ${actualizacion.nueva.version}… ${actualizacion.progreso ?? 0} %` : `Actualizar a ${actualizacion.nueva.version}`}
            </button>
          )}
          <div style={{ color: "#93a097", fontSize: 11 }}>Creado por Diego Rodríguez</div>
        </div>
      </aside>
      <main className={`contenido ${clase(vista.v)}`}>
        {demo && (
          <div className="banda-demo" role="status">
            <b>Modo demostración.</b> {licencia?.estado === "sin_licencia" ? "Este equipo no tiene licencia" : licencia?.mensaje ?? "La licencia no es válida"}: no se leen los DL8000.
            <button className="btn chico" onClick={() => useApp.setState({ verActivacion: true })}>Activar licencia</button>
          </div>
        )}
        {vista.v === "vivo" && <EnVivo />}
        {vista.v === "despachos" && <Despachos />}
        {vista.v === "nuevo" && <NuevoDespachoForm brazo={vista.brazo} />}
        {vista.v === "cierre" && <Cierre id={vista.id} />}
        {vista.v === "guia" && <GuiaImpresion />}
        {vista.v === "historial" && <Historial />}
        {vista.v === "config" && admin && <Configuracion />}
        {vista.v === "mapa" && admin && <MapaRegistros />}
      </main>
      {pedirClave && <AccesoAdmin />}
      {verActivacion && (demo || admin) && <Activacion />}
      {verActualizacion && admin && <Actualizacion />}
      {toast && <div className={`toast ${toast.error ? "error" : ""}`} role="status">{toast.texto}</div>}
    </div>
  );
}

/** Clase de la pantalla: todas se ajustan al alto del monitor, cada una con su distribución. */
function clase(v: Vista["v"]): string {
  switch (v) {
    case "vivo": return "envivo";
    case "config": return "cfg";
    case "despachos": return "pantalla despachos";
    case "historial": return "pantalla historial";
    case "mapa": return "pantalla mapa";
    case "guia": return "pantalla guia";
    default: return "pantalla";
  }
}
