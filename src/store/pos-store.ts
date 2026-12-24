import { create } from "zustand";

import { createInventorySlice } from "@/store/pos/slices/inventory";
import { createKitchenSlice } from "@/store/pos/slices/kitchen";
import { createMenuSlice } from "@/store/pos/slices/menu";
import { createOrdersSlice } from "@/store/pos/slices/orders";
import { createPaymentsSlice } from "@/store/pos/slices/payments";
import { createSyncSlice } from "@/store/pos/slices/sync";
import { createTablesSlice } from "@/store/pos/slices/tables";
import type { PosState } from "@/store/pos/types";
import { sucursalSlug } from "@/lib/sucursal";
import { wrapStoreActions } from "@/lib/error-engine";
import { domainBus } from "@/platform/events/bus";
import { registerCartaConsumers } from "@/store/pos/consumers/carta";
import { registerInventoryConsumers } from "@/store/pos/consumers/inventory";

export type { PayDetail, PosActor, PosState } from "@/store/pos/types";

/**
 * Estado global del POS. La implementación vive en `src/store/pos/slices/*`:
 * este archivo sólo compone los dominios en un único store.
 */
export const usePos = create<PosState>((...a) =>
  // Motor de errores: cada acción que falla queda registrada como flujo
  // (`flujo:pos.<accion>`) con su vista; el error sigue su camino igual.
  wrapStoreActions("pos", {
    ...createSyncSlice(...a),
    ...createTablesSlice(...a),
    ...createMenuSlice(...a),
    ...createOrdersSlice(...a),
    ...createKitchenSlice(...a),
    ...createPaymentsSlice(...a),
    ...createInventorySlice(...a),
  }),
);

// Consumidores entre motores: cocina publica, inventario reacciona.
registerInventoryConsumers(domainBus, usePos.setState, usePos.getState);
// Carta publica que un producto se agotó; se avisa qué mesas lo tienen sin enviar.
registerCartaConsumers(domainBus, usePos.getState);

if (typeof window !== "undefined") {
  window.addEventListener("bjresto:tenant-change", () => {
    domainBus.resetDedup();
    usePos.setState({
      tenantScope: sucursalSlug() ?? "",
      loaded: false,
      loading: false,
      error: null,
      syncedAt: 0,
      staff: [],
      actor: null,
      sections: [],
      tables: [],
      categories: [],
      menu: [],
      orders: [],
      tickets: [],
      payments: [],
      history: [],
      historyLoading: false,
      staffStats: null,
      staffStatsLoading: false,
      inventory: [],
      movements: [],
      recipes: [],
    });
  });
}
