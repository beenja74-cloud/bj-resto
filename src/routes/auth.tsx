import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Honeypot } from "@/components/pos/Honeypot";
import { isHoneypotFilled } from "@/lib/honeypot";
import { trapIntruder } from "@/lib/traps";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BJRESTO_SAAS_ISOTIPO_SIZE, BJRESTO_SAAS_ISOTIPO_URL } from "@/components/brand-assets";
import { useEntryHint } from "@/lib/use-entry-hint";
import { accountLocals } from "@/lib/account-locals";
import { chooseEntryLocal, entryDestination, entryUrl, type EntryLocal } from "@/lib/entry-routing";
import {
  entrarASucursal,
  irASucursal,
  salirDeSucursal,
  volverAlPanel,
  fetchSucursalesDeCuenta,
  fetchPanel,
  miRolPanel,
  type RolPanel,
} from "@/lib/saas";

export const Route = createFileRoute("/auth")({
  // Pantalla de trabajo: depende de la sesión guardada en el equipo, así que
  // se pinta sólo en el navegador (evita el choque de hidratación al refrescar).
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Acceso del jefe de local · BJresto" },
      {
        name: "description",
        content:
          "Ingreso con correo y contraseña para los jefes de local y el equipo autorizado de BJresto.",
      },
      { property: "og:title", content: "Ingreso · BJresto" },
      {
        property: "og:description",
        content: "Entra con tu correo: el sistema te lleva al panel que te corresponde.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

const field =
  "w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm outline-none transition focus:shadow-[3px_3px_0_0_var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-60";
const label = "block text-[11px] font-semibold uppercase tracking-wide text-ink/60";

/** Sucursales que el jefe puede abrir cuando tiene más de un local. */
type Opcion = EntryLocal;

function AuthPage() {
  const navigate = useNavigate();
  const { signInAdmin, refreshAdmin, resetPassword, session, loading } = useAuth();
  const hint = useEntryHint();
  const routingStarted = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  /** Paso 2: el jefe está vinculado a varias sucursales y elige una. */
  const [opciones, setOpciones] = useState<Opcion[] | null>(null);
  const [rolPanel, setRolPanel] = useState<RolPanel | null>(null);

  useEffect(() => setHydrated(true), []);

  const ready = hydrated && !loading;
  const locked = !ready || busy;
  async function openLocal(local: Opcion, withPassword: boolean) {
    entrarASucursal(local);
    // Set the explicit URL before resolving the role: URL context overrides storage.
    window.history.replaceState(window.history.state, "", entryUrl("/auth", local.slug));
    const resolved = withPassword
      ? await signInAdmin(email.trim().toLowerCase(), password)
      : await refreshAdmin(true);
    if (!resolved || resolved.role !== "admin" || resolved.kind !== "admin")
      throw new Error("Tu cuenta no tiene acceso de jefe a este local.");
    irASucursal(local, entryUrl(entryDestination(resolved, hint.returnTo), local.slug));
  }

  async function resolveAccount(withPassword = false) {
    setBusy(true);
    setError(null);
    try {
      const { data, error: verifyError } = await supabase.auth.getUser();
      if (verifyError || !data.user?.email)
        throw new Error("Vuelve a ingresar con tu correo y contraseña.");
      const correo = data.user.email;
      setEmail(correo);
      const roleResult = await supabase.rpc("saas_mi_rol");
      if (roleResult.error)
        throw new Error(
          "No pudimos confirmar tu acceso. Reintenta; no abriremos un local anterior.",
        );
      if (roleResult.data) {
        salirDeSucursal();
        window.location.replace("/equipo");
        return;
      }
      const locales = await accountLocals(correo);
      if (!locales.length)
        throw new Error("No tienes locales asignados. Pide al administrador que revise tu acceso.");
      const local = chooseEntryLocal(locales, hint.slug);
      if (!local) {
        setOpciones(locales);
        if (hint.slug && !locales.some((item) => item.slug === hint.slug))
          setError("El enlace corresponde a otro local. Elige uno de tus locales.");
        return;
      }
      await openLocal(local, withPassword);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "No pudimos confirmar tus locales. Reintenta.",
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!ready || routingStarted.current) return;
    routingStarted.current = true;
    let alive = true;
    setBusy(true);
    void supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!alive) return;
        if (data.session) await resolveAccount();
        else setBusy(false);
      })
      .catch(() => {
        if (alive) {
          setBusy(false);
          setError("No pudimos preparar el acceso. Reintenta.");
        }
      });
    return () => {
      alive = false;
    };
    // Runs once after hydration; login submits own the same resolver.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isHoneypotFilled(e.currentTarget as HTMLFormElement)) {
      trapIntruder("formulario_bot", { form: "auth" });
      return;
    }
    if (locked) return;
    setBusy(true);
    setError(null);
    const correo = email.trim().toLowerCase();
    try {
      // 1) Un solo formulario: primero entramos, después vemos quién es.
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: correo,
        password,
      });
      if (authError) throw new Error("Revisa tu correo y tu clave e inténtalo de nuevo");

      await resolveAccount(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "No se pudo iniciar sesión";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function elegirSucursal(o: Opcion) {
    if (busy) return;
    setBusy(true);
    try {
      await openLocal(o, Boolean(password));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No pudimos abrir el local.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-canvas text-ink lg:grid-cols-[1.1fr_1fr]">
      {/* Presentación del servicio */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r-2 border-ink bg-butter/40 p-12 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full border-2 border-ink/20 bg-lime/30"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-20 size-80 rounded-full border-2 border-ink/10 bg-card/60"
        />

        <div className="relative flex items-center gap-3">
          <img
            src={BJRESTO_SAAS_ISOTIPO_URL}
            {...BJRESTO_SAAS_ISOTIPO_SIZE}
            decoding="async"
            fetchPriority="high"
            alt=""
            aria-hidden="true"
            className="size-11 shrink-0 object-contain"
          />
          <span className="font-display text-lg font-bold">BJresto</span>
        </div>

        <div className="relative max-w-md space-y-6">
          <h2 className="font-display text-[2.75rem] font-bold leading-[1.05]">
            Todos tus restaurantes,
            <br />
            en una sola pantalla.
          </h2>
          <p className="text-sm text-ink/70">
            Administra tus locales con tu correo. El personal de turno entra por separado con RUT y
            PIN.
          </p>
          <ul className="space-y-3 text-sm font-medium text-ink/75">
            {[
              { icono: Building2, texto: "Varias sucursales bajo un mismo dueño" },
              { icono: ShieldCheck, texto: "Cada local con sus mesas, pedidos y dinero separados" },
              { icono: Users, texto: "Jefes vinculados a uno o varios locales" },
            ].map((f) => (
              <li key={f.texto} className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl border-2 border-ink bg-card">
                  <f.icono className="size-4" aria-hidden />
                </span>
                {f.texto}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[11px] text-ink/50">
          Equipo del servicio y administradores entran por aquí. El personal de turno usa su PIN.
        </p>
      </aside>

      {/* Ingreso */}
      <div className="grid place-items-center px-6 py-12">
        {opciones ? (
          <div className="w-full max-w-sm rounded-3xl border-2 border-ink bg-card p-7 shadow-[6px_6px_0_0_var(--color-ink)]">
            <h1 className="font-display text-2xl font-bold">Elige tu sucursal</h1>
            <p className="mt-1 text-sm text-ink/60">
              Estás vinculado a {opciones.length} locales. Puedes cambiarte cuando quieras desde el
              menú.
            </p>
            <div className="mt-5 space-y-2">
              {opciones.map((o) => (
                <button
                  key={o.slug}
                  disabled={busy}
                  onClick={() => void elegirSucursal(o)}
                  className="flex w-full items-center gap-3 rounded-2xl border-2 border-ink bg-canvas px-3 py-3 text-left transition-transform hover:-translate-y-px active:translate-y-0.5"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl border-2 border-ink bg-butter font-display text-sm font-bold">
                    {o.nombre.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{o.nombre}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0" aria-hidden />
                </button>
              ))}
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void resolveAccount()}
              >
                Reintentar
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={async () => {
                  await supabase.auth.signOut();
                  window.location.replace("/entrar");
                }}
              >
                Salir
              </Button>
            </div>
            {rolPanel ? (
              <button
                onClick={() => volverAlPanel()}
                className="mt-4 w-full rounded-xl border-2 border-dashed border-ink px-3 py-2 text-xs font-semibold"
              >
                Ver el panel general de todos los locales
              </button>
            ) : null}
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            aria-busy={!ready}
            className="relative w-full max-w-sm rounded-3xl border-2 border-ink bg-card p-7 shadow-[6px_6px_0_0_var(--color-ink)]"
          >
            <Honeypot />
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <img
                src={BJRESTO_SAAS_ISOTIPO_URL}
                {...BJRESTO_SAAS_ISOTIPO_SIZE}
                decoding="async"
                alt=""
                aria-hidden="true"
                className="size-10 shrink-0 object-contain"
              />
              <span className="font-display text-base font-bold">BJresto</span>
            </div>

            <h1 className="font-display text-2xl font-bold">Jefe de local</h1>
            {hint.name && <p className="mt-2 text-sm font-semibold">{hint.name}</p>}
            <p className="mt-1 flex items-center gap-2 text-sm text-ink/60">
              {ready ? (
                "Ingresa con tu correo y contraseña."
              ) : (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  Preparando el acceso…
                </>
              )}
            </p>

            <div className="mt-5 space-y-1.5 rounded-2xl border-2 border-ink/15 bg-canvas p-3 text-[11px] font-medium text-ink/70">
              <p className="flex items-center gap-2">
                <Check className="size-3.5 shrink-0" aria-hidden /> Equipo del servicio → panel
                general de restaurantes
              </p>
              <p className="flex items-center gap-2">
                <Check className="size-3.5 shrink-0" aria-hidden /> Administrador o jefe → su local
                (o elige entre sus sucursales)
              </p>
            </div>

            <label className="mt-5 block">
              <span className={label}>Correo</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                disabled={locked}
                onChange={(e) => setEmail(e.target.value)}
                className={`mt-1 ${field}`}
                placeholder="tucorreo@ejemplo.cl"
              />
            </label>

            <label className="mt-4 block">
              <span className={label}>Clave</span>
              <div className="relative mt-1">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  disabled={locked}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${field} pr-11`}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  disabled={locked}
                  aria-label={showPassword ? "Ocultar clave" : "Ver clave"}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-ink/60 transition hover:text-ink disabled:opacity-50"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={locked}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-3 font-display text-sm font-bold shadow-[3px_3px_0_0_var(--color-ink)] transition-transform hover:-translate-y-px active:translate-y-0.5 disabled:opacity-50"
            >
              {!ready || busy ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  {busy ? "Entrando…" : "Cargando…"}
                </>
              ) : (
                <>
                  Entrar
                  <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </button>

            {error ? (
              <p
                role="alert"
                className="mt-3 rounded-xl border-2 border-ink bg-coral/20 px-3 py-2 text-xs font-semibold"
              >
                {error}
              </p>
            ) : null}
            {error && (
              <div className="mt-3 flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={locked}
                  onClick={() => void resolveAccount()}
                >
                  Reintentar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={locked}
                  onClick={async () => {
                    await supabase.auth.signOut();
                    window.location.replace("/entrar");
                  }}
                >
                  Salir
                </Button>
              </div>
            )}

            <button
              type="button"
              disabled={locked || sendingReset}
              onClick={async () => {
                setSendingReset(true);
                try {
                  await resetPassword(email);
                  toast.success("Te enviamos un enlace para crear una clave nueva");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "No se pudo enviar el correo");
                } finally {
                  setSendingReset(false);
                }
              }}
              className="mt-3 w-full text-center text-xs font-semibold text-ink/70 underline underline-offset-2 transition hover:text-ink disabled:opacity-50"
            >
              {sendingReset ? "Enviando correo…" : "¿Olvidaste tu clave?"}
            </button>

            <p className="mt-6 border-t-2 border-ink/10 pt-4 text-center text-xs text-ink/60">
              ¿Eres garzón, caja o cocina?{" "}
              <Link
                to={entryUrl("/ingreso", hint.slug, hint.returnTo)}
                className="font-semibold underline underline-offset-2"
              >
                Ingresa con tu PIN
              </Link>
            </p>
            <p className="mt-4 text-center text-xs text-ink/60">
              ¿Aún no tienes restaurante?{" "}
              <Link to="/demo" className="font-semibold text-ink underline underline-offset-2">
                Solicita 7 días gratis
              </Link>
            </p>
            <p className="mt-4 text-center text-xs">
              <Link to="/acceso" className="font-semibold underline underline-offset-2">
                Activar un acceso entregado
              </Link>
            </p>
            <p className="mt-4 text-center text-xs">
              <Link
                to={entryUrl("/entrar", hint.slug, hint.returnTo)}
                className="font-semibold underline underline-offset-2"
              >
                ← Elegir otro acceso
              </Link>
            </p>
            <p className="mt-4 text-center text-xs">
              <Link to="/presentacion" className="font-semibold underline underline-offset-2">
                ← Ir al inicio
              </Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
