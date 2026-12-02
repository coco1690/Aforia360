import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../supabase";
import { Licencias } from "./Licencias";
import { Clientes, Activaciones, Versiones, Bitacora } from "./Secciones";
import { Toast } from "./ui";
import { alCambiarInstalacion, esIOS, instalada, instalar, puedeInstalar } from "./pwa";
import "./admin.css";

type Seccion = "licencias" | "clientes" | "activaciones" | "versiones" | "bitacora";

export function Admin() {
  const [sesion, setSesion] = useState<Session | null | undefined>(undefined);
  const [esAdmin, setEsAdmin] = useState<boolean | null>(null);
  const [sec, setSec] = useState<Seccion>("licencias");
  const [menu, setMenu] = useState(false);
  const [, refrescar] = useState(0);
  const [verAyudaIOS, setVerAyudaIOS] = useState(false);
  useEffect(() => alCambiarInstalacion(() => refrescar((n) => n + 1)), []);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSesion(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!sesion) { setEsAdmin(null); return; }
    void supabase.rpc("es_admin").then(({ data }) => setEsAdmin(!!data));
  }, [sesion]);

  if (sesion === undefined) return null;
  if (!sesion) return <Login />;
  if (esAdmin === null) return null;
  if (!esAdmin) return (
    <div className="a-login"><form onSubmit={(e) => e.preventDefault()}>
      <img src="/logo.svg" alt="Aforia 360" />
      <div className="a-err">La cuenta {sesion.user.email} no tiene acceso al panel.</div>
      <button className="a-btn" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
    </form></div>
  );
  if (sesion.user.user_metadata?.debe_cambiar_clave) return <CambiarClave />;

  const item = (s: Seccion, t: string) => <button className={`a-it ${sec === s ? "on" : ""}`} onClick={() => { setSec(s); setMenu(false); }}>{t}</button>;
  const ofrecerIOS = location.hostname.startsWith("admin.") && esIOS() && !instalada();
  return (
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
        {item("licencias", "Licencias")}{item("clientes", "Clientes")}{item("activaciones", "Activaciones")}{item("versiones", "Versiones e instalador")}{item("bitacora", "Bitácora")}
        <div className="sp" />
        {puedeInstalar() && <button className="a-it a-instalar" onClick={() => void instalar()}>Instalar como app</button>}
        {ofrecerIOS && <button className="a-it a-instalar" onClick={() => setVerAyudaIOS(!verAyudaIOS)}>Instalar como app</button>}
        {ofrecerIOS && verAyudaIOS && <div className="a-ayuda">En Safari toque <b>Compartir</b> (□↑) y luego <b>Agregar a inicio</b>.</div>}
        <div className="a-us">{sesion.user.email} · Administrador<br /><button onClick={() => supabase.auth.signOut()}>Cerrar sesión</button></div>
      </aside>
      <main className="a-main">
        {sec === "licencias" && <Licencias />}
        {sec === "clientes" && <Clientes />}
        {sec === "activaciones" && <Activaciones />}
        {sec === "versiones" && <Versiones />}
        {sec === "bitacora" && <Bitacora />}
      </main>
      <Toast />
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  return (
    <div className="a-login">
      <form onSubmit={async (e) => {
        e.preventDefault(); setTrabajando(true); setError("");
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: clave });
        if (error) setError(error.message === "Invalid login credentials" ? "Correo o contraseña incorrectos" : error.message);
        setTrabajando(false);
      }}>
        <img src="/logo.svg" alt="Aforia 360" />
        <div style={{ textAlign: "center", color: "#5b6660", marginTop: -6 }}>Panel de licencias</div>
        <label className="a-f">Correo<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="a-f">Contraseña<input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required /></label>
        {error && <div className="a-err">{error}</div>}
        <button className="a-btn pri" disabled={trabajando}>{trabajando ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}

function CambiarClave() {
  const [a, setA] = useState(""), [b, setB] = useState(""), [error, setError] = useState("");
  return (
    <div className="a-login">
      <form onSubmit={async (e) => {
        e.preventDefault(); setError("");
        if (a.length < 10) return setError("Use al menos 10 caracteres");
        if (a !== b) return setError("Las contraseñas no coinciden");
        const { error } = await supabase.auth.updateUser({ password: a, data: { debe_cambiar_clave: false } });
        if (error) setError(error.message);
      }}>
        <img src="/logo.svg" alt="Aforia 360" />
        <b>Cree su contraseña</b>
        <div style={{ color: "#5b6660", fontSize: 13, marginTop: -8 }}>Es el primer ingreso: reemplace la contraseña temporal por una propia.</div>
        <label className="a-f">Nueva contraseña<input type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="a-f">Repetir<input type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></label>
        {error && <div className="a-err">{error}</div>}
        <button className="a-btn pri">Guardar y entrar</button>
      </form>
    </div>
  );
}
