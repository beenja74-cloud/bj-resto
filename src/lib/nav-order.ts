import { useCallback, useEffect, useState } from "react";
import type { ViewKey } from "@/lib/access";
import {
  NAV_ORDER_CACHE_KEY as KEY,
  cacheGet,
  cacheSet,
  fetchAppStyle,
  saveAppStyle,
} from "@/lib/app-style";

function readCache(): string[] {
  const parsed = cacheGet<unknown>(KEY);
  return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
}

/** Ordena las claves según la preferencia guardada; las nuevas van al final. */
export function applyOrder<T extends { key: string }>(items: T[], order: string[]): T[] {
  if (order.length === 0) return items;
  const rank = new Map(order.map((k, i) => [k, i]));
  return [...items].sort((a, b) => {
    const ra = rank.get(a.key) ?? Number.MAX_SAFE_INTEGER;
    const rb = rank.get(b.key) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return items.indexOf(a) - items.indexOf(b);
  });
}

/**
 * Orden visual de los módulos de la barra. Es una configuración general del
 * local: se guarda en la base (la escritura sólo la acepta el admin) y todos
 * los equipos abren con el mismo orden. Queda copia en el navegador para que
 * cargue al instante y funcione sin internet.
 */
export function useNavOrder(_userId: string | null) {
  const [order, setOrder] = useState<string[]>([]);

  useEffect(() => {
    setOrder(readCache());
    let cancelled = false;
    void fetchAppStyle().then(({ navOrder }) => {
      if (cancelled || !navOrder) return;
      setOrder(navOrder);
      cacheSet(KEY, navOrder);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback((next: string[]) => {
    setOrder(next);
    cacheSet(KEY, next);
    void saveAppStyle({ navOrder: next });
  }, []);

  /** Mueve `from` a la posición de `to` dentro de la lista visible. */
  const move = useCallback(
    (keys: (ViewKey | string)[], from: string, to: string) => {
      if (from === to) return;
      const list = keys.map(String);
      const fromIdx = list.indexOf(from);
      const toIdx = list.indexOf(to);
      if (fromIdx < 0 || toIdx < 0) return;
      const next = [...list];
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, from);
      persist(next);
    },
    [persist],
  );

  const reset = useCallback(() => {
    persist([]);
  }, [persist]);

  return { order, move, reset };
}
