import { createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/pos/AppShell";
import { PremiosUnificados } from "@/components/pos/PremiosUnificados";

export const Route = createFileRoute("/premios")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Premios y descuentos · BJresto" },
      {
        name: "description",
        content:
          "Registra reseñas, fotos, recomendaciones y cumpleaños, y aprueba los códigos que piden los clientes desde la carta.",
      },
      { property: "og:title", content: "Premios y descuentos · BJresto" },
      {
        property: "og:description",
        content: "Un solo lugar para entregar premios en el salón y aprobar los de la carta.",
      },
    ],
  }),
  component: PremiosPage,
});

function PremiosPage() {
  return (
    <AppShell view="premios" title="Premios y descuentos">
      <div className="mx-auto w-full max-w-5xl p-3 sm:p-4">
        <header className="mb-4">
          <h1 className="font-display text-2xl font-bold">Premios y descuentos</h1>
          <p className="text-[12px] text-ink/55">
            Todo junto: lo que piden los clientes desde la carta y lo que entregas en el salón.
          </p>
        </header>
        <PremiosUnificados />
      </div>
    </AppShell>
  );
}
