import { describe, expect, it } from "vitest";

import type { OrderLine } from "@/lib/pos-data";

import {
  buildConsumptionPlan,
  groupByStation,
  hasElectronicCharge,
  nextStock,
  normalizeCharges,
  planAutoBalance,
  toKitchenTicketLine,
  ticketPriorityOf,
} from "./logic";

describe("planAutoBalance", () => {
  const staff = [
    { id: "g1", role: "garzon" as const },
    { id: "g2", role: "garzon" as const },
    { id: "c1", role: "cocina" as const },
  ];

  it("reparte las mesas sin garzón al que menos carga tiene", () => {
    const updates = planAutoBalance(
      [
        { id: "m1", waiterId: "g1", status: "ocupada" },
        { id: "m2", waiterId: null, status: "libre" },
        { id: "m3", waiterId: null, status: "libre" },
      ],
      staff,
    );
    expect(updates).toEqual([
      { id: "m2", waiterId: "g2" },
      { id: "m3", waiterId: "g1" },
    ]);
  });

  it("ignora a cocina y no toca mesas ya asignadas", () => {
    const updates = planAutoBalance([{ id: "m1", waiterId: "g1", status: "ocupada" }], staff);
    expect(updates).toEqual([]);
  });

  it("reasigna mesas de un garzón que ya no está en turno", () => {
    const updates = planAutoBalance([{ id: "m1", waiterId: "viejo", status: "ocupada" }], staff);
    expect(updates).toEqual([{ id: "m1", waiterId: "g1" }]);
  });

  it("falla si no hay garzones activos", () => {
    expect(() => planAutoBalance([{ id: "m1", waiterId: null, status: "libre" }], [])).toThrow();
  });
});

describe("buildConsumptionPlan", () => {
  const inventory = [
    { id: "i1", name: "Pisco" },
    { id: "i2", name: "Coca Cola" },
  ];
  const menu = [
    { id: "p1", name: "Piscola" },
    { id: "p2", name: "Coca Cola" },
  ];

  it("multiplica la receta por la cantidad de la línea", () => {
    const plan = buildConsumptionPlan(
      [{ id: "l1", itemId: "p1", name: "Piscola", qty: 2 } as never],
      {
        recipes: [
          { itemId: "p1", inventoryItemId: "i1", qty: 0.1 },
          { itemId: "p1", inventoryItemId: "i2", qty: 0.2 },
        ],
        inventory,
        menu,
      },
    );
    expect(plan).toEqual([
      { inventoryItemId: "i1", qty: 0.2, detail: "2× Piscola" },
      { inventoryItemId: "i2", qty: 0.4, detail: "2× Piscola" },
    ]);
  });

  it("descuenta 1 por unidad cuando el producto no tiene receta pero coincide el nombre", () => {
    const plan = buildConsumptionPlan(
      [{ id: "l1", itemId: "p2", name: " coca cola ", qty: 3 } as never],
      { recipes: [], inventory, menu },
    );
    expect(plan).toEqual([{ inventoryItemId: "i2", qty: 3, detail: "3×  coca cola " }]);
  });

  it("agrupa líneas que consumen el mismo insumo y omite las vacías", () => {
    const plan = buildConsumptionPlan(
      [
        { id: "l1", itemId: "p1", name: "Piscola", qty: 1 } as never,
        { id: "l2", itemId: "p1", name: "Piscola", qty: 2 } as never,
        { id: "l3", itemId: "p1", name: "Piscola", qty: 0 } as never,
      ],
      { recipes: [{ itemId: "p1", inventoryItemId: "i1", qty: 1 }], inventory, menu },
    );
    expect(plan).toEqual([{ inventoryItemId: "i1", qty: 3, detail: "1× Piscola, 2× Piscola" }]);
  });

  it("no descuenta nada si el producto no tiene receta ni insumo homónimo", () => {
    const plan = buildConsumptionPlan([{ id: "l1", itemId: "px", name: "Lomo", qty: 1 } as never], {
      recipes: [],
      inventory,
      menu,
    });
    expect(plan).toEqual([]);
  });
});

