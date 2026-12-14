import { createFileRoute } from "@tanstack/react-router";
import { CartaPublicaSucursal } from "@/components/pos/CartaPublicaSucursal";

/**
 * Carta pública de UN restaurante por su nombre corto: `/carta/<local>`
 * (y `?mesa=4` para el QR de cada mesa). Todo lo que muestra se configura
 * desde `/admin` de ese local y desde el panel `/saas`.
 */
export const Route = createFileRoute("/carta/$sucursal")({
  head: ({ params }) => {
    const url = `/carta/${params.sucursal}`;
    return {
      meta: [
        { title: "Carta del local · precios y disponibilidad" },
        {
          name: "description",
          content:
            "Carta pública de este restaurante: platos, precios actualizados y disponibilidad en tiempo real.",
        },
        { property: "og:title", content: "Carta del local · precios y disponibilidad" },
        {
          property: "og:description",
          content: "Escanea, mira la carta con fotos y precios, y pide desde tu mesa.",
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "robots", content: "index, follow" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: CartaDeRestaurante,
});

function CartaDeRestaurante() {
  const { sucursal } = Route.useParams();
  return <CartaPublicaSucursal sucursal={sucursal} />;
}
