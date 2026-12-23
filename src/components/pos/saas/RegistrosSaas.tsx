/**
 * Bitácora por local dentro del panel general.
 *
 * El dueño del software elige un restaurante/sucursal (o «todos») y ve lo que
 * pasó ahí: quién entró, desde qué equipo, qué tocó, los movimientos de dinero
 * y los errores. Se refresca sola cada 30 segundos.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Activity,
  ChevronDown,
  ChevronUp,
  MonitorSmartphone,
  RefreshCw,
  Users,
} from "lucide-react";
import {
  fetchSaasLogDispositivos,
  fetchSaasLogResumen,
  fetchSaasLogSesiones,
  fetchSaasLogs,
  type SaasSucursal,
} from "@/lib/saas";
import { browserLabel, durationLabel, logDateTime, LOG_KINDS } from "@/lib/logs";
import { ErrorsPanel } from "@/components/pos/ErrorsPanel";
import type { ErrorRowInput } from "@/lib/error-summary";

const card = "rounded-2xl border-2 border-ink bg-card p-4";
const input = "rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm";
const btnSoft = "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold";
const chip = "rounded-lg border-2 border-ink px-2 py-0.5 text-[11px] font-semibold";

const RANGOS = [
  { key: "1h", label: "Última hora", horas: 1 },
  { key: "24h", label: "24 horas", horas: 24 },
  { key: "7d", label: "7 días", horas: 24 * 7 },
  { key: "30d", label: "30 días", horas: 24 * 30 },
] as const;

type Vista = "eventos" | "errores" | "personas" | "equipos";

function tonoNivel(level: string): string {
  if (level === "error") return "bg-destructive/25";
  if (level === "warn") return "bg-butter/70";
  return "bg-card";
}

export function RegistrosSaas({ sucursales }: { sucursales: SaasSucursal[] }) {
  const [sucursalId, setSucursalId] = useState<string>("");
  const [rango, setRango] = useState<(typeof RANGOS)[number]["key"]>("24h");
  const [kind, setKind] = useState<string>("");
  const [soloErrores, setSoloErrores] = useState(false);
  const [buscar, setBuscar] = useState("");
  const [vista, setVista] = useState<Vista>("eventos");
  const [detalleId, setDetalleId] = useState<number | null>(null);

  const horas = RANGOS.find((r) => r.key === rango)?.horas ?? 24;
  const filtro = { sucursalId: sucursalId || null, horas };

  const resumen = useQuery({
    queryKey: ["saas-log-resumen", sucursalId, horas],
    queryFn: () => fetchSaasLogResumen(filtro),
    refetchInterval: 30_000,
    retry: 2,
  });

  const eventos = useQuery({
    queryKey: ["saas-logs", sucursalId, horas, kind, soloErrores, buscar],
    queryFn: () =>
      fetchSaasLogs({
        ...filtro,
        kind: kind || null,
        level: soloErrores ? "error" : null,
        buscar: buscar.trim() || null,
      }),
    enabled: vista === "eventos",
    refetchInterval: 30_000,
    retry: 2,
  });

  // Motor de errores: todos los errores del período, por sucursal, rol y usuario.
  const errores = useQuery({
    queryKey: ["saas-log-errores", sucursalId, horas],
    queryFn: () => fetchSaasLogs({ ...filtro, kind: "error", limite: 2000 }),
    enabled: vista === "errores",
    refetchInterval: 30_000,
    retry: 2,
  });
  const filasErrores = useMemo<ErrorRowInput[]>(
    () =>
      (errores.data ?? []).map((l) => ({
        id: l.id,
        createdAt: l.created_at,
        sucursal: l.sucursal,
        restaurante: l.restaurante,
        staffName: l.staff_name,
        staffRole: l.staff_role,
        action: l.action,
        level: l.level,
        message: l.message,
        path: l.path,
        meta: l.meta,
      })),
    [errores.data],
  );

  const sesiones = useQuery({
    queryKey: ["saas-log-sesiones", sucursalId, horas],
    queryFn: () => fetchSaasLogSesiones(filtro),
    enabled: vista === "personas",
    refetchInterval: 30_000,
    retry: 2,
  });

  const equipos = useQuery({
    queryKey: ["saas-log-equipos", sucursalId],
    queryFn: () => fetchSaasLogDispositivos(sucursalId || null),
    enabled: vista === "equipos",
    refetchInterval: 60_000,
    retry: 2,
  });

  const activa =
    vista === "eventos"
      ? eventos
      : vista === "errores"
        ? errores
        : vista === "personas"
          ? sesiones
          : equipos;

  const opciones = useMemo(
    () =>
      [...sucursales].sort((a, b) =>
        `${a.restaurante} ${a.nombre}`.localeCompare(`${b.restaurante} ${b.nombre}`),
      ),
    [sucursales],
  );

  const r = resumen.data;

  return (
    <section className="space-y-3">
      <div className={`${card} bg-sky/20 text-sm`}>
        <p className="font-display font-semibold">Bitácora maestra del equipo de desarrollo</p>
        <p className="mt-1 text-xs text-ink/70">
          El superadmin puede consultar todos los locales y filtrar por sucursal, evento, nivel,
          persona, ruta, IP o detalle. Las cuentas de equipo con alcance limitado sólo reciben sus
          sucursales asignadas; los dueños y administradores de cada local sólo pueden consultar la
          bitácora de su propia sucursal.
        </p>
      </div>
      <div className={`${card} flex flex-wrap items-center gap-2`}>
        <select
          className={`${input} min-w-56`}
          value={sucursalId}
          onChange={(e) => setSucursalId(e.target.value)}
          aria-label="Restaurante"
        >
          <option value="">Todos los restaurantes</option>
          {opciones.map((s) => (
            <option key={s.id} value={s.id}>
              {s.restaurante} · {s.nombre}
            </option>
          ))}
        </select>
        <select
          className={input}
          value={rango}
          onChange={(e) => setRango(e.target.value as (typeof RANGOS)[number]["key"])}
          aria-label="Periodo"
        >
          {RANGOS.map((x) => (
            <option key={x.key} value={x.key}>
              {x.label}
            </option>
          ))}
        </select>
        <span className="flex-1" />
        <button
          className={btnSoft}
          onClick={() => void activa.refetch()}
          disabled={activa.isFetching}
        >
          <RefreshCw
            className={`mr-1 inline size-3.5 ${activa.isFetching ? "animate-spin" : ""}`}
          />
          Actualizar
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { t: "Eventos", v: r?.eventos ?? 0 },
          { t: "Errores", v: r?.errores ?? 0 },
          { t: "Movimientos de dinero", v: r?.dinero ?? 0 },
          { t: "Personas", v: r?.personas ?? 0 },
          { t: "Equipos", v: r?.dispositivos ?? 0 },
          { t: "Minutos de uso", v: r?.minutos_uso ?? 0 },
        ].map((k) => (
          <div key={k.t} className={`${card} py-3`}>
            <p className="text-[11px] uppercase tracking-wide text-ink/50">{k.t}</p>
            <p className="font-display text-xl font-bold">{k.v.toLocaleString("es-CL")}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "eventos", texto: "Qué pasó", icono: <Activity className="size-3.5" /> },
            {
              id: "errores",
              texto: "Errores por rol y usuario",
              icono: <AlertTriangle className="size-3.5" />,
            },
            { id: "personas", texto: "Quién estuvo", icono: <Users className="size-3.5" /> },
            { id: "equipos", texto: "Equipos", icono: <MonitorSmartphone className="size-3.5" /> },
          ] as const
        ).map((v) => (
          <button
            key={v.id}
            onClick={() => setVista(v.id)}
            className={`flex items-center gap-1 rounded-xl border-2 border-ink px-3 py-1.5 text-xs font-semibold ${
              vista === v.id ? "bg-ink text-canvas" : "bg-card"
            }`}
          >
            {v.icono} {v.texto}
          </button>
        ))}
        {vista === "eventos" && (
          <>
            <select
              className={input}
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              aria-label="Tipo de registro"
            >
              <option value="">Todo tipo</option>
              {LOG_KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </select>
            <button
              className={`${chip} ${soloErrores ? "bg-destructive/25" : "bg-card"} px-3 py-1.5`}
              onClick={() => setSoloErrores((v) => !v)}
            >
              <AlertTriangle className="mr-1 inline size-3.5" /> Sólo errores
            </button>
            <input
              className={`${input} min-w-48 flex-1`}
              placeholder="Buscar evento, detalle, persona, pantalla, IP o metadata…"
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
            />
          </>
        )}
      </div>

      {activa.isError && (
        <div className={`${card} flex flex-wrap items-center gap-3 bg-destructive/10`}>
          <AlertTriangle className="size-4" />
          <p className="flex-1 text-sm">
            No pudimos traer los registros.{" "}
            {activa.error instanceof Error ? activa.error.message : ""}
          </p>
          <button className={btnSoft} onClick={() => void activa.refetch()}>
            Reintentar
          </button>
        </div>
      )}

      {vista === "errores" && !errores.isLoading && (
        <ErrorsPanel
          rows={filasErrores}
          multiSucursal={!sucursalId}
          truncated={filasErrores.length >= 2000}
        />
      )}

      {vista === "eventos" && (
        <div className={`${card} space-y-1 p-0`}>
          {(eventos.data ?? []).map((l) => (
            <div key={l.id} className="border-t-2 border-ink/10 first:border-t-0">
              <button
                type="button"
                onClick={() => setDetalleId((actual) => (actual === l.id ? null : l.id))}
                className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-sm hover:bg-canvas/60"
                aria-expanded={detalleId === l.id}
              >
                <span className="w-36 shrink-0 text-[11px] text-ink/60">
                  {logDateTime(l.created_at)}
                </span>
                <span className={`${chip} ${tonoNivel(l.level)}`}>{l.kind}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{l.action}</span>
                  <span className="block truncate text-[11px] text-ink/60">
                    {[l.restaurante, l.sucursal].filter(Boolean).join(" · ") || "Sin local"}
                    {l.path ? ` · ${l.path}` : ""}
                    {l.message ? ` · ${l.message}` : ""}
                  </span>
                </span>
                <span className="w-32 truncate text-right text-[11px] text-ink/60">
                  {l.staff_name ?? "Anónimo"}
                </span>
                <span className="w-28 truncate text-right text-[11px] text-ink/60">
                  {l.ip ?? "—"}
                </span>
                {detalleId === l.id ? (
                  <ChevronUp className="size-4 shrink-0" />
                ) : (
                  <ChevronDown className="size-4 shrink-0" />
                )}
              </button>
              {detalleId === l.id && (
                <div className="grid gap-3 border-t border-ink/10 bg-canvas/40 px-3 py-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="font-bold uppercase tracking-wide text-ink/50">Evento</p>
                    <p className="break-words">{l.action}</p>
                    <p className="break-words text-ink/60">{l.message || "Sin detalle textual"}</p>
                  </div>
                  <div>
                    <p className="font-bold uppercase tracking-wide text-ink/50">Contexto</p>
                    <p>Ruta: {l.path || "—"}</p>
                    <p>Duración: {l.duration_ms ? durationLabel(l.duration_ms) : "—"}</p>
                    <p>Nivel: {l.level}</p>
                  </div>
                  <div>
                    <p className="font-bold uppercase tracking-wide text-ink/50">Sucursal</p>
                    <p>
                      {l.restaurante || "—"} · {l.sucursal || "sin sucursal"}
                    </p>
                    <p>Persona: {l.staff_name || "Anónimo"}</p>
                    <p>Rol: {l.staff_role || "—"}</p>
                    <p>IP: {l.ip || "—"}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold uppercase tracking-wide text-ink/50">Metadata</p>
                    <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-ink/5 p-2 text-[10px]">
                      {JSON.stringify(l.meta ?? {}, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          ))}
          {!eventos.isLoading && (eventos.data ?? []).length === 0 && (
            <p className="p-4 text-sm text-ink/60">Sin movimientos en este periodo.</p>
          )}
          {eventos.isLoading && <p className="p-4 text-sm text-ink/60">Cargando registros…</p>}
        </div>
      )}

      {vista === "personas" && (
        <div className={`${card} space-y-1 p-0`}>
          {(sesiones.data ?? []).map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center gap-2 border-t-2 border-ink/10 px-3 py-2 text-sm first:border-t-0"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{s.staff_name ?? "Anónimo"}</span>
                <span className="block truncate text-[11px] text-ink/60">
                  {s.sucursal ?? "Sin local"} · {s.staff_role ?? "sin rol"} ·{" "}
                  {s.last_path ?? "sin pantalla"}
                </span>
              </span>
              <span className="w-28 text-right text-[11px] text-ink/60">
                {durationLabel(s.active_ms)}
              </span>
              <span className="w-20 text-right text-[11px] text-ink/60">{s.events_count} ev.</span>
              <span className="w-28 truncate text-right text-[11px] text-ink/60">
                {s.ip ?? "—"}
              </span>
              <span className="w-36 text-right text-[11px] text-ink/60">
                {logDateTime(s.last_seen_at)}
              </span>
            </div>
          ))}
          {!sesiones.isLoading && (sesiones.data ?? []).length === 0 && (
            <p className="p-4 text-sm text-ink/60">Nadie usó el sistema en este periodo.</p>
          )}
        </div>
      )}

      {vista === "equipos" && (
        <div className={`${card} space-y-1 p-0`}>
          {(equipos.data ?? []).map((d) => (
            <div
              key={d.client_id}
              className="flex flex-wrap items-center gap-2 border-t-2 border-ink/10 px-3 py-2 text-sm first:border-t-0"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {d.device_kind ?? "Equipo"} · {d.platform ?? "—"}
                </span>
                <span className="block truncate text-[11px] text-ink/60">
                  {d.sucursal ?? "Sin local"} · {d.last_staff_name ?? "sin persona"} ·{" "}
                  {browserLabel(null)} {d.screen ?? ""}
                </span>
              </span>
              <span className="w-24 text-right text-[11px] text-ink/60">
                {d.sessions_count} sesiones
              </span>
              <span className="w-28 text-right text-[11px] text-ink/60">
                {durationLabel(d.total_active_ms)}
              </span>
              <span className="w-28 truncate text-right text-[11px] text-ink/60">
                {d.last_ip ?? "—"}
              </span>
              <span className="w-36 text-right text-[11px] text-ink/60">
                {logDateTime(d.last_seen_at)}
              </span>
            </div>
          ))}
          {!equipos.isLoading && (equipos.data ?? []).length === 0 && (
            <p className="p-4 text-sm text-ink/60">Todavía no hay equipos registrados.</p>
          )}
        </div>
      )}
    </section>
  );
}
