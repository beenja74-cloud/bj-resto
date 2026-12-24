import { beforeEach, describe, expect, it, vi } from "vitest";

const { scope } = vi.hoisted(() => ({
  scope: { current: { tenantId: "t1", sucursalId: "s1", sucursalSlug: "demo" } },
}));
vi.mock("@/lib/tenant/pos-scope", () => ({ resolvePosScope: async () => scope.current }));
vi.mock("sonner", () => ({ toast: { warning: vi.fn() } }));

import type { DomainEventOf } from "@/contracts/events";
import type { Order } from "@/lib/pos-data";
import { createDomainBus } from "@/platform/events/bus";
import {
  consumeAvailabilityChanged,
  pendingLinesForItem,
  registerCartaConsumers,
  soldOutNotice,
} from "./carta";

const line = (over: Partial<Order["lines"][number]>): Order["lines"][number] => ({
  id: "l",
  itemId: "avo",
  name: "Avocado Chicken",
  qty: 1,
  unitPrice: 8000,
  modifiers: [],
  sent: false,
  createdAt: null,
  sentAt: null,
  priority: "normal",
  ...over,
});

const orders: Order[] = [
  {
    id: "o1",
    tableId: "m2",
    ticket: "1",
    waiterId: null,
    waiterName: null,
    lines: [line({ id: "a", qty: 2 }), line({ id: "b", sent: true })],
  },
  {
    id: "o2",
    tableId: "m1",
    ticket: "2",
    waiterId: null,
    waiterName: null,
    lines: [line({ id: "c" }), line({ id: "d", itemId: "otro" })],
  },
  {
    id: "o3",
    tableId: "m3",
    ticket: "3",
    waiterId: null,
    waiterName: null,
    lines: [line({ id: "e", sent: true })],
  },
];
const tables = [
  { id: "m1", code: "Q1" },
  { id: "m2", code: "Q2" },
  { id: "m3", code: "Q3" },
];

const event = (
  available: boolean,
  over: Partial<{ tenantId: string; sucursalId: string }> = {},
): DomainEventOf<"carta.disponibilidad_cambiada"> => ({
  eventId: `ev-${available}-${over.sucursalId ?? "s1"}`,
  schemaVersion: 1,
  occurredAt: "2026-12-24T01:00:00.000Z",
  tenantId: "t1",
  sucursalId: "s1",
  ...over,
  type: "carta.disponibilidad_cambiada",
  payload: { itemId: "avo", name: "Avocado Chicken", available },
});

const get = (() => ({ orders, tables })) as never;

beforeEach(() => {
  scope.current = { tenantId: "t1", sucursalId: "s1", sucursalSlug: "demo" };
});

describe("consumidor de carta: producto agotado", () => {
  it("lista sólo mesas con el producto sin enviar, sumando unidades", () => {
    expect(pendingLinesForItem("avo", orders, tables)).toEqual([
      { tableId: "m1", tableCode: "Q1", qty: 1 },
      { tableId: "m2", tableCode: "Q2", qty: 2 },
    ]);
  });

  it("el aviso nombra las mesas y no sale si no hay pendientes", () => {
    expect(soldOutNotice("Latte", [])).toBeNull();
    expect(soldOutNotice("Avocado Chicken", [{ tableId: "m2", tableCode: "Q2", qty: 2 }])).toBe(
      "Avocado Chicken se agotó. La mesa Q2 (2) lo tiene sin enviar a cocina: avisa al garzón para cambiarlo.",
    );
  });

  it("avisa al agotarse, no al volver, y nunca si cambió el local (A→B)", async () => {
    const notify = vi.fn();
    expect(await consumeAvailabilityChanged(get, event(true), notify)).toEqual([]);
    expect(notify).not.toHaveBeenCalled();

    scope.current = { tenantId: "t1", sucursalId: "s2", sucursalSlug: "otro" };
    expect(await consumeAvailabilityChanged(get, event(false), notify)).toEqual([]);
    expect(notify).not.toHaveBeenCalled();

    scope.current = { tenantId: "t1", sucursalId: "s1", sucursalSlug: "demo" };
    const mesas = await consumeAvailabilityChanged(get, event(false), notify);
    expect(mesas).toHaveLength(2);
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Las mesas Q1 (1), Q2 (2)"));
  });

  it("queda registrado en el bus y no toca pedidos", async () => {
    const bus = createDomainBus({ logger: { log: vi.fn() } });
    const off = registerCartaConsumers(bus, get);
    const before = JSON.stringify(orders);
    await bus.publish(event(false));
    expect(JSON.stringify(orders)).toBe(before);
    off();
  });
});
