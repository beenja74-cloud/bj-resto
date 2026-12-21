import { beforeEach, describe, expect, it, vi } from "vitest";
import { PosScopeUnavailableError, resolvePosScope } from "@/lib/tenant/pos-scope";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: vi.fn() },
}));

describe("resolvePosScope", () => {
  beforeEach(() => vi.clearAllMocks());

  it("devuelve solo el tenant/sucursal que resolvió el servidor", async () => {
    const { supabase } = await import("@/integrations/supabase/client");
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: [{ tenant_id: "tenant-bdm", sucursal_id: "branch-bdm", sucursal_slug: "bdm-lounge" }],
      error: null,
    } as never);

    await expect(resolvePosScope()).resolves.toEqual({
      tenantId: "tenant-bdm",
      sucursalId: "branch-bdm",
      sucursalSlug: "bdm-lounge",
    });
    expect(supabase.rpc).toHaveBeenCalledWith("pos_scope_operativo");
  });

  it("falla cerrado cuando el servidor rechaza el scope (inactiva/archivada/no autorizada)", async () => {
    const { supabase } = await import("@/integrations/supabase/client");
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: null,
      error: { message: "SUCURSAL_NO_OPERATIVA" },
    } as never);

    await expect(resolvePosScope()).rejects.toBeInstanceOf(PosScopeUnavailableError);
  });

  it("no acepta un scope incompleto ni intenta inferir IDs del cliente", async () => {
    const { supabase } = await import("@/integrations/supabase/client");
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: [{ tenant_id: "tenant-bdm", sucursal_id: "branch-bdm" }],
      error: null,
    } as never);

    await expect(resolvePosScope()).rejects.toBeInstanceOf(PosScopeUnavailableError);
  });
});
