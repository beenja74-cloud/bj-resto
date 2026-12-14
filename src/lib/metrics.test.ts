import { describe, expect, it } from "vitest";
import { metricsByWaiter, type PaymentRecord, type StaffMember } from "@/lib/pos-data";

function cobro(p: Partial<PaymentRecord>): PaymentRecord {
  return {
    id: p.id ?? "p-1",
    ticket: "T-1",
    tableCode: "M1",
    method: "efectivo",
    amount: p.amount ?? 10000,
    tip: p.tip ?? 1000,
    guests: p.guests ?? 2,
    serviceMinutes: p.serviceMinutes ?? null,
    waiterId: p.waiterId ?? "g-1",
    waiterName: p.waiterName ?? "Ana",
    cashierId: null,
    createdAt: new Date().toISOString(),
    ...p,
  };
}

const staff: StaffMember[] = [
  { id: "g-1", name: "Ana Soto", role: "garzon" },
  { id: "g-2", name: "Beto Lara", role: "garzon" },
];

describe("métricas por garzón", () => {
  it("agrupa ventas, propinas y ticket promedio", () => {
    const rows = metricsByWaiter(
      [
        cobro({ id: "a", waiterId: "g-1", amount: 10000, tip: 1000, guests: 2 }),
        cobro({ id: "b", waiterId: "g-1", amount: 20000, tip: 3000, guests: 4 }),
      ],
      staff,
    );
    expect(rows).toHaveLength(1);
    const ana = rows[0]!;
    expect(ana.name).toBe("Ana Soto");
    expect(ana.mesas).toBe(2);
    expect(ana.ventas).toBe(30000);
    expect(ana.propinas).toBe(4000);
    expect(ana.comensales).toBe(6);
    expect(ana.ticketPromedio).toBe(15000);
    expect(ana.propinaPorcentaje).toBeCloseTo(13.3, 1);
  });

  it("ordena de mayor a menor propina", () => {
    const rows = metricsByWaiter(
      [
        cobro({ id: "a", waiterId: "g-1", tip: 500 }),
        cobro({ id: "b", waiterId: "g-2", waiterName: "Beto", tip: 9000 }),
      ],
      staff,
    );
    expect(rows.map((r) => r.waiterId)).toEqual(["g-2", "g-1"]);
  });

  it("ignora tiempos de servicio inválidos", () => {
    const rows = metricsByWaiter(
      [
        cobro({ id: "a", waiterId: "g-1", serviceMinutes: 0 }),
        cobro({ id: "b", waiterId: "g-1", serviceMinutes: null }),
        cobro({ id: "c", waiterId: "g-1", serviceMinutes: 40 }),
        cobro({ id: "d", waiterId: "g-1", serviceMinutes: 20 }),
      ],
      staff,
    );
    const ana = rows[0]!;
    expect(ana.minutosPromedio).toBe(30);
    expect(ana.minutosMinimo).toBe(20);
    expect(ana.minutosMaximo).toBe(40);
  });

  it("descarta cobros sin garzón asignado", () => {
    expect(metricsByWaiter([cobro({ waiterId: null })], staff)).toHaveLength(0);
  });
});
