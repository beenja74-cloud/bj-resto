import type { AppRole } from "@/lib/access";
/* ============================================================================
 * Capa SaaS: restaurantes, sucursales y días de servicio.
 *
 * Cada sucursal funciona con "planes diarios": si el día de hoy está pagado
 * (o regalado) y la sucursal está encendida, el sistema opera normalmente.
 * Si no, la app se bloquea con un aviso.
 * ========================================================================== */

import { supabase } from "@/integrations/supabase/client";
import { sucursalSlug } from "@/lib/sucursal";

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
  if (error) throw new Error(error.message);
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
  if (error) throw new Error(error.message);
  return String(data);
}

export async function guardarCorreoEmpleado(staffId: string, correo: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_correo_guardar", {
    p_staff: staffId,
    p_correo: correo,
  });
  if (error) throw new Error(error.message);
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
  if (error) throw new Error(error.message);
}

export async function cambiarPinEmpleado(staffId: string, pin: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_pin", { p_staff: staffId, p_pin: pin });
  if (error) throw new Error(error.message);
}

export async function guardarRutEmpleado(staffId: string, rut: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_rut_guardar", {
    p_staff: staffId,
    p_rut: rut,
  });
  if (error) throw new Error(error.message);
}

export async function eliminarEmpleado(staffId: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_eliminar", { p_staff: staffId });
  if (error) throw new Error(error.message);
}

export async function moverEmpleado(staffId: string, sucursalId: string): Promise<void> {
  const { error } = await supabase.rpc("saas_staff_mover", {
    p_staff: staffId,
    p_sucursal: sucursalId,
  });
  if (error) throw new Error(error.message);
}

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
  if (error) throw new Error(error.message);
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

/* ── Cuentas del panel general (dueño / operador) ────────────────────────── */

/**
 * Cuentas del panel general, de mayor a menor mando:
 *  · superadmin → equipo de desarrollo; sólo ellos se administran entre sí
 *  · dueno      → administra el servicio y a los operadores
 *  · operador   → sólo mira
 */
export type RolPanel = "superadmin" | "dueno" | "operador";

/** Peso de cada rol, para comparar quién manda sobre quién. */
export function rangoRol(rol: RolPanel | null): number {
  if (rol === "superadmin") return 3;
  if (rol === "dueno") return 2;
  if (rol === "operador") return 1;
  return 0;
}

export interface CuentaPanel {
  correo: string;
  rol: RolPanel;
  activo: boolean;
  nota: string | null;
  creado: string;
  tiene_cuenta: boolean;
}

/** Rol de quien está mirando el panel; `null` = sin acceso. */
export async function miRolPanel(): Promise<RolPanel | null> {
  const { data, error } = await supabase.rpc("saas_mi_rol");
  if (error) return null;
  return (data as RolPanel | null) ?? null;
}

export async function fetchCuentasPanel(): Promise<CuentaPanel[]> {
  const { data, error } = await supabase.rpc("saas_equipo_listar");
  if (error) throw new Error(error.message);
  return (data as CuentaPanel[] | null) ?? [];
}

