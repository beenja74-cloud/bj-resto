import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebLockLease } from "@/platform/offline/lease";

/**
 * Lease entre pestañas (Fase 3): con Web Locks disponible, la segunda
 * pestaña no adquiere el lock mientras la primera lo mantiene. Sin Web
 * Locks (SSR/tests sin navigator.locks) se usa el fallback explícito.
 */
describe("lease de drenaje offline", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("segunda pestaña no adquiere el Web Lock mientras la primera drena", async () => {
    const held = new Set<string>();
    const locks = {
      request: vi.fn(
        async (
          name: string,
          _opts: { ifAvailable?: boolean },
          cb: (lock: unknown) => Promise<void> | void,
        ) => {
          if (held.has(name)) {
            await cb(null);
            return;
          }
          held.add(name);
          try {
            await cb({ name });
          } finally {
            held.delete(name);
          }
        },
      ),
    };
    vi.stubGlobal("navigator", { locks, onLine: true });

    const tabA = createWebLockLease("test-drain");
    const tabB = createWebLockLease("test-drain");

    const acquiredA = tabA.acquire();
    // Dar tiempo al registro síncrono del lock en el doble.
    await Promise.resolve();
    const acquiredB = await tabB.acquire();
    expect(acquiredB).toBe(false);

    await tabA.release();
    expect(await acquiredA).toBe(true);

    const tabB2 = createWebLockLease("test-drain");
    const acquiredB2 = tabB2.acquire();
    await Promise.resolve();
    await tabB2.release();
    expect(await acquiredB2).toBe(true);
  });

  it("sin Web Locks ni window degrada a drenaje libre (SSR/tests)", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    const lease = createWebLockLease("test-drain-ssr");
    expect(await lease.acquire()).toBe(true);
    await lease.release();
  });
});
