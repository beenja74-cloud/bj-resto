import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { esSuperadminSaas, sucursalActiva } from "@/lib/saas";
import { toast } from "sonner";
import { AppShell } from "@/components/pos/AppShell";
import {
  clockLabel,
  elapsedLabel,
  lineKitchenStatus,
  elapsedTone,
  formatCLP,
  orderTotal,
  tableColorStyle,
  type RestaurantTable,
} from "@/lib/pos-data";
import { useAdministracion } from "@/modules/administracion/store";
import { useCarta } from "@/modules/carta/store";
import { useCocina } from "@/modules/cocina/store";
import { useGarzonaje } from "@/modules/garzonaje/store";
import { usePedidos } from "@/modules/pedidos/store";
import { useMesasSelfservice } from "@/hooks/pos/use-mesas-selfservice";
import { useAuth } from "@/lib/auth-context";
import { can, canOperateTable, tableBlockedMessage, esJefe } from "@/lib/access";
import { useSaasAdmin } from "@/hooks/use-saas-admin";
import { BusyButton } from "@/components/pos/Loaders";
import { BlobAvatar } from "@/components/pos/BlobAvatar";
import { Clock3, Lock, Users } from "lucide-react";
import { useCashGate, CASH_CLOSED_MSG } from "@/lib/cash-gate";

export const Route = createFileRoute("/app/mesas")({
  head: () => ({
    meta: [
      { title: "Mapa de mesas · BJresto" },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "BJresto · Software de gestión para restaurantes, cafés y bares" },
      {
        name: "description",
        content:
          "BJresto: mesas, pedidos, cocina, caja e inventario de tu restaurante, café o bar en una sola plataforma.",
      },
      { property: "og:title", content: "BJresto · Software de gestión para restaurantes" },
      {
        property: "og:description",
        content: "Mesas, pedidos, cocina, caja e inventario de tu local en una sola plataforma.",
      },
    ],
  }),
  component: MesasPage,
});

/** Temporizador vivo de la mesa: hora de llegada + tiempo de espera. */
function TableTimer({ openedAt }: { openedAt: string | null }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  if (!openedAt) return null;
  return (
    <span
      title={`Llegaron a las ${clockLabel(openedAt)} · llevan ${elapsedLabel(openedAt)} en la mesa`}
      className={`mt-0.5 inline-flex items-center gap-1 rounded-md border-2 border-ink px-1 py-0.5 text-[9px] font-bold ${elapsedTone(openedAt)}`}
    >
      <Clock3 className="size-2.5" aria-hidden />
      <span>Desde {clockLabel(openedAt)}</span>
      <span aria-hidden>·</span>
      <span>{elapsedLabel(openedAt)}</span>
    </span>
  );
}

/** Avatares de silla: cada seed queda ligado a la mesa y al número de comensal. */
function GuestAvatars({
  tableId,
  guests,
  seats,
  compact = false,
}: {
  tableId: string;
  guests: number;
  seats: number;
  compact?: boolean;
}) {
  const occupied = Math.min(Math.max(guests, 0), Math.max(seats, 1));
  const visible = Math.min(Math.max(seats, 1), compact ? 4 : 6);
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <div className="flex -space-x-1.5" aria-label={`${occupied} de ${seats} comensales`}>
        {Array.from({ length: visible }, (_, index) => {
          const active = index < occupied;
          return (
            <BlobAvatar
              key={`${tableId}-${index + 1}`}
              seed={`${tableId}:comensal:${index + 1}`}
              label={`Comensal ${index + 1}`}
              size={compact ? "xs" : "sm"}
              className={active ? "" : "opacity-25 grayscale"}
            />
          );
        })}
        {seats > visible && (
          <span className="grid size-5 place-items-center rounded-full bg-ink/10 text-[8px] font-bold ring-1 ring-ink/30">
            +{seats - visible}
          </span>
        )}
      </div>
      <span className="truncate text-[9px] font-bold opacity-70">
        {occupied}/{seats} comensales
      </span>
    </div>
  );
}

function WaiterIdentity({
  id,
  name,
  compact = false,
}: {
  id: string | null;
  name: string | null;
  compact?: boolean;
}) {
  if (!name) return <span className="text-[9px] font-semibold opacity-50">Sin garzón</span>;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <BlobAvatar
        seed={`garzon:${id ?? name}`}
        label={`Garzón ${name}`}
        role="waiter"
        size={compact ? "xs" : "sm"}
      />
      <span className="truncate text-[9px] font-bold opacity-80">{name}</span>
    </span>
  );
}

const statusStyles: Record<RestaurantTable["status"], string> = {
  libre: "bg-card hover:bg-secondary",
  ocupada: "bg-gradient-to-br from-coral to-coral/80 text-coral-foreground",
  por_pagar: "bg-gradient-to-br from-butter to-butter/70 table-pulse",
};

/** Forma según tamaño de la mesa: redonda para 2, cuadrada suave para 4, amplia para 6+. */
function tableShape(seats: number) {
  if (seats <= 2) return "rounded-[2.5rem]";
  if (seats <= 4) return "rounded-xl";
  return "rounded-2xl";
}

const statusLabel: Record<RestaurantTable["status"], string> = {
  libre: "Libre",
  ocupada: "Ocupada",
  por_pagar: "Por pagar",
};

