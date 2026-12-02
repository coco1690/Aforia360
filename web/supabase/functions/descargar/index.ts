// Aforia 360 · descarga del instalador: cuenta la descarga y redirige a la versión actual.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  const { data: v } = await db.from("versiones").select("version, url").eq("actual", true).maybeSingle();
  if (!v) return new Response("No hay instalador publicado todavía", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const origen = new URL(req.url).searchParams.get("origen") === "programa" ? "programa" : "web";
  await db.from("descargas").insert({ version: v.version, origen });
  return new Response(null, { status: 302, headers: { Location: v.url, "Cache-Control": "no-store" } });
});
