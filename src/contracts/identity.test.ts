import { describe, expect, it } from "vitest";
import {
  apiErrorContractSchema,
  capabilitySchema,
  domainEventSchema,
  operationIdentitySchema,
  paginationInputSchema,
  paginatedResultSchema,
  viewKeySchema,
} from "@/contracts/identity";
import { z } from "zod";

const TENANT = "11111111-1111-4111-8111-111111111111";
const SUCURSAL = "22222222-2222-4222-8222-222222222222";

describe("contratos de identidad/capacidades (Fase 1)", () => {
  it("acepta una identidad operativa válida con rol y capacidades reales", () => {
    const parsed = operationIdentitySchema.safeParse({
      tenantId: TENANT,
      sucursalId: SUCURSAL,
      sucursalSlug: "cafe-centro",
      actorId: "staff-1",
      role: "garzon",
      views: ["mesas", "caja_propia"],
      capabilities: ["mesas_propias", "cobrar_propias"],
    });
    expect(parsed.success).toBe(true);
  });

  it("rechaza tenant/sucursal no-uuid y capacidades inventadas", () => {
    expect(
      operationIdentitySchema.safeParse({
        tenantId: "cafe-centro",
        sucursalId: SUCURSAL,
        sucursalSlug: "cafe-centro",
      }).success,
    ).toBe(false);
    expect(capabilitySchema.safeParse("cobrar_todo_el_saas").success).toBe(false);
    expect(viewKeySchema.safeParse("superadmin_panel").success).toBe(false);
  });

  it("un rol de plataforma nunca se normaliza a rol operativo", () => {
    const parsed = operationIdentitySchema.safeParse({
      tenantId: TENANT,
      sucursalId: SUCURSAL,
      sucursalSlug: "cafe-centro",
      role: "superadmin",
    });
    expect(parsed.success).toBe(false);
    const platform = operationIdentitySchema.safeParse({
      tenantId: TENANT,
      sucursalId: SUCURSAL,
      sucursalSlug: "cafe-centro",
      platformRole: "superadmin",
      role: "admin",
    });
    expect(platform.success).toBe(true);
  });

  it("paginación acotada y eventos con correlation/causation", () => {
    expect(paginationInputSchema.safeParse({ limit: 999 }).success).toBe(false);
    expect(paginationInputSchema.safeParse({ limit: 50, offset: 0 }).success).toBe(true);
    expect(
      paginatedResultSchema(z.object({ id: z.string() })).safeParse({
        items: [{ id: "1" }],
        total: 1,
        limit: 50,
        offset: 0,
      }).success,
    ).toBe(true);
    expect(
      domainEventSchema.safeParse({
        eventId: "33333333-3333-4333-8333-333333333333",
        type: "pedido.creado",
        motor: "pedidos",
        correlationId: "corr-1",
        causationId: "cmd-1",
        occurredAt: 1000,
      }).success,
    ).toBe(true);
    expect(apiErrorContractSchema.safeParse({ error: "sin permiso" }).success).toBe(true);
  });
});
