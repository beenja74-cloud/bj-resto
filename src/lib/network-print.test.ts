import { afterEach, describe, expect, it, vi } from "vitest";
import { bridgeEndpoint, sendNetworkPrint } from "./network-print";

afterEach(() => vi.unstubAllGlobals());
describe("LAN printing", () => {
  it("requires a secure bridge, never raw TCP or credentials in URLs", () => {
    expect(() => bridgeEndpoint(null)).toThrow();
    expect(() => bridgeEndpoint("http://192.168.1.100:9100")).toThrow();
    expect(() => bridgeEndpoint("https://user:secret@printer.local/print")).toThrow();
    expect(bridgeEndpoint("https://printer.local:9443/print")).toBe(
      "https://printer.local:9443/print",
    );
    expect(bridgeEndpoint("http://localhost:9443/print")).toBe("http://localhost:9443/print");
  });
  it("blocks unpaired devices before a network call", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(
      sendNetworkPrint({
        bridgeUrl: "https://printer.local/print",
        token: "",
        host: "192.168.1.100",
        port: 9100,
        data: "SG9sYQ==",
      }),
    ).rejects.toThrow("Vincula");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("sends a bounded authenticated request without cookies or automatic retry", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetcher);
    await sendNetworkPrint({
      bridgeUrl: "https://printer.local/print",
      token: "device-pairing",
      host: "192.168.1.100",
      port: 9100,
      data: "SG9sYQ==",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(
      "https://printer.local/print",
      expect.objectContaining({
        credentials: "omit",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: "Bearer device-pairing" },
      }),
    );
    fetcher.mockRejectedValue(new Error("timeout"));
    await expect(
      sendNetworkPrint({
        bridgeUrl: "https://printer.local/print",
        token: "device-pairing",
        host: "192.168.1.100",
        port: 9100,
        data: "SG9sYQ==",
      }),
    ).rejects.toThrow("confirma el papel");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
