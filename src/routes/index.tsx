import { createFileRoute } from "@tanstack/react-router";
import { PresentacionPage } from "./presentacion";

const title = "Software para restaurantes: gestión integral | BJresto";
const description =
  "Gestiona mesas, pedidos, cocina, caja e inventario desde una sola plataforma. Conoce BJresto y solicita una demo para tu restaurante.";
const image = "https://bjresto.lovable.app/marketing/carta-real-demo.webp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      {
        name: "keywords",
        content:
          "software para restaurantes, sistema de gestión gastronómica, POS para restaurantes, carta QR, software para cafés y bares",
      },
      { name: "robots", content: "index, follow" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: "https://bjresto.lovable.app/" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: image },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.lovable.app/" }],
  }),
  component: PresentacionPage,
});
