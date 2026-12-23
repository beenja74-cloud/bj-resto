import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Activity, MonitorSmartphone, RefreshCw, Trash2 } from "lucide-react";
import { AppShell } from "@/components/pos/AppShell";
import { BusyButton } from "@/components/pos/Loaders";
import {
  LOG_KINDS,
  browserLabel,
  durationLabel,
  fetchLogDevices,
  fetchLogSessions,
  fetchLogs,
  logDateTime,
  purgeLogs,
  type LogDeviceRow,
  type LogRow,
  type LogSessionRow,
} from "@/lib/logs";
import { ROLE_LABEL } from "@/lib/access";
import { ErrorsPanel } from "@/components/pos/ErrorsPanel";

export const Route = createFileRoute("/logs")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Registros de uso y dispositivos · BJresto" },
      {
        name: "description",
        content:
          "Bitácora central del POS: IP, dispositivo, tiempo de uso, navegación, acciones de dinero y errores por persona.",
      },
      { property: "og:title", content: "Registros de uso y dispositivos · BJresto" },
      {
        property: "og:description",
        content: "Quién entró, desde dónde, cuánto tiempo estuvo y qué hizo en cada pantalla.",
      },
    ],
  }),
  component: LogsPage,
});

const card = "min-w-0 rounded-2xl border-2 border-ink bg-card p-4";
const input =
  "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm font-semibold outline-none";
const chip = "rounded-lg border-2 border-ink px-2.5 py-1 text-[11px] font-semibold";
const field = "min-w-0";

type Tab = "eventos" | "errores" | "sesiones" | "dispositivos";

const RANGES: { key: string; label: string; hours: number }[] = [
  { key: "1h", label: "Última hora", hours: 1 },
  { key: "hoy", label: "Últimas 24 h", hours: 24 },
  { key: "7d", label: "7 días", hours: 24 * 7 },
  { key: "30d", label: "30 días", hours: 24 * 30 },
];

function levelChip(level: string): string {
  if (level === "error") return "bg-coral/40";
  if (level === "warn") return "bg-butter/60";
  return "bg-lime/30";
}

function roleLabel(role: string | null | undefined): string {
  if (!role) return "sin rol";
  return (ROLE_LABEL as Record<string, string>)[role] ?? role;
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`${field} ${className ?? ""}`}>
      <p className="text-[10px] font-semibold uppercase text-ink/50">{label}</p>
      {children}
    </div>
  );
}

