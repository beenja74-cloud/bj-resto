const knownNonStagingProjectRef = "nvbrgayfxauqbzwhynmb";

export function validateQaStagingTarget(url, expectedRef) {
  if (!url) throw new Error("Falta TEST_SUPABASE_URL del proyecto de staging");
  if (!expectedRef)
    throw new Error("Falta TEST_STAGING_PROJECT_REF; no se ejecutarán pruebas remotas");
  if (!/^[a-z0-9]{20}$/.test(expectedRef)) {
    throw new Error(
      "TEST_STAGING_PROJECT_REF debe ser el ref de proyecto Supabase de 20 caracteres",
    );
  }

  let host;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") throw new Error("HTTPS_REQUIRED");
    host = parsed.hostname.toLowerCase();
  } catch {
    throw new Error("TEST_SUPABASE_URL debe ser una URL HTTPS válida");
  }
  const match = host.match(/^([a-z0-9]{20})\.supabase\.co$/);
  if (!match)
    throw new Error("QA remoto sólo admite la URL estándar de un proyecto Supabase dedicado");
  const actualRef = match[1];
  if (actualRef === knownNonStagingProjectRef) {
    throw new Error(
      "Destino bloqueado: RESTO-SAAS es el proyecto remoto no confirmado como staging",
    );
  }
  if (actualRef !== expectedRef) {
    throw new Error("El ref de TEST_SUPABASE_URL no coincide con TEST_STAGING_PROJECT_REF");
  }
  return actualRef;
}
