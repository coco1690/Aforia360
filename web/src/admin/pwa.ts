// El panel (admin.aforia360.tech) se puede instalar como app (PWA). La página pública no.
interface EventoInstalar extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

let aviso: EventoInstalar | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

export function prepararPwa() {
  const head = document.head;
  const meta = (name: string, content: string) => { const m = document.createElement("meta"); m.name = name; m.content = content; head.appendChild(m); };
  const link = (rel: string, href: string) => { const l = document.createElement("link"); l.rel = rel; l.href = href; head.appendChild(l); };
  document.title = "Aforia 360 · Panel de licencias";
  link("manifest", "/admin.webmanifest");
  link("apple-touch-icon", "/apple-touch-icon.png");
  meta("theme-color", "#16201a");
  meta("apple-mobile-web-app-capable", "yes");
  meta("mobile-web-app-capable", "yes");
  meta("apple-mobile-web-app-status-bar-style", "black-translucent");
  meta("apple-mobile-web-app-title", "Aforia Admin");
  document.querySelector('meta[name="viewport"]')?.setAttribute("content", "width=device-width, initial-scale=1.0, viewport-fit=cover");
  document.querySelector('meta[name="description"]')?.remove();
  meta("robots", "noindex");

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => void navigator.serviceWorker.register("/sw-admin.js", { scope: "/" }));
  }
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); aviso = e as EventoInstalar; avisar(); });
  window.addEventListener("appinstalled", () => { aviso = null; avisar(); });
}

/** Ya abierta como app instalada. */
export const instalada = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPhone/iPad en Safari: se instala desde Compartir › Agregar a inicio. */
export const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const puedeInstalar = () => !!aviso;
export async function instalar() { if (!aviso) return; await aviso.prompt(); await aviso.userChoice; aviso = null; avisar(); }
export function alCambiarInstalacion(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f); }; }
