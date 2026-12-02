import { createClient } from "@supabase/supabase-js";

// Clave publicable: es pública por diseño. La seguridad la dan las reglas RLS de la base.
export const SUPABASE_URL = "https://gscvndimtornvrhyrvdr.supabase.co";
const PUBLICABLE = "sb_publishable_E5coQZBSBgFnpYskwCOVXg_NlM4J6xr";
export const supabase = createClient(SUPABASE_URL, PUBLICABLE);
export const FUNCIONES = `${SUPABASE_URL}/functions/v1`;
