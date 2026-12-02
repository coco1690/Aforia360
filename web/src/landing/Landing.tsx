import { useEffect, useState, type ReactNode } from "react";
import { FUNCIONES, supabase } from "../supabase";
import "./landing.css";

interface Version { version: string; tamano_mb: number | null; notas: string | null; publicada: string }

const SOPORTE = "soporte@aforia360.tech";
const RE_CLAVE = /^AF360-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const RE_CODIGO = /^AF36-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

const Ic = ({ d }: { d: ReactNode }) => (
  <div className="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg></div>
);

export function Landing() {
  const [ver, setVer] = useState<Version | null>(null);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    void supabase.from("versiones").select("version, tamano_mb, notas, publicada").eq("actual", true).maybeSingle().then(({ data }) => setVer(data));
  }, []);
  const descargar = `${FUNCIONES}/descargar`;
  const fecha = ver ? new Date(ver.publicada).toLocaleDateString("es-CO") : "";

  return (
    <>
      <nav className={`l-nav ${menu ? "abierto" : ""}`}><div className="l-wrap">
        <a href="#" className="l-logo" onClick={() => setMenu(false)}><img src="/logo-blanco.svg" alt="Aforia 360" /></a><div className="sp" />
        <div className="l-links" onClick={() => setMenu(false)}>
          <a href="#funciones">Funciones</a><a href="#como">Cómo funciona</a><a href="#descargar">Descargar</a><a href="#activar">Activar licencia</a>
          <a className="l-btn sec l-contacto" href={`mailto:${SOPORTE}`}>Contacto</a>
        </div>
        <button className="l-hamb" aria-label={menu ? "Cerrar menú" : "Abrir menú"} aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {menu ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div></nav>

      <header className="l-hero"><div className="l-wrap">
        <div>
          <span className="l-eti">PARA CARGADEROS DE CRUDO</span>
          <h1>Del cargue a la guía,<br /><em>sin digitar dos veces.</em></h1>
          <p>Aforia 360 lee los computadores de flujo por Modbus TCP, captura cada transacción sola e imprime el tiquete de medición, el tiquete de despacho y la guía única con consecutivo.</p>
          <div className="l-acc">
            {ver ? <a className="l-btn pri" href={descargar}>⬇ Descargar para Windows</a> : <span className="l-btn pri" style={{ opacity: .6 }}>Descarga disponible pronto</span>}
            <a className="l-btn sec" href="#activar">Activar licencia</a>
          </div>
          <small>{ver ? `Versión ${ver.version} · ` : ""}Windows 10/11 64 bits{ver?.tamano_mb ? ` · ${Math.round(ver.tamano_mb)} MB` : ""} · Sin licencia funciona en modo demostración</small>
        </div>
        <div className="l-shot"><img src="/app.webp" alt="Pantalla En vivo de Aforia 360 con los brazos de cargue" /></div>
      </div></header>

      <section className="l-sec" id="funciones"><div className="l-wrap">
        <h2>Todo el despacho en un solo programa</h2>
        <p className="l-lead">Hecho para la operación real de un cargadero de crudo: funciona sin internet, solo lee los computadores de flujo y deja todo guardado en el equipo.</p>
        <div className="l-tres">
          <div className="l-tar"><Ic d={<><circle cx="12" cy="12" r="3" /><path d="M3 12h3M18 12h3M12 3v3M12 18v3" /></>} /><b>Monitoreo en vivo</b><p>Estado de cada brazo: libre, cargando o sin comunicación, con galones netos, caudal, temperatura y presión.</p></div>
          <div className="l-tar"><Ic d={<><path d="M6 9V2h12v7" /><rect x="6" y="14" width="12" height="8" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /></>} /><b>Tiquete, despacho y guía</b><p>Captura automática al terminar el cargue. La guía única sale con consecutivo y copia en PDF.</p></div>
          <div className="l-tar"><Ic d={<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />} /><b>Solo lectura Modbus</b><p>Usa únicamente la función 03: nunca escribe en los computadores de flujo de transferencia de custodia.</p></div>
          <div className="l-tar"><Ic d={<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>} /><b>Historial completo</b><p>Búsqueda por placa, guía o tiquete, reimpresión con marca de copia y exportación a Excel.</p></div>
          <div className="l-tar"><Ic d={<><path d="M4 6h16M4 12h16M4 18h10" /></>} /><b>Mapa de registros</b><p>Asigna cada dato del tiquete a su registro y verifícalo en vivo, sin tocar el programa.</p></div>
          <div className="l-tar"><Ic d={<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>} /><b>100 % local</b><p>No necesita internet para operar. La base de datos queda en el mismo PC del cargadero.</p></div>
        </div>
      </div></section>

      <section className="l-sec l-gris" id="como"><div className="l-wrap">
        <h2>Cómo empezar</h2><p className="l-lead">De la descarga al primer tiquete en una tarde.</p>
        <div className="l-linea">
          <div className="l-pa"><span>PASO 1</span><b>Descargue e instale</b><p>Ejecute el instalador en el PC del cargadero.</p></div>
          <div className="l-pa"><span>PASO 2</span><b>Copie el código del equipo</b><p>Al abrir, Aforia 360 muestra un código único de ese PC.</p></div>
          <div className="l-pa"><span>PASO 3</span><b>Active la licencia</b><p>En línea desde el programa, o aquí con el código si el PC no tiene internet.</p></div>
          <div className="l-pa"><span>PASO 4</span><b>Configure y cargue</b><p>IP de cada computador de flujo, mapa de registros y listo para despachar.</p></div>
        </div>
      </div></section>

      <section className="l-sec" id="descargar"><div className="l-wrap l-dos">
        <div className="l-caja">
          <h3>Descargar Aforia 360</h3>
          <p>Instalador para Windows. Si ya tiene una versión instalada, se actualiza y conserva el historial y la configuración.</p>
          {ver ? <a className="l-btn osc" href={descargar}>⬇ Descargar instalador {ver.version}</a> : <button className="l-btn osc" disabled>Pronto disponible</button>}
          {ver && <div className="l-meta"><span>Publicada {fecha}</span>{ver.tamano_mb ? <span>{Math.round(ver.tamano_mb)} MB</span> : null}{ver.notas ? <span>{ver.notas}</span> : null}</div>}
        </div>
        <ActivarSinInternet />
      </div></section>

      <footer className="l-pie"><div className="l-wrap">
        <img src="/logo-blanco.svg" alt="Aforia 360" /><div className="sp" />
        <span>© {new Date().getFullYear()} Novura S.A.S. · Creado por Diego Rodríguez</span>
        <a href={`mailto:${SOPORTE}`}>{SOPORTE}</a>
      </div></footer>
    </>
  );
}

