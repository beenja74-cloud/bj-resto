/* ============================================================
 * Prueba del flujo completo del servicio, extremo a extremo sobre la
 * lógica pura del sistema:
 *
 *   abrir mesa → agregar productos por comensal → enviar a cocina →
 *   los dos caminos de entrega (cocina marca entregado / el garzón
 *   confirma la entrega) → cobro por comensales y cobro simple →
 *   boleta con su detalle → propinas del turno → márgenes en Finanzas.
 *
 * Sirve de red de seguridad: si alguien rompe el detalle de la boleta,
 * el IVA, la propina o el margen por mesa/garzón, esta prueba falla.
 * ========================================================== */

import { describe, expect, it } from "vitest";

import { computeTotals, changeDue, pendingAmount, type Charge } from "@/lib/billing";
import {
  groupTotals,
  normalizeAssignments,
  unassignedSubtotal,
  type SplitGroup,
  type SplitLine,
} from "@/lib/split-bill";
import {
  DEFAULT_FINANCE_SETTINGS,
  byMargin,
  byProduct,
  computeKpis,
  periodOf,
  type PaidItem,
} from "@/lib/finance";
import {
  lineKitchenStatus,
  lineTotal,
  orderTotal,
  tipsByDay,
  type KitchenTicket,
  type Order,
  type OrderLine,
  type PaymentRecord,
} from "@/lib/pos-data";
import type { CashPayment } from "@/lib/cash";

/* --------------------------------------------------- carta y costos */

const CARTA = {
  lomo: { id: "it-lomo", name: "Lomo a lo pobre", price: 12000, cost: 4800 },
  pisco: { id: "it-pisco", name: "Pisco sour", price: 5000, cost: 1500 },
  postre: { id: "it-postre", name: "Leche asada", price: 3500, cost: 900 },
};

const COSTOS = {
  "lomo a lo pobre": CARTA.lomo.cost,
  "pisco sour": CARTA.pisco.cost,
  "leche asada": CARTA.postre.cost,
};

const AHORA = new Date();

function linea(
  id: string,
  item: { id: string; name: string; price: number },
  qty: number,
  seat: number,
  sent = true,
): OrderLine {
  return {
    id,
    itemId: item.id,
    name: item.name,
    qty,
    unitPrice: item.price,
    modifiers: [],
    sent,
    createdAt: AHORA.toISOString(),
    sentAt: sent ? AHORA.toISOString() : null,
    priority: "normal",
    seat,
  };
}

/* --------------------------------------------------- 1) abrir mesa */

const pedido: Order = {
  id: "ord-1",
  tableId: "tbl-1",
  ticket: "T-0001",
  waiterId: "st-ana",
  waiterName: "Ana",
  lines: [
    linea("l1", CARTA.lomo, 1, 1),
    linea("l2", CARTA.pisco, 2, 1),
    linea("l3", CARTA.lomo, 1, 2),
    linea("l4", CARTA.postre, 1, 2, false), // agregado, aún sin enviar
  ],
};

describe("flujo completo · mesa y productos", () => {
  it("cada línea suma su cantidad y la mesa acumula el subtotal", () => {
    expect(lineTotal(pedido.lines[1]!)).toBe(10000); // 2 pisco sour
    expect(orderTotal(pedido)).toBe(12000 + 10000 + 12000 + 3500);
  });

  it("las líneas quedan atribuidas a su comensal", () => {
    const comensal1 = pedido.lines.filter((l) => l.seat === 1);
    expect(comensal1.map((l) => l.name)).toEqual(["Lomo a lo pobre", "Pisco sour"]);
  });
});

/* ------------------------------------- 2) cocina y los dos caminos */

const comandaCocina: KitchenTicket = {
  id: "kt-1",
  tableCode: "M1",
  station: "cocina",
  status: "listo",
  minutes: 12,
  priority: "normal",
  alertNote: null,
  orderId: pedido.id,
  waiterName: "Ana",
  createdAt: AHORA.toISOString(),
  lines: [
    { name: "Lomo a lo pobre", qty: 1, seat: 1, sentAt: AHORA.toISOString() },
    { name: "Lomo a lo pobre", qty: 1, seat: 2, sentAt: AHORA.toISOString() },
  ],
};

