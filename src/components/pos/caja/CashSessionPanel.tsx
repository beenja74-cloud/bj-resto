import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { Field, inputCls } from "@/components/pos/Field";
import { BusyButton } from "@/components/pos/Loaders";
import type { CashSessionState } from "@/hooks/use-cash-session";
import { METHOD_LABEL, PAY_METHODS } from "@/lib/billing";
import { MOVEMENT_LABEL, type MovementKind } from "@/lib/cash";
import { clockLabel, formatCLP } from "@/lib/pos-data";
import { useCash } from "@/store/cash-store";
import { useFinance } from "@/store/finance-store";

interface Props {
  cashSession: CashSessionState;
  actor: { id: string; name: string; kind: "admin" | "staff" } | null;
  /** El panel queda montado pero oculto para conservar el formulario. */
  visible: boolean;
}

/** Estado de la caja: arqueo del turno, movimientos y apertura con fondo. */
export function CashSessionPanel({ cashSession, actor, visible }: Props) {
  const { openSession, summary, movements } = cashSession;
  const cash = useCash();

  const [movKind, setMovKind] = useState<MovementKind>("retiro");
  const [movAmount, setMovAmount] = useState(0);
  const [movReason, setMovReason] = useState("");
  const [openingAmount, setOpeningAmount] = useState(0);

  // Fondo inicial sugerido: se configura en Finanzas y se precarga al abrir caja.
  const fin = useFinance();
  useEffect(() => {
    if (!fin.loaded && !fin.loading) void fin.load();
  }, [fin]);
  useEffect(() => {
    if (!openSession && openingAmount === 0 && fin.settings.defaultFloat > 0) {
      setOpeningAmount(fin.settings.defaultFloat);
    }
  }, [fin.settings.defaultFloat, openSession, openingAmount]);

  return (
    <div
      className={`${visible ? "" : "hidden "}pop-lg mb-6 rounded-2xl border-2 border-ink bg-card p-4`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/40">
            Estado de la caja
          </p>
          <p className="font-display text-lg font-bold">
            {openSession
              ? `Abierta desde ${clockLabel(openSession.openedAt)} · ${openSession.openedByName ?? "—"}`
              : "Caja cerrada"}
          </p>
        </div>
        <Link
          to="/cortes"
          className="rounded-lg border-2 border-ink bg-butter px-3 py-1.5 text-xs font-semibold"
        >
          Cortes y cuadres
        </Link>
      </div>

      {openSession && summary ? (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { l: "Fondo inicial (vueltos)", v: openSession.openingAmount },
              { l: "Ventas del turno", v: summary.ventas },
              { l: "Propinas", v: summary.propinas },
              { l: "Efectivo esperado", v: summary.efectivoEsperado },
            ].map((c) => (
              <div key={c.l} className="rounded-xl border-2 border-ink bg-canvas p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
                  {c.l}
                </p>
                <p className="font-display text-base font-bold">{formatCLP(c.v)}</p>
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {PAY_METHODS.map((m) => (
              <div key={m} className="rounded-xl border-2 border-ink/30 bg-canvas/60 p-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink/45">
                  {METHOD_LABEL[m]}
                </p>
                <p className="font-display text-sm font-bold">{formatCLP(summary.porMetodo[m])}</p>
              </div>
            ))}
          </div>

          {/* Movimiento rápido de caja: ingresos, retiros y gastos */}
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <Field label="Movimiento">
              <select
                value={movKind}
                onChange={(e) => setMovKind(e.target.value as MovementKind)}
                className={inputCls}
              >
                {(["ingreso", "retiro", "gasto"] as MovementKind[]).map((k) => (
                  <option key={k} value={k}>
                    {MOVEMENT_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Monto">
              <input
                type="number"
                min={0}
                value={movAmount || ""}
                onChange={(e) => setMovAmount(Number(e.target.value))}
                className={`${inputCls} w-28`}
              />
            </Field>
            <Field label="Motivo">
              <input
                value={movReason}
                onChange={(e) => setMovReason(e.target.value)}
                placeholder="Compra de hielo…"
                className={`${inputCls} w-48`}
              />
            </Field>
            <BusyButton
              busyLabel="Registrando…"
              onClick={async () => {
                if (movAmount <= 0) {
                  toast.error("Indica el monto del movimiento");
                  return;
                }
                try {
                  await cash.addMovement(actor, {
                    kind: movKind,
                    amount: movAmount,
                    reason: movReason,
                  });
                  toast.success(`${MOVEMENT_LABEL[movKind]} registrado`);
                  setMovAmount(0);
                  setMovReason("");
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "No se pudo registrar");
                }
              }}
              className="pop rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
            >
              Registrar
            </BusyButton>
          </div>

          {movements.length > 0 && (
            <ul className="mt-3 space-y-1 text-[11px] text-ink/70">
              {movements.map((m) => (
                <li key={m.id} className="flex justify-between gap-2 border-b border-ink/10 py-1">
                  <span>
                    {MOVEMENT_LABEL[m.kind]} · {m.reason ?? "sin motivo"} · {m.staffName ?? "—"}
                  </span>
                  <span className="font-semibold">
                    {m.kind === "ingreso" ? "+" : "−"}
                    {formatCLP(m.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <p className="w-full text-sm text-ink/60">
            No hay caja abierta: los cobros quedarían fuera del corte. Ábrela con el fondo inicial
            del cajón.
          </p>
          <Field label="Fondo inicial (para vueltos)">
            <input
              type="number"
              min={0}
              value={openingAmount || ""}
              onChange={(e) => setOpeningAmount(Number(e.target.value))}
              className={`${inputCls} w-32`}
            />
          </Field>
          <BusyButton
            busyLabel="Abriendo…"
            onClick={async () => {
              try {
                await cash.openSession(actor, openingAmount);
                toast.success("Caja abierta");
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "No se pudo abrir la caja");
              }
            }}
            className="pop rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold text-lime-foreground"
          >
            Abrir caja
          </BusyButton>
        </div>
      )}
    </div>
  );
}
