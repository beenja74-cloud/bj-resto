import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/pos/AppShell";
import { CartaShare } from "@/components/pos/CartaShare";

export const Route = createFileRoute("/carta-qr")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Carta y QR · BJresto" },
      {
        name: "description",
        content:
          "Vista en vivo de la carta pública y su código QR para mostrarlo o enviarlo al cliente desde el salón o la cocina.",
      },
      { property: "og:title", content: "Carta y QR · BJresto" },
      {
        property: "og:description",
        content: "Carta pública en vivo con QR para compartir con el cliente.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CartaQrPage,
});

function CartaQrPage() {
  return (
    <AppShell title="Carta y QR" view="carta">
      <CartaShare />
      <p className="text-[11px] leading-relaxed text-ink/50">
        Esta vista se habilita por empleado desde el panel admin (casilla «Carta y QR»).
      </p>
    </AppShell>
  );
}