function ActivarSinInternet() {
  const [clave, setClave] = useState("");
  const [codigo, setCodigo] = useState("");
  const [estado, setEstado] = useState<{ ok: boolean; texto: ReactNode } | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const limpio = (s: string) => s.toUpperCase().replace(/\s/g, "");

  const generar = async () => {
    const c = limpio(clave), e = limpio(codigo);
    if (!RE_CLAVE.test(c)) return setEstado({ ok: false, texto: "La clave debe tener la forma AF360-XXXX-XXXX-XXXX." });
    if (!RE_CODIGO.test(e)) return setEstado({ ok: false, texto: "El código de equipo debe tener la forma AF36-XXXX-XXXX-XXXX. Lo muestra Aforia 360 al abrirlo." });
    setTrabajando(true); setEstado(null);
    try {
      const r = await fetch(`${FUNCIONES}/activar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clave: c, codigo: e, metodo: "archivo" }) });
      const j = await r.json();
      if (!j.ok) return setEstado({ ok: false, texto: j.error ?? "No se pudo generar la licencia." });
      const datos = JSON.parse(j.licencia.datos);
      const nombre = `aforia-${e.slice(5, 14)}.lic`;
      const url = URL.createObjectURL(new Blob([JSON.stringify(j.licencia, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = nombre; a.click(); URL.revokeObjectURL(url);
      setEstado({ ok: true, texto: <>✓ Licencia válida para <b>{datos.cliente} · {datos.sitio}</b>{datos.vence ? <> hasta el {new Date(datos.vence + "T12:00:00").toLocaleDateString("es-CO")}</> : null}. Se descargó <b>{nombre}</b>: cárguelo en el programa con <i>Cargar archivo .lic</i>.</> });
    } catch {
      setEstado({ ok: false, texto: "No hay conexión con el servidor de licencias. Intente de nuevo." });
    } finally { setTrabajando(false); }
  };

  return (
    <div className="l-caja" id="activar">
      <h3>Activar sin internet</h3>
      <p>Para equipos en red industrial. Escriba su clave de licencia y el código que muestra el programa, y descargue el archivo de licencia.</p>
      <label className="l-campo">Clave de licencia (se la entrega Novura)<input value={clave} onChange={(e) => setClave(e.target.value)} placeholder="AF360-XXXX-XXXX-XXXX" maxLength={20} /></label>
      <label className="l-campo">Código de este equipo<input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="AF36-XXXX-XXXX-XXXX" maxLength={19} /></label>
      <button className="l-btn osc" disabled={trabajando} onClick={generar}>{trabajando ? "Generando…" : "Generar archivo de licencia"}</button>
      {estado && <div className={estado.ok ? "l-ok" : "l-err"}>{estado.texto}</div>}
    </div>
  );
}
