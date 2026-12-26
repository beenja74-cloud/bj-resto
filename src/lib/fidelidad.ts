/* ============================================================
 * Tarjeta de fidelización · clientes del local.
 *
 * Caja registra al cliente (nombre, teléfono, correo) y al cerrar el
 * cobro se guarda la visita con lo que consumió. Cada visita suma un
 * sello; al llegar a la meta se canjea el premio configurado en admin.
 * Todo pasa por las funciones de las migraciones canónicas en `supabase/migrations/`.
 * ========================================================== */

import { supabase } from "@/integrations/supabase/client";

export interface Cliente {
  id: string;
  nombre: string;
  telefono: string;
  email: string;
  cumpleanos: string | null;
  sellos: number;
  visitas: number;
  totalGastado: number;
  premios: number;
  ultimaVisita: string | null;
  creadoEn: string | null;
  consentimientoFidelidad: boolean;
  consentimientoConcurso: boolean;
  consentimientoFecha: string | null;
  avatarSeed: string;
  avatarUrl: string;
}

export interface VisitaCliente {
  id: string;
  mesa: string;
  total: number;
  sellos: number;
  items: { name: string; qty: number; total: number }[];
  creadoEn: string | null;
}

export interface ProductoCliente {
  nombre: string;
  cantidad: number;
  gastado: number;
}

export interface FidelidadConfig {
  activo: boolean;
  meta: number;
  premio: string;
}

export interface BeneficioCliente {
  id: string;
  nombre: string;
  comidasMeta: number;
  minimoPorVisita: number;
  recompensa: string;
  activo: boolean;
  prioridad: number;
}

export interface DescuentoCliente {
  id: string;
  clienteId: string;
  tipo: "monto" | "porcentaje";
  valor: number;
  motivo: string;
  validoHasta: string | null;
  maxUsos: number;
  usos: number;
  activo: boolean;
}

export interface IdentidadCliente {
  clienteId: string;
  nombreMascarado: string;
  avatarSeed: string;
  descuentoId: string | null;
  descuentoTipo: "monto" | "porcentaje" | null;
  descuentoValor: number;
  descuentoMotivo: string;
}

export interface ClientesStats {
  clientes: number;
  visitas: number;
  premios: number;
  /** Clientes que ya completaron la tarjeta y esperan su premio. */
  listos: number;
}

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const entero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0);
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

type Row = Record<string, unknown>;
const first = (data: unknown): Row | null =>
  Array.isArray(data) ? ((data[0] as Row) ?? null) : ((data as Row) ?? null);

/** ¿El error viene de una base sin la migración de fidelización? */
export function faltaMigracionFidelidad(message: string): boolean {
  return /pos_cliente|pos_fidelidad|does not exist|schema cache/i.test(message);
}

const AVISO_MIGRACION =
  "Falta aplicar la migración canónica de fidelización en supabase/migrations";

function mapCliente(row: Row): Cliente {
  return {
    id: texto(row["id"]),
    nombre: texto(row["nombre"]),
    telefono: texto(row["telefono"]),
    email: texto(row["email"]),
    cumpleanos: texto(row["cumpleanos"]) || null,
    sellos: entero(row["sellos"]),
    visitas: entero(row["visitas"]),
    totalGastado: entero(row["total_gastado"]),
    premios: entero(row["premios"]),
    ultimaVisita: texto(row["ultima_visita"]) || null,
    creadoEn: texto(row["creado_en"]) || null,
    consentimientoFidelidad: row["consentimiento_fidelidad"] === true,
    consentimientoConcurso: row["consentimiento_concurso"] === true,
    consentimientoFecha: texto(row["consentimiento_fecha"]) || null,
    avatarSeed: texto(row["avatar_seed"]) || texto(row["telefono"]),
    avatarUrl: texto(row["avatar_url"]),
  };
}

