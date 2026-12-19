import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/carta/")({
  head: () => ({
    meta: [
      { title: "Carta digital" },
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
        <h1 className="font-display text-3xl font-bold">Abre la carta de tu local</h1>
        <p className="text-sm leading-relaxed text-ink/60">
          Usa el código QR o el enlace que te entregó el restaurante. Las cartas se mantienen
          separadas para proteger la identidad de cada local.
        </p>
        <p className="text-xs font-semibold text-ink/55">
          Si necesitas ayuda, pídele el enlace al personal.
        </p>
      </div>
    </main>
  );
}