export async function guardarCuentaPanel(opts: {
  correo: string;
  rol: RolPanel;
  activo?: boolean;
  nota?: string | null;
}): Promise<void> {
  const { error } = await supabase.rpc("saas_equipo_guardar", {
    p_correo: opts.correo,
    p_rol: opts.rol,
    p_activo: opts.activo ?? true,
    p_nota: opts.nota ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function eliminarCuentaPanel(correo: string): Promise<void> {
  const { error } = await supabase.rpc("saas_equipo_eliminar", { p_correo: correo });
  if (error) throw new Error(error.message);
}

/* ── Locales que puede ver cada cuenta del panel (archivo 86) ─────────────── */

/** Sucursales asignadas a una cuenta. Vacío = no ve ninguna. */
export async function fetchSucursalesDeCuenta(correo: string): Promise<string[]> {
  const { data, error } = await supabase.rpc("saas_cuenta_sucursales", { p_correo: correo });
  if (error) throw new Error(error.message);
  return ((data as { sucursal_id: string }[] | null) ?? []).map((r) => String(r.sucursal_id));
}

/** Reemplaza la lista de locales permitidos de una cuenta. */
export async function guardarSucursalesDeCuenta(
  correo: string,
  sucursales: string[],
): Promise<void> {
  const { error } = await supabase.rpc("saas_cuenta_sucursales_guardar", {
    p_correo: correo,
    p_sucursales: sucursales,
  });
  if (error) throw new Error(error.message);
}

/* ── Registros (bitácora) por sucursal, desde el panel general ───────────── */

export interface SaasLogRow {
  id: number;
  created_at: string;
  sucursal_id: string | null;
  sucursal: string | null;
  restaurante: string | null;
  client_id: string | null;
  session_id: string | null;
  staff_name: string | null;
  staff_role: string | null;
  kind: string;
  action: string;
  level: string;
  path: string | null;
  message: string | null;
  duration_ms: number | null;
  ip: string | null;
  meta: Record<string, unknown>;
}

export interface SaasLogSesion {
  id: string;
  client_id: string;
  sucursal_id: string | null;
  sucursal: string | null;
  staff_name: string | null;
  staff_role: string | null;
  ip: string | null;
  started_at: string;
  last_seen_at: string;
  active_ms: number;
  events_count: number;
  last_path: string | null;
  device_kind: string | null;
  platform: string | null;
  screen: string | null;
}

export interface SaasLogDispositivo {
  client_id: string;
  sucursal_id: string | null;
  sucursal: string | null;
  device_kind: string | null;
  platform: string | null;
  screen: string | null;
  timezone: string | null;
  last_ip: string | null;
  last_staff_name: string | null;
  first_seen_at: string;
  last_seen_at: string;
  total_active_ms: number;
  sessions_count: number;
}

export interface SaasLogResumen {
  eventos: number;
  errores: number;
  dinero: number;
  personas: number;
  dispositivos: number;
  minutos_uso: number;
  ultimo_evento: string | null;
}

function desde(horas: number): string {
  return new Date(Date.now() - horas * 3_600_000).toISOString();
}

export async function fetchSaasLogs(opts: {
  sucursalId?: string | null;
  horas?: number;
  kind?: string | null;
  level?: string | null;
  buscar?: string | null;
  limite?: number;
}): Promise<SaasLogRow[]> {
  const { data, error } = await supabase.rpc("saas_logs", {
    p_sucursal: opts.sucursalId ?? null,
    p_from: desde(opts.horas ?? 24),
    p_to: new Date().toISOString(),
    p_kind: opts.kind ?? null,
    p_level: opts.level ?? null,
    p_search: opts.buscar ?? null,
    p_limit: opts.limite ?? 300,
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogRow[] | null) ?? [];
}

export async function fetchSaasLogSesiones(opts: {
  sucursalId?: string | null;
  horas?: number;
  limite?: number;
}): Promise<SaasLogSesion[]> {
  const { data, error } = await supabase.rpc("saas_log_sesiones", {
    p_sucursal: opts.sucursalId ?? null,
    p_from: desde(opts.horas ?? 24 * 7),
    p_to: new Date().toISOString(),
    p_limit: opts.limite ?? 200,
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogSesion[] | null) ?? [];
}

export async function fetchSaasLogDispositivos(
  sucursalId?: string | null,
): Promise<SaasLogDispositivo[]> {
  const { data, error } = await supabase.rpc("saas_log_dispositivos", {
    p_sucursal: sucursalId ?? null,
    p_limit: 200,
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogDispositivo[] | null) ?? [];
}

export async function fetchSaasLogResumen(opts: {
  sucursalId?: string | null;
  horas?: number;
}): Promise<SaasLogResumen | null> {
  const { data, error } = await supabase.rpc("saas_log_resumen", {
    p_sucursal: opts.sucursalId ?? null,
    p_from: desde(opts.horas ?? 24),
    p_to: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  return (data as SaasLogResumen[] | null)?.[0] ?? null;
}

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
