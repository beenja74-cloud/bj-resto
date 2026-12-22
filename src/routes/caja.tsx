import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AppShell } from "@/components/pos/AppShell";
import { AutoservicioPorCobrar } from "@/components/pos/AutoservicioPorCobrar";
import { SolicitudesAutoservicio } from "@/components/pos/SolicitudesAutoservicio";
import { CashSessionPanel } from "@/components/pos/caja/CashSessionPanel";
import { CheckoutPanel } from "@/components/pos/caja/CheckoutPanel";
import { PaidReceiptModal } from "@/components/pos/caja/PaidReceiptModal";
import { PaymentHistory } from "@/components/pos/caja/PaymentHistory";
import { PremiosPanel } from "@/components/pos/PremiosPanel";
import { useCashSession } from "@/hooks/use-cash-session";
import { useCheckout } from "@/hooks/use-checkout";
import { cajaMode } from "@/lib/access";
import { useAuth } from "@/lib/auth-context";
import { clockLabel, formatCLP, orderTotal } from "@/lib/pos-data";
import { useCaja } from "@/modules/caja/store";

export const Route = createFileRoute("/caja")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    mesa: typeof search["mesa"] === "string" ? (search["mesa"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Caja y pagos · BJresto" },
      {
        name: "description",
        content:
          "Cobro detallado: consumo, descuentos, propina, pago mixto, vuelto e impresión de boleta.",
      },
      { property: "og:title", content: "Caja y pagos · BJresto" },
      {
        property: "og:description",
        content: "Cierra mesas con pago mixto, vuelto, arqueo del turno y boleta imprimible.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CajaPage,
});

function CajaPage() {
  const { mesa } = Route.useSearch();
  const { tables, orders, payments, staff } = useCaja();
  const { session } = useAuth();
  const mode = cajaMode(session);
  // Los garzones sólo cobran sus propias mesas, aunque tengan caja completa.
  const mine = mode === "own" || session?.role === "garzon";
  const staffId = session?.id ?? "";
  const actor = session ? { id: session.id, name: session.name, kind: session.kind } : null;

  const cashSession = useCashSession();
  const { openSession, summary } = cashSession;

  // Cobrar es flexible: cualquiera con caja puede cerrar la mesa de otro
  // garzón (pasa a diario en un turno). Las ajenas se marcan y el cobro queda
  // con historial de quién atendió y a quién va la propina.
  const cobrables = tables.filter((t) => t.status !== "libre");
  const ownerOf = (tableId: string, fallback: string | null) =>
    orders.find((x) => x.tableId === tableId)?.waiterId ?? fallback;
  const visiblePayments = mine
    ? payments.filter((p) => p.cashierId === staffId || p.waiterId === staffId)
    : payments;

  const [selectedId, setSelectedId] = useState(mesa ?? cobrables[0]?.id ?? "");
  // La lista de pagos del turno vive en su propia pestaña: así cobrar no
  // obliga a hacer scroll por todo el historial.
  const [leftTab, setLeftTab] = useState<"cobrar" | "historial" | "premios">("cobrar");
  const [panelOpen, setPanelOpen] = useState(Boolean(mesa));

  const checkout = useCheckout(selectedId, cashSession);
  const { table, order, totals } = checkout;

  return (
    <AppShell view="caja" title={mine ? "Cobrar mis mesas" : "Caja y pagos"}>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section className="min-w-0 flex-1 overflow-auto p-3 sm:p-6">
          {/* Pestañas: cobrar (mesas) e historial del turno (caja + pagos) */}
          <div className="mb-4 flex gap-2">
            {(
              [
                { key: "cobrar", label: mine ? "Mis cuentas" : "Por cobrar" },
                { key: "historial", label: mine ? "Mis cobros" : "Historial del turno" },
                { key: "premios", label: "Premios" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                onClick={() => setLeftTab(t.key)}
                className={`flex-1 rounded-xl border-2 border-ink px-3 py-2 text-xs font-semibold sm:flex-none sm:text-sm ${
                  leftTab === t.key ? "bg-ink text-canvas" : "bg-card"
                }`}
              >
                {t.label}
                {t.key === "historial" && visiblePayments.length > 0 ? (
                  <span className="ml-1.5 opacity-70">({visiblePayments.length})</span>
                ) : null}
              </button>
            ))}
          </div>

          {leftTab === "cobrar" && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-card px-4 py-3">
              <p className="text-sm font-semibold">
                {openSession ? (
                  <>
                    Caja abierta{" "}
                    <span className="text-ink/60">· desde {clockLabel(openSession.openedAt)}</span>
                  </>
                ) : (
                  <span className="text-coral">Caja cerrada · ábrela aquí</span>
                )}
              </p>
              {openSession && summary && !mine ? (
                <p className="font-display text-sm font-bold">
                  Ventas del turno {formatCLP(summary.ventas)}
                </p>
              ) : null}
            </div>
          )}

          {/* --------------------------------------------- estado de caja */}
          <CashSessionPanel
            cashSession={cashSession}
            actor={actor}
            visible={leftTab !== "premios" && !mine}
          />

          {leftTab === "cobrar" && (
            <>
              {/* Autoservicio: aviso de mesas por cobrar y pedidos por confirmar */}
              <AutoservicioPorCobrar titulo="Mesas de autoservicio por cobrar" />
              <div className="mb-4">
                <SolicitudesAutoservicio rol="cajero" quien={session?.name ?? "caja"} />
              </div>

              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
                Cuentas abiertas
              </p>
              {cobrables.length === 0 && (
                <p className="mb-6 rounded-2xl border-2 border-ink bg-card p-4 text-sm text-ink/60">
                  No hay mesas por cobrar en este momento.
                </p>
              )}
              <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {cobrables.map((t) => {
                  const o = orders.find((x) => x.tableId === t.id);
                  const owner = ownerOf(t.id, t.waiterId);
                  const ajena = Boolean(owner) && owner !== staffId;
                  const ownerName =
                    staff.find((s) => s.id === owner)?.name ?? o?.waiterName ?? null;
                  return (
                    <button
                      key={t.id}
                      onClick={() => {
                        setSelectedId(t.id);
                        if (window.innerWidth < 1024) setPanelOpen(true);
                      }}
                      className={`pop rounded-2xl border-2 border-ink p-4 text-left ${
                        t.status === "por_pagar" ? "bg-butter" : "bg-card"
                      } ${t.id === selectedId ? "outline outline-[3px] outline-offset-[3px] outline-ink" : ""}`}
                    >
                      <p className="font-display text-lg font-bold">{t.code}</p>
                      <p className="text-[11px] text-ink/60">{o?.ticket ?? "—"}</p>
                      {ajena && (
                        <p className="mt-1 inline-block rounded-md border-2 border-ink bg-canvas px-1.5 py-0.5 text-[10px] font-semibold">
                          Mesa de {ownerName ?? "otro garzón"}
                        </p>
                      )}
                      <p className="mt-3 font-display text-base font-bold">
                        {formatCLP(orderTotal(o))}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {leftTab === "historial" && <PaymentHistory mine={mine} sessionName={session?.name} />}
          {leftTab === "premios" && <PremiosPanel />}
          {/* Espacio para la barra de cobro fija en móvil */}
          <div className="h-24 lg:hidden" />
        </section>

        {/* Barra fija móvil: abre el panel de cobro como hoja, sin scroll infinito */}
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t-2 border-ink bg-card px-3 py-2.5 lg:hidden">
          <div className="min-w-0">
            <p className="truncate text-[11px] text-ink/50">
              {table ? `Mesa ${table.code} · ${order?.ticket ?? "—"}` : "Sin mesa seleccionada"}
            </p>
            <p className="font-display text-lg font-bold leading-tight">
              {formatCLP(totals.total)}
            </p>
          </div>
          <button
            onClick={() => setPanelOpen(true)}
            disabled={!table}
            className="pop ml-auto shrink-0 rounded-xl border-2 border-ink bg-coral px-4 py-2.5 text-sm font-semibold text-coral-foreground disabled:opacity-40"
          >
            Abrir cobro
          </button>
        </div>

        {/* ------------------------------------------------ panel de cobro */}
        <CheckoutPanel
          checkout={checkout}
          openSession={openSession}
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
        />
      </div>

      {/* Boleta lista para imprimir después de cobrar */}
      <PaidReceiptModal
        payment={checkout.lastPayment}
        onClose={() => checkout.setLastPayment(null)}
      />
    </AppShell>
  );
}
