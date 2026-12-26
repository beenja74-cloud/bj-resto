import {
  buscarClienteQr,
  fidelidadConfig,
  listarBeneficiosCliente,
  type BeneficioCliente,
  type Cliente,
  type FidelidadConfig,
} from "@/lib/fidelidad";

function urlQr(raw: string): URL | null {
  const value = raw.trim();
  if (!value || !/^(https?:\/\/|\/)/i.test(value)) return null;
  try {
    return new URL(value, "https://qr.invalid");
  } catch {
    return null;
  }
}

export function esQrDeMesa(raw: string) {
  const value = raw.trim();
  if (/^(?:mesa|table)(?:\s+|[:#-]\s*)(?:n[ºo]\s*)?[a-z0-9-]+$/i.test(value)) return true;
  const url = urlQr(value);
  if (!url) return false;
  return (
    ["mesa", "table", "table_id", "tableId"].some((key) => url.searchParams.has(key)) ||
    /\/(?:mesa|table)(?:\/|$)/i.test(url.pathname)
  );
}

export function valorQr(raw: string) {
  const value = raw.trim();
  if (!value) return "";
  const url = urlQr(value);
  if (!url) return value;
  if (esQrDeMesa(value)) return "";
  return (
    url.searchParams.get("telefono")?.trim() ||
    url.searchParams.get("phone")?.trim() ||
    url.searchParams.get("email")?.trim() ||
    ""
  );
}

export function errorQrNoCompatible(raw: string) {
  if (esQrDeMesa(raw)) {
    return "Ese código QR corresponde a una mesa, no a un cliente. Escanea el QR de fidelización o busca por teléfono.";
  }
  if (urlQr(raw) && !valorQr(raw)) {
    return "Este QR no incluye teléfono o correo de cliente. Busca por teléfono o correo.";
  }
  return null;
}

export function fechaActual() {
  return new Intl.DateTimeFormat("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

export async function consultarClienteQr(value: string): Promise<{
  query: string;
  cliente: Cliente | null;
  beneficios: BeneficioCliente[];
  config: FidelidadConfig | null;
  error: string | null;
}> {
  const query = errorQrNoCompatible(value) ? "" : valorQr(value);
  if (!query) return { query, cliente: null, beneficios: [], config: null, error: null };
  const result = await buscarClienteQr(query);
  if (result.error) throw new Error(result.error);
  const cliente = result.clientes[0] ?? null;
  if (!cliente) {
    return {
      query,
      cliente: null,
      beneficios: [],
      config: null,
      error: "No encontramos un cliente con ese QR, teléfono o correo en esta sucursal.",
    };
  }
  const [beneficios, config] = await Promise.all([listarBeneficiosCliente(), fidelidadConfig()]);
  return {
    query,
    cliente,
    beneficios: beneficios.filter((beneficio) => beneficio.activo),
    config,
    error: null,
  };
}
