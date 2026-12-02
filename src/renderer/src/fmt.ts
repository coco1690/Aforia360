/** Formato colombiano: 1.234,56 */
export const num = (v: number | null | undefined, dec = 2) =>
  v == null || Number.isNaN(v) ? "—" : v.toLocaleString("es-CO", { minimumFractionDigits: dec, maximumFractionDigits: dec });

export const ent = (v: number | null | undefined) => (v == null ? "—" : String(Math.round(v)));

/** "2022-06-10 14:01:34" -> "10/06/2022 14:01:34" */
export const fecha = (s: string | null | undefined, conHora = true) => {
  if (!s) return "—";
  const [f, h = ""] = s.replace("T", " ").split(" ");
  const [y, m, d] = f.split("-");
  return conHora ? `${d}/${m}/${y} ${h.slice(0, 8)}`.trim() : `${d}/${m}/${y}`;
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const fechaLarga = (s: string | null | undefined) => {
  if (!s) return "—";
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return `${d} de ${MESES[m - 1]} de ${y}`;
};

/** Convierte lo que escribe el operador ("1.234,5" o "1234.5") a número. */
export const leerNum = (s: string): number | null => {
  const t = s.trim();
  if (!t) return null;
  // "1.234,5" o "47.780" (puntos de miles) -> formato colombiano; "1234.5" -> punto decimal
  const miles = /^-?\d{1,3}(\.\d{3})+$/.test(t);
  const n = Number(t.includes(",") || miles ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : null;
};

export const hoy = () => new Date().toISOString().slice(0, 10);
export const haceDias = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
export const neto = (std: number | null | undefined, bsw: number | null | undefined) =>
  std == null || bsw == null ? null : std * (1 - bsw / 100);
