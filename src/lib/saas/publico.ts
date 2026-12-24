import { supabase } from "@/integrations/supabase/client";
import { sucursalSlug } from "@/lib/sucursal";

/**
 * Administración SaaS · Superficie pública: sucursales por dirección, landing y portada de la carta.
 *
 * Parte de la separación de `src/lib/saas.ts` por dominio (Fase 6). La
 * autorización real vive en las RPC/RLS de Supabase; este archivo sólo
 * traduce llamadas. Importa desde `@/lib/saas` (barrel) o desde aquí.
 */

/* ── Sucursales visibles para la carta pública por dirección ─────────────── */

export interface SucursalPublica {
  slug: string;
  nombre: string;
  restaurante: string;
  restaurante_id: string | null;
  activa: boolean;
  archivada: boolean;
  restaurante_archivado: boolean;
  dia_pagado: boolean;
  logo_url: string | null;
  color: string | null;
  direccion: string | null;
  comuna: string | null;
  /** ¿Se muestra en la portada /carta? Lo decide el equipo del servicio. */
  portada_visible: boolean;
  /** Posición en la portada: menor número, más arriba. */
  portada_orden: number;
  /** Tipografía propia del local para su carta (vacío = la del servicio). */
  fuente_titulos: string | null;
  fuente_texto: string | null;
  landing_titulo: string | null;
  landing_bajada: string | null;
  landing_insignia: string | null;
  landing_tarjeta_titulo: string | null;
  landing_tarjeta_bajada: string | null;
  landing_fondo_url: string | null;
  landing_fondo_color: string | null;
  landing_mostrar_otros: boolean;
}

const MARCADOR_LOCAL_NO_PUBLICO =
  /(?:^|[^a-z0-9])(?:test|testing|demo|prueba|ejemplo|deprecated|deprecado|obsoleto|obsolete)(?:$|[^a-z0-9])/i;

export async function fetchSucursalesPublicas(): Promise<SucursalPublica[]> {
  const { data, error } = await supabase.rpc("saas_sucursales_publicas");
  if (error) return [];
  // Las bases que todavía no corrieron el archivo 80 no devuelven logo ni
  // color: los completamos vacíos para que la portada siga funcionando.
  return ((data as Partial<SucursalPublica>[] | null) ?? [])
    .map((r) => ({
      slug: String(r.slug ?? ""),
      nombre: String(r.nombre ?? ""),
      restaurante: String(r.restaurante ?? ""),
      restaurante_id: r.restaurante_id ?? null,
      activa: r.activa !== false,
      archivada: r.archivada === true,
      restaurante_archivado: r.restaurante_archivado === true,
      dia_pagado: r.dia_pagado === true,
      logo_url: r.logo_url ?? null,
      color: r.color ?? null,
      direccion: r.direccion ?? null,
      comuna: r.comuna ?? null,
      // Bases sin el archivo 96: todos visibles y sin orden propio.
      portada_visible: r.portada_visible !== false,
      portada_orden: Number(r.portada_orden ?? 0),
      // Bases sin el archivo 98: sin letras propias.
      fuente_titulos: r.fuente_titulos ?? null,
      fuente_texto: r.fuente_texto ?? null,
      landing_titulo: r.landing_titulo ?? null,
      landing_bajada: r.landing_bajada ?? null,
      landing_insignia: r.landing_insignia ?? null,
      landing_tarjeta_titulo: r.landing_tarjeta_titulo ?? null,
      landing_tarjeta_bajada: r.landing_tarjeta_bajada ?? null,
      landing_fondo_url: r.landing_fondo_url ?? null,
      landing_fondo_color: r.landing_fondo_color ?? null,
      landing_mostrar_otros: r.landing_mostrar_otros !== false,
    }))
    .filter(
      (local) =>
        local.activa &&
        !local.archivada &&
        !local.restaurante_archivado &&
        !MARCADOR_LOCAL_NO_PUBLICO.test(`${local.slug} ${local.nombre} ${local.restaurante}`),
    );
}

