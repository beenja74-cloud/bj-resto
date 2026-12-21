/** Shares concurrent probes and spaces recovery attempts; contains no browser/server dependencies. */
export function createConnectionProbe<T>(options: {
  check: () => Promise<T>;
  healthy: (result: T) => boolean;
  now?: () => number;
  successMs?: number;
}) {
  const now = options.now ?? Date.now;
  let inflight: Promise<T> | null = null;
  let cached: { result: T; until: number } | null = null;
  let failures = 0;
  let retryAt = 0;
  return {
    run(): Promise<T> {
      if (inflight) return inflight;
      if (cached && now() < cached.until) return Promise.resolve(cached.result);
      inflight = Promise.resolve()
        .then(options.check)
        .then((result) => {
          failures = options.healthy(result) ? 0 : failures + 1;
          const delay =
            failures === 0
              ? (options.successMs ?? 30_000)
              : Math.min(120_000, 5_000 * 2 ** Math.min(failures - 1, 5));
          retryAt = now() + delay;
          cached = { result, until: retryAt };
          return result;
        })
        .finally(() => {
          inflight = null;
        });
      return inflight;
    },
    delay(): number {
      return Math.max(0, retryAt - now());
    },
  };
}
