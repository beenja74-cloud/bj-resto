import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useSaasAdmin } from "@/hooks/use-saas-admin";
import { salirDeSucursal, sucursalActiva } from "@/lib/saas";

/**
 * Aviso para el equipo global de la plataforma: le recuerda que está dentro
 * de un local con permisos de soporte y le deja el atajo al panel general.
 *
 * Para dueños y personal del restaurante esta barra no existe.
 */
export function SuperAdminBar() {
  const esSuper = useSaasAdmin();
  if (!esSuper) return null;

  const donde = sucursalActiva();

  return (
    <div className="flex items-center gap-2 border-b-2 border-ink bg-ink px-3 py-1.5 text-canvas sm:px-6">
      <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">
        Estás como superadmin de plataforma{donde ? ` en ${donde.nombre}` : ""}.
      </span>
      <Link
        to="/equipo"
        onClick={() => salirDeSucursal()}
        className="shrink-0 rounded-lg border-2 border-canvas px-2 py-0.5 text-[11px] font-semibold"
      >
        Panel general
      </Link>
    </div>
  );
}