export interface LandingSucursal {
  titulo: string;
  bajada: string;
  insignia: string;
  tarjetaTitulo: string;
  tarjetaBajada: string;
  fondoUrl: string;
  fondoColor: string;
  mostrarOtros: boolean;
}

export async function guardarLandingSucursal(
  sucursalId: string,
  landing: LandingSucursal,
): Promise<void> {
  const { error } = await supabase.rpc("saas_sucursal_landing_guardar", {
    p_sucursal: sucursalId,
    p_titulo: landing.titulo,
    p_bajada: landing.bajada,
    p_insignia: landing.insignia,
    p_tarjeta_titulo: landing.tarjetaTitulo,
    p_tarjeta_bajada: landing.tarjetaBajada,
    p_fondo_url: landing.fondoUrl,
    p_fondo_color: landing.fondoColor,
    p_mostrar_otros: landing.mostrarOtros,
  });
  if (error) throw new Error(error.message);
}

/** Alta operativa desde el panel del jefe: sólo garzón y sujeta al plan. */
export async function crearGarzonJefe(opts: {
  sucursalSlug: string;
  nombre: string;
  pin: string;
  rut: string;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_jefe_garzon_crear_slug", {
    p_slug: opts.sucursalSlug,
    p_nombre: opts.nombre,
    p_pin: opts.pin,
    p_rut: opts.rut,
  });
  if (error) throw error;
}

/* ── Portada de la carta pública (/carta) ─────────────────────────────────── */

export interface PortadaCarta {
  titulo: string;
  bajada: string;
  fondo_url: string | null;
  fondo_color: string | null;
  /** Velo oscuro sobre el fondo, de 0 a 1, para que el texto se lea. */
  velo: number;
  mostrar_buscador: boolean;
  agrupar_cadenas: boolean;
}

export const PORTADA_POR_DEFECTO: PortadaCarta = {
  titulo: "Elige tu restaurante",
  bajada: "Toca el local donde estás para ver su carta.",
  fondo_url: null,
  fondo_color: null,
  velo: 0,
  mostrar_buscador: true,
  agrupar_cadenas: true,
};

/** Ajustes de la portada. Si la base no los tiene todavía, usa los de siempre. */
export async function fetchPortada(): Promise<PortadaCarta> {
  const { data, error } = await supabase.from("saas_portada").select("*").maybeSingle();
  if (error || !data) return PORTADA_POR_DEFECTO;
  const r = data as Partial<PortadaCarta>;
  return {
    titulo: r.titulo || PORTADA_POR_DEFECTO.titulo,
    bajada: r.bajada ?? PORTADA_POR_DEFECTO.bajada,
    fondo_url: r.fondo_url ?? null,
    fondo_color: r.fondo_color ?? null,
    velo: Number(r.velo ?? 0),
    mostrar_buscador: r.mostrar_buscador !== false,
    agrupar_cadenas: r.agrupar_cadenas !== false,
  };
}

export async function guardarPortada(cambios: Partial<PortadaCarta>): Promise<void> {
  const { error } = await supabase
    .from("saas_portada")
    .upsert({ id: true, ...cambios }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

/** Visibilidad y orden de un local en la portada (se actualiza por slug). */
export async function guardarPortadaLocal(
  slug: string,
  cambios: Partial<{ portada_visible: boolean; portada_orden: number }>,
): Promise<void> {
  // La base ya no acepta escribir estas columnas directamente: va por función.
  const porFuncion = await supabase.rpc("saas_portada_local", {
    p_slug: slug,
    p_visible: cambios.portada_visible ?? null,
    p_orden: cambios.portada_orden ?? null,
  });
  if (!porFuncion.error) return;
  const { error } = await supabase.from("saas_sucursales").update(cambios).eq("slug", slug);
  if (error) throw new Error(error.message);
}
