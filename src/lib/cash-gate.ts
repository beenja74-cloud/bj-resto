import { useEffect } from "react";
import { useCash, openSessionOf } from "@/store/cash-store";

/**
 * Estado de la caja del local: mientras no haya una sesión de caja abierta
 * no se pueden tomar pedidos ni cobrar.
 */
export function useCashGate() {
  const cash = useCash();
  const loaded = cash.loaded;
  const loading = cash.loading;
  const load = cash.load;
  const subscribe = cash.subscribe;

  useEffect(() => {
    if (!loaded && !loading) void load();
    return subscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSession = openSessionOf(cash.sessions);
  return { cash, openSession, cashOpen: Boolean(openSession), cashLoaded: loaded };
}

export const CASH_CLOSED_MSG = "La caja está cerrada. Ábrela en Caja y pagos para poder operar.";
