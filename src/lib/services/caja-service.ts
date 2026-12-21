/**
 * Caja como servicio: se construye una vez con el contexto del local y
 * expone métodos. Las pantallas no vuelven a armar la llamada a la base.
 */

import type { TenantContext } from "@/lib/tenant/context";

export function createCajaService(ctx: TenantContext) {
  return {
    /** Abre el turno de caja con el fondo inicial. */
    abrirTurno: async (montoInicial: number, clientKey?: string) => {
      await ctx.scope();
      return ctx.db.rpc("pos_open_cash_session", {
        p_opening_amount: Math.round(montoInicial),
        p_client_key: clientKey ?? null,
        p_token: ctx.token,
      });
    },

    /** Cierra el turno con lo contado. */
    cerrarTurno: async (args: {
      sessionId: string;
      efectivo: number;
      tarjeta: number;
      transferencia: number;
      notas?: string | null;
    }) => {
      await ctx.scope();
      return ctx.db.rpc("pos_close_cash_session", {
        p_session_id: args.sessionId,
        p_counted_cash: Math.round(args.efectivo),
        p_counted_card: Math.round(args.tarjeta),
        p_counted_transfer: Math.round(args.transferencia),
        p_notes: args.notas ?? null,
        p_token: ctx.token,
      });
    },

    /** Ingreso, retiro o gasto dentro del turno abierto. */
    registrarMovimiento: async (args: {
      sessionId: string;
      tipo: "ingreso" | "retiro" | "gasto";
      monto: number;
      motivo?: string | null;
      categoria?: string | null;
      proveedor?: string | null;
      documento?: string | null;
      clientKey?: string | null;
    }) => {
      await ctx.scope();
      return ctx.db.rpc("pos_cash_movement", {
        p_session_id: args.sessionId,
        p_kind: args.tipo,
        p_amount: Math.round(Math.abs(args.monto)),
        p_reason: args.motivo ?? null,
        p_category: args.categoria ?? null,
        p_supplier: args.proveedor ?? null,
        p_document: args.documento ?? null,
        p_client_key: args.clientKey ?? null,
        p_token: ctx.token,
      });
    },

    listarTurnos: async (limite = 120) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("cash_sessions")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("opened_at", { ascending: false })
        .limit(limite);
    },

    listarMovimientos: async (limite = 400) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("cash_movements")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .order("created_at", { ascending: false })
        .limit(limite);
    },

    listarCobros: async (desdeISO: string) => {
      const scope = await ctx.scope();
      return ctx.db
        .from("payments")
        .select("*")
        .eq("tenant_id", scope.tenantId)
        .eq("sucursal_id", scope.sucursalId)
        .gte("created_at", desdeISO)
        .order("created_at", { ascending: false });
    },
  };
}

export type CajaService = ReturnType<typeof createCajaService>;
