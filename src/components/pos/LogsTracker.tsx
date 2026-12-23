import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { logNav, startLogging } from "@/lib/logs";
import { installToastTrap } from "@/lib/error-engine";

/**
 * Enciende el módulo de registros una sola vez y anota cada cambio de pantalla
 * con el tiempo que la anterior estuvo en uso. Se monta en la raíz, así que
 * cubre TODA la app (personal y carta pública).
 */
export function LogsTracker() {
  const router = useRouter();

  useEffect(() => {
    // Motor de errores: cada aviso de error que ve el personal queda registrado.
    installToastTrap();
    return startLogging();
  }, []);

  useEffect(() => {
    logNav(window.location.pathname + window.location.search);
    return router.subscribe("onResolved", ({ toLocation }) => {
      logNav(toLocation.pathname + (toLocation.searchStr ?? ""));
    });
  }, [router]);

  return null;
}
