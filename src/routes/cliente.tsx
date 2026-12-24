import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Loader2, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  linkGoogleCustomerToBranch,
  loadBranchCustomerPortal,
  sanitizeCustomerBranchSlug,
  signInCustomerWithGoogle,
  signOutCustomer,
  type BranchPortalData,
} from "@/lib/customer-portal";

export const Route = createFileRoute("/cliente")({
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Tu Club · BJresto" },
      {
        name: "description",
        content:
          "Consulta tu perfil, sellos y visitas en el Club del local al que estás accediendo.",
      },
    ],
  }),
  component: CustomerBranchPortalPage,
});

const currency = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});
const dateFormat = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium" });

function CustomerBranchPortalPage() {
  const [branchSlug] = useState(() =>
    sanitizeCustomerBranchSlug(new URLSearchParams(window.location.search).get("sucursal")),
  );
  const [portal, setPortal] = useState<BranchPortalData | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refreshPortal() {
    if (!branchSlug) return null;
    const data = await loadBranchCustomerPortal(branchSlug);
    setPortal(data);
    return data;
  }

  useEffect(() => {
    let active = true;
    if (!branchSlug) {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    void loadBranchCustomerPortal(branchSlug)
      .then((data) => {
        if (active) {
          setPortal(data);
        }
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "No se pudo cargar el Club de este local. Inténtalo nuevamente.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // El portal se inicializa una vez por slug de la URL.
  }, [branchSlug]);

  async function handleGoogleSignIn() {
    if (!branchSlug || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signInCustomerWithGoogle(branchSlug);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo iniciar con Google.");
      setBusy(false);
    }
  }

  async function handleLinkGoogleEmail() {
    if (!branchSlug || !acceptedTerms || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await linkGoogleCustomerToBranch(branchSlug);
      await refreshPortal();
      setNotice("Tu ficha quedó vinculada al Club de este local.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo validar el correo Google.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (!branchSlug || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signOutCustomer(branchSlug);
      setPortal((current) =>
        current ? { ...current, user: null, profile: null, visits: [] } : current,
      );
      setAcceptedTerms(false);
      setNotice(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo cerrar la sesión.");
    } finally {
      setBusy(false);
    }
  }

  const branchTitle = portal?.branch?.sucursal_nombre || portal?.branch?.restaurante_nombre;

  return (
    <main className="min-h-screen bg-canvas px-5 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <Link to="/" className="font-display text-lg font-bold" aria-label="BJresto, inicio">
            BJresto
          </Link>
          <Link to="/privacidad" className="text-xs font-semibold underline underline-offset-2">
            Privacidad
          </Link>
        </header>

        <section className="rounded-3xl border border-ink/15 bg-card p-6 shadow-sm sm:p-9">
          {loading ? (
            <div
              className="flex min-h-48 items-center justify-center gap-2 text-sm text-ink/65"
              role="status"
            >
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Cargando el portal de este local…
            </div>
          ) : !branchSlug ? (
            <div className="py-5">
              <div className="mb-5 grid size-12 place-items-center rounded-2xl border border-ink/20 bg-lime">
                <UserRound className="size-6" aria-hidden="true" />
              </div>
              <h1 className="font-display text-3xl font-bold">Abre el Club de tu local</h1>
              <p className="mt-3 max-w-prose text-sm leading-6 text-ink/70">
                Este portal muestra una sucursal a la vez. Entra desde el Club del restaurante, bar
                o café para consultar solo el saldo y las visitas de ese local.
              </p>
              <a
                href="/restaurante/bdm-lounge#club"
                className="mt-6 inline-flex items-center gap-2 font-semibold underline underline-offset-4"
              >
                <ArrowLeft className="size-4" aria-hidden="true" /> Ir al Club BDM
              </a>
            </div>
          ) : !portal?.branch ? (
            <div className="py-5">
              <h1 className="font-display text-3xl font-bold">Este Club no está disponible</h1>
              <p className="mt-3 text-sm leading-6 text-ink/70">
                El portal de <strong>{branchSlug}</strong> no está habilitado o el enlace ya no es
                válido. Vuelve a la página del local para consultar las opciones disponibles.
              </p>
              <a
                href={`/restaurante/${encodeURIComponent(branchSlug)}`}
                className="mt-6 inline-flex items-center gap-2 font-semibold underline underline-offset-4"
              >
                <ArrowLeft className="size-4" aria-hidden="true" /> Volver al local
              </a>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="font-display text-3xl font-bold">{branchTitle}</h1>
                  <p className="mt-2 max-w-prose text-sm leading-6 text-ink/70">
                    Tu cuenta de Google solo inicia sesión. Los datos que ves aquí pertenecen al
                    Club de este local y no se comparten con otros restaurantes.
                  </p>
                </div>
                {portal.user ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleSignOut()}
                  >
                    <LogOut className="mr-2 size-4" aria-hidden="true" /> Cerrar sesión
                  </Button>
                ) : null}
              </div>

              {!portal.user ? (
                <div className="mt-8 border-t border-ink/10 pt-6">
                  <h2 className="font-display text-xl font-bold">Continúa con Google</h2>
                  <p className="mt-2 text-sm leading-6 text-ink/65">
                    Usamos Google para comprobar tu sesión. No crea una ficha global de cliente ni
                    da acceso a tus compras en otros locales.
                  </p>
                  <Button
                    type="button"
                    className="mt-5 w-full sm:w-auto"
                    disabled={busy}
                    onClick={() => void handleGoogleSignIn()}
                  >
                    {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                    {busy ? "Conectando…" : "Continuar con Google"}
                  </Button>
                </div>
              ) : portal.profile ? (
                <div className="mt-8 border-t border-ink/10 pt-6">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="size-5" aria-hidden="true" />
                    <h2 className="font-display text-xl font-bold">
                      Hola, {portal.profile.nombre}
                    </h2>
                  </div>
                  <p className="mt-1 break-all text-xs text-ink/55">{portal.user.email}</p>

                  <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-ink/10 py-5 sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-ink/60">Sellos</dt>
                      <dd className="mt-1 font-display text-2xl font-bold tabular-nums">
                        {portal.profile.sellos}{" "}
                        <span className="text-sm font-medium">/ {portal.profile.meta}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink/60">Tokens</dt>
                      <dd className="mt-1 font-display text-2xl font-bold tabular-nums">
                        {portal.profile.ecosistema_tokens}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink/60">Visitas</dt>
                      <dd className="mt-1 font-display text-2xl font-bold tabular-nums">
                        {portal.profile.visitas}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink/60">Total en este local</dt>
                      <dd className="mt-1 font-display text-lg font-bold tabular-nums">
                        {currency.format(portal.profile.total_gastado)}
                      </dd>
                    </div>
                  </dl>

                  {portal.profile.sellos >= portal.profile.meta ? (
                    <p className="mt-4 rounded-xl bg-lime/40 px-4 py-3 text-sm font-semibold">
                      Premio disponible: {portal.profile.premio || "Consulta al equipo del local"}
                    </p>
                  ) : null}

                  <div className="mt-7">
                    <h3 className="font-display text-lg font-bold">Tus visitas</h3>
                    {portal.visits.length ? (
                      <ol className="mt-3 divide-y divide-ink/10">
                        {portal.visits.map((visit) => (
                          <li key={visit.visita_id} className="py-4 first:pt-2">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <time className="text-sm font-semibold">
                                {visit.creado_en
                                  ? dateFormat.format(new Date(visit.creado_en))
                                  : "Visita registrada"}
                              </time>
                              <span className="text-sm font-semibold tabular-nums">
                                {currency.format(visit.total)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-ink/60">
                              {visit.sellos} {visit.sellos === 1 ? "sello" : "sellos"} sumados
                              {visit.items.length
                                ? ` · ${visit.items
                                    .map(
                                      (item) =>
                                        `${item.name || "Producto"}${item.qty ? ` × ${item.qty}` : ""}`,
                                    )
                                    .join(", ")}`
                                : ""}
                            </p>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mt-2 text-sm text-ink/65">
                        Todavía no hay visitas registradas en el Club de este local.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-8 border-t border-ink/10 pt-6">
                  <h2 className="font-display text-xl font-bold">
                    Vincula tu membresía con Google
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-ink/65">
                    Usaremos únicamente el correo verificado de esta cuenta Google para buscar una
                    ficha en <strong>{branchTitle}</strong>. Sólo se vincula si hay una coincidencia
                    única en este local; no buscamos por teléfono ni mezclamos datos de otras
                    sucursales.
                  </p>
                  <p className="mt-4 break-all text-sm font-semibold">{portal.user.email}</p>
                  <Button
                    type="button"
                    className="mt-5 w-full sm:w-auto"
                    disabled={busy || !acceptedTerms}
                    onClick={() => void handleLinkGoogleEmail()}
                  >
                    {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                    {busy ? "Validando correo…" : "Vincular mi ficha con este correo"}
                  </Button>
                  <p className="mt-4 text-sm leading-6 text-ink/65">
                    Si todavía no tienes una membresía, regístrate en el Club del local con este
                    mismo correo y vuelve a ingresar.
                  </p>
                  <a
                    href={`/carta/${encodeURIComponent(branchSlug)}#club`}
                    className="mt-2 inline-flex font-semibold underline underline-offset-4"
                  >
                    Ir al Club de la carta
                  </a>

                  <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm leading-5">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-ink"
                      checked={acceptedTerms}
                      onChange={(event) => setAcceptedTerms(event.currentTarget.checked)}
                      disabled={busy}
                    />
                    <span>
                      Acepto vincular mi ficha a la fidelización de <strong>{branchTitle}</strong>.
                      Este permiso cubre solo este local; no activa mensajes promocionales ni acceso
                      para otros restaurantes. Revisa la página de{" "}
                      <Link to="/privacidad" className="underline">
                        privacidad
                      </Link>
                      .
                    </span>
                  </label>
                </div>
              )}
            </>
          )}

          {notice ? (
            <p role="status" className="mt-5 rounded-xl bg-lime/40 px-4 py-3 text-sm">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p
              role="alert"
              className="mt-5 rounded-xl border border-coral/40 bg-coral/10 px-4 py-3 text-sm"
            >
              {error}
            </p>
          ) : null}
        </section>

        {branchSlug ? (
          <p className="mx-auto mt-5 max-w-xl text-center text-xs leading-5 text-ink/55">
            Estás consultando únicamente los datos de <strong>{branchTitle || branchSlug}</strong>.
            Cerrar sesión aquí no cierra el acceso que puedas tener en otro local.
          </p>
        ) : null}
      </div>
    </main>
  );
}
