import { describe, expect, it, vi } from "vitest";
import { createPedidoService } from "@/lib/services/pedido-service";
import { createCocinaService } from "@/lib/services/cocina-service";
import { createCartaService } from "@/lib/services/carta-service";
import type { TenantContext } from "@/lib/tenant/context";

/**
 * Aislamiento tenant/sucursal de los motores nuevos (Fases 4-5): cada
 * servicio resuelve el scope en servidor ANTES de tocar la base, filtra por
 * tenant_id + sucursal_id y jamás deja que un payload del cliente sobrescriba
 * ese scope. Si el scope no resuelve, no se consulta nada (fail-closed).
 */

const TENANT = "11111111-1111-4111-8111-111111111111";
const SUCURSAL = "22222222-2222-4222-8222-222222222222";

type MockQuery = {
  table: string;
  payload?: unknown;
  select: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  or: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  upsert: ReturnType<typeof vi.fn>;
};

function makeDb() {
  const from = vi.fn((table: string) => {
    const q = { table } as MockQuery;
    q.select = vi.fn(() => q);
    q.order = vi.fn(() => q);
    q.eq = vi.fn(() => q);
    q.in = vi.fn(() => q);
    q.or = vi.fn(() => q);
    q.insert = vi.fn((payload: unknown) => {
      q.payload = payload;
      return q;
    });
    q.update = vi.fn((payload: unknown) => {
      q.payload = payload;
      return q;
    });
    q.delete = vi.fn(() => q);
    q.upsert = vi.fn((payload: unknown) => {
      q.payload = payload;
      return q;
    });
    return q;
  });
  const rpc = vi.fn(async (_fn: string, _args?: Record<string, unknown>) => ({
    data: null,
    error: null,
  }));
  return { db: { from, rpc } as never, from, rpc };
}

function makeCtx(db: unknown, scopeOk = true): TenantContext {
  return {
    slug: "cafe-centro",
    nombre: "Café Centro",
    token: "token-turno",
    deviceId: "device-a",
    deviceName: "Tablet A",
    db: db as TenantContext["db"],
    scope: scopeOk
      ? vi.fn().mockResolvedValue({
          tenantId: TENANT,
          sucursalId: SUCURSAL,
          sucursalSlug: "cafe-centro",
        })
      : vi.fn().mockRejectedValue(new Error("Sucursal no operativa")),
    key: (base) => `${base}:cafe-centro`,
  };
}

