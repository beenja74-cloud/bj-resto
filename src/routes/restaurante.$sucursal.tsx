import { createFileRoute } from "@tanstack/react-router";
import { SucursalLanding } from "@/components/public/SucursalLanding";

export const Route = createFileRoute("/restaurante/$sucursal")({
  head: ({ params }) => {
    const isBdm = params.sucursal === "bdm-lounge";
    const nombre = isBdm
      ? "BDM Lounge"
      : params.sucursal.replace(/[-_]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
    const title = isBdm
      ? "BDM Lounge | Restaurante bailable en Los Ángeles"
      : `${nombre} · Restaurante`;
    const canonical = isBdm
      ? "https://bjresto.lovable.app/restaurante/bdm-lounge"
      : `/restaurante/${encodeURIComponent(params.sucursal)}`;
    const description = isBdm
      ? "Restaurante, bar bailable y cocina para compartir en Los Ángeles, Chile. Visita BDM Lounge en Av. Alemania 258, revisa la carta y consulta la agenda antes de venir."
      : `Conoce ${nombre}, revisa su información y abre su carta digital con disponibilidad en vivo.`;
    const image = isBdm
      ? "https://bjresto.lovable.app/assets/bdm-lounge/product-3d504a6e59e06f54c9e23e8b3838ceb1.jpeg"
      : "/marketing/carta-real-demo.webp";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(isBdm
          ? [
              {
                name: "keywords",
                content:
                  "restaurante bailable Los Ángeles, bar bailable Los Ángeles, restaurante abierto cerca de mí, restaurante en Los Ángeles Chile, BDM Lounge, coctelería Los Ángeles, dónde bailar en Los Ángeles",
              },
            ]
          : []),
        { name: "robots", content: "index, follow" },
        { name: "author", content: "BJresto" },
        { name: "theme-color", content: "#fcfbf8" },
        { property: "og:type", content: "restaurant" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: canonical },
        { property: "og:image", content: image },
        {
          property: "og:image:alt",
          content: isBdm
            ? "Cóctel de autor de BDM Lounge en Los Ángeles"
            : `Carta digital de ${nombre}`,
        },
        { property: "og:site_name", content: "BJresto" },
        { property: "og:locale", content: "es_CL" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: canonical }],
    };
  },
  component: RestauranteLandingRoute,
});

function RestauranteLandingRoute() {
  const { sucursal } = Route.useParams();
  return <SucursalLanding sucursal={sucursal} />;
}
