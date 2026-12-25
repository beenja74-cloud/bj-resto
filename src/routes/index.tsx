import { createFileRoute } from "@tanstack/react-router";
import { BJRESTO_SAAS_WORDMARK_URL } from "@/components/brand-assets";
import { PresentacionPage } from "./presentacion";

const title = "Software para restaurantes: gestión integral | BJresto";
const description =
  "Gestiona turnos, mesas, pedidos, cocina, caja e inventario desde una sola plataforma. Conoce BJresto y conecta la operación de tu restaurante.";
const image = `https://bjresto.com${BJRESTO_SAAS_WORDMARK_URL}`;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      {
        name: "keywords",
        content:
          "software para restaurantes, sistema de gestión gastronómica, POS para restaurantes, ingreso de turno, RUT y PIN, carta QR, software para cafés y bares",
      },
      { name: "robots", content: "index, follow" },
      { property: "og:type", content: "website" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: "https://bjresto.com/" },
      { property: "og:site_name", content: "BJresto" },
      { property: "og:image", content: image },
      { property: "og:image:alt", content: "Logo de BJresto" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
      { name: "twitter:image:alt", content: "Logo de BJresto" },
    ],
    links: [{ rel: "canonical", href: "https://bjresto.com/" }],
  }),
  component: PresentacionPage,
});
