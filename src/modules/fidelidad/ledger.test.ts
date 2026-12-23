import { describe, expect, it } from "vitest";
import {
  applyLedgerEntry,
  LoyaltyDomainError,
  planCheckoutClaim,
  planCheckoutLeaseRelease,
  planEarnReversal,
  planRedemptionCapture,
  planRedemptionRelease,
  planRedemptionReservation,
  type LoyaltyAccountSnapshot,
  type LoyaltyLedgerEntry,
  type RedemptionSnapshot,
  type RewardSnapshot,
  type VerifiedLoyaltyScope,
} from "@/modules/fidelidad/ledger";

const scope: VerifiedLoyaltyScope = {
  tenantId: "tenant-1",
  sucursalId: "branch-1",
  actorId: "actor-1",
};

const account: LoyaltyAccountSnapshot = {
  id: "account-1",
  tenantId: "tenant-1",
  sucursalId: "branch-1",
  status: "active",
  unit: "point",
  available: 100,
  reserved: 0,
};

const reward: RewardSnapshot = {
  id: "reward-1",
  tenantId: "tenant-1",
  sucursalId: "branch-1",
  version: 3,
  unit: "point",
  cost: 30,
  active: true,
  validFrom: null,
  validUntil: null,
};

const operation = (id: string, key = `key-${id}`) => ({
  id,
  idempotencyKey: key,
  occurredAt: "2026-12-23T12:00:00.000Z",
  sourceEventId: null,
});

function reserve() {
  return planRedemptionReservation({
    scope,
    account,
    reward,
    operation: operation("reserve-entry"),
    now: "2026-12-23T12:00:00.000Z",
    redemptionId: "redemption-1",
    expiresAt: "2026-12-24T12:00:00.000Z",
  });
}

function issuedRedemption(): RedemptionSnapshot {
  const planned = reserve();
  return planCheckoutClaim({
    scope,
    redemption: planned.redemption,
    orderId: "order-1",
    leaseUntil: "2026-12-23T12:05:00.000Z",
    now: "2026-12-23T12:00:00.000Z",
  });
}

describe("fidelidad: reserva y captura de canjes", () => {
  it("reserva saldo disponible y luego captura sólo las unidades retenidas", () => {
    const planned = reserve();
    expect(planned.redemption).toMatchObject({
      status: "reserved",
      rewardVersion: 3,
      cost: 30,
      accountId: "account-1",
    });
    expect(planned.ledgerEntry).toMatchObject({
      kind: "redemption_reserve",
      delta: -30,
      reservedDelta: 30,
      sourceId: "redemption-1",
    });

    const held = applyLedgerEntry(account, planned.ledgerEntry);
    expect(held).toEqual({ available: 70, reserved: 30 });

    const issued = planCheckoutClaim({
      scope,
      redemption: planned.redemption,
      orderId: "order-1",
      leaseUntil: "2026-12-23T12:05:00.000Z",
      now: "2026-12-23T12:00:00.000Z",
    });
    expect(issued.status).toBe("issued");

    const captured = planRedemptionCapture({
      scope,
      redemption: issued,
      orderId: "order-1",
      operation: { ...operation("capture-entry"), sourceEventId: "paid-event-1" },
    });
    expect(captured.redemption.status).toBe("consumed");
    expect(captured.redemption.checkoutLeaseUntil).toBeNull();
    expect(captured.ledgerEntry).toMatchObject({
      kind: "redemption_capture",
      delta: 0,
      reservedDelta: -30,
      sourceEventId: "paid-event-1",
    });
    expect(applyLedgerEntry(held, captured.ledgerEntry)).toEqual({ available: 70, reserved: 0 });
  });

  it("libera una reserva cancelada con un asiento compensatorio", () => {
    const planned = reserve();
    const held = applyLedgerEntry(account, planned.ledgerEntry);
    const released = planRedemptionRelease({
      scope,
      redemption: planned.redemption,
      operation: operation("release-entry"),
      terminalStatus: "cancelled",
    });

    expect(released.redemption.status).toBe("cancelled");
    expect(released.ledgerEntry).toMatchObject({
      kind: "redemption_release",
      delta: 30,
      reservedDelta: -30,
    });
    expect(applyLedgerEntry(held, released.ledgerEntry)).toEqual({ available: 100, reserved: 0 });
  });

  it("devuelve el mismo recurso por transición pura y rechaza un token consumido", () => {
    const consumed = planRedemptionCapture({
      scope,
      redemption: issuedRedemption(),
      orderId: "order-1",
      operation: operation("capture-entry"),
    }).redemption;

    expect(() =>
      planCheckoutClaim({
        scope,
        redemption: consumed,
        orderId: "order-2",
        leaseUntil: "2026-12-23T12:05:00.000Z",
        now: "2026-12-23T12:00:00.000Z",
      }),
    ).toThrowError(expect.objectContaining({ code: "TOKEN_ALREADY_USED" }));
  });

  it("sólo devuelve un lease cuando el fallo confirmado coincide con la orden", () => {
    const issued = issuedRedemption();
    expect(
      planCheckoutLeaseRelease({
        scope,
        redemption: issued,
        orderId: "order-1",
        failureConfirmed: true,
      }),
    ).toMatchObject({ status: "reserved", orderId: null, checkoutLeaseUntil: null });

    expect(() =>
      planCheckoutLeaseRelease({
        scope,
        redemption: issued,
        orderId: "order-2",
        failureConfirmed: true,
      }),
    ).toThrowError(expect.objectContaining({ code: "INVALID_STATE_TRANSITION" }));
  });

  it("rechaza saldo insuficiente, recurso de otro Tenant y recompensa vencida", () => {
    expect(() =>
      planRedemptionReservation({
        scope,
        account: { ...account, available: 29 },
        reward,
        operation: operation("insufficient"),
        now: "2026-12-23T12:00:00.000Z",
        redemptionId: "redemption-2",
        expiresAt: null,
      }),
    ).toThrowError(expect.objectContaining({ code: "INSUFFICIENT_BALANCE" }));

    expect(() =>
      planRedemptionReservation({
        scope,
        account,
        reward: { ...reward, tenantId: "tenant-2" },
        operation: operation("cross-tenant"),
        now: "2026-12-23T12:00:00.000Z",
        redemptionId: "redemption-3",
        expiresAt: null,
      }),
    ).toThrowError(expect.objectContaining({ code: "SCOPE_FORBIDDEN" }));

    expect(() =>
      planRedemptionReservation({
        scope,
        account,
        reward: { ...reward, validUntil: "2026-12-23T11:59:59.000Z" },
        operation: operation("expired"),
        now: "2026-12-23T12:00:00.000Z",
        redemptionId: "redemption-4",
        expiresAt: null,
      }),
    ).toThrowError(expect.objectContaining({ code: "REWARD_UNAVAILABLE" }));
  });
});

