import { describe, expect, it } from "vitest";
import { queueContextMatches } from "@/lib/offline-queue";

describe("offline queue branch context", () => {
  it("permite reenviar sólo en la misma sucursal", () => {
    expect(queueContextMatches("demo-uno", "demo-uno")).toBe(true);
    expect(queueContextMatches("demo-uno", "demo-dos")).toBe(false);
  });

  it("no considera null y una sucursal como el mismo contexto", () => {
    expect(queueContextMatches(null, "demo-uno")).toBe(false);
    expect(queueContextMatches(undefined, "demo-uno")).toBe(false);
    expect(queueContextMatches(null, null)).toBe(true);
  });
});