describe("nextStock", () => {
  it("nunca deja stock negativo", () => {
    expect(nextStock(1, 5)).toBe(0);
  });

  it("redondea a 3 decimales", () => {
    expect(nextStock(0.3, 0.1)).toBe(0.2);
  });
});

describe("groupByStation", () => {
  it("separa por estación y cae a cocina si el producto no está en la carta", () => {
    const lines = [
      { id: "l1", itemId: "p1" },
      { id: "l2", itemId: "p2" },
      { id: "l3", itemId: "zz" },
    ] as never[];
    const grouped = groupByStation(lines, [
      { id: "p1", station: "cocina" },
      { id: "p2", station: "barra" },
    ]);
    expect(grouped["cocina"]).toHaveLength(2);
    expect(grouped["barra"]).toHaveLength(1);
  });
});

describe("toKitchenTicketLine", () => {
  const sourceLine = (clientKey?: string): OrderLine => ({
    id: "server-line-id",
    ...(clientKey ? { clientKey } : {}),
    itemId: "item-1",
    name: "Avocado Chicken",
    qty: 2,
    unitPrice: 8000,
    modifiers: [],
    sent: false,
    createdAt: "2026-12-23T20:00:00.000Z",
    sentAt: null,
    priority: "normal",
    seat: 3,
  });

  it("conserva las dos identidades y el contenido operativo de la línea", () => {
    const line = toKitchenTicketLine(
      sourceLine("client-key-id"),
      "https://example.test/item.webp",
      "2026-12-23T20:01:00.000Z",
    );

    expect(line).toMatchObject({
      orderLineId: "server-line-id",
      orderLineClientKey: "client-key-id",
      name: "Avocado Chicken",
      qty: 2,
      itemId: "item-1",
      seat: 3,
      imageUrl: "https://example.test/item.webp",
      addedAt: "2026-12-23T20:00:00.000Z",
      sentAt: "2026-12-23T20:01:00.000Z",
    });
  });

  it("usa el id de línea como clientKey en registros legacy sin clave", () => {
    const line = toKitchenTicketLine(sourceLine(), null, "2026-12-23T20:01:00.000Z");
    expect(line.orderLineClientKey).toBe(line.orderLineId);
  });
});

describe("normalizeCharges", () => {
  it("crea un solo tramo cuando no hay pago mixto", () => {
    expect(normalizeCharges("efectivo", 1990.4, undefined)).toEqual([
      { method: "efectivo", amount: 1990 },
    ]);
  });

  it("usa el desglose del pago mixto y redondea a pesos", () => {
    expect(
      normalizeCharges("efectivo", 3000, [
        { method: "efectivo", amount: 1000.5 },
        { method: "tarjeta", amount: 1999.5 },
      ]),
    ).toEqual([
      { method: "efectivo", amount: 1001 },
      { method: "tarjeta", amount: 2000 },
    ]);
  });

  it("ignora un desglose vacío", () => {
    expect(normalizeCharges("tarjeta", 500, [])).toEqual([{ method: "tarjeta", amount: 500 }]);
  });
});

describe("hasElectronicCharge", () => {
  it("detecta medios distintos del efectivo", () => {
    expect(hasElectronicCharge([{ method: "efectivo", amount: 100 }])).toBe(false);
    expect(
      hasElectronicCharge([
        { method: "efectivo", amount: 100 },
        { method: "transferencia", amount: 100 },
      ]),
    ).toBe(true);
  });
});

describe("ticketPriorityOf", () => {
  it("toma la prioridad más alta de las líneas", () => {
    expect(ticketPriorityOf([{ priority: "normal" }, { priority: "urgente" }])).toBe("urgente");
    expect(ticketPriorityOf([{ priority: null }, {}])).toBe("normal");
    expect(ticketPriorityOf([])).toBe("normal");
  });
});
