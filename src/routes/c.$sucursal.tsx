import { createFileRoute } from "@tanstack/react-router";
import { CartaPublicaSucursal } from "@/components/pos/CartaPublicaSucursal";

/**
 * Dirección antigua de la carta por local: `/c/<sucursal>`. Se mantiene para
 * los QR ya impresos; la nueva es `/carta/<sucursal>`.
 */
export const Route = createFileRoute("/c/$sucursal")({
  head: ({ params }) => {
    const url = `/carta/${params.sucursal}`;
    return {
      meta: [
        { title: "Carta del local · precios y disponibilidad" },
        {
          name: "description",
          content:
            "Carta pública de esta sucursal: platos, precios actualizados y disponibilidad en tiempo real.",
        },
        { property: "og:title", content: "Carta del local · precios y disponibilidad" },
        {
          property: "og:description",
          content:
            "Escanea, mira la carta con fotos y precios, y pide desde tu mesa en esta sucursal.",
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "robots", content: "index, follow" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: CartaDeSucursal,
});

function CartaDeSucursal() {
  const { sucursal } = Route.useParams();
  return <CartaPublicaSucursal sucursal={sucursal} />;
}
