// Tipos compartidos entre el proceso principal (Node) y la interfaz (React).

export type OrdenBytes = "ABCD" | "BADC" | "CDAB" | "DCBA";

export type TipoReg = "f32" | "u32" | "u16";

/** Un registro del mapa Modbus (editable por el administrador). */
export interface RegCfg {
  addr: number;
  key: string; // identificador interno único
  nombre: string; // como aparece en ROCLINK, ej. "UDP61 1, TRANUM"
  tipo: TipoReg;
  desc: string;
  alarma?: string; // si tiene texto, el registro es una alarma (≠ 0 = activa)
}

export interface BrazoCfg {
  nombre: string;
  ip: string;
  port: number;
  unitId: number;
  fcTag: string;
  activo: boolean;
}

export interface Config {
  brazos: BrazoCfg[];
  modbus: { orden: OrdenBytes; offset: number; timeoutMs: number; cicloMs: number };
  deteccion: { bitTransaccion: number; esperaMs: number };
  medicion: {
    totalesDesde: "registros" | "diferencia";
    apiDesdeKgm3: boolean;
    /** De dónde salen la hora inicial y final del tiquete: reloj de este PC (recomendado) o reloj del DL8000. */
    fechaDesde: "pc" | "dl8000";
  };
  /** Mapa de registros Modbus */
  registros: RegCfg[];
  /** Campo del programa -> key del registro ("" = sin asignar) */
  campos: Record<string, string>;
  /** dl8000: se trae del computador y se puede corregir. laboratorio: se digita en el cierre. */
  bswModo: "dl8000" | "laboratorio";
  guia: {
    proximoNumero: number;
    vigenciaHoras: number;
    planta: string;
    origen: string;
    despachadoA: string;
    codigo: string;
    direccion: string;
    ciudad: string;
    destino: string;
    producto: string;
    observaciones: string;
    certificador: string;
  };
  impresion: {
    impresora: string; // "" = predeterminada
    copiasGuia: number;
    copiasDespacho: number;
    copiasMedicion: number;
    autoMedicion: boolean; // imprimir el tiquete de medición apenas termina el cargue
    guardarPdf: boolean;
    carpetaPdf: string; // "" = Documentos/Aforia 360
  };
  empresa: string;
}

export interface Medicion {
  id: number;
  despachoId: number | null;
  brazo: string;
  fcTag: string;
  ip: string;
  producto: string;
  autorizacion: number | null;
  tiquete: number | null;
  batch: number | null;
  horaInicial: string | null;
  horaFinal: string | null;
  indInc: number | null; indFin: number | null;
  brutoInc: number | null; brutoFin: number | null;
  stdInc: number | null; stdFin: number | null;
  kFactor: number | null; mFactor: number | null;
  mTem: number | null; mPres: number | null;
  ctl: number | null; cpl: number | null; ccf: number | null;
  api60: number | null; bsw: number | null;
  volIndic: number | null; volBruto: number | null; volStd: number | null; volNeto: number | null;
  capturado: string;
  crudo?: Record<string, number | null>;
}

export type EstadoDespacho = "abierto" | "medido" | "cerrado" | "anulado";

export interface DatosVehiculo {
  placaCabezote: string;
  placaTanque: string;
  empresa: string;
  conductor: string;
  cedula: string;
}

export interface NuevoDespacho extends DatosVehiculo {
  brazo: string;
  operador: string;
  tanque: string;
  producto: string;
  pesoVacio: number | null;
  despachadoA: string;
  direccion: string;
  ciudad: string;
  destino: string;
  codigo: string;
  vigenciaHoras: number;
  factura: string;
}

export interface DatosCierre {
  api60: number | null;
  apiObs: number | null;
  bsw: number | null;
  sal: number | null;
  tempObs: number | null;
  certificador: string;
  sellos: string[];
  pesoLleno: number | null;
  observaciones: string;
}

export interface Despacho extends NuevoDespacho, DatosCierre {
  id: number;
  estado: EstadoDespacho;
  creado: string;
  medicionId: number | null;
  guiaNumero: number | null;
  fechaSalida: string | null;
}

export interface EstadoBrazo {
  brazo: string;
  ip: string;
  online: boolean;
  error: string | null;
  enTransaccion: boolean;
  batchEnProgreso: boolean;
  tiqueteActual: number | null;
  gvRate: number | null;
  nsvRate: number | null;
  temperatura: number | null;
  presion: number | null;
  entregadoBruto: number | null;
  entregadoNeto: number | null;
  presetQty: number | null;
  alarmas: string[];
  despacho: { id: number; placa: string; estado: EstadoDespacho } | null;
  actualizado: string | null;
}

export interface Evento {
  hora: string;
  nivel: "info" | "aviso" | "error";
  texto: string;
}

export interface FiltrosHistorial {
  brazo?: string;
  desde?: string; // yyyy-mm-dd
  hasta?: string;
  texto?: string; // placa, guía, tiquete, conductor
  estado?: EstadoDespacho | "";
  estados?: EstadoDespacho[]; // varios estados a la vez (p. ej. en curso = abierto + medido)
}

/** Una página de resultados: solo trae las filas visibles más el total para el paginador. */
export interface Pagina<T> { filas: T[]; total: number }
export type DespachoFila = Despacho & { netoBbl: number | null };
export interface PaginaDespachos extends Pagina<DespachoFila> { guias: number; netoBbl: number }

