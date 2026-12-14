/**
 * Contexto del local para componentes.
 *
 * Se recalcula cuando cambia la dirección (el slug puede venir de `/c/<local>`)
 * y cuando cambia el turno guardado en el navegador.
 */

import { useLocation } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";

import { getTenantContext, type TenantContext } from "@/lib/tenant/context";

export function useTenant(): TenantContext {
  const location = useLocation();
  const [sello, setSello] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const alCambiar = () => setSello((n) => n + 1);
    window.addEventListener("storage", alCambiar);
    return () => window.removeEventListener("storage", alCambiar);
  }, []);

  return useMemo(
    () => getTenantContext(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.pathname, location.searchStr, sello],
  );
}
