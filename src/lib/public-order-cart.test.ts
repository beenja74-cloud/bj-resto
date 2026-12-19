import { describe, expect, it } from "vitest";

import {
  addPublicOrderLine,
  formatPublicOrderMessage,
  removePublicOrderLine,
  type PublicOrderCartLine,
} from "./public-order-cart";

describe("carrito de pedido público", () => {
  it("suma productos por nombre aunque cambien los acentos y conserva el id de carta", () => {
    const inicial: PublicOrderCartLine[] = [{ name: "Mule Patagonico", qty: 1 }];
    const resultado = addPublicOrderLine(inicial, {
      productId: "mule-id",
      name: "Mule Patagónico",
    });

    expect(resultado).toEqual([{ productId: "mule-id", name: "Mule Patagónico", qty: 2 }]);
  });

  it("limita la cantidad por línea y permite quitar unidades", () => {
    const inicial: PublicOrderCartLine[] = [{ productId: "sour-id", name: "Maqui Sour", qty: 30 }];
    const sumado = addPublicOrderLine(inicial, { productId: "sour-id", name: "Maqui Sour" });
    expect(sumado[0]?.qty).toBe(30);
    expect(removePublicOrderLine(sumado, { productId: "sour-id", name: "Maqui Sour" })).toEqual([
      { productId: "sour-id", name: "Maqui Sour", qty: 29 },
    ]);
  });

  it("conserva precio y disponibilidad para compartir el carrito entre Landing y Carta", () => {
    const resultado = addPublicOrderLine([], {
      productId: "mule-id",
      name: "Mule Patagónico",
      unitPrice: 8000,
      available: true,
    });

    expect(resultado).toEqual([
      {
        productId: "mule-id",
        name: "Mule Patagónico",
        qty: 1,
        unitPrice: 8000,
        available: true,
      },
    ]);
  });

  it("incluye sucursal, datos de contacto, modalidad, dirección, detalle y total en el WhatsApp", () => {
    const mensaje = formatPublicOrderMessage({
      restaurant: "BDM Lounge",
      branch: "bdm-lounge",
      customerName: "Rene Medina",
      customerPhone: "+56 9 1234 5678",
      fulfilment: "despacho",
      address: "Av. Alemania 258, Los Ángeles",
      note: "Sin hielo",
      lines: [
        { name: "Maqui Sour", qty: 2, unitPrice: 6000 },
        { name: "Mule Patagónico", qty: 1, unitPrice: 8000 },
      ],
    });

    expect(mensaje).toContain("Sucursal: bdm-lounge");
    expect(mensaje).toContain("Nombre: Rene Medina");
    expect(mensaje).toContain("Teléfono: +56 9 1234 5678");
    expect(mensaje).toContain("Consulta por despacho");
    expect(mensaje).toContain("Dirección: Av. Alemania 258, Los Ángeles");
    expect(mensaje).toContain("Maqui Sour × 2");
    expect(mensaje).toContain("Total estimado:");
    expect(mensaje).toContain("Nota: Sin hielo");
  });
});