function MesasPage() {
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  // Mesas que aceptan pedidos del propio cliente y el rótulo de su cartel.
  const { activa: autoActiva, tagDe, cambiarTodas } = useMesasSelfservice();
  const {
    sections,
    tables,
    loading,
    openTable,
    markToPay,
    createSectionWithTables,
    deleteSection,
    createTable,
    deleteTable,
    assignTable,
    autoBalance,
    setGuests,
    freeTable,
  } = useGarzonaje();
  const orders = usePedidos((s) => s.orders);
  const error = usePedidos((s) => s.error);
  const tickets = useCocina((s) => s.tickets);
  const staff = useAdministracion((s) => s.staff);
  const menu = useCarta((s) => s.menu);

  const garzones = staff.filter((s) => ["garzon", "admin", "encargado", "caja"].includes(s.role));
  const waiterName = (id: string | null) => garzones.find((g) => g.id === id)?.name ?? null;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | RestaurantTable["status"]>("all");
  // Mesas marcadas con el checkbox para preparar un cobro agrupado.
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const toggleChecked = (id: string) =>
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const lineImage = (l: { itemId: string; imageUrl?: string | null }) =>
    l.imageUrl ?? menu.find((m) => m.id === l.itemId)?.imageUrl ?? null;

  // Guarda anti sobre-click: evita abrir dos veces el pedido por toques repetidos.
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [newSection, setNewSection] = useState("");
  const [sectionTables, setSectionTables] = useState(6);
  const [sectionSeats, setSectionSeats] = useState(4);
  const [tableCode, setTableCode] = useState("");
  const [tableSection, setTableSection] = useState("");
  const [tableSeats, setTableSeats] = useState(4);
  // Cierre de emergencia de una mesa huérfana (sin cobro): motivo obligatorio.
  const [freeing, setFreeing] = useState(false);
  const [freeReason, setFreeReason] = useState("");

  // La portada pública vive en "/": quien entra sin sesión ve la presentación
  // de BJresto, no la pantalla de PIN del personal.
  useEffect(() => {
    if (!authLoading && !session) void navigate({ to: "/presentacion", replace: true });
  }, [authLoading, session, navigate]);

  // El panel SaaS sólo es el destino inicial cuando no hay una sucursal elegida.
  // Si el dueño ya entró a un local, la ruta raíz es el mapa de mesas y no debe
  // expulsarlo al panel de desarrolladores ni borrar el contexto del local.
  useEffect(() => {
    let vivo = true;
    void esSuperadminSaas().then((esEquipo) => {
      if (!vivo || !esEquipo || sucursalActiva()) return;
      void navigate({ to: "/equipo", replace: true });
    });
    return () => {
      vivo = false;
    };
  }, [navigate]);

  useEffect(() => {
    if (tableSection && !sections.some((section) => section.id === tableSection)) {
      setTableSection("");
    }
  }, [sections, tableSection]);

  const esEquipoDev = useSaasAdmin();
  // Cualquier sesión operativa autenticada puede crear mesas en su sucursal.
  // El backend conserva la autoridad final y el aislamiento por sucursal.
  const isAdmin = can(session, "mesas_crear") || esEquipoDev;
  // No elegir T1 implícitamente: la mesa activa la determina el toque sobre
  // una tarjeta y el cobro agrupado lo determina el checkbox de cada mesa.
  const selected = tables.find((t) => t.id === selectedId) ?? null;
  const { cashOpen } = useCashGate();
  const canOperate = canOperateTable(session, selected);
  const order = orders.find((o) => o.tableId === selected?.id);
  const total = orderTotal(order);
  const checkedTables = tables.filter((table) => checkedIds.includes(table.id));
  const checkedTotal = checkedTables.reduce(
    (sum, table) => sum + orderTotal(orders.find((o) => o.tableId === table.id)),
    0,
  );
  const billingTotal = checkedTables.length > 0 ? checkedTotal : total;
  // Una mesa cuyo sector ya no existe se muestra igual, en "Sin sector".
  const validSectionIds = new Set(sections.map((s) => s.id));
  const effectiveSectionId = (t: (typeof tables)[number]) =>
    t.sectionId && validSectionIds.has(t.sectionId) ? t.sectionId : "";
  const sinSector = tables.filter((t) => effectiveSectionId(t) === "");

  /* Vista del garzón: botones para filtrar por sector y por estado. */
  const allSections = [
    ...sections.map((s) => ({ id: s.id, name: s.name })),
    ...(sinSector.length ? [{ id: "", name: "Sin sector" }] : []),
  ];
  const matchesStatus = (t: (typeof tables)[number]) =>
    statusFilter === "all" || t.status === statusFilter;
  const sectionTabs = [
    { id: "all", name: "Todos", count: tables.filter(matchesStatus).length },
    ...allSections.map((s) => ({
      id: s.id,
      name: s.name,
      count: tables.filter((t) => effectiveSectionId(t) === s.id && matchesStatus(t)).length,
    })),
  ];
  const inSection = (t: (typeof tables)[number]) =>
    sectionFilter === "all" || effectiveSectionId(t) === sectionFilter;
  const statusTabs = [
    { id: "all" as const, name: "Todas", tone: "bg-card", count: tables.filter(inSection).length },
    {
      id: "por_pagar" as const,
      name: "Por pagar",
      tone: "bg-butter",
      count: tables.filter((t) => inSection(t) && t.status === "por_pagar").length,
    },
    {
      id: "ocupada" as const,
      name: "Ocupada",
      tone: "bg-coral text-coral-foreground",
      count: tables.filter((t) => inSection(t) && t.status === "ocupada").length,
    },
    {
      id: "libre" as const,
      name: "Libre",
      tone: "bg-card",
      count: tables.filter((t) => inSection(t) && t.status === "libre").length,
    },
  ];
  // Con filtro activo se ocultan los sectores que quedan sin mesas.
  const visibleSections = allSections.filter(
    (s) =>
      (sectionFilter === "all" || s.id === sectionFilter) &&
      tables.some((t) => effectiveSectionId(t) === s.id && matchesStatus(t)),
  );

  async function run(fn: () => Promise<void>, ok: string) {
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    }
  }

  // Sin sesión no se pinta el mapa: el efecto de arriba ya está llevando
  // al visitante a la presentación.
  if (!session) return null;

  return (
    <AppShell view="mesas" title="Mapa de mesas">
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="min-w-0 flex-1 overflow-auto p-3 sm:p-6">
          <div
            className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[10px] font-medium text-ink/55"
            aria-label="Resumen de mesas"
          >
            <span>Disponibles {tables.filter((t) => t.status === "libre").length}</span>
            <span>En atención {tables.filter((t) => t.status === "ocupada").length}</span>
            <span>Por cobrar {tables.filter((t) => t.status === "por_pagar").length}</span>
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded border-2 border-ink bg-card" /> Libre
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded border-2 border-ink bg-coral" /> Ocupada
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded border-2 border-ink bg-butter" /> Por pagar
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <span className="size-2.5 rounded-full border border-ink bg-coral" /> Nuevo sin enviar
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <span className="size-2.5 rounded-full border border-ink bg-butter" /> En cocina
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <span className="size-2.5 rounded-full border border-ink bg-lime" /> Listo
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <span className="size-2.5 rounded-full bg-ink/35" /> Entregado
            </span>
            {loading && <span className="text-ink/50">Sincronizando…</span>}
            {isAdmin && (
              <div className="ml-auto flex items-center gap-1 rounded-lg border-2 border-ink bg-card p-1">
                <span className="px-1 text-[9px] font-bold uppercase tracking-[0.12em] text-ink/45">
                  Equipo
                </span>
                <BusyButton
                  busyLabel="…"
                  onClick={async () => {
                    try {
                      const n = await autoBalance();
                      toast.success(
                        n === 0 ? "Todas las mesas ya tienen garzón" : `${n} mesa(s) repartidas`,
                      );
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "No se pudo repartir");
                    }
                  }}
                  className="rounded-md border border-ink bg-lime px-1.5 py-1 text-[9px] font-bold text-lime-foreground"
                >
                  Repartir
                </BusyButton>
              </div>
            )}
          </div>

          {garzones.length > 0 && (
            <div className="surface-grad mb-4 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink p-2.5 text-[11px] font-semibold">
              <span className="mr-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-ink/45">
                <Users className="size-3.5" aria-hidden /> Equipo
              </span>
              {garzones.map((g) => (
                <span
                  key={g.id}
                  className="flex items-center gap-1.5 rounded-full border-2 border-ink bg-card px-2 py-1"
                >
                  <BlobAvatar
                    seed={`garzon:${g.id}`}
                    label={`Garzón ${g.name}`}
                    role="waiter"
                    size="xs"
                  />
                  <span>{g.name}</span>
                  <span className="rounded-full bg-ink/10 px-1.5 py-0.5 text-[9px]">
                    {tables.filter((t) => t.waiterId === g.id).length}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Filtros rápidos: sector y estado, para una vista más limpia */}
          <div className="mb-4 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {sectionTabs.map((s) => (
                <button
                  key={s.id || "all"}
                  onClick={() => setSectionFilter(s.id)}
                  className={`rounded-full border-2 border-ink px-3 py-1 text-[11px] font-bold transition-colors ${
                    sectionFilter === s.id ? "bg-ink text-canvas" : "bg-card"
                  }`}
                >
                  {s.name} · {s.count}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {statusTabs.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStatusFilter(s.id)}
                  className={`rounded-full border-2 border-ink px-3 py-1 text-[11px] font-bold transition-colors ${
                    statusFilter === s.id ? "bg-ink text-canvas" : s.tone
                  }`}
                >
                  {s.name} · {s.count}
                </button>
              ))}
            </div>
          </div>

          {/* Autoservicio: activar o apagar todas las mesas de una vez. */}
          {esJefe(session) && tables.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border-2 border-ink bg-card px-3 py-2">
              <p className="text-xs font-semibold">
                Autoservicio ·{" "}
                <span className="text-ink/60">
                  {tables.filter((t) => autoActiva(t.id)).length} de {tables.length} mesas
                </span>
              </p>
              <button
                type="button"
                onClick={() =>
                  void cambiarTodas(
                    tables.map((t) => t.id),
                    true,
                  )
                }
                className="ml-auto rounded-lg border-2 border-ink bg-lime px-2.5 py-1 text-[11px] font-bold text-lime-foreground"
              >
                Todas en autoservicio
              </button>
              <button
                type="button"
                onClick={() =>
                  void cambiarTodas(
                    tables.map((t) => t.id),
                    false,
                  )
                }
                className="rounded-lg border-2 border-ink bg-canvas px-2.5 py-1 text-[11px] font-bold"
              >
                Ninguna
              </button>
            </div>
          )}

          {error && (
            <p className="mb-4 rounded-xl border-2 border-ink bg-coral/25 px-4 py-3 text-sm font-semibold">
              {error}
            </p>
          )}

          {/* Detalle de consumo de las mesas marcadas, con foto pequeñita */}
          {checkedIds.length > 0 && (
            <div className="pop mb-5 rounded-xl border-2 border-ink bg-card p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <p className="font-display text-sm font-bold">
                  Consumo de {checkedIds.length} mesa(s) marcada(s)
                </p>
                <button
                  onClick={() => setCheckedIds([])}
                  className="ml-auto rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-[10px] font-bold"
                >
                  Quitar selección
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {checkedIds.map((id) => {
                  const t = tables.find((x) => x.id === id);
                  if (!t) return null;
                  const o = orders.find((ord) => ord.tableId === id);
                  const ls = o?.lines ?? [];
                  return (
                    <div key={id} className="rounded-lg border-2 border-ink bg-canvas p-2">
                      <div className="mb-1 flex items-center gap-2">
                        <p className="font-display text-xs font-bold">{t.code}</p>
                        <p className="text-[10px] text-ink/60">{statusLabel[t.status]}</p>
                        <p className="ml-auto font-display text-xs font-bold">
                          {formatCLP(orderTotal(o))}
                        </p>
                      </div>
                      {ls.length === 0 ? (
                        <p className="text-[10px] text-ink/50">Sin consumo</p>
                      ) : (
                        <ul className="space-y-1">
                          {ls.map((l) => {
                            const img = lineImage(l);
                            return (
                              <li key={l.id} className="flex items-center gap-2 text-[11px]">
                                {img ? (
                                  <img
                                    src={img}
                                    alt={l.name}
                                    loading="lazy"
                                    className="size-6 shrink-0 rounded border-2 border-ink object-cover"
                                  />
                                ) : (
                                  <span className="grid size-6 shrink-0 place-items-center rounded border-2 border-ink bg-secondary text-[9px] font-bold">
                                    {l.name.slice(0, 1)}
                                  </span>
                                )}
                                <span className="min-w-0 flex-1 truncate font-semibold">
                                  {l.qty}× {l.name}
                                </span>
                                <span className="shrink-0 text-[10px]">
                                  {formatCLP(l.unitPrice * l.qty)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {visibleSections.map((section) => (
            <div key={section.id || "none"} className="mb-6">
              <div className="mb-3 flex items-center gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
                  {section.name}
                </p>
                {section.id && isAdmin && (
                  <BusyButton
                    busyLabel="…"
                    onClick={() => run(() => deleteSection(section.id), "Sector eliminado")}
                    className="rounded-lg border-2 border-ink bg-card px-2 py-0.5 text-[10px] font-semibold"
                  >
                    Eliminar sector
                  </BusyButton>
                )}
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] sm:gap-3">
                {tables
                  .filter((t) => effectiveSectionId(t) === section.id && matchesStatus(t))
                  .map((table, ti) => {
                    const tOrder = orders.find((o) => o.tableId === table.id);
                    const tLines = tOrder?.lines ?? [];
                    // Estado de cada línea para diferenciar por color lo ya
                    // entregado de lo que la mesa acaba de pedir.
                    const tTickets = tickets.filter((k) => k.orderId && k.orderId === tOrder?.id);
                    const lineState = (l: (typeof tLines)[number]) =>
                      lineKitchenStatus(l, tTickets);
                    const nuevas = tLines.filter((l) => !l.sent).length;
                    const enCocina = tLines.filter((l) => {
                      const st = lineState(l);
                      return st === "pendiente" || st === "preparando";
                    }).length;
                    const entregadas = tLines.filter((l) => lineState(l) === "entregado").length;
                    const mine = canOperateTable(session, table);
                    const isSelected = table.id === selected?.id;
                    // Color elegido en Admin: mesas libres se pintan completas;
                    // ocupadas/por pagar llevan un anillo del color para no
                    // confundir el estado operativo.
                    const colorStyle = tableColorStyle(table.color);
                    const tileColor =
                      colorStyle && table.status === "libre"
                        ? colorStyle.tile
                        : statusStyles[table.status];
                    return (
                      <button
                        key={table.id}
                        style={{ animationDelay: `${Math.min(ti * 35, 350)}ms` }}
                        onClick={() => {
                          // Un solo toque abre el pedido de inmediato.
                          setSelectedId(table.id);
                          if (!mine) {
                            toast.error(tableBlockedMessage(waiterName(table.waiterId)));
                            return;
                          }
                          if (openingId) return;
                          setOpeningId(table.id);
                          void navigate({
                            to: "/pedido/$tableId",
                            params: { tableId: table.id },
                          }).finally(() => setOpeningId(null));
                        }}
                        className={`table-tile pop table-in relative flex min-h-[9rem] w-full min-w-0 cursor-pointer flex-col justify-between gap-1 overflow-hidden border-2 border-ink p-2.5 text-left transition-all duration-200 ease-out hover:-translate-y-1 hover:rotate-0 hover:shadow-none active:translate-y-0.5 sm:min-h-[10.5rem] ${tableShape(table.seats)} ${
                          ti % 2 ? "rotate-[0.5deg]" : "-rotate-[0.5deg]"
                        } ${tileColor} ${mine ? "" : "opacity-60"} ${
                          isSelected ? "outline outline-[3px] outline-offset-[3px] outline-ink" : ""
                        } ${openingId === table.id ? "pointer-events-none opacity-80" : ""}`}
                      >
                        {colorStyle && table.status !== "libre" ? (
                          <span
                            className={`-mx-2 -mt-2 mb-1 h-1.5 w-[calc(100%+1rem)] shrink-0 ${colorStyle.swatch}`}
                            aria-hidden
                          />
                        ) : null}
                        <span
                          role="checkbox"
                          aria-checked={checkedIds.includes(table.id)}
                          aria-label={`Seleccionar mesa ${table.code} para cobrar`}
                          title="Seleccionar esta mesa para cobrar junto a otras"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleChecked(table.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleChecked(table.id);
                            }
                          }}
                          className={`absolute right-1.5 top-1.5 z-10 grid size-5 place-items-center rounded border-2 border-ink text-[11px] font-bold ${
                            checkedIds.includes(table.id)
                              ? "bg-lime text-lime-foreground"
                              : "bg-card"
                          }`}
                        >
                          {checkedIds.includes(table.id) ? "✓" : ""}
                        </span>
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1 pr-6">
                          <div className="min-w-0">
                            <p className="truncate font-display text-sm font-bold leading-none sm:text-base">
                              {table.code}
                            </p>
                            {autoActiva(table.id) && (
                              <span
                                title="El cliente puede pedir solo desde esta mesa"
                                className="mt-0.5 inline-block max-w-full truncate rounded-full border-2 border-ink bg-lime px-1.5 py-px text-[9px] font-bold text-lime-foreground"
                              >
                                🛎️ {tagDe(table.id) || "AUTO"}
                              </span>
                            )}
                            <p className="mt-1 flex items-center gap-1.5 truncate text-[10px] font-bold">
                              <span className="size-1.5 shrink-0 rounded-full border border-current" />
                              <span className={table.status === "libre" ? "text-ink/55" : ""}>
                                {statusLabel[table.status]}
                              </span>
                            </p>
                          </div>
                          {!mine && <Lock className="size-3 shrink-0 opacity-70" />}
                        </div>

                        <div className="flex items-center justify-between gap-1 border-y border-current/15 py-1">
                          <GuestAvatars
                            tableId={table.id}
                            guests={table.guests}
                            seats={table.seats}
                            compact
                          />
                          {tLines.length > 0 && (
                            <span className="shrink-0 rounded-full bg-ink/10 px-1.5 py-0.5 text-[9px] font-bold">
                              {tLines.length} {tLines.length === 1 ? "ítem" : "ítems"}
                            </span>
                          )}
                        </div>

                        {/* Previsualización de lo que se está consumiendo */}
                        {tLines.length > 0 ? (
                          <ul className="pos-scroll my-0.5 max-h-24 min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5 text-[10px] leading-tight sm:max-h-32">
                            {tLines.map((l) => {
                              const st = lineState(l);
                              const dot = !l.sent
                                ? "bg-coral border border-ink"
                                : st === "entregado"
                                  ? "bg-ink/35"
                                  : st === "listo"
                                    ? "bg-lime border border-ink"
                                    : "bg-butter border border-ink";
                              return (
                                <li
                                  key={l.id}
                                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 ${
                                    st === "entregado" ? "opacity-60" : "font-semibold"
                                  }`}
                                  title={
                                    !l.sent
                                      ? "Nuevo · sin enviar a cocina"
                                      : st === "entregado"
                                        ? "Ya entregado a la mesa"
                                        : st === "listo"
                                          ? "Listo para llevar"
                                          : "En cocina"
                                  }
                                >
                                  <span className="flex min-w-0 items-center gap-1">
                                    {/* Foto muy pequeña del producto: el garzón
                                        reconoce de un vistazo qué pidió cada
                                        comensal sin abrir la mesa. */}
                                    {lineImage(l) ? (
                                      <img
                                        src={lineImage(l)!}
                                        alt=""
                                        aria-hidden
                                        loading="lazy"
                                        className="size-3.5 shrink-0 rounded-[3px] border border-ink/40 object-cover sm:size-4"
                                      />
                                    ) : (
                                      <span
                                        aria-hidden
                                        className="size-3.5 shrink-0 rounded-[3px] border border-dashed border-ink/25 sm:size-4"
                                      />
                                    )}
                                    {l.seat ? (
                                      <span className="shrink-0 rounded-[3px] border border-ink/30 px-0.5 text-[8px] font-bold leading-tight">
                                        C{l.seat}
                                      </span>
                                    ) : null}
                                    <span className="min-w-0 truncate">
                                      {l.qty}× {l.name}
                                    </span>
                                  </span>
                                  <span className={`size-1.5 shrink-0 rounded-full ${dot}`} />
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="my-0.5 flex-1 text-[10px] opacity-50">Sin consumo</p>
                        )}

                        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-1">
                          <div className="min-w-0">
                            {table.status !== "libre" && <TableTimer openedAt={table.openedAt} />}
                            <WaiterIdentity
                              id={table.waiterId}
                              name={waiterName(table.waiterId)}
                              compact
                            />
                          </div>
                          {tLines.length > 0 && (
                            <div className="flex shrink-0 flex-col items-end gap-0.5">
                              <div className="flex flex-wrap justify-end gap-0.5 text-[9px] font-bold">
                                {nuevas > 0 && (
                                  <span
                                    title="Nuevo · sin enviar"
                                    className="rounded border border-ink bg-coral px-1 text-coral-foreground"
                                  >
                                    {nuevas} nuevo
                                  </span>
                                )}
                                {enCocina > 0 && (
                                  <span
                                    title="En cocina"
                                    className="rounded border border-ink bg-butter px-1 text-ink"
                                  >
                                    {enCocina}
                                  </span>
                                )}
                                {entregadas > 0 && (
                                  <span
                                    title="Ya entregado"
                                    className="rounded border border-ink bg-ink px-1 text-canvas"
                                  >
                                    {entregadas} ✓
                                  </span>
                                )}
                              </div>
                              <span className="font-display text-[11px] font-bold">
                                {formatCLP(orderTotal(tOrder))}
                              </span>
                            </div>
                          )}
                        </div>
                        {openingId === table.id && (
                          <span className="absolute inset-0 z-10 grid place-items-center rounded-[inherit] bg-canvas/70 backdrop-blur-[1px]">
                            <span className="flex items-center gap-2 rounded-full border-2 border-ink bg-card px-3 py-1 font-display text-xs font-bold">
                              <span className="size-3 animate-spin rounded-full border-2 border-ink border-t-transparent" />
                              Abriendo mesa…
                            </span>
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}

          {tables.length === 0 && !loading && (
            <p className="rounded-xl border-2 border-dashed border-ink/40 p-6 text-center text-sm text-ink/50">
              {isAdmin
                ? "Aún no hay mesas. Crea un sector y sus mesas se generan solas."
                : "Aún no hay mesas configuradas. Pídele al administrador que cree los sectores."}
            </p>
          )}

          {/* Alta de sectores y mesas · al final para no distraer del servicio */}
          {isAdmin && (
            <div className="pop mt-4 grid gap-1.5 rounded-xl border-2 border-ink bg-card p-2.5 md:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSection.trim()) return;
                  void run(
                    () =>
                      createSectionWithTables({
                        name: newSection.trim(),
                        tables: sectionTables,
                        seats: sectionSeats,
                      }),
                    sectionTables > 0
                      ? `Sector creado con ${sectionTables} mesa(s)`
                      : "Sector creado",
                  ).then(() => setNewSection(""));
                }}
                className="space-y-1"
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                  Nuevo sector · sus mesas se crean solas
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <input
                    value={newSection}
                    onChange={(e) => setNewSection(e.target.value)}
                    placeholder="Terraza"
                    className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
                  />
                  <label className="flex items-center gap-1 text-[10px] font-semibold text-ink/50">
                    Mesas
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={sectionTables}
                      onChange={(e) => setSectionTables(Number(e.target.value) || 0)}
                      className="w-12 rounded-lg border-2 border-ink bg-canvas px-1.5 py-1 text-xs text-ink"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-[10px] font-semibold text-ink/50">
                    Sillas
                    <input
                      type="number"
                      min={1}
                      value={sectionSeats}
                      onChange={(e) => setSectionSeats(Number(e.target.value) || 1)}
                      className="w-12 rounded-lg border-2 border-ink bg-canvas px-1.5 py-1 text-xs text-ink"
                    />
                  </label>
                  <BusyButton
                    type="submit"
                    busyLabel="Creando…"
                    className="pop rounded-lg border-2 border-ink bg-lime px-3 py-1 text-xs font-semibold text-lime-foreground"
                  >
                    Crear
                  </BusyButton>
                </div>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!tableCode.trim()) return;
                  void run(
                    () =>
                      createTable({
                        code: tableCode.trim(),
                        sectionId: tableSection,
                        seats: tableSeats,
                      }),
                    "Mesa creada",
                  ).then(() => setTableCode(""));
                }}
                className="space-y-1"
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                  Mesa suelta
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <input
                    value={tableCode}
                    onChange={(e) => setTableCode(e.target.value)}
                    placeholder="A5"
                    className="w-16 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
                  />
                  <select
                    value={tableSection}
                    onChange={(e) => setTableSection(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
                  >
                    <option value="">Sin sector</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={tableSeats}
                    onChange={(e) => setTableSeats(Number(e.target.value) || 1)}
                    className="w-16 rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
                  />
                  <BusyButton
                    type="submit"
                    busyLabel="Creando…"
                    className="pop rounded-lg border-2 border-ink bg-lime px-3 py-1 text-xs font-semibold text-lime-foreground"
                  >
                    Crear
                  </BusyButton>
                </div>
              </form>
            </div>
          )}
        </section>

        <aside className="w-full shrink-0 overflow-auto border-t-2 border-ink bg-card lg:w-[360px] lg:border-l-2 lg:border-t-0">
          {/* El dinero manda: cabecera pegada arriba, siempre a la vista. */}
          <div className="sticky top-0 z-20 border-b-2 border-ink bg-card px-4 py-3">
            <div className="pop flex items-center justify-between rounded-lg border-2 border-ink bg-ink p-2 text-canvas">
              <span className="text-xs font-semibold">Total</span>
              <span className="font-display text-lg font-bold">{formatCLP(billingTotal)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display text-xs font-semibold">
                  {checkedTables.length > 1
                    ? `${checkedTables.length} mesas seleccionadas`
                    : `Mesa ${selected?.code ?? "—"}`}
                </p>
                <p className="truncate text-[10px] text-ink/50">
                  {checkedTables.length > 0
                    ? checkedTables.map((table) => table.code).join(" · ")
                    : selected
                      ? `${statusLabel[selected.status]} · ${selected.seats} personas`
                      : "Sin selección"}
                </p>
              </div>
              <span className="shrink-0 rounded-md border-2 border-ink bg-butter/40 px-1.5 py-0.5 text-[10px] font-semibold">
                {checkedTables.length > 1 ? "Cobro agrupado" : `Ticket ${order?.ticket ?? "—"}`}
              </span>
            </div>
            {checkedTables.length > 0 && (
              <div
                className="mt-2 flex flex-wrap gap-1"
                aria-label="Mesas seleccionadas para cobrar"
              >
                {checkedTables.map((table) => (
                  <span
                    key={table.id}
                    className="rounded-md border border-ink bg-lime/35 px-1.5 py-0.5 text-[9px] font-bold"
                  >
                    {table.code} ·{" "}
                    {formatCLP(orderTotal(orders.find((o) => o.tableId === table.id)))}
                  </span>
                ))}
              </div>
            )}
          </div>

          {selected && (
            <div className="surface-grad border-b-2 border-ink px-4 py-3">
              <div className="mb-3 flex items-center gap-3">
                <BlobAvatar
                  seed={`mesa:${selected.id}`}
                  label={`Mesa ${selected.code}`}
                  size="lg"
                  className="rounded-[40%]"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-bold">Mesa {selected.code}</p>
                  <p className="text-[10px] font-semibold text-ink/55">
                    {selected.status === "libre" ? "Lista para recibir" : "Servicio en curso"}
                  </p>
                </div>
                <span className="rounded-full border-2 border-ink bg-card px-2 py-1 text-[10px] font-bold">
                  {statusLabel[selected.status]}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <GuestAvatars
                  tableId={selected.id}
                  guests={selected.guests}
                  seats={selected.seats}
                />
                <WaiterIdentity id={selected.waiterId} name={waiterName(selected.waiterId)} />
              </div>
            </div>
          )}

          {selected && (
            <div className="border-b-2 border-ink px-4 py-2">
              <div className="mb-2 flex items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                  Comensales
                </span>
                <BusyButton
                  busyLabel="…"
                  disabled={!canOperate}
                  onClick={() => setGuests(selected.id, Math.max(1, (selected.guests || 1) - 1))}
                  className="size-6 rounded-md border-2 border-ink bg-card text-xs font-bold disabled:opacity-40"
                >
                  −
                </BusyButton>
                <span className="w-5 text-center font-display text-xs font-bold">
                  {selected.guests || 0}
                </span>
                <BusyButton
                  busyLabel="…"
                  disabled={!canOperate}
                  onClick={() => setGuests(selected.id, (selected.guests || 0) + 1)}
                  className="size-6 rounded-md border-2 border-ink bg-card text-xs font-bold disabled:opacity-40"
                >
                  +
                </BusyButton>
                <span className="text-[10px] text-ink/40">de {selected.seats} sillas</span>
              </div>
              <div className="mb-3 grid grid-cols-4 gap-1.5" aria-label="Comensales por silla">
                {Array.from({ length: Math.min(selected.seats, 8) }, (_, index) => {
                  const seat = index + 1;
                  const active = seat <= selected.guests;
                  return (
                    <div
                      key={`${selected.id}-seat-${seat}`}
                      className={`flex items-center gap-1 rounded-lg border-2 border-ink px-1.5 py-1 ${active ? "bg-lime/25" : "bg-card opacity-45"}`}
                      title={`${active ? "Comensal" : "Silla libre"} ${seat}`}
                    >
                      <BlobAvatar
                        seed={`${selected.id}:comensal:${seat}`}
                        label={`Comensal ${seat}`}
                        size="xs"
                        className={active ? "" : "grayscale"}
                      />
                      <span className="text-[9px] font-bold">C{seat}</span>
                    </div>
                  );
                })}
              </div>
              <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                Garzón a cargo
              </label>
              <select
                value={selected.waiterId ?? ""}
                disabled={session?.role !== "admin"}
                onChange={(e) =>
                  void run(() => assignTable(selected.id, e.target.value || null), "Mesa asignada")
                }
                className="mt-1 w-full rounded-lg border-2 border-ink bg-canvas px-2 py-1 text-xs"
              >
                <option value="">Sin asignar</option>
                {garzones.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              {garzones.length === 0 && (
                <p className="mt-1.5 text-[10px] font-semibold text-ink/50">
                  Sin garzones activos: créalos en el panel admin.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2 px-4 py-3">
            {checkedTables.length > 0 ? (
              checkedTables.map((table) => {
                const tableOrder = orders.find((item) => item.tableId === table.id);
                return (
                  <div key={table.id} className="rounded-lg border-2 border-ink bg-canvas p-2">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold">Mesa {table.code}</p>
                      <p className="font-display text-xs font-semibold">
                        {formatCLP(orderTotal(tableOrder))}
                      </p>
                    </div>
                    {tableOrder?.lines.length ? (
                      <p className="truncate text-[10px] text-ink/60">
                        {tableOrder.lines.map((line) => `${line.qty}× ${line.name}`).join(" · ")}
                      </p>
                    ) : (
                      <p className="text-[10px] text-ink/50">Sin consumo</p>
                    )}
                  </div>
                );
              })
            ) : order && order.lines.length > 0 ? (
              order.lines.map((line) => (
                <div
                  key={line.id}
                  className="flex items-start justify-between gap-2 rounded-lg border-2 border-ink bg-canvas p-2"
                >
                  <div>
                    <p className="text-xs font-semibold">{line.name}</p>
                    <p className="text-[10px] text-ink/60">
                      {line.qty} ud
                      {line.modifiers.length > 0
                        ? ` · ${line.modifiers.map((m) => `+${m.name}`).join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <p className="font-display text-xs font-semibold">
                    {formatCLP(
                      (line.unitPrice + line.modifiers.reduce((s, m) => s + m.price, 0)) * line.qty,
                    )}
                  </p>
                </div>
              ))
            ) : (
              <p className="rounded-lg border-2 border-dashed border-ink/40 p-3 text-center text-xs text-ink/50">
                Selecciona una mesa para revisar su cuenta.
              </p>
            )}
          </div>

          <div className="px-4 pb-4">
            {!canOperate && selected && (
              <p className="mt-3 rounded-xl border-2 border-ink bg-coral/25 px-3 py-2 text-xs font-semibold">
                {tableBlockedMessage(waiterName(selected.waiterId))}
              </p>
            )}

            {!cashOpen && (
              <p className="mt-3 rounded-xl border-2 border-ink bg-butter px-3 py-2 text-xs font-semibold">
                {CASH_CLOSED_MSG}
              </p>
            )}

            <div className="mt-3 space-y-2">
              <BusyButton
                busyLabel="Preparando cuenta…"
                disabled={
                  billingTotal === 0 ||
                  (!selected && checkedTables.length === 0) ||
                  (checkedTables.length === 0 && !canOperate)
                }
                onClick={async () => {
                  const tablesToPrepare =
                    checkedTables.length > 0 ? checkedTables : selected ? [selected] : [];
                  const firstTable = tablesToPrepare[0];
                  if (!firstTable) return;
                  const blocked = tablesToPrepare.find((table) => !canOperateTable(session, table));
                  if (blocked) {
                    toast.error(tableBlockedMessage(waiterName(blocked.waiterId)));
                    return;
                  }
                  for (const table of tablesToPrepare) await markToPay(table.id);
                  await navigate({ to: "/caja", search: { mesa: firstTable.id } });
                }}
                className="pop w-full rounded-xl border-2 border-ink bg-coral py-3 text-sm font-semibold text-coral-foreground disabled:opacity-40"
              >
                {checkedTables.length > 1
                  ? `Preparar ${checkedTables.length} cuentas`
                  : "Cobrar cuenta"}
              </BusyButton>
              {/* Mesa huérfana: quedó abierta y ya no se puede cobrar (por
                  ejemplo, la caja se cerró antes). Sólo admin, con motivo. */}
              {isAdmin && selected && selected.status !== "libre" && (
                <div className="space-y-2 rounded-xl border-2 border-dashed border-ink/40 p-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/60">
                    Cerrar mesa sin cobro
                  </p>
                  {!freeing ? (
                    <button
                      onClick={() => setFreeing(true)}
                      className="w-full rounded-xl border-2 border-ink bg-butter py-2.5 text-xs font-semibold"
                    >
                      Liberar mesa huérfana
                    </button>
                  ) : (
                    <>
                      <p className="text-[11px] text-ink/60">
                        Anula el pedido abierto, saca sus comandas del riel y deja la mesa libre. No
                        genera boleta ni movimiento de caja; queda en la bitácora.
                      </p>
                      <input
                        value={freeReason}
                        onChange={(e) => setFreeReason(e.target.value)}
                        placeholder="Motivo (ej: error de apertura, caja ya cerrada)"
                        className="w-full rounded-lg border-2 border-ink bg-canvas px-3 py-2 text-xs"
                      />
                      <div className="flex gap-2">
                        <BusyButton
                          busyLabel="Liberando…"
                          disabled={freeReason.trim().length < 3}
                          onClick={async () => {
                            const id = selected.id;
                            const motivo = freeReason.trim();
                            await run(() => freeTable(id, motivo), "Mesa liberada sin cobro");
                            setFreeing(false);
                            setFreeReason("");
                          }}
                          className="pop flex-1 rounded-xl border-2 border-ink bg-coral py-2.5 text-xs font-semibold text-coral-foreground disabled:opacity-40"
                        >
                          Confirmar
                        </BusyButton>
                        <button
                          onClick={() => {
                            setFreeing(false);
                            setFreeReason("");
                          }}
                          className="rounded-xl border-2 border-ink bg-card px-3 py-2.5 text-xs font-semibold"
                        >
                          Cancelar
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
              <BusyButton
                busyLabel="Eliminando…"
                disabled={!selected || selected.status !== "libre"}
                onClick={() => {
                  if (!selected) return;
                  return run(() => deleteTable(selected.id), "Mesa eliminada");
                }}
                className="w-full rounded-xl border-2 border-ink bg-card py-2.5 text-xs font-semibold disabled:opacity-40"
              >
                Eliminar mesa
              </BusyButton>
            </div>
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
