import { contextBridge, ipcRenderer } from "electron";
import type { Api } from "@shared/types";

const inv = (c: string) => (...a: unknown[]) => ipcRenderer.invoke(c, ...a);
const escuchar = <T>(canal: string) => (cb: (v: T) => void) => {
  const f = (_: unknown, v: T) => cb(v);
  ipcRenderer.on(canal, f);
  return () => { ipcRenderer.removeListener(canal, f); };
};

const actualizacion = { estado: inv("actualizacion:estado"), buscar: inv("actualizacion:buscar"), instalar: inv("actualizacion:instalar") };
const licencia = {
  estado: inv("licencia:estado"), activar: inv("licencia:activar"), cargarArchivo: inv("licencia:cargarArchivo"),
  verificar: inv("licencia:verificar"), copiarCodigo: inv("licencia:copiarCodigo"),
};
const api: Api = {
  licencia,
  actualizacion,
  admin: {
    estado: inv("admin:estado"), entrar: inv("admin:entrar"), crearClave: inv("admin:crearClave"),
    cambiarClave: inv("admin:cambiarClave"), salir: inv("admin:salir"),
  } as Api["admin"],
  config: { obtener: inv("config:obtener"), guardar: inv("config:guardar"), guardarOperacion: inv("config:guardarOperacion") } as Api["config"],
  monitor: {
    estados: inv("monitor:estados"), eventos: inv("monitor:eventos"), pausar: inv("monitor:pausar"),
    pausado: inv("monitor:pausado"), probar: inv("monitor:probar"),
    ping: inv("monitor:ping"), leerRegistros: inv("monitor:leerRegistros"), previsualizar: inv("monitor:previsualizar"),
    alEstado: escuchar("estado"), alLicencia: escuchar("licencia"), alActualizacion: escuchar("actualizacion"), alEvento: escuchar("evento"), alCambio: escuchar("cambio"),
  } as Api["monitor"],
  despachos: {
    listar: inv("despachos:listar"), pagina: inv("despachos:pagina"), obtener: inv("despachos:obtener"), crear: inv("despachos:crear"),
    cerrar: inv("despachos:cerrar"), anular: inv("despachos:anular"), asociarMedicion: inv("despachos:asociar"),
    vehiculo: inv("despachos:vehiculo"),
  } as Api["despachos"],
  mediciones: { listar: inv("mediciones:listar"), pagina: inv("mediciones:pagina"), sinAsignar: inv("mediciones:sinAsignar"), capturarAhora: inv("mediciones:capturar") } as Api["mediciones"],
  imprimir: {
    documento: inv("imprimir:documento"), impresoras: inv("imprimir:impresoras"), abrirCarpeta: inv("imprimir:abrirCarpeta"), prueba: inv("imprimir:prueba"),
    datos: inv("imprimir:datos"), listo: () => ipcRenderer.send("imprimir:listo"),
  } as Api["imprimir"],
  exportarCsv: inv("exportar:csv") as Api["exportarCsv"],
};

contextBridge.exposeInMainWorld("api", api);
