# Backend de licencias (Supabase · proyecto `aforia360`, ref gscvndimtornvrhyrvdr)

- Tablas: `clientes`, `licencias`, `activaciones`, `versiones`, `descargas`, `bitacora`, `admins` (RLS: solo correos en `admins`).
- `privado.claves_firma`: par Ed25519 para firmar licencias. Lo genera la función `activar` la primera vez; la privada no sale del servidor.
- Funciones: `activar` (POST, activa o verifica un equipo y devuelve la licencia firmada) y `descargar` (cuenta y redirige al instalador actual).
- Las migraciones se aplicaron con el conector de Supabase; su SQL está en el historial de migraciones del proyecto.
