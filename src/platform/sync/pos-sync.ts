import { usePos } from "@/store/pos-store";
import type { PosState } from "@/store/pos/types";

/**
 * Sincronización del POS (plataforma, transversal).
 *
 * El shell (`AppShell`) arranca la carga inicial y la suscripción en vivo de
 * la sucursal activa. Eso no pertenece a ningún motor: es plataforma. Este
 * hook expone sólo esa superficie, para que el shell no dependa del store
 * global completo. Los datos de cada dominio se leen desde su motor.
 */
export type PosSyncState = Pick<
  PosState,
  "load" | "loaded" | "loading" | "error" | "subscribeLive" | "tenantScope"
>;

export function usePosSync<T>(selector: (s: PosSyncState) => T): T {
  return usePos((s) => selector(s as unknown as PosSyncState));
}
