import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "./styles.css";
import App from "./App";
import { Documento } from "./print/Documento";

// La ventana oculta de impresión carga la misma app con #/imprimir
const esImpresion = location.hash.startsWith("#/imprimir");

createRoot(document.getElementById("root")!).render(
  <StrictMode>{esImpresion ? <Documento /> : <App />}</StrictMode>,
);
