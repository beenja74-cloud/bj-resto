import { describe, expect, it } from "vitest";

import {
  allGroupsPaid,
  groupTotals,
  normalizeAssignments,
  paidGroupIds,
  paidTotal,
  syncPaidAmounts,
  unassignedSubtotal,
  type SplitGroup,
  type SplitLine,
} from "./split-bill";

const lines: SplitLine[] = [
  { id: "a", qty: 2, total: 10000 },
  { id: "b", qty: 1, total: 5000 },
];
const groups: SplitGroup[] = [
  { id: "g1", name: "Ana", paid: null },
  { id: "g2", name: "Beto", paid: null },
];

describe("pago segmentado", () => {
  it("las sub-cuentas suman exactamente el total de la mesa (con propina)", () => {
    const asg = normalizeAssignments(lines, { a: ["g1", "g2"], b: ["g2"] }, ["g1", "g2"]);
    const totals = groupTotals(lines, asg, groups, 15000, 16500);
    expect(totals["g1"]! + totals["g2"]!).toBe(16500);
    expect(unassignedSubtotal(lines, asg)).toBe(0);
  });

  it("el monto cobrado sigue al total vigente al sumar o restar", () => {
    const asg1 = normalizeAssignments(lines, { a: ["g1", ""], b: [""] }, ["g1", "g2"]);
    const t1 = groupTotals(lines, asg1, groups, 15000, 15000);
    const paid: SplitGroup[] = [
      { ...groups[0]!, paid: { method: "efectivo", amount: t1["g1"]! } },
      groups[1]!,
    ];
    expect(paidTotal(paid)).toBe(5000);

    // Se agrega propina del 10 %: el cobro de Ana debe reflejarlo al instante.
    const t2 = groupTotals(lines, asg1, groups, 15000, 16500);
    const synced = syncPaidAmounts(paid, t2);
    expect(synced).not.toBe(paid);
    expect(paidTotal(synced)).toBe(t2["g1"]);
    expect(paidTotal(synced)).toBe(5500);

    // Sin cambios devuelve la misma referencia (no re-renderiza de más).
    expect(syncPaidAmounts(synced, t2)).toBe(synced);
  });

  it("identifica las sub-cuentas bloqueadas (ya cobradas)", () => {
    const paid: SplitGroup[] = [
      { ...groups[0]!, paid: { method: "tarjeta", amount: 1 } },
      groups[1]!,
    ];
    expect([...paidGroupIds(paid)]).toEqual(["g1"]);
  });

  it("listo para cerrar sólo cuando todo está repartido y cobrado", () => {
    const asg = normalizeAssignments(lines, { a: ["g1", "g1"], b: ["g2"] }, ["g1", "g2"]);
    const totals = groupTotals(lines, asg, groups, 15000, 15000);
    expect(allGroupsPaid(groups, totals)).toBe(false);
    const paid = groups.map((g) => ({
      ...g,
      paid: { method: "efectivo" as const, amount: totals[g.id]! },
    }));
    expect(allGroupsPaid(paid, totals)).toBe(true);
    expect(paidTotal(paid)).toBe(15000);
  });
});
