import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "./landing/Landing";
import { Admin } from "./admin/Admin";
import { prepararPwa } from "./admin/pwa";

// admin.aforia360.tech (o /admin) abre el panel; todo lo demás, la página pública
const esAdmin = location.hostname.startsWith("admin.") || location.pathname.startsWith("/admin");
// Solo el subdominio del panel se instala como app
if (location.hostname.startsWith("admin.")) prepararPwa();
createRoot(document.getElementById("root")!).render(<StrictMode>{esAdmin ? <Admin /> : <Landing />}</StrictMode>);