describe("fidelidad: reversas append-only", () => {
  const original: LoyaltyLedgerEntry = {
    id: "earn-entry-1",
    tenantId: scope.tenantId,
    sucursalId: scope.sucursalId,
    accountId: account.id,
    kind: "earn",
    delta: 80,
    reservedDelta: 0,
    idempotencyKey: "earn:payment-1",
    sourceEventId: "paid-event-1",
    sourceId: "payment-1",
    reversesEntryId: null,
    occurredAt: "2026-12-23T11:00:00.000Z",
  };

  it("crea asientos de reversa parcial ligados al earn sin editar el original", () => {
    const reversal = planEarnReversal({
      scope,
      original,
      amount: 25,
      alreadyReversed: 0,
      operation: { ...operation("reversal-entry-1"), sourceEventId: "refund-event-1" },
    });
    expect(reversal).toMatchObject({
      kind: "reversal",
      delta: -25,
      sourceId: "payment-1",
      reversesEntryId: original.id,
      sourceEventId: "refund-event-1",
    });
    expect(original.delta).toBe(80);
  });

  it("acepta reversas parciales acumuladas hasta el límite, pero no lo excede", () => {
    expect(
      planEarnReversal({
        scope,
        original,
        amount: 30,
        alreadyReversed: 50,
        operation: operation("reversal-entry-2"),
      }).delta,
    ).toBe(-30);

    expect(() =>
      planEarnReversal({
        scope,
        original,
        amount: 31,
        alreadyReversed: 50,
        operation: operation("reversal-entry-3"),
      }),
    ).toThrowError(expect.objectContaining({ code: "REVERSAL_CONFLICT" }));
  });

  it("rechaza usar earn de otro scope como origen de reversa", () => {
    expect(() =>
      planEarnReversal({
        scope,
        original: { ...original, sucursalId: "branch-2" },
        amount: 10,
        alreadyReversed: 0,
        operation: operation("cross-branch-reversal"),
      }),
    ).toThrowError(expect.objectContaining({ code: "SCOPE_FORBIDDEN" }));
  });

  it("hace explícita la política ante saldo negativo por devolución", () => {
    const negative = applyLedgerEntry(
      { available: 5, reserved: 0 },
      { kind: "reversal", delta: -20, reservedDelta: 0 },
      "allow_and_block_future_redemptions",
    );
    expect(negative).toEqual({ available: -15, reserved: 0 });

    expect(() =>
      applyLedgerEntry(
        { available: 5, reserved: 0 },
        { kind: "reversal", delta: -20, reservedDelta: 0 },
        "reject",
      ),
    ).toThrowError(expect.objectContaining({ code: "NEGATIVE_BALANCE_BLOCKED" }));
  });

  it("rechaza deltas reservados inconsistentes", () => {
    expect(() =>
      applyLedgerEntry(
        { available: 50, reserved: 0 },
        { kind: "redemption_reserve", delta: -20, reservedDelta: 10 },
      ),
    ).toThrowError(LoyaltyDomainError);
  });
});
