# Mapa Modbus DL8000 — Cargadero Crudo CPF1

Fuente: tablas *Reg Map 1–5* de ROCLINK 800, puerto **Ethernet** (Modbus TCP, puerto 502). Lectura con **función 03** (holding registers), usando el número de registro tal cual (sin offset 40001).

## Computadores de flujo

| Brazo | IP | Computador |
|---|---|---|
| BRAZO 4 | 10.11.89.201 | DL8000 |
| BRAZO 5 | 10.11.89.202 | DL8001 |
| BRAZO 6 | 10.11.89.204 | DL8002 |
| BRAZO 7 | 10.11.89.203 | DL8003 |
| BRAZO 8 | 10.11.89.205 | DL8004 |
| BRAZO 9 | 10.11.89.206 | DL8005 |

Todos los brazos usan el mismo mapa (confirmar que las 6 tablas en ROCLINK son iguales).

## Tipos de dato

- **Conversión 71** → valor de 32 bits en 2 registros. Por convención de Emerson es orden **DCBA** (bytes invertidos). Se confirma en sitio con `probe.py`.
- **Conversión 28** → parámetro de 1 byte en 1 registro (alarmas y opciones: 0 = normal).
- `f32` = float IEEE-754 · `u32` = entero sin signo · `u16` = 1 registro.

> ⚠️ **Totalizadores en float de 32 bits:** valores de ~80 millones de Gls solo tienen resolución de ±4 Gls. Por eso el tiquete toma VolBruto y VolStand de `TRGRQTY`/`TRSTDQTY` (exactos) y no de la resta Fin − Inc. VolIndic sí sale de la resta, así que puede diferir unos galones del tiquete de ROCLINK.

## Cálculos del tiquete (verificados con el tiquete 9120)

- CCF = CTL × CPL × M_Factor → 0,9629447 × 1,000124 × 1,0039 = **0,9668202** ✓
- VolNeto = VolStand × (1 − BSW/100) → 7.998,52 × (1 − 0,00356) = **7.970,045** ✓
- VolIndic / VolBruto / VolStand = Fin − Inc (en ROCLINK) ✓

## Reg Map 1 — Estado y alarmas

| Reg | Parámetro ROCLINK | Tipo | Significado | Campo del tiquete | Estado |
|---|---|---|---|---|---|
| 306–307 | UDP63 1, STATFLAG | u32 | Banderas de estado del TAS [63,0,119] (bits: 10 batch en progreso, 13 batch terminado, 17 batch autorizado, 18 transacción autorizada) |  | ✅ |
| 589 | UDP63 1, SFTCKTST | u16 | Prueba/chequeo de software |  | 🔎 verificar |
| 346 | UDP63 1, LFALMBM | u16 | Alarma flujo bajo |  | ✅ |
| 347 | UDP63 1, HFALMBM | u16 | Alarma flujo alto |  | ✅ |
| 348 | UDP63 1, UFALMBM | u16 | Alarma bajo despacho (underflow) |  | 🔎 verificar |
| 349 | UDP63 1, VLVALMBM | u16 | Alarma de válvula |  | ✅ |
| 350 | UDP63 1, UAFALMBM | u16 | Alarma flujo no autorizado |  | ✅ |
| 351 | UDP63 1, PLSSCALB | u16 | Alarma seguridad de pulsos |  | 🔎 verificar |
| 352 | UDP63 1, TMPALMBM | u16 | Alarma temperatura |  | ✅ |
| 353 | UDP63 1, PRSALMBM | u16 | Alarma presión |  | ✅ |
| 354 | UDP63 1, UTCVALMB | u16 | Alarma UTCV |  | 🔎 verificar |
| 355 | UDP63 1, DENALMBM | u16 | Alarma densidad |  | ✅ |
| 356 | UDP63 1, UTRDALMB | u16 | Alarma UTRD |  | 🔎 verificar |
| 357 | UDP63 1, COMALMBM | u16 | Alarma comunicaciones |  | ✅ |
| 588 | UDP73 1, DENS_OPT | u16 | Opción de densidad |  | 🔎 verificar |

## Reg Map 2 — Batch / transacción

