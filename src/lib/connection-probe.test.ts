import { describe, expect, it, vi } from "vitest";
import { createConnectionProbe } from "./connection-probe";

describe("connection maintenance", () => {
  it("shares simultaneous wakeups and caches a healthy check for 30 seconds", async () => {
    let now = 0;
    const check = vi.fn(async () => true);
    const probe = createConnectionProbe({ check, healthy: Boolean, now: () => now });
    await Promise.all([probe.run(), probe.run(), probe.run()]);
    expect(check).toHaveBeenCalledTimes(1);
    now = 29_999;
    await probe.run();
    expect(check).toHaveBeenCalledTimes(1);
    now = 30_000;
    await probe.run();
    expect(check).toHaveBeenCalledTimes(2);
  });
  it("backs off failed checks up to two minutes instead of a five-second loop", async () => {
    let now = 0;
    const check = vi.fn(async () => false);
    const probe = createConnectionProbe({ check, healthy: Boolean, now: () => now });
    for (const delay of [5_000, 10_000, 20_000, 40_000, 80_000, 120_000, 120_000]) {
      await probe.run();
      expect(probe.delay()).toBe(delay);
      const calls = check.mock.calls.length;
      await probe.run();
      expect(check).toHaveBeenCalledTimes(calls);
      now += delay;
    }
  });
  it("resets the failure delay after recovery", async () => {
    let now = 0;
    const check = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    const probe = createConnectionProbe<boolean>({ check, healthy: Boolean, now: () => now });
    await probe.run();
    now += 5_000;
    await probe.run();
    now += 10_000;
    expect(await probe.run()).toBe(true);
    expect(probe.delay()).toBe(30_000);
  });
});
