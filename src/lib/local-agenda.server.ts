/** Only allowlisted public RPCs; no service credentials or private data. */
export async function publicAgendaRpc(
  name: "local_agenda_publica" | "local_reserva_solicitar",
  args: Record<string, unknown>,
) {
  const url = process.env["SUPABASE_URL"] ?? "https://nvbrgayfxauqbzwhynmb.supabase.co";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "sb_publishable_x_g828KCHf_AIfKpyM9tWQ_gdtc6Ls7";
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers["Authorization"] = `Bearer ${key}`;
  try {
    const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers,
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok)
      return {
        ok: false as const,
        error:
          response.status === 404
            ? "El local todavía no tiene habilitada la agenda y las reservas."
            : "No pudimos completar la solicitud. Intenta nuevamente o consulta al local.",
      };
    return { ok: true as const, data: (await response.json()) as unknown };
  } catch {
    return {
      ok: false as const,
      error: "No hay conexión con el local. No se ha registrado ninguna reserva.",
    };
  }
}