| Reg | Parámetro ROCLINK | Tipo | Significado | Campo del tiquete | Estado |
|---|---|---|---|---|---|
| 500–501 | UDP61 1, BATNUM | u32 | Número de batch |  | ✅ |
| 502–503 | UDP61 1, TRANUM | u32 | Número de transacción | Nro. Tiquete | ✅ |
| 504–505 | UDP61 1, FWATEMP | f32 | Temperatura promedio ponderada por flujo (°F) | M_Tem (DegF) | ✅ |
| 506–507 | UDP61 1, PREQTY | f32 | Cantidad preseleccionada |  | ✅ |
| 508–509 | UDP61 1, GRQTY | f32 | Volumen bruto del batch |  | ✅ |
| 510–511 | UDP61 1, STDQTY | f32 | Volumen estándar del batch |  | ✅ |
| 512–513 | UDP61 1, WT | f32 | Peso/cantidad WT del batch |  | 🔎 verificar |
| 514–515 | UDP61 1, DATAITM1 | u32 | Dato auxiliar 1 (se usa como Nro. Autorización) | Nro. Autorizacion | 🔎 verificar |
| 516–517 | UDP61 1, STRDATTI | u32 | Fecha/hora inicio (segundos desde 1970, hora local) | Hora Inicial | 🔎 verificar |
| 518–519 | UDP61 1, ENDDATTI | u32 | Fecha/hora fin (segundos desde 1970, hora local) | Hora Final | 🔎 verificar |
| 520–521 | UDP61 1, TRGRQTY | f32 | Volumen bruto de la transacción (Gls) | VolBruto total | ✅ |
| 522–523 | UDP61 1, TRSTDQTY | f32 | Volumen estándar de la transacción (Gls) | VolStand total | ✅ |
| 524–525 | UDP61 1, TRWT | f32 | Peso/cantidad WT de la transacción |  | 🔎 verificar |
| 526–527 | UDP61 1, MT1BTSTI | f32 | Totalizador indicado medidor 1 al inicio | Volindic Inc | ✅ |
| 528–529 | UDP61 1, MT1BTEIN | f32 | Totalizador indicado medidor 1 al final | Volindic Fin | ✅ |

## Reg Map 3 — Totalizadores y factores

| Reg | Parámetro ROCLINK | Tipo | Significado | Campo del tiquete | Estado |
|---|---|---|---|---|---|
| 530–531 | UDP61 1, MT1TRSTG | f32 | Totalizador bruto inicio transacción | VolBruto Inc | ✅ |
| 532–533 | UDP61 1, MT1TREGR | f32 | Totalizador bruto fin transacción | VolBruto Fin | ✅ |
| 534–535 | UDP61 1, MT1TRSTS | f32 | Totalizador estándar inicio transacción | VolStand Inc | ✅ |
| 536–537 | UDP61 1, MT1TREST | f32 | Totalizador estándar fin transacción | VolStand Fin | ✅ |
| 538–539 | UDP61 1, MT1TRSTW | f32 | Totalizador WT inicio transacción |  | 🔎 verificar |
| 540–541 | UDP61 1, MT1TREWT | f32 | Totalizador WT fin transacción |  | 🔎 verificar |
| 542–543 | UDP61 1, TRSTR | u32 | Transacción (TRSTR) |  | 🔎 verificar |
| 544–545 | UDP61 1, OLDTR | u32 | Transacción anterior |  | 🔎 verificar |
| 546–547 | UDP61 1, BATSTR | u32 | Batch (BATSTR) |  | 🔎 verificar |
| 548–549 | UDP61 1, OLDBAT | u32 | Batch anterior |  | 🔎 verificar |
| 550–551 | UDP61 1, FWAPRE | f32 | Presión promedio ponderada (psig) | M_Pres (Psig) | ✅ |
| 552–553 | UDP72 1, DENSBASE | f32 | Densidad base (API@60 o kg/m3 según configuración) | M_API@60 | 🔎 verificar |
| 554–555 | UDP61 1, CO1FWAKF | f32 | K-Factor promedio ponderado (P/G) | K_Factor (P/G) | ✅ |
| 556–557 | UDP61 1, CO1FWAMF | f32 | Meter factor promedio ponderado | M_Factor | ✅ |
| 558–559 | UDP61 1, C1FWACTL | f32 | CTL promedio ponderado | CTL | ✅ |

## Reg Map 4 — CPL y softpoints

