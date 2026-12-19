import { supabase } from "@/integrations/supabase/client";

export type OperationalStation = "cocina" | "barra";
export type OperationalNoticeKind = "cierre" | "sin_insumos" | "aviso";

export interface OperationalNotice {
  id: string;
  station: OperationalStation;
  kind: OperationalNoticeKind;
  message: string;
  closesAt: string | null;
  blockOrders: boolean;
  active: boolean;
  createdAt: string;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

function mapNotice(row: Record<string, unknown>): OperationalNotice {
  return {
    id: text(row["id"]),
    station: row["station"] === "barra" ? "barra" : "cocina",
    kind: row["kind"] === "sin_insumos" || row["kind"] === "aviso" ? row["kind"] : "cierre",
    message: text(row["message"]),
    closesAt: text(row["closes_at"]) || null,
    blockOrders: row["block_orders"] !== false,
    active: row["active"] !== false,
    createdAt: text(row["created_at"]),
  };
}

export async function listOperationalNotices(): Promise<OperationalNotice[]> {
  const { data, error } = await supabase.rpc("pos_avisos_operativos_listar");
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map(mapNotice);
}

export async function saveOperationalNotice(input: {
  station: OperationalStation;
  kind: OperationalNoticeKind;
  message: string;
  closesAt?: string | null;
  blockOrders?: boolean;
}): Promise<{ notice: OperationalNotice | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_aviso_operativo_guardar", {
    p_station: input.station,
    p_kind: input.kind,
    p_message: input.message.trim(),
    p_closes_at: input.closesAt ?? null,
    p_block_orders: input.blockOrders ?? true,
  });
  if (error) return { notice: null, error: error.message };
  const row = Array.isArray(data) ? data[0] : data;
  return { notice: row ? mapNotice(row as Record<string, unknown>) : null, error: null };
}

export async function closeOperationalNotice(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("pos_aviso_operativo_cerrar", { p_id: id });
  return { error: error?.message ?? null };
}

export async function setMenuAvailability(
  itemId: string,
  available: boolean,
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc("pos_menu_disponibilidad", {
    p_item: itemId,
    p_available: available,
  });
  return { error: error?.message ?? null };
}

export interface PublicLoyaltyCard {
  nameMasked: string;
  stamps: number;
  goal: number;
  reward: string;
  rewardReady: boolean;
}

export async function publicLoyaltyCard(
  slug: string,
  phone: string,
): Promise<{ card: PublicLoyaltyCard | null; error: string | null }> {
  const { data, error } = await supabase.rpc("pos_cliente_tarjeta_publica", {
    p_slug: slug,
    p_telefono: phone,
  });
  if (error) return { card: null, error: error.message };
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { card: null, error: null };
  const value = row as Record<string, unknown>;
  return {
    card: {
      nameMasked: text(value["nombre_mascarado"]) || "Cliente",
      stamps: Number(value["sellos"]) || 0,
      goal: Math.max(1, Number(value["meta"]) || 10),
      reward: text(value["premio"]),
      rewardReady: value["premio_lista"] === true,
    },
    error: null,
  };
}

export interface SaasAgendaBooking {
  id: string;
  sucursalId: string;
  sucursal: string;
  nombre: string;
  telefono: string;
  email: string;
  fecha: string;
  personas: number;
  notas: string;
  estado: string;
  createdAt: string;
}

export async function saasAgendaClientes(): Promise<SaasAgendaBooking[]> {
  const { data, error } = await supabase.rpc("saas_agenda_clientes", { p_limite: 200 });
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, unknown>[]).map((row) => ({
    id: text(row["id"]),
    sucursalId: text(row["sucursal_id"]),
    sucursal: text(row["sucursal"]),
    nombre: text(row["nombre"]),
    telefono: text(row["telefono"]),
    email: text(row["email"]),
    fecha: text(row["fecha"]),
    personas: Number(row["personas"]) || 0,
    notas: text(row["notas"]),
    estado: text(row["estado"]),
    createdAt: text(row["created_at"]),
  }));
}
