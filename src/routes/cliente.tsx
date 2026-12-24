import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, Loader2, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  joinCustomerBusiness,
  loadCustomerPortal,
  sanitizeCustomerBranchSlug,
  signInCustomerWithGoogle,
  signOutCustomer,
  type CustomerPortalData,
} from "@/lib/customer-portal";

export const Route = createFileRoute("/cliente")({
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Portal de clientes · BJresto" },
      {
        name: "description",
        content: "Accede con Google a tus restaurantes y programas de fidelización BJresto.",
      },
    ],
  }),
  component: CustomerPortalPage,
});

function CustomerPortalPage() {
  const [portal, setPortal] = useState<CustomerPortalData | null>(null);
  const [branchSlug, setBranchSlug] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshPortal() {
    const data = await loadCustomerPortal();
    setPortal(data);
    return data;
  }

  useEffect(() => {
    const querySlug = new URLSearchParams(window.location.search).get("sucursal");
    setBranchSlug(sanitizeCustomerBranchSlug(querySlug));
    let active = true;

    void loadCustomerPortal()
      .then((data) => {
        if (active) setPortal(data);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "No se pudo cargar el portal. Inténtalo nuevamente.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleGoogleSignIn() {
    setBusy(true);
    setError(null);
    try {
      await signInCustomerWithGoogle(branchSlug);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "No se pudo iniciar el acceso con Google.",
      );
      setBusy(false);
    }
  }

  async function handleJoinBusiness() {
    if (!branchSlug || !acceptedTerms || busy) return;
    setBusy(true);
    setError(null);
    try {
      await joinCustomerBusiness(branchSlug);
      await refreshPortal();
      setAcceptedTerms(false);
      setBranchSlug(null);
      window.history.replaceState(window.history.state, "", "/cliente");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "No se pudo completar la inscripción. Inténtalo nuevamente.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    setError(null);
    try {
      await signOutCustomer();
      setPortal(null);
      setAcceptedTerms(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo cerrar la sesión.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-canvas px-5 py-10 text-ink sm:px-8">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <Link to="/" className="font-display text-lg font-bold" aria-label="BJresto, inicio">
            BJresto
          </Link>
          <Link to="/privacidad" className="text-xs font-semibold underline underline-offset-2">
            Privacidad
          </Link>
        </header>

        <section className="rounded-3xl border-2 border-ink bg-card p-6 shadow-[6px_6px_0_0_var(--color-ink)] sm:p-9">
          <div className="mb-6 grid size-12 place-items-center rounded-2xl border-2 border-ink bg-lime">
            <UserRound className="size-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-bold">Tu portal de cliente</h1>
          <p className="mt-2 max-w-prose text-sm leading-6 text-ink/70">
            Usa una sola cuenta para participar en restaurantes BJresto. Cada negocio administra su
            propio programa; tus vínculos no dan acceso a tus datos a otros restaurantes.
          </p>

          {loading ? (
            <div className="mt-8 flex items-center gap-2 text-sm text-ink/65" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Verificando tu sesión…
            </div>
          ) : portal ? (
            <div className="mt-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-ink/15 bg-canvas p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink/55">
                    Sesión verificada
                  </p>
                  <p className="mt-1 break-all text-sm font-semibold">
                    {portal.email || "Cuenta Google"}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleSignOut()}
                >
                  <LogOut className="mr-2 size-4" aria-hidden="true" />
                  Cerrar sesión
                </Button>
              </div>

              {branchSlug ? (
                <div className="rounded-2xl border-2 border-ink bg-butter/40 p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <Building2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                    <div>
                      <h2 className="font-display text-lg font-bold">Vincular un restaurante</h2>
                      <p className="mt-1 text-sm text-ink/70">
                        El enlace corresponde al local <strong>{branchSlug}</strong>. Al confirmar,
                        tu cuenta quedará asociada al programa de fidelización de ese negocio. Si ya
                        participas en él, se conservará una sola membresía.
                      </p>
                    </div>
                  </div>
                  <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-5">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-ink"
                      checked={acceptedTerms}
                      onChange={(event) => setAcceptedTerms(event.currentTarget.checked)}
                      disabled={busy}
                    />
                    <span>
                      Acepto participar en el programa de fidelización de este negocio. La
                      inscripción no activa por sí sola permisos para publicidad ni autoriza a otros
                      restaurantes a ver mis compras. Más información en la página de{" "}
                      <Link to="/privacidad" className="font-semibold underline underline-offset-2">
                        privacidad
                      </Link>
                      .
                    </span>
                  </label>
                  <Button
                    type="button"
                    className="mt-4 w-full sm:w-auto"
                    disabled={!acceptedTerms || busy}
                    onClick={() => void handleJoinBusiness()}
                  >
                    {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                    Confirmar inscripción
                  </Button>
                </div>
              ) : null}

              <div>
                <h2 className="font-display text-xl font-bold">Tus restaurantes</h2>
                {portal.memberships.length ? (
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {portal.memberships.map((membership) => (
                      <li
                        key={membership.membership_id}
                        className="rounded-2xl border-2 border-ink/15 bg-canvas p-4"
                      >
                        <div className="flex items-start gap-3">
                          <Building2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="break-words font-semibold">{membership.business_name}</p>
                            <p className="mt-1 text-xs text-ink/60">
                              Vinculado desde{" "}
                              {new Date(membership.joined_at).toLocaleDateString("es-CL")}
                            </p>
                          </div>
                          <ShieldCheck
                            className="ml-auto size-4 shrink-0 text-ink/60"
                            aria-label="Membresía activa"
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 rounded-2xl border-2 border-dashed border-ink/20 p-4 text-sm text-ink/65">
                    Aún no tienes restaurantes vinculados. Abre el enlace o QR de un negocio
                    participante para incorporarte a su programa.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border-2 border-ink/15 bg-canvas p-5">
              <h2 className="font-display text-xl font-bold">Continúa con Google</h2>
              <p className="mt-1 text-sm text-ink/65">
                La sesión de cliente usa un espacio separado del acceso de administradores y
                personal.
              </p>
              <Button
                type="button"
                className="mt-5 w-full"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
              >
                {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {busy ? "Conectando…" : "Continuar con Google"}
              </Button>
            </div>
          )}

          {error ? (
            <p
              role="alert"
              className="mt-5 rounded-xl border-2 border-ink bg-coral/20 px-4 py-3 text-sm"
            >
              {error}
            </p>
          ) : null}
        </section>

        <p className="mx-auto mt-6 max-w-xl text-center text-xs leading-5 text-ink/55">
          La identidad de BJresto no unifica automáticamente fichas POS antiguas. Vincular
          historiales heredados requiere un proceso de verificación adicional.
        </p>
      </div>
    </main>
  );
}
