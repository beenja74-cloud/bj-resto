/** Browser-safe policy shared by the registrar and regression tests. */
export function refusesOfflineRegistration(input: {
  production: boolean;
  framed: boolean;
  hostname: string;
  search: string;
  delegatedHostname?: string;
}): boolean {
  if (!input.production || input.framed) return true;
  const host = input.hostname.toLowerCase();
  if (input.delegatedHostname && host === input.delegatedHostname.toLowerCase()) return true;
  if (new URLSearchParams(input.search).get("sw") === "off") return true;
  for (const domain of ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"]) {
    if (host === domain || host.endsWith(`.${domain}`)) return true;
  }
  const platformDomain = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host);
  const label = host.split(".")[0] ?? "";
  return (
    platformDomain &&
    (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label))
  );
}
