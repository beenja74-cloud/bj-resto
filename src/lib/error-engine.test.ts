import { beforeEach, describe, expect, it, vi } from "vitest";

const logEvent = vi.fn();
vi.mock("@/lib/logs", () => ({ logEvent: (...a: unknown[]) => logEvent(...a) }));

import {
  __resetErrorEngine,
  classifyError,
  currentView,
  reportFlowError,
  reportViewError,
  wrapStoreActions,
} from "@/lib/error-engine";
import { summarizeErrors } from "@/lib/error-summary";

beforeEach(() => {
  logEvent.mockClear();
  __resetErrorEngine();
});

describe("classifyError", () => {
  it("separa las categorías principales", () => {
    expect(classifyError(new TypeError("Failed to fetch"))).toBe("sin_conexion");
    expect(classifyError({ code: "42501", message: "PERMISO_DENEGADO" })).toBe("permiso");
    expect(classifyError({ code: "23505", message: "duplicate key value" })).toBe("conflicto");
    expect(classifyError({ code: "23514", message: "violates check constraint" })).toBe(
      "validacion",
    );
    expect(classifyError({ code: "PGRST301", message: "x" })).toBe("servidor");
    expect(classifyError(new Error("algo raro"))).toBe("desconocido");
  });
});

describe("currentView", () => {
  it("traduce la ruta a la vista del POS", () => {
    expect(currentView("/caja")).toBe("caja");
    expect(currentView("/app/mesas")).toBe("mesas");
    expect(currentView("/otra")).toBe("/otra");
  });
});

describe("wrapStoreActions", () => {
  it("registra la falla async como flujo y vuelve a lanzar el mismo error", async () => {
    const boom = new Error("No se pudo cobrar");
    const state = wrapStoreActions("pos", {
      value: 1,
      pay: async () => {
        throw boom;
      },
      ok: (n: number) => n + 1,
    });
    expect(state.value).toBe(1);
    expect(state.ok(1)).toBe(2);
    await expect(state.pay()).rejects.toBe(boom);
    expect(logEvent).toHaveBeenCalledTimes(1);
    const ev = logEvent.mock.calls[0]![0] as { action: string; meta: Record<string, unknown> };
    expect(ev.action).toBe("flujo:pos.pay");
    expect(ev.meta["flujo"]).toBe("pos.pay");
    expect(ev.meta["categoria"]).toBe("desconocido");
  });

  it("registra fallas síncronas y no duplica el mismo error entre acciones anidadas", () => {
    const boom = new Error("x");
    const inner = wrapStoreActions("pos", {
      a: () => {
        throw boom;
      },
    });
    const outer = wrapStoreActions("pos", { b: () => inner.a() });
    expect(() => outer.b()).toThrow(boom);
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect((logEvent.mock.calls[0]![0] as { action: string }).action).toBe("flujo:pos.a");
  });

  it("antirrebote: el mismo mensaje repetido en el mismo flujo se registra una vez", () => {
    reportFlowError("caja.open", new Error("Caja ya abierta 12"));
    reportFlowError("caja.open", new Error("Caja ya abierta 13"));
    reportFlowError("caja.close", new Error("Caja ya abierta 12"));
    expect(logEvent).toHaveBeenCalledTimes(2);
  });
});

describe("reportViewError", () => {
  it("marca la pantalla caída con su vista", () => {
    reportViewError("cocina", new Error("render"), "at Kitchen");
    const ev = logEvent.mock.calls[0]![0] as { action: string; meta: Record<string, unknown> };
    expect(ev.action).toBe("vista:cocina");
    expect(ev.meta["categoria"]).toBe("pantalla");
  });
});

describe("summarizeErrors", () => {
  it("agrupa por sucursal → rol → usuario → flujo", () => {
    const base = { level: "error", path: "/caja" };
    const s = summarizeErrors([
      {
        ...base,
        id: 1,
        createdAt: "2026-12-22T10:00:00Z",
        sucursal: "Centro",
        staffName: "Ana",
        staffRole: "garzon",
        action: "flujo:pos.pay",
        message: "PERMISO_DENEGADO",
        meta: { origen: "flujo", vista: "caja", categoria: "permiso" },
      },
      {
        ...base,
        id: 2,
        createdAt: "2026-12-22T11:00:00Z",
        sucursal: "Centro",
        staffName: "Ana",
        staffRole: "garzon",
        action: "flujo:pos.pay",
        message: "PERMISO_DENEGADO",
        meta: { origen: "flujo", vista: "caja", categoria: "permiso" },
      },
      {
        ...base,
        id: 3,
        createdAt: "2026-12-22T09:00:00Z",
        sucursal: "Norte",
        staffName: "Luis",
        staffRole: "cocina",
        action: "vista:cocina",
        path: "/cocina",
        message: "render",
        meta: { origen: "vista", vista: "cocina" },
      },
      {
        ...base,
        id: 4,
        createdAt: "2026-12-22T08:00:00Z",
        sucursal: "Norte",
        staffName: null,
        staffRole: null,
        action: "fallido:http_500",
        message: "POST /rest/v1/rpc/x",
        meta: {},
      },
    ]);
    expect(s.total).toBe(4);
    expect(s.affectedUsers).toBe(2);
    expect(s.categories).toEqual({ permiso: 2, pantalla: 1, servidor: 1 });
    expect(s.sucursales.map((x) => [x.label, x.total])).toEqual([
      ["Centro", 2],
      ["Norte", 2],
    ]);
    const garzon = s.roles.find((r) => r.key === "garzon")!;
    expect(garzon.label).toBe("Garzón");
    expect(garzon.users[0]!.label).toBe("Ana");
    expect(garzon.users[0]!.flows[0]).toMatchObject({ key: "pos.pay", total: 2 });
    expect(s.flows[0]!.key).toBe("pos.pay");
    expect(s.items[0]!.id).toBe(2);
    expect(s.roles.find((r) => r.key === "sin_rol")!.users[0]!.label).toBe("Sin turno iniciado");
  });
});
