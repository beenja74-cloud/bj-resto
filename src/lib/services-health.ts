import { createConnectionProbe } from "./connection-probe";

export async function probeServices(url: string, key: string, request: typeof fetch = fetch) {
  const headers = { apikey: key, "content-type": "application/json" };
  try {
    const [auth, database] = await Promise.all([
      request(`${url}/auth/v1/health`, { headers, signal: AbortSignal.timeout(5000) }),
      request(`${url}/rest/v1/rpc/healthcheck`, {
        method: "POST",
        headers,
        body: "{}",
        signal: AbortSignal.timeout(5000),
      }),
    ]);
    const payload: unknown = await database.json().catch(() => null);
    const databaseOk =
      database.ok &&
      typeof payload === "object" &&
      payload !== null &&
      "ok" in payload &&
      payload.ok === true;
    return {
      ok: auth.ok && databaseOk,
      auth: auth.ok ? "ok" : "degraded",
      database: databaseOk ? "ok" : "degraded",
    };
  } catch {
    return { ok: false, auth: "unreachable", database: "unreachable" };
  }
}

let current: {
  url: string;
  key: string;
  probe: ReturnType<typeof createConnectionProbe<Awaited<ReturnType<typeof probeServices>>>>;
} | null = null;

export function getServicesHealth(url: string, key: string) {
  if (!current || current.url !== url || current.key !== key) {
    current = {
      url,
      key,
      probe: createConnectionProbe({
        check: () => probeServices(url, key),
        healthy: (result) => result.ok,
        successMs: 60_000,
      }),
    };
  }
  return current.probe.run();
}