export interface PruebaConexion {
  ok: boolean;
  ms: number;
  error?: string;
  filas?: { addr: number; nombre: string; tipo: string; hex: string; valores: Record<OrdenBytes, string> }[];
}

export type TipoDocumento = "guia" | "despacho" | "medicion";

export interface DatosDocumento {
  tipo: TipoDocumento;
  despacho: Despacho | null;
  medicion: Medicion | null;
  config: Config;
  vecesImpreso: number; // > 0 = reimpresión (se marca COPIA)
}

export interface LecturaRegistros {
  ok: boolean;
  ms: number;
  error?: string;
  hora: string;
  /** key -> valor decodificado con el orden pedido */
  valores: Record<string, number | null>;
  /** key -> valor en los 4 órdenes (solo 32 bits) */
  ordenes: Record<string, Record<OrdenBytes, number | null>>;
  /** key -> hex crudo */
  hex: Record<string, string>;
}

export interface Ping { brazo: string; ok: boolean; ms: number; error?: string }

export interface Api {
  licencia: {
    estado(): Promise<EstadoLicencia>;
    activar(clave: string): Promise<EstadoLicencia>;
    cargarArchivo(): Promise<EstadoLicencia | null>;
    verificar(): Promise<EstadoLicencia>;
    copiarCodigo(): Promise<void>;
  };
  actualizacion: {
    estado(): Promise<EstadoActualizacion>;
    buscar(): Promise<EstadoActualizacion>;
    /** Descarga, verifica, respalda la base, instala y cierra el programa (solo administrador). */
    instalar(): Promise<void>;
  };
  admin: {
    estado(): Promise<{ activo: boolean; tieneClave: boolean }>;
    entrar(clave: string): Promise<boolean>;
    crearClave(clave: string): Promise<boolean>;
    cambiarClave(actual: string, nueva: string): Promise<boolean>;
    salir(): Promise<void>;
  };
  config: { obtener(): Promise<Config>; guardar(c: Config): Promise<Config>; guardarOperacion(p: Pick<Config, "guia" | "impresion" | "bswModo">): Promise<Config> };
  monitor: {
    estados(): Promise<EstadoBrazo[]>;
    eventos(): Promise<Evento[]>;
    pausar(p: boolean): Promise<boolean>;
    pausado(): Promise<boolean>;
    probar(brazo: string): Promise<PruebaConexion>;
    ping(brazo: string, c?: Config): Promise<Ping>;
    leerRegistros(brazo: string, registros: RegCfg[], orden: OrdenBytes): Promise<LecturaRegistros>;
    previsualizar(brazo: string, c: Config): Promise<Omit<Medicion, "id" | "despachoId">>;
    alEstado(cb: (e: EstadoBrazo[]) => void): () => void;
    alLicencia(cb: (e: EstadoLicencia) => void): () => void;
    alActualizacion(cb: (e: EstadoActualizacion) => void): () => void;
    alEvento(cb: (e: Evento) => void): () => void;
    alCambio(cb: () => void): () => void;
  };
  despachos: {
    listar(f: FiltrosHistorial): Promise<Despacho[]>;
    pagina(f: FiltrosHistorial, pagina: number, tam: number): Promise<PaginaDespachos>;
    obtener(id: number): Promise<{ despacho: Despacho; medicion: Medicion | null } | null>;
    crear(d: NuevoDespacho): Promise<Despacho>;
    cerrar(id: number, c: DatosCierre): Promise<Despacho>;
    anular(id: number): Promise<void>;
    asociarMedicion(despachoId: number, medicionId: number): Promise<void>;
    vehiculo(placa: string): Promise<DatosVehiculo | null>;
  };
  mediciones: {
    listar(f: FiltrosHistorial): Promise<Medicion[]>;
    pagina(f: FiltrosHistorial, pagina: number, tam: number): Promise<Pagina<Medicion>>;
    sinAsignar(brazo: string): Promise<Medicion[]>;
    capturarAhora(brazo: string): Promise<Medicion>;
  };
  imprimir: {
    documento(tipo: TipoDocumento, id: number, opts?: { copias?: number; soloPdf?: boolean }): Promise<{ pdf?: string }>;
    impresoras(): Promise<{ nombre: string; predeterminada: boolean }[]>;
    abrirCarpeta(): Promise<void>;
    prueba(impresora?: string): Promise<void>;
    datos(): Promise<DatosDocumento | null>;
    listo(): void;
  };
  exportarCsv(f: FiltrosHistorial): Promise<string | null>;
}

// ---------------- Licencia por equipo ----------------
export interface EstadoActualizacion {
  instalada: string;
  estado: "al_dia" | "disponible" | "descargando" | "listo" | "instalando" | "error";
  nueva?: { version: string; notas: string | null; tamanoMb: number | null; publicada: string };
  progreso?: number;
  error?: string;
}

export interface DatosLicencia {
  v: number; producto: string; clave: string; codigo: string; cliente: string; sitio: string;
  tipo: "anual" | "perpetua" | "prueba"; vence: string | null; brazosMax: number; emitida: string;
}
export interface EstadoLicencia {
  estado: "activa" | "sin_licencia" | "vencida" | "revocada" | "otro_equipo" | "invalida";
  codigo: string;             // código de este equipo
  datos?: DatosLicencia;
  mensaje?: string;
  verificada?: string | null; // última verificación en línea
}
