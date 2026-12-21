import { createFileRoute } from "@tanstack/react-router";
import { CartaPublicaSucursal } from "@/components/pos/CartaPublicaSucursal";

/**
 * Carta pública de UN restaurante por su nombre corto: `/carta/<local>`
 * (y `?mesa=4` para el QR de cada mesa). Todo lo que muestra se configura
 * desde `/admin` de ese local y desde el panel `/saas`.
 */
export const Route = createFileRoute("/carta/$sucursal")({
  component: CartaDeRestaurante,
});

function CartaDeRestaurante() {
  const { sucursal } = Route.useParams();
  return <CartaPublicaSucursal sucursal={sucursal} />;
}
