import { supabase } from "@/integrations/supabase/client";

/**
 * Administración SaaS · Plan del local, vistas por plan y jefes de sucursal.
 *
 * Parte de la separación de `src/lib/saas.ts` por dominio (Fase 6). La
 * autorización real vive en las RPC/RLS de Supabase; este archivo sólo
 * traduce llamadas. Importa desde `@/lib/saas` (barrel) o desde aquí.
 */

/* ── Plan del local y jefes de sucursal (equipo del servicio) ─────────────── */

export interface JefeSucursal {
  id: string;
  name: string;
  views: string[];
  active: boolean;
  tiene_pin: boolean;
  created_at: string;
}

export async function fetchJefes(sucursalId: string): Promise<JefeSucursal[]> {
  const { data, error } = await supabase.rpc("saas_jefes_listar", { p_sucursal: sucursalId });
  if (error) throw new Error(error.message);
  return (data as JefeSucursal[] | null) ?? [];
}

export async function asignarJefe(opts: {
  sucursalId: string;
  nombre: string;
  pin?: string | null;
  views?: string[] | null;
  staffId?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_jefe_asignar", {
    p_sucursal: opts.sucursalId,
    p_nombre: opts.nombre,
    p_pin: opts.pin?.trim() || null,
    p_vistas: opts.views ?? null,
    p_staff: opts.staffId ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Cambia las vistas de una persona; la base las recorta al plan del local. */
export async function guardarVistas(staffId: string, views: string[]): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_vistas", {
    p_staff: staffId,
    p_vistas: views,
  });
  if (error) throw new Error(error.message);
}

/** Plan del local: qué vistas están contratadas. */
export async function guardarPlan(opts: {
  sucursalId: string;
  plan?: string | null;
  views?: string[] | null;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_plan_guardar", {
    p_sucursal: opts.sucursalId,
    p_plan: opts.plan ?? null,
    p_vistas: opts.views ?? null,
  });
  if (error) throw new Error(error.message);
}