/** Configuración del programa (meta de sellos y premio). */
export async function fidelidadConfig(): Promise<FidelidadConfig | null> {
  const { data, error } = await supabase.rpc("pos_fidelidad_config");
  if (error) return null;
  const row = first(data);
  if (!row) return null;
  return {
    activo: row["activo"] !== false,
    meta: Math.max(1, entero(row["meta"]) || 10),
    premio: texto(row["premio"]),
  };
}

/** Guarda la configuración (sólo admin). */
export async function guardarFidelidadConfig(
  cfg: FidelidadConfig,
): Promise<{ config: FidelidadConfig | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_fidelidad_config_guardar", {
    p_activo: cfg.activo,
    p_meta: cfg.meta,
    p_premio: cfg.premio,
  });
  if (error) {
    return {
      config: null,
      error: faltaMigracionFidelidad(error.message) ? AVISO_MIGRACION : error.message,
    };
  }
  const row = first(data);
  return {
    config: row
      ? {
          activo: row["activo"] !== false,
          meta: Math.max(1, entero(row["meta"])),
          premio: texto(row["premio"]),
        }
      : null,
    error: null,
  };
}

/** Lista o busca clientes (teléfono, nombre o correo). */
export async function listarClientes(
  q = "",
  limite = 200,
): Promise<{ clientes: Cliente[]; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_clientes_listar", {
    p_q: q,
    p_limite: limite,
  });
  if (error) {
    return {
      clientes: [],
      error: faltaMigracionFidelidad(error.message) ? AVISO_MIGRACION : error.message,
    };
  }
  const rows = (Array.isArray(data) ? data : []) as Row[];
  return { clientes: rows.map(mapCliente), error: null };
}

/** Consulta puntual para reconocimiento QR desde pedido; no entrega el listado completo. */
export async function buscarClienteQr(
  q: string,
): Promise<{ clientes: Cliente[]; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cliente_qr_buscar", { p_q: q });
  if (error) {
    return {
      clientes: [],
      error: faltaMigracionFidelidad(error.message) ? AVISO_MIGRACION : error.message,
    };
  }
  const rows = (Array.isArray(data) ? data : []) as Row[];
  return { clientes: rows.map(mapCliente), error: null };
}

/** Crea el cliente o actualiza sus datos (identificado por teléfono). */
export async function guardarCliente(input: {
  telefono: string;
  nombre?: string;
  email?: string;
  cumpleanos?: string | null;
  consentimientoFidelidad: boolean;
  consentimientoConcurso: boolean;
  consentimientoVersion?: string;
}): Promise<{ cliente: Cliente | null; error: string | null }> {
  const telefono = input.telefono.replace(/[^0-9]/g, "");
  if (!telefono) return { cliente: null, error: "Escribe el teléfono del cliente" };
  const { data, error } = await supabase.rpc("pos_cliente_guardar", {
    p_telefono: telefono,
    p_nombre: input.nombre ?? "",
    p_email: input.email ?? "",
    p_cumpleanos: input.cumpleanos || null,
    p_consentimiento_fidelidad: input.consentimientoFidelidad,
    p_consentimiento_concurso: input.consentimientoConcurso,
    p_consentimiento_version: input.consentimientoVersion ?? "clientes-v1",
  });
  if (error) {
    return {
      cliente: null,
      error: faltaMigracionFidelidad(error.message) ? AVISO_MIGRACION : error.message,
    };
  }
  const row = first(data);
  return { cliente: row ? mapCliente(row) : null, error: null };
}

export interface VisitaResultado {
  sellos: number;
  meta: number;
  premio: string;
  premioListo: boolean;
}

