import { formatCLP } from "@/lib/pos-data";
import { CLP_DENOMINATIONS, denominationTotal, type DenominationCount } from "@/lib/cash";

/**
 * Arqueo físico del cajón: se cuenta por billete y moneda, y el total se
 * calcula solo. Evita el error clásico de teclear un monto "a ojo".
 */
export function CashCount({
  counts,
  onChange,
  expected,
  disabled,
}: {
  counts: DenominationCount;
  onChange: (next: DenominationCount) => void;
  expected: number;
  disabled?: boolean;
}) {
  const total = denominationTotal(counts);
  const diff = Math.round(total - expected);

  function set(value: number, qty: string) {
    const n = Math.max(0, Number(qty.replace(/\D/g, "") || 0));
    onChange({ ...counts, [value]: n });
  }

  return (
    <div className="rounded-xl border-2 border-ink bg-canvas p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
          Arqueo del cajón
        </h3>
        <button
          type="button"
          onClick={() => onChange({})}
          disabled={disabled}
          className="rounded-lg border-2 border-ink px-2 py-0.5 text-[11px] font-semibold disabled:opacity-40"
        >
          Limpiar
        </button>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {CLP_DENOMINATIONS.map((d) => {
          const qty = counts[d] ?? 0;
          return (
            <label key={d} className="flex items-center gap-2">
              <span className="w-20 shrink-0 text-sm font-semibold">{formatCLP(d)}</span>
              <input
                value={qty ? String(qty) : ""}
                onChange={(e) => set(d, e.target.value)}
                disabled={disabled}
                placeholder="0"
                inputMode="numeric"
                aria-label={`Cantidad de ${formatCLP(d)}`}
                className="w-16 rounded-lg border-2 border-ink bg-card px-2 py-1 text-sm font-semibold disabled:opacity-50"
              />
              <span className="min-w-0 flex-1 truncate text-right text-[12px] text-ink/60">
                {formatCLP(d * qty)}
              </span>
            </label>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink pt-2 text-sm">
        <span className="font-semibold">Total contado</span>
        <span className="font-display text-lg font-bold">{formatCLP(total)}</span>
        <span
          className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[11px] font-semibold ${
            diff === 0 ? "bg-lime/40" : "bg-coral/30"
          }`}
        >
          {diff === 0
            ? "Cuadra con lo esperado"
            : `${diff > 0 ? "Sobran" : "Faltan"} ${formatCLP(Math.abs(diff))}`}
        </span>
      </div>
    </div>
  );
}
