export type LoyaltyEntryKind =
  | "earn"
  | "redeem"
  | "expire"
  | "adjustment"
  | "reversal"
  | "opening_balance"
  | "redemption_reserve"
  | "redemption_capture"
  | "redemption_release";

export type RedemptionStatus = "reserved" | "issued" | "consumed" | "cancelled" | "expired";
export type LoyaltyUnit = "stamp" | "point";
export type NegativeBalancePolicy = "reject" | "allow_and_block_future_redemptions";

export interface VerifiedLoyaltyScope {
  readonly tenantId: string;
  readonly sucursalId: string;
  readonly actorId: string;
}

export interface LoyaltyAccountSnapshot {
  readonly id: string;
  readonly tenantId: string;
  readonly sucursalId: string;
  readonly status: "active" | "paused" | "closed";
  readonly unit: LoyaltyUnit;
  readonly available: number;
  readonly reserved: number;
}

export interface RewardSnapshot {
  readonly id: string;
  readonly tenantId: string;
  readonly sucursalId: string;
  readonly version: number;
  readonly unit: LoyaltyUnit;
  readonly cost: number;
  readonly active: boolean;
  readonly validFrom: string | null;
  readonly validUntil: string | null;
}

export interface RedemptionSnapshot {
  readonly id: string;
  readonly tenantId: string;
  readonly sucursalId: string;
  readonly accountId: string;
  readonly rewardId: string;
  readonly rewardVersion: number;
  readonly cost: number;
  readonly unit: LoyaltyUnit;
  readonly status: RedemptionStatus;
  readonly orderId: string | null;
  readonly checkoutLeaseUntil: string | null;
  readonly expiresAt: string | null;
}

export interface LoyaltyLedgerEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly sucursalId: string;
  readonly accountId: string;
  readonly kind: LoyaltyEntryKind;
  /** Delta en saldo disponible: positivo acredita y negativo debita. */
  readonly delta: number;
  /** Delta separado para saldo reservado. */
  readonly reservedDelta: number;
  readonly idempotencyKey: string;
  readonly sourceEventId: string | null;
  readonly sourceId: string | null;
  readonly reversesEntryId: string | null;
  readonly occurredAt: string;
}

export interface BalanceSnapshot {
  readonly available: number;
  readonly reserved: number;
}

export type LoyaltyErrorCode =
  | "INVALID_INPUT"
  | "SCOPE_FORBIDDEN"
  | "ACCOUNT_INACTIVE"
  | "REWARD_UNAVAILABLE"
  | "INSUFFICIENT_BALANCE"
  | "INVALID_STATE_TRANSITION"
  | "TOKEN_EXPIRED"
  | "TOKEN_ALREADY_USED"
  | "ORIGIN_NOT_REVERSIBLE"
  | "REVERSAL_CONFLICT"
  | "NEGATIVE_BALANCE_BLOCKED";

export class LoyaltyDomainError extends Error {
  constructor(
    readonly code: LoyaltyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "LoyaltyDomainError";
  }
}

export interface OperationIdentity {
  readonly id: string;
  readonly idempotencyKey: string;
  readonly occurredAt: string;
  readonly sourceEventId?: string | null;
}

function assertPositiveInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new LoyaltyDomainError("INVALID_INPUT", `${field} debe ser un entero positivo`);
  }
}

function assertNonNegativeInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new LoyaltyDomainError("INVALID_INPUT", `${field} debe ser un entero no negativo`);
  }
}

function assertText(value: string, field: string): void {
  if (!value.trim()) throw new LoyaltyDomainError("INVALID_INPUT", `${field} es obligatorio`);
}

function assertTimestamp(value: string, field: string): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed))
    throw new LoyaltyDomainError("INVALID_INPUT", `${field} no es válido`);
  return parsed;
}

function assertScope(
  scope: VerifiedLoyaltyScope,
  entity: { readonly tenantId: string; readonly sucursalId: string },
): void {
  if (scope.tenantId !== entity.tenantId || scope.sucursalId !== entity.sucursalId) {
    throw new LoyaltyDomainError("SCOPE_FORBIDDEN", "El recurso no pertenece al ámbito operativo");
  }
}

