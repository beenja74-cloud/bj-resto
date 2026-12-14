import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/carta/")({
  head: () => ({
    meta: [
      { title: "Carta digital · BJresto" },
      {
        name: "description",
        content: "Accede a la carta digital de tu local mediante su enlace o código QR.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CartaPrivada,
});

/**
 * La ruta genérica no enumera clientes ni sucursales. Cada carta se abre por
 * su URL propia (/carta/:sucursal) o por el QR entregado por el local.
 */
function CartaPrivada() {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-6 text-center text-ink">
      <div className="max-w-sm space-y-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-coral">BJresto</p>
        <h1 className="font-display text-3xl font-bold">Abre la carta de tu local</h1>
        <p className="text-sm leading-relaxed text-ink/60">
          Usa el código QR o el enlace que te entregó el restaurante. Las cartas se mantienen
          separadas para proteger la identidad de cada local.
        </p>
        <Link
          to="/presentacion"
          className="inline-flex rounded-xl border-2 border-ink bg-card px-4 py-2.5 text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)]"
        >
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
