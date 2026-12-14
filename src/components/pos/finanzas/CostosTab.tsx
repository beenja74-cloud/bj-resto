import { useState } from "react";
import { toast } from "sonner";
import { BusyButton } from "@/components/pos/Loaders";
import { formatCLP } from "@/lib/pos-data";
import { useCash } from "@/store/cash-store";
import { useAuth } from "@/lib/auth-context";
import { MOVEMENT_LABEL, dateTimeLabel, type MovementKind } from "@/lib/cash";
import { EXPENSE_CATEGORIES, pct } from "@/lib/finance";
import { card, input } from "./styles";
import type { FinanceReport } from "@/hooks/pos/use-finance-report";

export function CostosTab({ r }: { r: FinanceReport }) {
  const { session } = useAuth();
  const { gastos, movs } = r;
  const [gKind, setGKind] = useState<MovementKind>("gasto");
  const [gAmount, setGAmount] = useState("");
  const [gCategory, setGCategory] = useState(EXPENSE_CATEGORIES[0]!);
  const [gSupplier, setGSupplier] = useState("");
  const [gDoc, setGDoc] = useState("");
  const [gReason, setGReason] = useState("");

  async function registrarGasto() {
    if (!Number(gAmount)) {
      toast.error("Indica el monto");
      return;
    }
    try {
      await useCash
        .getState()
        .addMovement(session ? { id: session.id, name: session.name, kind: session.kind } : null, {
          kind: gKind,
          amount: Number(gAmount),
          reason: gReason,
          category: gCategory,
          supplier: gSupplier,
          document: gDoc,
        });
      setGAmount("");
      setGReason("");
      setGSupplier("");
      setGDoc("");
      toast.success("Movimiento registrado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo registrar");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className={card}>
        <p className="mb-2 text-sm font-semibold">Registrar gasto o retiro</p>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={gKind}
            onChange={(e) => setGKind(e.target.value as MovementKind)}
            className={input}
          >
            {(["gasto", "retiro", "ingreso"] as MovementKind[]).map((k) => (
              <option key={k} value={k}>
                {MOVEMENT_LABEL[k]}
              </option>
            ))}
          </select>
          <input
            className={input}
            inputMode="numeric"
            placeholder="Monto"
            value={gAmount}
            onChange={(e) => setGAmount(e.target.value)}
          />
          <select
            value={gCategory}
            onChange={(e) => setGCategory(e.target.value)}
            className={input}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            className={input}
            placeholder="Proveedor"
            value={gSupplier}
            onChange={(e) => setGSupplier(e.target.value)}
          />
          <input
            className={input}
            placeholder="N° documento"
            value={gDoc}
            onChange={(e) => setGDoc(e.target.value)}
          />
          <input
            className={input}
            placeholder="Detalle"
            value={gReason}
            onChange={(e) => setGReason(e.target.value)}
          />
        </div>
        <BusyButton
          busyLabel="Guardando…"
          onClick={registrarGasto}
          className="mt-3 w-full rounded-xl border-2 border-ink bg-lime px-4 py-2 text-sm font-semibold"
        >
          Registrar movimiento
        </BusyButton>
        <p className="mt-2 text-[11px] text-ink/50">
          Requiere una caja abierta. Los gastos se descuentan de la utilidad del periodo.
        </p>
      </div>

      <div className={card}>
        <p className="mb-2 text-sm font-semibold">Gastos por categoría</p>
        <ul className="space-y-1 text-sm">
          {gastos.map((g) => (
            <li
              key={g.category}
              className="flex items-center justify-between border-b border-ink/10 py-1"
            >
              <span>{g.category}</span>
              <span className="flex items-center gap-2">
                <span className="text-[11px] text-ink/50">{pct(g.pct)}</span>
                <b>{formatCLP(g.total)}</b>
              </span>
            </li>
          ))}
          {gastos.length === 0 && <li className="text-ink/50">Sin gastos registrados</li>}
        </ul>
      </div>

      <div className={`${card} lg:col-span-2`}>
        <p className="mb-2 text-sm font-semibold">Movimientos del periodo</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase text-ink/50">
              <tr>
                <th className="py-1">Fecha</th>
                <th>Tipo</th>
                <th>Categoría</th>
                <th>Proveedor</th>
                <th>Detalle</th>
                <th>Responsable</th>
                <th className="text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              {movs.map((m) => (
                <tr key={m.id} className="border-t border-ink/10">
                  <td className="py-1.5">{dateTimeLabel(m.createdAt)}</td>
                  <td>{MOVEMENT_LABEL[m.kind]}</td>
                  <td>{m.category ?? "—"}</td>
                  <td>{m.supplier ?? "—"}</td>
                  <td>{m.reason ?? "—"}</td>
                  <td>{m.staffName ?? "—"}</td>
                  <td className="text-right font-semibold">{formatCLP(m.amount)}</td>
                </tr>
              ))}
              {movs.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-3 text-center text-ink/50">
                    Sin movimientos
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
