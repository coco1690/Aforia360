import type { InputHTMLAttributes, ReactNode } from "react";

export function Campo({ label, error, requerido, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: boolean; requerido?: boolean }) {
  return (
    <label className={`campo ${error ? "error" : ""}`}>
      <span>{label}{requerido && <span className="req"> *</span>}</span>
      <input {...p} />
    </label>
  );
}

export function Selector({ label, value, onChange, opciones }: { label: string; value: string; onChange: (v: string) => void; opciones: { v: string; t: string }[] }) {
  return (
    <label className="campo">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {opciones.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}

export function Panel({ titulo, nota, children, cols = 3 }: { titulo: string; nota?: string; children: ReactNode; cols?: 3 | 4 }) {
  return (
    <section className="panel">
      <h2>{titulo}</h2>
      {nota && <div className="nota">{nota}</div>}
      <div className={`rejilla ${cols === 4 ? "r4" : ""}`}>{children}</div>
    </section>
  );
}

export function Pasos({ actual }: { actual: number }) {
  const pasos = ["Vehículo y destino", "Cargue en el brazo (DL8000)", "Laboratorio y sellos", "Imprimir guía y tiquetes"];
  return (
    <nav className="pasos" aria-label="Pasos del despacho">
      {pasos.map((p, i) => {
        const n = i + 1;
        const c = n < actual ? "hecho" : n === actual ? "actual" : "";
        return <div key={p} className={`paso ${c}`}><span>{n < actual ? "✓" : n}</span>{p}</div>;
      })}
    </nav>
  );
}

export function Pildora({ estado }: { estado: string }) {
  const m: Record<string, [string, string]> = {
    abierto: ["Esperando cargue", "ambar"], medido: ["Por cerrar", "verde"], cerrado: ["Cerrado", ""], anulado: ["Anulado", "rojo"],
  };
  const [t, c] = m[estado] ?? [estado, ""];
  return <span className={`pildora ${c}`}>{t}</span>;
}
