import { performance } from "node:perf_hooks";

const url = process.env.SUPABASE_URL ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
const key =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
const branches = (process.env.MONITOR_BRANCHES ?? "demo-qa-uno-69397d62,demo-qa-dos-5ce74ba1")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);
const concurrency = Math.max(1, Math.min(Number(process.env.MONITOR_CONCURRENCY ?? 12), 40));
const timeoutMs = Math.max(500, Math.min(Number(process.env.MONITOR_TIMEOUT_MS ?? 5000), 15000));

const headers = { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" };
const checks = [
  ["mesas", "restaurant_tables?select=id,code,status&limit=100"],
  ["carta", "menu_items?select=id,name,price,available&limit=100"],
  ["categorias", "menu_categories?select=id,name&limit=100"],
];

async function request(branch, label, path) {
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${url}/rest/v1/${path}`, {
      headers: { ...headers, "x-pos-sucursal": branch, "x-pos-device": "saas-daily-monitor" },
      signal: controller.signal,
    });
    const body = await response.text();
    const durationMs = Math.round(performance.now() - started);
    let data = null;
    try {
      data = JSON.parse(body);
    } catch {
      /* respuesta no JSON */
    }
    return {
      branch,
      check: label,
      ok: response.ok,
      status: response.status,
      durationMs,
      rows: Array.isArray(data) ? data.length : null,
      error: response.ok ? null : String(data?.message ?? body).slice(0, 500),
    };
  } catch (error) {
    return {
      branch,
      check: label,
      ok: false,
      status: 0,
      durationMs: Math.round(performance.now() - started),
      rows: null,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

const jobs = [];
for (const branch of branches) {
  for (const [label, path] of checks) {
    for (let i = 0; i < concurrency; i += 1) jobs.push(() => request(branch, label, path));
  }
}
const results = [];
for (let i = 0; i < jobs.length; i += concurrency) {
  results.push(...(await Promise.all(jobs.slice(i, i + concurrency).map((job) => job()))));
}
const failures = results.filter((r) => !r.ok);
const slow = results.filter((r) => r.ok && r.durationMs > 2000);
const durations = results.map((r) => r.durationMs).sort((a, b) => a - b);
const percentile = (p) =>
  durations.length
    ? durations[Math.min(durations.length - 1, Math.floor(durations.length * p))]
    : null;
const summary = {
  passed: failures.length === 0,
  checkedAt: new Date().toISOString(),
  branches,
  concurrency,
  totalRequests: results.length,
  failures: failures.length,
  slowRequests: slow.length,
  p50Ms: percentile(0.5),
  p95Ms: percentile(0.95),
  maxMs: durations.at(-1) ?? null,
};
console.log(
  JSON.stringify({ summary, failures: failures.slice(0, 30), slow: slow.slice(0, 30) }, null, 2),
);
if (failures.length > 0) process.exitCode = 2;
