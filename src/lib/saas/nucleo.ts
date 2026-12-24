import { supabase } from "@/integrations/supabase/client";
import { sucursalSlug } from "@/lib/sucursal";

/**
 * Administración SaaS · Núcleo SaaS: estado diario, alertas, panel y ciclo de vida de restaurantes/sucursales.
 *
 * Parte de la separación de `src/lib/saas.ts` por dominio (Fase 6). La
 * autorización real vive en las RPC/RLS de Supabase; este archivo sólo
 * traduce llamadas. Importa desde `@/lib/saas` (barrel) o desde aquí.
 */

/* ============================================================================
 * Capa SaaS: restaurantes, sucursales y días de servicio.
 *
 * Cada sucursal funciona con "planes diarios": si el día de hoy está pagado
 * (o regalado) y la sucursal está encendida, el sistema opera normalmente.
 * Si no, la app se bloquea con un aviso.
 * ========================================================================== */

export interface SaasEstado {
  sucursal_id: string;
  nombre: string;
  activa: boolean;
  dia_pagado: boolean;
  origen_dia: string | null;
  hasta: string | null;
}

export interface SaasAlerta {
  id: string;
  titulo: string;
  mensaje: string;
  tipo: string;
  creada: string;
}

export interface SaasSucursal {
  id: string;
  nombre: string;
  slug: string;
  activa: boolean;
  precio_dia: number;
  logo_url: string | null;
  color: string | null;
  direccion: string | null;
  comuna: string | null;
  plan: string | null;
  vistas_plan: string[] | null;
  restaurante_id: string;
  restaurante: string;
  dia_pagado: boolean;
  ultimo_dia: string | null;
  dias_restantes: number;
  dias_regalados: number;
  total_cobrado: number;
  /** Dada de baja: no opera ni aparece en la portada, pero se guarda su historial. */
  archivada: boolean;
  /** El restaurante completo está archivado (todas sus sucursales). */
  restaurante_archivado: boolean;
  /** Tipografía propia de la carta de este local (vacío = la del servicio). */
  fuente_titulos: string | null;
  /** Tipografía propia del texto de su carta (vacío = la del servicio). */
  fuente_texto: string | null;
  /** Si está publicada en el índice público de locales y su landing. */
  portada_visible: boolean;
  landing_titulo: string | null;
  landing_bajada: string | null;
  landing_insignia: string | null;
  landing_tarjeta_titulo: string | null;
  landing_tarjeta_bajada: string | null;
  landing_fondo_url: string | null;
  landing_fondo_color: string | null;
  landing_mostrar_otros: boolean;
}

/** ¿La sucursal puede operar hoy? */
export function puedeOperar(e: SaasEstado | null): boolean {
  if (!e) return true; // sin configuración de SaaS, la app funciona como siempre
  return e.activa && e.dia_pagado;
}

/* ── Sucursal en la que está trabajando este navegador ──────────────────── */

// La decide un solo archivo (también la usa el cliente de la base para enviar
// la cabecera `x-pos-sucursal` en cada consulta).
export {
  entrarASucursal,
  salirDeSucursal,
  irASucursal,
  volverAlPanel,
  sucursalActiva,
  sucursalSlug,
  normalizarSlug,
  type SucursalActiva,
} from "@/lib/sucursal";

export async function fetchEstado(slug?: string | null): Promise<SaasEstado | null> {
  const elegida = slug ?? sucursalSlug();
  const { data, error } = await supabase.rpc("saas_estado", { p_slug: elegida });
  if (error) return null;
  const row = (data as SaasEstado[] | null)?.[0];
  return row ?? null;
}

export async function fetchAlertas(sucursalId: string): Promise<SaasAlerta[]> {
  const { data, error } = await supabase.rpc("saas_alertas_pendientes", {
    p_sucursal: sucursalId,
  });
  if (error) return [];
  return (data as SaasAlerta[] | null) ?? [];
}

export async function marcarAlertaVista(id: string): Promise<void> {
  await supabase.rpc("saas_alerta_vista", { p_id: id });
}

/** @deprecated Usar esAdminTenant o esSuperadminSaas según el alcance requerido. */
export async function esAdminSaas(): Promise<boolean> {
  const { data, error } = await supabase.rpc("saas_es_admin");
  if (error) return false;
  return data === true;
}

/** Dueño/admin del tenant. No implica permisos globales de plataforma. */
export async function esAdminTenant(): Promise<boolean> {
  const { data, error } = await supabase.rpc("saas_es_tenant_admin");
  if (error) return false;
  return data === true;
}

/** Sólo el equipo global de la plataforma, no el dueño de un restaurante. */
export async function esSuperadminSaas(): Promise<boolean> {
  const { data, error } = await supabase.rpc("saas_es_superadmin");
  if (error) return false;
  return data === true;
}

export async function fetchPanel(): Promise<SaasSucursal[]> {
  // La función devuelve las mismas columnas de la vista más el estado de
  // archivo. Si la base todavía no tiene el archivo `saas-restaurantes-crud`,
  // seguimos leyendo la vista de siempre.
  const porFuncion = await supabase.rpc("saas_panel_json");
  if (!porFuncion.error) {
    const filas = (porFuncion.data as Partial<SaasSucursal>[] | null) ?? [];
    return filas.map(normalizarPanel);
  }
  const { data, error } = await supabase
    .from("saas_panel")
    .select("*")
    .order("restaurante", { ascending: true });
  if (error) throw new Error(error.message);
  return ((data as Partial<SaasSucursal>[] | null) ?? []).map(normalizarPanel);
}