const comandaBarra: KitchenTicket = {
  id: "kt-2",
  tableCode: "M1",
  station: "barra",
  status: "entregado",
  minutes: 4,
  priority: "normal",
  alertNote: null,
  orderId: pedido.id,
  waiterName: "Ana",
  createdAt: AHORA.toISOString(),
  deliveredAt: AHORA.toISOString(),
  deliveredByName: "Ana",
  lines: [{ name: "Pisco sour", qty: 2, seat: 1, sentAt: AHORA.toISOString() }],
};

describe("flujo completo · cocina y entrega", () => {
  it("camino 1: la barra ya entregó, esa línea se ve entregada", () => {
    expect(lineKitchenStatus(pedido.lines[1]!, [comandaCocina, comandaBarra])).toBe("entregado");
  });

  it("camino 2: la cocina dejó listo y el garzón todavía no lleva el plato", () => {
    expect(lineKitchenStatus(pedido.lines[0]!, [comandaCocina, comandaBarra])).toBe("listo");
  });

  it("lo que no se envió a cocina no tiene estado de cocina", () => {
    expect(lineKitchenStatus(pedido.lines[3]!, [comandaCocina, comandaBarra])).toBeNull();
  });
});

/* -------------------------------- 3) cobro por comensales y simple */

const SUBTOTAL = orderTotal(pedido); // 37.500

describe("flujo completo · cobro por comensales", () => {
  const lines: SplitLine[] = pedido.lines.map((l) => ({
    id: l.id,
    qty: l.qty,
    total: lineTotal(l),
  }));
  const grupos: SplitGroup[] = [
    { id: "g1", name: "Comensal 1", paid: null },
    { id: "g2", name: "Comensal 2", paid: null },
  ];

  it("las sub-cuentas por comensal suman exactamente el total con propina", () => {
    const asignaciones = normalizeAssignments(
      lines,
      // Una asignación por unidad: el pisco sour son dos copas del comensal 1.
      { l1: ["g1"], l2: ["g1", "g1"], l3: ["g2"], l4: ["g2"] },
      ["g1", "g2"],
    );
    expect(unassignedSubtotal(lines, asignaciones)).toBe(0);

    const totales = computeTotals(SUBTOTAL, {
      discountMode: "monto",
      discountValue: 2500,
      tipMode: "porcentaje",
      tipValue: 10,
      splits: 2,
    });
    const porGrupo = groupTotals(lines, asignaciones, grupos, SUBTOTAL, totales.total);
    expect(porGrupo["g1"]! + porGrupo["g2"]!).toBe(totales.total);
  });
});

describe("flujo completo · cobro simple", () => {
  const totales = computeTotals(SUBTOTAL, {
    discountMode: "porcentaje",
    discountValue: 10,
    tipMode: "porcentaje",
    tipValue: 10,
    splits: 1,
  });

  it("descuento, propina y total se calculan sobre el subtotal real", () => {
    expect(totales.descuento).toBe(3750);
    expect(totales.neto).toBe(33750);
    expect(totales.propina).toBe(3375);
    expect(totales.total).toBe(37125);
  });

  it("el pago mixto tiene que cerrar el total y el vuelto sale del efectivo", () => {
    const charges: Charge[] = [
      { id: "c1", method: "tarjeta", amount: 30000 },
      { id: "c2", method: "efectivo", amount: 7125 },
    ];
    expect(pendingAmount(totales.total, charges)).toBe(0);
    expect(changeDue(10000, charges)).toBe(2875);
  });
});

/* ------------------------------------ 4) boleta con su detalle real */

const detalle: PaidItem[] = [
  { name: CARTA.lomo.name, qty: 2, total: 24000, unitPrice: 12000, cost: CARTA.lomo.cost, seat: 1 },
  {
    name: CARTA.pisco.name,
    qty: 2,
    total: 10000,
    unitPrice: 5000,
    cost: CARTA.pisco.cost,
    seat: 1,
  },
  {
    name: CARTA.postre.name,
    qty: 1,
    total: 3500,
    unitPrice: 3500,
    cost: CARTA.postre.cost,
    seat: 2,
  },
];

const boleta: CashPayment & { items: PaidItem[]; discount: number } = {
  id: "pay-1",
  ticket: pedido.ticket,
  tableCode: "M1",
  method: "tarjeta",
  amount: 37125,
  tip: 3375,
  discount: 3750,
  guests: 2,
  waiterName: "Ana",
  cashierName: "Ana",
  createdAt: AHORA.toISOString(),
  sessionId: "cs-1",
  items: detalle,
};

