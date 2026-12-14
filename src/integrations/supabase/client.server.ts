import { createClient } from "@supabase/supabase-js";

/**
 * Cliente con service role: SÓLO para código de servidor verificado
 * (webhooks firmados, tareas de mantención). Salta RLS, nunca se importa
 * desde componentes ni desde el bundle del navegador.
 */
const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"] ?? "";
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";

export const supabaseAdmin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