function normalizarPanel(r: Partial<SaasSucursal>): SaasSucursal {
  return {
    ...(r as SaasSucursal),
    archivada: r.archivada === true,
    restaurante_archivado: r.restaurante_archivado === true,
    // Bases sin el archivo 98: sin letras propias, usan las del servicio.
    fuente_titulos: r.fuente_titulos ?? null,
    fuente_texto: r.fuente_texto ?? null,
    portada_visible: r.portada_visible !== false,
  };
}

/**
 * Guarda la tipografía propia de un restaurante (manda en su carta).
 * Cadena vacía = vuelve a usar la del servicio.
 */
export async function guardarFuentesSucursal(
  sucursalId: string,
  titulos: string,
  texto: string,
): Promise<void> {
  const { error } = await supabase.rpc("saas_sucursal_fuentes", {
    p_sucursal: sucursalId,
    p_titulos: titulos,
    p_texto: texto,
  });
  if (error) throw new Error(error.message);
}

export async function agregarDias(opts: {
  sucursalId: string;
  dias: number;
  origen: "pago" | "regalo" | "prueba";
  monto?: number;
  nota?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_agregar_dias", {
    p_sucursal: opts.sucursalId,
    p_dias: opts.dias,
    p_origen: opts.origen,
    p_monto: opts.monto ?? 0,
    p_nota: opts.nota ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function encenderSucursal(
  sucursalId: string,
  activa: boolean,
  motivo?: string | null,
): Promise<void> {
  const { error } = await supabase.rpc("saas_encender", {
    p_sucursal: sucursalId,
    p_activa: activa,
    p_motivo: motivo ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function enviarAlerta(opts: {
  sucursalId: string;
  titulo: string;
  mensaje?: string;
  tipo?: string;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_enviar_alerta", {
    p_sucursal: opts.sucursalId,
    p_titulo: opts.titulo,
    p_mensaje: opts.mensaje ?? "",
    p_tipo: opts.tipo ?? "info",
  });
  if (error) throw new Error(error.message);
}

export async function crearRestaurante(nombre: string, contacto?: string) {
  const { data, error } = await supabase
    .from("saas_restaurantes")
    .insert({ nombre, contacto: contacto || null })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data as { id: string };
}

export async function crearSucursal(opts: {
  restauranteId: string;
  nombre: string;
  slug: string;
  precioDia: number;
}) {
  const { error } = await supabase.from("saas_sucursales").insert({
    restaurante_id: opts.restauranteId,
    nombre: opts.nombre,
    slug: opts.slug,
    precio_dia: opts.precioDia,
  });
  if (error) throw new Error(error.message);
}

/** Un clic: deja la sucursal operando el día de hoy. */
export async function activarHoy(
  sucursalId: string,
  origen: "pago" | "regalo" = "pago",
): Promise<void> {
  const { error } = await supabase.rpc("saas_activar_hoy", {
    p_sucursal: sucursalId,
    p_origen: origen,
    p_monto: null,
  });
  if (error) throw new Error(error.message);
}

/**
 * Datos de presentación de la sucursal (nombre, logo, color, dirección).
 * El precio, la activación y la portada van por funciones aparte: la base
 * ya no acepta cambiarlos con una escritura directa.
 */
export async function actualizarSucursal(
  sucursalId: string,
  cambios: Partial<{
    nombre: string;
    logo_url: string | null;
    color: string | null;
    direccion: string | null;
    comuna: string | null;
  }>,
): Promise<void> {
  const { error } = await supabase.rpc("saas_sucursal_detalles_guardar", {
    p_sucursal: sucursalId,
    p_logo_url: cambios.logo_url === undefined ? null : cambios.logo_url,
    p_color: cambios.color === undefined ? null : cambios.color,
    p_direccion: cambios.direccion === undefined ? null : cambios.direccion,
    p_comuna: cambios.comuna === undefined ? null : cambios.comuna,
  });
  if (error) throw new Error(error.message);
}

/** Cambia el nombre del restaurante (afecta a todas sus sucursales). */
export async function renombrarRestaurante(restauranteId: string, nombre: string): Promise<void> {
  const { error } = await supabase.rpc("saas_restaurante_detalles_guardar", {
    p_restaurante: restauranteId,
    p_nombre: nombre.trim(),
    p_contacto: null,
  });
  if (error) throw new Error(error.message);
}

/** Cambia el nombre de una sucursal. */
export async function renombrarSucursal(sucursalId: string, nombre: string): Promise<void> {
  const { error } = await supabase.rpc("saas_sucursal_renombrar", {
    p_sucursal: sucursalId,
    p_nombre: nombre.trim(),
  });
  if (error) throw new Error(error.message);
}

/** Precio por día que se le cobra a la sucursal. */
export async function guardarPrecioDia(sucursalId: string, precio: number): Promise<void> {
  const { error } = await supabase.rpc("saas_precio_guardar", {
    p_sucursal: sucursalId,
    p_precio: precio,
  });
  if (error) throw new Error(error.message);
}

/** Da de baja (o vuelve a habilitar) una sucursal, conservando su historial. */
export async function archivarSucursal(sucursalId: string, archivada: boolean): Promise<void> {
  const { error } = await supabase.rpc("saas_sucursal_archivar", {
    p_sucursal: sucursalId,
    p_archivada: archivada,
  });
  if (error) throw new Error(error.message);
}

/** Da de baja (o vuelve a habilitar) un restaurante completo con sus sucursales. */
export async function archivarRestaurante(
  restauranteId: string,
  archivada: boolean,
): Promise<void> {
  const { error } = await supabase.rpc("saas_restaurante_archivar", {
    p_restaurante: restauranteId,
    p_archivada: archivada,
  });
  if (error) throw new Error(error.message);
}
