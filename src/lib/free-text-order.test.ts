import { describe, expect, it } from "vitest";
import type { MenuItem } from "@/lib/pos-data";
import { parseFreeTextOrder } from "./free-text-order";

const item = (id: string, name: string, mods: string[] = []): MenuItem =>
  ({ id, name, categoryId: "c", price: 1000, station: "cocina", available: true,
    modifiers: mods.map((m, i) => ({ id: `${id}-${i}`, name: m, price: 0 })),
    imageUrl: null, description: null, details: null } as unknown as MenuItem);

const menu = [item("e", "Empanada"), item("c", "Coca Cola", ["Sin hielo"]), item("p", "Pisco Sour")];

describe("parseFreeTextOrder", () => {
  it("lee cantidades en número y palabra", () => {
    const r = parseFreeTextOrder("2 empanadas, tres pisco sour", menu);
    expect(r.map((l) => [l.item?.id, l.qty])).toEqual([["e", 2], ["p", 3]]);
  });
  it("reconoce modificadores del producto", () => {
    const r = parseFreeTextOrder("1 coca cola sin hielo", menu);
    expect(r[0]?.modifiers.map((m) => m.name)).toEqual(["Sin hielo"]);
  });
  it("marca lo que no está en la carta", () => {
    expect(parseFreeTextOrder("1 lasaña", menu)[0]?.item).toBeNull();
  });
});
