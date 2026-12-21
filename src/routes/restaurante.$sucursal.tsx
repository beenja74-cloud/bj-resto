import { createFileRoute } from "@tanstack/react-router";
import { SucursalLanding } from "@/components/public/SucursalLanding";

export const Route = createFileRoute("/restaurante/$sucursal")({
  component: RestauranteLandingRoute,
});

function RestauranteLandingRoute() {
  const { sucursal } = Route.useParams();
  return (
    <>
      <SucursalLanding sucursal={sucursal} />
      {sucursal === "bdm-lounge" && (
        <noscript>
          <section aria-labelledby="bdm-seo-fallback-title">
            <h2 id="bdm-seo-fallback-title">BDM Lounge en Los Ángeles, Chile</h2>
            <p>
              Restaurante y bar bailable en Av. Alemania 258, con coctelería, cocina para compartir
              y un segundo piso para disfrutar la noche.
            </p>
            <nav aria-label="Secciones de BDM Lounge">
              <a href="#restaurante-los-angeles">Restaurante en Los Ángeles</a>
              <a href="#bar-bailable">Bar bailable</a>
              <a href="#cocteleria">Coctelería</a>
              <a href="#cocina-para-compartir">Cocina para compartir</a>
              <a href="#reserva">Reservas</a>
              <a href="/carta/bdm-lounge">Ver carta</a>
            </nav>
          </section>
        </noscript>
      )}
    </>
  );
}