describe("pedidos: contratos validados y scope de servidor", () => {
  it("pos_open_order / pos_order_line_create / pos_remove_order_line usan el token del turno y validan el scope antes de llamar", async () => {
    const { db, rpc } = makeDb();
    const ctx = makeCtx(db);
    const pedidos = createPedidoService(ctx);
    const mesa = "33333333-3333-4333-8333-333333333333";
    const pedido = "44444444-4444-4444-8444-444444444444";
    const item = "55555555-5555-4555-8555-555555555555";

    await pedidos.abrir({ tableId: mesa });
    await pedidos.crearLinea({ orderId: pedido, itemId: item, qty: 2, clientKey: "linea-1" });
    await pedidos.eliminarLinea({ lineId: item, reason: "Cliente cambió el pedido" });

    expect(ctx.scope).toHaveBeenCalledTimes(3);
    expect(rpc.mock.calls.map(([fn]) => fn)).toEqual([
      "pos_open_order",
      "pos_order_line_create",
      "pos_remove_order_line",
    ]);
    expect(rpc.mock.calls[1]![1]).toMatchObject({
      p_token: "token-turno",
      p_qty: 2,
      p_client_key: "linea-1",
    });
  });

  it("rechaza entradas inválidas sin llamar al servidor ni resolver scope", async () => {
    const { db, rpc } = makeDb();
    const ctx = makeCtx(db);
    const pedidos = createPedidoService(ctx);
    await expect(
      pedidos.crearLinea({
        orderId: "no-uuid",
        itemId: "55555555-5555-4555-8555-555555555555",
        qty: 0,
      }),
    ).rejects.toThrow();
    await expect(
      pedidos.eliminarLinea({ lineId: "55555555-5555-4555-8555-555555555555", reason: "  " }),
    ).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
    expect(ctx.scope).not.toHaveBeenCalled();
  });

  it("sin scope operativo no llama ninguna RPC (fail-closed)", async () => {
    const { db, rpc } = makeDb();
    const pedidos = createPedidoService(makeCtx(db, false));
    await expect(
      pedidos.abrir({ tableId: "33333333-3333-4333-8333-333333333333" }),
    ).rejects.toThrow("Sucursal no operativa");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("cocina: siempre filtrada por tenant/sucursal del servidor", () => {
  it("listar, upsert, marcarEnviadas y actualizar llevan tenant_id + sucursal_id resueltos", async () => {
    const { db, from } = makeDb();
    const ctx = makeCtx(db);
    const cocina = createCocinaService(ctx);

    await cocina.listar("cocina");
    await cocina.upsertComanda([{ batch_id: "b1", tenant_id: "otro", sucursal_id: "otra" }]);
    await cocina.marcarEnviadas(["l1"], "2026-12-22T18:00:00.000Z");
    await cocina.actualizar("ticket-1", { status: "listo" });

    expect(ctx.scope).toHaveBeenCalledTimes(4);
    const upserted = (from.mock.results[1]!.value as MockQuery).payload as Array<
      Record<string, unknown>
    >;
    // El payload del cliente no puede pisar el scope: se fuerza el del servidor.
    expect(upserted[0]).toMatchObject({ tenant_id: TENANT, sucursal_id: SUCURSAL });
    // listar (0), marcarEnviadas (2) y actualizar (3) filtran con .eq;
    // el upsert (1) lleva el scope en el payload de cada fila.
    const queries = from.mock.results.map((r) => r.value as MockQuery);
    for (const i of [0, 2, 3]) {
      expect(queries[i]!.eq).toHaveBeenCalledWith("tenant_id", TENANT);
      expect(queries[i]!.eq).toHaveBeenCalledWith("sucursal_id", SUCURSAL);
    }
  });

  it("sin scope operativo no consulta cocina (fail-closed)", async () => {
    const { db, from } = makeDb();
    const cocina = createCocinaService(makeCtx(db, false));
    await expect(cocina.listar()).rejects.toThrow("Sucursal no operativa");
    expect(from).not.toHaveBeenCalled();
  });
});

describe("carta: scope forzado, nunca el que traiga el payload", () => {
  it("crear/actualizar/eliminar fuerzan tenant_id + sucursal_id del servidor", async () => {
    const { db, from } = makeDb();
    const ctx = makeCtx(db);
    const carta = createCartaService(ctx);

    await carta.categorias();
    await carta.productos();
    await carta.crearCategoria({ name: "Cafés" });
    await carta.crearProducto({ name: "Latte", tenant_id: "otro", sucursal_id: "otra" });
    await carta.actualizarProducto("prod-1", {
      price: 3990,
      tenant_id: "otro",
      sucursal_id: "otra",
    });
    await carta.eliminarProducto("prod-1");
    await carta.eliminarCategoria("cat-1");

    expect(ctx.scope).toHaveBeenCalledTimes(7);
    const queries = from.mock.results.map((r) => r.value as MockQuery);
    expect(queries[3]!.payload).toMatchObject({ tenant_id: TENANT, sucursal_id: SUCURSAL });
    expect(queries[4]!.payload).toEqual({ price: 3990 });
    // Inserts: el scope va forzado en el payload (sin .eq).
    expect(queries[2]!.payload).toMatchObject({ tenant_id: TENANT, sucursal_id: SUCURSAL });
    // Lecturas/update/delete: el scope va como filtro .eq.
    for (const i of [0, 1, 4, 5, 6]) {
      expect(queries[i]!.eq).toHaveBeenCalledWith("tenant_id", TENANT);
      expect(queries[i]!.eq).toHaveBeenCalledWith("sucursal_id", SUCURSAL);
    }
  });

  it("sin scope operativo no consulta carta (fail-closed)", async () => {
    const { db, from } = makeDb();
    const carta = createCartaService(makeCtx(db, false));
    await expect(carta.productos()).rejects.toThrow("Sucursal no operativa");
    expect(from).not.toHaveBeenCalled();
  });
});
