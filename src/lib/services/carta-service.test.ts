import { describe, expect, it, vi } from "vitest";
import {
  CartaValidationError,
  createCartaService,
  isMissingOptionalColumn,
  menuItemPatchToRow,
} from "@/lib/services/carta-service";
import { revertMenuPatch } from "@/store/pos/slices/menu";
import type { MenuItem } from "@/lib/pos-data";
import type { TenantContext } from "@/lib/tenant/context";

const TENANT = "11111111-1111-4111-8111-111111111111";
const SUCURSAL = "22222222-2222-4222-8222-222222222222";

type Q = {
  payload?: Record<string, unknown>;
  update: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  then: (r: (v: { error: { message: string } | null }) => void) => void;
};

function makeDb(errors: Array<{ message: string } | null> = []) {
  const queries: Q[] = [];
  const from = vi.fn(() => {
    const result = { error: errors[queries.length] ?? null };
    const q = {} as Q;
    q.update = vi.fn((payload: Record<string, unknown>) => {
      q.payload = payload;
      return q;
    });
    q.eq = vi.fn(() => q);
    q.then = (resolve) => resolve(result);
    queries.push(q);
    return q;
  });
  const rpc = vi.fn(async () => ({ data: { ok: true }, error: null }));
  return { db: { from, rpc } as never, from, rpc, queries };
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
      ? vi.fn().mockResolvedValue({ tenantId: TENANT, sucursalId: SUCURSAL, sucursalSlug: "x" })
      : vi.fn().mockRejectedValue(new Error("Sucursal no operativa")),
    key: (b) => b,
  };
}

const item: MenuItem = {
  id: "p1",
  name: "Latte",
  categoryId: "c1",
  price: 3000,
  station: "barra" as MenuItem["station"],
  available: true,
  modifiers: [],
  imageUrl: null,
  description: null,
  details: null,
  variants: [],
  badge: null,
};

describe("carta-service: mapeo y validación", () => {
  it("traduce camelCase a columnas y vacíos a null", () => {
    expect(
      menuItemPatchToRow({ categoryId: "", imageUrl: "", price: 3990, available: false }),
    ).toEqual({ category_id: null, image_url: null, price: 3990, available: false });
  });

  it("rechaza precios inválidos en producto, agregados y variaciones", () => {
    expect(() => menuItemPatchToRow({ price: -1 })).toThrow(CartaValidationError);
    expect(() => menuItemPatchToRow({ price: Number.NaN })).toThrow(CartaValidationError);
    expect(() =>
      menuItemPatchToRow({ modifiers: [{ id: "m", name: "Extra", price: -5 }] }),
    ).toThrow(/Extra/);
    expect(() =>
      menuItemPatchToRow({ variants: [{ id: "v", name: "Grande", price: Infinity }] }),
    ).toThrow(/Grande/);
  });

  it("detecta columnas opcionales faltantes", () => {
    expect(isMissingOptionalColumn("column menu_items.badge does not exist")).toBe(true);
    expect(isMissingOptionalColumn("permission denied")).toBe(false);
  });

  it("crear categoría/producto sin nombre no toca la base", async () => {
    const { db, from } = makeDb();
    const carta = createCartaService(makeCtx(db));
    await expect(carta.crearCategoria({ name: "  " })).rejects.toThrow(CartaValidationError);
    await expect(carta.crearProducto({ name: "", price: 100 })).rejects.toThrow(
      CartaValidationError,
    );
    expect(from).not.toHaveBeenCalled();
  });
});

describe("carta-service: actualización tolerante", () => {
  it("reintenta sin details/variants/badge si la migración falta", async () => {
    const { db, queries } = makeDb([{ message: "column details does not exist" }, null]);
    const carta = createCartaService(makeCtx(db));
    const res = await carta.actualizarProductoTolerante("p1", {
      price: 4000,
      details: "x",
      badge: "top",
      tenant_id: "otro",
    });
    expect(res).toEqual({ error: null, degraded: true });
    expect(queries[1]!.payload).toEqual({ price: 4000 });
    expect(queries[0]!.payload).not.toHaveProperty("tenant_id");
    expect(queries[1]!.eq).toHaveBeenCalledWith("tenant_id", TENANT);
    expect(queries[1]!.eq).toHaveBeenCalledWith("sucursal_id", SUCURSAL);
  });

  it("si sólo había campos opcionales devuelve error explicativo sin segundo intento", async () => {
    const { db, queries } = makeDb([{ message: "schema cache" }]);
    const res = await createCartaService(makeCtx(db)).actualizarProductoTolerante("p1", {
      variants: [],
    });
    expect(res.error?.message).toMatch(/migraciones canónicas de carta/);
    expect(queries).toHaveLength(1);
  });

  it("otros errores se devuelven tal cual", async () => {
    const { db, queries } = makeDb([{ message: "permission denied" }]);
    const res = await createCartaService(makeCtx(db)).actualizarProductoTolerante("p1", {
      price: 1,
    });
    expect(res).toEqual({ error: { message: "permission denied" }, degraded: false });
    expect(queries).toHaveLength(1);
  });
});

describe("carta-service: importar y vaciar", () => {
  it("usan el token del turno y fallan cerrado sin scope", async () => {
    const { db, rpc } = makeDb();
    const carta = createCartaService(makeCtx(db));
    await carta.importarCarta({ categories: [] }, true);
    await carta.vaciarCarta();
    expect(rpc).toHaveBeenNthCalledWith(1, "carta_import", {
      p_payload: { categories: [] },
      p_token: "token-turno",
      p_replace: true,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "carta_wipe", { p_token: "token-turno" });

    const off = makeDb();
    const sinScope = createCartaService(makeCtx(off.db, false));
    await expect(sinScope.vaciarCarta()).rejects.toThrow("Sucursal no operativa");
    expect(off.rpc).not.toHaveBeenCalled();
  });
});

describe("menu slice: reversión optimista", () => {
  it("revierte sólo los campos que siguen con el valor optimista", () => {
    const optimistic = { ...item, price: 5000, name: "Latte grande" };
    // El usuario volvió a editar el nombre mientras fallaba el precio.
    const current = { ...optimistic, name: "Latte XL" };
    const reverted = revertMenuPatch(current, item, { price: 5000, name: "Latte grande" });
    expect(reverted.price).toBe(3000);
    expect(reverted.name).toBe("Latte XL");
  });
});
