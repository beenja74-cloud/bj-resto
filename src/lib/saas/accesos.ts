import type { AppRole } from "@/lib/access";
import { supabase } from "@/integrations/supabase/client";

/**
 * Administración SaaS · Credenciales de entrada de cada restaurante.
 *
 * Parte de la separación de `src/lib/saas.ts` por dominio (Fase 6). La
 * autorización real vive en las RPC/RLS de Supabase; este archivo sólo
 * traduce llamadas. Importa desde `@/lib/saas` (barrel) o desde aquí.
 */

/* ── Credenciales de entrada de cada restaurante ─────────────────────────── */

export interface AccesoRestaurante {
  id: string;
  correo: string;
  clave: string;
  rol: AppRole;
  activo: boolean;
  usado_at: string | null;
  creado: string;
  nota: string | null;
  /** Vence si no se usa; `null` cuando el local ya entró. */
  expira_at: string | null;
}

export async function fetchAccesos(sucursalId: string): Promise<AccesoRestaurante[]> {
  const { data, error } = await supabase.rpc("saas_acceso_listar", { p_sucursal: sucursalId });
  if (error) throw new Error(error.message);
  return (data as AccesoRestaurante[] | null) ?? [];
}

export async function crearAcceso(opts: {
  sucursalId: string;
  correo: string;
  clave?: string | null;
  rol?: AppRole;
  nota?: string | null;
}): Promise<{ correo: string; clave: string }> {
  // La clave sólo viaja de vuelta en este momento: en la base queda cifrada.
  const { data, error } = await supabase.rpc("saas_acceso_crear", {
    p_sucursal: opts.sucursalId,
    p_correo: opts.correo,
    p_clave: opts.clave?.trim() || null,
    p_rol: opts.rol ?? "admin",
    p_nota: opts.nota ?? null,
  });
  if (error) throw new Error(error.message);
  const fila = (data as { correo: string; clave: string }[] | null)?.[0];
  if (!fila) throw new Error("No pudimos generar la credencial");
  return fila;
}

export async function revocarAcceso(id: string): Promise<void> {
  const { error } = await supabase.rpc("saas_acceso_revocar", { p_id: id });
  if (error) throw new Error(error.message);
}

/** El restaurante activa su acceso (ya con sesión iniciada). */
export async function canjearAcceso(
  clave: string,
): Promise<{ slug: string; nombre: string; rol: string } | null> {
  const { data, error } = await supabase.rpc("saas_acceso_canjear", { p_clave: clave });
  if (error) throw new Error(error.message);
  return (data as { slug: string; nombre: string; rol: string }[] | null)?.[0] ?? null;
}
