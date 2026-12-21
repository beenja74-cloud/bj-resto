/** Local transport only. Never proxy LAN requests through the cloud. */
export function bridgeEndpoint(value: string | null): string {
  if (!value?.trim())
    throw new Error(
      "Configura el puente local de impresión; el puerto 9100 no recibe peticiones del navegador.",
    );
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("La dirección del puente no es válida.");
  }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== "https:" && !(loopback && url.protocol === "http:"))
  ) {
    throw new Error("Usa un puente HTTPS con certificado confiable, sin claves en la dirección.");
  }
  return url.href;
}

export async function sendNetworkPrint(input: {
  bridgeUrl: string | null;
  token: string;
  host: string | null;
  port: number;
  data: string;
}): Promise<void> {
  const endpoint = bridgeEndpoint(input.bridgeUrl);
  if (!input.token.trim()) throw new Error("Vincula este equipo con la clave del puente local.");
  if (!input.host || !Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
    throw new Error("Revisa la IP y el puerto de la impresora.");
  }
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${input.token.trim()}` },
    body: JSON.stringify({
      host: input.host,
      port: input.port,
      encoding: "base64",
      data: input.data,
    }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
    credentials: "omit",
  }).catch(() => {
    throw new Error(
      "El puente local no respondió. Revisa WiFi, certificado y permisos de red local; confirma el papel antes de reimprimir.",
    );
  });
  if (!res.ok)
    throw new Error(
      res.status === 401
        ? "La clave del puente no es válida."
        : `El puente rechazó la impresión (${res.status}). Confirma el papel antes de reimprimir.`,
    );
}
