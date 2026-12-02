// Aforia 360 · activación de licencias por equipo.
// POST { accion: "activar" | "verificar", clave, codigo, metodo?: "en_linea" | "archivo", nombreEquipo?, version? }
// Devuelve un archivo de licencia firmado con Ed25519: { datos: "<json>", firma: "<base64>" }.
// La clave privada se genera aquí la primera vez y se guarda en la base; nunca sale del servidor.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const error = (mensaje: string, status = 400) => json({ ok: false, error: mensaje }, status);

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const RE_CLAVE = /^AF360-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const RE_CODIGO = /^AF36-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

let llavePrivada: CryptoKey | null = null;
async function firmar(datos: string): Promise<string> {
  if (!llavePrivada) {
    let { data } = await db.rpc("claves_firma_obtener");
    if (!data) {
      const par = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]) as CryptoKeyPair;
      const privada = await crypto.subtle.exportKey("jwk", par.privateKey);
      const publica = await crypto.subtle.exportKey("jwk", par.publicKey);
      ({ data } = await db.rpc("claves_firma_guardar", { privada, publica }));
    }
    llavePrivada = await crypto.subtle.importKey("jwk", data.privada, { name: "Ed25519" }, false, ["sign"]);
  }
  const firma = new Uint8Array(await crypto.subtle.sign("Ed25519", llavePrivada, new TextEncoder().encode(datos)));
  return btoa(String.fromCharCode(...firma));
}

const hoy = () => new Date().toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return error("Método no permitido", 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return error("Solicitud inválida"); }

  const accion = b.accion === "verificar" ? "verificar" : "activar";
  const clave = String(b.clave ?? "").trim().toUpperCase();
  const codigo = String(b.codigo ?? "").trim().toUpperCase();
  const metodo = b.metodo === "archivo" ? "archivo" : "en_linea";
  if (!RE_CLAVE.test(clave)) return error("La clave de licencia no tiene el formato AF360-XXXX-XXXX-XXXX");
  if (!RE_CODIGO.test(codigo)) return error("El código de equipo no tiene el formato AF36-XXXX-XXXX-XXXX");

  const { data: lic } = await db.from("licencias").select("*, clientes(nombre)").eq("clave", clave).maybeSingle();
  if (!lic) return error("La clave de licencia no existe", 404);
  if (lic.revocada) return error("Esta licencia fue revocada. Comuníquese con Novura.", 403);
  if (lic.vence && lic.vence < hoy()) return error(`Esta licencia venció el ${lic.vence}. Comuníquese con Novura para renovarla.`, 403);

  if (accion === "verificar") {
    const { data: propia } = await db.from("activaciones").select("*").eq("licencia_id", lic.id).eq("codigo_equipo", codigo).eq("activa", true).maybeSingle();
    if (!propia) return error("Este equipo ya no está activado con esta licencia", 403);
    await db.from("activaciones").update({ ultima_verificacion: new Date().toISOString(), version_app: b.version ?? propia.version_app }).eq("id", propia.id);
  } else {
    // Comprobación y registro en una sola operación de la base (respeta el límite aunque lleguen dos a la vez)
    const { data: r, error: e } = await db.rpc("activar_equipo", {
      p_licencia: lic.id, p_codigo: codigo, p_metodo: metodo,
      p_nombre: b.nombreEquipo ? String(b.nombreEquipo).slice(0, 80) : null, p_version: b.version ? String(b.version).slice(0, 20) : null,
    });
    if (e) return error("No se pudo registrar la activación", 500);
    if (r === "limite") {
      return error(`Esta licencia ya está activada en ${lic.equipos_max === 1 ? "otro equipo" : `${lic.equipos_max} equipos`}. Para pasarla a este equipo, pida a Novura que libere el anterior.`, 409);
    }
  }

  // Archivo de licencia: los datos van como texto exacto para que la firma se verifique byte a byte
  const datos = JSON.stringify({
    v: 1, producto: "Aforia 360", clave, codigo,
    cliente: lic.clientes?.nombre ?? "", sitio: lic.sitio, tipo: lic.tipo,
    vence: lic.vence, brazosMax: lic.brazos_max, emitida: new Date().toISOString(),
  });
  return json({ ok: true, licencia: { datos, firma: await firmar(datos) } });
});
