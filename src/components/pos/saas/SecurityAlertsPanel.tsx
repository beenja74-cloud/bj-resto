import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type SecurityAlert = {
  id: string;
  tenant_id: string | null;
  sucursal_id: string | null;
  event_type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  summary: string;
  dedupe_key: string;
  details: Record<string, unknown>;
  status: "open" | "acknowledged" | "resolved" | "dismissed";
  occurrences: number;
  first_seen_at: string;
  last_seen_at: string;
  acknowledged_at: string | null;
};

const severityClass: Record<SecurityAlert["severity"], string> = {
  critical: "bg-coral/20 text-coral",
  warning: "bg-butter text-ink",
  info: "bg-sky/20 text-ink",
};

export function SecurityAlertsPanel() {
  const [alerts, setAlerts] = useState<SecurityAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "open" | "critical">("all");

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("security_alerts_list", { p_limit: 200 });
    if (error) toast.error(error.message);
    setAlerts((data ?? []) as SecurityAlert[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () =>
      alerts.filter(
        (a) =>
          filter === "all" ||
          (filter === "open"
            ? a.status === "open" || a.status === "acknowledged"
            : a.severity === "critical"),
      ),
    [alerts, filter],
  );
  const openCount = alerts.filter((a) => a.status === "open" || a.status === "acknowledged").length;

  async function updateStatus(
    id: string,
    status: "acknowledged" | "resolved" | "dismissed",
  ): Promise<void> {
    const { error } = await supabase.rpc("security_alert_ack", { p_id: id, p_status: status });
    if (error) {
      toast.error(error.message);
      return;
    }
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, status, acknowledged_at: a.acknowledged_at ?? new Date().toISOString() }
          : a,
      ),
    );
    toast.success(
      status === "resolved"
        ? "Alerta resuelta"
        : status === "dismissed"
          ? "Alerta descartada"
          : "Alerta reconocida",
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border-2 border-ink bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="rounded-xl border-2 border-ink bg-coral/15 p-2">
            <ShieldAlert className="size-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold">Alertas de seguridad</h2>
            <p className="text-sm text-ink/60">
              Sólo DevTeam. Detecta ráfagas de accesos fallidos y recibe eventos sanitizados de RLS,
              sin guardar IP, PIN, correos ni payloads sensibles.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold"
        >
          <RefreshCw className={`mr-1 inline size-4 ${loading ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border-2 border-ink bg-coral/20 px-2 py-1 font-semibold">
          {openCount} abiertas
        </span>
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-full border border-ink/30 px-2 py-1 ${filter === "all" ? "bg-ink text-canvas" : ""}`}
        >
          Todas
        </button>
        <button
          type="button"
          onClick={() => setFilter("open")}
          className={`rounded-full border border-ink/30 px-2 py-1 ${filter === "open" ? "bg-ink text-canvas" : ""}`}
        >
          Abiertas
        </button>
        <button
          type="button"
          onClick={() => setFilter("critical")}
          className={`rounded-full border border-ink/30 px-2 py-1 ${filter === "critical" ? "bg-ink text-canvas" : ""}`}
        >
          Críticas
        </button>
      </div>
      {loading ? (
        <p className="text-sm text-ink/55">Cargando alertas…</p>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-ink/15 bg-canvas p-4 text-sm text-ink/60">
          <CheckCircle2 className="mr-2 inline size-4 text-lime-foreground" />
          No hay alertas en este filtro.
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((a) => (
            <article key={a.id} className="rounded-xl border-2 border-ink/15 bg-canvas p-3">
              <div className="flex flex-wrap items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{a.title}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${severityClass[a.severity]}`}
                    >
                      {a.severity}
                    </span>
                    <span className="text-[11px] text-ink/50">
                      {a.status} · {a.occurrences} evento(s)
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink/70">{a.summary}</p>
                  <p className="mt-1 text-[11px] text-ink/45">
                    Último evento: {new Date(a.last_seen_at).toLocaleString("es-CL")} · tipo:{" "}
                    {a.event_type}
                  </p>
                </div>
              </div>
              {(a.status === "open" || a.status === "acknowledged") && (
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => void updateStatus(a.id, "acknowledged")}
                    className="rounded-lg border border-ink/30 px-2 py-1 text-xs"
                  >
                    Reconocer
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateStatus(a.id, "resolved")}
                    className="rounded-lg border-2 border-ink bg-lime px-2 py-1 text-xs font-semibold"
                  >
                    Resolver
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateStatus(a.id, "dismissed")}
                    className="rounded-lg border border-ink/30 px-2 py-1 text-xs"
                  >
                    Descartar
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
