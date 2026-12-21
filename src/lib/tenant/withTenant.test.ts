import { beforeEach, describe, expect, it, vi } from "vitest";
import { withTenant } from "@/lib/tenant/withTenant";

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: vi.fn(), from: vi.fn() },
}));

describe("withTenant", () => {
  beforeEach(() => vi.clearAllMocks());

  it("falla cerrado si no puede resolver el contexto canónico", async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    vi.mocked(supabaseAdmin.rpc).mockResolvedValue({
      data: null,
      error: { message: "function unavailable" },
    } as never);
    const handler = vi.fn();
    const response = await withTenant(handler, { accion: "cobrar" })({
      request: new Request("https://example.test/api", {
        headers: { "x-pos-token": "qa-token", "x-pos-sucursal": "local-a" },
      }),
    });

    expect(response.status).toBe(503);
    expect(handler).not.toHaveBeenCalled();
    expect(supabaseAdmin.rpc).toHaveBeenCalledWith("pos_api_contexto", {
      p_token: "qa-token",
      p_sucursal: "local-a",
      p_action: "cobrar",
    });
  });

  it("rechaza una sucursal distinta de la resuelta por la base", async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    vi.mocked(supabaseAdmin.rpc).mockResolvedValue({
      data: {
        staff_id: "staff-a",
        name: "QA",
        role: "encargado",
        sucursal_id: "branch-a",
        sucursal_slug: "local-a",
      },
      error: null,
    } as never);
    const handler = vi.fn();
    const response = await withTenant(handler)({
      request: new Request("https://example.test/api", {
        headers: { "x-pos-token": "qa-token", "x-pos-sucursal": "local-b" },
      }),
    });

    expect(response.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it("entrega tenant y sucursal obtenidos desde el servidor al handler", async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    vi.mocked(supabaseAdmin.rpc).mockResolvedValue({
      data: {
        staff_id: "staff-a",
        name: "QA",
        role: "encargado",
        sucursal_id: "branch-a",
        sucursal_slug: "local-a",
      },
      error: null,
    } as never);
    const maybeSingle = vi.fn().mockResolvedValue({
      data: { restaurante_id: "tenant-a" },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    vi.mocked(supabaseAdmin.from).mockReturnValue({ select } as never);
    const handler = vi.fn().mockResolvedValue(new Response("ok"));

    const response = await withTenant(handler)({
      request: new Request("https://example.test/api", {
        headers: { "x-pos-token": "qa-token", "x-pos-sucursal": "local-a" },
      }),
    });

    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-a", sucursalId: "branch-a" }),
      expect.any(Request),
    );
    expect(supabaseAdmin.from).toHaveBeenCalledWith("saas_sucursales");
    expect(eq).toHaveBeenCalledWith("id", "branch-a");
  });
});
