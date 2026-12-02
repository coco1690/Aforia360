import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../supabase";
import { Licencias } from "./Licencias";
import { Clientes, Activaciones, Versiones, Bitacora } from "./Secciones";
import { avisar, Cargador, Confirmaciones, confirmar, Toast, useBloquearScroll } from "./ui";
import { JalarParaRecargar } from "./Refrescar";
import { alCambiarInstalacion, esIOS, instalada, instalar, puedeInstalar } from "./pwa";
import "./admin.css";

type Seccion = "licencias" | "clientes" | "activaciones" | "versiones" | "bitacora";
const SECCIONES: [Seccion, string, ReactNode][] = [
  ["licencias", "Licencias", <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h4M7 14h7" /><circle cx="17" cy="12" r="1.6" /></>],
  ["clientes", "Clientes", <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.8-3 3-4.6 5.5-4.6s4.7 1.6 5.5 4.6" /><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.6c1.5.6 2.6 2 3 4.4" /></>],
  ["activaciones", "Activaciones", <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /><path d="M9 10l2 2 4-4" /></>],
  ["versiones", "Versiones e instalador", <><path d="M12 4v11" /><path d="M7.5 10.5L12 15l4.5-4.5" /><path d="M4 19h16" /></>],
  ["bitacora", "Bitácora", <><path d="M8 4h9a2 2 0 0 1 2 2v14H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" /><path d="M10 9h6M10 13h6" /></>],
];
const Ic = ({ d }: { d: ReactNode }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;

export function Admin() {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined);
  const [esAdmin, setEsAdmin] = useState<boolean | null>(null);
  const [sec, setSec] = useState<Seccion>("licencias");
  const [menu, setMenu] = useState(false);
  const [, refrescar] = useState(0);
  const [verAyudaIOS, setVerAyudaIOS] = useState(false);
  const [recargas, setRecargas] = useState(0);
  const [listo, setListo] = useState(false); // el cargador se muestra al menos un momento, sin parpadeo
  useBloquearScroll(menu);
  useEffect(() => alCambiarInstalacion(() => refrescar((n) => n + 1)), []);
  useEffect(() => { const t = setTimeout(() => setListo(true), 650); return () => clearTimeout(t); }, []);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSesion(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!sesion) { setEsAdmin(null); return; }
    void supabase.rpc("es_admin").then(({ data, error }) => {
      if (error) avisar("No se pudo comprobar el acceso. Revise la conexión.", true);
      setEsAdmin(!!data);
    });
  }, [sesion]);

  const salir = async () => {
    if (!(await confirmar("Cerrar sesión", "¿Salir del panel de licencias en este equipo?", { si: "Cerrar sesión" }))) return;
    await supabase.auth.signOut();
    avisar("Sesión cerrada", "info");
  };

  let vista: ReactNode;
  if (!listo || sesion === undefined || (sesion && esAdmin === null)) vista = <Cargador pantalla texto="Abriendo el panel…" />;
  else if (!sesion) vista = <Login />;
  else if (!esAdmin) vista = (
    <Acceso titulo="Sin acceso" sub={`La cuenta ${sesion.user.email} no tiene permiso para el panel.`}>
      <button className="a-btn pri grande" onClick={() => supabase.auth.signOut()}>Usar otra cuenta</button>
    </Acceso>
  );
  else if (sesion.user.user_metadata?.debe_cambiar_clave) vista = <CambiarClave />;
  else {
    const ofrecerIOS = location.hostname.startsWith("admin.") && esIOS() && !instalada();
    vista = (
      <div className="a-app">
        <header className="a-top">
          <img src="/logo-blanco.svg" alt="Aforia 360" />
          <button className="a-hamb" aria-label={menu ? "Cerrar menú" : "Abrir menú"} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{menu ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
          </button>
        </header>
        {menu && <div className="a-velo a-velo-menu" onClick={() => setMenu(false)} />}
        <aside className={`a-lat ${menu ? "abierto" : ""}`}>
          <img src="/logo-blanco.svg" alt="Aforia 360" />
          <nav className="a-nav">
            {SECCIONES.map(([s, t, d]) => (
              <button key={s} className={`a-it ${sec === s ? "on" : ""}`} onClick={() => { setSec(s); setMenu(false); window.scrollTo(0, 0); }}><Ic d={d} />{t}</button>
            ))}
          </nav>
          <div className="sp" />
          {puedeInstalar() && <button className="a-it a-instalar" onClick={() => void instalar()}>Instalar como app</button>}
          {ofrecerIOS && <button className="a-it a-instalar" onClick={() => setVerAyudaIOS(!verAyudaIOS)}>Instalar como app</button>}
          {ofrecerIOS && verAyudaIOS && <div className="a-ayuda">En Safari toque <b>Compartir</b> y luego <b>Agregar a inicio</b>.</div>}
          <div className="a-us">
            <span className="av">{(sesion.user.email ?? "A")[0].toUpperCase()}</span>
            <div style={{ minWidth: 0 }}><div className="em">{sesion.user.email}</div><button onClick={salir}>Cerrar sesión</button></div>
          </div>
        </aside>
        <JalarParaRecargar recargar={() => setRecargas((n) => n + 1)} />
        <main className="a-main" key={`${sec}-${recargas}`}>
          {sec === "licencias" && <Licencias />}
          {sec === "clientes" && <Clientes />}
          {sec === "activaciones" && <Activaciones />}
          {sec === "versiones" && <Versiones />}
          {sec === "bitacora" && <Bitacora />}
        </main>
      </div>
    );
  }
  return <>{vista}<Toast /><Confirmaciones /></>;
}

