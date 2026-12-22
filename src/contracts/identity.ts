import { z } from "zod";

/**
 * Contratos runtime de identidad, capacidades, paginación y eventos (Fase 1).
 *
 * Estos schemas describen la FORMA que cruza la frontera UI <-> servidor.
 * Nunca conceden acceso: la autorización real sigue en RPCs/RLS de Supabase
 * y en `can()` de `src/lib/access.ts` (ver AGENTS.md). Los enums de rol/vista/
 * capacidad espejan los tipos existentes de `access.ts`; si cambian allá,
 * este contrato debe actualizarse en el mismo cambio y con su test.
 */

/** Rol operativo de tenant (espejo de `AppRole` en src/lib/access.ts). */
export const appRoleSchema = z.enum(["admin", "encargado", "garzon", "cocina"]);
export type AppRoleContract = z.infer<typeof appRoleSchema>;

/** Rol de plataforma SaaS; jamás se normaliza a rol operativo. */
export const platformRoleSchema = z.enum(["superadmin", "dueno", "operador"]);
export type PlatformRoleContract = z.infer<typeof platformRoleSchema>;

/** Vistas operativas (espejo de `ViewKey` en src/lib/access.ts). */
export const viewKeySchema = z.enum([
  "mesas",
  "caja",
  "caja_propia",
  "cocina",
  "inventario",
  "inventario_ver",
  "menu",
  "carta",
  "propinas",
  "premios",
  "cortes",
  "dashboard",
  "finanzas_sucursal",
  "impresoras",
  "logs",
]);
export type ViewKeyContract = z.infer<typeof viewKeySchema>;

/** Capacidades sensibles (espejo de `Capability` en src/lib/access.ts). */
export const capabilitySchema = z.enum([
  "equipo",
  "menu_editar",
  "finanzas_sucursal",
  "cobrar_todas",
  "cobrar_propias",
  "anular",
  "descuentos",
  "aprobar_descuentos",
  "caja_arqueo",
  "inventario_editar",
  "inventario_ver",
  "mesas_crear",
  "mesas_todas",
  "mesas_propias",
  "cocina",
  "impresoras",
  "logs",
]);
export type CapabilityContract = z.infer<typeof capabilitySchema>;

/**
 * Identidad operativa validada en servidor (pos_scope_operativo + sesión).
 * El navegador puede transportarla, pero no fabricarla como autorización:
 * tenant/sucursal siempre se resuelven server-side (`resolvePosScope`).
 */
export const operationIdentitySchema = z.object({
  tenantId: z.string().uuid(),
  sucursalId: z.string().uuid(),
  sucursalSlug: z.string().trim().min(1).max(120),
  actorId: z.string().min(1).max(200).optional(),
  role: appRoleSchema.optional(),
  platformRole: platformRoleSchema.optional(),
  views: z.array(viewKeySchema).max(32).optional(),
  capabilities: z.array(capabilitySchema).max(32).optional(),
});
export type OperationIdentity = z.infer<typeof operationIdentitySchema>;

/** Paginación acotada compartida por listados entre UI y servidor. */
export const paginationInputSchema = z.object({
  limit: z.number().int().min(1).max(200).default(50),
  offset: z.number().int().min(0).default(0),
});
export type PaginationInput = z.infer<typeof paginationInputSchema>;

export const paginatedResultSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    items: z.array(itemSchema),
    total: z.number().int().nonnegative(),
    limit: z.number().int().min(1).max(200),
    offset: z.number().int().nonnegative(),
  });

/** Evento durable mínimo entre motores (se publica vía outbox, no en memoria). */
export const domainEventSchema = z.object({
  eventId: z.string().uuid(),
  type: z.string().trim().min(1).max(120),
  motor: z.enum(["garzonaje", "pedidos", "cocina", "carta", "caja", "inventario", "legacy"]),
  tenantId: z.string().uuid().optional(),
  sucursalId: z.string().uuid().optional(),
  sucursalSlug: z.string().trim().min(1).max(120).nullable().optional(),
  aggregateId: z.string().min(1).max(200).optional(),
  correlationId: z.string().min(1).max(200).optional(),
  causationId: z.string().min(1).max(200).optional(),
  occurredAt: z.number().finite(),
  schemaVersion: z.number().int().positive().default(1),
});
export type DomainEvent = z.infer<typeof domainEventSchema>;

/** Error de API normalizado; espejo extendido de `apiErrorSchema` (pos.ts). */
export const apiErrorContractSchema = z.object({
  error: z.string().min(1),
  code: z.string().trim().min(1).max(80).optional(),
  correlationId: z.string().min(1).max(200).optional(),
});
export type ApiErrorContract = z.infer<typeof apiErrorContractSchema>;
