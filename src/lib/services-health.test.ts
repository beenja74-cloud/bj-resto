import { describe, expect, it, vi } from "vitest";
import { probeServices } from "./services-health";

describe("database health", () => {
  it("requires a real ok=true response, not just HTTP 200", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ ok: false }));
    expect((await probeServices("https://example.test", "sb_publishable_test", request)).ok).toBe(
      false,
    );
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("uses opaque keys only as apikey, with no invalid bearer credential", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    expect((await probeServices("https://example.test", "sb_publishable_test", request)).ok).toBe(
      true,
    );
    for (const [, init] of request.mock.calls) {
      const headers = new Headers(init?.headers);
      expect(headers.get("apikey")).toBe("sb_publishable_test");
      expect(headers.has("Authorization")).toBe(false);
    }
  });
  it("returns a bounded failure without retrying when the server is unreachable", async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    expect((await probeServices("https://example.test", "test", request)).database).toBe(
      "unreachable",
    );
    expect(request).toHaveBeenCalledTimes(2);
  });
});
