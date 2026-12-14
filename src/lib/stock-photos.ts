/**
 * Fotos de relleno (Pexels, uso libre) para productos que aún no tienen
 * imagen propia. Se guardan como URL en menu_items.image_url: el POS no
 * almacena archivos, sólo enlaza.
 */
export interface StockPhoto {
  label: string;
  url: string;
}

function pexels(id: number): string {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=800`;
}

export const STOCK_PHOTOS: StockPhoto[] = [
  { label: "Bowl de frutas", url: pexels(1092730) },
  { label: "Pasta", url: pexels(1279330) },
  { label: "Tabla / entrada", url: pexels(1633525) },
  { label: "Hamburguesa alta", url: pexels(1633578) },
  { label: "Bowl de verduras", url: pexels(2113556) },
  { label: "Panqueques", url: pexels(262978) },
  { label: "Servicio a la mesa", url: pexels(291528) },
  { label: "Torta", url: pexels(3186654) },
  { label: "Pizza", url: pexels(315755) },
  { label: "Carne al plato", url: pexels(357573) },
  { label: "Panqueques con miel", url: pexels(376464) },
  { label: "Torre de panqueques", url: pexels(461198) },
  { label: "Burrito", url: pexels(566566) },
  { label: "Tostada de palta", url: pexels(70497) },
  { label: "Hamburguesa con papas", url: pexels(769289) },
  { label: "Lomo con verduras", url: pexels(958545) },
  { label: "Alitas y salsas", url: pexels(1640777) },
];
