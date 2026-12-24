import type { AppRole } from "@/lib/access";
import { supabase } from "@/integrations/supabase/client";

/**
 * Administración SaaS · Equipo de cada sucursal: alta, datos, PIN, RUT, baja y traslado de personal.
 *
 * Parte de la separación de `src/lib/saas.ts` por dominio (Fase 6). La
 * autorización real vive en las RPC/RLS de Supabase; este archivo sólo
 * traduce llamadas. Importa desde `@/lib/saas` (barrel) o desde aquí.
 */

/* ── Equipo de cada sucursal (sólo el dueño del software) ────────────────── */

export interface SaasEmpleado {
  id: string;
  name: string;
  role: AppRole;
  views: string[];
  active: boolean;
  tiene_pin: boolean;
  rut_configurado: boolean;
  email: string | null;
  created_at: string;
}

export async function fetchEquipo(sucursalId: string): Promise<SaasEmpleado[]> {
  const { data, error } = await supabase.rpc("saas_staff_listar", { p_sucursal: sucursalId });
  if (error) throw error;
  return (data as SaasEmpleado[] | null) ?? [];
}

export async function crearEmpleado(opts: {
  sucursalId: string;
  nombre: string;
  rol: AppRole;
  pin: string;
  rut: string;
  views?: string[];
}): Promise<string> {
  const { data, error } = await supabase.rpc("saas_staff_crear", {
    p_sucursal: opts.sucursalId,
    p_nombre: opts.nombre,
    p_rol: opts.rol,
    p_pin: opts.pin,
    p_views: opts.views ?? null,
    p_rut: opts.rut,
  });
  if (error) throw error;
  return String(data);
}

export async function guardarCorreoEmpleado(staffId: string, correo: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_correo_guardar", {
    p_staff: staffId,
    p_correo: correo,
  });
  if (error) throw error;
}

export async function guardarEmpleado(opts: {
  staffId: string;
  nombre?: string;
  rol?: AppRole;
  views?: string[];
  activo?: boolean;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_guardar", {
    p_staff: opts.staffId,
    p_nombre: opts.nombre ?? null,
    p_rol: opts.rol ?? null,
    p_views: opts.views ?? null,
    p_activo: opts.activo ?? null,
  });
  if (error) throw error;
}

export async function cambiarPinEmpleado(staffId: string, pin: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_pin", { p_staff: staffId, p_pin: pin });
  if (error) throw error;
}

export async function guardarRutEmpleado(staffId: string, rut: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_rut_guardar", {
    p_staff: staffId,
    p_rut: rut,
  });
  if (error) throw error;
}

export async function eliminarEmpleado(staffId: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_eliminar", { p_staff: staffId });
  if (error) throw error;
}

export async function moverEmpleado(staffId: string, sucursalId: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_mover", {
    p_staff: staffId,
    p_sucursal: sucursalId,
  });
  if (error) throw error;
}