function assertOperation(operation: OperationIdentity): void {
  assertText(operation.id, "id");
  assertText(operation.idempotencyKey, "idempotencyKey");
  assertTimestamp(operation.occurredAt, "occurredAt");
}

function entry(
  identity: OperationIdentity,
  scope: VerifiedLoyaltyScope,
  accountId: string,
  kind: LoyaltyEntryKind,
  delta: number,
  reservedDelta: number,
  details: Pick<LoyaltyLedgerEntry, "sourceId" | "reversesEntryId"> = {
    sourceId: null,
    reversesEntryId: null,
  },
): LoyaltyLedgerEntry {
  assertOperation(identity);
  return {
    id: identity.id,
    tenantId: scope.tenantId,
    sucursalId: scope.sucursalId,
    accountId,
    kind,
    delta,
    reservedDelta,
    idempotencyKey: identity.idempotencyKey,
    sourceEventId: identity.sourceEventId ?? null,
    sourceId: details.sourceId,
    reversesEntryId: details.reversesEntryId,
    occurredAt: identity.occurredAt,
  };
}

export function assertAccountUsable(
  account: LoyaltyAccountSnapshot,
  scope: VerifiedLoyaltyScope,
): void {
  assertScope(scope, account);
  if (account.status !== "active") {
    throw new LoyaltyDomainError("ACCOUNT_INACTIVE", "La cuenta de fidelidad no está activa");
  }
  assertNonNegativeInteger(account.reserved, "reserved");
  if (!Number.isSafeInteger(account.available)) {
    throw new LoyaltyDomainError("INVALID_INPUT", "available debe ser un entero seguro");
  }
}

export function planRedemptionReservation(input: {
  readonly scope: VerifiedLoyaltyScope;
  readonly account: LoyaltyAccountSnapshot;
  readonly reward: RewardSnapshot;
  readonly operation: OperationIdentity;
  readonly now: string;
  readonly redemptionId: string;
  readonly expiresAt: string | null;
}): { readonly redemption: RedemptionSnapshot; readonly ledgerEntry: LoyaltyLedgerEntry } {
  const { scope, account, reward, operation } = input;
  assertAccountUsable(account, scope);
  assertScope(scope, reward);
  assertOperation(operation);
  assertPositiveInteger(reward.cost, "cost");
  if (reward.version < 1 || !Number.isSafeInteger(reward.version)) {
    throw new LoyaltyDomainError("INVALID_INPUT", "La versión de la recompensa no es válida");
  }
  if (!reward.active || reward.unit !== account.unit) {
    throw new LoyaltyDomainError("REWARD_UNAVAILABLE", "La recompensa no está disponible");
  }

  const now = assertTimestamp(input.now, "now");
  if (reward.validFrom && now < assertTimestamp(reward.validFrom, "validFrom")) {
    throw new LoyaltyDomainError("REWARD_UNAVAILABLE", "La recompensa aún no está vigente");
  }
  if (reward.validUntil && now >= assertTimestamp(reward.validUntil, "validUntil")) {
    throw new LoyaltyDomainError("REWARD_UNAVAILABLE", "La recompensa ya venció");
  }
  if (account.available < reward.cost) {
    throw new LoyaltyDomainError("INSUFFICIENT_BALANCE", "El saldo disponible es insuficiente");
  }
  assertText(input.redemptionId, "redemptionId");
  if (input.expiresAt && assertTimestamp(input.expiresAt, "expiresAt") <= now) {
    throw new LoyaltyDomainError("INVALID_INPUT", "La reserva debe vencer en el futuro");
  }

  return {
    redemption: {
      id: input.redemptionId,
      tenantId: scope.tenantId,
      sucursalId: scope.sucursalId,
      accountId: account.id,
      rewardId: reward.id,
      rewardVersion: reward.version,
      cost: reward.cost,
      unit: reward.unit,
      status: "reserved",
      orderId: null,
      checkoutLeaseUntil: null,
      expiresAt: input.expiresAt,
    },
    ledgerEntry: entry(
      operation,
      scope,
      account.id,
      "redemption_reserve",
      -reward.cost,
      reward.cost,
      { sourceId: input.redemptionId, reversesEntryId: null },
    ),
  };
}