const boletaBeto: CashPayment & { items: PaidItem[]; discount: number } = {
  ...boleta,
  id: "pay-2",
  ticket: "T-0002",
  tableCode: "M2",
  waiterName: "Beto",
  amount: 12000,
  tip: 1000,
  discount: 0,
  items: [{ name: CARTA.lomo.name, qty: 1, total: 12000, unitPrice: 12000, cost: CARTA.lomo.cost }],
};

describe("flujo completo · la boleta guarda su detalle", () => {
  it("el detalle de la boleta cuadra con lo consumido", () => {
    expect(detalle.reduce((s, i) => s + i.total, 0)).toBe(SUBTOTAL);
  });

  it("sin detalle, la rentabilidad por producto queda vacía (regresión del parche 56)", () => {
    const sinDetalle = { ...boleta, items: [] as PaidItem[] };
    expect(byProduct([sinDetalle], COSTOS)).toHaveLength(0);
    expect(byProduct([boleta], COSTOS)).not.toHaveLength(0);
  });
});

/* -------------------------------------------- 5) propinas del turno */

describe("flujo completo · propinas", () => {
  it("las propinas del día se agrupan por garzón", () => {
    const base = {
      ticket: "T-0001",
      tableCode: "M1",
      method: "tarjeta" as const,
      guests: 2,
      serviceMinutes: 45,
      cashierId: null,
      createdAt: boleta.createdAt,
    };
    const records: PaymentRecord[] = [
      { ...base, id: "pay-1", waiterId: "st-ana", waiterName: "Ana", amount: 37125, tip: 3375 },
      {
        ...base,
        id: "pay-2",
        ticket: "T-0002",
        tableCode: "M2",
        waiterId: "st-beto",
        waiterName: "Beto",
        amount: 12000,
        tip: 1000,
      },
    ];
    const dias = tipsByDay(records, 7);
    const hoy = dias[dias.length - 1]!;
    expect(hoy.tips).toBe(4375);
  });
});

/* ---------------------------------- 6) Finanzas: IVA y márgenes */

describe("flujo completo · Finanzas", () => {
  const periodo = periodOf("hoy");
  const cobros = [boleta, boletaBeto];

  it("la propina queda fuera del IVA y el descuento se registra", () => {
    const kpis = computeKpis(cobros, [], DEFAULT_FINANCE_SETTINGS, COSTOS, periodo);
    expect(kpis.ventas).toBe(37125 - 3375 + (12000 - 1000));
    expect(kpis.propinas).toBe(4375);
    expect(kpis.descuentos).toBe(3750);
    expect(kpis.neto + kpis.iva).toBe(kpis.ventas);
    expect(kpis.iva).toBe(kpis.ventas - Math.round(kpis.ventas / 1.19));
  });

  it("el costo usa el valor congelado en la boleta, no el de hoy", () => {
    const costosNuevos = { ...COSTOS, "lomo a lo pobre": 9999 };
    const [lomo] = byProduct([boleta], costosNuevos).filter((p) => p.name === CARTA.lomo.name);
    expect(lomo!.costoUnit).toBe(CARTA.lomo.cost);
  });

  it("compara costo y precio de venta por mesa", () => {
    const mesas = byMargin(cobros, COSTOS, "table");
    const m1 = mesas.find((m) => m.label === "M1")!;
    expect(m1.venta).toBe(SUBTOTAL);
    expect(m1.costo).toBe(2 * 4800 + 2 * 1500 + 900);
    expect(m1.margen).toBe(m1.venta - m1.costo);
    expect(m1.top[0]!.name).toBe(CARTA.lomo.name);
  });

  it("compara costo y precio de venta por garzón", () => {
    const garzones = byMargin(cobros, COSTOS, "waiter");
    expect(garzones.map((g) => g.label)).toEqual(["Ana", "Beto"]);
    const beto = garzones.find((g) => g.label === "Beto")!;
    expect(beto.venta).toBe(12000);
    expect(beto.costo).toBe(4800);
  });

  it("un cobro anulado no ensucia el margen", () => {
    const anulado = { ...boletaBeto, id: "pay-3", voidedAt: AHORA.toISOString() };
    const mesas = byMargin([boleta, anulado], COSTOS, "table");
    expect(mesas.map((m) => m.label)).toEqual(["M1"]);
  });

  it("avisa cuando un producto no tiene costo cargado", () => {
    const [sin] = byProduct(
      [{ ...boleta, items: [{ name: "Jugo natural", qty: 2, total: 4000 }] }],
      COSTOS,
    );
    expect(sin!.sinCosto).toBe(2);
  });
});
