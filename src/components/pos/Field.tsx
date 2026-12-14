import type { ReactNode } from "react";

/** Etiqueta pequeña sobre un control de formulario (estilo POS). */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
        {label}
      </span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

/** Clases del input estándar del POS. */
export const inputCls =
  "w-full rounded-lg border-2 border-ink bg-canvas px-2 py-1.5 text-sm font-semibold outline-none";