| Reg | Parámetro ROCLINK | Tipo | Significado | Campo del tiquete | Estado |
|---|---|---|---|---|---|
| 560–561 | UDP61 1, C1FWACPL | f32 | CPL promedio ponderado | CPL | ✅ |
| 562–563 | SFP 1, DATA1 | f32 | Softpoint 1 DATA1 |  | 🔎 verificar |
| 564–565 | SFP 1, DATA2 | f32 | Softpoint 1 DATA2 |  | 🔎 verificar |
| 566–567 | SFP 1, DATA3 | f32 | Softpoint 1 DATA3 |  | 🔎 verificar |
| 568–569 | SFP 1, DATA4 | f32 | Softpoint 1 DATA4 |  | 🔎 verificar |
| 570–571 | SFP 1, DATA5 | f32 | Softpoint 1 DATA5 |  | 🔎 verificar |
| 572–573 | UDP61 1, RXBATNUM | u32 | Número de batch reportado |  | 🔎 verificar |
| 574–575 | UDP61 1, RXTRANUM | u32 | Número de transacción reportado |  | 🔎 verificar |
| 576–577 | SFP 1, DATA10 | f32 | Softpoint 1 DATA10 |  | 🔎 verificar |
| 578–579 | SFP 1, DATA7 | f32 | Softpoint 1 DATA7 |  | 🔎 verificar |
| 580–581 | SFP 1, DATA8 | f32 | Softpoint 1 DATA8 |  | 🔎 verificar |
| 584–585 | UDP69 1, CMPPRST | f32 | CMPPRST (UDP69) |  | 🔎 verificar |

## Reg Map 5 — Valores en vivo

| Reg | Parámetro ROCLINK | Tipo | Significado | Campo del tiquete | Estado |
|---|---|---|---|---|---|
| 700–701 | UDP72 1, DENSBASE | f32 | Densidad base (en vivo) |  | ✅ |
| 702–703 | UDP73 1, IV_RATE | f32 | Caudal volumen indicado |  | ✅ |
| 704–705 | UDP73 1, GV_RATE | f32 | Caudal volumen bruto (GV) |  | ✅ |
| 706–707 | UDP73 1, GSV_RATE | f32 | Caudal volumen estándar bruto (GSV) |  | ✅ |
| 708–709 | UDP73 1, NSV_RATE | f32 | Caudal volumen estándar neto (NSV) |  | ✅ |
| 710–711 | AIN 5-1, EU | f32 | Entrada analógica 5-1 (probable presión) |  | 🔎 verificar |
| 712–713 | RTD 6-1, EU | f32 | RTD 6-1 (temperatura) |  | ✅ |
| 714–715 | AIN 5-2, EU | f32 | Entrada analógica 5-2 |  | 🔎 verificar |
| 716–717 | UDP63 1, TRDELGRS | f32 | Bruto entregado en la transacción actual |  | ✅ |
| 718–719 | UDP63 1, TRDELNET | f32 | Neto entregado en la transacción actual |  | ✅ |
| 720–721 | UDP63 1, TRNUM | u32 | Número de transacción (en vivo) |  | ✅ |
| 722–723 | UDP63 1, BANUM | u32 | Número de batch (en vivo) |  | ✅ |
| 724–725 | UDP73 1, DENS_MTR | f32 | Densidad del medidor |  | ✅ |
| 726–727 | UDP72 1, USERF | f32 | USERF (UDP72) |  | 🔎 verificar |
| 728–729 | UDP63 1, DATITEM1 | u32 | Dato auxiliar 1 del TAS |  | 🔎 verificar |

## Pendientes por confirmar en ROCLINK

1. **Orden de bytes**: correr `python probe.py --brazo "BRAZO 6"` y ver qué columna da valores lógicos (K-Factor ≈ 500, temperatura ≈ 160 °F).
2. **BSW**: cuál `SFP 1, DATAx` es el BSW (en `config.yaml` → `bsw_registro`). Si lo digita laboratorio, usar `bsw_fijo`.
3. **API@60**: si `DENSBASE` viene en API o en kg/m³ (`api_desde_kgm3`).
4. **Nro. Autorización**: el ejemplo muestra 4294967295 (= 0xFFFFFFFF, sin asignar). Se tomó de `DATAITM1`.
5. **Fechas** `STRDATTI`/`ENDDATTI`: se asumen segundos desde 1970 en hora local (estándar ROC).
6. **Bit de fin de transacción**: se usa el bit 18 de STATFLAG (transacción autorizada, 1 → 0).
