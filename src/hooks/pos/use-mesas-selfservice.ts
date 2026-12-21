import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { sucursalSlug } from "@/lib/sucursal";
import { resolvePosScope } from "@/lib/tenant/pos-scope";

type SelfserviceState = {
  mesas: Record<string, boolean>;
  tags: Record<string, string>;
};

/**
 * Estado de autoservicio por sucursal.
 * Las mutaciones son optimistas, pero revierten la foto completa si Supabase
 * rechaza la operación; así los botones nunca quedan visualmente desfasados.
 */
export function useMesasSelfservice() {
  const [state, setState] = useState<SelfserviceState>({ mesas: {}, tags: {} });
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [branchKey, setBranchKey] = useState(() => sucursalSlug() ?? "default");

  useEffect(() => {
    let alive = true;
    const currentBranch = sucursalSlug() ?? "default";
    setBranchKey(currentBranch);
    setState({ mesas: {}, tags: {} });

    void resolvePosScope()
      .then((scope) =>
        supabase
          .from("restaurant_tables")
          .select("id,selfservice,selfservice_tag")
          .eq("tenant_id", scope.tenantId)
          .eq("sucursal_id", scope.sucursalId)
          .limit(500),
      )
      .then(({ data, error }) => {
        if (!alive || error || !data) return;
        const mesas: Record<string, boolean> = {};
        const tags: Record<string, string> = {};
        for (const row of data as Record<string, unknown>[]) {
          const id = String(row["id"]);
          mesas[id] = row["selfservice"] !== false;
          tags[id] = String(row["selfservice_tag"] ?? "");
        }
        setState({ mesas, tags });
      });

    return () => {
      alive = false;
    };
  }, [branchKey]);

  const runMutation = useCallback(
    async (
      ids: string[],
      optimistic: () => void,
      request: () => Promise<{ error: Error | null }>,
    ) => {
      if (!ids.length || ids.some((id) => busyIds.has(id))) return;
      const previous = state;
      setBusyIds((current) => new Set([...current, ...ids]));
      optimistic();
      try {
        const { error } = await request();
        if (error) throw error;
      } catch (error) {
        setState(previous);
        toast.error(error instanceof Error ? error.message : "No se pudo guardar el cambio");
      } finally {
        setBusyIds((current) => {
          const next = new Set(current);
          ids.forEach((id) => next.delete(id));
          return next;
        });
      }
    },
    [busyIds, state],
  );

  const cambiarMesa = useCallback(
    async (id: string, valor: boolean) => {
      await runMutation(
        [id],
        () => setState((current) => ({ ...current, mesas: { ...current.mesas, [id]: valor } })),
        async () => {
          const scope = await resolvePosScope();
          return supabase
            .from("restaurant_tables")
            .update({ selfservice: valor })
            .eq("id", id)
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId);
        },
      );
    },
    [runMutation],
  );

  const cambiarTodas = useCallback(
    async (ids: string[], valor: boolean) => {
      await runMutation(
        ids,
        () =>
          setState((current) => {
            const mesas = { ...current.mesas };
            ids.forEach((id) => {
              mesas[id] = valor;
            });
            return { ...current, mesas };
          }),
        async () => {
          const scope = await resolvePosScope();
          return supabase
            .from("restaurant_tables")
            .update({ selfservice: valor })
            .in("id", ids)
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId);
        },
      );
    },
    [runMutation],
  );

  const cambiarTag = useCallback(
    async (id: string, tag: string) => {
      const limpio = tag.trim().slice(0, 24);
      await runMutation(
        [id],
        () => setState((current) => ({ ...current, tags: { ...current.tags, [id]: limpio } })),
        async () => {
          const scope = await resolvePosScope();
          return supabase
            .from("restaurant_tables")
            .update({ selfservice_tag: limpio })
            .eq("id", id)
            .eq("tenant_id", scope.tenantId)
            .eq("sucursal_id", scope.sucursalId);
        },
      );
    },
    [runMutation],
  );

  const activa = useCallback((id: string) => state.mesas[id] !== false, [state.mesas]);
  const tagDe = useCallback((id: string) => state.tags[id] ?? "", [state.tags]);
  const estaOcupada = useCallback((id: string) => busyIds.has(id), [busyIds]);

  return {
    mesasSelf: state.mesas,
    tags: state.tags,
    cambiarMesa,
    cambiarTodas,
    cambiarTag,
    activa,
    tagDe,
    estaOcupada,
  };
}
