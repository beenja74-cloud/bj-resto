/**
 * Inventario como servicio del local activo.
 *
 * Insumos/recetas por query directa con `tenant_id + sucursal_id` del scope
 * validado en servidor. Proveedores/compras envuelven los RPC existentes
 * (`inventory_suppliers_list`, `inventory_purchases_list`,
 * `inventory_supplier_save`, `inventory_supplier_delete`,
 * `inventory_purchase_create`, `inventory_purchase_receive`; migraciones
 * 20260912201000 y 20260912203000) sin cambiar sus firmas: la sucursal se
 * pasa siempre desde `ctx.scope()` y el RPC la revalida. Sin scope no se
 * llama ningún RPC (falla cerrado).
 */

import { z } from "zod";
import type { TenantContext } from "@/lib/tenant/context";

const optionalText = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

export const supplierInputSchema = z.object({
  id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2, "Escribe el nombre del proveedor").max(160),
  taxId: optionalText,
  contactName: optionalText,
  phone: optionalText,
  email: optionalText,
  address: optionalText,
  paymentTerms: optionalText,
  notes: optionalText,
  active: z.boolean().default(true),
});
export type SupplierInput = z.input<typeof supplierInputSchema>;

export const purchaseLineSchema = z.object({
  inventoryItemId: z.string().min(1),
  qty: z.number().finite().positive("La cantidad debe ser mayor a cero"),
  unitCost: z.number().finite().min(0, "El costo no puede ser negativo"),
  description: z.string().trim().max(200).optional().nullable(),
});

export const purchaseInputSchema = z.object({
  supplierId: z.string().min(1, "Elige un proveedor"),
  lines: z.array(purchaseLineSchema).min(1, "Agrega al menos un insumo"),
  invoice: optionalText,
  notes: optionalText,
  createdBy: z.string().trim().max(120).default("inventario"),
});
export type PurchaseInput = z.input<typeof purchaseInputSchema>;

export const receiveInputSchema = z.object({
  deliveryNumber: optionalText,
  receivedBy: z.string().trim().max(120).default("inventario"),
  notes: optionalText,
});
export type ReceiveInput = z.input<typeof receiveInputSchema>;

export type Supplier = {
  id: string;
  name: string;
  tax_id: string | null;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  payment_terms: string | null;
  notes: string | null;
  active: boolean;
};

export type Purchase = {
  id: string;
  status: string;
  invoice_number: string | null;
  total: number;
  ordered_at: string;
  supplier_name: string | null;
};

export function createInventarioService(ctx: TenantContext) {
  return {
    listar: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("inventory_items")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("name");
    },

    agregar: async (item: Record<string, unknown>) => {
      const scope = await ctx.scope();
      return ctx.db.from("inventory_items").insert({
        ...item,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      });
    },

    actualizar: async (id: string, cambios: Record<string, unknown>) => {
      const scope = await ctx.scope();
      const { tenant_id: _tenantId, sucursal_id: _sucursalId, ...patch } = cambios;
      return ctx.db
        .from("inventory_items")
        .update(patch)
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    eliminar: async (id: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("inventory_items")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    recetas: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_item_recipes")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    proveedores: {
      listar: async () => {
        const scope = await ctx.scope();
        return ctx.db.rpc("inventory_suppliers_list", { p_sucursal: scope.sucursalId });
      },

      guardar: async (input: SupplierInput) => {
        const data = supplierInputSchema.parse(input);
        const scope = await ctx.scope();
        return ctx.db.rpc("inventory_supplier_save", {
          p_id: data.id ?? null,
          p_sucursal: scope.sucursalId,
          p_name: data.name,
          p_tax_id: data.taxId,
          p_contact_name: data.contactName,
          p_phone: data.phone,
          p_email: data.email,
          p_address: data.address,
          p_payment_terms: data.paymentTerms,
          p_notes: data.notes,
          p_active: data.active,
        });
      },

      eliminar: async (id: string) => {
        const supplierId = z.string().min(1).parse(id);
        const scope = await ctx.scope();
        return ctx.db.rpc("inventory_supplier_delete", {
          p_id: supplierId,
          p_sucursal: scope.sucursalId,
        });
      },
    },

    compras: {
      listar: async () => {
        const scope = await ctx.scope();
        return ctx.db.rpc("inventory_purchases_list", { p_sucursal: scope.sucursalId });
      },

      crear: async (input: PurchaseInput) => {
        const data = purchaseInputSchema.parse(input);
        const scope = await ctx.scope();
        return ctx.db.rpc("inventory_purchase_create", {
          p_sucursal: scope.sucursalId,
          p_supplier: data.supplierId,
          p_lines: data.lines.map((l) => ({
            inventory_item_id: l.inventoryItemId,
            qty: l.qty,
            unit_cost: l.unitCost,
            description: l.description ?? null,
          })),
          p_invoice: data.invoice,
          p_notes: data.notes,
          p_created_by: data.createdBy,
        });
      },

      recibir: async (purchaseId: string, input: ReceiveInput = {}) => {
        const id = z.string().min(1).parse(purchaseId);
        const data = receiveInputSchema.parse(input);
        const scope = await ctx.scope();
        return ctx.db.rpc("inventory_purchase_receive", {
          p_purchase: id,
          p_sucursal: scope.sucursalId,
          p_delivery_number: data.deliveryNumber,
          p_received_by: data.receivedBy,
          p_notes: data.notes,
        });
      },
    },
  };
}

export type InventarioService = ReturnType<typeof createInventarioService>;
