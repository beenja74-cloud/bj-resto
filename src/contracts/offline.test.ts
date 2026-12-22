import { describe, expect, it } from "vitest";
import { backoffWithJitter, motorForKind, offlineCommandEnvelopeSchema } from "@/contracts/offline";
import {
  checkoutInputSchema,
  mesaCrearInputSchema,
  openOrderInputSchema,
  orderLineCreateInputSchema,
  removeOrderLineInputSchema,
  sectorCrearInputSchema,
  voidPaymentInputSchema,
} from "@/contracts/pos";

describe("contratos POS (firmas reales de migraciones)", () => {
  it("pos_open_order acepta token/mesa/pedido/ticket y rechaza ids no-uuid", () => {
    const mesa = "11111111-1111-4111-8111-111111111111";
    expect(openOrderInputSchema.safeParse({ token: "t", tableId: mesa }).success).toBe(true);
    expect(openOrderInputSchema.safeParse({ token: "t", tableId: "mesa-4" }).success).toBe(false);
  });
  it("pos_order_line_create exige cantidad positiva y clientKey acotada", () => {
    const base = {
      token: "t",
      orderId: "11111111-1111-4111-8111-111111111111",
      itemId: "22222222-2222-4222-8222-222222222222",
      qty: 2,
      clientKey: "linea-1",
    };
    expect(orderLineCreateInputSchema.safeParse(base).success).toBe(true);
    expect(orderLineCreateInputSchema.safeParse({ ...base, qty: 0 }).success).toBe(false);
  });
  it("checkout exige montos enteros >= 0 e idempotencyKey estable", () => {
    const base = {
      token: "t",
      tableId: "11111111-1111-4111-8111-111111111111",
      method: "efectivo",
      discount: 0,
      tip: 500,
      splits: 1,
      charges: [{ method: "efectivo", amount: 12990 }],
      idempotencyKey: "cobro-2026-001",
    };
    expect(checkoutInputSchema.safeParse(base).success).toBe(true);
    expect(checkoutInputSchema.safeParse({ ...base, tip: -1 }).success).toBe(false);
    expect(checkoutInputSchema.safeParse({ ...base, idempotencyKey: "x" }).success).toBe(false);
  });
  it("anulaciones exigen motivo; sector/mesa acotan mesas y sillas", () => {
    expect(
      removeOrderLineInputSchema.safeParse({
        token: "t",
        lineId: "11111111-1111-4111-8111-111111111111",
        reason: "  ",
      }).success,
    ).toBe(false);
    expect(
      voidPaymentInputSchema.safeParse({
        token: "t",
        paymentId: "11111111-1111-4111-8111-111111111111",
        reason: "cobro duplicado",
      }).success,
    ).toBe(true);
    expect(
      sectorCrearInputSchema.safeParse({ nombre: "Terraza", mesas: 61, sillas: 4 }).success,
    ).toBe(false);
    expect(mesaCrearInputSchema.safeParse({ codigo: "A5", sector: null, sillas: 4 }).success).toBe(
      true,
    );
  });
});

describe("envelope offline versionado", () => {
  it("valida commandId uuid, versión y contexto capturado", () => {
    const ok = offlineCommandEnvelopeSchema.safeParse({
      commandId: "11111111-1111-4111-8111-111111111111",
      schemaVersion: 1,
      kind: "checkout",
      motor: "caja",
      sucursalSlug: "cafe-centro",
      at: 1,
      tries: 0,
      nextTry: 0,
      blocked: false,
      lastError: null,
    });
    expect(ok.success).toBe(true);
  });
  it("deriva el motor para comandos heredados y aplica jitter acotado", () => {
    expect(motorForKind("kitchen")).toBe("cocina");
    expect(motorForKind("checkout")).toBe("caja");
    expect(motorForKind("insert")).toBe("garzonaje");
    const v = backoffWithJitter(1, () => 0.5);
    expect(v).toBe(5000);
    expect(backoffWithJitter(10, () => 0)).toBeGreaterThan(0);
    expect(backoffWithJitter(10, () => 1)).toBeLessThanOrEqual(150_000);
  });
});
