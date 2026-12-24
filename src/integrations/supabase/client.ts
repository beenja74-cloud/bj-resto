import { createClient } from "@supabase/supabase-js";
import { getPosToken } from "@/lib/pos-session";
import { deviceId } from "@/lib/device";
import { sucursalSlug } from "@/lib/sucursal";
import { timedFetch } from "@/lib/signal-quality";

// Publishable (anon) credentials — safe to ship in the client bundle.
export const SUPABASE_URL =
  import.meta.env["VITE_SUPABASE_URL"] ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
  "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";

/**
 * Toda petición lleva el token del turno en `x-pos-token`. Las políticas de
 * lectura de las tablas sensibles (pagos, caja, finanzas, personal,
 * inventario) exigen un turno válido; sin token sólo se ve la carta pública.
 *
 * Además viaja `x-pos-sucursal`: el local en el que está trabajando este
 * navegador (la carta pública por dirección `/c/<sucursal>` o la sucursal que
 * abrió el dueño del software). Sin esa cabecera la base responde con la
 * sucursal de la instalación, así que enviarla es lo que hace real la
 * separación entre locales.
 */
// Mide tiempos reales de respuesta para avisar "señal lenta" sin pedir nada extra.
const measuredFetch = timedFetch((input, init) => fetch(input, init));

const fetchWithPosToken: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers);
  const token = getPosToken();
  if (token) headers.set("x-pos-token", token);
  // Identidad del equipo: el bloqueo por PIN fallido se cuenta por tablet, no
  // por IP (en el local todos salen por el mismo router).
  try {
    headers.set("x-pos-device", deviceId());
  } catch {
    /* sin localStorage seguimos sin cabecera de equipo */
  }
  try {
    const suc = sucursalSlug();
    if (suc) headers.set("x-pos-sucursal", suc);
  } catch {
    /* sin sucursal declarada manda la de la instalación */
  }
  return measuredFetch(input, { ...init, headers });
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: "orderly-auth",
  },
  global: { fetch: fetchWithPosToken },
});
