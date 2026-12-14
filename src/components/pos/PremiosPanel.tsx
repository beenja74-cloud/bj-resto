import { useCallback, useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, RefreshCw, Search, X } from "lucide-react";

import { BusyButton } from "@/components/pos/Loaders";
import { useAuth } from "@/lib/auth-context";
import { formatCLP } from "@/lib/pos-data";
import { aprobarCupon, estadoCupon, listarCupones, type Cupon } from "@/lib/cupones";
import { premioEmoji, premioLabel } from "@/lib/premios";

/* ================================================================
 * Premios de la carta · lista para admin y caja
 * Se ve qué regalo entregó cada mesa, en qué estado está y se aprueba
 * o rechaza en un toque antes de que la caja aplique el descuento.
 * ============================================================== */

const ESTADO_LABEL: Record<string, string> = {
  pendiente: "Pendiente",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  canjeado: "Canjeado",
};

const ESTADO_CLASS: Record<string, string> = {
  pendiente: "bg-butter",
  aprobado: "bg-lime text-lime-foreground",
  rechazado: "bg-coral text-coral-foreground",
  canjeado: "bg-canvas text-ink/60",
};

function fecha(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("es-CL", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export function PremiosPanel({ puedeAprobar = true }: { puedeAprobar?: boolean } = {}) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [soloPendientes, setSoloPendientes] = useState(false);
  const [busqueda, setBusqueda] = useState("");

  const query = useQuery({
    queryKey: ["admin", "cupones"],
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: async () => listarCupones(false),
  });

  // Lista estable: si se recreara en cada render, los filtros se recalcularían
  // siempre y la tabla parpadearía.
  const cupones = useMemo(() => query.data?.cupones ?? [], [query.data?.cupones]);

  const error = query.data?.error ?? null;
  const cargando = query.isPending;

  const cargar = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "cupones"] });
  }, [queryClient]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return cupones.filter((c) => {
      if (soloPendientes && estadoCupon(c) !== "pendiente") return false;
      if (!q) return true;
      return (
        c.codigo.toLowerCase().includes(q) ||
        c.mesa.toLowerCase().includes(q) ||
        c.premio.toLowerCase().includes(q)
      );
    });
  }, [cupones, soloPendientes, busqueda]);

  const pendientes = cupones.filter((c) => estadoCupon(c) === "pendiente").length;

  async function decidir(c: Cupon, aprobar: boolean) {
    const { ok, error: err } = await aprobarCupon(c.codigo, session?.name ?? "", aprobar);
    if (!ok) {
      toast.error(err ?? "No se pudo actualizar el premio");
      return;
    }
    toast.success(aprobar ? "Premio aprobado" : "Premio rechazado");
    await cargar();
  }

  const chip =
    "flex items-center gap-1.5 rounded-lg border-2 border-ink bg-canvas px-2.5 py-1.5 text-[11px] font-semibold";

  return (
    <section className="rounded-2xl border-2 border-ink bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold">Premios de la carta</h2>
          <p className="text-[11px] text-ink/50">
            {pendientes > 0
              ? `${pendientes} premio(s) esperando aprobación`
              : "Todos los premios están revisados"}
          </p>
        </div>
        <button onClick={() => void cargar()} className={`${chip} ml-auto`}>
          <RefreshCw className="size-3.5" /> Actualizar
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar código, mesa o premio"
            className="w-full rounded-xl border-2 border-ink bg-canvas py-2 pl-8 pr-8 text-sm outline-none"
          />
          {busqueda && (
            <button
              onClick={() => setBusqueda("")}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-ink/50"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <button
          onClick={() => setSoloPendientes((v) => !v)}
          className={`rounded-lg border-2 border-ink px-2.5 py-2 text-[11px] font-semibold ${
            soloPendientes ? "bg-ink text-canvas" : "bg-canvas"
          }`}
        >
          Sólo pendientes
        </button>
      </div>

      {error && (
        <p className="mb-3 rounded-xl border-2 border-ink bg-coral px-3 py-2 text-[11px] font-semibold text-coral-foreground">
          {error}
        </p>
      )}

      {cargando ? (
        <p className="py-6 text-center text-sm text-ink/50">Cargando premios…</p>
      ) : filtrados.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink/50">
          {cupones.length === 0
            ? "Todavía no se ha entregado ningún premio."
            : "Ningún premio coincide con el filtro."}
        </p>
      ) : (
        <ul className="grid gap-2">
          {filtrados.map((c) => {
            const estado = estadoCupon(c);
            return (
              <li
                key={c.codigo}
                className="grid gap-2 rounded-xl border-2 border-ink bg-canvas px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold tracking-[0.14em]">
                      {c.codigo}
                    </span>
                    <span
                      className={`rounded-md border-2 border-ink px-1.5 py-0.5 text-[10px] font-bold uppercase ${ESTADO_CLASS[estado]}`}
                    >
                      {ESTADO_LABEL[estado]}
                    </span>
                  </p>
                  <p className="truncate text-[11px] text-ink/60">
                    {premioEmoji(c.tipo)} {premioLabel(c.tipo)} ·{" "}
                    {c.premio || "Sin premio definido"}
                    {c.descuento > 0 ? ` · −${formatCLP(c.descuento)}` : ""}
                    {c.mesa ? ` · mesa ${c.mesa}` : " · sin mesa"} · {fecha(c.creadoEn)}
                  </p>
                </div>
                {estado === "canjeado" ? (
                  <span className="text-[11px] text-ink/50">
                    Canjeado {fecha(c.canjeadoEn)}
                    {c.canjeadoPor ? ` · ${c.canjeadoPor}` : ""}
                  </span>
                ) : !puedeAprobar ? (
                  <span className="text-[11px] text-ink/50">Lo revisa caja o el administrador</span>
                ) : (
                  <div className="flex gap-1.5">
                    <BusyButton
                      busyLabel="…"
                      onClick={() => decidir(c, true)}
                      disabled={estado === "aprobado"}
                      className="flex items-center gap-1 rounded-lg border-2 border-ink bg-lime px-2.5 py-1.5 text-[11px] font-bold text-lime-foreground disabled:opacity-40"
                    >
                      <Check className="size-3.5" /> Aprobar
                    </BusyButton>
                    <BusyButton
                      busyLabel="…"
                      onClick={() => decidir(c, false)}
                      disabled={estado === "rechazado"}
                      className="flex items-center gap-1 rounded-lg border-2 border-ink bg-canvas px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-40"
                    >
                      <X className="size-3.5" /> Rechazar
                    </BusyButton>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
