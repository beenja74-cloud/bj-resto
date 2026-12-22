import { z } from "zod";

/**
 * Contrato del coordinador offline común (Fase 3).
 * Comando versionado por motor: persiste ANTES de reflejarse como pendiente,
 * nunca se reasigna de sucursal y el "una vez" depende de la idempotencia del
 * servidor (pos_checkout / pos_order_line_create), no de este cliente.
 */
export const offlineCommandKindSchema = z.enum(["kitchen", "checkout", "insert", "update", "rpc"]);
export type OfflineCommandKind = z.infer<typeof offlineCommandKindSchema>;

/** Motor dueño del comando. Desconocidos se conservan como "legacy". */
export const offlineMotorSchema = z.enum([
  "garzonaje",
  "pedidos",
  "cocina",
  "carta",
  "caja",
  "inventario",
  "legacy",
]);
export type OfflineMotor = z.infer<typeof offlineMotorSchema>;

export const offlineCommandEnvelopeSchema = z.object({
  /** UUID estable del comando (idempotencia de transporte). */
  commandId: z.string().uuid(),
  /** Versión del esquema del payload. */
  schemaVersion: z.number().int().positive().default(1),
  kind: offlineCommandKindSchema,
  motor: offlineMotorSchema.default("legacy"),
  /** Clave idempotente de negocio cuando el motor la define (cobros, líneas). */
  idempotencyKey: z.string().min(1).optional(),
  /** Sucursal capturada al crear; jamás se reescribe al cambiar de local. */
  sucursalSlug: z.string().min(1).nullable(),
  /** Secuencia por agregado (mesa/pedido) para ordenar sólo lo dependiente. */
  sequence: z.number().int().nonnegative().optional(),
  aggregateId: z.string().optional(),
  correlationId: z.string().optional(),
  causationId: z.string().optional(),
  at: z.number().finite(),
  tries: z.number().int().nonnegative().default(0),
  nextTry: z.number().finite().default(0),
  blocked: z.boolean().default(false),
  lastError: z.string().nullable().default(null),
});
export type OfflineCommandEnvelope = z.infer<typeof offlineCommandEnvelopeSchema>;

/** Deriva el motor desde el kind para comandos heredados sin motor registrado. */
export function motorForKind(kind: OfflineCommandKind): OfflineMotor {
  switch (kind) {
    case "kitchen":
      return "cocina";
    case "checkout":
      return "caja";
    case "rpc":
      return "pedidos";
    case "insert":
    case "update":
      return "garzonaje";
  }
}

/** Backoff con jitter para fallos transitorios (determinista en tests vía seed). */
export function backoffWithJitter(tries: number, random: () => number = Math.random): number {
  const base = Math.min(120_000, 5_000 * 2 ** Math.max(0, tries - 1));
  return Math.round(base * (0.75 + random() * 0.5));
}
