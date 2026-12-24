/**
 * Motor de carta/catálogo (Fase 5): única puerta de escritura de la carta.
 * Tablas reales: menu_categories, menu_items (siempre con tenant_id +
 * sucursal_id resueltos en servidor, nunca los que traiga el payload).
 * Importar/vaciar usan las RPC existentes `carta_import`/`carta_wipe`, que
 * autorizan con el token del turno en Postgres. Sin SQL nuevo.
 */
import type { TenantContext } from "@/lib/tenant/context";
import type { MenuItem } from "@/lib/pos-data";

/** Columnas que una base con migraciones de carta pendientes puede no tener. */
export const CARTA_OPTIONAL_COLUMNS = ["details", "variants", "badge"] as const;

const MAX_PRICE = 100_000_000;

/** Error de validación de carta: mensaje listo para mostrar al personal. */
export class CartaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CartaValidationError";
  }
}

function assertPrice(price: unknown, label = "El precio"): void {
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0 || price > MAX_PRICE) {
    throw new CartaValidationError(`${label} debe ser un número entre 0 y ${MAX_PRICE}.`);
  }
}

/** Traduce un patch de UI (camelCase) a columnas de `menu_items`, validando montos. */
export function menuItemPatchToRow(patch: Partial<MenuItem>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row["name"] = patch.name;
  if (patch.categoryId !== undefined) row["category_id"] = patch.categoryId || null;
  if (patch.price !== undefined) {
    assertPrice(patch.price);
    row["price"] = patch.price;
  }
  if (patch.station !== undefined) row["station"] = patch.station;
  if (patch.available !== undefined) row["available"] = patch.available;
  if (patch.modifiers !== undefined) {
    for (const m of patch.modifiers ?? []) assertPrice(m.price, `El agregado «${m.name}»`);
    row["modifiers"] = patch.modifiers ?? [];
  }
  if (patch.imageUrl !== undefined) row["image_url"] = patch.imageUrl || null;
  if (patch.description !== undefined) row["description"] = patch.description || null;
  if (patch.details !== undefined) row["details"] = patch.details || null;
  if (patch.variants !== undefined) {
    for (const v of patch.variants ?? []) assertPrice(v.price, `La variación «${v.name}»`);
    row["variants"] = patch.variants ?? [];
  }
  if (patch.badge !== undefined) row["badge"] = patch.badge || null;
  return row;
}

/** ¿El error indica que faltan columnas opcionales (migración de carta pendiente)? */
export function isMissingOptionalColumn(message: string | undefined | null): boolean {
  return !!message && /details|variants|badge|schema cache/i.test(message);
}

type DbError = { message: string } | null;

export interface CartaWriteResult {
  error: DbError;
  /** true si se guardó sin details/variants/badge por migración pendiente. */
  degraded: boolean;
}

export function createCartaService(ctx: TenantContext) {
  async function updateRow(id: string, row: Record<string, unknown>): Promise<{ error: DbError }> {
    const scope = await ctx.scope();
    const { tenant_id: _t, sucursal_id: _s, ...rest } = row;
    return ctx.db
      .from("menu_items")
      .update(rest)
      .eq("id", id)
      .eq("tenant_id", scope.tenantId)
      .eq("sucursal_id", scope.sucursalId);
  }

  return {
    categorias: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_categories")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("sort");
    },

    productos: async () => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_items")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("name");
    },

    crearCategoria: async (args: { name: string; sort?: number }) => {
      const name = args.name.trim();
      if (!name) throw new CartaValidationError("La categoría necesita un nombre.");
      const scope = await ctx.scope();
      return ctx.db.from("menu_categories").insert({
        name,
        sort: args.sort ?? 0,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      });
    },

    eliminarCategoria: async (id: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_categories")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    crearProducto: async (item: Record<string, unknown>) => {
      if (typeof item["name"] === "string" && !item["name"].trim()) {
        throw new CartaValidationError("El producto necesita un nombre.");
      }
      if (item["price"] !== undefined) assertPrice(item["price"]);
      const scope = await ctx.scope();
      return ctx.db.from("menu_items").insert({
        ...item,
        tenant_id: scope.tenantId,
        sucursal_id: scope.sucursalId,
      });
    },

    actualizarProducto: async (id: string, patch: Record<string, unknown>) => updateRow(id, patch),

    /**
     * Actualiza tolerando una base con la migración canónica de carta
     * pendiente: reintenta sin details/variants/badge. Si sólo se pidieron
     * esos campos, devuelve un error explicativo en vez de guardar nada.
     */
    actualizarProductoTolerante: async (
      id: string,
      row: Record<string, unknown>,
    ): Promise<CartaWriteResult> => {
      const first = await updateRow(id, row);
      if (!first.error || !isMissingOptionalColumn(first.error.message)) {
        return { error: first.error, degraded: false };
      }
      const rest: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        if (!(CARTA_OPTIONAL_COLUMNS as readonly string[]).includes(k)) rest[k] = v;
      }
      if (Object.keys(rest).length === 0) {
        return {
          error: {
            message:
              "Falta aplicar las migraciones canónicas de carta en supabase/migrations para guardar detalles, variaciones y sellos.",
          },
          degraded: false,
        };
      }
      const second = await updateRow(id, rest);
      return { error: second.error, degraded: !second.error };
    },

    eliminarProducto: async (id: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("menu_items")
        .delete()
        .eq("id", id)
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId);
    },

    /** Importa una carta JSON (`carta_import`); el servidor autoriza con el token del turno. */
    importarCarta: async (payload: unknown, replace: boolean) => {
      await ctx.scope();
      return ctx.db.rpc("carta_import", {
        p_payload: payload as never,
        p_token: ctx.token,
        p_replace: replace,
      } as never);
    },

    /** Vacía la carta de la sucursal (`carta_wipe`); irreversible, la UI pide confirmación. */
    vaciarCarta: async () => {
      await ctx.scope();
      return ctx.db.rpc("carta_wipe", { p_token: ctx.token } as never);
    },
  };
}

export type CartaService = ReturnType<typeof createCartaService>;
