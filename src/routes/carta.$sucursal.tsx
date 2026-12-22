import { createFileRoute } from "@tanstack/react-router";
import { CartaPublicaSucursal } from "@/components/pos/CartaPublicaSucursal";

/**
 * Carta pública de UN restaurante por su nombre corto: `/carta/<local>`
 * (y `?mesa=4` para el QR de cada mesa). Todo lo que muestra se configura
 * desde `/admin` de ese local y desde el panel `/saas`.
 */
export const Route = createFileRoute("/carta/$sucursal")({
  head: ({ params }) => {
    const isBdm = params.sucursal === "bdm-lounge";
    const url = `https://bjresto.com/carta/${encodeURIComponent(params.sucursal)}`;
    const image = isBdm
      ? "https://bjresto.com/assets/bdm-lounge/product-3d504a6e59e06f54c9e23e8b3838ceb1.webp"
      : "https://bjresto.com/marketing/carta-real-demo.webp";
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
        { property: "og:site_name", content: "BJresto" },
        { property: "og:image", content: image },
        {
          property: "og:image:alt",
          content: isBdm
            ? "Cóctel de autor de BDM Lounge en Los Ángeles"
            : "Carta digital del restaurante",
        },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "Carta del local · precios y disponibilidad" },
        {
          name: "twitter:description",
          content: "Escanea, mira la carta con fotos y precios, y pide desde tu mesa.",
        },
        { name: "twitter:image", content: image },
        { name: "robots", content: "index, follow" },
      ],
      links: [
        { rel: "canonical", href: url },
        ...(isBdm
          ? [{ rel: "icon", href: "/assets/bdm-lounge/bdm-lounge-logo.webp", type: "image/png" }]
          : []),
      ],
    };
  },
  component: CartaDeRestaurante,
});

function CartaDeRestaurante() {
  const { sucursal } = Route.useParams();
  return <CartaPublicaSucursal sucursal={sucursal} />;
}
