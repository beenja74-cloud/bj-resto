import { createFileRoute } from "@tanstack/react-router";
import { SucursalLanding } from "@/components/public/SucursalLanding";

export const Route = createFileRoute("/restaurante/$sucursal")({
  head: ({ params }) => {
    const nombre = params.sucursal
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
    const canonical = `/restaurante/${encodeURIComponent(params.sucursal)}`;
    const description = `Conoce ${nombre}, revisa su información y abre su carta digital con disponibilidad en vivo.`;
    return {
      meta: [
        { title: `${nombre} · Restaurante` },
        { name: "description", content: description },
        { name: "robots", content: "index, follow" },
        { name: "author", content: "BJresto" },
        { name: "theme-color", content: "#fcfbf8" },
        { property: "og:type", content: "restaurant" },
        { property: "og:title", content: `${nombre} · Restaurante` },
        { property: "og:description", content: description },
        { property: "og:url", content: canonical },
        { property: "og:image", content: "/marketing/carta-real-demo.webp" },
        { property: "og:image:alt", content: `Carta digital de ${nombre}` },
        { property: "og:site_name", content: "BJresto" },
        { property: "og:locale", content: "es_CL" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: `${nombre} · Restaurante` },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: "/marketing/carta-real-demo.webp" },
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
