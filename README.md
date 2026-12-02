# Aforia 360 — medición y despacho de crudo (Electron)

*Antes "Cargadero CPF1". Creado por Diego Rodríguez.*

Vigila los 6 DL8000 por Modbus TCP, registra cada despacho, pega la medición sola al terminar el cargue, asigna el consecutivo de guía e imprime la **guía única**, el **tiquete de despacho** y el **tiquete de medición**. Todo local: base de datos SQLite en el mismo PC, sin internet.

## Flujo

1. **Nuevo despacho** (antes de cargar): placas, conductor, empresa, destino, brazo. Queda una orden abierta en el brazo.
2. **Cargue**: cuando el bit 18 de STATFLAG del DL8000 pasa de 1 a 0, el programa lee todo y pega la medición a esa orden (estado *Por cerrar*).
3. **Cierre**: laboratorio (API, BSW, sal), sellos, peso lleno → **Cerrar e imprimir guía**: asigna el número de guía y manda a la impresora la guía, el tiquete de despacho y el tiquete de medición. Copia en PDF en `Documentos\Aforia 360\AAAA-MM\`.

Al cerrar la ventana el programa queda en la bandeja del sistema (junto al reloj) y sigue leyendo. Para salir del todo: clic derecho en el ícono › *Salir*. Arranca solo con Windows.

## Instalar en el PC del cargadero

**Opción A — instalador:** ejecute `Aforia-360-Setup-1.2.0.exe` (pide permiso de administrador de Windows). Crea accesos en el escritorio y en el menú Inicio, y se desinstala desde *Configuración de Windows › Aplicaciones*. Si el programa está abierto, el instalador lo cierra para actualizarlo.

**Opción B — portátil:** descomprima `Aforia-360-1.2.0-win-x64.zip` en `C:\Aforia 360\` y abra `Aforia 360.exe`.

Windows puede mostrar "Windows protegió su PC" porque no está firmado: *Más información › Ejecutar de todas formas*.

**Actualizar desde Cargadero CPF1 1.x:** instale Aforia 360 y desinstale/borre la versión anterior. El historial y la configuración **se conservan** (siguen en `%APPDATA%\Cargadero CPF1\datos\`). Los PDF nuevos van a `Documentos\Aforia 360\`; los anteriores quedan en `Documentos\Cargadero CPF1\`.

**Compilar** (Node.js 22 LTS):

```bash
npm install
npm run build
npx electron-builder --win --x64          # carpeta win-unpacked + zip portátil
# Instalador: en Windows sirve "npm run dist"; en Linux, sin wine:
makensis -DVERSION=1.2.0 build-nsis/instalador.nsi
```

## Operador y administrador

- El **operador** abre el programa y trabaja sin clave: En vivo, Despachos y guías, **Guía e impresión** (datos por defecto de la guía, impresora, copias, BSW) e Historial. El consecutivo de guía no lo puede cambiar.
- El **administrador** pulsa *Administrador* (abajo en el menú) y entra con su clave. Se le habilitan **Configuración** y **Mapa de registros**. La sesión se cierra con *Salir de administrador* o sola tras 20 minutos sin usar esas pantallas.
- La primera vez que se pulsa *Administrador* el programa pide **crear la clave** (mínimo 6 caracteres). Se cambia en Configuración › Clave de administrador.
- Si se olvida la clave: cierre el programa y ábralo una vez con `"Aforia 360.exe" --restablecer-clave-admin`; la próxima vez pedirá crear una nueva.

## Primera puesta en marcha (en sitio, como administrador)

1. **Configuración**: confirme las IPs (vienen las del documento: 10.11.89.201…206). Al entrar se prueban todos; la columna *Conexión* muestra "En línea · ms" o "Sin respuesta".
2. **Orden de bytes**: marque la opción donde la línea de prueba muestre **K-Factor ≈ 500** y **temperatura real** (viene DCBA = conversión 71). Guardar.
3. **Mapa de registros** (pantalla nueva):
   - Elija un brazo y pulse **Leer ahora** (o active *Lectura continua*).
   - Pestaña **Campos del tiquete**: cada dato del tiquete (tiquete, horas, volúmenes, K-Factor, CTL, CPL, API, BSW…) tiene su registro asignado, el **valor leído en vivo**, el rango esperado y una marca **Correcto / Revisar / Sin dato**. Si un valor no cuadra, cambie el registro en la lista y verá el valor nuevo al instante.
   - **Vista previa del tiquete** arma el tiquete con la lectura actual sin guardarlo.
   - Pestaña **Registros Modbus**: agregue, quite o corrija registros (dirección, tipo f32/u32/u16, nombre de ROCLINK, alarma). *Ver los 4 órdenes de bytes* ayuda a encontrar el correcto. Los registros que se traslapan se marcan en rojo.
   - **Guardar mapa**: el monitor empieza a leer con el mapa nuevo de inmediato. *Restaurar de fábrica* vuelve a las tablas Reg Map 1-5 del documento.
4. **BSW**: *del DL8000* (lo trae y se puede corregir en el cierre) o *laboratorio* (se digita). Con el mapa verifique cuál DATA del SFP 1 es el BSW.
5. **Próximo N.º de guía**: el siguiente al último que se usó en papel.
6. **Impresora** y número de copias.

## Probar sin estar en planta

Dos terminales:

```bat
npm run simulador      :: 6 DL8000 falsos en 127.0.0.1:5020..5025 con los datos del tiquete 9120
npm run dev:sim        :: abre la app apuntando al simulador (datos aparte de los reales)
```

## Dónde quedan los datos

- Base de datos y configuración: `%APPDATA%\Cargadero CPF1\datos\` (`cargadero.db`, `config.json`). **Copie esa carpeta como respaldo** (USB o red) periódicamente.
- PDF: `Documentos\Aforia 360\` (o la carpeta elegida en Guía e impresión).

## Estructura

```
src/main/core/   motor sin interfaz (se puede probar con Node)
  modbus.ts      cliente Modbus TCP propio, SOLO función 03 (no puede escribir)
  registros.ts   mapa de registros de ROCLINK (Reg Map 1-5)
  dl8000.ts      lectura por bloques + prueba de orden de bytes
  monitor.ts     un ciclo por brazo, detección de fin de transacción
  calculos.ts    tiquete: CCF = CTL·CPL·MF, neto = estándar·(1−BSW/100)
  db.ts          SQLite (sql.js, sin compilar nada): mediciones, despachos, guías
src/main/        ventana, bandeja, IPC, impresión silenciosa + PDF, acceso de administrador
src/shared/      campos del tiquete (rangos de verificación) y mapa de fábrica
src/renderer/    React: En vivo, Despachos, Cierre, Historial, Configuración, documentos
scripts/         simulador y prueba del motor
```

## Notas

- Los totalizadores (~80 millones de Gls) llegan por Modbus en float de 32 bits: resolución ±4 Gls. VolBruto y VolEstándar se toman de los registros de la transacción (exactos); **VolIndic** sale de la resta y puede diferir unos galones del tiquete de ROCLINK.
- Si el programa estaba cerrado cuando terminó un cargue: *En vivo › Captura manual* o, en el cierre del despacho, *Leer brazo ahora* / asociar la medición.
- Un despacho con guía no se anula desde el programa (la guía ya salió con número).
