import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Modal anclado al `body`: nunca queda "lejos" en el scroll de la página,
 * y su contenido se desplaza dentro de la propia tarjeta.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  width = "420px",
}: {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  children: ReactNode;
  width?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="modal-scrim fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-6"
      onClick={() => onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: width }}
        className="modal-panel pop-lg flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border-2 border-ink sm:rounded-2xl"
      >
        {title && (
          <div className="flex items-center justify-between gap-3 border-b-2 border-ink px-5 py-3">
            <div className="min-w-0 font-display text-base font-semibold">{title}</div>
            {onClose && (
              <button
                onClick={onClose}
                aria-label="Cerrar"
                className="shrink-0 rounded-lg border-2 border-ink bg-canvas px-2 py-0.5 text-sm font-bold"
              >
                ×
              </button>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
