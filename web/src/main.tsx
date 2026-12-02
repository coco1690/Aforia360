import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "./landing/Landing";
import { Admin } from "./admin/Admin";

// admin.aforia360.tech (o /admin) abre el panel; todo lo demás, la página pública
const esAdmin = location.hostname.startsWith("admin.") || location.pathname.startsWith("/admin");
createRoot(document.getElementById("root")!).render(<StrictMode>{esAdmin ? <Admin /> : <Landing />}</StrictMode>);
