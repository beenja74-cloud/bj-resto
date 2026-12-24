import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";

export const CUSTOMER_LOYALTY_TERMS_VERSION = "cliente-fidelizacion-v1";

/**
 * Sesión de cliente aislada de la sesión compartida que usa el POS/staff.
 * Usa la misma cuenta Supabase, pero otro storage key y nunca envía el token PIN del POS.
 */
export const customerSupabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: "pkce",
    storageKey: "bjresto-customer-auth",
  },
});

const identityRowSchema = z.object({
  customer_id: z.string().uuid(),
  created_at: z.string().min(1),
});

const membershipSchema = z.object({
  membership_id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  business_name: z.string(),
  membership_status: z.enum(["active", "withdrawn", "blocked"]),
  joined_at: z.string().min(1),
});

const membershipListSchema = z.array(membershipSchema);

export type CustomerMembership = z.infer<typeof membershipSchema>;

export interface CustomerPortalData {
  customerId: string;
  email: string;
  memberships: CustomerMembership[];
}

export function sanitizeCustomerBranchSlug(value: string | null | undefined): string | null {
  const slug = value?.trim().toLowerCase() ?? "";
  return /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(slug) ? slug : null;
}

/** El callback vuelve siempre a una ruta local fija; nunca acepta `next` arbitrario. */
export function customerOAuthRedirectUrl(origin: string, branchSlug?: string | null): string {
  const target = new URL("/cliente", origin);
  const safeSlug = sanitizeCustomerBranchSlug(branchSlug);
  if (safeSlug) target.searchParams.set("sucursal", safeSlug);
  return target.toString();
}

function rows<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  return value == null ? [] : [value as T];
}

export async function signInCustomerWithGoogle(branchSlug?: string | null): Promise<void> {
  const { error } = await customerSupabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: customerOAuthRedirectUrl(window.location.origin, branchSlug),
    },
  });
  if (error) throw new Error("No se pudo iniciar el acceso con Google. Inténtalo nuevamente.");
}

/** Confirma el JWT con Auth y enlaza auth.uid() a un customer_id mediante RPC. */
export async function loadCustomerPortal(): Promise<CustomerPortalData | null> {
  const { data: userData, error: userError } = await customerSupabase.auth.getUser();
  if (userError) throw new Error("No se pudo verificar la sesión del cliente.");
  const user = userData.user;
  if (!user) return null;

  const { data: identityData, error: identityError } = await customerSupabase.rpc(
    "customer_identity_get_or_create",
  );
  if (identityError) throw new Error("No se pudo preparar la cuenta de cliente.");

  const identity = identityRowSchema.safeParse(rows<unknown>(identityData)[0]);
  if (!identity.success) throw new Error("La respuesta de la cuenta de cliente no es válida.");

  const { data: membershipData, error: membershipError } = await customerSupabase.rpc(
    "customer_business_memberships_list",
  );
  if (membershipError) throw new Error("No se pudieron cargar los restaurantes vinculados.");

  const memberships = membershipListSchema.safeParse(rows<unknown>(membershipData));
  if (!memberships.success) throw new Error("La respuesta de membresías no es válida.");

  return {
    customerId: identity.data.customer_id,
    email: user.email ?? "",
    memberships: memberships.data,
  };
}

export async function joinCustomerBusiness(branchSlug: string): Promise<void> {
  const safeSlug = sanitizeCustomerBranchSlug(branchSlug);
  if (!safeSlug) throw new Error("El enlace del restaurante no es válido.");

  const { error } = await customerSupabase.rpc("customer_business_membership_join", {
    p_sucursal_slug: safeSlug,
    p_terms_version: CUSTOMER_LOYALTY_TERMS_VERSION,
    p_accept_loyalty: true,
  });
  if (error)
    throw new Error("No se pudo completar la inscripción. Revisa el enlace y vuelve a intentar.");
}

export async function signOutCustomer(): Promise<void> {
  const { error } = await customerSupabase.auth.signOut();
  if (error) throw new Error("No se pudo cerrar la sesión de cliente.");
}
