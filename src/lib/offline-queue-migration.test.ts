import { describe, expect, it } from "vitest";
import { motorForKind } from "@/contracts/offline";

/**
 * Migración de la cola heredada v3 -> envelope v4 (Fase 3).
 *
 * La hidratación real vive en `restore()` de offline-queue.ts (IndexedDB);
 * aquí se prueba el contrato puro de migración que esa función aplica:
 * commandId = id heredado, schemaVersion por defecto, motor derivado del
 * kind, idempotencyKey recuperada del payload de checkout y sucursalSlug
 * fijado al contexto capturado (nunca reasignado a otro local).
 */

type LegacyOp = {
  id: string;
  kind: "kitchen" | "checkout" | "insert" | "update" | "rpc";
  payload: Record<string, unknown>;
  at: number;
  sucursalSlug?: string | null;
  tries: number;
  lastError: string | null;
  nextTry?: number;
  blocked: boolean;
};

function hydrateLegacy(op: LegacyOp, actualSlug: string | null) {
  return {
    ...op,
    commandId: op.id,
    schemaVersion: 1,
    motor: motorForKind(op.kind),
    idempotencyKey: op.kind === "checkout" ? String(op.payload["idempotencyKey"] ?? "") : undefined,
    sucursalSlug: op.sucursalSlug ?? actualSlug,
    nextTry: op.nextTry ?? 0,
  };
}

const base = { at: 1, tries: 0, lastError: null, blocked: false };

describe("migración cola v3 -> envelope v4", () => {
  it("un cobro heredado conserva payload, commandId e idempotencyKey y deriva motor caja", () => {
    const payload = { tableId: "m1", idempotencyKey: "cobro-2026-001", amount: 12990 };
    const op = hydrateLegacy(
      { id: "op-1", kind: "checkout", payload, sucursalSlug: "cafe-centro", ...base },
      "otra-sucursal",
    );
    expect(op.commandId).toBe("op-1");
    expect(op.schemaVersion).toBe(1);
    expect(op.motor).toBe("caja");
    expect(op.idempotencyKey).toBe("cobro-2026-001");
    expect(op.payload).toEqual(payload);
    // El contexto capturado manda: jamás se reasigna a la sucursal activa nueva.
    expect(op.sucursalSlug).toBe("cafe-centro");
  });

  it("una comanda heredada sin contexto se fija al slug actual y deriva motor cocina", () => {
    const op = hydrateLegacy(
      { id: "op-2", kind: "kitchen", payload: { rows: [] }, ...base },
      "cafe-centro",
    );
    expect(op.motor).toBe("cocina");
    expect(op.sucursalSlug).toBe("cafe-centro");
    expect(op.nextTry).toBe(0);
    expect(op.idempotencyKey).toBeUndefined();
  });

  it("insert/update/rpc heredan motor garzonaje/pedidos según el kind", () => {
    expect(hydrateLegacy({ id: "a", kind: "insert", payload: {}, ...base }, null).motor).toBe(
      "garzonaje",
    );
    expect(hydrateLegacy({ id: "b", kind: "update", payload: {}, ...base }, null).motor).toBe(
      "garzonaje",
    );
    expect(hydrateLegacy({ id: "c", kind: "rpc", payload: {}, ...base }, null).motor).toBe(
      "pedidos",
    );
  });
});
