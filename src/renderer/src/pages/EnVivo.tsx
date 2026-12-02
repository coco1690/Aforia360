import { useEffect, useRef, useState } from "react";
import { num } from "@/fmt";
import { intentar, useApp } from "@/store";
import { useRecordado } from "@/recordar";

export function EnVivo() {
  const { estados, eventos, pausado, ir, admin } = useApp();
  const enLinea = estados.filter((e) => e.online).length;
  const [filtro, setFiltro] = useRecordado<"todos" | "avisos">("vivo.filtro", "todos");
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const cerrar = (ev: MouseEvent) => { if (!menuRef.current?.contains(ev.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, [menu]);

  const pausar = async () => {
    const p = await intentar(() => window.api.monitor.pausar(!pausado));
    if (p !== undefined) useApp.setState({ pausado: p });
  };
  const capturar = (brazo: string) => {
    setMenu(false);
    void intentar(() => window.api.mediciones.capturarAhora(brazo), `Medición de ${brazo} guardada`);
  };

  const lista = (filtro === "todos" ? eventos : eventos.filter((ev) => ev.nivel !== "info")).slice(0, 200);

  return (
    <>
      <header className="cabecera">
        <div className="grow">
          <h1>Brazos de cargue</h1>
          <div className="sub">{enLinea} de {estados.length} computadores en línea</div>
        </div>
        {(admin || pausado) && <button className="btn" disabled={!admin} onClick={pausar}>{pausado ? "Reanudar monitor" : "Pausar monitor"}</button>}
        <div className="menu-caja" ref={menuRef}>
          <button className="btn" onClick={() => setMenu(!menu)} title="Si el programa estaba cerrado cuando terminó un cargue, lea el brazo para traer la última transacción">
            Captura manual ▾
          </button>
          {menu && (
            <div className="menu">
              <div className="menu-nota">Traer la última transacción del brazo</div>
              {estados.map((e) => (
                <button key={e.brazo} disabled={!e.online} onClick={() => capturar(e.brazo)}>
                  {e.brazo}{!e.online && <span className="suave"> · sin comunicación</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="btn pri" onClick={() => ir({ v: "nuevo" })}>Nuevo despacho</button>
      </header>

      <section className="brazos">
        {estados.map((e) => {
          const cargando = e.online && e.enTransaccion;
          const pct = e.presetQty && e.entregadoBruto != null ? Math.min(100, (e.entregadoBruto / e.presetQty) * 100) : 0;
          const v = (x: string) => (e.online ? x : "—");
          return (
            <article key={e.brazo} className={`brazo ${!e.online ? "off" : cargando ? "activo" : ""}`}>
              <div className="cab">
                <strong style={{ fontSize: 15 }}>{e.brazo}</strong>
                {!e.online ? <span className="pildora gris">Sin comunicación</span>
                  : cargando ? <span className="pildora carga"><span className="pulso" />Cargando</span>
                  : <span className="pildora">Libre</span>}
              </div>
              <div className="mono suave" style={{ fontSize: 12, marginTop: 2 }}>{e.ip}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 14 }}>
                <span className="grande num">{v(num(e.entregadoNeto, 1))}</span><span className="suave" style={{ fontSize: 13 }}>Gls netos</span>
              </div>
              <div className="barra"><div style={{ width: `${cargando ? pct : 0}%` }} /></div>
              <dl className="dl">
                <dt>Tiquete</dt><dd>{v(String(e.tiqueteActual ?? "—"))}</dd>
                <dt>Caudal</dt><dd>{v(`${num(e.gvRate, 0)} Gls/h`)}</dd>
                <dt>Temperatura</dt><dd>{v(`${num(e.temperatura, 1)} °F`)}</dd>
                <dt>Presión</dt><dd>{v(`${num(e.presion, 1)} psig`)}</dd>
              </dl>
              {e.online && e.alarmas.length > 0 && <div className="alerta">Alarma: {e.alarmas.join(", ")}</div>}
              {!e.online ? (
                <div className="chip-despacho">
                  <span title={e.error ?? undefined}>{e.actualizado ? `Sin respuesta desde ${horaCorta(e.actualizado)} · reintentando` : e.error ? "Sin respuesta · reintentando" : "Conectando…"}</span>
                </div>
              ) : e.despacho ? (
                <div className="chip-despacho">
                  <span><b className="mono">{e.despacho.placa}</b> · {cargando ? "en cargue" : e.despacho.estado === "abierto" ? "esperando cargue" : "listo para cerrar"}</span>
                  {cargando && e.presetQty ? <span className="pct">{Math.round(pct)} % del preset</span> : null}
                  {!cargando && e.despacho.estado === "medido" && <button className="btn chico pri" onClick={() => ir({ v: "cierre", id: e.despacho!.id })}>Cerrar</button>}
                </div>
              ) : (
                <div className="chip-despacho">
                  <span className="suave">Sin despacho registrado</span>
                  <button className="btn chico" onClick={() => ir({ v: "nuevo", brazo: e.brazo })}>Registrar</button>
                </div>
              )}
            </article>
          );
        })}
      </section>

      <section className="eventos">
        <div className="eventos-cab">
          <h2>Eventos</h2>
          <button className={`chip ${filtro === "todos" ? "on" : ""}`} onClick={() => setFiltro("todos")}>Todos</button>
          <button className={`chip ${filtro === "avisos" ? "on" : ""}`} onClick={() => setFiltro("avisos")}>Avisos y errores</button>
        </div>
        <div className="eventos-lista">
          {lista.length === 0 && <div className="ev"><span className="ev-h">—</span><span>Sin eventos todavía</span></div>}
          {lista.map((ev, i) => (
            <div key={i} className={`ev ${ev.nivel === "info" ? "" : ev.nivel}`}><span className="ev-h">{ev.hora}</span><span>{ev.texto}</span></div>
          ))}
        </div>
      </section>
    </>
  );
}

function horaCorta(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("es-CO", { hour12: false });
}
