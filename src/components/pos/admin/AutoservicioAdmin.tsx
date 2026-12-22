import { useEffect, useState } from "react";
import { toast } from "sonner";

import { BusyButton } from "@/components/pos/Loaders";
import { SolicitudesAutoservicio } from "@/components/pos/SolicitudesAutoservicio";
import { useAuth } from "@/lib/auth-context";
import { useMesasSelfservice } from "@/hooks/pos/use-mesas-selfservice";
import { fetchCartaTheme, saveCartaTheme, type CartaTheme } from "@/lib/carta-theme";
import { useGarzonaje } from "@/modules/garzonaje/store";

/* ================================================================
 * Autoservicio · el comensal pide desde la carta (garzón opcional)
 *
 * Interruptor general, minutos para arrepentirse, criterio de aceptación,
 * textos de la carta, cartel físico y qué mesas quedan en autoservicio.
 * ============================================================== */
export function AutoservicioAdmin() {
  const { tables, sections, load, loaded } = useGarzonaje();
  const { session } = useAuth();
  const [theme, setTheme] = useState<CartaTheme | null>(null);
  const [guardando, setGuardando] = useState(false);
  const { cambiarMesa, cambiarTodas, cambiarTag, activa, tagDe } = useMesasSelfservice();

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  useEffect(() => {
    void fetchCartaTheme().then(setTheme);
  }, []);

  function set<K extends keyof CartaTheme>(key: K, value: CartaTheme[K]) {
    setTheme((t) => (t ? { ...t, [key]: value } : t));
  }

  async function guardar() {
    if (!theme) return;
    setGuardando(true);
    const { error } = await saveCartaTheme(theme);
    setGuardando(false);
    if (error) toast.error(error);
    else toast.success("Autoservicio guardado 🧡");
  }

  if (!theme) {
    return <p className="text-sm text-ink/60">Cargando la configuración…</p>;
  }

  const grupos = [
    ...sections.map((s) => ({ id: s.id, name: s.name })),
    ...(tables.some((t) => !t.sectionId || !sections.some((s) => s.id === t.sectionId))
      ? [{ id: "", name: "Sin sector" }]
      : []),
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border-2 border-ink bg-card p-4">
        <h2 className="font-display text-lg font-semibold">Autoservicio</h2>
        <p className="mt-1 text-xs text-ink/60">
          Con esto activado, quien escanea el QR elige su mesa y pide desde la carta. El pedido se
          manda solo a cocina cuando se acaban los minutos de espera.
        </p>

        <label className="mt-4 flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={theme.selfservice_enabled}
            onChange={(e) => set("selfservice_enabled", e.target.checked)}
            className="size-4 accent-current"
          />
          Permitir que los comensales pidan solos
        </label>

        <label className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
          Minutos para arrepentirse
          <input
            type="number"
            min={0}
            max={60}
            value={theme.selfservice_minutes}
            onChange={(e) =>
              set("selfservice_minutes", Math.min(60, Math.max(0, Number(e.target.value) || 0)))
            }
            className="w-20 rounded-xl border-2 border-ink bg-canvas px-2 py-1.5 text-sm"
          />
          <span className="text-[11px] font-normal text-ink/55">
            0 = el pedido sale a cocina de inmediato
          </span>
        </label>

        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Título en la carta
            <input
              value={theme.selfservice_title}
              onChange={(e) => set("selfservice_title", e.target.value)}
              className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
            />
          </label>
          <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Texto explicativo
            <input
              value={theme.selfservice_note}
              onChange={(e) => set("selfservice_note", e.target.value)}
              className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
            />
          </label>
        </div>

        <div className="mt-4 rounded-xl border-2 border-ink/25 bg-canvas p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
            ¿Cómo se aceptan los pedidos?
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => set("selfservice_approval", "auto")}
              aria-pressed={theme.selfservice_approval === "auto"}
              className={`rounded-xl border-2 border-ink px-3 py-1.5 text-sm font-semibold ${
                theme.selfservice_approval === "auto"
                  ? "bg-lime text-lime-foreground"
                  : "bg-card text-ink/60"
              }`}
            >
              Van solos a cocina
            </button>
            <button
              type="button"
              onClick={() => set("selfservice_approval", "aprobacion")}
              aria-pressed={theme.selfservice_approval === "aprobacion"}
              className={`rounded-xl border-2 border-ink px-3 py-1.5 text-sm font-semibold ${
                theme.selfservice_approval === "aprobacion"
                  ? "bg-lime text-lime-foreground"
                  : "bg-card text-ink/60"
              }`}
            >
              Alguien los acepta antes
            </button>
          </div>
          <p className="mt-2 text-[11px] text-ink/55">
            Con «alguien los acepta antes», el pedido queda esperando aquí y en cocina. Manda la
            respuesta del administrador: si él ya decidió, cocina no puede cambiarlo.
          </p>
        </div>

        <label className="mt-3 flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={theme.selfservice_button}
            onChange={(e) => set("selfservice_button", e.target.checked)}
            className="size-4 accent-current"
          />
          Mostrar el botón «Pedir desde mi mesa» en la carta
        </label>

        <label className="mt-2 flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={theme.selfservice_all_tables}
            onChange={(e) => set("selfservice_all_tables", e.target.checked)}
            className="size-4 accent-current"
          />
          Todas las mesas disponibles (el cliente puede cambiarse de mesa)
        </label>

        <label className="mt-3 block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
          Texto del cartel que hay en las mesas
          <input
            value={theme.selfservice_sign}
            onChange={(e) => set("selfservice_sign", e.target.value)}
            className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-normal normal-case tracking-normal text-ink"
          />
          <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-ink/55">
            El cliente lo lee en la carta para saber que está en una mesa de autoservicio.
          </span>
        </label>

        <BusyButton
          busyLabel="Guardando…"
          disabled={guardando}
          onClick={() => void guardar()}
          className="mt-4 rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
        >
          Guardar
        </BusyButton>
      </div>

      <SolicitudesAutoservicio rol="admin" quien={session?.name ?? "admin"} />

      <div className="rounded-2xl border-2 border-ink bg-card p-4">
        <h3 className="font-display text-base font-semibold">Mesas en autoservicio</h3>
        <p className="mt-1 text-xs text-ink/60">
          Desmarca las mesas que siempre atiende un garzón (por ejemplo, salón privado). El rótulo
          es lo que dice el cartel de la mesa; así el cliente no se equivoca.
        </p>
        {tables.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void cambiarTodas(
                  tables.map((t) => t.id),
                  true,
                )
              }
              className="rounded-xl border-2 border-ink bg-lime px-3 py-1.5 text-xs font-bold text-lime-foreground"
            >
              Activar todas
            </button>
            <button
              type="button"
              onClick={() =>
                void cambiarTodas(
                  tables.map((t) => t.id),
                  false,
                )
              }
              className="rounded-xl border-2 border-ink bg-canvas px-3 py-1.5 text-xs font-bold"
            >
              Desactivar todas
            </button>
          </div>
        )}
        {tables.length === 0 ? (
          <p className="mt-3 text-sm text-ink/55">Todavía no hay mesas creadas.</p>
        ) : (
          grupos.map((g) => {
            const propias = tables.filter((t) =>
              g.id
                ? t.sectionId === g.id
                : !t.sectionId || !sections.some((s) => s.id === t.sectionId),
            );
            if (propias.length === 0) return null;
            return (
              <div key={g.id || "sin"} className="mt-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  {g.name}
                </p>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {propias.map((t) => {
                    const activo = activa(t.id);
                    return (
                      <div
                        key={t.id}
                        className="flex items-center gap-2 rounded-xl border-2 border-ink/25 bg-canvas p-2"
                      >
                        <button
                          type="button"
                          onClick={() => void cambiarMesa(t.id, !activo)}
                          aria-pressed={activo}
                          className={`rounded-xl border-2 border-ink px-3 py-1.5 text-sm font-semibold ${
                            activo ? "bg-lime text-lime-foreground" : "bg-card text-ink/60"
                          }`}
                        >
                          Mesa {t.code}
                        </button>
                        <input
                          defaultValue={tagDe(t.id)}
                          placeholder={`AUTO ${t.code}`}
                          onBlur={(e) => void cambiarTag(t.id, e.target.value)}
                          aria-label={`Rótulo del cartel de la mesa ${t.code}`}
                          className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-card px-2 py-1.5 text-sm"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
