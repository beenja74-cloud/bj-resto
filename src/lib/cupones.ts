/* ============================================================
 * Cupones del regalo de la carta.
 *
 * La carta pública emite el código al revelar la tarjeta (una vez por
 * mesa y día) y la caja lo valida antes de cobrar. Todo pasa por las
 * funciones de `supabase/pos-carta-cupones.sql`: si la migración todavía
 * no está aplicada, nada se rompe (el código sigue mostrándose local).
 * ========================================================== */

import { supabase } from "@/integrations/supabase/client";

export interface Cupon {
  codigo: string;
  premio: string;
  descuento: number;
  mesa: string;
  /** regalo · resena · foto · recomendacion · cumpleanos */
  tipo: string;
  /** Nota libre: enlace de la reseña, nombre del amigo, fecha del cumpleaños… */
  detalle: string;
  /** Teléfono o correo de quien pidió el premio. */
  contacto: string;
  /** «carta» (lo pidió el cliente) o «salon» (lo registró el personal). */
  origen: string;
  /** Nombre de quien lo registró. */
  creadoPor: string;
  creadoEn: string | null;
  canjeadoEn: string | null;
  canjeadoPor: string | null;
  aprobadoEn: string | null;
  aprobadoPor: string | null;
  rechazadoEn: string | null;
}

/** Estado visible del premio para admin y caja. */
export type EstadoCupon = "pendiente" | "aprobado" | "rechazado" | "canjeado";

export function estadoCupon(c: Cupon): EstadoCupon {
  if (c.canjeadoEn) return "canjeado";
  if (c.rechazadoEn) return "rechazado";
  if (c.aprobadoEn) return "aprobado";
  return "pendiente";
}

function mapCupon(row: Record<string, unknown>): Cupon {
  return {
    codigo: texto(row["codigo"]),
    premio: texto(row["premio"]),
    descuento: entero(row["descuento"]),
    mesa: texto(row["mesa"]),
    tipo: texto(row["tipo"]) || "regalo",
    detalle: texto(row["detalle"]),
    contacto: texto(row["contacto"]),
    origen: texto(row["origen"]) || "carta",
    creadoPor: texto(row["creado_por"]),
    creadoEn: texto(row["creado_en"]) || null,
    canjeadoEn: texto(row["canjeado_en"]) || null,
    canjeadoPor: texto(row["canjeado_por"]) || null,
    aprobadoEn: texto(row["aprobado_en"]) || null,
    aprobadoPor: texto(row["aprobado_por"]) || null,
    rechazadoEn: texto(row["rechazado_en"]) || null,
  };
}

export interface CuponEmitido {
  codigo: string;
  premio: string;
  descuento: number;
  /** La mesa ya tenía un regalo hoy: se devuelve el mismo código. */
  yaEmitido: boolean;
}

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const entero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0);

/** ¿El error viene de una base sin la migración de cupones? */
function faltaMigracion(message: string): boolean {
  return /pos_cupon|does not exist|schema cache|function/i.test(message);
}

/**
 * Registra el código del regalo. Devuelve `null` si la base todavía no
 * tiene la migración (la carta sigue mostrando el código local).
 */
export async function emitirCupon(codigo: string, mesa: string): Promise<CuponEmitido | null> {
  const { data, error } = await supabase.rpc("pos_cupon_emitir", {
    p_codigo: codigo,
    p_mesa: mesa,
  });
  if (error) {
    // Sin registro no hay premio válido: se avisa en la consola para soporte.
    console.error("No se pudo registrar el premio de la carta:", error.message);
    return null;
  }
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!row) return null;
  return {
    codigo: texto(row["codigo"]) || codigo,
    premio: texto(row["premio"]),
    descuento: entero(row["descuento"]),
    yaEmitido: row["ya_emitido"] === true,
  };
}

/** Busca un cupón para validarlo en caja. */
export async function buscarCupon(
  codigo: string,
): Promise<{ cupon: Cupon | null; error: string | null }> {
  const limpio = codigo.trim().toUpperCase();
  if (!limpio) return { cupon: null, error: "Escribe el código del regalo" };
  const { data, error } = await supabase.rpc("pos_cupon_buscar", { p_codigo: limpio });
  if (error) {
    return {
      cupon: null,
      error: faltaMigracion(error.message)
        ? "Falta aplicar la migración canónica de premios y cupones en supabase/migrations"
        : error.message,
    };
  }
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!row) return { cupon: null, error: "Ese código no existe" };
  const cupon: Cupon = mapCupon(row);
  if (cupon.canjeadoEn) return { cupon, error: "Ese regalo ya fue canjeado" };
  return { cupon, error: null };
}

/** Marca el cupón como usado al cerrar el cobro. */
export async function canjearCupon(
  codigo: string,
  por: string,
): Promise<{ ok: boolean; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cupon_canjear", {
    p_codigo: codigo.trim().toUpperCase(),
    p_por: por,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: data === true, error: data === true ? null : "El regalo ya estaba canjeado" };
}

export interface CuponStats {
  emitidos: number;
  canjeados: number;
  hoy: number;
}

/** Resumen para admin/finanzas. `null` si la migración no está aplicada. */
export async function cuponStats(): Promise<CuponStats | null> {
  const { data, error } = await supabase.rpc("pos_cupones_stats");
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!row) return null;
  return {
    emitidos: entero(row["emitidos"]),
    canjeados: entero(row["canjeados"]),
    hoy: entero(row["hoy"]),
  };
}

/** Lista los premios emitidos para admin/caja (los más nuevos primero). */
export async function listarCupones(
  soloPendientes = false,
  tipo = "",
): Promise<{ cupones: Cupon[]; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cupones_listar", {
    p_solo_pendientes: soloPendientes,
    p_limite: 200,
    p_tipo: tipo,
  });
  if (error) {
    return {
      cupones: [],
      error: faltaMigracion(error.message)
        ? "Falta aplicar la migración canónica de premios y cupones en supabase/migrations"
        : error.message,
    };
  }
  const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  return { cupones: rows.map(mapCupon), error: null };
}

/** Aprueba (o rechaza) un premio pendiente. */
export async function aprobarCupon(
  codigo: string,
  por: string,
  aprobar: boolean,
): Promise<{ ok: boolean; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cupon_aprobar", {
    p_codigo: codigo.trim().toUpperCase(),
    p_por: por,
    p_aprobar: aprobar,
  });
  if (error) {
    return {
      ok: false,
      error: faltaMigracion(error.message)
        ? "Falta aplicar la migración canónica de premios y cupones en supabase/migrations"
        : error.message,
    };
  }
  return { ok: data === true, error: data === true ? null : "Ese premio ya fue canjeado" };
}
