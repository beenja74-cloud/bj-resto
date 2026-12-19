import { createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/pos/AppShell";
import { CloseConfirmModal } from "@/components/pos/cortes/CloseConfirmModal";
import { HandoverForm } from "@/components/pos/cortes/HandoverForm";
import { MovementForm } from "@/components/pos/cortes/MovementForm";
import { PaymentsTable } from "@/components/pos/cortes/PaymentsTable";
import { SessionSelector } from "@/components/pos/cortes/SessionSelector";
import { SessionKpis, SessionSummary } from "@/components/pos/cortes/SessionSummary";
import { ShiftReports } from "@/components/pos/cortes/ShiftReports";
import { useCashClose } from "@/hooks/pos/use-cash-close";
import { useCashHandover } from "@/hooks/pos/use-cash-handover";
import { useCashMovement } from "@/hooks/pos/use-cash-movement";
import { useCashSessions } from "@/hooks/pos/use-cash-sessions";
import { timeLabel } from "@/lib/cash";
import { formatCLP } from "@/lib/pos-data";

export const Route = createFileRoute("/cortes")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Cortes y cuadres de caja · BJresto" },
      {
        name: "description",
        content:
          "Apertura y cierre de caja, cuadre por método de pago, movimientos, cambios de turno y exportación a CSV y PDF.",
      },
      { property: "og:title", content: "Cortes y cuadres de caja · BJresto" },
      {
        property: "og:description",
        content: "Cuadra la caja del turno, registra retiros y traspasa el turno con respaldo.",
      },
    ],
  }),
  component: CortesPage,
});

function CortesPage() {
  const data = useCashSessions();
  const close = useCashClose({
    actor: data.actor,
    active: data.active,
    summary: data.summary,
    porRevisar: data.porRevisar,
    openTables: data.openTables,
  });
  const movement = useCashMovement(data.actor);
  const handover = useCashHandover(data.actor, data.staff);

  return (
    <AppShell view="cortes" title="Cortes y cuadres de caja">
      <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-6">
        {data.error && (
          <p className="mb-4 rounded-2xl border-2 border-ink bg-coral/25 p-4 text-sm font-semibold">
            {data.error}
          </p>
        )}

        {data.huerfanos.length > 0 && (
          <div className="mb-4 rounded-2xl border-2 border-ink bg-butter/60 p-4 text-sm">
            <p className="font-semibold">
              {data.huerfanos.length} cobro(s) fuera de turno ·{" "}
              {formatCLP(data.huerfanos.reduce((s, p) => s + p.amount, 0))}
            </p>
            <p className="mt-1 text-ink/70">
              Se registraron con la caja cerrada, por eso no entran en el cuadro de este turno. Abre
              la caja antes de cobrar para que queden incluidos.
            </p>
            <ul className="mt-2 space-y-0.5 text-[12px]">
              {data.huerfanos.slice(0, 6).map((p) => (
                <li key={p.id}>
                  {timeLabel(p.createdAt)} · {p.ticket} · {p.tableCode} · {p.method} ·{" "}
                  {formatCLP(p.amount)}
                </li>
              ))}
            </ul>
          </div>
        )}

        <SessionSelector data={data} close={close} />
        <SessionKpis summary={data.summary} />

        <div className="grid gap-4 lg:grid-cols-3">
          <SessionSummary data={data} close={close} />
          <div className="space-y-4">
            <MovementForm form={movement} movements={data.sessionMovements} />
            <HandoverForm form={handover} staff={data.staff} handovers={data.sessionHandovers} />
          </div>
        </div>

        <PaymentsTable payments={data.sessionPayments} loading={data.loading} />
        <ShiftReports data={data} />
      </div>

      <CloseConfirmModal
        close={close}
        esperado={data.summary.esperado}
        porRevisar={data.porRevisar}
      />
    </AppShell>
  );
}
