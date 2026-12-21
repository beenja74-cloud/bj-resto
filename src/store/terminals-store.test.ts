import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  resolvePosScope: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));
vi.mock("@/lib/tenant/pos-scope", () => ({ resolvePosScope: mocks.resolvePosScope }));

import { useTerminals } from "@/store/terminals-store";

function queryBuilder(result: unknown) {
  const calls: unknown[][] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "order", "limit"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  builder["then"] = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return { builder, calls };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("useTerminals scope de tenant y sucursal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTerminals.setState({
      terminals: [],
      intents: [],
      loading: false,
      loaded: false,
      error: null,
    });
  });

  it("filtra lecturas de terminales e intentos por las dos claves del servidor", async () => {
    mocks.resolvePosScope.mockResolvedValue({
      tenantId: "tenant-bdm",
      sucursalId: "branch-bdm",
      sucursalSlug: "bdm-lounge",
    });
    const terminales = queryBuilder({ data: [], error: null });
    const intentos = queryBuilder({ data: [], error: null });
    mocks.from.mockImplementation((table: string) =>
      table === "payment_terminals" ? terminales.builder : intentos.builder,
    );

    await useTerminals.getState().load();

    expect(terminales.calls).toContainEqual(["eq", "tenant_id", "tenant-bdm"]);
    expect(terminales.calls).toContainEqual(["eq", "sucursal_id", "branch-bdm"]);
    expect(intentos.calls).toContainEqual(["eq", "tenant_id", "tenant-bdm"]);
    expect(intentos.calls).toContainEqual(["eq", "sucursal_id", "branch-bdm"]);
    expect(useTerminals.getState()).toMatchObject({
      loaded: true,
      terminals: [],
      intents: [],
      error: null,
    });
  });

  it("vacía la caché y no consulta tablas si el servidor niega la sucursal operativa", async () => {
    useTerminals.setState({
      terminals: [{ id: "foreign", name: "Otra sucursal" } as never],
      intents: [{ id: "foreign-intent" } as never],
    });
    mocks.resolvePosScope.mockRejectedValue(new Error("SUCURSAL_NO_OPERATIVA"));

    await useTerminals.getState().load();

    expect(mocks.from).not.toHaveBeenCalled();
    expect(useTerminals.getState()).toMatchObject({
      loaded: true,
      loading: false,
      terminals: [],
      intents: [],
      error: "SUCURSAL_NO_OPERATIVA",
    });
  });

  it("ignora respuestas tardías de la sucursal anterior tras cambiar el scope", async () => {
    mocks.resolvePosScope
      .mockResolvedValueOnce({
        tenantId: "tenant-anterior",
        sucursalId: "branch-anterior",
        sucursalSlug: "anterior",
      })
      .mockResolvedValueOnce({
        tenantId: "tenant-bdm",
        sucursalId: "branch-bdm",
        sucursalSlug: "bdm-lounge",
      });

    const terminalesAnteriores = deferred<unknown>();
    const intentosAnteriores = deferred<unknown>();
    const queries = [
      queryBuilder(terminalesAnteriores.promise),
      queryBuilder(intentosAnteriores.promise),
      queryBuilder({ data: [{ id: "terminal-bdm", name: "BDM" }], error: null }),
      queryBuilder({ data: [], error: null }),
    ];
    mocks.from.mockImplementation(() => queries.shift()?.builder);

    const cargaAnterior = useTerminals.getState().load();
    await vi.waitFor(() => expect(mocks.from).toHaveBeenCalledTimes(2));
    await useTerminals.getState().load();

    terminalesAnteriores.resolve({ data: [{ id: "terminal-anterior" }], error: null });
    intentosAnteriores.resolve({ data: [{ id: "intent-anterior" }], error: null });
    await cargaAnterior;

    expect(useTerminals.getState().terminals.map(({ id }) => id)).toEqual(["terminal-bdm"]);
    expect(useTerminals.getState().intents).toEqual([]);
  });
});
