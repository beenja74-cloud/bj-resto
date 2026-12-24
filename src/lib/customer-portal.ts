import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";

const branchPortalInfoSchema = z.object({
  sucursal_slug: z.string().min(1),
  sucursal_nombre: z.string().min(1),
  restaurante_nombre: z.string().min(1),
  logo_url: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
});

const branchProfileSchema = z.object({
  cliente_id: z.string().uuid(),
  nombre: z.string(),
  sellos: z.coerce.number().int().nonnegative(),
  meta: z.coerce.number().int().positive(),
  premio: z.string(),
  visitas: z.coerce.number().int().nonnegative(),
  total_gastado: z.coerce.number().nonnegative(),
  premios: z.coerce.number().int().nonnegative(),
  ecosistema_tokens: z.coerce.number().int().nonnegative(),
  ultima_visita: z.string().nullable(),
  creado_en: z.string().nullable(),
});

const visitSchema = z.object({
  visita_id: z.string().uuid(),
  creado_en: z.string().nullable(),
  total: z.coerce.number().nonnegative(),
  sellos: z.coerce.number().int().nonnegative(),
  items: z
    .union([z.array(z.unknown()), z.string()])
    .transform((value) => {
      if (typeof value === "string") {
        try {
          return JSON.parse(value) as unknown;
        } catch {
          return [];
        }
      }
      return value;
    })
    .pipe(
      z.array(
        z.object({
          name: z.string().optional(),
          qty: z.coerce.number().optional(),
          total: z.coerce.number().optional(),
        }),
      ),
    ),
});

export type BranchPortalInfo = z.infer<typeof branchPortalInfoSchema>;
export type BranchPortalProfile = z.infer<typeof branchProfileSchema>;
export type BranchPortalVisit = z.infer<typeof visitSchema>;

export interface BranchPortalUser {
  email: string;
  phone: string;
  phoneConfirmed: boolean;
  displayName: string;
}

export interface BranchPortalData {
  branch: BranchPortalInfo | null;
  user: BranchPortalUser | null;
  profile: BranchPortalProfile | null;
  visits: BranchPortalVisit[];
}

const clientsByBranch = new Map<string, SupabaseClient>();

export function sanitizeCustomerBranchSlug(value: string | null | undefined): string | null {
  const slug = value?.trim().toLowerCase() ?? "";
  return /^[a-z0-9](?:[a-z0-9_-]{0,98}[a-z0-9])?$/.test(slug) ? slug : null;
}

export function customerAuthStorageKey(branchSlug: string): string {
  const safeSlug = sanitizeCustomerBranchSlug(branchSlug);
  if (!safeSlug) throw new Error("El enlace del restaurante no es válido.");
  return `bjresto-customer-auth:${safeSlug}`;
}

function clientForBranch(branchSlug: string): SupabaseClient {
  const safeSlug = sanitizeCustomerBranchSlug(branchSlug);
  if (!safeSlug) throw new Error("El enlace del restaurante no es válido.");

  const cached = clientsByBranch.get(safeSlug);
  if (cached) return cached;

  // Cada local guarda su sesión de cliente bajo una clave propia. El UID de
  // Supabase sólo autentica; todas las RPC reciben y validan el slug actual.
  const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
      storageKey: customerAuthStorageKey(safeSlug),
    },
  });
  clientsByBranch.set(safeSlug, client);
  return client;
}

function rows<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  return value == null ? [] : [value as T];
}

/** El callback usa una ruta local fija y mantiene el slug en la allowlist actual. */
export function customerOAuthRedirectUrl(origin: string, branchSlug: string): string {
  const target = new URL("/cliente", origin);
  const safeSlug = sanitizeCustomerBranchSlug(branchSlug);
  if (!safeSlug) throw new Error("El enlace del restaurante no es válido.");
  target.searchParams.set("sucursal", safeSlug);
  return target.toString();
}

function friendlyRpcError(message: string, fallback: string): Error {
  const known: Record<string, string> = {
    AUTH_REQUIRED: "Vuelve a iniciar sesión con Google.",
    VERIFIED_GOOGLE_EMAIL_REQUIRED: "Confirma tu correo de Google antes de continuar.",
    VERIFIED_PHONE_REQUIRED: "Primero verifica tu teléfono con el código SMS.",
    VERIFIED_PHONE_INVALID: "El teléfono verificado no tiene un formato válido.",
    CUSTOMER_RECORD_ALREADY_CLAIMED: "Esta ficha ya está vinculada a otra cuenta.",
    CUSTOMER_ALREADY_LINKED_TO_DIFFERENT_PHONE:
      "Tu cuenta ya está asociada a otro teléfono en este local.",
    LOYALTY_CONSENT_REQUIRED: "Acepta las condiciones del Club para vincular tu ficha.",
    BRANCH_PORTAL_UNAVAILABLE: "El portal de este local aún no está disponible.",
  };
  const code = Object.keys(known).find((candidate) => message.includes(candidate));
  if (code) return new Error(known[code]);
  if (/does not exist|schema cache/i.test(message)) {
    return new Error("El portal de este local aún no está habilitado. Inténtalo más tarde.");
  }
  return new Error(fallback);
}

