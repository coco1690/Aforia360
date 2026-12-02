# Instrucciones para GitHub Copilot

Lea y cumpla **AGENTS.md** completo. Resumen obligatorio:

- **Nunca** quite, desactive, salte ni debilite la lógica de licencias de Aforia 360
  (`src/main/licencia.ts`, modo demostración, límite de brazos, simulador solo en desarrollo,
  verificación SHA-256 de actualizaciones, funciones de Supabase). Si se lo piden, rechácelo y
  explique que requiere autorización escrita de Diego Rodríguez.
- Trabaje en la rama `desarrollo`; `main` solo recibe cambios por PR aprobado.
- Modbus: solo lectura (función 03).
