import { describe, expect, it } from "vitest";
import type { MenuItem } from "@/lib/pos-data";
import {
  canSubmitFreeTextOrder,
  hasCorrectionInstruction,
  parseFreeTextOrder,
} from "./free-text-order";

const item = (id: string, name: string, mods: string[] = []): MenuItem =>
  ({
    id,
    name,
    categoryId: "c",
    price: 1000,
    station: "cocina",
    available: true,
    modifiers: mods.map((m, i) => ({ id: `${id}-${i}`, name: m, price: 0 })),
    imageUrl: null,
    description: null,
    details: null,
  }) as unknown as MenuItem;

const menu = [
  item("e", "Empanada de la casa"),
  item("c", "Coca Cola", ["Sin hielo"]),
  item("p", "Pisco Sour"),
  item("v", "LA VERDE"),
  item("b1", "Bebida en lata"),
  item("b2", "Bebida Lata 220cc"),
];

describe("parseFreeTextOrder", () => {
  it("lee cantidades en número y palabra", () => {
    const r = parseFreeTextOrder("2 empanadas de la casa, tres pisco sour", menu);
    expect(r.map((line) => [line.item?.id, line.qty])).toEqual([
      ["e", 2],
      ["p", 3],
    ]);
    expect(canSubmitFreeTextOrder(r)).toBe(true);
  });

  it("reconoce modificadores explícitos del artículo de su misma cláusula", () => {
    const r = parseFreeTextOrder("1 coca cola sin hielo", menu);
    expect(r[0]?.modifiers.map((modifier) => modifier.name)).toEqual(["Sin hielo"]);
  });

  it("marca lo que no puede identificar en la carta", () => {
    const r = parseFreeTextOrder("1 lasaña", menu);
    expect(r[0]?.item).toBeNull();
    expect(canSubmitFreeTextOrder(r)).toBe(false);
  });

  it("usa sólo la instrucción corregida y bloquea el pedido si queda alguna cláusula ambigua", () => {
    const text =
      "2 empanadas de la casa y 1 Coca-Cola sin hielo. Corrección: que sea 1 empanada, no 2; la bebida va normal, con hielo aparte.";
    const r = parseFreeTextOrder(text, menu);

    expect(hasCorrectionInstruction(text)).toBe(true);
    expect(r[0]).toMatchObject({ item: { id: "e" }, qty: 1 });
    expect(r.slice(1).every((line) => line.item === null)).toBe(true);
    expect(r.some((line) => line.item?.id === "v")).toBe(false);
    expect(canSubmitFreeTextOrder(r)).toBe(false);
  });

  it("no identifica una bebida genérica como el primer artículo que comparte una palabra", () => {
    const r = parseFreeTextOrder("la bebida va normal", menu);
    expect(r).toHaveLength(1);
    expect(r[0]?.item).toBeNull();
    expect(r[0]?.item?.name).not.toBe("LA VERDE");
    expect(canSubmitFreeTextOrder(r)).toBe(false);
  });

  it("no permite insertar una parte del pedido si otra cláusula no se reconoció", () => {
    const r = parseFreeTextOrder("2 empanadas de la casa, 1 bebida sin marca", menu);
    expect(r[0]?.item?.id).toBe("e");
    expect(r[1]?.item).toBeNull();
    expect(canSubmitFreeTextOrder(r)).toBe(false);
  });
});
