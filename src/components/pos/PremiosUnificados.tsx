import { useQuery } from "@tanstack/react-query";

import { PremioRegistroForm } from "@/components/pos/PremioRegistroForm";
import { PremiosPanel } from "@/components/pos/PremiosPanel";
import { useAuth } from "@/lib/auth-context";
import { formatCLP } from "@/lib/pos-data";
import {
  premioEmoji,
  premioLabel,
  premiosStats,
  puedeAprobarPremios,
  puedeRegistrarPremios,
  puedeVerPremios,
} from "@/lib/premios";

/* ================================================================
 * Pantalla unificada de premios.
 * Arriba el resumen, al medio el formulario del salón y abajo la lista
 * con la aprobación. Se usa igual en /premios, en caja y en el admin.
 * ============================================================== */

export function PremiosUnificados() {
  const { session } = useAuth();
  const verLista = puedeVerPremios(session);
  const registrar = puedeRegistrarPremios(session);
  const aprobar = puedeAprobarPremios(session);

  const statsQuery = useQuery({
    queryKey: ["premios", "stats"],
    staleTime: 60_000,
    queryFn: () => premiosStats(),
  });
  const stats = statsQuery.data ?? [];

  if (!registrar && !verLista) {
    return (
      <p className="rounded-2xl border-2 border-ink bg-card p-6 text-sm text-ink/60">
        Tu rol no tiene permiso sobre los premios. Pídele al administrador la vista «Premios y
        descuentos».
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      {verLista && stats.length > 0 && (
        <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {stats.map((s) => (
            <div key={s.tipo} className="rounded-2xl border-2 border-ink bg-card p-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                <span aria-hidden>{premioEmoji(s.tipo)}</span> {premioLabel(s.tipo)}
              </p>
              <p className="mt-1 font-display text-xl font-bold">
                {s.emitidos} <span className="text-sm font-semibold text-ink/50">entregados</span>
              </p>
              <p className="text-[11px] text-ink/55">
                {s.pendientes} pendientes · {s.canjeados} canjeados · hoy {s.hoy}
                {s.descuentoCanjeado > 0 ? ` · ${formatCLP(s.descuentoCanjeado)}` : ""}
              </p>
            </div>
          ))}
        </section>
      )}

      {registrar && <PremioRegistroForm />}
      {verLista && <PremiosPanel puedeAprobar={aprobar} />}
    </div>
  );
}
