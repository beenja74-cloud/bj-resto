import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ChefHat, KeyRound, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BJRESTO_SAAS_ISOTIPO_SIZE, BJRESTO_SAAS_ISOTIPO_URL } from "@/components/brand-assets";
import { SessionControls } from "@/components/pos/SessionControls";
import { useAuth } from "@/lib/auth-context";
import { useEntryHint } from "@/lib/use-entry-hint";
import { entryContinuationUrl, entryUrl } from "@/lib/entry-routing";
import { ROLE_LABEL } from "@/lib/access";
import { InstallAppButton } from "@/components/pos/InstallApp";

export const Route = createFileRoute("/entrar")({
  head: () => ({
    meta: [
      { title: "Entrar a mi local · BJresto" },
      {
        name: "description",
        content:
          "Acceso del personal de turno y de los jefes de local a su restaurante en BJresto.",
      },
      { property: "og:title", content: "Entrar a mi local · BJresto" },
      {
        property: "og:description",
        content: "Ingresa a tu restaurante con RUT y PIN o con tu cuenta de jefe de local.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: EntryPage,
});

function EntryPage() {
  const { session, loading } = useAuth();
  const hint = useEntryHint();
  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="border-b-2 border-ink/10 bg-card">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <Link
            to="/presentacion"
            className="flex min-w-0 items-center gap-3 font-display text-xl font-bold"
          >
            <img
              src={BJRESTO_SAAS_ISOTIPO_URL}
              {...BJRESTO_SAAS_ISOTIPO_SIZE}
              decoding="async"
              fetchPriority="high"
              alt=""
              aria-hidden="true"
              className="size-10 shrink-0 object-contain"
            />
            BJresto
          </Link>
          {session && <SessionControls />}
        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:py-16">
        <Button asChild variant="link" className="mb-6 px-0 text-ink/70">
          <Link to="/presentacion">
            <ArrowLeft aria-hidden />
            Inicio
          </Link>
        </Button>
        <h1 className="font-display text-3xl font-bold">Entrar a mi local</h1>
        {hint.name && (
          <p className="mt-3 flex items-center gap-2 font-semibold">
            <Store aria-hidden className="size-5" />
            {hint.name}
          </p>
        )}
        {loading || hint.status === "loading" ? (
          <p role="status" className="mt-8 animate-pulse">
            Preparando tu acceso…
          </p>
        ) : session ? (
          <section className="mt-8 space-y-4 border-y-2 border-ink/15 py-6">
            <p className="break-words font-semibold">{session.name}</p>
            <p className="text-sm text-ink/60">{ROLE_LABEL[session.role]} · Sesión iniciada</p>
            <Button asChild size="lg">
              <Link to={entryContinuationUrl(session, hint.slug, hint.returnTo)}>
                <ArrowRight aria-hidden />
                Continuar a mi portal
              </Link>
            </Button>
          </section>
        ) : (
          <>
            {hint.status === "error" && (
              <div role="alert" className="mt-5 space-y-2 text-sm">
                <p>
                  No pudimos confirmar el local de este enlace. Puedes buscar tu local al ingresar.
                </p>
                <Button variant="outline" onClick={hint.retry}>
                  Reintentar
                </Button>
              </div>
            )}
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <Button
                asChild
                variant="outline"
                className="h-auto min-h-44 justify-start whitespace-normal border-2 border-ink bg-card p-6 text-left shadow-sm"
              >
                <Link
                  to={entryUrl(
                    "/ingreso",
                    hint.status === "ready" ? hint.slug : null,
                    hint.returnTo,
                  )}
                >
                  <span className="flex w-full flex-col gap-4">
                    <ChefHat className="size-7 text-coral" aria-hidden />
                    <span className="font-display text-xl font-bold">Personal de turno</span>
                    <span className="text-sm font-normal text-ink/60">
                      Garzón, cocina o encargado · RUT y PIN
                    </span>
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      Entrar a trabajar <ArrowRight aria-hidden />
                    </span>
                  </span>
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-auto min-h-44 justify-start whitespace-normal border-2 border-ink bg-butter/30 p-6 text-left shadow-sm"
              >
                <Link
                  to={entryUrl("/auth", hint.status === "ready" ? hint.slug : null, hint.returnTo)}
                >
                  <span className="flex w-full flex-col gap-4">
                    <KeyRound className="size-7 text-ink" aria-hidden />
                    <span className="font-display text-xl font-bold">Jefe de local</span>
                    <span className="text-sm font-normal text-ink/60">
                      Administración · Correo y contraseña
                    </span>
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      Entrar a administrar <ArrowRight aria-hidden />
                    </span>
                  </span>
                </Link>
              </Button>
            </div>
          </>
        )}
        <InstallAppButton />
      </div>
    </main>
  );
}
