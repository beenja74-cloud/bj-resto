import { z } from "zod";

/**
 * Contratos runtime validados (Fase 1 — PLAN-ESCALAMIENTO-MODULAR).
 * Cada schema describe una RPC/tabla REAL confirmada en supabase/migrations.
 * El servidor sigue siendo la autoridad: estos schemas validan la forma en el
 * cliente antes de llamar, nunca conceden acceso.
 */

/** pos_open_order(p_token text, p_table_id uuid, p_order_id uuid, p_ticket text) */
export const openOrderInputSchema = z.object({
  token: z.string().min(1),
  tableId: z.string().uuid(),
  orderId: z.string().uuid().optional(),
  ticket: z.string().max(64).optional(),
});
export type OpenOrderInput = z.infer<typeof openOrderInputSchema>;

/** pos_order_line_create(p_token, p_order_id, p_item_id, p_qty, p_modifiers, p_seat, p_client_key) */
export const orderLineCreateInputSchema = z.object({
  token: z.string().min(1),
  orderId: z.string().uuid(),
  itemId: z.string().uuid(),
  qty: z.number().int().positive().max(999),
  modifiers: z.unknown().optional(),
  seat: z.number().int().positive().max(99).nullable().optional(),
  clientKey: z.string().min(1).max(200).optional(),
});
export type OrderLineCreateInput = z.infer<typeof orderLineCreateInputSchema>;

/** pos_remove_order_line(p_token text, p_line_id uuid, p_reason text) */
export const removeOrderLineInputSchema = z.object({
  token: z.string().min(1),
  lineId: z.string().uuid(),
  reason: z.string().trim().min(1).max(500),
});
export type RemoveOrderLineInput = z.infer<typeof removeOrderLineInputSchema>;

/** pos_checkout(p_token, p_table_id, p_method, p_discount, p_tip, p_splits, p_charges, p_received, p_note, p_idempotency_key) */
export const checkoutInputSchema = z.object({
  token: z.string().min(1),
  tableId: z.string().uuid(),
  method: z.string().trim().min(1).max(40),
  discount: z.number().int().min(0),
  tip: z.number().int().min(0),
  splits: z.number().int().min(1).max(20),
  charges: z
    .array(z.object({ method: z.string().min(1).max(40), amount: z.number().int().nonnegative() }))
    .min(1)
    .max(10),
  received: z.number().int().nonnegative().nullable().optional(),
  note: z.string().max(1000).nullable().optional(),
  idempotencyKey: z.string().min(8).max(200),
});
export type CheckoutInput = z.infer<typeof checkoutInputSchema>;

/** pos_void_payment(p_token text, p_payment_id uuid, p_reason text) */
export const voidPaymentInputSchema = z.object({
  token: z.string().min(1),
  paymentId: z.string().uuid(),
  reason: z.string().trim().min(1).max(500),
});
export type VoidPaymentInput = z.infer<typeof voidPaymentInputSchema>;

/** pos_sector_crear(p_nombre text, p_mesas int, p_sillas int, p_prefijo text) */
export const sectorCrearInputSchema = z.object({
  nombre: z.string().trim().min(1).max(120),
  mesas: z.number().int().min(0).max(60),
  sillas: z.number().int().min(1).max(30),
  prefijo: z.string().trim().max(16).nullable().optional(),
});
export type SectorCrearInput = z.infer<typeof sectorCrearInputSchema>;

/** pos_mesa_crear(p_codigo text, p_sector uuid, p_sillas int) */
export const mesaCrearInputSchema = z.object({
  codigo: z.string().trim().min(1).max(32),
  sector: z.string().uuid().nullable().optional(),
  sillas: z.number().int().min(1).max(30),
});
export type MesaCrearInput = z.infer<typeof mesaCrearInputSchema>;

/** pos_mesa_eliminar(p_id uuid) / pos_sector_eliminar(p_id uuid) */
export const idInputSchema = z.object({ id: z.string().uuid() });
export type IdInput = z.infer<typeof idInputSchema>;

/** staff_history(p_days int, p_token text) / staff_stats(p_days int, p_token text) */
export const staffHistoryInputSchema = z.object({
  days: z.number().int().min(1).max(365).default(15),
  token: z.string().min(1).nullable().optional(),
});
export type StaffHistoryInput = z.infer<typeof staffHistoryInputSchema>;

/** Scope operativo validado en servidor (pos_scope_operativo). */
export const posScopeSchema = z.object({
  tenantId: z.string().uuid(),
  sucursalId: z.string().uuid(),
  sucursalSlug: z.string().min(1),
});
export type PosScopeContract = z.infer<typeof posScopeSchema>;

/** Error de API normalizado entre UI y servidor. */
export const apiErrorSchema = z.object({
  error: z.string().min(1),
  code: z.string().optional(),
  correlationId: z.string().optional(),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
