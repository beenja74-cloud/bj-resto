import { create } from "zustand";
import { getTenantContext } from "@/lib/tenant/context";
import {
  createInventarioService,
  type Purchase,
  type PurchaseInput,
  type ReceiveInput,
  type Supplier,
  type SupplierInput,
} from "@/lib/services/inventario-service";
import { createScopeGuard, motorScopeKey, type MotorScope } from "@/modules/scope-guard";

/**
 * Motor inventario — superficie de proveedores/compras (Fase 5, Trabajo 1).
 *
 * Store propio, separado de `useInventario` (insumos/recetas): mismo motor,
 * ritmos de carga distintos. Guarda sólo datos del servidor; los borradores
 * de formulario viven en el panel. Toda llamada pasa por
 * `createInventarioService`, que resuelve la sucursal con `ctx.scope()` y la
 * envía explícita a los RPC existentes (sin SQL nuevo). `load()` usa una
 * guarda de scope: si la sucursal cambia (A -> B) mientras carga, la respuesta
 * tardía de A se descarta. Ante `bjresto:tenant-change` el store se vacía.
 *
 * Política: sólo online, igual que el resto de inventario.
 */

type RpcResult = { data: unknown; error: { message: string } | null };

export interface ProveedoresDeps {
  /** Resuelve el scope validado en servidor (tenant+sucursal). */
  resolveScope: () => Promise<MotorScope>;
  listSuppliers: () => PromiseLike<RpcResult>;
  listPurchases: () => PromiseLike<RpcResult>;
  saveSupplier: (input: SupplierInput) => PromiseLike<RpcResult>;
  deleteSupplier: (id: string) => PromiseLike<RpcResult>;
  createPurchase: (input: PurchaseInput) => PromiseLike<RpcResult>;
  receivePurchase: (id: string, input?: ReceiveInput) => PromiseLike<RpcResult>;
}

export interface ProveedoresState {
  suppliers: Supplier[];
  purchases: Purchase[];
  loading: boolean;
  loaded: boolean;
  scopeKey: string;
  error: string | null;
  load: () => Promise<void>;
  reset: () => void;
  saveSupplier: (input: SupplierInput) => Promise<void>;
  removeSupplier: (id: string) => Promise<void>;
  createPurchase: (input: PurchaseInput) => Promise<void>;
  receivePurchase: (id: string, input?: ReceiveInput) => Promise<void>;
}

const EMPTY_SCOPE: MotorScope = { tenantId: "", sucursalId: "" };

function fail(result: RpcResult): void {
  if (result.error) throw new Error(result.error.message);
}

export function defaultProveedoresDeps(): ProveedoresDeps {
  const service = () => createInventarioService(getTenantContext());
  return {
    resolveScope: async () => {
      const s = await getTenantContext().scope();
      return { tenantId: s.tenantId, sucursalId: s.sucursalId };
    },
    listSuppliers: () => service().proveedores.listar(),
    listPurchases: () => service().compras.listar(),
    saveSupplier: (input) => service().proveedores.guardar(input),
    deleteSupplier: (id) => service().proveedores.eliminar(id),
    createPurchase: (input) => service().compras.crear(input),
    receivePurchase: (id, input) => service().compras.recibir(id, input),
  };
}

/** Fábrica por scope (también para tests con dependencias simuladas). */
export function createProveedoresStore(deps: ProveedoresDeps = defaultProveedoresDeps()) {
  const guard = createScopeGuard(EMPTY_SCOPE);

  return create<ProveedoresState>()((set, get) => {
    /** Tras escribir, recarga; un fallo de lectura queda en `error`, no anula la escritura ya hecha. */
    const refreshAfterWrite = async () => {
      await get()
        .load()
        .catch(() => {});
    };
    return {
      suppliers: [],
      purchases: [],
      loading: false,
      loaded: false,
      scopeKey: "",
      error: null,

      load: async () => {
        set({ loading: true, error: null });
        let scope: MotorScope;
        try {
          scope = await deps.resolveScope();
        } catch (e) {
          set({ loading: false, error: e instanceof Error ? e.message : "Sin sucursal activa" });
          throw e;
        }
        const key = motorScopeKey(scope);
        if (key !== get().scopeKey) {
          guard.switchTo(scope);
          set({ suppliers: [], purchases: [], loaded: false, scopeKey: key });
        }
        const mark = guard.mark();
        const [s, p] = await Promise.all([deps.listSuppliers(), deps.listPurchases()]);
        if (!guard.isCurrent(mark)) return;
        const message = s.error?.message ?? p.error?.message ?? null;
        set({
          suppliers: s.error ? get().suppliers : ((s.data ?? []) as Supplier[]),
          purchases: p.error ? get().purchases : ((p.data ?? []) as Purchase[]),
          loading: false,
          loaded: true,
          error: message,
        });
        if (message) throw new Error(message);
      },

      reset: () => {
        guard.switchTo({ tenantId: `reset-${guard.generation + 1}`, sucursalId: "" });
        set({
          suppliers: [],
          purchases: [],
          loading: false,
          loaded: false,
          scopeKey: "",
          error: null,
        });
      },

      saveSupplier: async (input) => {
        fail(await deps.saveSupplier(input));
        await refreshAfterWrite();
      },

      removeSupplier: async (id) => {
        fail(await deps.deleteSupplier(id));
        await refreshAfterWrite();
      },

      createPurchase: async (input) => {
        fail(await deps.createPurchase(input));
        await refreshAfterWrite();
      },

      receivePurchase: async (id, input) => {
        fail(await deps.receivePurchase(id, input));
        await refreshAfterWrite();
      },
    };
  });
}

export type ProveedoresStore = ReturnType<typeof createProveedoresStore>;

let shared: ProveedoresStore | null = null;

function sharedStore(): ProveedoresStore {
  if (!shared) {
    shared = createProveedoresStore();
    if (typeof window !== "undefined") {
      window.addEventListener("bjresto:tenant-change", () => shared?.getState().reset());
    }
  }
  return shared;
}

/** Selector tipado: úsalo con un campo concreto para evitar re-renders. */
export function proveedoresSelector<T>(select: (s: ProveedoresState) => T) {
  return select;
}

export function useProveedores(): ProveedoresState;
export function useProveedores<T>(selector: (s: ProveedoresState) => T): T;
export function useProveedores<T>(selector?: (s: ProveedoresState) => T): unknown {
  const store = sharedStore();
  const select: (s: ProveedoresState) => unknown = selector ?? ((s) => s);
  return store(select);
}