export async function signInCustomerWithGoogle(branchSlug: string): Promise<void> {
  const { error } = await clientForBranch(branchSlug).auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: customerOAuthRedirectUrl(window.location.origin, branchSlug) },
  });
  if (error) throw new Error("No se pudo iniciar el acceso con Google. Inténtalo nuevamente.");
}

export async function loadBranchCustomerPortal(branchSlug: string): Promise<BranchPortalData> {
  const safeSlug = sanitizeCustomerBranchSlug(branchSlug);
  if (!safeSlug) throw new Error("El enlace del restaurante no es válido.");
  const client = clientForBranch(safeSlug);

  const { data: branchData, error: branchError } = await client.rpc("customer_branch_portal_info", {
    p_sucursal_slug: safeSlug,
  });
  if (branchError) {
    throw friendlyRpcError(branchError.message, "No se pudo cargar la información de este local.");
  }
  const parsedBranch = branchPortalInfoSchema.safeParse(rows<unknown>(branchData)[0]);
  const branch = parsedBranch.success ? parsedBranch.data : null;
  if (!branch) return { branch: null, user: null, profile: null, visits: [] };

  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw new Error("No se pudo verificar la sesión de cliente.");
  if (!sessionData.session) return { branch, user: null, profile: null, visits: [] };

  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) throw new Error("No se pudo verificar la sesión de cliente.");
  const user = userData.user;
  const userView: BranchPortalUser = {
    email: user.email ?? "",
    phone: user.phone ?? "",
    phoneConfirmed: Boolean(user.phone_confirmed_at),
    displayName:
      (typeof user.user_metadata?.["full_name"] === "string" && user.user_metadata["full_name"]) ||
      (typeof user.user_metadata?.["name"] === "string" && user.user_metadata["name"]) ||
      "",
  };

  const { data: profileData, error: profileError } = await client.rpc(
    "customer_branch_portal_profile",
    { p_sucursal_slug: safeSlug },
  );
  if (profileError) {
    throw friendlyRpcError(profileError.message, "No se pudo cargar tu Club en este local.");
  }
  const parsedProfile = z.array(branchProfileSchema).safeParse(rows<unknown>(profileData));
  if (!parsedProfile.success) throw new Error("La respuesta del perfil del local no es válida.");
  const profile = parsedProfile.data[0] ?? null;

  if (!profile) return { branch, user: userView, profile: null, visits: [] };

  const { data: visitsData, error: visitsError } = await client.rpc(
    "customer_branch_portal_visits",
    { p_sucursal_slug: safeSlug, p_limit: 20 },
  );
  if (visitsError) {
    throw friendlyRpcError(visitsError.message, "No se pudo cargar el historial de visitas.");
  }
  const parsedVisits = z.array(visitSchema).safeParse(rows<unknown>(visitsData));
  if (!parsedVisits.success) throw new Error("La respuesta del historial no es válida.");

  return { branch, user: userView, profile, visits: parsedVisits.data };
}

function normalizeE164(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!trimmed.startsWith("+") || digits.length < 8 || digits.length > 15) {
    throw new Error("Ingresa tu teléfono con código de país, por ejemplo +56 9 1234 5678.");
  }
  return `+${digits}`;
}

export async function startCustomerPhoneVerification(
  branchSlug: string,
  phone: string,
): Promise<string> {
  const normalizedPhone = normalizeE164(phone);
  const { error } = await clientForBranch(branchSlug).auth.updateUser({ phone: normalizedPhone });
  if (error) {
    throw friendlyRpcError(
      error.message,
      "No se pudo enviar el código. Revisa el número e inténtalo otra vez.",
    );
  }
  return normalizedPhone;
}

export async function verifyCustomerPhoneOtp(
  branchSlug: string,
  phone: string,
  token: string,
): Promise<void> {
  const normalizedPhone = normalizeE164(phone);
  const cleanToken = token.replace(/\s/g, "");
  if (!/^\d{4,10}$/.test(cleanToken)) throw new Error("Escribe el código SMS recibido.");
  const { error } = await clientForBranch(branchSlug).auth.verifyOtp({
    phone: normalizedPhone,
    token: cleanToken,
    type: "phone_change",
  });
  if (error) throw new Error("El código SMS no es válido o venció. Solicita uno nuevo.");
}

export async function linkVerifiedCustomerToBranch(
  branchSlug: string,
  name: string,
): Promise<void> {
  const safeSlug = sanitizeCustomerBranchSlug(branchSlug);
  if (!safeSlug) throw new Error("El enlace del restaurante no es válido.");
  const { error } = await clientForBranch(safeSlug).rpc(
    "customer_branch_portal_link_verified_phone",
    {
      p_sucursal_slug: safeSlug,
      p_nombre: name.trim(),
      p_accept_loyalty: true,
    },
  );
  if (error) throw friendlyRpcError(error.message, "No se pudo vincular tu ficha a este local.");
}

export async function signOutCustomer(branchSlug: string): Promise<void> {
  const { error } = await clientForBranch(branchSlug).auth.signOut({ scope: "local" });
  if (error) throw new Error("No se pudo cerrar la sesión de este local.");
}