/** Registra la visita al cerrar el cobro (suma sello y consumo). */
export async function registrarVisita(input: {
  clienteId: string;
  mesa: string;
  total: number;
  items: { name: string; qty: number; total: number }[];
  por: string;
}): Promise<{ resultado: VisitaResultado | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cliente_visita", {
    p_cliente_id: input.clienteId,
    p_mesa: input.mesa,
    p_total: Math.max(0, Math.round(input.total)),
    p_items: input.items,
    p_por: input.por,
  });
  if (error) {
    return {
      resultado: null,
      error: faltaMigracionFidelidad(error.message) ? AVISO_MIGRACION : error.message,
    };
  }
  const row = first(data);
  if (!row) return { resultado: null, error: null };
  return {
    resultado: {
      sellos: entero(row["sellos"]),
      meta: Math.max(1, entero(row["meta"])),
      premio: texto(row["premio"]),
      premioListo: row["premio_listo"] === true,
    },
    error: null,
  };
}

/** Canjea el premio de la tarjeta completa. */
export async function canjearPremioCliente(
  clienteId: string,
  por: string,
): Promise<{ sellos: number; premios: number } | { error: string }> {
  const { data, error } = await supabase.rpc("pos_cliente_canjear", {
    p_cliente_id: clienteId,
    p_por: por,
  });
  if (error) {
    return { error: faltaMigracionFidelidad(error.message) ? AVISO_MIGRACION : error.message };
  }
  const row = first(data);
  return { sellos: entero(row?.["sellos"]), premios: entero(row?.["premios"]) };
}

/** Últimas visitas de un cliente. */
export async function visitasCliente(clienteId: string): Promise<VisitaCliente[]> {
  const { data, error } = await supabase.rpc("pos_cliente_visitas_listar", {
    p_cliente_id: clienteId,
    p_limite: 50,
  });
  if (error) return [];
  const rows = (Array.isArray(data) ? data : []) as Row[];
  return rows.map((row) => ({
    id: texto(row["id"]),
    mesa: texto(row["mesa"]),
    total: entero(row["total"]),
    sellos: entero(row["sellos"]),
    items: (Array.isArray(row["items"]) ? (row["items"] as Row[]) : []).map((i) => ({
      name: texto(i["name"]) || "Producto",
      qty: numero(i["qty"]) || 1,
      total: numero(i["total"]),
    })),
    creadoEn: texto(row["creado_en"]) || null,
  }));
}

/** Productos que más consume un cliente. */
export async function productosCliente(clienteId: string): Promise<ProductoCliente[]> {
  const { data, error } = await supabase.rpc("pos_cliente_productos", {
    p_cliente_id: clienteId,
    p_limite: 20,
  });
  if (error) return [];
  const rows = (Array.isArray(data) ? data : []) as Row[];
  return rows.map((row) => ({
    nombre: texto(row["nombre"]) || "Producto",
    cantidad: numero(row["cantidad"]),
    gastado: numero(row["gastado"]),
  }));
}

/** Resumen para el panel de admin. */
export async function clientesStats(): Promise<ClientesStats | null> {
  const { data, error } = await supabase.rpc("pos_clientes_stats");
  if (error) return null;
  const row = first(data);
  if (!row) return null;
  return {
    clientes: entero(row["clientes"]),
    visitas: entero(row["visitas"]),
    premios: entero(row["premios"]),
    listos: entero(row["listos"]),
  };
}

export async function listarBeneficiosCliente(): Promise<BeneficioCliente[]> {
  const { data, error } = await supabase.rpc("pos_cliente_beneficios_listar");
  if (error) return [];
  return (Array.isArray(data) ? (data as Row[]) : []).map((r) => ({
    id: texto(r["id"]),
    nombre: texto(r["nombre"]),
    comidasMeta: entero(r["comidas_meta"]),
    minimoPorVisita: entero(r["minimo_por_visita"]),
    recompensa: texto(r["recompensa"]),
    activo: r["activo"] !== false,
    prioridad: entero(r["prioridad"]),
  }));
}