function LogsPage() {
  const [tab, setTab] = useState<Tab>("eventos");
  const [range, setRange] = useState("hoy");
  const [kind, setKind] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [policy, setPolicy] = useState<string>("");
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [clientId, setClientId] = useState<string>("");
  // Reloj de un minuto: mueve la ventana de tiempo sin recargar la pantalla.
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));

  // Escribir en el buscador no dispara una consulta por tecla.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const t = setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 60_000);
    return () => clearInterval(t);
  }, []);

  const window_ = useMemo(() => {
    const hours = RANGES.find((r) => r.key === range)?.hours ?? 24;
    const to = new Date(minute * 60_000);
    const from = new Date(to.getTime() - hours * 3600_000);
    return { from: from.toISOString(), to: to.toISOString() };
  }, [range, minute]);

  // Motor de errores: todos los errores del período, agrupados por rol y usuario.
  const errorsQuery = useQuery({
    queryKey: ["logs-errores", window_.from, window_.to, clientId],
    queryFn: () =>
      fetchLogs({
        from: window_.from,
        to: window_.to,
        kind: "error",
        clientId: clientId || null,
        limit: 2000,
      }),
    enabled: tab === "errores",
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });

  const query = useQuery({
    queryKey: ["logs", window_.from, window_.to, kind, clientId, search],
    queryFn: async () => {
      const [logs, uso, disp] = await Promise.all([
        fetchLogs({
          from: window_.from,
          to: window_.to,
          kind: kind || null,
          clientId: clientId || null,
          search: search || null,
          limit: 500,
        }),
        fetchLogSessions({ from: window_.from, to: window_.to, clientId: clientId || null }),
        fetchLogDevices(),
      ]);
      return { logs, uso, disp };
    },
    // Al cambiar de filtro se sigue mostrando lo anterior mientras llega lo
    // nuevo: nunca queda la pantalla en blanco.
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    gcTime: 30 * 60_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const rows = useMemo<LogRow[]>(() => query.data?.logs ?? [], [query.data]);
  const sessions = useMemo<LogSessionRow[]>(() => query.data?.uso ?? [], [query.data]);
  const devices = useMemo<LogDeviceRow[]>(() => query.data?.disp ?? [], [query.data]);
  const loading = query.isFetching;
  const error = query.error
    ? query.error instanceof Error
      ? query.error.message
      : "No se pudieron cargar los registros"
    : null;

  const queryClient = useQueryClient();
  const load = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["logs"] });
  }, [queryClient]);

  const totals = useMemo(() => {
    const activos = sessions.length;
    const tiempo = sessions.reduce((acc, s) => acc + s.activeMs, 0);
    const errores = rows.filter((r) => r.level === "error").length;
    const personas = new Set(sessions.map((s) => s.staffName ?? "Anónimo")).size;
    return { activos, tiempo, errores, personas };
  }, [sessions, rows]);

  const deviceOf = useMemo(() => new Map(devices.map((d) => [d.clientId, d])), [devices]);

  const visibleRows = useMemo(
    () =>
      rows.filter((r) => (!level || r.level === level) && (!policy || r.meta["policy"] === policy)),
    [rows, level, policy],
  );

  return (
    <AppShell title="Registros" view="logs">
      <div className="space-y-4">
        {/* Resumen */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className={card}>
            <p className="text-[11px] font-semibold text-ink/60">Sesiones de uso</p>
            <p className="font-display text-2xl font-bold">{totals.activos}</p>
          </div>
          <div className={card}>
            <p className="text-[11px] font-semibold text-ink/60">Tiempo de uso</p>
            <p className="font-display text-2xl font-bold">{durationLabel(totals.tiempo)}</p>
          </div>
          <div className={card}>
            <p className="text-[11px] font-semibold text-ink/60">Personas</p>
            <p className="font-display text-2xl font-bold">{totals.personas}</p>
          </div>
          <div className={card}>
            <p className="text-[11px] font-semibold text-ink/60">Errores</p>
            <p className="font-display text-2xl font-bold">{totals.errores}</p>
          </div>
        </div>

        {/* Filtros */}
        <div className={`${card} space-y-3`}>
          <div className="flex flex-wrap gap-2">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`${chip} ${range === r.key ? "bg-lime/50" : "bg-card"}`}
              >
                {r.label}
              </button>
            ))}
            <span className="ml-auto flex gap-2">
              <BusyButton
                busyLabel="Actualizando…"
                onClick={load}
                className={`${chip} flex items-center gap-1 bg-card`}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Actualizar
              </BusyButton>
              <BusyButton
                busyLabel="Limpiando…"
                onClick={async () => {
                  const borrados = await purgeLogs(90);
                  toast.success(`${borrados} registros antiguos eliminados`);
                  await load();
                }}
                className={`${chip} flex items-center gap-1 bg-card`}
              >
                <Trash2 className="h-3.5 w-3.5" /> Purgar +90 días
              </BusyButton>
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <select className={input} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Todos los tipos</option>
              {LOG_KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </select>
            <select
              className={input}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            >
              <option value="">Todos los dispositivos</option>
              {devices.map((d) => (
                <option key={d.clientId} value={d.clientId}>
                  {d.deviceKind ?? "equipo"} · {browserLabel(d.userAgent)} ·{" "}
                  {d.lastStaffName ?? "sin nombre"}
                </option>
              ))}
            </select>
            <input
              className={input}
              placeholder="Buscar acción, ruta, IP o persona"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ["eventos", "Eventos"],
                ["errores", "Errores por rol y usuario"],
                ["sesiones", "Sesiones y tiempo"],
                ["dispositivos", "Dispositivos e IP"],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`${chip} ${tab === key ? "bg-coral/40" : "bg-card"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className={`${card} bg-coral/20 text-sm font-semibold`}>
            {error}
            <span className="block text-[11px] font-normal text-ink/60">
              Si dice PERMISO_DENEGADO, esta pantalla es sólo para administradores. Si dice que no
              existe la función, falta ejecutar supabase/pos-logs.sql.
            </span>
          </p>
        )}

        {loading && <p className="text-sm font-semibold text-ink/60">Cargando registros…</p>}

        {tab === "eventos" && (
          <div className={`${card} space-y-3`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase text-ink/60">Nivel</span>
              {(
                [
                  ["", "Todos"],
                  ["info", "Info"],
                  ["warn", "Avisos"],
                  ["error", "Errores"],
                ] as [string, string][]
              ).map(([key, label]) => (
                <button
                  key={key || "todos"}
                  onClick={() => setLevel(key)}
                  className={`${chip} ${level === key ? levelChip(key || "info") : "bg-card"}`}
                >
                  {label}
                </button>
              ))}
              <span className="ml-2 text-[11px] font-semibold uppercase text-ink/60">Intento</span>
              {["", "blacklist", "whitelist", "unclassified"].map((key) => (
                <button
                  key={key || "todos-intentos"}
                  onClick={() => setPolicy(key)}
                  className={`${chip} ${policy === key ? "bg-butter/60" : "bg-card"}`}
                >
                  {key || "Todos"}
                </button>
              ))}
              <span className="ml-auto text-[11px] font-semibold text-ink/60">
                {visibleRows.length} de {rows.length} eventos · toca una tarjeta para ver todo el
                detalle
              </span>
            </div>
            <div className="space-y-2">
              {visibleRows.map((r) => {
                const abierto = openRow === r.id;
                const metaKeys = Object.keys(r.meta);
                return (
                  <article
                    key={r.id}
                    className={`rounded-xl border-2 border-ink/15 p-2.5 ${
                      abierto ? "bg-butter/20" : "bg-canvas/40"
                    }`}
                  >
                    <button
                      onClick={() => setOpenRow(abierto ? null : r.id)}
                      className="block w-full text-left"
                    >
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold">{logDateTime(r.createdAt)}</p>
                          <p className="text-[10px] text-ink/50">
                            #{r.id} · {r.level}
                          </p>
                        </div>
                        <span className={`${chip} ${levelChip(r.level)} shrink-0`}>{r.kind}</span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-4">
                        <Field label="Acción">
                          <p className="break-words text-xs font-semibold">{r.action}</p>
                        </Field>
                        <Field label="Pantalla">
                          <p className="break-words text-xs font-semibold">{r.path ?? "—"}</p>
                          {r.durationMs ? (
                            <p className="text-[10px] text-ink/60">
                              {durationLabel(r.durationMs)} en pantalla
                            </p>
                          ) : null}
                        </Field>
                        <Field label="Persona">
                          <p className="break-words text-xs font-semibold">
                            {r.staffName ?? "Anónimo"}
                          </p>
                          <p className="text-[10px] text-ink/60">{roleLabel(r.staffRole)}</p>
                        </Field>
                        <Field label="IP">
                          <p className="break-words text-xs font-semibold">{r.ip ?? "—"}</p>
                        </Field>
                        <Field label="Dispositivo">
                          <p className="break-words text-xs font-semibold">
                            {browserLabel(r.userAgent)}
                          </p>
                          <p className="text-[10px] text-ink/60">
                            equipo {r.clientId ? r.clientId.slice(0, 8) : "—"}
                          </p>
                        </Field>
                        <Field label="Detalle" className="col-span-2 sm:col-span-1">
                          <p className="break-words text-xs text-ink/70">{r.message ?? ""}</p>
                          {metaKeys.length > 0 && (
                            <p className="text-[10px] text-ink/50">
                              {metaKeys.length} dato{metaKeys.length === 1 ? "" : "s"} extra:{" "}
                              {metaKeys.slice(0, 4).join(", ")}
                            </p>
                          )}
                        </Field>
                      </div>
                    </button>
                    {abierto && (
                      <div className="mt-2 border-t-2 border-ink/10 pt-2">
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {(
                            [
                              ["Registro", `#${r.id}`],
                              ["Fecha completa", new Date(r.createdAt).toLocaleString("es-CL")],
                              ["Tipo · nivel", `${r.kind} · ${r.level}`],
                              ["Acción", r.action],
                              ["Pantalla", r.path ?? "—"],
                              [
                                "Duración",
                                r.durationMs === null ? "—" : durationLabel(r.durationMs),
                              ],
                              [
                                "Persona",
                                `${r.staffName ?? "Anónimo"}${r.staffRole ? ` · ${roleLabel(r.staffRole)}` : ""}`,
                              ],
                              ["ID de persona", r.staffId ?? "—"],
                              ["IP", r.ip ?? "—"],
                              ["Dispositivo", r.clientId ?? "—"],
                              ["Sesión (pestaña)", r.sessionId ?? "—"],
                              ["Navegador", browserLabel(r.userAgent)],
                            ] as [string, string][]
                          ).map(([k, v]) => (
                            <div key={k} className="rounded-xl border-2 border-ink/15 p-2">
                              <p className="text-[10px] font-semibold uppercase text-ink/50">{k}</p>
                              <p className="break-words font-semibold">{v}</p>
                            </div>
                          ))}
                        </div>
                        {r.userAgent && (
                          <p className="mt-2 break-words text-[10px] text-ink/60">
                            User agent: {r.userAgent}
                          </p>
                        )}
                        {r.message && (
                          <p className="mt-2 break-words text-[11px] font-semibold">{r.message}</p>
                        )}
                        {metaKeys.length > 0 && (
                          <pre className="mt-2 max-h-64 overflow-auto rounded-xl border-2 border-ink/15 bg-card p-2 text-[10px] leading-relaxed">
                            {JSON.stringify(r.meta, null, 2)}
                          </pre>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            void navigator.clipboard
                              ?.writeText(JSON.stringify(r, null, 2))
                              .then(() => toast.success("Registro copiado"))
                              .catch(() => toast.error("No se pudo copiar"));
                          }}
                          className={`${chip} mt-2 bg-card`}
                        >
                          Copiar registro completo
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
              {!loading && visibleRows.length === 0 && (
                <p className="py-4 text-center text-sm text-ink/60">Sin registros en este rango.</p>
              )}
            </div>
          </div>
        )}

        {tab === "errores" && (
          <>
            {errorsQuery.isError && (
              <p className={`${card} bg-coral/20 text-sm font-semibold`}>
                No pudimos traer los errores.{" "}
                {errorsQuery.error instanceof Error ? errorsQuery.error.message : ""}
              </p>
            )}
            {errorsQuery.isLoading ? (
              <p className="text-sm font-semibold text-ink/60">Cargando errores…</p>
            ) : (
              <ErrorsPanel
                rows={errorsQuery.data ?? []}
                truncated={(errorsQuery.data?.length ?? 0) >= 2000}
              />
            )}
          </>
        )}

        {tab === "sesiones" && (
          <div className={`${card} space-y-2`}>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4" /> Cada tarjeta es una pestaña abierta: quién, desde qué
              IP y cuánto tiempo estuvo realmente usando la app.
            </p>
            {sessions.map((s) => (
              <article key={s.id} className="rounded-xl border-2 border-ink/15 bg-canvas/40 p-2.5">
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-4">
                  <Field label="Inicio">
                    <p className="break-words text-xs font-semibold">{logDateTime(s.startedAt)}</p>
                  </Field>
                  <Field label="Último latido">
                    <p className="break-words text-xs font-semibold">{logDateTime(s.lastSeenAt)}</p>
                  </Field>
                  <Field label="Persona">
                    <p className="break-words text-xs font-semibold">{s.staffName ?? "Anónimo"}</p>
                    <p className="text-[10px] text-ink/60">{roleLabel(s.staffRole)}</p>
                  </Field>
                  <Field label="IP">
                    <p className="break-words text-xs font-semibold">{s.ip ?? "—"}</p>
                  </Field>
                  <Field label="Dispositivo">
                    <p className="break-words text-xs font-semibold">
                      {s.deviceKind ?? "—"} · {browserLabel(s.userAgent)}
                    </p>
                    <p className="text-[10px] text-ink/60">
                      {deviceOf.get(s.clientId)?.screen ?? s.screen ?? ""}
                    </p>
                  </Field>
                  <Field label="Tiempo activo">
                    <p className="text-xs font-semibold">{durationLabel(s.activeMs)}</p>
                  </Field>
                  <Field label="Eventos">
                    <p className="text-xs font-semibold">{s.eventsCount}</p>
                  </Field>
                  <Field label="Última pantalla">
                    <p className="break-words text-xs font-semibold">{s.lastPath ?? "—"}</p>
                  </Field>
                </div>
              </article>
            ))}
            {!loading && sessions.length === 0 && (
              <p className="py-4 text-center text-sm text-ink/60">
                Sin sesiones registradas en este rango.
              </p>
            )}
          </div>
        )}

        {tab === "dispositivos" && (
          <div className={`${card} space-y-2`}>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <MonitorSmartphone className="h-4 w-4" /> Equipos que han usado el POS, con su última
              IP y el tiempo total acumulado.
            </p>
            {devices.map((d) => (
              <article
                key={d.clientId}
                className="rounded-xl border-2 border-ink/15 bg-canvas/40 p-2.5"
              >
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-4">
                  <Field label="Equipo">
                    <p className="text-xs font-semibold">{d.deviceKind ?? "—"}</p>
                    <p className="text-[10px] text-ink/60">{d.clientId.slice(0, 8)}</p>
                  </Field>
                  <Field label="Navegador">
                    <p className="break-words text-xs font-semibold">{browserLabel(d.userAgent)}</p>
                  </Field>
                  <Field label="Pantalla">
                    <p className="break-words text-xs font-semibold">{d.screen ?? "—"}</p>
                  </Field>
                  <Field label="Zona">
                    <p className="break-words text-xs font-semibold">{d.timezone ?? "—"}</p>
                  </Field>
                  <Field label="Última IP">
                    <p className="break-words text-xs font-semibold">{d.lastIp ?? "—"}</p>
                  </Field>
                  <Field label="Último usuario">
                    <p className="break-words text-xs font-semibold">{d.lastStaffName ?? "—"}</p>
                  </Field>
                  <Field label="Primera vez">
                    <p className="break-words text-xs font-semibold">
                      {logDateTime(d.firstSeenAt)}
                    </p>
                  </Field>
                  <Field label="Última vez">
                    <p className="break-words text-xs font-semibold">{logDateTime(d.lastSeenAt)}</p>
                  </Field>
                  <Field label="Sesiones">
                    <p className="text-xs font-semibold">{d.sessionsCount}</p>
                  </Field>
                  <Field label="Tiempo total">
                    <p className="text-xs font-semibold">{durationLabel(d.totalActiveMs)}</p>
                  </Field>
                </div>
              </article>
            ))}
            {!loading && devices.length === 0 && (
              <p className="py-4 text-center text-sm text-ink/60">
                Aún no hay dispositivos registrados.
              </p>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
