import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Nueva contraseña · BJresto" },
      {
        name: "description",
        content: "Define una nueva contraseña para tu cuenta de administrador del restaurante.",
      },
      { property: "og:title", content: "Nueva contraseña · BJresto" },
      {
        property: "og:description",
        content: "Restablece el acceso de administrador desde el enlace enviado a tu correo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [valid, setValid] = useState(false);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);

  // El enlace del correo deja la sesión de recuperación activa al abrirse.
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setValid(Boolean(data.session));
      setReady(true);
    };
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Una sesión normal no autoriza esta pantalla: sólo el enlace emitido
      // por el flujo de recuperación puede abrir el cambio de contraseña.
      if (event === "PASSWORD_RECOVERY" && session) {
        setValid(true);
        setReady(true);
      }
    });
    void check();
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (password.length < 8) {
      toast.error("La contraseña debe tener al menos 8 caracteres");
      return;
    }
    if (password !== repeat) {
      toast.error("Las contraseñas no coinciden");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Contraseña actualizada");
      await supabase.auth.signOut();
      await navigate({ to: "/auth", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo cambiar la contraseña");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-6 text-ink">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-3xl border-2 border-ink bg-card p-7 shadow-[6px_6px_0_0_var(--color-ink)]"
      >
        <h1 className="font-display text-2xl font-semibold">Nueva contraseña</h1>
        {!ready ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-ink/60">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Comprobando el enlace…
          </p>
        ) : !valid ? (
          <p className="mt-3 text-sm text-ink/70">
            Este enlace ya no es válido. Vuelve a pedir el correo de recuperación desde la pantalla
            de acceso.
          </p>
        ) : (
          <p className="mt-1 text-sm text-ink/60">Escribe tu nueva contraseña dos veces.</p>
        )}

        <label
          htmlFor="reset-clave"
          className="mt-6 block text-xs font-semibold uppercase tracking-wide text-ink/60"
        >
          Nueva contraseña
        </label>
        <input
          id="reset-clave"
          type="password"
          required
          autoComplete="new-password"
          value={password}
          disabled={!valid || busy}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm outline-none disabled:opacity-60"
          placeholder="••••••••"
        />

        <label
          htmlFor="reset-repetir"
          className="mt-4 block text-xs font-semibold uppercase tracking-wide text-ink/60"
        >
          Repetir contraseña
        </label>
        <input
          id="reset-repetir"
          type="password"
          required
          autoComplete="new-password"
          value={repeat}
          disabled={!valid || busy}
          onChange={(e) => setRepeat(e.target.value)}
          className="mt-1 w-full rounded-xl border-2 border-ink bg-canvas px-3 py-2.5 text-sm outline-none disabled:opacity-60"
          placeholder="••••••••"
        />

        <Button
          type="submit"
          disabled={!valid || busy}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-ink bg-lime px-4 py-2.5 font-display text-sm font-semibold disabled:opacity-50"
        >
          {busy ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Guardando…
            </>
          ) : (
            "Guardar contraseña"
          )}
        </Button>
        <nav
          aria-label="Volver desde recuperación"
          className="mt-5 flex flex-wrap justify-center gap-2"
        >
          <Button asChild variant="outline" size="sm">
            <Link to="/auth">Volver al acceso</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to="/presentacion">Ir al inicio</Link>
          </Button>
        </nav>
      </form>
    </main>
  );
}
