import { deltaLabel } from "@/lib/finance";

export function Kpi({
  label,
  value,
  hint,
  trend,
}: {
  label: string;
  value: string;
  hint?: string;
  trend?: number | null;
}) {
  const positive = (trend ?? 0) >= 0;
  return (
    <div className="rounded-2xl border-2 border-ink bg-card p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50">{label}</p>
      <p className="mt-1 font-display text-xl font-bold leading-tight">{value}</p>
      <div className="mt-0.5 flex items-center gap-2">
        {hint && <span className="text-[11px] text-ink/50">{hint}</span>}
        {trend !== undefined && (
          <span
            className={`text-[11px] font-semibold ${positive ? "text-lime-700" : "text-red-600"}`}
          >
            {deltaLabel(trend ?? null)}
          </span>
        )}
      </div>
    </div>
  );
}
