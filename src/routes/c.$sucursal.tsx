import { createFileRoute } from "@tanstack/react-router";
import { CartaPublicaSucursal } from "@/components/pos/CartaPublicaSucursal";

/**
 * Dirección antigua de la carta por local: `/c/<sucursal>`. Se mantiene para
 * los QR ya impresos; la nueva es `/carta/<sucursal>`.
 */
export const Route = createFileRoute("/c/$sucursal")({
  component: CartaDeSucursal,
});

function CartaDeSucursal() {
  const { sucursal } = Route.useParams();
  return <CartaPublicaSucursal sucursal={sucursal} />;
}