/** Marco de las pantallas de acceso (login, cambio de contraseña). */
function Acceso({ titulo, sub, children }: { titulo: string; sub: string; children: ReactNode }) {
  return (
    <div className="a-acceso">
      <div className="a-acceso-marca">
        <img src="/logo-blanco.svg" alt="Aforia 360" className="logo" />
        <div className="lema">
          <h2>Licencias de Aforia 360</h2>
          <p>Emita claves, active equipos, renueve y publique versiones del instalador desde un solo lugar.</p>
          <ul>
            <li>Una licencia por equipo, firmada</li>
            <li>Activación en línea o con archivo</li>
            <li>Bitácora de cada acción</li>
          </ul>
        </div>
        <small>© {new Date().getFullYear()} Novura S.A.S. · Creado por Diego Rodríguez</small>
      </div>
      <div className="a-acceso-form">
        <div className="tarjeta">
          <img src="/simbolo.svg" alt="" className="sim" />
          <h1>{titulo}</h1>
          <p className="sub">{sub}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

const IcCampo = ({ d }: { d: ReactNode }) => <svg className="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;

function CampoClave({ etiqueta, valor, cambiar, auto, foco }: { etiqueta: string; valor: string; cambiar: (v: string) => void; auto: string; foco?: boolean }) {
  const [ver, setVer] = useState(false);
  return (
    <label className="a-campo">
      <span>{etiqueta}</span>
      <div className="caja">
        <IcCampo d={<><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>} />
        <input type={ver ? "text" : "password"} autoComplete={auto} value={valor} onChange={(e) => cambiar(e.target.value)} required autoFocus={foco} />
        <button type="button" className="ojo" aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"} onClick={() => setVer(!ver)}>
          <IcCampo d={ver ? <><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 8.5 4.5 9.5 6-.4.6-1.2 1.8-2.4 3M6.4 7.6C4.6 8.9 3.2 10.7 2.5 12c1 1.5 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-1" /></> : <><path d="M2.5 12C3.5 10.5 7 6 12 6s8.5 4.5 9.5 6c-1 1.5-4.5 6-9.5 6s-8.5-4.5-9.5-6z" /><circle cx="12" cy="12" r="3" /></>} />
        </button>
      </div>
    </label>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  return (
    <Acceso titulo="Bienvenido" sub="Ingrese con su cuenta de administrador.">
      <form className={error ? "sacude" : ""} key={error} onSubmit={async (e) => {
        e.preventDefault(); setTrabajando(true); setError("");
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave });
        setTrabajando(false);
        if (error) {
          const msg = error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos" : /fetch|network/i.test(error.message) ? "Sin conexión con el servidor" : error.message;
          setError(msg); avisar(msg, true);
        } else avisar("Sesión iniciada");
      }}>
        <label className="a-campo">
          <span>Correo</span>
          <div className="caja">
            <IcCampo d={<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6.5L12 13l8.5-6.5" /></>} />
            <input type="email" inputMode="email" autoComplete="username" autoCapitalize="none" placeholder="nombre@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
        </label>
        <CampoClave etiqueta="Contraseña" valor={clave} cambiar={setClave} auto="current-password" />
        {error && <div className="a-err">{error}</div>}
        <button className="a-btn pri grande" disabled={trabajando}>{trabajando ? <><span className="giro" />Entrando…</> : "Entrar"}</button>
      </form>
    </Acceso>
  );
}

function fuerza(c: string) {
  let p = 0;
  if (c.length >= 10) p++;
  if (c.length >= 14) p++;
  if (/[a-z]/.test(c) && /[A-Z]/.test(c)) p++;
  if (/\d/.test(c)) p++;
  if (/[^A-Za-z0-9]/.test(c)) p++;
  return Math.min(4, p);
}

function CambiarClave() {
  const [a, setA] = useState(""), [b, setB] = useState(""), [error, setError] = useState(""), [trabajando, setTrabajando] = useState(false);
  const f = fuerza(a);
  return (
    <Acceso titulo="Cree su contraseña" sub="Es el primer ingreso: reemplace la contraseña temporal por una propia.">
      <form className={error ? "sacude" : ""} key={error} onSubmit={async (e) => {
        e.preventDefault(); setError("");
        if (a.length < 10) return setError("Use al menos 10 caracteres");
        if (a !== b) return setError("Las contraseñas no coinciden");
        setTrabajando(true);
        const { error } = await supabase.auth.updateUser({ password: a, data: { debe_cambiar_clave: false } });
        setTrabajando(false);
        if (error) { setError(error.message); avisar(error.message, true); } else avisar("Contraseña guardada");
      }}>
        <CampoClave etiqueta="Nueva contraseña" valor={a} cambiar={setA} auto="new-password" foco />
        <div className={`a-fuerza f${f}`}><i /><i /><i /><i /><span>{a ? ["Muy débil", "Débil", "Aceptable", "Buena", "Fuerte"][f] : "Mínimo 10 caracteres"}</span></div>
        <CampoClave etiqueta="Repetir contraseña" valor={b} cambiar={setB} auto="new-password" />
        {error && <div className="a-err">{error}</div>}
        <button className="a-btn pri grande" disabled={trabajando}>{trabajando ? <><span className="giro" />Guardando…</> : "Guardar y entrar"}</button>
      </form>
    </Acceso>
  );
}
