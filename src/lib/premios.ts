/* ============================================================
 * Premios del local · un solo lugar para todos.
 *
 * Tipos de premio:
 *  · regalo        → la tarjeta rasca-y-gana de la carta
 *  · resena        → reseña de 5 estrellas en Google
 *  · foto          → foto/historia en redes etiquetando al local
 *  · recomendacion → trae a un amigo (código para compartir)
 *  · cumpleanos    → lo registra el garzón en el salón
 *
 * Todo pasa por las funciones de
 * las migraciones canónicas de `supabase/migrations/`.
 * ========================================================== */

import { supabase } from "@/integrations/supabase/client";
import type { AppSession } from "@/lib/access";
import { canView, can, esJefe } from "@/lib/access";

export const PREMIO_TIPOS = ["regalo", "resena", "foto", "recomendacion", "cumpleanos"] as const;
export type PremioTipo = (typeof PREMIO_TIPOS)[number];

export const PREMIO_LABEL: Record<PremioTipo, string> = {
  regalo: "Regalo de la carta",
  resena: "Reseña 5 estrellas",
  foto: "Foto en redes",
  recomendacion: "Trae un amigo",
  cumpleanos: "Cumpleaños",
};

export const PREMIO_EMOJI: Record<PremioTipo, string> = {
  regalo: "🎁",
  resena: "⭐",
  foto: "📸",
  recomendacion: "🤝",
  cumpleanos: "🎂",
};

export function esPremioTipo(v: string): v is PremioTipo {
  return (PREMIO_TIPOS as readonly string[]).includes(v);
}

export function premioLabel(tipo: string): string {
  return esPremioTipo(tipo) ? PREMIO_LABEL[tipo] : "Premio";
}

export function premioEmoji(tipo: string): string {
  return esPremioTipo(tipo) ? PREMIO_EMOJI[tipo] : "🎁";
}

const AVISO = "Falta aplicar la migración canónica de premios en supabase/migrations";

function faltaMigracion(message: string): boolean {
  return /pos_premio|pos_cupon|does not exist|schema cache/i.test(message);
}

const texto = (v: unknown) => (typeof v === "string" ? v : "");
const entero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : 0);
type Row = Record<string, unknown>;
const first = (data: unknown): Row | null =>
  Array.isArray(data) ? ((data[0] as Row) ?? null) : ((data as Row) ?? null);

export interface PremioEmitido {
  codigo: string;
  premio: string;
  descuento: number;
  /** Ya se había pedido hoy: se devuelve el mismo código. */
  yaEmitido: boolean;
}

/** El cliente pide su premio desde la carta pública. */
export async function solicitarPremio(input: {
  tipo: PremioTipo;
  mesa?: string;
  nombre?: string;
  contacto?: string;
  detalle?: string;
}): Promise<{ premio: PremioEmitido | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_premio_solicitar", {
    p_tipo: input.tipo,
    p_mesa: input.mesa ?? "",
    p_nombre: input.nombre ?? "",
    p_contacto: input.contacto ?? "",
    p_detalle: input.detalle ?? "",
  });
  if (error) {
    return { premio: null, error: faltaMigracion(error.message) ? AVISO : error.message };
  }
  const row = first(data);
  if (!row) return { premio: null, error: "No pudimos registrar tu premio" };
  return {
    premio: {
      codigo: texto(row["codigo"]),
      premio: texto(row["premio"]),
      descuento: entero(row["descuento"]),
      yaEmitido: row["ya_emitido"] === true,
    },
    error: null,
  };
}

export interface PremioRegistrado extends Omit<PremioEmitido, "yaEmitido"> {
  /** Caja y admin aprueban al instante; el garzón lo deja pendiente. */
  aprobado: boolean;
}

/** El personal registra un premio desde el salón (cumpleaños, reseña, foto…). */
export async function registrarPremio(input: {
  tipo: PremioTipo;
  mesa?: string;
  nombre?: string;
  contacto?: string;
  detalle?: string;
  por: string;
}): Promise<{ premio: PremioRegistrado | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_premio_registrar", {
    p_tipo: input.tipo,
    p_mesa: input.mesa ?? "",
    p_nombre: input.nombre ?? "",
    p_contacto: input.contacto ?? "",
    p_detalle: input.detalle ?? "",
    p_por: input.por,
  });
  if (error) {
    return { premio: null, error: faltaMigracion(error.message) ? AVISO : error.message };
  }
  const row = first(data);
  if (!row) return { premio: null, error: "No se pudo registrar el premio" };
  return {
    premio: {
      codigo: texto(row["codigo"]),
      premio: texto(row["premio"]),
      descuento: entero(row["descuento"]),
      aprobado: row["aprobado"] === true,
    },
    error: null,
  };
}

export interface PremioStat {
  tipo: string;
  emitidos: number;
  pendientes: number;
  aprobados: number;
  canjeados: number;
  hoy: number;
  descuentoCanjeado: number;
}

/** Resumen por tipo de premio. Lista vacía si la base no tiene la migración. */
export async function premiosStats(): Promise<PremioStat[]> {
  const { data, error } = await supabase.rpc("pos_premios_stats");
  if (error) return [];
  const rows = (Array.isArray(data) ? data : []) as Row[];
  return rows.map((row) => ({
    tipo: texto(row["tipo"]) || "regalo",
    emitidos: entero(row["emitidos"]),
    pendientes: entero(row["pendientes"]),
    aprobados: entero(row["aprobados"]),
    canjeados: entero(row["canjeados"]),
    hoy: entero(row["hoy"]),
    descuentoCanjeado: entero(row["descuento_canjeado"]),
  }));
}

/* ---------- Permisos ---------- */

/** ¿Puede ver el panel de premios? (caja, admin o la vista «premios») */
export function puedeVerPremios(session: AppSession | null): boolean {
  if (!session) return false;
  return (
    can(session, "descuentos") ||
    canView(session, "premios") ||
    canView(session, "caja") ||
    canView(session, "finanzas_sucursal")
  );
}

/** ¿Puede registrar premios en el salón? (garzones incluidos) */
export function puedeRegistrarPremios(session: AppSession | null): boolean {
  if (!session) return false;
  return (
    can(session, "descuentos") &&
    (puedeVerPremios(session) || canView(session, "mesas") || canView(session, "caja_propia"))
  );
}

/** Aprobar y rechazar queda para caja, finanzas y admin. */
export function puedeAprobarPremios(session: AppSession | null): boolean {
  if (!session) return false;
  return (
    can(session, "aprobar_descuentos") &&
    (canView(session, "caja") || canView(session, "finanzas_sucursal") || esJefe(session))
  );
}
