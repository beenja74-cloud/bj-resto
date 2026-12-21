import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { normalizarSlug } from "./sucursal";

/** A public link is a hint, never a stored work context or an assignment. */
export function useEntryHint() {
  const search = useRouterState({ select: (state) => state.location.searchStr });
  const params = new URLSearchParams(search);
  const slug = normalizarSlug(params.get("sucursal") ?? "") || null;
  const returnTo = params.get("volver");
  const [name, setName] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(slug ? "loading" : "ready");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let alive = true;
    setName(null);
    if (!slug) {
      setStatus("ready");
      return;
    }
    setStatus("loading");
    void import("@/integrations/supabase/client")
      .then(async ({ supabase }) => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          const { data, error } = await supabase
            .rpc("saas_estado", { p_slug: slug })
            .abortSignal(controller.signal);
          const row = (data as Array<{ nombre: string; activa: boolean }> | null)?.[0];
          if (!alive) return;
          if (error || !row || !row.activa) {
            setStatus("error");
            return;
          }
          setName(row.nombre);
          setStatus("ready");
        } finally {
          clearTimeout(timeout);
        }
      })
      .catch(() => {
        if (alive) setStatus("error");
      });
    return () => {
      alive = false;
    };
  }, [slug, retry]);
  return { slug, returnTo, name, status, retry: () => setRetry((value) => value + 1) };
}