export async function guardarBeneficioCliente(
  input: Partial<BeneficioCliente>,
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("pos_cliente_beneficio_guardar", {
    p_id: input.id ?? null,
    p_nombre: input.nombre ?? "",
    p_comidas_meta: input.comidasMeta ?? 10,
    p_minimo_por_visita: input.minimoPorVisita ?? 20000,
    p_recompensa: input.recompensa ?? "",
    p_activo: input.activo ?? true,
    p_prioridad: input.prioridad ?? 100,
  });
  return { error: error ? error.message : null };
}

export async function guardarDescuentoCliente(input: {
  clienteId: string;
  tipo: "monto" | "porcentaje";
  valor: number;
  motivo?: string;
  validoHasta?: string | null;
  maxUsos?: number;
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("pos_cliente_descuento_guardar", {
    p_cliente_id: input.clienteId,
    p_tipo: input.tipo,
    p_valor: input.valor,
    p_motivo: input.motivo ?? "",
    p_valido_hasta: input.validoHasta ?? null,
    p_max_usos: input.maxUsos ?? 1,
  });
  return { error: error ? error.message : null };
}

export async function guardarAvatarCliente(
  clienteId: string,
  avatarSeed: string,
  avatarUrl = "",
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("pos_cliente_avatar_guardar", {
    p_cliente_id: clienteId,
    p_avatar_seed: avatarSeed,
    p_avatar_url: avatarUrl,
  });
  return { error: error ? error.message : null };
}

export async function validarIdentidadCliente(
  telefono: string,
): Promise<{ identidad: IdentidadCliente | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cliente_identidad_validar", {
    p_telefono: telefono.replace(/[^0-9]/g, ""),
  });
  if (error) return { identidad: null, error: error.message };
  const row = first(data);
  if (!row) return { identidad: null, error: null };
  return {
    identidad: {
      clienteId: texto(row["cliente_id"]),
      nombreMascarado: texto(row["nombre_mascarado"]),
      avatarSeed: texto(row["avatar_seed"]),
      descuentoId: texto(row["descuento_id"]) || null,
      descuentoTipo:
        row["descuento_tipo"] === "porcentaje"
          ? "porcentaje"
          : row["descuento_tipo"] === "monto"
            ? "monto"
            : null,
      descuentoValor: entero(row["descuento_valor"]),
      descuentoMotivo: texto(row["descuento_motivo"]),
    },
    error: null,
  };
}

export type DerechoCliente =
  "acceso" | "rectificacion" | "supresion" | "oposicion" | "portabilidad";

export interface SaasClientesMetrica {
  sucursalId: string;
  sucursal: string;
  clientes: number;
  conFidelidad: number;
  enConcursos: number;
  visitas: number;
  gastoTotal: number;
  solicitudesPendientes: number;
}

/** Sólo devuelve conteos agregados al equipo SaaS: nunca PII ni consumo individual. */
export async function saasClientesMetricas(): Promise<SaasClientesMetrica[]> {
  const { data, error } = await supabase.rpc("saas_clientes_metricas");
  if (error || !Array.isArray(data)) return [];
  return (data as Row[]).map((row) => ({
    sucursalId: texto(row["sucursal_id"]),
    sucursal: texto(row["sucursal"]),
    clientes: entero(row["clientes"]),
    conFidelidad: entero(row["con_fidelidad"]),
    enConcursos: entero(row["en_concursos"]),
    visitas: entero(row["visitas"]),
    gastoTotal: entero(row["gasto_total"]),
    solicitudesPendientes: entero(row["solicitudes_pendientes"]),
  }));
}

/** Registra una solicitud del titular para que el restaurante la tramite con trazabilidad. */
export async function solicitarDerechoCliente(
  clienteId: string,
  tipo: DerechoCliente,
  detalle = "",
): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cliente_privacidad_solicitar", {
    p_cliente_id: clienteId,
    p_tipo: tipo,
    p_detalle: detalle,
  });
  return { id: error ? null : texto(data), error: error?.message ?? null };
}
