import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const POS_INPUT =
  "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ink/20";
export const POS_BUTTON =
  "rounded-xl border-2 border-ink bg-butter px-3 py-2 text-sm font-semibold transition-transform active:scale-[.98]";
export const POS_BUTTON_SOFT =
  "rounded-xl border-2 border-ink bg-card px-3 py-2 text-sm font-semibold transition-transform active:scale-[.98]";
export const POS_CHIP =
  "rounded-lg border-2 border-ink bg-card px-2 py-1 text-[11px] font-semibold";

export function PosCard({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-2xl border-2 border-ink bg-card p-4", className)} {...props}>
      {children}
    </div>
  );
}

export function PosButton({
  className,
  children,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "soft" | "chip" }) {
  const style = variant === "soft" ? POS_BUTTON_SOFT : variant === "chip" ? POS_CHIP : POS_BUTTON;
  return (
    <button className={cn(style, className)} {...props}>
      {children}
    </button>
  );
}

export function PosInput({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(POS_INPUT, className)} {...props} />;
}

export function PosSectionTitle({
  title,
  description,
  icon,
  className,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-0.5", className)}>
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        {icon}
        {title}
      </h2>
      {description && <p className="text-[11px] text-ink/50">{description}</p>}
    </div>
  );
}

export function PosEmptyState({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "rounded-xl border-2 border-dashed border-ink px-3 py-6 text-center text-sm text-ink/50",
        className,
      )}
    >
      {children}
    </p>
  );
}

export function PosKpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border-2 border-ink bg-canvas px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">{label}</p>
      <p className="font-display text-xl font-semibold">{value}</p>
    </div>
  );
}