export function planCheckoutClaim(input: {
  readonly scope: VerifiedLoyaltyScope;
  readonly redemption: RedemptionSnapshot;
  readonly orderId: string;
  readonly leaseUntil: string;
  readonly now: string;
}): RedemptionSnapshot {
  const { scope, redemption } = input;
  assertScope(scope, redemption);
  assertText(input.orderId, "orderId");
  const now = assertTimestamp(input.now, "now");
  const leaseUntil = assertTimestamp(input.leaseUntil, "leaseUntil");
  if (leaseUntil <= now) {
    throw new LoyaltyDomainError("INVALID_INPUT", "El lease de checkout debe vencer en el futuro");
  }
  if (redemption.expiresAt && now >= assertTimestamp(redemption.expiresAt, "expiresAt")) {
    throw new LoyaltyDomainError("TOKEN_EXPIRED", "La recompensa venció");
  }
  if (redemption.status === "consumed") {
    throw new LoyaltyDomainError("TOKEN_ALREADY_USED", "La recompensa ya fue utilizada");
  }
  if (redemption.status !== "reserved") {
    throw new LoyaltyDomainError(
      "INVALID_STATE_TRANSITION",
      "La recompensa no se puede reservar en checkout",
    );
  }
  return {
    ...redemption,
    status: "issued",
    orderId: input.orderId,
    checkoutLeaseUntil: input.leaseUntil,
  };
}

export function planCheckoutLeaseRelease(input: {
  readonly scope: VerifiedLoyaltyScope;
  readonly redemption: RedemptionSnapshot;
  readonly orderId: string;
  readonly failureConfirmed: true;
}): RedemptionSnapshot {
  const { scope, redemption } = input;
  assertScope(scope, redemption);
  if (redemption.status !== "issued" || redemption.orderId !== input.orderId) {
    throw new LoyaltyDomainError(
      "INVALID_STATE_TRANSITION",
      "No existe un lease de checkout coincidente",
    );
  }
  return { ...redemption, status: "reserved", orderId: null, checkoutLeaseUntil: null };
}

export function planRedemptionCapture(input: {
  readonly scope: VerifiedLoyaltyScope;
  readonly redemption: RedemptionSnapshot;
  readonly orderId: string;
  readonly operation: OperationIdentity;
}): { readonly redemption: RedemptionSnapshot; readonly ledgerEntry: LoyaltyLedgerEntry } {
  const { scope, redemption } = input;
  assertScope(scope, redemption);
  assertOperation(input.operation);
  if (redemption.status !== "issued" || redemption.orderId !== input.orderId) {
    throw new LoyaltyDomainError(
      "INVALID_STATE_TRANSITION",
      "El pago no corresponde al lease de esta recompensa",
    );
  }
  return {
    redemption: { ...redemption, status: "consumed", checkoutLeaseUntil: null },
    ledgerEntry: entry(
      input.operation,
      scope,
      redemption.accountId,
      "redemption_capture",
      0,
      -redemption.cost,
      { sourceId: redemption.id, reversesEntryId: null },
    ),
  };
}

export function planRedemptionRelease(input: {
  readonly scope: VerifiedLoyaltyScope;
  readonly redemption: RedemptionSnapshot;
  readonly operation: OperationIdentity;
  readonly terminalStatus: "cancelled" | "expired";
}): { readonly redemption: RedemptionSnapshot; readonly ledgerEntry: LoyaltyLedgerEntry } {
  const { scope, redemption } = input;
  assertScope(scope, redemption);
  assertOperation(input.operation);
  if (redemption.status !== "reserved") {
    throw new LoyaltyDomainError(
      "INVALID_STATE_TRANSITION",
      "Sólo se liberan recompensas sin lease de checkout",
    );
  }
  return {
    redemption: { ...redemption, status: input.terminalStatus },
    ledgerEntry: entry(
      input.operation,
      scope,
      redemption.accountId,
      "redemption_release",
      redemption.cost,
      -redemption.cost,
      { sourceId: redemption.id, reversesEntryId: null },
    ),
  };
}

export function planEarnReversal(input: {
  readonly scope: VerifiedLoyaltyScope;
  readonly original: LoyaltyLedgerEntry;
  readonly amount: number;
  readonly alreadyReversed: number;
  readonly operation: OperationIdentity;
}): LoyaltyLedgerEntry {
  const { scope, original } = input;
  assertScope(scope, original);
  assertOperation(input.operation);
  assertPositiveInteger(input.amount, "amount");
  assertNonNegativeInteger(input.alreadyReversed, "alreadyReversed");
  if (original.kind !== "earn" && original.kind !== "opening_balance") {
    throw new LoyaltyDomainError(
      "ORIGIN_NOT_REVERSIBLE",
      "El asiento de origen no es un otorgamiento reversible",
    );
  }
  if (input.amount + input.alreadyReversed > original.delta || original.delta <= 0) {
    throw new LoyaltyDomainError(
      "REVERSAL_CONFLICT",
      "La reversa acumulada excede el otorgamiento original",
    );
  }
  return entry(input.operation, scope, original.accountId, "reversal", -input.amount, 0, {
    sourceId: original.sourceId,
    reversesEntryId: original.id,
  });
}

export function applyLedgerEntry(
  balance: BalanceSnapshot,
  entryToApply: Pick<LoyaltyLedgerEntry, "kind" | "delta" | "reservedDelta">,
  negativeBalancePolicy: NegativeBalancePolicy = "reject",
): BalanceSnapshot {
  assertNonNegativeInteger(balance.reserved, "reserved balance");
  if (!Number.isSafeInteger(balance.available)) {
    throw new LoyaltyDomainError("INVALID_INPUT", "available balance debe ser entero seguro");
  }
  if (
    !Number.isSafeInteger(entryToApply.delta) ||
    !Number.isSafeInteger(entryToApply.reservedDelta)
  ) {
    throw new LoyaltyDomainError("INVALID_INPUT", "Los deltas deben ser enteros seguros");
  }

  if (
    entryToApply.kind === "redemption_reserve" &&
    (entryToApply.delta >= 0 || entryToApply.reservedDelta !== -entryToApply.delta)
  ) {
    throw new LoyaltyDomainError("INVALID_INPUT", "Asiento de reserva inconsistente");
  }
  if (
    entryToApply.kind === "redemption_capture" &&
    (entryToApply.delta !== 0 || entryToApply.reservedDelta >= 0)
  ) {
    throw new LoyaltyDomainError("INVALID_INPUT", "Asiento de captura inconsistente");
  }
  if (
    entryToApply.kind === "redemption_release" &&
    (entryToApply.delta <= 0 || entryToApply.reservedDelta !== -entryToApply.delta)
  ) {
    throw new LoyaltyDomainError("INVALID_INPUT", "Asiento de liberación inconsistente");
  }

  const next = {
    available: balance.available + entryToApply.delta,
    reserved: balance.reserved + entryToApply.reservedDelta,
  };
  if (!Number.isSafeInteger(next.available) || !Number.isSafeInteger(next.reserved)) {
    throw new LoyaltyDomainError("INVALID_INPUT", "El saldo excede el rango entero seguro");
  }
  if (next.reserved < 0) {
    throw new LoyaltyDomainError(
      "REVERSAL_CONFLICT",
      "No se puede reducir el saldo reservado por debajo de cero",
    );
  }
  if (next.available < 0 && negativeBalancePolicy === "reject") {
    throw new LoyaltyDomainError(
      "NEGATIVE_BALANCE_BLOCKED",
      "La operación produciría un saldo negativo",
    );
  }
  return next;
}
